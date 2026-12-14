#include <stdbool.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <time.h>
#include "sdkconfig.h"
#include "board_support.h"
#include "phone_normalization.h"
#include "sms_pdu.h"
#include "sim800c_at_engine.h"
#include "esp_log.h"
#include "esp_random.h"
#include "nvs.h"
#include "nvs_flash.h"
#if defined(CONFIG_MSGFLOW_SMS_TEST)
#ifndef MSGFLOW_SMS_TEST_DESTINATION
#error "MSGFLOW_SMS_TEST_DESTINATION must be supplied to the explicit SMS test build"
#endif
#endif

#if defined(CONFIG_MSGFLOW_SMS_TEST) || defined(CONFIG_MSGFLOW_MQTT_SMS_TEST) || \
    defined(CONFIG_MSGFLOW_MQTT_DEVICE_SERVICE)

static const char *TAG = "sms_test";
#define SMS_MESSAGE_MAX_BYTES 512
#if defined(CONFIG_MSGFLOW_SMS_TEST)
static const char TEST_MESSAGE[] =
    "سلام! این یک پیام آزمایشی از دستگاه MsgFlow مبتنی بر ESP32 و SIM800C است.";
#endif
#if defined(CONFIG_MSGFLOW_MQTT_SMS_TEST) || defined(CONFIG_MSGFLOW_MQTT_DEVICE_SERVICE)
#define PANEL_JOURNAL_NAMESPACE "smsrelay_sms"
#define PANEL_JOURNAL_KEY "command_idx"
#define PANEL_JOURNAL_MAGIC 0x534D5331u
#define PANEL_JOURNAL_VERSION 2u
#define PANEL_JOURNAL_CAPACITY 32
#define PANEL_ERROR_CODE_MAX 24
#define PANEL_MAX_TTL_SECONDS 300

typedef enum {
    PANEL_PHASE_EMPTY = 0,
    PANEL_PHASE_RESERVED = 1,
    PANEL_PHASE_SUBMISSION_STARTED = 2,
    PANEL_PHASE_FINAL = 3,
    PANEL_PHASE_ACKED = 4,
} panel_phase_t;

typedef enum {
    PANEL_STATUS_NONE = 0,
    PANEL_STATUS_MODEM_ACCEPTED = 1,
    PANEL_STATUS_MODEM_REJECTED = 2,
    PANEL_STATUS_OUTCOME_UNKNOWN = 3,
    PANEL_STATUS_NOT_SUBMITTED = 4,
} panel_status_t;

typedef struct {
    char command_id[37];
    char event_id[37];
    uint32_t expires_at;
    uint8_t phase;
    uint8_t status;
    char error_code[PANEL_ERROR_CODE_MAX + 1];
} panel_journal_entry_t;

typedef struct {
    uint32_t magic;
    uint16_t version;
    uint16_t reserved;
    panel_journal_entry_t entries[PANEL_JOURNAL_CAPACITY];
} panel_journal_t;

typedef struct {
    nvs_handle_t nvs;
    panel_journal_entry_t *entry;
    int64_t expires_at;
} panel_boundary_context_t;

static panel_journal_t s_panel_journal;

static bool panel_valid_uuid(const char *value)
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

static void panel_make_uuid(char output[37])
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

static const char *panel_status_name(panel_status_t status)
{
    switch (status) {
    case PANEL_STATUS_MODEM_ACCEPTED: return "MODEM_ACCEPTED";
    case PANEL_STATUS_MODEM_REJECTED: return "MODEM_REJECTED";
    case PANEL_STATUS_OUTCOME_UNKNOWN: return "OUTCOME_UNKNOWN";
    case PANEL_STATUS_NOT_SUBMITTED: return "NOT_SUBMITTED";
    default: return "NOT_SUBMITTED";
    }
}

