#pragma once
#include <stdint.h>
#include <stddef.h>
#include "esp_err.h"

/** Finite hardware test, not a modem driver. Requires a physical TX/RX jumper. */
esp_err_t board_uart_loopback(void);
/** Finite, opt-in SIM800C read-only AT diagnostic. */
esp_err_t board_sim800c_at_diagnostic(void);
/** One-shot, explicitly gated PDU submission test. ESP_OK means modem accepted all segments. */
esp_err_t board_sim800c_sms_test(void);
/** Execute one expiring MQTT SMS command with durable per-command replay protection. */
esp_err_t board_sim800c_panel_sms_test(const char *command_id, const char *recipient,
                                       const char *message, int64_t expires_at,
                                       char event_id[37], const char **status,
                                       const char **error_code);

#define BOARD_PANEL_RESULT_CAPACITY 32
#define BOARD_PANEL_RESULT_ERROR_MAX 24
typedef struct {
    char command_id[37];
    char event_id[37];
    char status[24];
    char error_code[BOARD_PANEL_RESULT_ERROR_MAX + 1];
} board_panel_result_t;

/** Load durable modem results that the backend has not acknowledged yet. */
esp_err_t board_sim800c_panel_results_load(board_panel_result_t *results,
                                           size_t capacity, size_t *count);
/** Durably acknowledge one exact command/result pair; never resubmits an SMS. */
esp_err_t board_sim800c_panel_result_ack(const char *command_id, const char *event_id);
