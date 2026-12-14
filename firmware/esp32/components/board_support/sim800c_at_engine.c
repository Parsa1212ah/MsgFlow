#include "sim800c_at_engine.h"

#include <ctype.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#include "driver/uart.h"
#include "esp_log.h"
#include "esp_timer.h"
#include "freertos/FreeRTOS.h"
#include "freertos/queue.h"
#include "freertos/semphr.h"
#include "freertos/task.h"
#include "sim800c_uart.h"

#define URC_QUEUE_LENGTH 8
#define COMMAND_TIMEOUT_LIMIT_MS 120000

static const char *TAG = "sim800c_at";
static SemaphoreHandle_t s_session_mutex;
static QueueHandle_t s_urc_queue;
static volatile bool s_open;
static int s_pending_byte = -1;

static bool safe_label(const char *label)
{
    if (label == NULL || label[0] == '\0' || strlen(label) >= SIM800C_AT_LABEL_MAX) return false;
    for (const char *p = label; *p; ++p) {
        if (!(isupper((unsigned char)*p) || isdigit((unsigned char)*p) || *p == '_')) return false;
    }
    return true;
}

static bool valid_command(const char *command)
{
    if (command == NULL || strncmp(command, "AT", 2) != 0) return false;
    const size_t length = strlen(command);
    if (length >= SIM800C_AT_COMMAND_MAX) return false;
    for (size_t i = 0; i < length; ++i) {
        const unsigned char ch = (unsigned char)command[i];
        if (ch < 0x20 || ch > 0x7e) return false;
    }
    return true;
}

static esp_err_t lock_session(void)
{
    if (!s_open || s_session_mutex == NULL) return ESP_ERR_INVALID_STATE;
    if (xSemaphoreTakeRecursive(s_session_mutex, pdMS_TO_TICKS(5000)) != pdTRUE)
        return ESP_ERR_TIMEOUT;
    if (!s_open) {
        (void)xSemaphoreGiveRecursive(s_session_mutex);
        return ESP_ERR_INVALID_STATE;
    }
    return ESP_OK;
}

static void unlock_session(void)
{
    (void)xSemaphoreGiveRecursive(s_session_mutex);
}

esp_err_t sim800c_at_engine_open(void)
{
    if (s_session_mutex == NULL) {
        s_session_mutex = xSemaphoreCreateRecursiveMutex();
        if (s_session_mutex == NULL) return ESP_ERR_NO_MEM;
    }
    if (s_urc_queue == NULL) {
        s_urc_queue = xQueueCreate(URC_QUEUE_LENGTH, sizeof(sim800c_at_urc_t));
        if (s_urc_queue == NULL) return ESP_ERR_NO_MEM;
    }
    if (xSemaphoreTakeRecursive(s_session_mutex, pdMS_TO_TICKS(5000)) != pdTRUE)
        return ESP_ERR_TIMEOUT;
    if (s_open) {
        unlock_session();
        return ESP_ERR_INVALID_STATE;
    }
    s_pending_byte = -1;
    esp_err_t err = sim800c_uart_open();
    const bool uart_opened = err == ESP_OK;
    if (uart_opened) err = uart_flush_input(SIM800C_UART_PORT);
    if (err != ESP_OK) {
        if (uart_opened) (void)sim800c_uart_close();
        unlock_session();
        return err;
    }
    s_open = true;
    xQueueReset(s_urc_queue);
    unlock_session();
    ESP_LOGI(TAG, "engine=open uart=UART1 baud=9600 line_limit=%u urc_queue=%u",
             SIM800C_AT_LINE_MAX - 1, URC_QUEUE_LENGTH);
    return ESP_OK;
}

esp_err_t sim800c_at_engine_close(void)
{
    esp_err_t err = lock_session();
    if (err != ESP_OK) return err;
    s_open = false;
    s_pending_byte = -1;
    if (s_urc_queue != NULL) xQueueReset(s_urc_queue);
    err = sim800c_uart_close();
    unlock_session();
    ESP_LOGI(TAG, "engine=closed error=%s", esp_err_to_name(err));
    return err;
}