static esp_err_t panel_journal_save(nvs_handle_t nvs)
{
    esp_err_t err = nvs_set_blob(nvs, PANEL_JOURNAL_KEY, &s_panel_journal, sizeof(s_panel_journal));
    if (err == ESP_OK) err = nvs_commit(nvs);
    if (err != ESP_OK) ESP_LOGE(TAG, "panel_journal=COMMIT_FAILED error=%s", esp_err_to_name(err));
    return err;
}

static esp_err_t panel_journal_load(nvs_handle_t nvs)
{
    size_t size = sizeof(s_panel_journal);
    esp_err_t err = nvs_get_blob(nvs, PANEL_JOURNAL_KEY, &s_panel_journal, &size);
    if (err == ESP_ERR_NVS_NOT_FOUND) {
        memset(&s_panel_journal, 0, sizeof(s_panel_journal));
        s_panel_journal.magic = PANEL_JOURNAL_MAGIC;
        s_panel_journal.version = PANEL_JOURNAL_VERSION;
        return panel_journal_save(nvs);
    }
    if (err != ESP_OK) return err;
    if (size != sizeof(s_panel_journal) || s_panel_journal.magic != PANEL_JOURNAL_MAGIC ||
        (s_panel_journal.version != 1u && s_panel_journal.version != PANEL_JOURNAL_VERSION)) {
        ESP_LOGE(TAG, "panel_journal=INVALID_FORMAT automatic_reset=false");
        return ESP_ERR_INVALID_STATE;
    }
    if (s_panel_journal.version == 1u) {
        /* Layout is unchanged; preserve all entries while adding result ACK state. */
        s_panel_journal.version = PANEL_JOURNAL_VERSION;
        err = panel_journal_save(nvs);
        if (err != ESP_OK) return err;
        ESP_LOGI(TAG, "panel_journal=migrated from_version=1 to_version=2 data_preserved=true");
    }
    return ESP_OK;
}

static panel_journal_entry_t *panel_find_entry(const char *command_id)
{
    for (size_t i = 0; i < PANEL_JOURNAL_CAPACITY; ++i) {
        if (s_panel_journal.entries[i].command_id[0] != '\0' &&
            strcmp(s_panel_journal.entries[i].command_id, command_id) == 0) {
            return &s_panel_journal.entries[i];
        }
    }
    return NULL;
}

static panel_journal_entry_t *panel_reserve_entry(void)
{
    for (size_t i = 0; i < PANEL_JOURNAL_CAPACITY; ++i) {
        if (s_panel_journal.entries[i].command_id[0] == '\0') return &s_panel_journal.entries[i];
    }
    return NULL;
}

static esp_err_t panel_record_submission_boundary(void *arg)
{
    panel_boundary_context_t *context = arg;
    if (time(NULL) >= context->expires_at) return ESP_ERR_TIMEOUT;
    const uint8_t previous_phase = context->entry->phase;
    context->entry->phase = PANEL_PHASE_SUBMISSION_STARTED;
    const esp_err_t err = panel_journal_save(context->nvs);
    if (err != ESP_OK) context->entry->phase = previous_phase;
    return err;
}

static esp_err_t panel_finish(nvs_handle_t nvs, panel_journal_entry_t *entry,
                              panel_status_t status, const char *error,
                              const char **status_out, const char **error_out)
{
    const uint8_t previous_phase = entry->phase;
    const uint8_t previous_status = entry->status;
    char previous_error[PANEL_ERROR_CODE_MAX + 1];
    memcpy(previous_error, entry->error_code, sizeof(previous_error));
    entry->phase = PANEL_PHASE_FINAL;
    entry->status = (uint8_t)status;
    memset(entry->error_code, 0, sizeof(entry->error_code));
    if (error != NULL) strlcpy(entry->error_code, error, sizeof(entry->error_code));
    const esp_err_t err = panel_journal_save(nvs);
    if (err == ESP_OK) {
        *status_out = panel_status_name(status);
        *error_out = entry->error_code[0] == '\0' ? NULL : entry->error_code;
    } else {
        /* Retain the last durable state so same-boot and post-reboot replays agree. */
        entry->phase = previous_phase;
        entry->status = previous_status;
        memcpy(entry->error_code, previous_error, sizeof(entry->error_code));
        if (previous_phase == PANEL_PHASE_SUBMISSION_STARTED) {
            *status_out = "OUTCOME_UNKNOWN";
            *error_out = "MODEM_OUTCOME_UNKNOWN";
        } else {
            *status_out = "NOT_SUBMITTED";
            *error_out = NULL;
        }
    }
    return err;
}
#endif
/*
 * Keep the maximum multipart workspace out of app_main's task stack. Ten PDU
 * buffers are several KiB and reserving them in this function's stack frame
 * can corrupt adjacent heap metadata before the first statement executes.
 * The diagnostic is single-shot/single-threaded and wipes this storage after
 * encoding/submission.
 */
