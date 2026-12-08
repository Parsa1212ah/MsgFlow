#include <stdbool.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include "sdkconfig.h"
#include "board_support.h"
#include "phone_normalization.h"
#include "sms_pdu.h"
#include "sim800c_uart.h"
#include "driver/uart.h"
#include "esp_log.h"
#include "esp_random.h"
#include "esp_timer.h"
#include "nvs.h"
#include "nvs_flash.h"

#if defined(CONFIG_MSGFLOW_SMS_TEST) || defined(CONFIG_MSGFLOW_MQTT_SMS_TEST)
#ifndef MSGFLOW_SMS_TEST_DESTINATION
#error "MSGFLOW_SMS_TEST_DESTINATION must be supplied to the explicit SMS test build"
#endif

static const char *TAG = "sms_test";
#if defined(CONFIG_MSGFLOW_SMS_TEST)
static const char TEST_MESSAGE[] =
    "سلام! این یک پیام آزمایشی از دستگاه MsgFlow مبتنی بر ESP32 و SIM800C است.";
#endif
/* Preserve the consumed v1 journal and Wi-Fi NVS when preparing one new test. */
static const char PANEL_TEST_JOURNAL[] = "msgflow_panel3";
/*
 * Keep the maximum multipart workspace out of app_main's task stack. Ten PDU
 * buffers are several KiB and reserving them in this function's stack frame
 * can corrupt adjacent heap metadata before the first statement executes.
 * The diagnostic is single-shot/single-threaded and wipes this storage after
 * encoding/submission.
 */
static msgflow_sms_pdu_segment_t s_segments[MSGFLOW_SMS_MAX_SEGMENTS];

static esp_err_t persist_test_state(nvs_handle_t journal, uint8_t state, const char *label)
{
    esp_err_t err = nvs_set_u8(journal, "state", state);
    if (err == ESP_OK) err = nvs_commit(journal);
    if (err != ESP_OK) ESP_LOGE(TAG, "journal write failed stage=%s error=%s", label, esp_err_to_name(err));
    else ESP_LOGI(TAG, "journal stage=%s committed", label);
    return err;
}

static esp_err_t write_bytes_checked(const void *data, size_t length, uint32_t timeout_ms)
{
    const int written = uart_write_bytes(SIM800C_UART_PORT, data, length);
    if (written != (int)length) return ESP_FAIL;
    return uart_wait_tx_done(SIM800C_UART_PORT, pdMS_TO_TICKS(timeout_ms));
}

static bool modem_error(const char *line)
{
    return !strcmp(line, "ERROR") || !strncmp(line, "+CME ERROR", 10) ||
           !strncmp(line, "+CMS ERROR", 10);
}

static void log_modem_error(const char *stage, const char *line)
{
    int code = -1;
    const char *kind = "GENERIC";
    if (sscanf(line, "+CMS ERROR: %d", &code) == 1) kind = "CMS";
    else if (sscanf(line, "+CME ERROR: %d", &code) == 1) kind = "CME";
    ESP_LOGE(TAG, "stage=%s modem_error=%s code=%d", stage, kind, code);
}

static esp_err_t command_expect_ok(const char *command, uint32_t timeout_ms)
{
    esp_err_t err = uart_flush_input(SIM800C_UART_PORT);
    if (err != ESP_OK) return err;
    char tx[32];
    const int tx_length = snprintf(tx, sizeof(tx), "%s\r", command);
    if (tx_length <= 0 || tx_length >= (int)sizeof(tx)) return ESP_ERR_INVALID_SIZE;
    ESP_LOGI(TAG, "TX command=%s", command);
    err = write_bytes_checked(tx, (size_t)tx_length, 1000);
    if (err != ESP_OK) return err;

    char line[96];
    size_t used = 0;
    const int64_t deadline = esp_timer_get_time() + (int64_t)timeout_ms * 1000;
    while (esp_timer_get_time() < deadline) {
        uint8_t byte;
        const int count = uart_read_bytes(SIM800C_UART_PORT, &byte, 1, pdMS_TO_TICKS(20));
        if (count < 0) return ESP_FAIL;
        if (!count) continue;
        if (byte == '\r' || byte == '\n') {
            if (!used) continue;
            line[used] = 0;
            if (!strcmp(line, "OK")) {
                ESP_LOGI(TAG, "RX command=%s response=OK", command);
                return ESP_OK;
            }
            if (modem_error(line)) {
                log_modem_error(command, line);
                return ESP_FAIL;
            }
            used = 0; /* Echo and unexpected content remain redacted. */
        } else if (used < sizeof(line) - 1) line[used++] = (char)byte;
        else return ESP_ERR_INVALID_SIZE;
    }
    ESP_LOGE(TAG, "timeout command=%s", command);
    return ESP_ERR_TIMEOUT;
}