esp_err_t sim800c_at_session_begin(uint32_t timeout_ms)
{
    if (!s_open || s_session_mutex == NULL || timeout_ms > COMMAND_TIMEOUT_LIMIT_MS) {
        return ESP_ERR_INVALID_STATE;
    }
    if (xSemaphoreTakeRecursive(s_session_mutex, pdMS_TO_TICKS(timeout_ms)) != pdTRUE)
        return ESP_ERR_TIMEOUT;
    if (!s_open) {
        (void)xSemaphoreGiveRecursive(s_session_mutex);
        return ESP_ERR_INVALID_STATE;
    }
    return ESP_OK;
}

void sim800c_at_session_end(void)
{
    if (s_session_mutex != NULL) (void)xSemaphoreGiveRecursive(s_session_mutex);
}

static bool parse_cmti(const char *line, size_t length, sim800c_at_urc_t *event)
{
    if (length < 10 || strncmp(line, "+CMTI: ", 7) != 0) return false;
    char storage[4] = {0};
    unsigned index = 0;
    if (sscanf(line + 7, "\"%3[A-Z]", storage) != 1) return false;
    const char *comma = strchr(line + 7, ',');
    if (comma == NULL || sscanf(comma + 1, "%u", &index) != 1 || index == 0 || index > UINT16_MAX) return false;
    strlcpy(event->storage, storage, sizeof(event->storage));
    event->storage_index = (uint16_t)index;
    event->type = SIM800C_AT_URC_SMS_STORED;
    return true;
}

static void offer_urc(const char *line, size_t length)
{
    if (s_urc_queue == NULL) return;
    sim800c_at_urc_t event = {0};
    if (parse_cmti(line, length, &event)) {
        if (xQueueSend(s_urc_queue, &event, 0) == pdTRUE) {
            ESP_LOGI(TAG, "URC type=SMS_STORED storage=%s index=%u",
                     event.storage, event.storage_index);
        } else {
            ESP_LOGE(TAG, "URC type=SMS_STORED queue=FULL; modem_item_retained=true");
        }
        return;
    }
    if (length >= 6 && strncmp(line, "+CREG:", 6) == 0) {
        event.type = SIM800C_AT_URC_REGISTRATION;
    } else if (strcmp(line, "RING") == 0 || strcmp(line, "NO CARRIER") == 0) {
        event.type = SIM800C_AT_URC_CALL;
    } else {
        /* Don't enqueue ordinary command responses such as +CPIN or +CSQ. */
        if (strcmp(line, "RDY") != 0 && strcmp(line, "Call Ready") != 0 &&
            strcmp(line, "SMS Ready") != 0 && strncmp(line, "+CUSD:", 6) != 0 &&
            strncmp(line, "+CDS:", 5) != 0 && strncmp(line, "+CGEV:", 6) != 0 &&
            strncmp(line, "+CLIP:", 6) != 0) return;
        event.type = SIM800C_AT_URC_OTHER;
    }
    if (xQueueSend(s_urc_queue, &event, 0) != pdTRUE) {
        ESP_LOGW(TAG, "URC type=%u queue=FULL content_logged=false", (unsigned)event.type);
    }
}

static esp_err_t next_byte(uint8_t *byte, TickType_t wait_ticks)
{
    if (s_pending_byte >= 0) {
        *byte = (uint8_t)s_pending_byte;
        s_pending_byte = -1;
        return ESP_OK;
    }
    const int count = uart_read_bytes(SIM800C_UART_PORT, byte, 1, wait_ticks);
    if (count < 0) return ESP_FAIL;
    return count == 1 ? ESP_OK : ESP_ERR_NOT_FOUND;
}