static msgflow_sms_pdu_segment_t s_segments[MSGFLOW_SMS_MAX_SEGMENTS];

#if defined(CONFIG_MSGFLOW_SMS_TEST)
static esp_err_t persist_test_state(nvs_handle_t journal, uint8_t state, const char *label)
{
    esp_err_t err = nvs_set_u8(journal, "state", state);
    if (err == ESP_OK) err = nvs_commit(journal);
    if (err != ESP_OK) ESP_LOGE(TAG, "journal write failed stage=%s error=%s", label, esp_err_to_name(err));
    else ESP_LOGI(TAG, "journal stage=%s committed", label);
    return err;
}
#endif

static esp_err_t command_expect_ok(const char *label, const char *command, uint32_t timeout_ms)
{
    const sim800c_at_request_t request = {
        .label = label,
        .command = command,
        .timeout_ms = timeout_ms,
        .terminal = SIM800C_AT_TERMINAL_OK,
    };
    sim800c_at_result_t result;
    return sim800c_at_execute(&request, &result);
}

#if defined(CONFIG_MSGFLOW_SMS_TEST)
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
    /* A long echoed PDU can exceed the AT line buffer before +CMGS arrives.
     * Require echo-off acknowledgement before crossing the Ctrl+Z boundary. */
    err = command_expect_ok("ATE0", "ATE0", 2000);
    if (err == ESP_OK) err = command_expect_ok("CMGF", "AT+CMGF=0", 2000);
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
#endif /* one-shot or panel/service SMS support */

