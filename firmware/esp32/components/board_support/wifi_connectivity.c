#include <stdbool.h>
#include <string.h>
#include <sys/socket.h>
#ifndef _MSC_VER
#include <arpa/inet.h>
#endif
#include <netdb.h>
#include "sdkconfig.h"
#include "wifi_connectivity.h"
#include "esp_event.h"
#include "esp_http_client.h"
#include "esp_log.h"
#include "esp_netif.h"
#include "esp_netif_sntp.h"
#include "esp_wifi.h"
#include "nvs_flash.h"
#include "freertos/FreeRTOS.h"
#include "freertos/event_groups.h"
#include "freertos/task.h"
#include "mbedtls/x509.h"

#define WIFI_CONNECTED BIT0
#define WIFI_FAILED BIT1
#define WIFI_MAX_RETRIES 5
#define INTERNET_MAX_ATTEMPTS 3
#define INTERNET_RETRY_DELAY_MS 5000

#ifdef CONFIG_MSGFLOW_WIFI_TEST
static const char *TAG = "wifi";
static EventGroupHandle_t s_events;
static esp_netif_t *s_netif;
static uint8_t s_retries;
static bool s_stopping;

#ifdef _MSC_VER
extern const uint8_t isrg_root_x2_pem_start[];
#else
extern const uint8_t isrg_root_x2_pem_start[] asm("_binary_isrg_root_x2_pem_start");
#endif

static bool authentication_failure(uint8_t reason)
{
    return reason == WIFI_REASON_AUTH_FAIL ||
           reason == WIFI_REASON_4WAY_HANDSHAKE_TIMEOUT ||
           reason == WIFI_REASON_HANDSHAKE_TIMEOUT;
}

static void wifi_event_handler(void *arg, esp_event_base_t base, int32_t id, void *data)
{
    if (base == WIFI_EVENT && id == WIFI_EVENT_STA_START) {
        ESP_LOGI(TAG, "event=STA_START action=connect");
        esp_wifi_connect();
    } else if (base == WIFI_EVENT && id == WIFI_EVENT_STA_DISCONNECTED) {
        wifi_event_sta_disconnected_t *event = data;
        const bool auth_failed = authentication_failure(event->reason);
        xEventGroupClearBits(s_events, WIFI_CONNECTED);
        if (s_stopping) {
            ESP_LOGI(TAG, "event=DISCONNECTED class=INTENTIONAL_STOP reason=%d reconnect=false",
                     event->reason);
        } else if (auth_failed) {
            ESP_LOGE(TAG, "event=DISCONNECTED class=AUTHENTICATION reason=%d reconnect=false",
                     event->reason);
            xEventGroupSetBits(s_events, WIFI_FAILED);
        } else if (s_retries < WIFI_MAX_RETRIES) {
            ++s_retries;
            ESP_LOGW(TAG, "event=DISCONNECTED class=TEMPORARY reason=%d retry=%u/%u",
                     event->reason, (unsigned)s_retries, (unsigned)WIFI_MAX_RETRIES);
            esp_wifi_connect();
        } else {
            ESP_LOGE(TAG, "event=DISCONNECTED class=RETRY_EXHAUSTED reason=%d retries=%u",
                     event->reason, (unsigned)s_retries);
            xEventGroupSetBits(s_events, WIFI_FAILED);
        }
    } else if (base == IP_EVENT && id == IP_EVENT_STA_GOT_IP) {
        ip_event_got_ip_t *event = data;
        s_retries = 0;
        ESP_LOGI(TAG, "event=GOT_IP ip=" IPSTR " netmask=" IPSTR " gateway=" IPSTR,
                 IP2STR(&event->ip_info.ip), IP2STR(&event->ip_info.netmask),
                 IP2STR(&event->ip_info.gw));
        xEventGroupSetBits(s_events, WIFI_CONNECTED);
    }
}

static esp_err_t sync_trusted_time(void)
{
    const esp_sntp_config_t config = ESP_NETIF_SNTP_DEFAULT_CONFIG(CONFIG_MSGFLOW_SNTP_SERVER);
    ESP_LOGI(TAG, "stage=time_sync server=%s timeout_ms=%u",
             CONFIG_MSGFLOW_SNTP_SERVER, CONFIG_MSGFLOW_SNTP_TIMEOUT_MS);
    esp_err_t err = esp_netif_sntp_init(&config);
    if (err == ESP_OK) {
        err = esp_netif_sntp_sync_wait(pdMS_TO_TICKS(CONFIG_MSGFLOW_SNTP_TIMEOUT_MS));
        esp_netif_sntp_deinit();
    }
    if (err == ESP_OK) ESP_LOGI(TAG, "stage=time_sync result=PASS");
    else ESP_LOGE(TAG, "stage=time_sync result=FAILED error=%s", esp_err_to_name(err));
    return err;
}

