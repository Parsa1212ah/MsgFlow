#pragma once
#include "driver/gpio.h"
#include "driver/uart.h"
#include "esp_err.h"

#define SIM800C_UART_PORT UART_NUM_1
#define SIM800C_UART_TX GPIO_NUM_25
#define SIM800C_UART_RX GPIO_NUM_26

esp_err_t sim800c_uart_open(void);
esp_err_t sim800c_uart_close(void);