esp_err_t board_sim800c_panel_sms_test(const char *command_id, const char *recipient,
                                       const char *message, int64_t expires_at,
                                       char event_id[37], const char **status,
                                       const char **error_code)
{
    (void)command_id;
    (void)recipient;
    (void)message;
    (void)expires_at;
    (void)event_id;
    (void)status;
    (void)error_code;
#if (!defined(CONFIG_MSGFLOW_MQTT_SMS_TEST) && !defined(CONFIG_MSGFLOW_MQTT_DEVICE_SERVICE)) || \
    !defined(CONFIG_MSGFLOW_BOARD_CONFIRMED) || \
    !defined(CONFIG_MSGFLOW_MODEM_WIRING_VERIFIED) || !defined(CONFIG_IDF_TARGET_ESP32)
    return ESP_ERR_INVALID_STATE;
#else
    if (status == NULL || error_code == NULL || event_id == NULL ||
        !panel_valid_uuid(command_id) || recipient == NULL || message == NULL ||
        message[0] == '\0' || strlen(message) > SMS_MESSAGE_MAX_BYTES) return ESP_ERR_INVALID_ARG;

    *status = "NOT_SUBMITTED";
    *error_code = NULL;
    panel_make_uuid(event_id);
    char normalized_destination[MSGFLOW_E164_MAX_CHARS] = {0};
    esp_err_t err = msgflow_normalize_iranian_mobile(recipient, normalized_destination);
    if (err != ESP_OK) {
        *error_code = "INVALID_SMS_INPUT";
        memset(normalized_destination, 0, sizeof(normalized_destination));
        return err;
    }

    const time_t now = time(NULL);
    if (now < 1704067200 || expires_at <= (int64_t)now ||
        expires_at > (int64_t)now + PANEL_MAX_TTL_SECONDS) {
        *error_code = "COMMAND_EXPIRED_OR_CLOCK_INVALID";
        memset(normalized_destination, 0, sizeof(normalized_destination));
        return ESP_ERR_INVALID_STATE;
    }

    err = nvs_flash_init();
    if (err != ESP_OK) {
        ESP_LOGE(TAG, "NVS init failed error=%s; automatic erase disabled", esp_err_to_name(err));
        *error_code = "JOURNAL_UNAVAILABLE";
        goto wipe_inputs;
    }
    nvs_handle_t journal;
    err = nvs_open(PANEL_JOURNAL_NAMESPACE, NVS_READWRITE, &journal);
    if (err != ESP_OK) {
        *error_code = "JOURNAL_UNAVAILABLE";
        goto wipe_inputs;
    }
    err = panel_journal_load(journal);
    if (err != ESP_OK) {
        *error_code = "JOURNAL_INVALID";
        nvs_close(journal);
        goto wipe_inputs;
    }

    bool pruned = false;
    for (size_t i = 0; i < PANEL_JOURNAL_CAPACITY; ++i) {
        panel_journal_entry_t *entry = &s_panel_journal.entries[i];
        if (entry->command_id[0] != '\0' && entry->phase == PANEL_PHASE_ACKED &&
            entry->expires_at <= (uint32_t)now) {
            memset(entry, 0, sizeof(*entry));
            pruned = true;
        }
    }
    if (pruned && panel_journal_save(journal) != ESP_OK) {
        *error_code = "JOURNAL_COMMIT_FAILED";
        nvs_close(journal);
        err = ESP_FAIL;
        goto wipe_inputs;
    }

    panel_journal_entry_t *entry = panel_find_entry(command_id);
    if (entry != NULL) {
        strlcpy(event_id, entry->event_id, 37);
        if (entry->phase == PANEL_PHASE_FINAL) {
            *status = panel_status_name((panel_status_t)entry->status);
            *error_code = entry->error_code[0] == '\0' ? NULL : entry->error_code;
        } else if (entry->phase == PANEL_PHASE_SUBMISSION_STARTED) {
            *status = "OUTCOME_UNKNOWN";
            *error_code = "MODEM_OUTCOME_UNKNOWN";
        } else {
            *status = "NOT_SUBMITTED";
            *error_code = NULL;
        }
        ESP_LOGW(TAG, "command_id=REPLAY result_reused=true sms_repeated=false status=%s", *status);
        nvs_close(journal);
        err = ESP_OK;
        goto wipe_inputs;
    }

    entry = panel_reserve_entry();
    if (entry == NULL) {
        ESP_LOGE(TAG, "panel_journal=FULL unacknowledged_records_preserved=true sms_not_submitted=true",
                 (unsigned)PANEL_JOURNAL_CAPACITY);
        *error_code = "JOURNAL_FULL";
        nvs_close(journal);
        err = ESP_ERR_NO_MEM;
        goto wipe_inputs;
    }
    memset(entry, 0, sizeof(*entry));
    strlcpy(entry->command_id, command_id, sizeof(entry->command_id));
    strlcpy(entry->event_id, event_id, sizeof(entry->event_id));
    entry->expires_at = (uint32_t)expires_at;
    entry->phase = PANEL_PHASE_RESERVED;
    entry->status = PANEL_STATUS_NOT_SUBMITTED;
    err = panel_journal_save(journal);
    if (err != ESP_OK) {
        *error_code = NULL;
        nvs_close(journal);
        goto wipe_inputs;
    }
    ESP_LOGI(TAG, "command=RESERVED command_id_valid=true recipient_and_message=REDACTED");

    err = board_sim800c_at_diagnostic();
    if (err != ESP_OK) {
        ESP_LOGE(TAG, "AT_preflight=FAILED sms_submission=NOT_STARTED error=%s", esp_err_to_name(err));
        (void)panel_finish(journal, entry, PANEL_STATUS_NOT_SUBMITTED,
                           "AT_PREFLIGHT_FAILED", status, error_code);
        nvs_close(journal);
        goto wipe_inputs;
    }

    size_t segment_count = 0;
    err = msgflow_sms_encode_ucs2_submit(normalized_destination, message,
        (uint8_t)esp_random(), s_segments, &segment_count);
    if (err != ESP_OK) {
        ESP_LOGE(TAG, "PDU encoding failed error=%s payload=REDACTED", esp_err_to_name(err));
        (void)panel_finish(journal, entry, PANEL_STATUS_NOT_SUBMITTED,
                           "SMS_ENCODING_FAILED", status, error_code);
        nvs_close(journal);
        goto wipe_segments;
    }
    ESP_LOGI(TAG, "encoding=UCS2 segments=%u recipient_and_text=REDACTED", (unsigned)segment_count);

    err = sim800c_at_engine_open();
    const bool engine_open = err == ESP_OK;
    bool session_locked = false;
    if (err == ESP_OK) {
        err = sim800c_at_session_begin(5000);
        session_locked = err == ESP_OK;
    }
    /* The SIM800C may echo the full PDU. Disable echo before sending so a
     * long multipart segment cannot overflow the bounded response parser. */
    if (err == ESP_OK) err = command_expect_ok("ATE0", "ATE0", 2000);
    if (err == ESP_OK) err = command_expect_ok("CMGF", "AT+CMGF=0", 2000);

    bool submission_started = false;
    bool modem_rejected = false;
    size_t accepted_segments = 0;
    const char *submission_error = NULL;
    if (err == ESP_OK) {
        for (size_t i = 0; i < segment_count; ++i) {
            char cmgs_command[32];
            const int command_len = snprintf(cmgs_command, sizeof(cmgs_command), "AT+CMGS=%u",
                                             (unsigned)s_segments[i].tpdu_octets);
            if (command_len <= 0 || command_len >= (int)sizeof(cmgs_command)) {
                err = ESP_ERR_INVALID_SIZE;
                break;
            }
            ESP_LOGI(TAG, "TX segment=%u/%u command=AT+CMGS tpdu_octets=%u",
                     (unsigned)(i + 1), (unsigned)segment_count,
                     (unsigned)s_segments[i].tpdu_octets);
            const sim800c_at_request_t prompt_request = {
                .label = "CMGS",
                .command = cmgs_command,
                .timeout_ms = 10000,
                .terminal = SIM800C_AT_TERMINAL_PROMPT,
            };
            sim800c_at_result_t prompt_result = {0};
            err = sim800c_at_execute(&prompt_request, &prompt_result);
            if (err != ESP_OK) break;

            panel_boundary_context_t boundary = {
                .nvs = journal, .entry = entry, .expires_at = expires_at
            };
            sim800c_at_result_t submit_result = {0};
            err = sim800c_at_submit_pdu(s_segments[i].hex, strlen(s_segments[i].hex), 60000,
                                        panel_record_submission_boundary, &boundary, &submit_result);
            submission_started = submission_started || submit_result.submission_started;
            modem_rejected = submit_result.submission_started && !submit_result.outcome_unknown &&
                             submit_result.modem_error_code != 0;
            if (err == ESP_OK && submit_result.cmgs_seen && submit_result.final_ok) {
                ++accepted_segments;
                ESP_LOGI(TAG, "segment=%u/%u outcome=MODEM_ACCEPTED reference=%d receipt_verified=false",
                         (unsigned)(i + 1), (unsigned)segment_count,
                         submit_result.message_reference);
                continue;
            }
            ESP_LOGE(TAG, "segment=%u/%u submit=STOPPED modem_outcome=%s no_retry=true",
                     (unsigned)(i + 1), (unsigned)segment_count,
                     submit_result.outcome_unknown ? "UNKNOWN" :
                     (modem_rejected ? "REJECTED" : "NOT_CONFIRMED"));
            submission_error = accepted_segments > 0 ? "MODEM_PARTIAL_UNKNOWN" :
                sim800c_at_submission_error(err, &submit_result);
            ESP_LOGE(TAG, "failure=%s error=%s cmgs_seen=%d final_ok=%d response_lines=%u accepted_segments=%u",
                     submission_error, esp_err_to_name(err), submit_result.cmgs_seen,
                     submit_result.final_ok, (unsigned)submit_result.response_lines,
                     (unsigned)accepted_segments);
            break;
        }
    }

    memset(s_segments, 0, sizeof(s_segments));
    if (session_locked) sim800c_at_session_end();
    if (engine_open) {
        const esp_err_t close_err = sim800c_at_engine_close();
        if (err == ESP_OK && close_err != ESP_OK) err = close_err;
    }

    panel_status_t final_status = PANEL_STATUS_NOT_SUBMITTED;
    const char *final_error = NULL;
    if (err == ESP_OK && accepted_segments == segment_count) {
        final_status = PANEL_STATUS_MODEM_ACCEPTED;
        ESP_LOGW(TAG, "all_segments=MODEM_ACCEPTED receipt_verified=false auto_resend=false");
    } else if (modem_rejected && accepted_segments == 0) {
        final_status = PANEL_STATUS_MODEM_REJECTED;
        final_error = "MODEM_REJECTED";
    } else if (submission_started || accepted_segments > 0) {
        final_status = PANEL_STATUS_OUTCOME_UNKNOWN;
        final_error = submission_error != NULL ? submission_error :
            (accepted_segments == segment_count ? "MODEM_CLEANUP_FAILED" : "MODEM_PARTIAL_UNKNOWN");
    } else {
        final_status = PANEL_STATUS_NOT_SUBMITTED;
        final_error = modem_rejected ? "MODEM_REJECTED" : "SMS_NOT_SUBMITTED";
    }
    const esp_err_t persist_err = panel_finish(journal, entry, final_status, final_error,
                                               status, error_code);
    nvs_close(journal);
    err = persist_err == ESP_OK ? err : persist_err;
    goto wipe_inputs;

wipe_segments:
    memset(s_segments, 0, sizeof(s_segments));
    goto wipe_inputs;
wipe_inputs:
    memset(normalized_destination, 0, sizeof(normalized_destination));
    return err;
#endif
}

