#include "mqtt_device_ping.h"

#include <stdbool.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <time.h>

#include "cJSON.h"
#include "esp_crt_bundle.h"
#include "esp_event.h"
#include "esp_log.h"
#include "esp_mac.h"
#include "esp_netif.h"
#include "esp_netif_sntp.h"
#include "esp_random.h"
#include "esp_wifi.h"
#ifdef CONFIG_MSGFLOW_DEVICE_ENROLLMENT
#include "device_enrollment.h"
#endif
#include "freertos/FreeRTOS.h"
#include "freertos/event_groups.h"
#include "mqtt_client.h"
#include "nvs_flash.h"
#include "sdkconfig.h"

static const char *TAG = "mqtt_device_ping";

#define WIFI_CONNECTED_BIT BIT0
#define MQTT_SUBSCRIBED_BIT BIT1
#define PING_ACKED_BIT BIT2
#define MQTT_FAILED_BIT BIT3
#define COMMAND_BUFFER_SIZE 512
#define MAX_COMMAND_TTL_SECONDS 300

static EventGroupHandle_t s_events;
static esp_mqtt_client_handle_t s_client;
static esp_netif_t *s_netif;
static esp_event_handler_instance_t s_wifi_handler;
static esp_event_handler_instance_t s_ip_handler;
static char s_device_uid[24];
static char s_command_topic[160];
static char s_result_topic[160];
static char s_command_payload[COMMAND_BUFFER_SIZE];
static int s_result_msg_id = -1;
static bool s_ping_accepted;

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
    (void)data;
    if (base == WIFI_EVENT && id == WIFI_EVENT_STA_START) {
        ESP_LOGI(TAG, "wifi_event=STA_START action=connect");
        (void)esp_wifi_connect();
    } else if (base == WIFI_EVENT && id == WIFI_EVENT_STA_DISCONNECTED) {
        ESP_LOGW(TAG, "wifi_event=DISCONNECTED reconnect=bounded_by_test_deadline");
        xEventGroupClearBits(s_events, WIFI_CONNECTED_BIT);
        (void)esp_wifi_connect();
    } else if (base == IP_EVENT && id == IP_EVENT_STA_GOT_IP) {
        ESP_LOGI(TAG, "wifi_event=GOT_IP");
        xEventGroupSetBits(s_events, WIFI_CONNECTED_BIT);
    }
}

static esp_err_t init_wifi(void)
{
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
    if (err != ESP_OK && err != ESP_ERR_INVALID_STATE) goto done;
    err = esp_event_loop_create_default();
    if (err != ESP_OK && err != ESP_ERR_INVALID_STATE) goto done;
    s_netif = esp_netif_create_default_wifi_sta();
    if (s_netif == NULL) { err = ESP_ERR_NO_MEM; goto done; }
    wifi_init_config_t wifi_init = WIFI_INIT_CONFIG_DEFAULT();
    err = esp_wifi_init(&wifi_init);
    if (err != ESP_OK) goto done;
    err = esp_event_handler_instance_register(WIFI_EVENT, ESP_EVENT_ANY_ID,
        &wifi_event_handler, NULL, &s_wifi_handler);
    if (err != ESP_OK) goto done;
    err = esp_event_handler_instance_register(IP_EVENT, IP_EVENT_STA_GOT_IP,
        &wifi_event_handler, NULL, &s_ip_handler);
    if (err != ESP_OK) goto done;

    wifi_config_t config = {0};
    strlcpy((char *)config.sta.ssid, ssid, sizeof(config.sta.ssid));
    strlcpy((char *)config.sta.password, password, sizeof(config.sta.password));
    config.sta.threshold.authmode = WIFI_AUTH_WPA2_PSK;
    err = esp_wifi_set_mode(WIFI_MODE_STA);
    if (err == ESP_OK) err = esp_wifi_set_config(WIFI_IF_STA, &config);
    if (err == ESP_OK) err = esp_wifi_start();
    if (err == ESP_OK) ESP_LOGI(TAG, "wifi=STARTED credentials_logged=false");
done:
    memset(password, 0, sizeof(password));
    memset(ssid, 0, sizeof(ssid));
    return err;
}

