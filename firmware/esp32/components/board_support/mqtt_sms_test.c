#include "mqtt_sms_test.h"
#include "driver/gpio.h"
#include "esp_timer.h"
#include "esp_task_wdt.h"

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
#include "esp_random.h"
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
#include "phone_normalization.h"

static const char *TAG = "mqtt_sms_test";

#define WIFI_CONNECTED_BIT BIT0
#define MQTT_SUBSCRIBED_BIT BIT1
#define MQTT_FAILURE_BIT BIT2
#define RESULT_PUBLISHED_BIT BIT3
#define DEVICE_STATUS_PUBLISHED_BIT BIT4
#define RESULT_ACK_RECEIVED_BIT BIT5
#define MQTT_SUBSCRIPTION_CHANGED_BIT BIT6
#define RESULT_ACK_QUEUE_CAPACITY BOARD_PANEL_RESULT_CAPACITY
#define COMMAND_BUFFER_SIZE 1024
#define SMS_MESSAGE_MAX_BYTES 512
#define MAX_COMMAND_TTL_SECONDS 300
#define WIFI_RETRY_LOG_INTERVAL_MS 30000
#define MQTT_SUBSCRIBE_RETRY_INTERVAL_MS 5000
#define DEVICE_HEARTBEAT_INTERVAL_MS 30000

static EventGroupHandle_t s_events;
static esp_mqtt_client_handle_t s_client;
static esp_netif_t *s_netif;
static esp_event_handler_instance_t s_wifi_handler;
static esp_event_handler_instance_t s_ip_handler;
static volatile bool s_command_busy;
static volatile unsigned s_commands_completed;
static volatile bool s_broker_connected;
static volatile bool s_session_open;
static int s_result_msg_id = -1;
static volatile int s_device_status_msg_id = -1;
static volatile int s_ping_result_msg_id = -1;
static volatile TickType_t s_last_subscribe_attempt;
static volatile bool s_accepting_commands;
static volatile bool s_result_recovery_ready;
static volatile bool s_recovery_requested;
static QueueHandle_t s_result_ack_queue;
static portMUX_TYPE s_command_mux = portMUX_INITIALIZER_UNLOCKED;
static char s_device_uid[24];
static char s_command_topic[160];
static char s_message_result_topic[160];
static char s_device_event_topic[160];
/* Result records can exceed the remaining app_main task stack; keep them static. */
static board_panel_result_t s_pending_results[BOARD_PANEL_RESULT_CAPACITY];

typedef struct {
    char command_id[37];
    char event_id[37];
} panel_result_ack_t;