esp_err_t board_sim800c_panel_results_load(board_panel_result_t *results,
                                           size_t capacity, size_t *count)
{
    if (results == NULL || count == NULL || capacity < BOARD_PANEL_RESULT_CAPACITY) {
        return ESP_ERR_INVALID_ARG;
    }
    *count = 0;
#if (!defined(CONFIG_MSGFLOW_MQTT_SMS_TEST) && !defined(CONFIG_MSGFLOW_MQTT_DEVICE_SERVICE)) || \
    !defined(CONFIG_MSGFLOW_BOARD_CONFIRMED) || \
    !defined(CONFIG_MSGFLOW_MODEM_WIRING_VERIFIED) || !defined(CONFIG_IDF_TARGET_ESP32)
    return ESP_ERR_INVALID_STATE;
#else
    esp_err_t err = nvs_flash_init();
    if (err != ESP_OK) return err;
    nvs_handle_t nvs;
    err = nvs_open(PANEL_JOURNAL_NAMESPACE, NVS_READWRITE, &nvs);
    if (err != ESP_OK) return err;
    err = panel_journal_load(nvs);
    if (err != ESP_OK) {
        nvs_close(nvs);
        return err;
    }

    for (size_t i = 0; i < PANEL_JOURNAL_CAPACITY; ++i) {
        panel_journal_entry_t *entry = &s_panel_journal.entries[i];
        if (entry->command_id[0] == '\0' || entry->phase == PANEL_PHASE_ACKED ||
            entry->phase == PANEL_PHASE_EMPTY) continue;

        if (entry->phase == PANEL_PHASE_RESERVED ||
            entry->phase == PANEL_PHASE_SUBMISSION_STARTED) {
            const uint8_t previous_phase = entry->phase;
            const uint8_t previous_status = entry->status;
            char previous_error[PANEL_ERROR_CODE_MAX + 1];
            memcpy(previous_error, entry->error_code, sizeof(previous_error));
            entry->phase = PANEL_PHASE_FINAL;
            if (previous_phase == PANEL_PHASE_SUBMISSION_STARTED) {
                entry->status = PANEL_STATUS_OUTCOME_UNKNOWN;
                strlcpy(entry->error_code, "MODEM_SEND_INTERRUPTED", sizeof(entry->error_code));
            } else {
                entry->status = PANEL_STATUS_NOT_SUBMITTED;
                strlcpy(entry->error_code, "RESET_BEFORE_SUBMISSION", sizeof(entry->error_code));
            }
            err = panel_journal_save(nvs);
            if (err != ESP_OK) {
                entry->phase = previous_phase;
                entry->status = previous_status;
                memcpy(entry->error_code, previous_error, sizeof(entry->error_code));
                nvs_close(nvs);
                return err;
            }
        }

        if (entry->phase != PANEL_PHASE_FINAL) {
            nvs_close(nvs);
            return ESP_ERR_INVALID_STATE;
        }
        board_panel_result_t *result = &results[*count];
        memset(result, 0, sizeof(*result));
        strlcpy(result->command_id, entry->command_id, sizeof(result->command_id));
        strlcpy(result->event_id, entry->event_id, sizeof(result->event_id));
        strlcpy(result->status, panel_status_name((panel_status_t)entry->status), sizeof(result->status));
        strlcpy(result->error_code, entry->error_code, sizeof(result->error_code));
        ++*count;
    }
    nvs_close(nvs);
    return ESP_OK;
#endif
}