static esp_err_t read_line_or_prompt(char line[SIM800C_AT_LINE_MAX], size_t *length,
                                    int64_t deadline_us, bool *prompt)
{
    *length = 0;
    *prompt = false;
    while (esp_timer_get_time() < deadline_us) {
        uint8_t byte = 0;
        esp_err_t err = next_byte(&byte, pdMS_TO_TICKS(20));
        if (err == ESP_ERR_NOT_FOUND) continue;
        if (err != ESP_OK) return err;
        if (byte == '>' && *length == 0) {
            *prompt = true;
            /* SIM800 emits a space after the prompt. Consume it without losing
             * a subsequent response byte on modem variants that omit it. */
            uint8_t optional_space = 0;
            err = next_byte(&optional_space, pdMS_TO_TICKS(1));
            if (err == ESP_OK && optional_space != ' ') s_pending_byte = optional_space;
            return ESP_OK;
        }
        if (byte == '\r' || byte == '\n') {
            if (*length == 0) continue;
            line[*length] = '\0';
            return ESP_OK;
        }
        if (*length >= SIM800C_AT_LINE_MAX - 1) {
            ESP_LOGE(TAG, "RX line=OVERFLOW limit=%u", SIM800C_AT_LINE_MAX - 1);
            return ESP_ERR_INVALID_SIZE;
        }
        line[(*length)++] = (char)byte;
    }
    return ESP_ERR_TIMEOUT;
}

static bool terminal_error(const char *line, int *code)
{
    if (strcmp(line, "ERROR") == 0) { *code = -1; return true; }
    const char *prefix = NULL;
    if (strncmp(line, "+CME ERROR:", 11) == 0) prefix = line + 11;
    else if (strncmp(line, "+CMS ERROR:", 11) == 0) prefix = line + 11;
    if (prefix == NULL) return false;
    while (*prefix == ' ') ++prefix;
    char *end = NULL;
    const long parsed = strtol(prefix, &end, 10);
    *code = (end == prefix || parsed < 0 || parsed > INT32_MAX) ? -2 : (int)parsed;
    return true;
}

static esp_err_t write_at_command(const sim800c_at_request_t *request)
{
    uint8_t tx[SIM800C_AT_COMMAND_MAX + 1];
    const size_t length = strlen(request->command);
    memcpy(tx, request->command, length);
    tx[length] = '\r';
    const int written = uart_write_bytes(SIM800C_UART_PORT, tx, length + 1);
    memset(tx, 0, sizeof(tx));
    if (written != (int)(length + 1)) return ESP_FAIL;
    return uart_wait_tx_done(SIM800C_UART_PORT, pdMS_TO_TICKS(1000));
}