static esp_err_t sync_trusted_time(void)
{
    const esp_sntp_config_t config =
        ESP_NETIF_SNTP_DEFAULT_CONFIG(CONFIG_MSGFLOW_MQTT_SNTP_SERVER);
    ESP_LOGI(TAG, "time_sync=START timeout_ms=%u", CONFIG_MSGFLOW_MQTT_SNTP_TIMEOUT_MS);
    esp_err_t err = esp_netif_sntp_init(&config);
    if (err == ESP_OK) {
        err = esp_netif_sntp_sync_wait(pdMS_TO_TICKS(CONFIG_MSGFLOW_MQTT_SNTP_TIMEOUT_MS));
        esp_netif_sntp_deinit();
    }
    if (err == ESP_OK) ESP_LOGI(TAG, "time_sync=PASS");
    else ESP_LOGE(TAG, "time_sync=FAILED error=%s", esp_err_to_name(err));
    return err;
}

static bool valid_uuid(const char *value)
{
    if (value == NULL || strlen(value) != 36) return false;
    for (size_t i = 0; i < 36; ++i) {
        if (i == 8 || i == 13 || i == 18 || i == 23) {
            if (value[i] != '-') return false;
        } else if (!((value[i] >= '0' && value[i] <= '9') ||
                     (value[i] >= 'a' && value[i] <= 'f'))) return false;
    }
    return value[14] == '4' &&
        (value[19] == '8' || value[19] == '9' || value[19] == 'a' || value[19] == 'b');
}

static bool parse_ping(const char *payload, size_t length, char command_id[37])
{
    cJSON *root = cJSON_ParseWithLength(payload, length);
    if (!cJSON_IsObject(root) || cJSON_GetArraySize(root) != 4) {
        cJSON_Delete(root);
        return false;
    }
    const cJSON *version = cJSON_GetObjectItemCaseSensitive(root, "version");
    const cJSON *type = cJSON_GetObjectItemCaseSensitive(root, "type");
    const cJSON *id = cJSON_GetObjectItemCaseSensitive(root, "command_id");
    const cJSON *expires = cJSON_GetObjectItemCaseSensitive(root, "expires_at");
    const time_t now = time(NULL);
    const bool valid = cJSON_IsNumber(version) && version->valueint == 1 &&
        cJSON_IsString(type) && strcmp(type->valuestring, "device.ping") == 0 &&
        cJSON_IsString(id) && valid_uuid(id->valuestring) &&
        cJSON_IsNumber(expires) && expires->valuedouble > (double)now &&
        expires->valuedouble <= (double)now + MAX_COMMAND_TTL_SECONDS;
    if (valid) strlcpy(command_id, id->valuestring, 37);
    cJSON_Delete(root);
    return valid;
}

static void make_event_uuid(char output[37])
{
    uint8_t bytes[16];
    esp_fill_random(bytes, sizeof(bytes));
    bytes[6] = (uint8_t)((bytes[6] & 0x0f) | 0x40);
    bytes[8] = (uint8_t)((bytes[8] & 0x3f) | 0x80);
    snprintf(output, 37,
        "%02x%02x%02x%02x-%02x%02x-%02x%02x-%02x%02x-%02x%02x%02x%02x%02x%02x",
        bytes[0], bytes[1], bytes[2], bytes[3], bytes[4], bytes[5], bytes[6], bytes[7],
        bytes[8], bytes[9], bytes[10], bytes[11], bytes[12], bytes[13], bytes[14], bytes[15]);
    memset(bytes, 0, sizeof(bytes));
}