static esp_err_t wait_for_cmgs_prompt(uint32_t timeout_ms)
{
    char line[96];
    size_t used = 0;
    const int64_t deadline = esp_timer_get_time() + (int64_t)timeout_ms * 1000;
    while (esp_timer_get_time() < deadline) {
        uint8_t byte;
        const int count = uart_read_bytes(SIM800C_UART_PORT, &byte, 1, pdMS_TO_TICKS(20));
        if (count < 0) return ESP_FAIL;
        if (!count) continue;
        if (byte == '>') {
            ESP_LOGI(TAG, "RX stage=CMGS_PROMPT response=PROMPT");
            return ESP_OK;
        }
        if (byte == '\r' || byte == '\n') {
            if (!used) continue;
            line[used] = 0;
            if (modem_error(line)) {
                log_modem_error("CMGS_PROMPT", line);
                return ESP_FAIL;
            }
            used = 0;
        } else if (used < sizeof(line) - 1) line[used++] = (char)byte;
        else return ESP_ERR_INVALID_SIZE;
    }
    ESP_LOGE(TAG, "timeout stage=CMGS_PROMPT submission_started=false");
    return ESP_ERR_TIMEOUT;
}

static esp_err_t wait_for_submission_result(size_t segment, int *message_reference)
{
    char line[384];
    size_t used = 0;
    bool cmgs_seen = false;
    const int64_t deadline = esp_timer_get_time() + 60000000;
    while (esp_timer_get_time() < deadline) {
        uint8_t byte;
        const int count = uart_read_bytes(SIM800C_UART_PORT, &byte, 1, pdMS_TO_TICKS(20));
        if (count < 0) return ESP_FAIL;
        if (!count) continue;
        if (byte == '\r' || byte == '\n') {
            if (!used) continue;
            line[used] = 0;
            int reference = -1;
            if (sscanf(line, "+CMGS: %d", &reference) == 1 && reference >= 0) {
                *message_reference = reference;
                cmgs_seen = true;
                ESP_LOGI(TAG, "RX segment=%u response=CMGS reference=%d",
                         (unsigned)segment, reference);
            } else if (!strcmp(line, "OK")) {
                if (!cmgs_seen) {
                    ESP_LOGE(TAG, "segment=%u final_OK_without_CMGS", (unsigned)segment);
                    return ESP_ERR_INVALID_RESPONSE;
                }
                ESP_LOGI(TAG, "RX segment=%u response=OK", (unsigned)segment);
                return ESP_OK;
            } else if (modem_error(line)) {
                log_modem_error("CMGS_RESULT", line);
                return ESP_FAIL;
            }
            used = 0; /* PDU echo and unrelated lines are never logged. */
        } else if (used < sizeof(line) - 1) line[used++] = (char)byte;
        else {
            ESP_LOGE(TAG, "RX overflow after submission segment=%u outcome=UNKNOWN", (unsigned)segment);
            return ESP_ERR_INVALID_SIZE;
        }
    }
    ESP_LOGE(TAG, "timeout after Ctrl+Z segment=%u outcome=UNKNOWN no_retry=true", (unsigned)segment);
    return ESP_ERR_TIMEOUT;
}

static esp_err_t submit_segment(const msgflow_sms_pdu_segment_t *segment,
                                size_t index, size_t total, nvs_handle_t journal,
                                bool *submission_started)
{
    *submission_started = false;
    /* Conservatively consume this segment attempt before any CMGS interaction. */
    esp_err_t err = persist_test_state(journal, (uint8_t)(10 + index * 2), "segment_attempt_started");
    if (err != ESP_OK) return err;
    err = uart_flush_input(SIM800C_UART_PORT);
    if (err != ESP_OK) return err;
    char command[32];
    const int command_length = snprintf(command, sizeof(command), "AT+CMGS=%u\r",
                                        (unsigned)segment->tpdu_octets);
    if (command_length <= 0 || command_length >= (int)sizeof(command)) return ESP_ERR_INVALID_SIZE;
    ESP_LOGI(TAG, "TX segment=%u/%u command=AT+CMGS tpdu_octets=%u",
             (unsigned)index, (unsigned)total, (unsigned)segment->tpdu_octets);
    err = write_bytes_checked(command, (size_t)command_length, 1000);
    if (err != ESP_OK) return err;
    err = wait_for_cmgs_prompt(5000);
    if (err != ESP_OK) return err; /* No Ctrl+Z: safe to report not submitted. */

    err = write_bytes_checked(segment->hex, strlen(segment->hex), 2000);
    if (err != ESP_OK) return err; /* Still not submitted without Ctrl+Z. */
    const uint8_t ctrl_z = 0x1A;
    ESP_LOGW(TAG, "submission_started segment=%u/%u irreversible_boundary=Ctrl+Z no_retry=true",
             (unsigned)index, (unsigned)total);
    err = write_bytes_checked(&ctrl_z, 1, 1000);
    if (err != ESP_OK) {
        ESP_LOGE(TAG, "Ctrl+Z write failed segment=%u outcome=UNKNOWN", (unsigned)index);
        *submission_started = true;
        return err;
    }
    *submission_started = true;
    int reference = -1;
    err = wait_for_submission_result(index, &reference);
    if (err == ESP_OK) {
        ESP_LOGW(TAG, "segment=%u/%u outcome=MODEM_ACCEPTED reference=%d receipt_verified=false",
                 (unsigned)index, (unsigned)total, reference);
        err = persist_test_state(journal, (uint8_t)(11 + index * 2), "segment_modem_accepted");
    }
    return err;
}
#endif

