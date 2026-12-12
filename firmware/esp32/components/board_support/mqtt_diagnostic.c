#include "mqtt_diagnostic.h"

#include <stdbool.h>
#include <string.h>

#include "freertos/FreeRTOS.h"
#include "freertos/event_groups.h"
#include "esp_crt_bundle.h"
#include "esp_event.h"
#include "esp_heap_caps.h"
#include "esp_log.h"
#include "esp_netif.h"
#include "esp_netif_sntp.h"
#include "esp_wifi.h"
#include "mqtt_client.h"
#ifdef CONFIG_MSGFLOW_DEVICE_ENROLLMENT
#include "device_enrollment.h"
#endif
#include "nvs_flash.h"
#include "sdkconfig.h"

static const char *TAG = "mqtt_tls";

#define WIFI_CONNECTED_BIT BIT0
#define MQTT_PUBLISHED_BIT BIT1
#define MQTT_FAILED_BIT BIT2
#define WIFI_STARTED_BIT BIT3

static EventGroupHandle_t s_events;
static esp_mqtt_client_handle_t s_client;
static esp_netif_t *s_netif;
static esp_event_handler_instance_t s_wifi_handler;
static esp_event_handler_instance_t s_ip_handler;
static bool s_publish_requested;

static esp_err_t load_wifi_credentials(char ssid[33], char password[64])
{
    if (CONFIG_MSGFLOW_MQTT_WIFI_SSID[0] != '\0' &&
        CONFIG_MSGFLOW_MQTT_WIFI_PASSWORD[0] != '\0') {
        strlcpy(ssid, CONFIG_MSGFLOW_MQTT_WIFI_SSID, 33);
        strlcpy(password, CONFIG_MSGFLOW_MQTT_WIFI_PASSWORD, 64);
        ESP_LOGI(TAG, "wifi_credentials=KCONFIG values_logged=false");
        return ESP_OK;
    }

    nvs_handle_t nvs;
    esp_err_t err = nvs_open("msgflow_wifi", NVS_READONLY, &nvs);
    if (err != ESP_OK) return err;
    size_t ssid_len = 33;
    size_t password_len = 64;
    err = nvs_get_str(nvs, "ssid", ssid, &ssid_len);
    if (err == ESP_OK) err = nvs_get_str(nvs, "password", password, &password_len);
    nvs_close(nvs);
    if (err == ESP_OK) ESP_LOGI(TAG, "wifi_credentials=NVS values_logged=false");
    return err;
}

static void wifi_event_handler(void *arg, esp_event_base_t base, int32_t id, void *data)
{
    (void)arg;
    if (base == WIFI_EVENT && id == WIFI_EVENT_STA_START) {
        ESP_LOGI(TAG, "wifi_event=STA_START action=targeted_scan");
        xEventGroupSetBits(s_events, WIFI_STARTED_BIT);
    } else if (base == WIFI_EVENT && id == WIFI_EVENT_STA_DISCONNECTED) {
        const wifi_event_sta_disconnected_t *event = data;
        ESP_LOGW(TAG, "wifi_event=DISCONNECTED reason=%u retry_policy=until_test_deadline",
                 event != NULL ? (unsigned)event->reason : 0U);
        xEventGroupClearBits(s_events, WIFI_CONNECTED_BIT);
        (void)esp_wifi_connect();
    } else if (base == IP_EVENT && id == IP_EVENT_STA_GOT_IP) {
        xEventGroupSetBits(s_events, WIFI_CONNECTED_BIT);
        ESP_LOGI(TAG, "wifi_event=GOT_IP");
    }
}

/* A directed scan diagnoses stale/missing saved credentials without logging
 * the SSID or exposing unrelated nearby networks. Association is still tried
 * when no beacon is found because hidden networks can answer directed probes. */
