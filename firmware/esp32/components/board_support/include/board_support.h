#pragma once
#include "esp_err.h"

/** Finite hardware test, not a modem driver. Requires a physical TX/RX jumper. */
esp_err_t board_uart_loopback(void);
/** Finite, opt-in SIM800C read-only AT diagnostic. */
esp_err_t board_sim800c_at_diagnostic(void);
/** One-shot, explicitly gated PDU submission test. ESP_OK means modem accepted all segments. */
esp_err_t board_sim800c_sms_test(void);
/** Execute one MQTT-triggered, fixed-destination test send with the admin-supplied message. */
esp_err_t board_sim800c_panel_sms_test(const char *command_id, const char *message, const char **status);
