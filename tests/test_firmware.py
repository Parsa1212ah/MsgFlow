"""Compile the real ESP32 UART/AT engine against deterministic host mocks.

Run from a Visual Studio Developer shell: python tests/test_firmware.py
These scenarios exercise parser/control flow only, not ESP32 or modem hardware.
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
#include <string.h>
typedef int esp_err_t;
typedef int uart_port_t;
typedef unsigned TickType_t;
typedef int BaseType_t;
typedef void *SemaphoreHandle_t;
typedef struct mock_queue *QueueHandle_t;
typedef struct { int baud_rate, data_bits, parity, stop_bits, flow_ctrl, source_clk; } uart_config_t;
typedef struct mock_queue { size_t item_size; int head, count; unsigned char data[2048]; } mock_queue_t;
#define ESP_OK 0
#define ESP_FAIL -1
#define ESP_ERR_INVALID_STATE 2
#define ESP_ERR_INVALID_SIZE 3
#define ESP_ERR_INVALID_RESPONSE 4
#define ESP_ERR_TIMEOUT 5
#define ESP_ERR_NOT_FOUND 6
#define ESP_ERR_INVALID_ARG 7
#define ESP_ERR_NO_MEM 8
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
#define pdTRUE 1
#define pdFALSE 0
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
SemaphoreHandle_t xSemaphoreCreateRecursiveMutex(void);
BaseType_t xSemaphoreTakeRecursive(SemaphoreHandle_t, TickType_t);
BaseType_t xSemaphoreGiveRecursive(SemaphoreHandle_t);
QueueHandle_t xQueueCreate(unsigned, size_t);
BaseType_t xQueueSend(QueueHandle_t, const void *, TickType_t);
BaseType_t xQueueReceive(QueueHandle_t, void *, TickType_t);
BaseType_t xQueueReset(QueueHandle_t);
size_t strlcpy(char *, const char *, size_t);
'''
harness = r'''
#include <assert.h>
#include <stdio.h>
#include <string.h>
#define TAG diagnostic_tag
#include "DIAGNOSTIC"
#undef TAG
#define TAG uart_tag
#include "UART_SOURCE"
#undef TAG
#define TAG engine_tag
#include "ENGINE_SOURCE"
#undef TAG

static const char *response;
static const char *csq_response, *cpin_response, *creg_response;
static const char *submit_response;
static int installed_error, parameter_error, installs, deletes, resets, writes, polls, ctrl_z_writes;
static int64_t now_us;
static int fail_boundary;
static mock_queue_t queue_storage;
static int mutex_storage;

int uart_driver_install(int p,int a,int b,int c,void *d,int e) { (void)p;(void)a;(void)b;(void)c;(void)d;(void)e; ++installs; return installed_error; }
int uart_param_config(int p,const uart_config_t *c) { (void)p;(void)c; return parameter_error; }
int uart_set_pin(int p,int a,int b,int c,int d) { (void)p;(void)a;(void)b;(void)c;(void)d; return ESP_OK; }
int uart_driver_delete(int p) { (void)p; ++deletes; return ESP_OK; }
int gpio_reset_pin(int p) { (void)p; ++resets; return ESP_OK; }
int uart_flush_input(int p) { (void)p; response=""; return ESP_OK; }
int uart_wait_tx_done(int p,int t) { (void)p;(void)t; return ESP_OK; }
int uart_write_bytes(int p,const void *data,size_t n) {
    (void)p; ++writes;
    const unsigned char *bytes=data;
    if (n >= 8 && !memcmp(bytes,"AT+CMGS=",8)) response="> ";
    else if (n == 1 && bytes[0] == 0x1a) { ++ctrl_z_writes; response=submit_response; }
    else if (n >= 8 && !memcmp(bytes,"AT+CPIN?",8)) response=cpin_response;
    else if (n >= 8 && !memcmp(bytes,"AT+CREG?",8)) { response=creg_response; ++polls; }
    else if (n >= 6 && !memcmp(bytes,"AT+CSQ",6)) response=csq_response;
    else if (n >= 3 && !memcmp(bytes,"ATI",3)) response="SIM800C\r\nOK\r\n";
    else if (n >= 2 && !memcmp(bytes,"AT",2)) response="OK\r\n";
    return (int)n;
}
int uart_read_bytes(int p,void *b,size_t n,int t) {
    (void)p;(void)n;
    if (response && *response) { *(uint8_t *)b=(uint8_t)*response++; now_us+=1000; return 1; }
    now_us+=(int64_t)t*1000; return 0;
}
int64_t esp_timer_get_time(void) { return now_us; }
void vTaskDelay(int t) { now_us+=(int64_t)t*1000; }
SemaphoreHandle_t xSemaphoreCreateRecursiveMutex(void) { return &mutex_storage; }
BaseType_t xSemaphoreTakeRecursive(SemaphoreHandle_t m,TickType_t t) { (void)m;(void)t; return pdTRUE; }
BaseType_t xSemaphoreGiveRecursive(SemaphoreHandle_t m) { (void)m; return pdTRUE; }
QueueHandle_t xQueueCreate(unsigned n,size_t size) { (void)n; memset(&queue_storage,0,sizeof(queue_storage)); queue_storage.item_size=size; return &queue_storage; }
BaseType_t xQueueSend(QueueHandle_t q,const void *item,TickType_t t) {
    (void)t; if (q->count>=8) return 0;
    memcpy(q->data+q->count*q->item_size,item,q->item_size); ++q->count; return pdTRUE;
}
BaseType_t xQueueReceive(QueueHandle_t q,void *item,TickType_t t) {
    (void)t; if (!q->count) return 0;
    memcpy(item,q->data,q->item_size); memmove(q->data,q->data+q->item_size,(q->count-1)*q->item_size); --q->count; return pdTRUE;
}
BaseType_t xQueueReset(QueueHandle_t q) { q->head=q->count=0; return pdTRUE; }
size_t strlcpy(char *dst,const char *src,size_t cap) {
    size_t n=strlen(src); if (cap) { size_t take=n<cap-1?n:cap-1; memcpy(dst,src,take); dst[take]=0; } return n;
}
static esp_err_t before_ctrl_z(void *ctx) { (void)ctx; return fail_boundary ? ESP_FAIL : ESP_OK; }
static void reset(void) {
    response=""; csq_response="+CSQ: 30,0\r\nOK\r\n";
    cpin_response="+CPIN: READY\r\nOK\r\n";
    creg_response="+CREG: 0,1\r\nOK\r\n";
    submit_response="+CMGS: 7\r\nOK\r\n";
    installed_error=parameter_error=installs=deletes=resets=writes=polls=ctrl_z_writes=0;
    now_us=0; fail_boundary=0;
}
int main(void) {
#if !TEST_PREFLIGHT_ENABLED
    reset(); assert(board_sim800c_at_diagnostic()==ESP_ERR_INVALID_STATE);
    assert(installs==0 && writes==0 && deletes==0 && resets==0);
    puts("PASS: disabled/unverified profile leaves UART and GPIO untouched");
    return 0;
#endif
    reset(); assert(board_sim800c_at_diagnostic()==ESP_OK); assert(writes==5 && deletes==1 && resets==2);
    reset(); csq_response="+CSQ: 31,0\r\nOK\r\n"; assert(board_sim800c_at_diagnostic()==ESP_OK);
    reset(); csq_response="+CSQ: 99,99\r\nOK\r\n"; assert(board_sim800c_at_diagnostic()==ESP_OK);
    const char *bad[] = {"OK\r\n", "+CSQ: ,0\r\nOK\r\n", "+CSQ: 30,\r\nOK\r\n",
        "+CSQ: 32,0\r\nOK\r\n", "+CSQ: 30,8\r\nOK\r\n", "+CSQ: 30,0junk\r\nOK\r\n",
        "+CSQ: -1,0\r\nOK\r\n", "+CSQ: 30,0\r\n+CSQ: bad\r\nOK\r\n"};
    for (size_t i=0;i<sizeof(bad)/sizeof(bad[0]);++i) {
        reset(); csq_response=bad[i]; assert(board_sim800c_at_diagnostic()==ESP_ERR_INVALID_RESPONSE);
        assert(deletes==1 && resets==2);
    }
    reset(); cpin_response="+CPIN: SIM PIN\r\nOK\r\n"; assert(board_sim800c_at_diagnostic()==ESP_ERR_INVALID_STATE); assert(writes==3);
    reset(); creg_response="+CREG: 0,3\r\nOK\r\n"; assert(board_sim800c_at_diagnostic()==ESP_ERR_INVALID_STATE); assert(polls==1);
    reset(); creg_response="+CREG: 0,2\r\nOK\r\n"; assert(board_sim800c_at_diagnostic()==ESP_ERR_TIMEOUT); assert(polls==6);
    reset(); creg_response="+CREG: 0,5\r\nOK\r\n"; assert(board_sim800c_at_diagnostic()==ESP_OK);
    reset(); csq_response=""; assert(board_sim800c_at_diagnostic()==ESP_ERR_TIMEOUT); assert(writes==7);
    reset(); csq_response="ERROR\r\n"; assert(board_sim800c_at_diagnostic()==ESP_FAIL);
    reset(); installed_error=ESP_ERR_INVALID_STATE; assert(sim800c_uart_open()==ESP_ERR_INVALID_STATE); assert(deletes==0 && resets==0);
    reset(); parameter_error=ESP_FAIL; assert(sim800c_uart_open()==ESP_FAIL); assert(deletes==1 && resets==2);

    reset(); assert(sim800c_at_engine_open()==ESP_OK);
    sim800c_at_request_t at={.label="AT",.command="AT",.timeout_ms=100,.terminal=SIM800C_AT_TERMINAL_OK};
    sim800c_at_result_t result; assert(sim800c_at_execute(&at,&result)==ESP_OK && result.final_ok);
    sim800c_at_request_t cmgs={.label="CMGS",.command="AT+CMGS=3",.timeout_ms=100,.terminal=SIM800C_AT_TERMINAL_PROMPT};
    assert(sim800c_at_execute(&cmgs,&result)==ESP_OK && result.prompt_seen);
    assert(sim800c_at_submit_pdu("001122",6,100,before_ctrl_z,NULL,&result)==ESP_OK);
    assert(result.cmgs_seen && result.final_ok && result.message_reference==7 && ctrl_z_writes==1);
    assert(sim800c_at_engine_close()==ESP_OK);

    reset(); assert(sim800c_at_engine_open()==ESP_OK);
    assert(sim800c_at_execute(&cmgs,&result)==ESP_OK);
    fail_boundary=1;
    assert(sim800c_at_submit_pdu("001122",6,100,before_ctrl_z,NULL,&result)==ESP_FAIL);
    assert(!result.submission_started && ctrl_z_writes==0);
    assert(sim800c_at_engine_close()==ESP_OK);

    reset(); assert(sim800c_at_engine_open()==ESP_OK);
    assert(sim800c_at_execute(&cmgs,&result)==ESP_OK);
    submit_response="+CMS ERROR: 500\r\n";
    assert(sim800c_at_submit_pdu("001122",6,100,before_ctrl_z,NULL,&result)==ESP_FAIL);
    assert(result.submission_started && !result.outcome_unknown && result.modem_error_code==500);
    assert(sim800c_at_engine_close()==ESP_OK);

    reset(); assert(sim800c_at_engine_open()==ESP_OK);
    assert(sim800c_at_execute(&cmgs,&result)==ESP_OK);
    submit_response="";
    assert(sim800c_at_submit_pdu("001122",6,50,before_ctrl_z,NULL,&result)==ESP_ERR_TIMEOUT);
    assert(result.submission_started && result.outcome_unknown && ctrl_z_writes==1);
    assert(!strcmp(sim800c_at_submission_error(ESP_ERR_TIMEOUT,&result),"MODEM_TIMEOUT_NO_CMGS"));
    assert(sim800c_at_engine_close()==ESP_OK);

    reset(); assert(sim800c_at_engine_open()==ESP_OK);
    assert(sim800c_at_execute(&cmgs,&result)==ESP_OK);
    submit_response="+CMGS: 7\r\n";
    assert(sim800c_at_submit_pdu("001122",6,50,before_ctrl_z,NULL,&result)==ESP_ERR_TIMEOUT);
    assert(result.cmgs_seen && !result.final_ok && result.outcome_unknown && ctrl_z_writes==1);
    assert(!strcmp(sim800c_at_submission_error(ESP_ERR_TIMEOUT,&result),"MODEM_TIMEOUT_FINAL_OK"));
    assert(sim800c_at_engine_close()==ESP_OK);

    reset(); assert(sim800c_at_engine_open()==ESP_OK);
    assert(sim800c_at_execute(&cmgs,&result)==ESP_OK);
    submit_response="OK\r\n";
    assert(sim800c_at_submit_pdu("001122",6,100,before_ctrl_z,NULL,&result)==ESP_ERR_INVALID_RESPONSE);
    assert(result.outcome_unknown && !result.cmgs_seen);
    assert(!strcmp(sim800c_at_submission_error(ESP_ERR_INVALID_RESPONSE,&result),"MODEM_OK_WITHOUT_CMGS"));
    assert(sim800c_at_engine_close()==ESP_OK);

    sim800c_at_result_t failure={.submission_started=true,.outcome_unknown=true};
    const int errors[]={ESP_ERR_INVALID_SIZE,ESP_ERR_INVALID_RESPONSE,ESP_FAIL};
    const char *codes[]={"MODEM_RX_OVERFLOW","MODEM_INVALID_RESPONSE","MODEM_IO_FAILURE"};
    for (size_t i=0;i<3;i++) {
        const char *code=sim800c_at_submission_error(errors[i],&failure);
        assert(!strcmp(code,codes[i]) && strlen(code)<=24);
    }
    failure.submission_started=false;
    assert(!strcmp(sim800c_at_submission_error(ESP_ERR_TIMEOUT,&failure),"SMS_NOT_SUBMITTED"));
    puts("PASS: diagnostic, UART and AT engine host scenarios (no physical hardware)");
}
'''

with tempfile.TemporaryDirectory(prefix='msgflow-host-') as name:
    tmp = Path(name)
    (tmp / 'mock.h').write_text(common)
    headers = [
        'sdkconfig.h', 'board_support.h', 'sim800c_uart.h',
        'esp_err.h', 'esp_log.h', 'esp_timer.h', 'driver/uart.h', 'driver/gpio.h',
        'freertos/FreeRTOS.h', 'freertos/queue.h', 'freertos/semphr.h', 'freertos/task.h',
    ]
    for header in headers:
        path = tmp / header
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text('#include "mock.h"\n')
    harness = harness.replace('DIAGNOSTIC', (source / 'sim800c_at_diagnostic.c').as_posix())
    harness = harness.replace('UART_SOURCE', (source / 'sim800c_uart.c').as_posix())
    harness = harness.replace('ENGINE_SOURCE', (source / 'sim800c_at_engine.c').as_posix())
    (tmp / 'test.c').write_text(harness)
    gates = {'CONFIG_MSGFLOW_BOARD_CONFIRMED', 'CONFIG_MSGFLOW_MODEM_WIRING_VERIFIED',
             'CONFIG_IDF_TARGET_ESP32'}
    service = {'CONFIG_MSGFLOW_MQTT_DEVICE_SERVICE'}
    profiles = [
        (mode, gates | {mode}, True) for mode in (
            'CONFIG_MSGFLOW_AT_DIAGNOSTIC', 'CONFIG_MSGFLOW_SMS_TEST',
            'CONFIG_MSGFLOW_MQTT_SMS_TEST', 'CONFIG_MSGFLOW_MQTT_DEVICE_SERVICE')
    ]
    profiles += [('SAFE_BOOT', gates, False), ('SAFE_BOOT_UNCONFIGURED', set(), False)]
    profiles += [(f'SERVICE_WITHOUT_{gate}', (gates - {gate}) | service, False)
                 for gate in sorted(gates)]
    for name, symbols, enabled in profiles:
        print(f'Profile: {name}', flush=True)
        (tmp / 'sdkconfig.h').write_text('#include "mock.h"\n' + ''.join(
            f'#define {symbol} 1\n' for symbol in sorted(symbols)))
        subprocess.run(
            ['cl', '/nologo', '/TC', '/std:c11', '/utf-8',
             f'/DTEST_PREFLIGHT_ENABLED={int(enabled)}', '/I' + str(tmp),
             '/I' + str(source / 'include'), 'test.c', '/Fe:test.exe'],
            cwd=tmp,
            check=True,
        )
        subprocess.run([str(tmp / 'test.exe')], cwd=tmp, check=True)