esp_err_t board_sim800c_sms_test(void)
{
#if !defined(CONFIG_MSGFLOW_SMS_TEST) || !defined(CONFIG_MSGFLOW_BOARD_CONFIRMED) || \
    !defined(CONFIG_MSGFLOW_MODEM_WIRING_VERIFIED) || !defined(CONFIG_IDF_TARGET_ESP32)
    return ESP_ERR_INVALID_STATE;
#else
    esp_err_t err = nvs_flash_init();
    if (err != ESP_OK) {
        ESP_LOGE(TAG, "NVS init failed error=%s; no automatic erase", esp_err_to_name(err));
        return err;
    }
    nvs_handle_t journal;
    err = nvs_open("msgflow_sms", NVS_READWRITE, &journal);
    if (err != ESP_OK) return err;
    uint8_t existing_state = 0;
    err = nvs_get_u8(journal, "state", &existing_state);
    if (err == ESP_OK) {
        ESP_LOGE(TAG, "one-shot journal already exists state=%u; refusing automatic resend",
                 (unsigned)existing_state);
        nvs_close(journal);
        return ESP_ERR_INVALID_STATE;
    }
    if (err != ESP_ERR_NVS_NOT_FOUND) {
        nvs_close(journal);
        return err;
    }
    err = persist_test_state(journal, 1, "test_consumed");
    if (err != ESP_OK) {
        nvs_close(journal);
        return err;
    }

    char destination[MSGFLOW_E164_MAX_CHARS];
    err = msgflow_normalize_iranian_mobile(MSGFLOW_SMS_TEST_DESTINATION, destination);
    if (err != ESP_OK) {
        ESP_LOGE(TAG, "destination normalization failed; destination not logged");
        nvs_close(journal);
        return err;
    }
    size_t segment_count = 0;
    const uint8_t concat_reference = (uint8_t)esp_random();
    err = msgflow_sms_encode_ucs2_submit(destination, TEST_MESSAGE, concat_reference,
                                         s_segments, &segment_count);
    memset(destination, 0, sizeof(destination));
    if (err != ESP_OK) {
        memset(s_segments, 0, sizeof(s_segments));
        ESP_LOGE(TAG, "PDU encoding failed error=%s", esp_err_to_name(err));
        nvs_close(journal);
        return err;
    }
    ESP_LOGI(TAG, "prepared encoding=UCS2 segments=%u text_units=73 destination=REDACTED",
             (unsigned)segment_count);

    err = sim800c_uart_open();
    if (err != ESP_OK) {
        memset(s_segments, 0, sizeof(s_segments));
        nvs_close(journal);
        return err;
    }
    err = command_expect_ok("AT+CMGF=0", 2000);
    if (err == ESP_OK) {
        for (size_t i = 0; i < segment_count; ++i) {
            bool submission_started = false;
            err = submit_segment(&s_segments[i], i + 1, segment_count, journal,
                                 &submission_started);
            if (err != ESP_OK) {
                ESP_LOGE(TAG, "stopping multipart sequence failed_segment=%u no_resend=true",
                         (unsigned)(i + 1));
                break;
            }
        }
    }
    memset(s_segments, 0, sizeof(s_segments));
    const esp_err_t close_err = sim800c_uart_close();
    if (err == ESP_OK && close_err != ESP_OK) err = close_err;
    if (err == ESP_OK) {
        err = persist_test_state(journal, 100, "all_segments_modem_accepted");
        ESP_LOGW(TAG, "all_segments_modem_accepted receipt_verification_required=true test_success=false");
    }
    nvs_close(journal);
    return err;
#endif
}

