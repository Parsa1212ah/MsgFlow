#pragma once
#include "esp_err.h"

/** Finite hardware test, not a modem driver. Requires a physical TX/RX jumper. */
esp_err_t board_uart_loopback(void);