static void log_tls_verify_failure(esp_http_client_handle_t client)
{
    int tls_code = 0;
    int flags = 0;
    const esp_err_t captured =
        esp_http_client_get_and_clear_last_tls_error(client, &tls_code, &flags);
    ESP_LOGE(TAG,
             "stage=https_probe tls_error_capture=%s tls_code=-0x%04x verify_flags=0x%08x expired=%d revoked=%d hostname_mismatch=%d not_trusted=%d future=%d key_usage=%d extended_key_usage=%d bad_md=%d bad_pk=%d bad_key=%d",
             esp_err_to_name(captured),
             (unsigned)(tls_code < 0 ? -tls_code : tls_code), (unsigned)flags,
             !!(flags & MBEDTLS_X509_BADCERT_EXPIRED),
             !!(flags & MBEDTLS_X509_BADCERT_REVOKED),
             !!(flags & MBEDTLS_X509_BADCERT_CN_MISMATCH),
             !!(flags & MBEDTLS_X509_BADCERT_NOT_TRUSTED),
             !!(flags & MBEDTLS_X509_BADCERT_FUTURE),
             !!(flags & MBEDTLS_X509_BADCERT_KEY_USAGE),
             !!(flags & MBEDTLS_X509_BADCERT_EXT_KEY_USAGE),
             !!(flags & MBEDTLS_X509_BADCERT_BAD_MD),
             !!(flags & MBEDTLS_X509_BADCERT_BAD_PK),
             !!(flags & MBEDTLS_X509_BADCERT_BAD_KEY));
}

static esp_err_t verify_internet(void)
{
    struct addrinfo hints = {0};
    struct addrinfo *resolved = NULL;
    hints.ai_family = AF_UNSPEC;
    ESP_LOGI(TAG, "stage=dns_resolve host=%s", CONFIG_MSGFLOW_SERVER_HOST);
    int dns_result = getaddrinfo(CONFIG_MSGFLOW_SERVER_HOST, NULL, &hints, &resolved);
    if (dns_result != 0 || !resolved) {
        ESP_LOGE(TAG, "stage=dns_resolve result=FAILED code=%d", dns_result);
        if (resolved) freeaddrinfo(resolved);
        return ESP_FAIL;
    }
    ESP_LOGI(TAG, "stage=dns_resolve result=PASS host=%s", CONFIG_MSGFLOW_SERVER_HOST);
#ifndef _MSC_VER
    char numeric_host[INET6_ADDRSTRLEN] = {0};
    const void *address_bytes = resolved->ai_family == AF_INET
        ? (const void *)&((const struct sockaddr_in *)resolved->ai_addr)->sin_addr
        : (const void *)&((const struct sockaddr_in6 *)resolved->ai_addr)->sin6_addr;
    if (inet_ntop(resolved->ai_family, address_bytes, numeric_host, sizeof(numeric_host))) {
        ESP_LOGI(TAG, "stage=dns_resolve address=%s", numeric_host);
    }
#endif
    freeaddrinfo(resolved);

    const esp_http_client_config_t http = {
        .url = CONFIG_MSGFLOW_WIFI_TEST_URL,
        .timeout_ms = 10000,
        .cert_pem = (const char *)isrg_root_x2_pem_start,
        .cert_len = strlen((const char *)isrg_root_x2_pem_start) + 1,
    };
    esp_http_client_handle_t client = esp_http_client_init(&http);
    if (!client) return ESP_ERR_NO_MEM;
    ESP_LOGI(TAG, "stage=https_probe tls_peer_verification=explicit_isrg_root_x2 hostname_check=true date_check=true url_parameters_redacted=true");
    esp_err_t err = esp_http_client_perform(client);
    if (err == ESP_OK) {
        const int status = esp_http_client_get_status_code(client);
        if (status >= 200 && status < 300) {
            ESP_LOGI(TAG, "stage=https_probe result=PASS status=%d", status);
        } else {
            ESP_LOGE(TAG, "stage=https_probe result=UNEXPECTED_STATUS status=%d", status);
            err = ESP_ERR_INVALID_RESPONSE;
        }
    } else {
        log_tls_verify_failure(client);
        ESP_LOGE(TAG, "stage=https_probe result=FAILED error=%s", esp_err_to_name(err));
    }
    esp_http_client_cleanup(client);
    return err;
}
#endif