static void handle_ping(const char *payload, size_t length)
{
    if (s_ping_accepted) {
        ESP_LOGW(TAG, "command=IGNORED reason=ONE_SHOT_COMPLETE no_modem_or_sms=true");
        return;
    }
    char command_id[37] = {0};
    if (!parse_ping(payload, length, command_id)) {
        ESP_LOGW(TAG, "command=REJECTED reason=SCHEMA_OR_EXPIRY");
        return;
    }
    s_ping_accepted = true;
    char event_id[37] = {0};
    make_event_uuid(event_id);
    cJSON *event = cJSON_CreateObject();
    if (event == NULL ||
        !cJSON_AddNumberToObject(event, "version", 1) ||
        !cJSON_AddStringToObject(event, "type", "device.ping.result") ||
        !cJSON_AddStringToObject(event, "event_id", event_id) ||
        !cJSON_AddStringToObject(event, "command_id", command_id) ||
        !cJSON_AddStringToObject(event, "status", "PONG")) {
        cJSON_Delete(event);
        ESP_LOGE(TAG, "result=SERIALIZE_FAILED");
        xEventGroupSetBits(s_events, MQTT_FAILED_BIT);
        return;
    }
    char *serialized = cJSON_PrintUnformatted(event);
    cJSON_Delete(event);
    if (serialized == NULL) {
        ESP_LOGE(TAG, "result=SERIALIZE_FAILED");
        xEventGroupSetBits(s_events, MQTT_FAILED_BIT);
        return;
    }
    xEventGroupClearBits(s_events, PING_ACKED_BIT);
    s_result_msg_id = esp_mqtt_client_publish(s_client, s_result_topic, serialized, 0, 1, 0);
    cJSON_free(serialized);
    memset(command_id, 0, sizeof(command_id));
    memset(event_id, 0, sizeof(event_id));
    if (s_result_msg_id < 0) {
        ESP_LOGE(TAG, "result_publish=REQUEST_FAILED");
        xEventGroupSetBits(s_events, MQTT_FAILED_BIT);
        return;
    }
    ESP_LOGI(TAG, "result_publish=REQUESTED qos=1 payload_logged=false");
}

static void mqtt_event_handler(void *arg, esp_event_base_t base, int32_t id, void *data)
{
    (void)arg;
    (void)base;
    esp_mqtt_event_handle_t event = data;
    switch ((esp_mqtt_event_id_t)id) {
    case MQTT_EVENT_CONNECTED: {
        ESP_LOGI(TAG, "broker=CONNECTED tls=verified");
        const int msg_id = esp_mqtt_client_subscribe(event->client, s_command_topic, 1);
        if (msg_id < 0) {
            ESP_LOGE(TAG, "command_subscribe=REQUEST_FAILED");
            xEventGroupSetBits(s_events, MQTT_FAILED_BIT);
        } else ESP_LOGI(TAG, "command_subscribe=REQUESTED qos=1");
        break;
    }
    case MQTT_EVENT_SUBSCRIBED:
        ESP_LOGI(TAG, "command_subscribe=ACK qos=1");
        xEventGroupSetBits(s_events, MQTT_SUBSCRIBED_BIT);
        break;
    case MQTT_EVENT_DATA:
        if (event->topic == NULL || event->data == NULL ||
            event->topic_len != (int)strlen(s_command_topic) ||
            memcmp(event->topic, s_command_topic, strlen(s_command_topic)) != 0 ||
            event->current_data_offset != 0 || event->data_len != event->total_data_len ||
            event->data_len <= 0 || event->data_len >= COMMAND_BUFFER_SIZE) {
            ESP_LOGW(TAG, "command=REJECTED reason=TOPIC_OR_FRAGMENTED_OR_SIZE");
            break;
        }
        memcpy(s_command_payload, event->data, (size_t)event->data_len);
        s_command_payload[event->data_len] = '\0';
        handle_ping(s_command_payload, (size_t)event->data_len);
        memset(s_command_payload, 0, sizeof(s_command_payload));
        break;
    case MQTT_EVENT_PUBLISHED:
        if (event->msg_id == s_result_msg_id) {
            s_result_msg_id = -1;
            ESP_LOGI(TAG, "result_publish=PUBACK command=PING device_sms=false");
            xEventGroupSetBits(s_events, PING_ACKED_BIT);
        }
        break;
    case MQTT_EVENT_DISCONNECTED:
        ESP_LOGW(TAG, "broker=DISCONNECTED");
        break;
    case MQTT_EVENT_ERROR:
        ESP_LOGE(TAG, "broker=ERROR detail=redacted");
        xEventGroupSetBits(s_events, MQTT_FAILED_BIT);
        break;
    default:
        break;
    }
}

