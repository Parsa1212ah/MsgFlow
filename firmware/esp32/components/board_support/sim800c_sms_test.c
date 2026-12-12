#include <stdbool.h>
#include <stdio.h>
#include <string.h>
#include "sdkconfig.h"
#include "board_support.h"
#include "phone_normalization.h"
#include "sms_pdu.h"
#include "sim800c_at_engine.h"
#include "esp_log.h"
#include "esp_random.h"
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
#if defined(CONFIG_MSGFLOW_MQTT_SMS_TEST)
/* Preserve the consumed panel-test journal and Wi-Fi NVS. */
static const char PANEL_TEST_JOURNAL[] = "msgflow_panel3";
#endif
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

static esp_err_t command_expect_ok(const char *command, uint32_t timeout_ms)
{
    const sim800c_at_request_t request = {
        .label = "CMGF",
        .command = command,
        .timeout_ms = timeout_ms,
        .terminal = SIM800C_AT_TERMINAL_OK,
    };
    sim800c_at_result_t result;
    return sim800c_at_execute(&request, &result);
}

typedef struct {
    nvs_handle_t journal;
    size_t segment_index;
} submission_journal_t;

static esp_err_t persist_submission_boundary(void *arg)
{
    submission_journal_t *context = arg;
    const uint8_t state = (uint8_t)(11 + context->segment_index * 3);
    return persist_test_state(context->journal, state, "submission_started_before_ctrl_z");
}

static esp_err_t submit_segment(const msgflow_sms_pdu_segment_t *segment,
                                size_t index, size_t total, nvs_handle_t journal,
                                bool *submission_started, bool *outcome_unknown,
                                bool *modem_rejected)
{
    *submission_started = false;
    *outcome_unknown = false;
    *modem_rejected = false;
    esp_err_t err = persist_test_state(journal, (uint8_t)(10 + index * 3),
                                       "segment_attempt_started");
    if (err != ESP_OK) return err;
    char command[32];
    const int command_length = snprintf(command, sizeof(command), "AT+CMGS=%u",
                                        (unsigned)segment->tpdu_octets);
    if (command_length <= 0 || command_length >= (int)sizeof(command)) return ESP_ERR_INVALID_SIZE;
    ESP_LOGI(TAG, "TX segment=%u/%u command=AT+CMGS tpdu_octets=%u",
             (unsigned)index, (unsigned)total, (unsigned)segment->tpdu_octets);
    const sim800c_at_request_t request = {
        .label = "CMGS",
        .command = command,
        .timeout_ms = 10000,
        .terminal = SIM800C_AT_TERMINAL_PROMPT,
    };
    sim800c_at_result_t prompt_result;
    err = sim800c_at_execute(&request, &prompt_result);
    if (err != ESP_OK) return err; /* No Ctrl+Z was sent. */

    submission_journal_t boundary = { .journal = journal, .segment_index = index };
    sim800c_at_result_t submit_result;
    err = sim800c_at_submit_pdu(segment->hex, strlen(segment->hex), 60000,
                                persist_submission_boundary, &boundary, &submit_result);
    *submission_started = submit_result.submission_started;
    *outcome_unknown = submit_result.outcome_unknown;
    *modem_rejected = submit_result.submission_started && !submit_result.outcome_unknown &&
                      submit_result.modem_error_code != 0;
    if (err == ESP_OK && submit_result.cmgs_seen && submit_result.final_ok) {
        ESP_LOGI(TAG, "segment=%u/%u outcome=MODEM_ACCEPTED reference=%d receipt_verified=false",
                 (unsigned)index, (unsigned)total, submit_result.message_reference);
        err = persist_test_state(journal, (uint8_t)(12 + index * 3),
                                 "segment_modem_accepted");
    } else if (*outcome_unknown) {
        (void)persist_test_state(journal, 101, "submission_outcome_unknown");
    } else if (*modem_rejected) {
        (void)persist_test_state(journal, 103, "modem_rejected_submission");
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

    err = sim800c_at_engine_open();
    bool engine_open = err == ESP_OK;
    bool session_locked = false;
    if (err == ESP_OK) {
        err = sim800c_at_session_begin(5000);
        session_locked = err == ESP_OK;
    }
    if (err != ESP_OK) {
        memset(s_segments, 0, sizeof(s_segments));
        nvs_close(journal);
        if (engine_open) (void)sim800c_at_engine_close();
        return err;
    }
    err = command_expect_ok("AT+CMGF=0", 2000);
    if (err == ESP_OK) {
        for (size_t i = 0; i < segment_count; ++i) {
            bool submission_started = false, outcome_unknown = false, modem_rejected = false;
            err = submit_segment(&s_segments[i], i + 1, segment_count, journal,
                                 &submission_started, &outcome_unknown, &modem_rejected);
            if (err != ESP_OK) {
                ESP_LOGE(TAG, "stopping multipart sequence failed_segment=%u no_resend=true",
                         (unsigned)(i + 1));
                break;
            }
        }
    }
    memset(s_segments, 0, sizeof(s_segments));
    if (session_locked) sim800c_at_session_end();
    const esp_err_t close_err = sim800c_at_engine_close();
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

    err = sim800c_at_engine_open();
    const bool engine_open = err == ESP_OK;
    bool session_locked = false;
    if (err == ESP_OK) {
        err = sim800c_at_session_begin(5000);
        session_locked = err == ESP_OK;
    }
    bool any_submission_started = false;
    if (err == ESP_OK) err = command_expect_ok("AT+CMGF=0", 2000);
    if (err == ESP_OK) {
        for (size_t i = 0; i < segment_count; ++i) {
            bool segment_submission_started = false;
            bool segment_outcome_unknown = false;
            bool segment_modem_rejected = false;
            err = submit_segment(&s_segments[i], i + 1, segment_count, journal,
                                 &segment_submission_started, &segment_outcome_unknown,
                                 &segment_modem_rejected);
            any_submission_started = any_submission_started || segment_submission_started;
            if (segment_outcome_unknown) *status = "OUTCOME_UNKNOWN";
            else if (segment_modem_rejected) *status = "MODEM_REJECTED";
            if (err != ESP_OK) {
                ESP_LOGE(TAG, "panel test stopped failed_segment=%u no_resend=true",
                         (unsigned)(i + 1));
                break;
            }
        }
    }
    memset(s_segments, 0, sizeof(s_segments));
    if (session_locked) sim800c_at_session_end();
    if (engine_open) {
        const esp_err_t close_err = sim800c_at_engine_close();
        if (err == ESP_OK && close_err != ESP_OK) err = close_err;
    }
    if (err == ESP_OK) {
        err = persist_test_state(journal, 100, "panel_all_segments_modem_accepted");
        if (err == ESP_OK) *status = "MODEM_ACCEPTED";
        ESP_LOGW(TAG, "panel all_segments_modem_accepted receipt_verified=false no_resend=true");
    } else if (strcmp(*status, "MODEM_REJECTED") == 0) {
        (void)persist_test_state(journal, 103, "panel_modem_rejected");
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
