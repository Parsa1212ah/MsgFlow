#include "mqtt_sms_test.h"

#include <stdbool.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#include "cJSON.h"
#include "esp_crt_bundle.h"
#include "esp_event.h"
#include "esp_log.h"
#include "esp_netif.h"
#include "esp_netif_sntp.h"
#include "esp_wifi.h"
#include "freertos/FreeRTOS.h"
#include "freertos/event_groups.h"
#include "freertos/task.h"
#include "mqtt_client.h"
#include "nvs_flash.h"
#include "sdkconfig.h"
#include "board_support.h"

static const char *TAG = "mqtt_sms_test";
static const char COMMAND_TOPIC[] = "smsrelay/v1/devices/diagnostic/command";
static const char RESULT_TOPIC[] = "smsrelay/v1/devices/diagnostic/events/test-sms";

#define WIFI_CONNECTED_BIT BIT0
#define MQTT_SUBSCRIBED_BIT BIT1
#define COMMAND_COMPLETE_BIT BIT2
#define MQTT_FAILURE_BIT BIT3
#define RESULT_PUBLISHED_BIT BIT4
#define COMMAND_BUFFER_SIZE 1024
#define SMS_MESSAGE_MAX_BYTES 512

static EventGroupHandle_t s_events;
static esp_mqtt_client_handle_t s_client;
static esp_netif_t *s_netif;
static esp_event_handler_instance_t s_wifi_handler;
static esp_event_handler_instance_t s_ip_handler;
static bool s_worker_started;
static int s_result_msg_id = -1;

typedef struct {
    char command_id[37];
    char *message;
} panel_command_request_t;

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
        ESP_LOGW(TAG, "wifi_event=DISCONNECTED retry=bounded_by_test_deadline");
        xEventGroupClearBits(s_events, WIFI_CONNECTED_BIT);
        (void)esp_wifi_connect();
    } else if (base == IP_EVENT && id == IP_EVENT_STA_GOT_IP) {
        xEventGroupSetBits(s_events, WIFI_CONNECTED_BIT);
        ESP_LOGI(TAG, "wifi_event=GOT_IP");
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
    if (err != ESP_OK && err != ESP_ERR_INVALID_STATE) goto done;
    err = esp_event_loop_create_default();
    if (err != ESP_OK && err != ESP_ERR_INVALID_STATE) goto done;
    s_netif = esp_netif_create_default_wifi_sta();
    if (s_netif == NULL) { err = ESP_ERR_NO_MEM; goto done; }
    wifi_init_config_t init_config = WIFI_INIT_CONFIG_DEFAULT();
    err = esp_wifi_init(&init_config);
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
    if (err == ESP_OK) ESP_LOGI(TAG, "wifi=started credentials_logged=false");
done:
    memset(password, 0, sizeof(password));
    memset(ssid, 0, sizeof(ssid));
    return err;
}

static bool valid_uuid(const char *value)
{
    if (!value || strlen(value) != 36) return false;
    for (size_t i = 0; i < 36; ++i) {
        if (i == 8 || i == 13 || i == 18 || i == 23) {
            if (value[i] != '-') return false;
        } else if (!((value[i] >= '0' && value[i] <= '9') ||
                     (value[i] >= 'a' && value[i] <= 'f'))) return false;
    }
    return true;
}

static bool parse_command(const char *payload, size_t length, char command_id[37], char **message_out)
{
    cJSON *root = cJSON_ParseWithLength(payload, length);
    if (!cJSON_IsObject(root) || cJSON_GetArraySize(root) != 4) {
        cJSON_Delete(root);
        return false;
    }
    const cJSON *version = cJSON_GetObjectItemCaseSensitive(root, "version");
    const cJSON *type = cJSON_GetObjectItemCaseSensitive(root, "type");
    const cJSON *id = cJSON_GetObjectItemCaseSensitive(root, "command_id");
    const cJSON *message = cJSON_GetObjectItemCaseSensitive(root, "message");
    const bool valid = cJSON_IsNumber(version) && version->valueint == 2 &&
        cJSON_IsString(type) && strcmp(type->valuestring, "sms.test.send") == 0 &&
        cJSON_IsString(id) && valid_uuid(id->valuestring) &&
        cJSON_IsString(message) && message->valuestring[0] &&
        strlen(message->valuestring) <= SMS_MESSAGE_MAX_BYTES;
    if (valid) {
        strlcpy(command_id, id->valuestring, 37);
        *message_out = strdup(message->valuestring);
        if (!*message_out) {
            cJSON_Delete(root);
            return false;
        }
    }
    cJSON_Delete(root);
    return valid;
}

