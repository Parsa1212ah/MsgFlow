#include <stdbool.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#include "sdkconfig.h"
#include "board_support.h"
#include "esp_log.h"
#include "freertos/FreeRTOS.h"
#include "freertos/task.h"
#include "sim800c_at_engine.h"

#if defined(CONFIG_MSGFLOW_AT_DIAGNOSTIC) || defined(CONFIG_MSGFLOW_SMS_TEST) || \
    defined(CONFIG_MSGFLOW_MQTT_SMS_TEST) || defined(CONFIG_MSGFLOW_MQTT_DEVICE_SERVICE)
static const char *TAG = "sim800c_at";

typedef struct {
    const char *command;
    bool sim_state_seen;
    bool sim_ready;
    bool signal_seen;
    bool signal_valid;
    int registration_stat;
} diagnostic_context_t;

static bool parse_csq(const char *line, long *rssi, long *ber)
{
    if (strncmp(line, "+CSQ: ", 6) != 0) return false;
    const char *start = line + 6;
    char *end = NULL;
    *rssi = strtol(start, &end, 10);
    if (end == start || *end != ',') return false;
    start = end + 1;
    *ber = strtol(start, &end, 10);
    if (end == start) return false;
    while (*end == ' ' || *end == '\t') ++end;
    return *end == '\0' && ((*rssi >= 0 && *rssi <= 31) || *rssi == 99) &&
           ((*ber >= 0 && *ber <= 7) || *ber == 99);
}

static int parse_creg_stat(const char *line)
{
    int mode = -1, stat = -1;
    if (sscanf(line, "+CREG: %d,%d", &mode, &stat) == 2) return stat;
    if (sscanf(line, "+CREG: %d", &stat) == 1) return stat;
    return -1;
}

static const char *creg_state_name(int stat)
{
    switch (stat) {
        case 0: return "NOT_REGISTERED";
        case 1: return "REGISTERED_HOME";
        case 2: return "SEARCHING";
        case 3: return "DENIED";
        case 4: return "UNKNOWN";
        case 5: return "REGISTERED_ROAMING";
        default: return "MALFORMED";
    }
}

static esp_err_t diagnostic_response(const char *line, size_t length, void *arg)
{
    diagnostic_context_t *context = arg;
    if (strcmp(line, context->command) == 0) return ESP_OK; /* Echo is never logged. */
    if (!strncmp(line, "+CPIN: ", 7)) {
        const char *state = line + 7;
        const bool known = !strcmp(state, "READY") || !strcmp(state, "SIM PIN") ||
                           !strcmp(state, "SIM PUK") || !strcmp(state, "NOT INSERTED");
        context->sim_state_seen = true;
        context->sim_ready = !strcmp(state, "READY");
        ESP_LOGI("sim", "response=CPIN state=%s", known ? state : "OTHER");
    } else if (!strncmp(line, "+CSQ:", 5)) {
        long rssi = 0, ber = 0;
        context->signal_seen = true;
        context->signal_valid = parse_csq(line, &rssi, &ber);
        if (context->signal_valid) {
            ESP_LOGI(TAG, "response=CSQ rssi=%ld ber=%ld", rssi, ber);
            if (rssi == 99 || ber == 99)
                ESP_LOGW(TAG, "signal_quality=UNKNOWN modem_value=99");
        } else {
            ESP_LOGW(TAG, "response=CSQ malformed=true payload_logged=false");
        }
    } else if (!strncmp(line, "+CREG:", 6)) {
        context->registration_stat = parse_creg_stat(line);
        ESP_LOGI("registration", "stat=%d state=%s", context->registration_stat,
                 creg_state_name(context->registration_stat));
    } else if (!strncmp(line, "+CME ERROR", 10) || !strncmp(line, "+CMS ERROR", 10)) {
        ESP_LOGE(TAG, "response=MODEM_ERROR payload_logged=false");
    } else if (!strcmp(context->command, "ATI")) {
        ESP_LOGI(TAG, "response=IDENTIFICATION_REDACTED bytes=%u", (unsigned)length);
    } else {
        ESP_LOGW(TAG, "response=UNRECOGNIZED_REDACTED bytes=%u", (unsigned)length);
    }
    return ESP_OK;
}

