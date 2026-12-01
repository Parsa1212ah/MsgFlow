"""Run actual diagnostic/UART C code with deterministic host UART responses.

Run from a Visual Studio Developer shell: python tests/test_firmware.py
Requires cl.exe. Temporary stubs exercise control flow, not physical hardware.
"""
from pathlib import Path
import subprocess
import tempfile

root = Path(__file__).resolve().parents[1]
source = root / 'firmware/esp32/components/board_support'
common = r'''
#pragma once
#include <stddef.h>
#include <stdint.h>
#include <stdbool.h>
typedef int esp_err_t;
typedef int uart_port_t;
typedef struct { int baud_rate, data_bits, parity, stop_bits, flow_ctrl, source_clk; } uart_config_t;
#define ESP_OK 0
#define ESP_FAIL -1
#define ESP_ERR_INVALID_STATE 2
#define ESP_ERR_INVALID_SIZE 3
#define ESP_ERR_INVALID_RESPONSE 4
#define ESP_ERR_TIMEOUT 5
#define CONFIG_MSGFLOW_AT_DIAGNOSTIC 1
#define CONFIG_MSGFLOW_BOARD_CONFIRMED 1
#define CONFIG_MSGFLOW_MODEM_WIRING_VERIFIED 1
#define CONFIG_IDF_TARGET_ESP32 1
#define SIM800C_UART_PORT 1
#define SIM800C_UART_TX 25
#define SIM800C_UART_RX 26
#define UART_DATA_8_BITS 8
#define UART_PARITY_DISABLE 0
#define UART_STOP_BITS_1 1
#define UART_HW_FLOWCTRL_DISABLE 0
#define UART_SCLK_DEFAULT 0
#define UART_PIN_NO_CHANGE -1
#define pdMS_TO_TICKS(x) (x)
#define ESP_LOGI(...) ((void)0)
#define ESP_LOGW(...) ((void)0)
#define ESP_LOGE(...) ((void)0)
esp_err_t sim800c_uart_open(void);
esp_err_t sim800c_uart_close(void);
int uart_driver_install(int, int, int, int, void *, int);
int uart_param_config(int, const uart_config_t *);
int uart_set_pin(int, int, int, int, int);
int uart_driver_delete(int);
int gpio_reset_pin(int);
int uart_flush_input(int);
int uart_write_bytes(int, const void *, size_t);
int uart_wait_tx_done(int, int);
int uart_read_bytes(int, void *, size_t, int);
int64_t esp_timer_get_time(void);
void vTaskDelay(int);
'''
harness = r'''
#include <assert.h>
#include <stdio.h>
#include <string.h>
#define TAG diagnostic_tag
#include "DIAGNOSTIC"
#undef TAG
#include "UART_SOURCE"
static const char *response, *csq, *cpin, *creg;
static int installed_error, parameter_error, deletes, resets, writes, polls;
static int64_t now;
int uart_driver_install(int p,int a,int b,int c,void *d,int e) { return installed_error; }
int uart_param_config(int p,const uart_config_t *c) { return parameter_error; }
int uart_set_pin(int p,int a,int b,int c,int d) { return ESP_OK; }
int uart_driver_delete(int p) { ++deletes; return ESP_OK; }
int gpio_reset_pin(int p) { ++resets; return ESP_OK; }
int uart_flush_input(int p) { return ESP_OK; }
int uart_wait_tx_done(int p,int t) { return ESP_OK; }
int uart_write_bytes(int p,const void *data,size_t n) {
    const char *s = data; ++writes;
    if (!strncmp(s,"AT+CSQ",6)) response=csq;
    else if (!strncmp(s,"AT+CPIN?",8)) response=cpin;
    else if (!strncmp(s,"AT+CREG?",8)) { response=creg; ++polls; }
    else response="\r\nOK\r\n";
    return (int)n;
}
int uart_read_bytes(int p,void *b,size_t n,int t) {
    now += 1000;
    if (response && *response) { *(char *)b=*response++; return 1; }
    now += (int64_t)t*1000; return 0;
}
int64_t esp_timer_get_time(void) { return now; }
void vTaskDelay(int t) { now += (int64_t)t*1000; }
static void reset(void) {
    response=""; csq="\r\n+CSQ: 30,0\r\nOK\r\n";
    cpin="\r\n+CPIN: READY\r\nOK\r\n";
    creg="\r\n+CREG: 0,1\r\nOK\r\n";
    installed_error=parameter_error=deletes=resets=writes=polls=0; now=0;
}
int main(void) {
    reset(); assert(board_sim800c_at_diagnostic()==ESP_OK); assert(writes==5 && deletes==1 && resets==2);
    reset(); csq="+CSQ: 31,0\r\nOK\r\n"; assert(board_sim800c_at_diagnostic()==ESP_OK);
    reset(); csq="+CSQ: 99,99\r\nOK\r\n"; assert(board_sim800c_at_diagnostic()==ESP_OK);
    const char *bad[] = {"OK\r\n", "+CSQ: ,0\r\nOK\r\n", "+CSQ: 30,\r\nOK\r\n",
        "+CSQ: 32,0\r\nOK\r\n", "+CSQ: 30,8\r\nOK\r\n", "+CSQ: 30,0junk\r\nOK\r\n",
        "+CSQ: -1,0\r\nOK\r\n", "+CSQ: 30,0\r\n+CSQ: bad\r\nOK\r\n"};
    for (size_t i=0;i<sizeof(bad)/sizeof(bad[0]);++i) {
        reset(); csq=bad[i]; assert(board_sim800c_at_diagnostic()==ESP_ERR_INVALID_RESPONSE);
        assert(deletes==1 && resets==2);
    }
    reset(); cpin="+CPIN: SIM PIN\r\nOK\r\n"; assert(board_sim800c_at_diagnostic()==ESP_ERR_INVALID_STATE); assert(writes==3);
    reset(); creg="+CREG: 0,3\r\nOK\r\n"; assert(board_sim800c_at_diagnostic()==ESP_ERR_INVALID_STATE); assert(polls==1);
    reset(); creg="+CREG: 0,2\r\nOK\r\n"; assert(board_sim800c_at_diagnostic()==ESP_ERR_TIMEOUT); assert(polls==6);
    reset(); creg="+CREG: 0,5\r\nOK\r\n"; assert(board_sim800c_at_diagnostic()==ESP_OK);
    reset(); csq=""; assert(board_sim800c_at_diagnostic()==ESP_ERR_TIMEOUT); assert(writes==7);
    reset(); csq="ERROR\r\n"; assert(board_sim800c_at_diagnostic()==ESP_FAIL);
    reset(); installed_error=ESP_ERR_INVALID_STATE; assert(sim800c_uart_open()==ESP_ERR_INVALID_STATE); assert(deletes==0 && resets==0);
    reset(); parameter_error=ESP_FAIL; assert(sim800c_uart_open()==ESP_FAIL); assert(deletes==1 && resets==2);
    puts("PASS: 19 diagnostic/UART regression scenarios (mock hardware)");
}
'''
with tempfile.TemporaryDirectory(prefix='msgflow-host-') as name:
    tmp = Path(name)
    (tmp/'mock.h').write_text(common)
    for header in ['sdkconfig.h','board_support.h','sim800c_uart.h','esp_log.h','esp_timer.h',
                   'driver/uart.h','driver/gpio.h','freertos/FreeRTOS.h','freertos/task.h']:
        p=tmp/header
        p.parent.mkdir(parents=True,exist_ok=True)
        p.write_text('#include "mock.h"\n')
    harness=harness.replace('DIAGNOSTIC',(source/'sim800c_at_diagnostic.c').as_posix())
    harness=harness.replace('UART_SOURCE',(source/'sim800c_uart.c').as_posix())
    (tmp/'test.c').write_text(harness)
    subprocess.run(['cl','/nologo','/TC','/std:c11','/utf-8','/I'+str(tmp),'test.c','/Fe:test.exe'],cwd=tmp,check=True)
    subprocess.run([str(tmp/'test.exe')],cwd=tmp,check=True)
