#include <stdbool.h>
#include <string.h>
#include <sys/socket.h>
#include <netdb.h>
#include "sdkconfig.h"
#include "wifi_connectivity.h"
#include "esp_event.h"
#include "esp_http_client.h"
#include "esp_log.h"
#include "esp_netif.h"
#include "esp_wifi.h"
#include "nvs_flash.h"
#include "freertos/FreeRTOS.h"
#include "freertos/event_groups.h"

#define WIFI_CONNECTED BIT0
#define WIFI_FAILED BIT1
#define WIFI_MAX_RETRIES 5

#ifdef CONFIG_MSGFLOW_WIFI_TEST
static const char *TAG = "wifi";
static EventGroupHandle_t s_events;
static esp_netif_t *s_netif;
static uint8_t s_retries;

static void wifi_event_handler(void *arg, esp_event_base_t base, int32_t id, void *data)
{
    if (base == WIFI_EVENT && id == WIFI_EVENT_STA_START) {
        ESP_LOGI(TAG, "event=STA_START action=connect");
        esp_wifi_connect();
    } else if (base == WIFI_EVENT && id == WIFI_EVENT_STA_DISCONNECTED) {
        wifi_event_sta_disconnected_t *event = data;
        ESP_LOGW(TAG, "event=DISCONNECTED reason=%d retry=%u/%u", event->reason,
                 (unsigned)s_retries, (unsigned)WIFI_MAX_RETRIES);
        xEventGroupClearBits(s_events, WIFI_CONNECTED);
        if (s_retries++ < WIFI_MAX_RETRIES) esp_wifi_connect();
        else xEventGroupSetBits(s_events, WIFI_FAILED);
    } else if (base == IP_EVENT && id == IP_EVENT_STA_GOT_IP) {
        ip_event_got_ip_t *event = data;
        s_retries = 0;
        ESP_LOGI(TAG, "event=GOT_IP ip=" IPSTR " netmask=" IPSTR " gateway=" IPSTR,
                 IP2STR(&event->ip_info.ip), IP2STR(&event->ip_info.netmask),
                 IP2STR(&event->ip_info.gw));
        xEventGroupSetBits(s_events, WIFI_CONNECTED);
    }
}
#endif

esp_err_t msgflow_wifi_internet_test_credentials(const char *ssid, const char *password)
{
#if !defined(CONFIG_MSGFLOW_WIFI_TEST)
    return ESP_ERR_INVALID_STATE;
#else
    if (!ssid || !password || !ssid[0] || !password[0]) {
        ESP_LOGE(TAG, "configuration incomplete; SSID/password must be set in ignored local sdkconfig");
        return ESP_ERR_INVALID_ARG;
    }
    s_events = xEventGroupCreate();
    if (!s_events) return ESP_ERR_NO_MEM;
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
    struct addrinfo hints = {0};
    struct addrinfo *resolved = NULL;
    hints.ai_family = AF_UNSPEC;
    ESP_LOGI(TAG, "stage=dns_resolve host_configured=true");
    int dns_result = getaddrinfo(CONFIG_MSGFLOW_WIFI_TEST_HOST, NULL, &hints, &resolved);
    if (dns_result != 0 || !resolved) {
        ESP_LOGE(TAG, "stage=dns_resolve result=FAILED code=%d", dns_result);
        if (resolved) freeaddrinfo(resolved);
        err = ESP_FAIL;
        goto cleanup_stop;
    }
    ESP_LOGI(TAG, "stage=dns_resolve result=PASS");
    freeaddrinfo(resolved);
    esp_http_client_config_t http = {.url = CONFIG_MSGFLOW_WIFI_TEST_URL, .timeout_ms = 10000};
    esp_http_client_handle_t client = esp_http_client_init(&http);
    if (!client) { err = ESP_ERR_NO_MEM; goto cleanup_stop; }
    ESP_LOGI(TAG, "stage=https_probe host_configured=true url_parameters_redacted=true");
    err = esp_http_client_perform(client);
    if (err == ESP_OK) ESP_LOGI(TAG, "stage=https_probe result=HTTP_OK status=%d", esp_http_client_get_status_code(client));
    else ESP_LOGE(TAG, "stage=https_probe result=FAILED error=%s", esp_err_to_name(err));
    esp_http_client_cleanup(client);
cleanup_stop:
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