static void scan_saved_access_point(char *ssid)
{
    wifi_scan_config_t scan = {0};
    scan.ssid = (uint8_t *)ssid;
    scan.show_hidden = true;
    ESP_LOGI(TAG, "wifi_scan=START target_logged=false");
    esp_err_t err = esp_wifi_scan_start(&scan, true);
    if (err != ESP_OK) {
        ESP_LOGW(TAG, "wifi_scan=FAILED error=%s association=still_attempted",
                 esp_err_to_name(err));
        return;
    }

    uint16_t count = 0;
    err = esp_wifi_scan_get_ap_num(&count);
    if (err != ESP_OK) {
        ESP_LOGW(TAG, "wifi_scan=RESULT_COUNT_FAILED error=%s association=still_attempted",
                 esp_err_to_name(err));
        (void)esp_wifi_clear_ap_list();
        return;
    }

    static wifi_ap_record_t records[16];
    uint16_t captured = count < (uint16_t)(sizeof(records) / sizeof(records[0]))
        ? count : (uint16_t)(sizeof(records) / sizeof(records[0]));
    if (captured > 0) {
        err = esp_wifi_scan_get_ap_records(&captured, records);
        if (err != ESP_OK) {
            ESP_LOGW(TAG, "wifi_scan=RECORDS_FAILED error=%s association=still_attempted",
                     esp_err_to_name(err));
            memset(records, 0, sizeof(records));
            (void)esp_wifi_clear_ap_list();
            return;
        }
    }

    int8_t strongest_rssi = -127;
    for (uint16_t i = 0; i < captured; ++i) {
        if (records[i].rssi > strongest_rssi) strongest_rssi = records[i].rssi;
    }
    ESP_LOGI(TAG, "wifi_scan=COMPLETE matching_ap_count=%u strongest_rssi=%d target_logged=false",
             (unsigned)count, (int)strongest_rssi);
    if (count == 0) {
        ESP_LOGW(TAG, "wifi_scan=TARGET_NOT_SEEN hidden_network_possible=true association=still_attempted");
    }
    memset(records, 0, sizeof(records));
    (void)esp_wifi_clear_ap_list();
}

static void mqtt_event_handler(void *handler_args, esp_event_base_t base,
                               int32_t event_id, void *event_data)
{
    (void)handler_args;
    (void)base;
    esp_mqtt_event_handle_t event = event_data;
    switch ((esp_mqtt_event_id_t)event_id) {
    case MQTT_EVENT_CONNECTED: {
        ESP_LOGI(TAG, "event=CONNECTED protocol=mqtt3.1.1 transport=wss tls=verified");
        if (!s_publish_requested) {
            s_publish_requested = true;
            const int msg_id = esp_mqtt_client_publish(
                event->client, CONFIG_MSGFLOW_MQTT_TEST_TOPIC,
                CONFIG_MSGFLOW_MQTT_TEST_MESSAGE, 0, 1, 0);
            if (msg_id < 0) {
                ESP_LOGE(TAG, "event=PUBLISH_REQUEST_FAILED");
                xEventGroupSetBits(s_events, MQTT_FAILED_BIT);
            } else {
                ESP_LOGI(TAG, "event=PUBLISH_REQUESTED qos=1 msg_id=%d payload_logged=false",
                         msg_id);
            }
        }
        break;
    }
    case MQTT_EVENT_PUBLISHED:
        ESP_LOGI(TAG, "event=PUBLISH_ACK msg_id=%d", event->msg_id);
        xEventGroupSetBits(s_events, MQTT_PUBLISHED_BIT);
        break;
    case MQTT_EVENT_DISCONNECTED:
        ESP_LOGW(TAG, "event=DISCONNECTED");
        break;
    case MQTT_EVENT_ERROR:
        if (event->error_handle == NULL) {
            ESP_LOGE(TAG, "event=ERROR details=unavailable");
        } else if (event->error_handle->error_type == MQTT_ERROR_TYPE_TCP_TRANSPORT) {
            ESP_LOGE(TAG, "event=ERROR type=TCP_TLS esp_err=0x%x tls_err=0x%x errno=%d",
                     event->error_handle->esp_tls_last_esp_err,
                     event->error_handle->esp_tls_stack_err,
                     event->error_handle->esp_transport_sock_errno);
        } else if (event->error_handle->error_type == MQTT_ERROR_TYPE_CONNECTION_REFUSED) {
            ESP_LOGE(TAG, "event=ERROR type=CONNECTION_REFUSED code=0x%x",
                     event->error_handle->connect_return_code);
        } else {
            ESP_LOGE(TAG, "event=ERROR type=%d", event->error_handle->error_type);
        }
        xEventGroupSetBits(s_events, MQTT_FAILED_BIT);
        break;
    default:
        break;
    }
}