static esp_err_t configure_identity_topics(void)
{
    uint8_t mac[6] = {0};
    esp_err_t err = esp_read_mac(mac, ESP_MAC_WIFI_STA);
    if (err != ESP_OK) return err;
    snprintf(s_device_uid, sizeof(s_device_uid), "esp32-%02x%02x%02x%02x%02x%02x",
        mac[0], mac[1], mac[2], mac[3], mac[4], mac[5]);
    memset(mac, 0, sizeof(mac));
    const int command_len = snprintf(s_command_topic, sizeof(s_command_topic),
        "smsrelay/v1/devices/%s/commands", s_device_uid);
    const int result_len = snprintf(s_result_topic, sizeof(s_result_topic),
        "smsrelay/v1/devices/%s/events/device", s_device_uid);
    if (command_len < 0 || (size_t)command_len >= sizeof(s_command_topic) ||
        result_len < 0 || (size_t)result_len >= sizeof(s_result_topic)) return ESP_ERR_INVALID_SIZE;
    ESP_LOGI(TAG, "identity=MAC_DERIVED uid_logged=false acl_scope=device_only");
    return ESP_OK;
}

esp_err_t msgflow_mqtt_device_ping_test_start(void)
{
    if (CONFIG_MSGFLOW_MQTT_USERNAME[0] == '\0' || CONFIG_MSGFLOW_MQTT_PASSWORD[0] == '\0') {
        ESP_LOGE(TAG, "mqtt_credentials=missing_device_principal_required");
        return ESP_ERR_INVALID_STATE;
    }
    if (strncmp(CONFIG_MSGFLOW_MQTT_BROKER_URI, "wss://", 6) != 0) {
        ESP_LOGE(TAG, "broker_config=WSS_URI_REQUIRED");
        return ESP_ERR_INVALID_ARG;
    }
    esp_err_t err = configure_identity_topics();
    if (err != ESP_OK) return err;
    s_events = xEventGroupCreate();
    if (s_events == NULL) return ESP_ERR_NO_MEM;
    s_ping_accepted = false;
    s_result_msg_id = -1;

    err = nvs_flash_init();
    if (err != ESP_OK) {
        ESP_LOGE(TAG, "nvs_init=FAILED err=%s automatic_erase=false", esp_err_to_name(err));
        goto cleanup_events;
    }
    err = init_wifi();
    if (err != ESP_OK) goto cleanup_network;
    if ((xEventGroupWaitBits(s_events, WIFI_CONNECTED_BIT, pdFALSE, pdTRUE,
        pdMS_TO_TICKS(CONFIG_MSGFLOW_MQTT_TEST_TIMEOUT_MS)) & WIFI_CONNECTED_BIT) == 0) {
        ESP_LOGE(TAG, "wifi=TIMEOUT command_not_attempted=true");
        err = ESP_ERR_TIMEOUT;
        goto cleanup_network;
    }
    err = sync_trusted_time();
    if (err != ESP_OK) goto cleanup_network;

#ifdef CONFIG_MSGFLOW_DEVICE_ENROLLMENT
    err = msgflow_device_enrollment_hello();
    if (err != ESP_OK) goto cleanup_network;
#endif

    const esp_mqtt_client_config_t config = {
        .broker = { .address.uri = CONFIG_MSGFLOW_MQTT_BROKER_URI,
                    .verification.crt_bundle_attach = esp_crt_bundle_attach },
        .credentials = { .username = CONFIG_MSGFLOW_MQTT_USERNAME,
                         .authentication.password = CONFIG_MSGFLOW_MQTT_PASSWORD,
                         .client_id = s_device_uid },
        .session = { .protocol_ver = MQTT_PROTOCOL_V_3_1_1, .keepalive = 60 },
        .network = { .reconnect_timeout_ms = 5000, .timeout_ms = 10000 },
        .task = { .stack_size = 6144 },
        .buffer = { .size = 2048, .out_size = 2048 },
    };
    s_client = esp_mqtt_client_init(&config);
    if (s_client == NULL) { err = ESP_ERR_NO_MEM; goto cleanup_network; }
    err = esp_mqtt_client_register_event(s_client, ESP_EVENT_ANY_ID, mqtt_event_handler, NULL);
    if (err == ESP_OK) err = esp_mqtt_client_start(s_client);
    if (err != ESP_OK) goto cleanup_client;
    ESP_LOGI(TAG, "broker=CONNECTING transport=wss tls_verification=required sms_enabled=false");

    EventBits_t bits = xEventGroupWaitBits(s_events, MQTT_SUBSCRIBED_BIT | MQTT_FAILED_BIT,
        pdFALSE, pdFALSE, pdMS_TO_TICKS(CONFIG_MSGFLOW_MQTT_TEST_TIMEOUT_MS));
    if ((bits & MQTT_SUBSCRIBED_BIT) == 0) {
        ESP_LOGE(TAG, "command_subscribe=FAILED sms_enabled=false");
        err = ESP_FAIL;
        goto cleanup_client;
    }
    bits = xEventGroupWaitBits(s_events, PING_ACKED_BIT | MQTT_FAILED_BIT,
        pdFALSE, pdFALSE, pdMS_TO_TICKS(CONFIG_MSGFLOW_MQTT_TEST_TIMEOUT_MS));
    if ((bits & PING_ACKED_BIT) != 0) {
        ESP_LOGI(TAG, "DEVICE_PING_PASS broker_ack=true sms_sent=false");
        err = ESP_OK;
    } else {
        ESP_LOGW(TAG, "DEVICE_PING_INCOMPLETE response_ack=false sms_sent=false");
        err = ESP_ERR_TIMEOUT;
    }

cleanup_client:
    if (s_client != NULL) {
        (void)esp_mqtt_client_stop(s_client);
        (void)esp_mqtt_client_destroy(s_client);
        s_client = NULL;
    }
cleanup_network:
    if (s_wifi_handler != NULL) {
        (void)esp_event_handler_instance_unregister(WIFI_EVENT, ESP_EVENT_ANY_ID, s_wifi_handler);
        s_wifi_handler = NULL;
    }
    if (s_ip_handler != NULL) {
        (void)esp_event_handler_instance_unregister(IP_EVENT, IP_EVENT_STA_GOT_IP, s_ip_handler);
        s_ip_handler = NULL;
    }
    (void)esp_wifi_stop();
    (void)esp_wifi_deinit();
    if (s_netif != NULL) { esp_netif_destroy(s_netif); s_netif = NULL; }
    (void)esp_event_loop_delete_default();
cleanup_events:
    vEventGroupDelete(s_events);
    s_events = NULL;
    memset(s_device_uid, 0, sizeof(s_device_uid));
    memset(s_command_topic, 0, sizeof(s_command_topic));
    memset(s_result_topic, 0, sizeof(s_result_topic));
    memset(s_command_payload, 0, sizeof(s_command_payload));
    return err;
}
