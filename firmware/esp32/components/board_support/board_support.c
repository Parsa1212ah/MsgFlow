#include <string.h>
#include "sdkconfig.h"
#include "board_support.h"
#include "driver/uart.h"
#include "driver/gpio.h"
#include "esp_timer.h"

esp_err_t board_uart_loopback(void)
{
#if !defined(CONFIG_MSGFLOW_UART_LOOPBACK) || !defined(CONFIG_IDF_TARGET_ESP32) || \
    !defined(CONFIG_MSGFLOW_BOARD_CONFIRMED) || !defined(CONFIG_MSGFLOW_MODEM_DISCONNECTED)
    return ESP_ERR_INVALID_STATE;
#else
    const uart_port_t port = UART_NUM_1;
    const gpio_num_t tx = GPIO_NUM_25, rx = GPIO_NUM_26;
    const uart_config_t config = {
        .baud_rate = 9600, .data_bits = UART_DATA_8_BITS,
        .parity = UART_PARITY_DISABLE, .stop_bits = UART_STOP_BITS_1,
        .flow_ctrl = UART_HW_FLOWCTRL_DISABLE, .source_clk = UART_SCLK_DEFAULT,
    };
    esp_err_t result = uart_driver_install(port, 512, 0, 0, NULL, 0);
    if (result != ESP_OK) return result;
    result = uart_param_config(port, &config);
    if (result != ESP_OK) goto cleanup;
    result = uart_set_pin(port, tx, rx, UART_PIN_NO_CHANGE, UART_PIN_NO_CHANGE);
    if (result != ESP_OK) goto cleanup;
    result = uart_flush_input(port);
    if (result != ESP_OK) goto cleanup;
    const unsigned char pattern[] = {0x55, 0xaa, 0x00, 0xff, 'M', 'S', 'G', 'F'};
    unsigned char received[sizeof(pattern)] = {0};
    if (uart_write_bytes(port, pattern, sizeof(pattern)) != sizeof(pattern)) {
        result = ESP_FAIL;
        goto cleanup;
    }
    result = uart_wait_tx_done(port, pdMS_TO_TICKS(1000));
    if (result != ESP_OK) goto cleanup;
    size_t total = 0;
    const int64_t deadline = esp_timer_get_time() + 1000000;
    while (total < sizeof(pattern) && esp_timer_get_time() < deadline) {
        int count = uart_read_bytes(port, received + total, sizeof(pattern) - total,
                                    pdMS_TO_TICKS(20));
        if (count < 0) { result = ESP_FAIL; goto cleanup; }
        total += (size_t)count;
    }
    result = total != sizeof(pattern) ? ESP_ERR_TIMEOUT :
             memcmp(pattern, received, sizeof(pattern)) ? ESP_FAIL : ESP_OK;
cleanup:
    uart_driver_delete(port);
    gpio_reset_pin(tx);
    gpio_reset_pin(rx);
    return result;
#endif
}