esp_err_t board_sim800c_panel_result_ack(const char *command_id, const char *event_id)
{
#if (!defined(CONFIG_MSGFLOW_MQTT_SMS_TEST) && !defined(CONFIG_MSGFLOW_MQTT_DEVICE_SERVICE)) || \
    !defined(CONFIG_MSGFLOW_BOARD_CONFIRMED) || \
    !defined(CONFIG_MSGFLOW_MODEM_WIRING_VERIFIED) || !defined(CONFIG_IDF_TARGET_ESP32)
    (void)command_id;
    (void)event_id;
    return ESP_ERR_INVALID_STATE;
#else
    if (!panel_valid_uuid(command_id) || !panel_valid_uuid(event_id)) return ESP_ERR_INVALID_ARG;
    esp_err_t err = nvs_flash_init();
    if (err != ESP_OK) return err;
    nvs_handle_t nvs;
    err = nvs_open(PANEL_JOURNAL_NAMESPACE, NVS_READWRITE, &nvs);
    if (err != ESP_OK) return err;
    err = panel_journal_load(nvs);
    if (err != ESP_OK) {
        nvs_close(nvs);
        return err;
    }
    panel_journal_entry_t *entry = panel_find_entry(command_id);
    if (entry == NULL || strcmp(entry->event_id, event_id) != 0) {
        nvs_close(nvs);
        return ESP_ERR_NOT_FOUND;
    }
    if (entry->phase == PANEL_PHASE_ACKED) {
        nvs_close(nvs);
        return ESP_OK;
    }
    if (entry->phase != PANEL_PHASE_FINAL) {
        nvs_close(nvs);
        return ESP_ERR_INVALID_STATE;
    }
    entry->phase = PANEL_PHASE_ACKED;
    err = panel_journal_save(nvs);
    if (err != ESP_OK) entry->phase = PANEL_PHASE_FINAL;
    nvs_close(nvs);
    return err;
#endif
}