static void publish_result(const char *command_id, const char *status)
{
    cJSON *event = cJSON_CreateObject();
    if (!event) {
        ESP_LOGE(TAG, "result_event=NO_MEMORY status_redacted=true");
        xEventGroupSetBits(s_events, MQTT_FAILURE_BIT | COMMAND_COMPLETE_BIT);
        return;
    }
    cJSON_AddStringToObject(event, "command_id", command_id);
    cJSON_AddNumberToObject(event, "version", 2);
    cJSON_AddStringToObject(event, "status", status);
    cJSON_AddBoolToObject(event, "receipt_verified", false);
    char *payload = cJSON_PrintUnformatted(event);
    cJSON_Delete(event);
    if (!payload) {
        ESP_LOGE(TAG, "result_event=SERIALIZE_FAILED");
        xEventGroupSetBits(s_events, MQTT_FAILURE_BIT | COMMAND_COMPLETE_BIT);
        return;
    }
    xEventGroupClearBits(s_events, RESULT_PUBLISHED_BIT);
    s_result_msg_id = esp_mqtt_client_publish(s_client, RESULT_TOPIC, payload, 0, 1, 0);
    cJSON_free(payload);
    if (s_result_msg_id < 0) {
        ESP_LOGE(TAG, "result_publish=FAILED modem_outcome=%s", status);
        xEventGroupSetBits(s_events, MQTT_FAILURE_BIT | COMMAND_COMPLETE_BIT);
        return;
    }
    ESP_LOGI(TAG, "result_publish=REQUESTED qos=1 status=%s", status);
    const EventBits_t bits = xEventGroupWaitBits(s_events,
        RESULT_PUBLISHED_BIT | MQTT_FAILURE_BIT, pdFALSE, pdFALSE, pdMS_TO_TICKS(10000));
    if (bits & RESULT_PUBLISHED_BIT) {
        ESP_LOGI(TAG, "result_publish=PUBACK receipt_verified=false");
    } else {
        ESP_LOGE(TAG, "result_publish=ACK_UNKNOWN modem_status=%s no_retry=true", status);
    }
}

static void command_worker(void *arg)
{
    panel_command_request_t *request = arg;
    char command_id[37];
    strlcpy(command_id, request->command_id, sizeof(command_id));
    char *message = request->message;
    free(request);
    ESP_LOGW(TAG, "panel_command=ACCEPTED at_preflight=START message_and_destination=REDACTED");
    const esp_err_t preflight = board_sim800c_at_diagnostic();
    const char *status = "NOT_SUBMITTED";
    if (preflight == ESP_OK) {
        ESP_LOGI(TAG, "at_preflight=PASS panel_sms=START");
        (void)board_sim800c_panel_sms_test(command_id, message, &status);
    } else {
        ESP_LOGE(TAG, "at_preflight=FAILED sms_submission=NOT_STARTED error=%s",
                 esp_err_to_name(preflight));
    }
    publish_result(command_id, status);
    memset(command_id, 0, sizeof(command_id));
    if (message) {
        memset(message, 0, strlen(message));
        free(message);
    }
    xEventGroupSetBits(s_events, COMMAND_COMPLETE_BIT);
    vTaskDelete(NULL);
}

