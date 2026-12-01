#include <stdio.h>
#include <stdbool.h>
#include <stdlib.h>
#include <string.h>
#include "sdkconfig.h"
#include "board_support.h"
#include "driver/uart.h"
#include "driver/gpio.h"
#include "esp_log.h"
#include "esp_timer.h"

#ifdef CONFIG_MSGFLOW_AT_DIAGNOSTIC
static const char *TAG = "sim800c_at";

static void log_sanitized_line(const char *command, const char *line, size_t length)
{
    if (!strcmp(line, "OK") || !strcmp(line, "ERROR")) {
        ESP_LOGI(TAG, "RX command=%s bytes=%u response=%s", command,
                 (unsigned)length, line);
    } else if (!strncmp(line, "+CPIN: ", 7)) {
        const char *state = line + 7;
        const bool known = !strcmp(state, "READY") || !strcmp(state, "SIM PIN") ||
                           !strcmp(state, "SIM PUK") || !strcmp(state, "NOT INSERTED");
        ESP_LOGI(TAG, "RX command=%s bytes=%u cpin_state=%s", command,
                 (unsigned)length, known ? state : "OTHER");
    } else if (!strncmp(line, "+CSQ: ", 6)) {
        char *end = NULL;
        long rssi = strtol(line + 6, &end, 10);
        long ber = -1;
        if (end && *end == ',') ber = strtol(end + 1, &end, 10);
        if (rssi >= 0 && rssi <= 99 && ber >= 0 && ber <= 99 && end && *end == 0) {
            ESP_LOGI(TAG, "RX command=%s bytes=%u rssi=%ld ber=%ld", command,
                     (unsigned)length, rssi, ber);
        } else {
            ESP_LOGW(TAG, "RX command=%s bytes=%u response=MALFORMED_CSQ", command,
                     (unsigned)length);
        }
    } else if (!strncmp(line, "+CME ERROR", 10) || !strncmp(line, "+CMS ERROR", 10)) {
        ESP_LOGE(TAG, "RX command=%s bytes=%u response=MODEM_ERROR_REDACTED",
                 command, (unsigned)length);
    } else if (!strcmp(command, "ATI")) {
        ESP_LOGI(TAG, "RX command=ATI bytes=%u response=IDENTIFICATION_REDACTED",
                 (unsigned)length);
    } else if (strcmp(line, command)) {
        ESP_LOGI(TAG, "RX command=%s bytes=%u response=UNRECOGNIZED_REDACTED",
                 command, (unsigned)length);
    }
}
#endif

esp_err_t board_sim800c_at_diagnostic(void)
{
#if !defined(CONFIG_MSGFLOW_AT_DIAGNOSTIC) || !defined(CONFIG_MSGFLOW_BOARD_CONFIRMED) || \
    !defined(CONFIG_MSGFLOW_MODEM_WIRING_VERIFIED) || !defined(CONFIG_IDF_TARGET_ESP32)
    return ESP_ERR_INVALID_STATE;
#else
    const uart_port_t port = UART_NUM_1;
    const uart_config_t cfg = {.baud_rate=9600, .data_bits=UART_DATA_8_BITS,
        .parity=UART_PARITY_DISABLE, .stop_bits=UART_STOP_BITS_1,
        .flow_ctrl=UART_HW_FLOWCTRL_DISABLE, .source_clk=UART_SCLK_DEFAULT};
    esp_err_t err = uart_driver_install(port, 1024, 0, 0, NULL, 0);
    if (err != ESP_OK) return err;
    err = uart_param_config(port, &cfg);
    if (err == ESP_OK) err = uart_set_pin(port, GPIO_NUM_25, GPIO_NUM_26, UART_PIN_NO_CHANGE, UART_PIN_NO_CHANGE);
    if (err != ESP_OK) goto done;
    ESP_LOGI(TAG, "UART1 ready TX=25 RX=26 9600 8N1; bounded read-only diagnostic");
    const char *commands[] = {"AT", "ATI", "AT+CPIN?", "AT+CSQ"};
    for (unsigned c=0; c<4; ++c) {
        bool ok=false;
        for (unsigned attempt=1; attempt<=3 && !ok; ++attempt) {
            err = uart_flush_input(port);
            if (err != ESP_OK) {
                ESP_LOGE(TAG, "RX flush failed command=%s error=%s", commands[c], esp_err_to_name(err));
                goto done;
            }
            ESP_LOGI(TAG, "TX command=%s attempt=%u", commands[c], attempt);
            char tx[24];
            int n=snprintf(tx,sizeof(tx),"%s\r",commands[c]);
            if (n<=0 || n>=(int)sizeof(tx) || uart_write_bytes(port,tx,n)!=n) { err=ESP_FAIL; goto done; }
            err = uart_wait_tx_done(port, pdMS_TO_TICKS(1000));
            if (err != ESP_OK) {
                ESP_LOGE(TAG, "TX completion failed command=%s error=%s", commands[c], esp_err_to_name(err));
                goto done;
            }
            char line[96]; size_t used=0;
            int64_t deadline=esp_timer_get_time()+2000000;
            while (esp_timer_get_time()<deadline) {
                uint8_t ch;
                int count=uart_read_bytes(port,&ch,1,pdMS_TO_TICKS(20));
                if (count<0) { err=ESP_FAIL; goto done; }
                if (!count) continue;
                if (ch=='\r' || ch=='\n') {
                    if (!used) continue;
                    line[used]=0;
                    log_sanitized_line(commands[c], line, used);
                    if (!strcmp(line,"OK")) { ok=true; break; }
                    if (!strcmp(line,"ERROR") || !strncmp(line,"+CME ERROR",10) ||
                        !strncmp(line,"+CMS ERROR",10)) { err=ESP_FAIL; goto done; }
                    used=0;
                } else if (used<sizeof(line)-1) line[used++]=(char)ch;
                else { ESP_LOGE(TAG,"RX line overflow command=%s",commands[c]); err=ESP_ERR_INVALID_SIZE; goto done; }
            }
            if (!ok) ESP_LOGW(TAG,"timeout command=%s attempt=%u",commands[c],attempt);
        }
        if (!ok) { err=ESP_ERR_TIMEOUT; goto done; }
    }
    err=ESP_OK;
done:
    if (err!=ESP_OK) ESP_LOGE(TAG,"diagnostic stopped: %s",esp_err_to_name(err));
    uart_driver_delete(port);
    gpio_reset_pin(GPIO_NUM_25);
    gpio_reset_pin(GPIO_NUM_26);
    return err;
#endif
}