esp_err_t sim800c_at_execute(const sim800c_at_request_t *request,
                             sim800c_at_result_t *result)
{
    if (request == NULL || result == NULL || !safe_label(request->label) ||
        !valid_command(request->command) || request->timeout_ms == 0 ||
        request->timeout_ms > COMMAND_TIMEOUT_LIMIT_MS ||
        (request->terminal != SIM800C_AT_TERMINAL_OK &&
         request->terminal != SIM800C_AT_TERMINAL_PROMPT)) return ESP_ERR_INVALID_ARG;
    memset(result, 0, sizeof(*result));
    result->message_reference = -1;
    esp_err_t err = lock_session();
    if (err != ESP_OK) return err;
    ESP_LOGI(TAG, "TX label=%s", request->label);
    err = write_at_command(request);
    if (err != ESP_OK) {
        ESP_LOGE(TAG, "TX label=%s failed error=%s", request->label, esp_err_to_name(err));
        goto done;
    }
    const int64_t deadline = esp_timer_get_time() + (int64_t)request->timeout_ms * 1000;
    while (esp_timer_get_time() < deadline) {
        char line[SIM800C_AT_LINE_MAX];
        size_t length = 0;
        bool prompt = false;
        err = read_line_or_prompt(line, &length, deadline, &prompt);
        if (err != ESP_OK) break;
        if (prompt) {
            if (request->terminal != SIM800C_AT_TERMINAL_PROMPT) {
                ESP_LOGE(TAG, "RX label=%s unexpected=PROMPT", request->label);
                err = ESP_ERR_INVALID_RESPONSE;
            } else {
                result->prompt_seen = true;
                ESP_LOGI(TAG, "RX label=%s terminal=PROMPT", request->label);
                err = ESP_OK;
            }
            goto done;
        }
        if (length == 0) continue;
        ++result->response_lines;
        int modem_error_code = -1;
        if (terminal_error(line, &modem_error_code)) {
            result->modem_error_code = modem_error_code;
            ESP_LOGE(TAG, "RX label=%s terminal=MODEM_ERROR code=%d", request->label,
                     modem_error_code);
            err = ESP_FAIL;
            goto done;
        }
        if (strcmp(line, "OK") == 0) {
            result->final_ok = true;
            if (request->terminal != SIM800C_AT_TERMINAL_OK) {
                ESP_LOGE(TAG, "RX label=%s terminal=OK expected=PROMPT", request->label);
                err = ESP_ERR_INVALID_RESPONSE;
            } else {
                ESP_LOGI(TAG, "RX label=%s terminal=OK lines=%u", request->label,
                         result->response_lines);
                err = ESP_OK;
            }
            goto done;
        }
        if (strcmp(line, request->command) == 0) continue; /* Echo; never log it. */
        offer_urc(line, length);
        if (request->on_line != NULL) {
            err = request->on_line(line, length, request->context);
            if (err != ESP_OK) {
                ESP_LOGE(TAG, "RX label=%s response_handler=FAILED error=%s", request->label,
                         esp_err_to_name(err));
                goto done;
            }
        }
    }
    if (err == ESP_OK) err = ESP_ERR_TIMEOUT;
    if (err == ESP_ERR_TIMEOUT) ESP_LOGW(TAG, "timeout label=%s stage=RESPONSE", request->label);
done:
    unlock_session();
    return err;
}

