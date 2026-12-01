#include <string.h>
#include "sdkconfig.h"
#include "board_support.h"
#include "driver/uart.h"
#include "driver/gpio.h"
#include "esp_timer.h"
#include "esp_log.h"

static const char *TAG = "uart";

esp_err_t board_uart_loopback(void)
{
#if !defined(CONFIG_MSGFLOW_UART_LOOPBACK) || !defined(CONFIG_IDF_TARGET_ESP32) || \
    !defined(CONFIG_MSGFLOW_BOARD_CONFIRMED) || !defined(CONFIG_MSGFLOW_MODEM_DISCONNECTED)
    ESP_LOGW(TAG, "stage=gate_rejected no hardware touched; loopback requires all safety flags");
    return ESP_ERR_INVALID_STATE;
#else
    const uart_port_t port = UART_NUM_1;
    const gpio_num_t tx = GPIO_NUM_25, rx = GPIO_NUM_26;
    const uart_config_t config = {
        .baud_rate = 9600, .data_bits = UART_DATA_8_BITS,
        .parity = UART_PARITY_DISABLE, .stop_bits = UART_STOP_BITS_1,
        .flow_ctrl = UART_HW_FLOWCTRL_DISABLE, .source_clk = UART_SCLK_DEFAULT,
    };
    const char *stage = "driver_install";
    ESP_LOGI(TAG, "stage=%s port=1 TX=25 RX=26 baud=9600 format=8N1 flow_control=none RX_buffer=512", stage);
    esp_err_t result = uart_driver_install(port, 512, 0, 0, NULL, 0);
    if (result != ESP_OK) {
        ESP_LOGE(TAG, "stage=%s error=%s", stage, esp_err_to_name(result));
        return result;
    }
    stage = "parameter_config";
    ESP_LOGI(TAG, "stage=%s", stage);
    result = uart_param_config(port, &config);
    if (result != ESP_OK) goto cleanup;
    stage = "pin_routing";
    ESP_LOGI(TAG, "stage=%s", stage);
    result = uart_set_pin(port, tx, rx, UART_PIN_NO_CHANGE, UART_PIN_NO_CHANGE);
    if (result != ESP_OK) goto cleanup;
    stage = "flush_input";
    ESP_LOGI(TAG, "stage=%s", stage);
    result = uart_flush_input(port);
    if (result != ESP_OK) goto cleanup;
    const unsigned char pattern[] = {0x55, 0xaa, 0x00, 0xff, 'M', 'S', 'G', 'F'};
    unsigned char received[sizeof(pattern)] = {0};
    stage = "tx_write";
    ESP_LOGI(TAG, "stage=%s bytes=%u payload_omitted=true", stage, (unsigned)sizeof(pattern));
    if (uart_write_bytes(port, pattern, sizeof(pattern)) != sizeof(pattern)) {
        result = ESP_FAIL;
        goto cleanup;
    }
    stage = "tx_wait";
    ESP_LOGI(TAG, "stage=%s", stage);
    result = uart_wait_tx_done(port, pdMS_TO_TICKS(1000));
    if (result != ESP_OK) goto cleanup;
    stage = "rx_read";
    ESP_LOGI(TAG, "stage=%s deadline_ms=1000", stage);
    size_t total = 0;
    const int64_t deadline = esp_timer_get_time() + 1000000;
    while (total < sizeof(pattern) && esp_timer_get_time() < deadline) {
        int count = uart_read_bytes(port, received + total, sizeof(pattern) - total,
                                    pdMS_TO_TICKS(20));
        if (count < 0) { result = ESP_FAIL; goto cleanup; }
        total += (size_t)count;
    }
    ESP_LOGI(TAG, "stage=rx_complete received_bytes=%u expected_bytes=%u",
             (unsigned)total, (unsigned)sizeof(pattern));
    stage = "rx_verify";
    result = total != sizeof(pattern) ? ESP_ERR_TIMEOUT :
             memcmp(pattern, received, sizeof(pattern)) ? ESP_FAIL : ESP_OK;
cleanup:
    if (result == ESP_ERR_TIMEOUT) {
        ESP_LOGW(TAG, "stage=%s timeout error=%s", stage, esp_err_to_name(result));
    } else if (result != ESP_OK) {
        ESP_LOGE(TAG, "stage=%s failed error=%s", stage, esp_err_to_name(result));
    } else {
        ESP_LOGI(TAG, "stage=rx_verify matched=true");
    }
    ESP_LOGI(TAG, "stage=cleanup deleting driver and resetting test pins");
    const esp_err_t driver_cleanup = uart_driver_delete(port);
    const esp_err_t tx_cleanup = gpio_reset_pin(tx);
    const esp_err_t rx_cleanup = gpio_reset_pin(rx);
    if (driver_cleanup != ESP_OK || tx_cleanup != ESP_OK || rx_cleanup != ESP_OK) {
        ESP_LOGE(TAG, "stage=cleanup driver=%s TX=%s RX=%s",
                 esp_err_to_name(driver_cleanup), esp_err_to_name(tx_cleanup), esp_err_to_name(rx_cleanup));
        if (result == ESP_OK) result = ESP_FAIL;
    } else {
        ESP_LOGI(TAG, "stage=cleanup complete");
    }
    return result;
#endif
}