static esp_err_t init_wifi(void)
{
    if (strncmp(CONFIG_MSGFLOW_MQTT_BROKER_URI, "wss://", 6) != 0) {
        ESP_LOGE(TAG, "broker_config=WSS_URI_REQUIRED");
        return ESP_ERR_INVALID_ARG;
    }

    char ssid[33] = {0};
    char password[64] = {0};
    esp_err_t err = load_wifi_credentials(ssid, password);
    if (err != ESP_OK || ssid[0] == '\0' || password[0] == '\0') {
        ESP_LOGE(TAG, "wifi_config=missing_credentials source=KCONFIG_or_NVS");
        memset(password, 0, sizeof(password));
        memset(ssid, 0, sizeof(ssid));
        return ESP_ERR_INVALID_STATE;
    }

    err = esp_netif_init();
    if (err != ESP_OK && err != ESP_ERR_INVALID_STATE) return err;
    err = esp_event_loop_create_default();
    if (err != ESP_OK && err != ESP_ERR_INVALID_STATE) return err;
    s_netif = esp_netif_create_default_wifi_sta();
    if (s_netif == NULL) return ESP_ERR_NO_MEM;

    wifi_init_config_t init_config = WIFI_INIT_CONFIG_DEFAULT();
    err = esp_wifi_init(&init_config);
    if (err != ESP_OK) return err;
    err = esp_event_handler_instance_register(WIFI_EVENT, ESP_EVENT_ANY_ID,
                                              &wifi_event_handler, NULL,
                                              &s_wifi_handler);
    if (err != ESP_OK) return err;
    err = esp_event_handler_instance_register(IP_EVENT, IP_EVENT_STA_GOT_IP,
                                              &wifi_event_handler, NULL,
                                              &s_ip_handler);
    if (err != ESP_OK) return err;

    wifi_config_t config = {0};
    strlcpy((char *)config.sta.ssid, ssid, sizeof(config.sta.ssid));
    strlcpy((char *)config.sta.password, password, sizeof(config.sta.password));
    config.sta.threshold.authmode = WIFI_AUTH_WPA2_PSK;
    err = esp_wifi_set_mode(WIFI_MODE_STA);
    if (err == ESP_OK) err = esp_wifi_set_config(WIFI_IF_STA, &config);
    if (err == ESP_OK) err = esp_wifi_start();
    if (err == ESP_OK) {
        const EventBits_t started = xEventGroupWaitBits(s_events, WIFI_STARTED_BIT,
            pdFALSE, pdTRUE, pdMS_TO_TICKS(5000));
        if ((started & WIFI_STARTED_BIT) == 0) err = ESP_ERR_TIMEOUT;
    }
    if (err == ESP_OK) {
        scan_saved_access_point(ssid);
        err = esp_wifi_connect();
    }
    memset(password, 0, sizeof(password));
    memset(ssid, 0, sizeof(ssid));
    if (err != ESP_OK) return err;
    ESP_LOGI(TAG, "wifi=started credentials_logged=false");
    return ESP_OK;
}

static esp_err_t sync_trusted_time(void)
{
    const esp_sntp_config_t config =
        ESP_NETIF_SNTP_DEFAULT_CONFIG(CONFIG_MSGFLOW_MQTT_SNTP_SERVER);
    ESP_LOGI(TAG, "time_sync=START server=%s timeout_ms=%u",
             CONFIG_MSGFLOW_MQTT_SNTP_SERVER, CONFIG_MSGFLOW_MQTT_SNTP_TIMEOUT_MS);
    esp_err_t err = esp_netif_sntp_init(&config);
    if (err == ESP_OK) {
        err = esp_netif_sntp_sync_wait(pdMS_TO_TICKS(CONFIG_MSGFLOW_MQTT_SNTP_TIMEOUT_MS));
        esp_netif_sntp_deinit();
    }
    if (err == ESP_OK) ESP_LOGI(TAG, "time_sync=PASS");
    else ESP_LOGE(TAG, "time_sync=FAILED err=%s", esp_err_to_name(err));
    return err;
}

