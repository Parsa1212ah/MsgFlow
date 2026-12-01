#include "sim800c_uart.h"
#include "driver/gpio.h"
#include "esp_log.h"

static const char *TAG = "sim800c_uart";

esp_err_t sim800c_uart_open(void)
{
    const uart_config_t config = {
        .baud_rate = 9600,
        .data_bits = UART_DATA_8_BITS,
        .parity = UART_PARITY_DISABLE,
        .stop_bits = UART_STOP_BITS_1,
        .flow_ctrl = UART_HW_FLOWCTRL_DISABLE,
        .source_clk = UART_SCLK_DEFAULT,
    };
    esp_err_t err = uart_driver_install(SIM800C_UART_PORT, 1024, 0, 0, NULL, 0);
    /* A failed install does not give us ownership of an existing driver. */
    if (err != ESP_OK) {
        ESP_LOGE(TAG, "driver install failed error=%s", esp_err_to_name(err));
        return err;
    }
    err = uart_param_config(SIM800C_UART_PORT, &config);
    if (err == ESP_OK) err = uart_set_pin(SIM800C_UART_PORT, SIM800C_UART_TX, SIM800C_UART_RX,
                                          UART_PIN_NO_CHANGE, UART_PIN_NO_CHANGE);
    if (err != ESP_OK) {
        ESP_LOGE(TAG, "open failed error=%s", esp_err_to_name(err));
        uart_driver_delete(SIM800C_UART_PORT);
        gpio_reset_pin(SIM800C_UART_TX);
        gpio_reset_pin(SIM800C_UART_RX);
        return err;
    }
    ESP_LOGI(TAG, "UART1 ready TX=25 RX=26 9600 8N1 flow_control=none");
    return ESP_OK;
}

esp_err_t sim800c_uart_close(void)
{
    const esp_err_t driver = uart_driver_delete(SIM800C_UART_PORT);
    const esp_err_t tx = gpio_reset_pin(SIM800C_UART_TX);
    const esp_err_t rx = gpio_reset_pin(SIM800C_UART_RX);
    if (driver != ESP_OK || tx != ESP_OK || rx != ESP_OK) {
        ESP_LOGE(TAG, "close failed driver=%s TX=%s RX=%s", esp_err_to_name(driver),
                 esp_err_to_name(tx), esp_err_to_name(rx));
        return ESP_FAIL;
    }
    return ESP_OK;
}
