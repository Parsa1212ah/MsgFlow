#pragma once

#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

#include "esp_err.h"

#define SIM800C_AT_LABEL_MAX 24
#define SIM800C_AT_COMMAND_MAX 96
#define SIM800C_AT_LINE_MAX 256

typedef enum {
    SIM800C_AT_TERMINAL_OK = 0,
    SIM800C_AT_TERMINAL_PROMPT,
} sim800c_at_terminal_t;

typedef enum {
    SIM800C_AT_URC_SMS_STORED = 1,
    SIM800C_AT_URC_REGISTRATION,
    SIM800C_AT_URC_CALL,
    SIM800C_AT_URC_OTHER,
} sim800c_at_urc_type_t;

typedef struct {
    sim800c_at_urc_type_t type;
    uint16_t storage_index;
    char storage[4];
} sim800c_at_urc_t;

typedef esp_err_t (*sim800c_at_line_handler_t)(const char *line, size_t length,
                                                void *context);
typedef esp_err_t (*sim800c_at_submit_boundary_t)(void *context);

typedef struct {
    const char *label;       /* Sanitized constant, never the full AT command. */
    const char *command;     /* Bounded AT command without CR/LF. */
    uint32_t timeout_ms;
    sim800c_at_terminal_t terminal;
    sim800c_at_line_handler_t on_line;
    void *context;
} sim800c_at_request_t;

typedef struct {
    int modem_error_code;
    int message_reference;
    uint16_t response_lines;
    bool final_ok;
    bool prompt_seen;
    bool cmgs_seen;
    bool submission_started;
    bool outcome_unknown;
} sim800c_at_result_t;

esp_err_t sim800c_at_engine_open(void);
esp_err_t sim800c_at_engine_close(void);

/* A recursive session lock prevents other tasks interleaving multipart SMS. */
esp_err_t sim800c_at_session_begin(uint32_t timeout_ms);
void sim800c_at_session_end(void);

esp_err_t sim800c_at_execute(const sim800c_at_request_t *request,
                             sim800c_at_result_t *result);

/* Requires a successful PROMPT transaction. The boundary callback must durably
 * journal submission_started before this function attempts the Ctrl+Z byte. */
esp_err_t sim800c_at_submit_pdu(const char *pdu_hex, size_t pdu_hex_length,
                                uint32_t result_timeout_ms,
                                sim800c_at_submit_boundary_t before_ctrl_z,
                                void *context, sim800c_at_result_t *result);

esp_err_t sim800c_at_next_urc(sim800c_at_urc_t *event, uint32_t timeout_ms);

/* Fixed, non-sensitive codes fit the existing 24-character durable journal.
 * They describe observed failure evidence, never handset delivery. */
const char *sim800c_at_submission_error(esp_err_t error, const sim800c_at_result_t *result);