esp_err_t msgflow_mqtt_diagnostic_start(void)
{
    s_events = xEventGroupCreate();
    if (s_events == NULL) return ESP_ERR_NO_MEM;
    s_publish_requested = false;

    esp_err_t err = nvs_flash_init();
    if (err != ESP_OK && err != ESP_ERR_NVS_NO_FREE_PAGES &&
        err != ESP_ERR_NVS_NEW_VERSION_FOUND) {
        ESP_LOGE(TAG, "nvs_init=FAILED err=%s", esp_err_to_name(err));
        goto cleanup_events;
    }
    err = init_wifi();
    if (err != ESP_OK) {
        ESP_LOGE(TAG, "wifi_init=FAILED err=%s", esp_err_to_name(err));
        goto cleanup_wifi;
    }
    if ((xEventGroupWaitBits(s_events, WIFI_CONNECTED_BIT, pdFALSE, pdTRUE,
                             pdMS_TO_TICKS(CONFIG_MSGFLOW_MQTT_TEST_TIMEOUT_MS)) &
         WIFI_CONNECTED_BIT) == 0) {
        ESP_LOGE(TAG, "wifi=TIMEOUT");
        err = ESP_ERR_TIMEOUT;
        goto cleanup_wifi;
    }
    err = sync_trusted_time();
    if (err != ESP_OK) goto cleanup_wifi;

#ifdef CONFIG_MSGFLOW_DEVICE_ENROLLMENT
    err = msgflow_device_enrollment_hello();
    if (err != ESP_OK) goto cleanup_wifi;
#endif

    const esp_mqtt_client_config_t config = {
        .broker = {
            .address.uri = CONFIG_MSGFLOW_MQTT_BROKER_URI,
            .verification.crt_bundle_attach = esp_crt_bundle_attach,
        },
        .credentials = {
            .username = CONFIG_MSGFLOW_MQTT_USERNAME,
            .authentication.password = CONFIG_MSGFLOW_MQTT_PASSWORD,
        },
        .session = {
            .protocol_ver = MQTT_PROTOCOL_V_3_1_1,
            .keepalive = 60,
        },
        .network = {
            .reconnect_timeout_ms = 5000,
            .timeout_ms = 10000,
        },
        .task = {
            .stack_size = 6144,
        },
        .buffer = {
            .size = 2048,
            .out_size = 2048,
        },
    };
    s_client = esp_mqtt_client_init(&config);
    if (s_client == NULL) {
        ESP_LOGE(TAG, "client_init=FAILED");
        err = ESP_FAIL;
        goto cleanup_wifi;
    }
    err = esp_mqtt_client_register_event(s_client, ESP_EVENT_ANY_ID,
                                         mqtt_event_handler, NULL);
    if (err == ESP_OK) err = esp_mqtt_client_start(s_client);
    if (err != ESP_OK) {
        ESP_LOGE(TAG, "client_start=FAILED err=%s", esp_err_to_name(err));
        goto cleanup_client;
    }
    ESP_LOGI(TAG, "broker=CONNECTING uri_logged=false timeout_ms=%d",
             CONFIG_MSGFLOW_MQTT_TEST_TIMEOUT_MS);

    const EventBits_t result = xEventGroupWaitBits(
        s_events, MQTT_PUBLISHED_BIT | MQTT_FAILED_BIT, pdFALSE, pdFALSE,
        pdMS_TO_TICKS(CONFIG_MSGFLOW_MQTT_TEST_TIMEOUT_MS));
    if ((result & MQTT_PUBLISHED_BIT) != 0) {
        ESP_LOGI(TAG, "diagnostic=PASS broker_publish_ack=true");
        err = ESP_OK;
    } else {
        ESP_LOGE(TAG, "diagnostic=FAIL broker_publish_ack=false timeout_or_error=true");
        err = ESP_FAIL;
    }

cleanup_client:
    if (s_client != NULL) {
        (void)esp_mqtt_client_stop(s_client);
        (void)esp_mqtt_client_destroy(s_client);
        s_client = NULL;
    }
cleanup_wifi:
    if (s_wifi_handler != NULL) {
        (void)esp_event_handler_instance_unregister(WIFI_EVENT, ESP_EVENT_ANY_ID,
                                                    s_wifi_handler);
        s_wifi_handler = NULL;
    }
    if (s_ip_handler != NULL) {
        (void)esp_event_handler_instance_unregister(IP_EVENT, IP_EVENT_STA_GOT_IP,
                                                    s_ip_handler);
        s_ip_handler = NULL;
    }
    (void)esp_wifi_stop();
    (void)esp_wifi_deinit();
    if (s_netif != NULL) {
        esp_netif_destroy(s_netif);
        s_netif = NULL;
    }
    (void)esp_event_loop_delete_default();
cleanup_events:
    vEventGroupDelete(s_events);
    s_events = NULL;
    return err;
}