static void mqtt_event_handler(void *arg, esp_event_base_t base, int32_t id, void *data)
{
    (void)arg;
    (void)base;
    esp_mqtt_event_handle_t event = data;
    switch ((esp_mqtt_event_id_t)id) {
    case MQTT_EVENT_CONNECTED: {
        const int msg_id = esp_mqtt_client_subscribe(event->client, COMMAND_TOPIC, 1);
        if (msg_id < 0) {
            ESP_LOGE(TAG, "command_subscribe=REQUEST_FAILED");
            xEventGroupSetBits(s_events, MQTT_FAILURE_BIT);
        } else ESP_LOGI(TAG, "command_subscribe=REQUESTED qos=1");
        break;
    }
    case MQTT_EVENT_SUBSCRIBED:
        ESP_LOGI(TAG, "command_subscribe=ACK qos=1");
        xEventGroupSetBits(s_events, MQTT_SUBSCRIBED_BIT);
        break;
    case MQTT_EVENT_DATA: {
        if (event->topic_len != (int)strlen(COMMAND_TOPIC) ||
            memcmp(event->topic, COMMAND_TOPIC, strlen(COMMAND_TOPIC)) != 0 ||
            event->current_data_offset != 0 || event->data_len <= 0 ||
            event->data_len >= COMMAND_BUFFER_SIZE) {
            ESP_LOGW(TAG, "command=REJECTED reason=TOPIC_OR_SIZE");
            break;
        }
        char command_id[37] = {0};
        char *message = NULL;
        if (!parse_command(event->data, (size_t)event->data_len, command_id, &message)) {
            ESP_LOGW(TAG, "command=REJECTED reason=SCHEMA");
            break;
        }
        if (s_worker_started) {
            free(message);
            ESP_LOGW(TAG, "command=REJECTED reason=ONE_SHOT_BUSY no_resend=true");
            break;
        }
        panel_command_request_t *copy = calloc(1, sizeof(*copy));
        if (!copy) {
            free(message);
            ESP_LOGE(TAG, "command=REJECTED reason=NO_MEMORY");
            break;
        }
        strlcpy(copy->command_id, command_id, sizeof(copy->command_id));
        copy->message = message;
        s_worker_started = true;
        if (xTaskCreate(command_worker, "panel_sms_worker", 8192, copy, 5, NULL) != pdPASS) {
            free(copy->message);
            free(copy);
            s_worker_started = false;
            ESP_LOGE(TAG, "command=REJECTED reason=TASK_CREATE_FAILED no_SMS_started=true");
        } else {
            ESP_LOGW(TAG, "command=QUEUED command_id_valid=true auto_retry=false");
        }
        memset(command_id, 0, sizeof(command_id));
        break;
    }
    case MQTT_EVENT_PUBLISHED:
        if (event->msg_id == s_result_msg_id) {
            s_result_msg_id = -1;
            xEventGroupSetBits(s_events, RESULT_PUBLISHED_BIT);
        }
        break;
    case MQTT_EVENT_DISCONNECTED:
        ESP_LOGW(TAG, "broker=DISCONNECTED");
        break;
    case MQTT_EVENT_ERROR:
        ESP_LOGE(TAG, "broker=ERROR details=redacted");
        xEventGroupSetBits(s_events, MQTT_FAILURE_BIT);
        break;
    default:
        break;
    }
}