typedef struct {
    char command_id[37];
    char recipient[MSGFLOW_E164_MAX_CHARS];
    char *message;
    int64_t expires_at;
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

#if defined(CONFIG_MSGFLOW_MQTT_DEVICE_SERVICE)
#define WIFI_LED GPIO_NUM_18
#define ONLINE_LED GPIO_NUM_19
static bool leds_ready;
static int64_t heartbeat_ack_us;

static void set_heartbeat_ack(int64_t timestamp)
{
    portENTER_CRITICAL(&s_command_mux);
    heartbeat_ack_us = timestamp;
    portEXIT_CRITICAL(&s_command_mux);
}

static void update_leds(void)
{
    if (!leds_ready) return;
    const EventBits_t bits = xEventGroupGetBits(s_events);
    const bool wifi = (bits & WIFI_CONNECTED_BIT) != 0;
    portENTER_CRITICAL(&s_command_mux);
    const int64_t ack = heartbeat_ack_us;
    portEXIT_CRITICAL(&s_command_mux);
    gpio_set_level(WIFI_LED, wifi);
    gpio_set_level(ONLINE_LED, wifi && (bits & MQTT_SUBSCRIBED_BIT) &&
                   ack > 0 && esp_timer_get_time() - ack < 90000000LL);
}
#endif

static void wifi_event_handler(void *arg, esp_event_base_t base, int32_t id, void *data)
{
    (void)arg;
    (void)data;
    if (base == WIFI_EVENT && id == WIFI_EVENT_STA_START) {
        ESP_LOGI(TAG, "wifi_event=STA_START action=connect");
        (void)esp_wifi_connect();
    } else if (base == WIFI_EVENT && id == WIFI_EVENT_STA_DISCONNECTED) {
        ESP_LOGW(TAG, "wifi_event=DISCONNECTED reconnect=automatic_retry_enabled credentials_logged=false");
        xEventGroupClearBits(s_events, WIFI_CONNECTED_BIT);
#if defined(CONFIG_MSGFLOW_MQTT_DEVICE_SERVICE)
        set_heartbeat_ack(0);
        update_leds();
#endif
        (void)esp_wifi_connect();
    } else if (base == IP_EVENT && id == IP_EVENT_STA_LOST_IP) {
        xEventGroupClearBits(s_events, WIFI_CONNECTED_BIT);
#if defined(CONFIG_MSGFLOW_MQTT_DEVICE_SERVICE)
        set_heartbeat_ack(0);
        update_leds();
#endif
    } else if (base == IP_EVENT && id == IP_EVENT_STA_GOT_IP) {
        xEventGroupSetBits(s_events, WIFI_CONNECTED_BIT);
#if defined(CONFIG_MSGFLOW_MQTT_DEVICE_SERVICE)
        update_leds();
#endif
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
    err = esp_event_handler_instance_register(IP_EVENT, ESP_EVENT_ANY_ID,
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
    return value[14] == '4' &&
        (value[19] == '8' || value[19] == '9' || value[19] == 'a' || value[19] == 'b');
}

static bool has_exact_command_keys(const cJSON *root)
{
    static const char *const keys[] = {"version", "command_id", "type", "to", "text", "expires_at"};
    bool seen[sizeof(keys) / sizeof(keys[0])] = {false};
    size_t count = 0;
    for (const cJSON *item = root->child; item != NULL; item = item->next) {
        size_t key_index = 0;
        while (key_index < sizeof(keys) / sizeof(keys[0]) &&
               strcmp(item->string ? item->string : "", keys[key_index]) != 0) ++key_index;
        if (key_index == sizeof(keys) / sizeof(keys[0]) || seen[key_index]) return false;
        seen[key_index] = true;
        ++count;
    }
    return count == sizeof(keys) / sizeof(keys[0]);
}

static bool has_exact_ping_keys(const cJSON *root)
{
    static const char *const keys[] = {"version", "command_id", "type", "expires_at"};
    bool seen[sizeof(keys) / sizeof(keys[0])] = {false};
    size_t count = 0;
    for (const cJSON *item = root->child; item != NULL; item = item->next) {
        size_t key_index = 0;
        while (key_index < sizeof(keys) / sizeof(keys[0]) &&
               strcmp(item->string ? item->string : "", keys[key_index]) != 0) ++key_index;
        if (key_index == sizeof(keys) / sizeof(keys[0]) || seen[key_index]) return false;
        seen[key_index] = true;
        ++count;
    }
    return count == sizeof(keys) / sizeof(keys[0]);
}

static bool has_exact_result_ack_keys(const cJSON *root)
{
    static const char *const keys[] = {"version", "type", "command_id", "event_id"};
    bool seen[sizeof(keys) / sizeof(keys[0])] = {false};
    size_t count = 0;
    for (const cJSON *item = root->child; item != NULL; item = item->next) {
        size_t key_index = 0;
        while (key_index < sizeof(keys) / sizeof(keys[0]) &&
               strcmp(item->string ? item->string : "", keys[key_index]) != 0) ++key_index;
        if (key_index == sizeof(keys) / sizeof(keys[0]) || seen[key_index]) return false;
        seen[key_index] = true;
        ++count;
    }
    return count == sizeof(keys) / sizeof(keys[0]);
}

static bool contains_json_nul_escape(const char *payload, size_t length);

static bool parse_result_ack(const char *payload, size_t length, panel_result_ack_t *ack)
{
    if (payload == NULL || ack == NULL || length == 0 || length >= COMMAND_BUFFER_SIZE ||
        memchr(payload, '\0', length) != NULL || contains_json_nul_escape(payload, length)) return false;
    cJSON *root = cJSON_ParseWithLength(payload, length);
    if (!cJSON_IsObject(root) || !has_exact_result_ack_keys(root)) {
        cJSON_Delete(root);
        return false;
    }
    const cJSON *version = cJSON_GetObjectItemCaseSensitive(root, "version");
    const cJSON *type = cJSON_GetObjectItemCaseSensitive(root, "type");
    const cJSON *command_id = cJSON_GetObjectItemCaseSensitive(root, "command_id");
    const cJSON *event_id = cJSON_GetObjectItemCaseSensitive(root, "event_id");
    const bool valid = cJSON_IsNumber(version) && version->valuedouble == 1.0 &&
        cJSON_IsString(type) && strcmp(type->valuestring, "sms.result.ack") == 0 &&
        cJSON_IsString(command_id) && valid_uuid(command_id->valuestring) &&
        cJSON_IsString(event_id) && valid_uuid(event_id->valuestring);
    if (valid) {
        strlcpy(ack->command_id, command_id->valuestring, sizeof(ack->command_id));
        strlcpy(ack->event_id, event_id->valuestring, sizeof(ack->event_id));
    }
    cJSON_Delete(root);
    return valid;
}

static bool contains_json_nul_escape(const char *payload, size_t length)
{
    for (size_t i = 0; i + 5 < length; ++i) {
        if (payload[i] == '\\' && payload[i + 1] == 'u' && payload[i + 2] == '0' &&
            payload[i + 3] == '0' && payload[i + 4] == '0' && payload[i + 5] == '0') return true;
    }
    return false;
}

static bool parse_command(const char *payload, size_t length, char command_id[37],
                          char recipient[MSGFLOW_E164_MAX_CHARS], char **message_out,
                          int64_t *expires_at)
{
    if (payload == NULL || length == 0 || length >= COMMAND_BUFFER_SIZE ||
        memchr(payload, '\0', length) != NULL || contains_json_nul_escape(payload, length)) return false;
    cJSON *root = cJSON_ParseWithLength(payload, length);
    if (!cJSON_IsObject(root) || !has_exact_command_keys(root)) {
        cJSON_Delete(root);
        return false;
    }
    const cJSON *version = cJSON_GetObjectItemCaseSensitive(root, "version");
    const cJSON *type = cJSON_GetObjectItemCaseSensitive(root, "type");
    const cJSON *id = cJSON_GetObjectItemCaseSensitive(root, "command_id");
    const cJSON *to = cJSON_GetObjectItemCaseSensitive(root, "to");
    const cJSON *message = cJSON_GetObjectItemCaseSensitive(root, "text");
    const cJSON *expires = cJSON_GetObjectItemCaseSensitive(root, "expires_at");
    const time_t now = time(NULL);
    const bool expiry_valid = cJSON_IsNumber(expires) && expires->valuedouble >= 0 &&
        expires->valuedouble <= 2147483647.0 &&
        (double)(int64_t)expires->valuedouble == expires->valuedouble &&
        now >= 1704067200 && expires->valuedouble > (double)now &&
        expires->valuedouble <= (double)now + MAX_COMMAND_TTL_SECONDS;
    const bool valid = cJSON_IsNumber(version) && version->valuedouble == 1.0 &&
        cJSON_IsString(type) && strcmp(type->valuestring, "sms.send") == 0 &&
        cJSON_IsString(id) && valid_uuid(id->valuestring) &&
        cJSON_IsString(to) && to->valuestring[0] && strlen(to->valuestring) < MSGFLOW_E164_MAX_CHARS &&
        cJSON_IsString(message) && message->valuestring[0] &&
        strlen(message->valuestring) <= SMS_MESSAGE_MAX_BYTES && expiry_valid;
    if (valid) {
        strlcpy(command_id, id->valuestring, 37);
        strlcpy(recipient, to->valuestring, MSGFLOW_E164_MAX_CHARS);
        *message_out = strdup(message->valuestring);
        *expires_at = (int64_t)expires->valuedouble;
        if (*message_out == NULL) {
            cJSON_Delete(root);
            return false;
        }
    }
    cJSON_Delete(root);
    return valid;
}

static bool parse_ping_command(const char *payload, size_t length, char command_id[37])
{
    if (payload == NULL || length == 0 || length >= COMMAND_BUFFER_SIZE ||
        memchr(payload, '\0', length) != NULL || contains_json_nul_escape(payload, length)) return false;
    cJSON *root = cJSON_ParseWithLength(payload, length);
    if (!cJSON_IsObject(root) || !has_exact_ping_keys(root)) {
        cJSON_Delete(root);
        return false;
    }
    const cJSON *version = cJSON_GetObjectItemCaseSensitive(root, "version");
    const cJSON *type = cJSON_GetObjectItemCaseSensitive(root, "type");
    const cJSON *id = cJSON_GetObjectItemCaseSensitive(root, "command_id");
    const cJSON *expires = cJSON_GetObjectItemCaseSensitive(root, "expires_at");
    const time_t now = time(NULL);
    const bool valid = cJSON_IsNumber(version) && version->valuedouble == 1.0 &&
        cJSON_IsString(type) && strcmp(type->valuestring, "device.ping") == 0 &&
        cJSON_IsString(id) && valid_uuid(id->valuestring) &&
        cJSON_IsNumber(expires) && expires->valuedouble >= 0 &&
        expires->valuedouble <= 2147483647.0 &&
        (double)(int64_t)expires->valuedouble == expires->valuedouble &&
        now >= 1704067200 && expires->valuedouble > (double)now &&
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

static void publish_online_event(void)
{
    if (!s_broker_connected || s_device_status_msg_id >= 0) return;
    char event_id[37] = {0};
    make_event_uuid(event_id);
    cJSON *event = cJSON_CreateObject();
    if (event == NULL || !cJSON_AddNumberToObject(event, "version", 1) ||
        !cJSON_AddStringToObject(event, "type", "device.online") ||
        !cJSON_AddStringToObject(event, "event_id", event_id)) {
        cJSON_Delete(event);
        ESP_LOGE(TAG, "device_online_event=SERIALIZE_FAILED");
        return;
    }
    char *payload = cJSON_PrintUnformatted(event);
    cJSON_Delete(event);
    if (payload == NULL) {
        ESP_LOGE(TAG, "device_online_event=SERIALIZE_FAILED");
        return;
    }
    s_device_status_msg_id = esp_mqtt_client_publish(s_client, s_device_event_topic, payload, 0, 1, 0);
    cJSON_free(payload);
    if (s_device_status_msg_id < 0) {
        ESP_LOGE(TAG, "device_online_publish=REQUEST_FAILED");
        return;
    }
    ESP_LOGI(TAG, "device_online_publish=REQUESTED qos=1 event_id_valid=true");
}

static bool publish_result(const char *command_id, const char *event_id,
                           const char *status, const char *error_code)
{
    cJSON *event = cJSON_CreateObject();
    if (event == NULL || !cJSON_AddStringToObject(event, "command_id", command_id) ||
        !cJSON_AddNumberToObject(event, "version", 1) ||
        !cJSON_AddStringToObject(event, "type", "sms.result") ||
        !cJSON_AddStringToObject(event, "event_id", event_id) ||
        !cJSON_AddStringToObject(event, "status", status) ||
        !cJSON_AddBoolToObject(event, "receipt_verified", false) ||
        (error_code != NULL && !cJSON_AddStringToObject(event, "error_code", error_code))) {
        cJSON_Delete(event);
        ESP_LOGE(TAG, "result_event=SERIALIZE_FAILED status_redacted=true");
        return false;
    }
    char *payload = cJSON_PrintUnformatted(event);
    cJSON_Delete(event);
    if (!payload) {
        ESP_LOGE(TAG, "result_event=SERIALIZE_FAILED");
        return false;
    }
    xEventGroupClearBits(s_events, RESULT_PUBLISHED_BIT);
    s_result_msg_id = esp_mqtt_client_publish(s_client, s_message_result_topic, payload, 0, 1, 0);
    cJSON_free(payload);
    if (s_result_msg_id < 0) {
        ESP_LOGE(TAG, "result_publish=FAILED modem_outcome=%s", status);
        return false;
    }
    ESP_LOGI(TAG, "result_publish=REQUESTED qos=1 status=%s receipt_verified=false", status);
    const EventBits_t bits = xEventGroupWaitBits(s_events,
        RESULT_PUBLISHED_BIT | MQTT_FAILURE_BIT, pdFALSE, pdFALSE, pdMS_TO_TICKS(10000));
    if (bits & RESULT_PUBLISHED_BIT) {
        ESP_LOGI(TAG, "result_publish=PUBACK receipt_verified=false");
        return true;
    } else {
        ESP_LOGE(TAG, "result_publish=ACK_UNKNOWN modem_status=%s no_retry=true", status);
        return false;
    }
}

static esp_err_t persist_result_ack(const panel_result_ack_t *ack,
                                    const board_panel_result_t *expected,
                                    bool *expected_acknowledged)
{
    const esp_err_t err = board_sim800c_panel_result_ack(ack->command_id, ack->event_id);
    if (err == ESP_OK) {
        ESP_LOGI(TAG, "result_ack=JOURNALED command_id_valid=true");
        if (expected != NULL && expected_acknowledged != NULL &&
            strcmp(ack->command_id, expected->command_id) == 0 &&
            strcmp(ack->event_id, expected->event_id) == 0) {
            *expected_acknowledged = true;
        }
    } else {
        ESP_LOGW(TAG, "result_ack=REJECTED error=%s", esp_err_to_name(err));
    }
    return err;
}

static void drain_result_ack_queue(void)
{
    if (s_result_ack_queue == NULL) return;
    panel_result_ack_t ack;
    while (xQueueReceive(s_result_ack_queue, &ack, 0) == pdTRUE) {
        (void)persist_result_ack(&ack, NULL, NULL);
        memset(&ack, 0, sizeof(ack));
    }
}

static bool wait_for_result_ack(const board_panel_result_t *expected, uint32_t timeout_ms)
{
    const TickType_t start = xTaskGetTickCount();
    const TickType_t deadline = pdMS_TO_TICKS(timeout_ms);
    bool acknowledged = false;
    while ((TickType_t)(xTaskGetTickCount() - start) < deadline) {
        panel_result_ack_t ack;
        if (xQueueReceive(s_result_ack_queue, &ack, pdMS_TO_TICKS(100)) == pdTRUE) {
            (void)persist_result_ack(&ack, expected, &acknowledged);
            memset(&ack, 0, sizeof(ack));
            if (acknowledged) return true;
        }
    }
    return acknowledged;
}

static bool begin_journal_maintenance(void)
{
    bool acquired = false;
    portENTER_CRITICAL(&s_command_mux);
    if (!s_command_busy) {
        s_command_busy = true;
        acquired = true;
    }
    portEXIT_CRITICAL(&s_command_mux);
    return acquired;
}

static void end_journal_maintenance(void)
{
    portENTER_CRITICAL(&s_command_mux);
    s_command_busy = false;
    portEXIT_CRITICAL(&s_command_mux);
}

static esp_err_t replay_unacknowledged_results(void)
{
    if (!begin_journal_maintenance()) return ESP_ERR_INVALID_STATE;
    esp_err_t err = ESP_OK;
    size_t count = 0;
    if (!s_broker_connected || s_result_ack_queue == NULL ||
        (xEventGroupGetBits(s_events) & MQTT_SUBSCRIBED_BIT) == 0) {
        err = ESP_ERR_INVALID_STATE;
        goto done;
    }
    err = board_sim800c_panel_results_load(s_pending_results,
        BOARD_PANEL_RESULT_CAPACITY, &count);
    if (err != ESP_OK) goto done;
    ESP_LOGI(TAG, "result_recovery=pending count=%u SMS_resubmission=false", (unsigned)count);
    for (size_t i = 0; i < count; ++i) {
        const board_panel_result_t *result = &s_pending_results[i];
        drain_result_ack_queue();
        if (!publish_result(result->command_id, result->event_id, result->status,
                            result->error_code[0] == '\0' ? NULL : result->error_code)) {
            err = ESP_ERR_TIMEOUT;
            ESP_LOGW(TAG, "result_recovery=WAITING_FOR_BROKER_ACK sms_resubmission=false");
            break;
        }
        if (!wait_for_result_ack(result, 15000)) {
            err = ESP_ERR_TIMEOUT;
            ESP_LOGW(TAG, "result_recovery=WAITING_FOR_DATABASE_ACK sms_resubmission=false");
            break;
        }
    }
done:
    memset(s_pending_results, 0, sizeof(s_pending_results));
    portENTER_CRITICAL(&s_command_mux);
    s_result_recovery_ready = err == ESP_OK;
    s_recovery_requested = false;
    s_accepting_commands = false;
    portEXIT_CRITICAL(&s_command_mux);
    if (err == ESP_OK) ESP_LOGI(TAG, "result_recovery=COMPLETE database_ack_required=true");
    else ESP_LOGE(TAG, "result_recovery=INCOMPLETE sms_commands_gated=true error=%s", esp_err_to_name(err));
    end_journal_maintenance();
    if (err == ESP_OK) {
        portENTER_CRITICAL(&s_command_mux);
        s_accepting_commands = s_session_open && s_broker_connected;
        portEXIT_CRITICAL(&s_command_mux);
        if (s_broker_connected) publish_online_event();
    }
    return err;
}

static void persist_queued_result_acks_when_idle(void)
{
    if (s_result_ack_queue == NULL || uxQueueMessagesWaiting(s_result_ack_queue) == 0) return;
    if (!begin_journal_maintenance()) return;
    drain_result_ack_queue();
    end_journal_maintenance();
}

static void publish_ping_result(const char *command_id)
{
    char event_id[37] = {0};
    make_event_uuid(event_id);
    cJSON *event = cJSON_CreateObject();
    if (event == NULL || !cJSON_AddNumberToObject(event, "version", 1) ||
        !cJSON_AddStringToObject(event, "type", "device.ping.result") ||
        !cJSON_AddStringToObject(event, "event_id", event_id) ||
        !cJSON_AddStringToObject(event, "command_id", command_id) ||
        !cJSON_AddStringToObject(event, "status", "PONG")) {
        cJSON_Delete(event);
        ESP_LOGE(TAG, "ping_result=SERIALIZE_FAILED sms_attempted=false");
        return;
    }
    char *payload = cJSON_PrintUnformatted(event);
    cJSON_Delete(event);
    if (payload == NULL) {
        ESP_LOGE(TAG, "ping_result=SERIALIZE_FAILED sms_attempted=false");
        return;
    }
    s_ping_result_msg_id = esp_mqtt_client_publish(s_client, s_device_event_topic,
        payload, 0, 1, 0);
    cJSON_free(payload);
    if (s_ping_result_msg_id < 0) ESP_LOGE(TAG, "ping_result=REQUEST_FAILED sms_attempted=false");
    else ESP_LOGI(TAG, "ping_result=REQUESTED qos=1 sms_attempted=false");
}

static void command_worker(void *arg)
{
    panel_command_request_t *request = arg;
    char command_id[37] = {0};
    char recipient[MSGFLOW_E164_MAX_CHARS] = {0};
    char event_id[37] = {0};
    strlcpy(command_id, request->command_id, sizeof(command_id));
    strlcpy(recipient, request->recipient, sizeof(recipient));
    const int64_t expires_at = request->expires_at;
    char *message = request->message;
    free(request);
    const char *status = NULL;
    const char *error_code = NULL;
    ESP_LOGW(TAG, "sms_command=START command_id_valid=true recipient_and_text=REDACTED");
    const esp_err_t result = board_sim800c_panel_sms_test(command_id, recipient, message,
        expires_at, event_id, &status, &error_code);
    if (status != NULL) {
        if (event_id[0] == '\0') make_event_uuid(event_id);
        publish_result(command_id, event_id, status, error_code);
        ++s_commands_completed;
    } else {
        ESP_LOGE(TAG, "sms_command=SUPPRESSED reason=COMMAND_ID_CONFLICT duplicate_sms=false");
    }
    if (result != ESP_OK) ESP_LOGW(TAG, "sms_command=FINISHED error=%s outcome=%s",
                                  esp_err_to_name(result), status ? status : "SUPPRESSED");
    memset(command_id, 0, sizeof(command_id));
    memset(recipient, 0, sizeof(recipient));
    memset(event_id, 0, sizeof(event_id));
    if (message) {
        memset(message, 0, strlen(message));
        free(message);
    }
    portENTER_CRITICAL(&s_command_mux);
    s_command_busy = false;
    portEXIT_CRITICAL(&s_command_mux);
    vTaskDelete(NULL);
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
    const int message_len = snprintf(s_message_result_topic, sizeof(s_message_result_topic),
        "smsrelay/v1/devices/%s/events/message", s_device_uid);
    const int device_len = snprintf(s_device_event_topic, sizeof(s_device_event_topic),
        "smsrelay/v1/devices/%s/events/device", s_device_uid);
    if (command_len < 0 || (size_t)command_len >= sizeof(s_command_topic) ||
        message_len < 0 || (size_t)message_len >= sizeof(s_message_result_topic) ||
        device_len < 0 || (size_t)device_len >= sizeof(s_device_event_topic)) return ESP_ERR_INVALID_SIZE;
    ESP_LOGI(TAG, "identity=MAC_DERIVED uid_redacted=true mqtt_acl=device_only");
    return ESP_OK;
}

static void mqtt_event_handler(void *arg, esp_event_base_t base, int32_t id, void *data)
{
    (void)arg;
    (void)base;
    esp_mqtt_event_handle_t event = data;
    switch ((esp_mqtt_event_id_t)id) {
    case MQTT_EVENT_CONNECTED: {
        s_broker_connected = true;
        xEventGroupClearBits(s_events, MQTT_SUBSCRIBED_BIT);
        portENTER_CRITICAL(&s_command_mux);
        s_accepting_commands = false;
        s_result_recovery_ready = false;
        portEXIT_CRITICAL(&s_command_mux);
        ESP_LOGI(TAG, "broker=CONNECTED tls=verified");
        s_last_subscribe_attempt = xTaskGetTickCount();
        const int msg_id = esp_mqtt_client_subscribe(event->client, s_command_topic, 1);
        if (msg_id < 0) {
            ESP_LOGW(TAG, "command_subscribe=REQUEST_FAILED retry_scheduled=true");
            xEventGroupSetBits(s_events, MQTT_FAILURE_BIT);
        } else ESP_LOGI(TAG, "command_subscribe=REQUESTED qos=1");
        break;
    }
    case MQTT_EVENT_SUBSCRIBED:
        ESP_LOGI(TAG, "command_subscribe=ACK qos=1");
        xEventGroupSetBits(s_events, MQTT_SUBSCRIBED_BIT | MQTT_SUBSCRIPTION_CHANGED_BIT);
        portENTER_CRITICAL(&s_command_mux);
        s_accepting_commands = s_session_open && s_result_recovery_ready;
        s_recovery_requested = true;
        portEXIT_CRITICAL(&s_command_mux);
        break;
    case MQTT_EVENT_DATA: {
        if (event->topic == NULL || event->data == NULL ||
            event->topic_len != (int)strlen(s_command_topic) ||
            memcmp(event->topic, s_command_topic, strlen(s_command_topic)) != 0 ||
            event->current_data_offset != 0 || event->data_len != event->total_data_len ||
            event->data_len <= 0 ||
            event->data_len >= COMMAND_BUFFER_SIZE) {
            ESP_LOGW(TAG, "command=REJECTED reason=TOPIC_FRAGMENTATION_OR_SIZE");
            break;
        }
        panel_result_ack_t result_ack = {0};
        if (parse_result_ack(event->data, (size_t)event->data_len, &result_ack)) {
            if (s_result_ack_queue == NULL ||
                xQueueSend(s_result_ack_queue, &result_ack, 0) != pdTRUE) {
                ESP_LOGE(TAG, "result_ack=QUEUE_FULL journal_not_modified=true");
            } else {
                ESP_LOGI(TAG, "result_ack=RECEIVED persistence_pending=true");
                xEventGroupSetBits(s_events, RESULT_ACK_RECEIVED_BIT);
            }
            memset(&result_ack, 0, sizeof(result_ack));
            break;
        }
        char ping_command_id[37] = {0};
        if (parse_ping_command(event->data, (size_t)event->data_len, ping_command_id)) {
            portENTER_CRITICAL(&s_command_mux);
            const bool can_answer = s_session_open && s_accepting_commands;
            portEXIT_CRITICAL(&s_command_mux);
            if (can_answer) publish_ping_result(ping_command_id);
            else ESP_LOGW(TAG, "ping=REJECTED reason=SESSION_CLOSED sms_attempted=false");
            memset(ping_command_id, 0, sizeof(ping_command_id));
            break;
        }
        char command_id[37] = {0};
        char recipient[MSGFLOW_E164_MAX_CHARS] = {0};
        char *message = NULL;
        int64_t expires_at = 0;
        if (!parse_command(event->data, (size_t)event->data_len, command_id, recipient,
                           &message, &expires_at)) {
            ESP_LOGW(TAG, "command=REJECTED reason=SCHEMA_OR_EXPIRY payload_logged=false");
            break;
        }
        portENTER_CRITICAL(&s_command_mux);
        const bool can_accept = s_session_open && s_accepting_commands && !s_command_busy;
        if (can_accept) s_command_busy = true;
        portEXIT_CRITICAL(&s_command_mux);
        if (!can_accept) {
            free(message);
            ESP_LOGW(TAG, "command=REJECTED reason=SESSION_CLOSED_OR_BUSY no_SMS_started=true");
            break;
        }
        panel_command_request_t *copy = calloc(1, sizeof(*copy));
        if (!copy) {
            free(message);
            portENTER_CRITICAL(&s_command_mux);
            s_command_busy = false;
            portEXIT_CRITICAL(&s_command_mux);
            ESP_LOGE(TAG, "command=REJECTED reason=NO_MEMORY");
            break;
        }
        strlcpy(copy->command_id, command_id, sizeof(copy->command_id));
        strlcpy(copy->recipient, recipient, sizeof(copy->recipient));
        copy->message = message;
        copy->expires_at = expires_at;
        if (xTaskCreate(command_worker, "panel_sms_worker", 8192, copy, 5, NULL) != pdPASS) {
            free(copy->message);
            free(copy);
            portENTER_CRITICAL(&s_command_mux);
            s_command_busy = false;
            portEXIT_CRITICAL(&s_command_mux);
            ESP_LOGE(TAG, "command=REJECTED reason=TASK_CREATE_FAILED no_SMS_started=true");
        } else {
            ESP_LOGW(TAG, "command=QUEUED command_id_valid=true auto_resend=false");
        }
        memset(command_id, 0, sizeof(command_id));
        memset(recipient, 0, sizeof(recipient));
        break;
    }
    case MQTT_EVENT_PUBLISHED:
        if (event->msg_id == s_result_msg_id) {
            s_result_msg_id = -1;
            xEventGroupSetBits(s_events, RESULT_PUBLISHED_BIT);
        } else if (event->msg_id == s_device_status_msg_id) {
#if defined(CONFIG_MSGFLOW_MQTT_DEVICE_SERVICE)
            set_heartbeat_ack(esp_timer_get_time());
#endif
            s_device_status_msg_id = -1;
            xEventGroupSetBits(s_events, DEVICE_STATUS_PUBLISHED_BIT);
            ESP_LOGI(TAG, "device_online_publish=BROKER_ACK not_backend_confirmation=true");
        } else if (event->msg_id == s_ping_result_msg_id) {
            s_ping_result_msg_id = -1;
            ESP_LOGI(TAG, "ping_result=BROKER_ACK sms_attempted=false");
        }
        break;
    case MQTT_EVENT_DISCONNECTED:
#if defined(CONFIG_MSGFLOW_MQTT_DEVICE_SERVICE)
        set_heartbeat_ack(0);
#endif
        s_broker_connected = false;
        xEventGroupClearBits(s_events, MQTT_SUBSCRIBED_BIT);
        portENTER_CRITICAL(&s_command_mux);
        s_accepting_commands = false;
        s_result_recovery_ready = false;
        s_recovery_requested = false;
        portEXIT_CRITICAL(&s_command_mux);
        s_device_status_msg_id = -1;
        ESP_LOGW(TAG, "broker=DISCONNECTED");
        break;
    case MQTT_EVENT_ERROR:
#if defined(CONFIG_MSGFLOW_MQTT_DEVICE_SERVICE)
        ESP_LOGW(TAG, "broker=ERROR details=redacted reconnect_managed_by_client=true");
#else
        ESP_LOGE(TAG, "broker=ERROR details=redacted");
#endif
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

static void run_persistent_service(void)
{
#if defined(CONFIG_MSGFLOW_MQTT_DEVICE_SERVICE)
    const bool watched = esp_task_wdt_add(NULL) == ESP_OK;
    if (!watched) ESP_LOGW(TAG, "service_watchdog=unavailable");
    int64_t next_check = esp_timer_get_time() + 90000000LL;
#endif
    const TickType_t heartbeat_ticks = pdMS_TO_TICKS(DEVICE_HEARTBEAT_INTERVAL_MS);
    const TickType_t subscribe_retry_ticks = pdMS_TO_TICKS(MQTT_SUBSCRIBE_RETRY_INTERVAL_MS);
    TickType_t now = xTaskGetTickCount();
    TickType_t last_heartbeat = now - heartbeat_ticks;
    TickType_t last_recovery = now - heartbeat_ticks;
    TickType_t last_wifi_notice = now;

    ESP_LOGI(TAG, "service=RUNNING lifetime=until_reset wifi_reconnect=true mqtt_reconnect=true heartbeat_ms=%u",
             DEVICE_HEARTBEAT_INTERVAL_MS);
    for (;;) {
        EventBits_t bits = xEventGroupWaitBits(s_events,
            MQTT_FAILURE_BIT | MQTT_SUBSCRIPTION_CHANGED_BIT | RESULT_ACK_RECEIVED_BIT,
            pdTRUE, pdFALSE, pdMS_TO_TICKS(1000));
        now = xTaskGetTickCount();
#if defined(CONFIG_MSGFLOW_MQTT_DEVICE_SERVICE)
        update_leds();
        if (watched) (void)esp_task_wdt_reset();
        const int64_t clock_us = esp_timer_get_time();
        portENTER_CRITICAL(&s_command_mux);
        const bool idle = !s_command_busy;
        const int64_t ack_us = heartbeat_ack_us;
        portEXIT_CRITICAL(&s_command_mux);
        if (!s_broker_connected) {
            next_check = clock_us + 90000000LL;
        } else if (idle && clock_us >= next_check &&
                   (!ack_us || clock_us - ack_us >= 90000000LL)) {
            next_check = clock_us + 90000000LL;
            ESP_LOGW(TAG, "heartbeat=STALE action=reconnect");
            if (esp_mqtt_client_disconnect(s_client) == ESP_OK) {
                vTaskDelay(pdMS_TO_TICKS(1000));
            }
            (void)esp_mqtt_client_reconnect(s_client);
        }
#endif
        if (bits & MQTT_FAILURE_BIT) {
            ESP_LOGW(TAG, "service=RECOVERING transport_or_subscription_error=true sms_commands_gated_until_ready=true");
        }

        persist_queued_result_acks_when_idle();

        const bool subscribed = (xEventGroupGetBits(s_events) & MQTT_SUBSCRIBED_BIT) != 0;
        if (s_broker_connected && !subscribed &&
            (TickType_t)(now - s_last_subscribe_attempt) >= subscribe_retry_ticks) {
            s_last_subscribe_attempt = now;
            const int msg_id = esp_mqtt_client_subscribe(s_client, s_command_topic, 1);
            if (msg_id < 0) {
                ESP_LOGW(TAG, "command_subscribe=RETRY_REQUEST_FAILED retry_ms=%u", MQTT_SUBSCRIBE_RETRY_INTERVAL_MS);
            } else {
                ESP_LOGI(TAG, "command_subscribe=RETRY_REQUESTED qos=1");
            }
        }

        bool recovery_requested = false;
        portENTER_CRITICAL(&s_command_mux);
        recovery_requested = s_recovery_requested;
        portEXIT_CRITICAL(&s_command_mux);
        if (s_broker_connected && subscribed &&
            (bits & MQTT_SUBSCRIPTION_CHANGED_BIT || recovery_requested ||
             (TickType_t)(now - last_recovery) >= heartbeat_ticks)) {
            const esp_err_t recovery_err = replay_unacknowledged_results();
            last_recovery = xTaskGetTickCount();
            if (recovery_err != ESP_OK) {
                ESP_LOGW(TAG, "result_recovery=RETRY_SCHEDULED sms_commands_gated=true SMS_resubmission=false");
            }
        }

        now = xTaskGetTickCount();
        if (s_broker_connected && s_result_recovery_ready &&
            (TickType_t)(now - last_heartbeat) >= heartbeat_ticks) {
            publish_online_event();
            last_heartbeat = now;
        }

        if ((xEventGroupGetBits(s_events) & WIFI_CONNECTED_BIT) == 0 &&
            (TickType_t)(now - last_wifi_notice) >= pdMS_TO_TICKS(WIFI_RETRY_LOG_INTERVAL_MS)) {
            ESP_LOGW(TAG, "wifi=WAITING_FOR_IP reconnect_attempts_continuing=true credentials_logged=false");
            last_wifi_notice = now;
        }
    }
}

static esp_err_t msgflow_mqtt_sms_run(bool persistent)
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
    s_broker_connected = false;
    portENTER_CRITICAL(&s_command_mux);
    s_command_busy = false;
    s_session_open = false;
    s_accepting_commands = false;
    s_result_recovery_ready = false;
    s_recovery_requested = false;
    portEXIT_CRITICAL(&s_command_mux);
    s_commands_completed = 0;
    s_result_msg_id = -1;
    s_device_status_msg_id = -1;
    s_ping_result_msg_id = -1;

    s_events = xEventGroupCreate();
    if (!s_events) return ESP_ERR_NO_MEM;
#if defined(CONFIG_MSGFLOW_MQTT_DEVICE_SERVICE)
    const gpio_config_t led_config = {
        .pin_bit_mask = (1ULL << WIFI_LED) | (1ULL << ONLINE_LED),
        .mode = GPIO_MODE_OUTPUT
    };
    set_heartbeat_ack(0);
    leds_ready = gpio_config(&led_config) == ESP_OK;
    if (!leds_ready) ESP_LOGW(TAG, "status_leds=unavailable");
    update_leds();
#endif
    s_result_ack_queue = xQueueCreate(RESULT_ACK_QUEUE_CAPACITY, sizeof(panel_result_ack_t));
    if (!s_result_ack_queue) {
        err = ESP_ERR_NO_MEM;
        goto cleanup_events;
    }
    err = nvs_flash_init();
    if (err != ESP_OK) {
        ESP_LOGE(TAG, "nvs_init=FAILED error=%s; automatic erase disabled", esp_err_to_name(err));
        goto cleanup_events;
    }
    err = init_wifi();
    if (err != ESP_OK) goto cleanup_network;
    if (persistent) {
        while ((xEventGroupWaitBits(s_events, WIFI_CONNECTED_BIT, pdFALSE, pdTRUE,
                pdMS_TO_TICKS(WIFI_RETRY_LOG_INTERVAL_MS)) & WIFI_CONNECTED_BIT) == 0) {
            ESP_LOGW(TAG, "wifi=WAITING_FOR_IP reconnect_attempts_continuing=true credentials_logged=false");
        }
    } else if ((xEventGroupWaitBits(s_events, WIFI_CONNECTED_BIT, pdFALSE, pdTRUE,
                pdMS_TO_TICKS(30000)) & WIFI_CONNECTED_BIT) == 0) {
        ESP_LOGE(TAG, "wifi=TIMEOUT; no command or SMS attempted");
        err = ESP_ERR_TIMEOUT;
        goto cleanup_network;
    }
    do {
        err = sync_time();
        if (err != ESP_OK && persistent) {
            ESP_LOGW(TAG, "time_sync=RETRY_SCHEDULED broker_start_blocked_until_tls_time_valid=true");
            vTaskDelay(pdMS_TO_TICKS(10000));
        }
    } while (persistent && err != ESP_OK);
    if (err != ESP_OK) goto cleanup_network;

    const esp_mqtt_client_config_t config = {
        .broker = { .address.uri = CONFIG_MSGFLOW_MQTT_BROKER_URI,
                    .verification.crt_bundle_attach = esp_crt_bundle_attach },
        .credentials = { .username = CONFIG_MSGFLOW_MQTT_USERNAME,
                         .authentication.password = CONFIG_MSGFLOW_MQTT_PASSWORD,
                         .client_id = s_device_uid },
        .session = { .protocol_ver = MQTT_PROTOCOL_V_3_1_1, .keepalive = 30 },
        .network = { .reconnect_timeout_ms = 5000, .timeout_ms = 10000 },
        .task = { .stack_size = 6144 },
        .buffer = { .size = 2048, .out_size = 2048 },
    };
    s_client = esp_mqtt_client_init(&config);
    if (!s_client) { err = ESP_ERR_NO_MEM; goto cleanup_network; }
    err = esp_mqtt_client_register_event(s_client, ESP_EVENT_ANY_ID, mqtt_event_handler, NULL);
    if (err == ESP_OK) {
        portENTER_CRITICAL(&s_command_mux);
        s_session_open = true;
        portEXIT_CRITICAL(&s_command_mux);
        err = esp_mqtt_client_start(s_client);
    }
    if (err != ESP_OK) goto cleanup_client;
    if (persistent) {
        ESP_LOGI(TAG, "broker=CONNECTING transport=wss tls_verification=required reconnect=automatic command_window=unbounded");
        run_persistent_service();
        err = ESP_OK;
        goto cleanup_client;
    }
    ESP_LOGI(TAG, "broker=CONNECTING transport=wss tls_verification=required command_window_ms=%u",
             CONFIG_MSGFLOW_MQTT_TEST_TIMEOUT_MS);
    EventBits_t bits = xEventGroupWaitBits(s_events, MQTT_SUBSCRIBED_BIT | MQTT_FAILURE_BIT,
        pdFALSE, pdFALSE, pdMS_TO_TICKS(30000));
    if ((bits & MQTT_SUBSCRIBED_BIT) == 0) {
        ESP_LOGE(TAG, "command_subscribe=FAILED no_SMS_attempted=true");
        err = ESP_FAIL;
        goto cleanup_client;
    }
    xEventGroupClearBits(s_events, MQTT_SUBSCRIPTION_CHANGED_BIT);
    (void)replay_unacknowledged_results();
    bits = xEventGroupWaitBits(s_events, DEVICE_STATUS_PUBLISHED_BIT | MQTT_FAILURE_BIT,
        pdFALSE, pdFALSE, pdMS_TO_TICKS(10000));
    if (bits & DEVICE_STATUS_PUBLISHED_BIT) {
        ESP_LOGI(TAG, "device_online=ANNOUNCED broker_ack=true backend_confirmation_pending=true");
    } else {
        ESP_LOGW(TAG, "device_online=ANNOUNCEMENT_UNCONFIRMED command_listener_still_active=true");
    }

    const TickType_t window_ticks = pdMS_TO_TICKS(CONFIG_MSGFLOW_MQTT_TEST_TIMEOUT_MS);
    const TickType_t started = xTaskGetTickCount();
    TickType_t last_result_recovery = started;
    for (;;) {
        const TickType_t elapsed = xTaskGetTickCount() - started;
        if (elapsed >= window_ticks) break;
        const TickType_t remaining = window_ticks - elapsed;
        const TickType_t heartbeat_ticks = pdMS_TO_TICKS(30000);
        const TickType_t wait_ticks = remaining < heartbeat_ticks ? remaining : heartbeat_ticks;
        bits = xEventGroupWaitBits(s_events,
            MQTT_FAILURE_BIT | MQTT_SUBSCRIPTION_CHANGED_BIT | RESULT_ACK_RECEIVED_BIT,
            pdFALSE, pdTRUE, wait_ticks);
        if (bits & MQTT_FAILURE_BIT) {
            ESP_LOGE(TAG, "command_window=STOPPED broker_error=true");
            err = ESP_FAIL;
            break;
        }
        if (xTaskGetTickCount() - started >= window_ticks) break;
        persist_queued_result_acks_when_idle();
        bool recovery_requested = false;
        portENTER_CRITICAL(&s_command_mux);
        recovery_requested = s_recovery_requested;
        portEXIT_CRITICAL(&s_command_mux);
        const TickType_t since_recovery = xTaskGetTickCount() - last_result_recovery;
        if (s_broker_connected &&
            (bits & MQTT_SUBSCRIPTION_CHANGED_BIT || recovery_requested ||
             since_recovery >= pdMS_TO_TICKS(30000))) {
            const esp_err_t recovery_err = replay_unacknowledged_results();
            last_result_recovery = xTaskGetTickCount();
            if (recovery_err != ESP_OK) {
                ESP_LOGW(TAG, "result_recovery=RETRY_SCHEDULED sms_commands_gated=true");
            }
        }
        if (s_broker_connected && s_result_recovery_ready) publish_online_event();
    }
    portENTER_CRITICAL(&s_command_mux);
    s_session_open = false;
    s_accepting_commands = false;
    s_result_recovery_ready = false;
    bool command_active = s_command_busy;
    portEXIT_CRITICAL(&s_command_mux);
    if (command_active) {
        ESP_LOGW(TAG, "command_window=EXPIRED waiting_for_active_sms_to_reach_safe_result=true");
        for (;;) {
            vTaskDelay(pdMS_TO_TICKS(250));
            portENTER_CRITICAL(&s_command_mux);
            command_active = s_command_busy;
            portEXIT_CRITICAL(&s_command_mux);
            if (!command_active) break;
        }
    }
    if (err == ESP_OK && s_commands_completed > 0) {
        ESP_LOGI(TAG, "panel_sms_window=COMPLETE commands_resulted=%u receipt_verified=false",
                 s_commands_completed);
    } else if (err == ESP_OK) {
        ESP_LOGW(TAG, "panel_sms_window=NO_COMMAND timeout=true no_SMS_attempted=true");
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
        (void)esp_event_handler_instance_unregister(IP_EVENT, ESP_EVENT_ANY_ID, s_ip_handler);
        s_ip_handler = NULL;
    }
    (void)esp_wifi_stop();
    (void)esp_wifi_deinit();
    if (s_netif) { esp_netif_destroy(s_netif); s_netif = NULL; }
    (void)esp_event_loop_delete_default();
cleanup_events:
#if defined(CONFIG_MSGFLOW_MQTT_DEVICE_SERVICE)
    if (leds_ready) {
        gpio_set_level(WIFI_LED, 0);
        gpio_set_level(ONLINE_LED, 0);
    }
#endif
    portENTER_CRITICAL(&s_command_mux);
    s_session_open = false;
    s_accepting_commands = false;
    portEXIT_CRITICAL(&s_command_mux);
    vEventGroupDelete(s_events);
    s_events = NULL;
    if (s_result_ack_queue) {
        vQueueDelete(s_result_ack_queue);
        s_result_ack_queue = NULL;
    }
    memset(s_device_uid, 0, sizeof(s_device_uid));
    memset(s_command_topic, 0, sizeof(s_command_topic));
    memset(s_message_result_topic, 0, sizeof(s_message_result_topic));
    memset(s_device_event_topic, 0, sizeof(s_device_event_topic));
    return err;
}

esp_err_t msgflow_mqtt_sms_test_start(void)
{
    return msgflow_mqtt_sms_run(false);
}

esp_err_t msgflow_mqtt_sms_service_start(void)
{
    return msgflow_mqtt_sms_run(true);
}