esp_err_t sim800c_at_submit_pdu(const char *pdu_hex, size_t pdu_hex_length,
                                uint32_t result_timeout_ms,
                                sim800c_at_submit_boundary_t before_ctrl_z,
                                void *context, sim800c_at_result_t *result)
{
    if (pdu_hex == NULL || result == NULL || before_ctrl_z == NULL ||
        pdu_hex_length < 2 || (pdu_hex_length & 1U) != 0 ||
        result_timeout_ms == 0 || result_timeout_ms > COMMAND_TIMEOUT_LIMIT_MS) return ESP_ERR_INVALID_ARG;
    for (size_t i = 0; i < pdu_hex_length; ++i) {
        if (!isxdigit((unsigned char)pdu_hex[i])) return ESP_ERR_INVALID_ARG;
    }
    memset(result, 0, sizeof(*result));
    result->message_reference = -1;
    esp_err_t err = lock_session();
    if (err != ESP_OK) return err;
    int written = uart_write_bytes(SIM800C_UART_PORT, pdu_hex, pdu_hex_length);
    if (written != (int)pdu_hex_length) { err = ESP_FAIL; goto done; }
    err = uart_wait_tx_done(SIM800C_UART_PORT, pdMS_TO_TICKS(2000));
    if (err != ESP_OK) goto done;

    err = before_ctrl_z(context);
    if (err != ESP_OK) {
        ESP_LOGE(TAG, "submission=BLOCKED journal_commit=FAILED ctrl_z_sent=false error=%s",
                 esp_err_to_name(err));
        goto done;
    }
    const uint8_t ctrl_z = 0x1a;
    result->submission_started = true; /* Conservative before attempting UART write. */
    ESP_LOGW(TAG, "submission=STARTED boundary=CTRL_Z retry=false");
    written = uart_write_bytes(SIM800C_UART_PORT, &ctrl_z, 1);
    if (written != 1) {
        result->outcome_unknown = true;
        ESP_LOGE(TAG, "ctrl_z=WRITE_UNCERTAIN outcome=UNKNOWN retry=false");
        err = ESP_FAIL;
        goto done;
    }
    err = uart_wait_tx_done(SIM800C_UART_PORT, pdMS_TO_TICKS(1000));
    if (err != ESP_OK) {
        result->outcome_unknown = true;
        ESP_LOGE(TAG, "ctrl_z=TX_UNCERTAIN outcome=UNKNOWN retry=false");
        goto done;
    }

    const int64_t deadline = esp_timer_get_time() + (int64_t)result_timeout_ms * 1000;
    while (esp_timer_get_time() < deadline) {
        char line[SIM800C_AT_LINE_MAX];
        size_t length = 0;
        bool prompt = false;
        err = read_line_or_prompt(line, &length, deadline, &prompt);
        if (err != ESP_OK) break;
        if (prompt) { err = ESP_ERR_INVALID_RESPONSE; break; }
        if (length == 0) continue;
        ++result->response_lines;
        int modem_error_code = -1;
        if (terminal_error(line, &modem_error_code)) {
            result->modem_error_code = modem_error_code;
            ESP_LOGE(TAG, "submission=REJECTED modem_error_code=%d", modem_error_code);
            err = ESP_FAIL;
            goto done;
        }
        int reference = -1;
        if (sscanf(line, "+CMGS: %d", &reference) == 1 && reference >= 0 && reference <= 255) {
            result->cmgs_seen = true;
            result->message_reference = reference;
            ESP_LOGI(TAG, "submission=CMGS_ACCEPTED reference=%d", reference);
            continue;
        }
        if (strcmp(line, "OK") == 0) {
            result->final_ok = true;
            if (!result->cmgs_seen) {
                ESP_LOGE(TAG, "submission=INVALID_RESPONSE final_ok_without_cmgs=true outcome=UNKNOWN");
                result->outcome_unknown = true;
                err = ESP_ERR_INVALID_RESPONSE;
            } else {
                ESP_LOGI(TAG, "submission=MODEM_ACCEPTED reference=%d", result->message_reference);
                err = ESP_OK;
            }
            goto done;
        }
        if (strcmp(line, pdu_hex) == 0) continue; /* Optional modem echo. */
        offer_urc(line, length);
    }
    result->outcome_unknown = true;
    if (err == ESP_OK || err == ESP_ERR_NOT_FOUND) err = ESP_ERR_TIMEOUT;
    if (err == ESP_ERR_TIMEOUT) {
        ESP_LOGE(TAG, "submission=TIMEOUT outcome=UNKNOWN retry=false");
    } else {
        ESP_LOGE(TAG, "submission=PROTOCOL_OR_UART_FAILURE error=%s outcome=UNKNOWN retry=false",
                 esp_err_to_name(err));
    }
done:
    unlock_session();
    return err;
}

const char *sim800c_at_submission_error(esp_err_t error, const sim800c_at_result_t *result)
{
    if (result == NULL || !result->submission_started) return "SMS_NOT_SUBMITTED";
    if (result->final_ok && !result->cmgs_seen) return "MODEM_OK_WITHOUT_CMGS";
    if (error == ESP_ERR_TIMEOUT)
        return result->cmgs_seen ? "MODEM_TIMEOUT_FINAL_OK" : "MODEM_TIMEOUT_NO_CMGS";
    if (error == ESP_ERR_INVALID_SIZE) return "MODEM_RX_OVERFLOW";
    if (error == ESP_ERR_INVALID_RESPONSE) return "MODEM_INVALID_RESPONSE";
    if (result->outcome_unknown) return "MODEM_IO_FAILURE";
    return "MODEM_OUTCOME_UNKNOWN";
}

esp_err_t sim800c_at_next_urc(sim800c_at_urc_t *event, uint32_t timeout_ms)
{
    if (event == NULL || timeout_ms > COMMAND_TIMEOUT_LIMIT_MS) return ESP_ERR_INVALID_ARG;
    if (!s_open || s_urc_queue == NULL) return ESP_ERR_INVALID_STATE;
    return xQueueReceive(s_urc_queue, event, pdMS_TO_TICKS(timeout_ms)) == pdTRUE
        ? ESP_OK : ESP_ERR_TIMEOUT;
}