static esp_err_t sync_time(void)
{
    const esp_sntp_config_t config = ESP_NETIF_SNTP_DEFAULT_CONFIG(CONFIG_MSGFLOW_MQTT_SNTP_SERVER);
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

esp_err_t msgflow_mqtt_sms_test_start(void)
{
    s_events = xEventGroupCreate();
    if (!s_events) return ESP_ERR_NO_MEM;
    esp_err_t err = nvs_flash_init();
    if (err != ESP_OK) {
        ESP_LOGE(TAG, "nvs_init=FAILED error=%s; automatic erase disabled", esp_err_to_name(err));
        goto cleanup_events;
    }
    err = init_wifi();
    if (err != ESP_OK) goto cleanup_network;
    if ((xEventGroupWaitBits(s_events, WIFI_CONNECTED_BIT, pdFALSE, pdTRUE,
         pdMS_TO_TICKS(30000)) & WIFI_CONNECTED_BIT) == 0) {
        ESP_LOGE(TAG, "wifi=TIMEOUT; no command or SMS attempted");
        err = ESP_ERR_TIMEOUT;
        goto cleanup_network;
    }
    err = sync_time();
    if (err != ESP_OK) goto cleanup_network;

    const esp_mqtt_client_config_t config = {
        .broker = { .address.uri = CONFIG_MSGFLOW_MQTT_BROKER_URI,
                    .verification.crt_bundle_attach = esp_crt_bundle_attach },
        .credentials = { .username = CONFIG_MSGFLOW_MQTT_USERNAME,
                         .authentication.password = CONFIG_MSGFLOW_MQTT_PASSWORD },
        .session = { .protocol_ver = MQTT_PROTOCOL_V_3_1_1, .keepalive = 60 },
        .network = { .reconnect_timeout_ms = 5000, .timeout_ms = 10000 },
        .task = { .stack_size = 6144 },
        .buffer = { .size = 2048, .out_size = 2048 },
    };
    s_client = esp_mqtt_client_init(&config);
    if (!s_client) { err = ESP_ERR_NO_MEM; goto cleanup_network; }
    err = esp_mqtt_client_register_event(s_client, ESP_EVENT_ANY_ID, mqtt_event_handler, NULL);
    if (err == ESP_OK) err = esp_mqtt_client_start(s_client);
    if (err != ESP_OK) goto cleanup_client;
    ESP_LOGI(TAG, "broker=CONNECTING transport=wss tls_verification=required command=WAITING");
    EventBits_t bits = xEventGroupWaitBits(s_events, MQTT_SUBSCRIBED_BIT | MQTT_FAILURE_BIT,
        pdFALSE, pdFALSE, pdMS_TO_TICKS(30000));
    if ((bits & MQTT_SUBSCRIBED_BIT) == 0) {
        ESP_LOGE(TAG, "command_subscribe=FAILED no_SMS_attempted=true");
        err = ESP_FAIL;
        goto cleanup_client;
    }
    bits = xEventGroupWaitBits(s_events, COMMAND_COMPLETE_BIT | MQTT_FAILURE_BIT,
        pdFALSE, pdFALSE, pdMS_TO_TICKS(CONFIG_MSGFLOW_MQTT_TEST_TIMEOUT_MS));
    if (bits & COMMAND_COMPLETE_BIT) {
        ESP_LOGI(TAG, "panel_sms_test=COMPLETE receipt_verified=false");
        err = ESP_OK;
    } else if (s_worker_started) {
        ESP_LOGE(TAG, "panel_sms_test=OUTCOME_UNKNOWN no_retry=true");
        err = ESP_ERR_TIMEOUT;
    } else {
        ESP_LOGW(TAG, "panel_sms_test=NO_COMMAND timeout=true no_SMS_attempted=true");
        err = ESP_ERR_TIMEOUT;
    }

cleanup_client:
    if (s_client) {
        (void)esp_mqtt_client_stop(s_client);
        (void)esp_mqtt_client_destroy(s_client);
        s_client = NULL;
    }
cleanup_network:
    if (s_wifi_handler) {
        (void)esp_event_handler_instance_unregister(WIFI_EVENT, ESP_EVENT_ANY_ID, s_wifi_handler);
        s_wifi_handler = NULL;
    }
    if (s_ip_handler) {
        (void)esp_event_handler_instance_unregister(IP_EVENT, IP_EVENT_STA_GOT_IP, s_ip_handler);
        s_ip_handler = NULL;
    }
    (void)esp_wifi_stop();
    (void)esp_wifi_deinit();
    if (s_netif) { esp_netif_destroy(s_netif); s_netif = NULL; }
    (void)esp_event_loop_delete_default();
cleanup_events:
    vEventGroupDelete(s_events);
    s_events = NULL;
    return err;
}