esp_err_t msgflow_wifi_internet_test_credentials(const char *ssid, const char *password)
{
#if !defined(CONFIG_MSGFLOW_WIFI_TEST)
    return ESP_ERR_INVALID_STATE;
#else
    const size_t ssid_length = ssid ? strlen(ssid) : 0;
    const size_t password_length = password ? strlen(password) : 0;
    if (ssid_length < 1 || ssid_length > 32 ||
        password_length < 8 || password_length > 63) {
        ESP_LOGE(TAG, "configuration invalid; SSID must be 1-32 bytes and password 8-63 bytes");
        return ESP_ERR_INVALID_ARG;
    }
    s_events = xEventGroupCreate();
    if (!s_events) return ESP_ERR_NO_MEM;
    s_stopping = false;
    esp_err_t err = nvs_flash_init();
    if (err != ESP_OK) {
        ESP_LOGE(TAG, "stage=nvs_init result=FAILED error=%s automatic_erase=false",
                 esp_err_to_name(err));
        vEventGroupDelete(s_events);
        s_events = NULL;
        return err;
    }
    ESP_LOGI(TAG, "stage=nvs_init result=PASS");
    err = esp_netif_init();
    if (err != ESP_OK && err != ESP_ERR_INVALID_STATE) goto cleanup;
    err = esp_event_loop_create_default();
    if (err != ESP_OK && err != ESP_ERR_INVALID_STATE) goto cleanup;
    s_netif = esp_netif_create_default_wifi_sta();
    if (!s_netif) { err = ESP_ERR_NO_MEM; goto cleanup; }
    wifi_init_config_t init = WIFI_INIT_CONFIG_DEFAULT();
    err = esp_wifi_init(&init);
    if (err != ESP_OK) goto cleanup;
    esp_event_handler_instance_t wifi_instance, ip_instance;
    err = esp_event_handler_instance_register(WIFI_EVENT, ESP_EVENT_ANY_ID, &wifi_event_handler, NULL, &wifi_instance);
    if (err != ESP_OK) goto cleanup_wifi;
    err = esp_event_handler_instance_register(IP_EVENT, IP_EVENT_STA_GOT_IP, &wifi_event_handler, NULL, &ip_instance);
    if (err != ESP_OK) goto cleanup_handler;
    wifi_config_t config = {0};
    strlcpy((char *)config.sta.ssid, ssid, sizeof(config.sta.ssid));
    strlcpy((char *)config.sta.password, password, sizeof(config.sta.password));
    config.sta.threshold.authmode = WIFI_AUTH_OPEN;
    ESP_LOGI(TAG, "stage=init mode=STA credentials=present password=redacted");
    err = esp_wifi_set_mode(WIFI_MODE_STA);
    if (err == ESP_OK) err = esp_wifi_set_config(WIFI_IF_STA, &config);
    if (err == ESP_OK) err = esp_wifi_start();
    if (err != ESP_OK) goto cleanup_ip_handler;
    EventBits_t bits = xEventGroupWaitBits(s_events, WIFI_CONNECTED | WIFI_FAILED, pdFALSE, pdFALSE, pdMS_TO_TICKS(30000));
    if (!(bits & WIFI_CONNECTED)) { ESP_LOGE(TAG, "stage=connect result=TIMEOUT_OR_FAILED"); err = ESP_ERR_TIMEOUT; goto cleanup_stop; }
    err = sync_trusted_time();
    if (err != ESP_OK) goto cleanup_stop;
    for (unsigned attempt = 1; attempt <= INTERNET_MAX_ATTEMPTS; ++attempt) {
        bits = xEventGroupWaitBits(s_events, WIFI_CONNECTED | WIFI_FAILED,
                                   pdFALSE, pdFALSE, pdMS_TO_TICKS(30000));
        if (!(bits & WIFI_CONNECTED)) {
            ESP_LOGE(TAG, "stage=internet_restore result=WIFI_UNAVAILABLE attempt=%u/%u",
                     attempt, INTERNET_MAX_ATTEMPTS);
            err = ESP_ERR_TIMEOUT;
            break;
        }
        ESP_LOGI(TAG, "stage=internet_probe attempt=%u/%u", attempt, INTERNET_MAX_ATTEMPTS);
        err = verify_internet();
        if (err == ESP_OK) break;
        if (attempt < INTERNET_MAX_ATTEMPTS) {
            ESP_LOGW(TAG, "stage=internet_probe result=RETRY_PENDING delay_ms=%u",
                     INTERNET_RETRY_DELAY_MS);
            vTaskDelay(pdMS_TO_TICKS(INTERNET_RETRY_DELAY_MS));
        }
    }
cleanup_stop:
    s_stopping = true;
    esp_wifi_stop();
cleanup_ip_handler:
    esp_event_handler_instance_unregister(IP_EVENT, IP_EVENT_STA_GOT_IP, ip_instance);
cleanup_handler:
    esp_event_handler_instance_unregister(WIFI_EVENT, ESP_EVENT_ANY_ID, wifi_instance);
cleanup_wifi:
    esp_wifi_deinit();
cleanup:
    if (s_netif) { esp_netif_destroy(s_netif); s_netif = NULL; }
    vEventGroupDelete(s_events); s_events = NULL;
    s_stopping = false;
    return err;
#endif
}

esp_err_t msgflow_wifi_internet_test(void)
{
#if !defined(CONFIG_MSGFLOW_WIFI_TEST)
    return ESP_ERR_INVALID_STATE;
#else
    return msgflow_wifi_internet_test_credentials(CONFIG_MSGFLOW_WIFI_SSID,
                                                   CONFIG_MSGFLOW_WIFI_PASSWORD);
#endif
}