static esp_err_t run_command(const char *command, const char *label, unsigned max_attempts,
                             bool registration_query)
{
    for (unsigned attempt = 1; attempt <= max_attempts; ++attempt) {
        diagnostic_context_t context = {
            .command = command,
            .signal_valid = false,
            .registration_stat = -1,
        };
        const sim800c_at_request_t request = {
            .label = label,
            .command = command,
            .timeout_ms = 2500,
            .terminal = SIM800C_AT_TERMINAL_OK,
            .on_line = diagnostic_response,
            .context = &context,
        };
        sim800c_at_result_t result;
        ESP_LOGI(TAG, "diagnostic=COMMAND label=%s attempt=%u/%u", label, attempt,
                 max_attempts);
        esp_err_t err = sim800c_at_execute(&request, &result);
        if (err == ESP_OK) {
            bool valid = true;
            if (!strcmp(command, "AT+CPIN?")) {
                if (!context.sim_state_seen) return ESP_ERR_INVALID_RESPONSE;
                if (!context.sim_ready) return ESP_ERR_INVALID_STATE;
            }
            if (!strcmp(command, "AT+CSQ")) valid = context.signal_seen && context.signal_valid;
            if (registration_query) {
                const int stat = context.registration_stat;
                if (stat == 1 || stat == 5) return ESP_OK;
                if (stat < 0 || stat > 5) return ESP_ERR_INVALID_RESPONSE;
                if (stat == 3) return ESP_ERR_INVALID_STATE;
                ESP_LOGW("registration", "state=%s poll=%u/%u", creg_state_name(stat),
                         attempt, max_attempts);
                if (attempt < max_attempts) vTaskDelay(pdMS_TO_TICKS(5000));
                continue;
            }
            if (valid) return ESP_OK;
            ESP_LOGE(TAG, "diagnostic=RESPONSE_INVALID label=%s", label);
            return ESP_ERR_INVALID_RESPONSE;
        }
        if (err != ESP_ERR_TIMEOUT || attempt == max_attempts) return err;
        ESP_LOGW(TAG, "diagnostic=RETRY label=%s error=%s", label, esp_err_to_name(err));
        vTaskDelay(pdMS_TO_TICKS(250));
    }
    return ESP_ERR_TIMEOUT;
}
#endif

esp_err_t board_sim800c_at_diagnostic(void)
{
#if (!defined(CONFIG_MSGFLOW_AT_DIAGNOSTIC) && !defined(CONFIG_MSGFLOW_SMS_TEST) && \
     !defined(CONFIG_MSGFLOW_MQTT_SMS_TEST) && !defined(CONFIG_MSGFLOW_MQTT_DEVICE_SERVICE)) || \
    !defined(CONFIG_MSGFLOW_BOARD_CONFIRMED) || \
    !defined(CONFIG_MSGFLOW_MODEM_WIRING_VERIFIED) || !defined(CONFIG_IDF_TARGET_ESP32)
    return ESP_ERR_INVALID_STATE;
#else
    ESP_LOGI(TAG, "diagnostic=START commands=AT,ATI,AT+CPIN?,AT+CREG?,AT+CSQ retries=bounded");
    esp_err_t err = sim800c_at_engine_open();
    if (err != ESP_OK) return err;
    err = run_command("AT", "AT", 3, false);
    if (err == ESP_OK) err = run_command("ATI", "ATI", 3, false);
    if (err == ESP_OK) err = run_command("AT+CPIN?", "CPIN", 3, false);
    if (err == ESP_OK) err = run_command("AT+CREG?", "CREG", 6, true);
    if (err == ESP_OK) err = run_command("AT+CSQ", "CSQ", 3, false);
    if (err == ESP_OK) ESP_LOGI(TAG, "diagnostic=PASS");
    else ESP_LOGE(TAG, "diagnostic=STOPPED error=%s", esp_err_to_name(err));
    const esp_err_t close_err = sim800c_at_engine_close();
    if (err == ESP_OK && close_err != ESP_OK) err = close_err;
    return err;
#endif
}