esp_err_t board_sim800c_panel_sms_test(const char *command_id, const char *message, const char **status)
{
#if !defined(CONFIG_MSGFLOW_MQTT_SMS_TEST) || !defined(CONFIG_MSGFLOW_BOARD_CONFIRMED) || \
    !defined(CONFIG_MSGFLOW_MODEM_WIRING_VERIFIED) || !defined(CONFIG_IDF_TARGET_ESP32)
    (void)command_id;
    if (status) *status = "NOT_SUBMITTED";
    return ESP_ERR_INVALID_STATE;
#else
    if (!command_id || strlen(command_id) != 36 || !message || !message[0] || !status) return ESP_ERR_INVALID_ARG;
    *status = "NOT_SUBMITTED";
    esp_err_t err = nvs_flash_init();
    if (err != ESP_OK) {
        ESP_LOGE(TAG, "NVS init failed error=%s; no automatic erase", esp_err_to_name(err));
        return err;
    }
    nvs_handle_t journal;
    err = nvs_open(PANEL_TEST_JOURNAL, NVS_READWRITE, &journal);
    if (err != ESP_OK) return err;
    uint8_t existing_state = 0;
    err = nvs_get_u8(journal, "state", &existing_state);
    if (err == ESP_OK) {
        ESP_LOGW(TAG, "panel one-shot journal exists state=%u; refusing resend",
                 (unsigned)existing_state);
        *status = "DUPLICATE_REFUSED";
        nvs_close(journal);
        return ESP_ERR_INVALID_STATE;
    }
    if (err != ESP_ERR_NVS_NOT_FOUND) {
        nvs_close(journal);
        return err;
    }
    err = nvs_set_str(journal, "command_id", command_id);
    if (err == ESP_OK) err = nvs_set_u8(journal, "state", 1);
    if (err == ESP_OK) err = nvs_commit(journal);
    if (err != ESP_OK) {
        ESP_LOGE(TAG, "panel command journal commit failed; no SMS submitted");
        nvs_close(journal);
        return err;
    }
    ESP_LOGI(TAG, "panel command consumed and journaled; payload and destination redacted");

    char destination[MSGFLOW_E164_MAX_CHARS];
    err = msgflow_normalize_iranian_mobile(MSGFLOW_SMS_TEST_DESTINATION, destination);
    if (err != ESP_OK) {
        ESP_LOGE(TAG, "destination normalization failed; destination not logged");
        (void)persist_test_state(journal, 102, "panel_not_submitted");
        nvs_close(journal);
        return err;
    }
    size_t segment_count = 0;
    const uint8_t concat_reference = (uint8_t)esp_random();
    err = msgflow_sms_encode_ucs2_submit(destination, message, concat_reference,
                                         s_segments, &segment_count);
    memset(destination, 0, sizeof(destination));
    if (err != ESP_OK) {
        memset(s_segments, 0, sizeof(s_segments));
        ESP_LOGE(TAG, "PDU encoding failed error=%s", esp_err_to_name(err));
        (void)persist_test_state(journal, 102, "panel_not_submitted");
        nvs_close(journal);
        return err;
    }
    ESP_LOGI(TAG, "panel test prepared encoding=UCS2 segments=%u destination=REDACTED",
             (unsigned)segment_count);

    err = sim800c_uart_open();
    const bool uart_opened = err == ESP_OK;
    bool any_submission_started = false;
    if (err == ESP_OK) err = command_expect_ok("AT+CMGF=0", 2000);
    if (err == ESP_OK) {
        for (size_t i = 0; i < segment_count; ++i) {
            bool segment_submission_started = false;
            err = submit_segment(&s_segments[i], i + 1, segment_count, journal,
                                 &segment_submission_started);
            any_submission_started = any_submission_started || segment_submission_started;
            if (err != ESP_OK) {
                ESP_LOGE(TAG, "panel test stopped failed_segment=%u no_resend=true",
                         (unsigned)(i + 1));
                break;
            }
        }
    }
    memset(s_segments, 0, sizeof(s_segments));
    if (uart_opened) {
        const esp_err_t close_err = sim800c_uart_close();
        if (err == ESP_OK && close_err != ESP_OK) err = close_err;
    }
    if (err == ESP_OK) {
        err = persist_test_state(journal, 100, "panel_all_segments_modem_accepted");
        if (err == ESP_OK) *status = "MODEM_ACCEPTED";
        ESP_LOGW(TAG, "panel all_segments_modem_accepted receipt_verified=false no_resend=true");
    } else if (any_submission_started) {
        (void)persist_test_state(journal, 101, "panel_outcome_unknown");
        *status = "OUTCOME_UNKNOWN";
    } else {
        (void)persist_test_state(journal, 102, "panel_not_submitted");
        *status = "NOT_SUBMITTED";
    }
    nvs_close(journal);
    return err;
#endif
}
