#include "device_enrollment.h"

#include <stdio.h>
#include <stdbool.h>
#include <string.h>

#include "cJSON.h"
#include "esp_app_desc.h"
#include "esp_crt_bundle.h"
#include "esp_http_client.h"
#include "esp_log.h"
#include "esp_mac.h"
#include "device_enrollment_secret.h"

#define RESPONSE_CAPACITY 512

static const char *TAG = "device_enroll";

typedef struct {
    char data[RESPONSE_CAPACITY];
    size_t length;
    bool overflow;
} response_buffer_t;

static esp_err_t enrollment_http_event(esp_http_client_event_t *event)
{
    response_buffer_t *buffer = event->user_data;
    if (event->event_id != HTTP_EVENT_ON_DATA || event->data == NULL || buffer == NULL) {
        return ESP_OK;
    }
    const size_t available = sizeof(buffer->data) - buffer->length - 1;
    if ((size_t)event->data_len > available) {
        buffer->overflow = true;
        return ESP_OK;
    }
    memcpy(buffer->data + buffer->length, event->data, (size_t)event->data_len);
    buffer->length += (size_t)event->data_len;
    buffer->data[buffer->length] = '\0';
    return ESP_OK;
}

esp_err_t msgflow_device_enrollment_hello(void)
{
    uint8_t mac[6] = {0};
    esp_err_t err = esp_read_mac(mac, ESP_MAC_WIFI_STA);
    if (err != ESP_OK) {
        ESP_LOGE(TAG, "identity_read=FAILED err=%s", esp_err_to_name(err));
        return err;
    }

    char device_uid[24];
    snprintf(device_uid, sizeof(device_uid), "esp32-%02x%02x%02x%02x%02x%02x",
             mac[0], mac[1], mac[2], mac[3], mac[4], mac[5]);
    const esp_app_desc_t *app = esp_app_get_description();
    char payload[160];
    const int payload_length = snprintf(payload, sizeof(payload),
        "{\"device_uid\":\"%s\",\"firmware_version\":\"%.48s\"}",
        device_uid, app != NULL ? app->version : "unknown");
    if (payload_length < 0 || (size_t)payload_length >= sizeof(payload)) {
        return ESP_ERR_INVALID_SIZE;
    }

    response_buffer_t response = {0};
    esp_http_client_config_t config = {
        .url = CONFIG_MSGFLOW_DEVICE_ENROLLMENT_URL,
        .method = HTTP_METHOD_POST,
        .timeout_ms = 12000,
        .buffer_size = 512,
        .buffer_size_tx = 256,
        .crt_bundle_attach = esp_crt_bundle_attach,
        .event_handler = enrollment_http_event,
        .user_data = &response,
    };
    esp_http_client_handle_t client = esp_http_client_init(&config);
    if (client == NULL) return ESP_ERR_NO_MEM;

    char authorization[80];
    snprintf(authorization, sizeof(authorization), "Bearer %s", MSGFLOW_DEVICE_BOOTSTRAP_TOKEN);
    err = esp_http_client_set_header(client, "Authorization", authorization);
    if (err == ESP_OK) err = esp_http_client_set_header(client, "Content-Type", "application/json");
    if (err == ESP_OK) err = esp_http_client_set_post_field(client, payload, payload_length);
    memset(authorization, 0, sizeof(authorization));
    memset(payload, 0, sizeof(payload));
    if (err == ESP_OK) {
        ESP_LOGI(TAG, "hello=START device_uid=%s tls_ca_validation=true bearer_logged=false",
                 device_uid);
        err = esp_http_client_perform(client);
    }
    if (err != ESP_OK) {
        ESP_LOGE(TAG, "hello=FAILED transport_err=%s", esp_err_to_name(err));
        esp_http_client_cleanup(client);
        return err;
    }

    const int status_code = esp_http_client_get_status_code(client);
    esp_http_client_cleanup(client);
    if (response.overflow) {
        ESP_LOGE(TAG, "hello=FAILED response=TOO_LARGE");
        return ESP_ERR_INVALID_SIZE;
    }
    if (status_code != 200) {
        ESP_LOGE(TAG, "hello=REJECTED http_status=%d", status_code);
        return ESP_FAIL;
    }

    cJSON *root = cJSON_Parse(response.data);
    const cJSON *accepted = root != NULL ? cJSON_GetObjectItemCaseSensitive(root, "accepted") : NULL;
    const cJSON *ownership = root != NULL ? cJSON_GetObjectItemCaseSensitive(root, "ownership") : NULL;
    const cJSON *server_uid = root != NULL ? cJSON_GetObjectItemCaseSensitive(root, "device_uid") : NULL;
    const bool identity_matches = cJSON_IsString(server_uid) &&
        server_uid->valuestring != NULL && strcmp(server_uid->valuestring, device_uid) == 0;
    if (!cJSON_IsTrue(accepted) || !identity_matches || !cJSON_IsString(ownership)) {
        if (root != NULL) cJSON_Delete(root);
        memset(response.data, 0, sizeof(response.data));
        ESP_LOGE(TAG, "hello=FAILED response=INVALID_OR_IDENTITY_MISMATCH");
        return ESP_ERR_INVALID_RESPONSE;
    }
    const char *ownership_text = ownership->valuestring;
    if (strcmp(ownership_text, "unclaimed") != 0 &&
        strcmp(ownership_text, "claim_pending") != 0 &&
        strcmp(ownership_text, "claimed") != 0) {
        cJSON_Delete(root);
        memset(response.data, 0, sizeof(response.data));
        ESP_LOGE(TAG, "hello=REJECTED ownership_state=UNEXPECTED");
        return ESP_ERR_INVALID_STATE;
    }
    ESP_LOGI(TAG, "hello=PASS device_uid=%s ownership=%s", device_uid, ownership_text);
    cJSON_Delete(root);
    memset(response.data, 0, sizeof(response.data));
    return ESP_OK;
}
