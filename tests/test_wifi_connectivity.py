"""Compile and exercise the real Wi-Fi diagnostic C source with host mocks.

Run from an x64 Visual Studio Developer shell. These tests prove bounded state
and error handling only; they do not represent ESP32, RF, DNS or TLS hardware.
"""

from pathlib import Path
import subprocess
import tempfile

root = Path(__file__).resolve().parents[1]
source = root / "firmware/esp32/components/board_support/wifi_connectivity.c"

mock = r'''
#pragma once
#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>
#include <string.h>
typedef int esp_err_t;
typedef unsigned EventBits_t;
typedef void *EventGroupHandle_t;
typedef void *esp_netif_t;
typedef const void *esp_event_base_t;
typedef int esp_event_handler_instance_t;
typedef void *esp_http_client_handle_t;
typedef struct { uint8_t reason; } wifi_event_sta_disconnected_t;
typedef struct { uint32_t ip, netmask, gw; } esp_netif_ip_info_t;
typedef struct { esp_netif_ip_info_t ip_info; } ip_event_got_ip_t;
typedef struct { int unused; } wifi_init_config_t;
typedef struct {
    struct { uint8_t ssid[33], password[64]; struct { int authmode; } threshold; } sta;
} wifi_config_t;
typedef esp_err_t (*crt_attach_fn)(void *);
typedef struct { const char *url; int timeout_ms; crt_attach_fn crt_bundle_attach; } esp_http_client_config_t;
struct addrinfo { int ai_family; struct addrinfo *ai_next; };
#define CONFIG_MSGFLOW_WIFI_TEST 1
#define CONFIG_MSGFLOW_SERVER_HOST "MsgFlow.relaynode.ir"
#define CONFIG_MSGFLOW_WIFI_TEST_URL "https://MsgFlow.relaynode.ir/"
#define CONFIG_MSGFLOW_WIFI_SSID "ExampleNetwork"
#define CONFIG_MSGFLOW_WIFI_PASSWORD "example-password"
#define ESP_OK 0
#define ESP_FAIL -1
#define ESP_ERR_INVALID_STATE 2
#define ESP_ERR_INVALID_ARG 3
#define ESP_ERR_NO_MEM 4
#define ESP_ERR_TIMEOUT 5
#define ESP_ERR_INVALID_RESPONSE 6
#define BIT0 1u
#define BIT1 2u
#define pdFALSE 0
#define pdMS_TO_TICKS(x) (x)
#define WIFI_REASON_AUTH_FAIL 202
#define WIFI_REASON_4WAY_HANDSHAKE_TIMEOUT 15
#define WIFI_REASON_HANDSHAKE_TIMEOUT 204
#define WIFI_EVENT ((esp_event_base_t)1)
#define IP_EVENT ((esp_event_base_t)2)
#define WIFI_EVENT_STA_START 10
#define WIFI_EVENT_STA_DISCONNECTED 11
#define IP_EVENT_STA_GOT_IP 12
#define ESP_EVENT_ANY_ID -1
#define WIFI_MODE_STA 1
#define WIFI_IF_STA 1
#define WIFI_AUTH_OPEN 0
#define AF_UNSPEC 0
#define IPSTR "%u"
#define IP2STR(x) (unsigned)*(x)
#define WIFI_INIT_CONFIG_DEFAULT() ((wifi_init_config_t){0})
#define ESP_LOGI(...) ((void)0)
#define ESP_LOGW(...) ((void)0)
#define ESP_LOGE(...) ((void)0)
EventGroupHandle_t xEventGroupCreate(void);
void vEventGroupDelete(EventGroupHandle_t);
EventBits_t xEventGroupWaitBits(EventGroupHandle_t, EventBits_t, int, int, int);
EventBits_t xEventGroupSetBits(EventGroupHandle_t, EventBits_t);
EventBits_t xEventGroupClearBits(EventGroupHandle_t, EventBits_t);
void vTaskDelay(int);
esp_err_t nvs_flash_init(void);
esp_err_t esp_netif_init(void);
esp_err_t esp_event_loop_create_default(void);
esp_netif_t *esp_netif_create_default_wifi_sta(void);
void esp_netif_destroy(esp_netif_t *);
esp_err_t esp_wifi_init(const wifi_init_config_t *);
esp_err_t esp_wifi_deinit(void);
esp_err_t esp_wifi_set_mode(int);
esp_err_t esp_wifi_set_config(int, const wifi_config_t *);
esp_err_t esp_wifi_start(void);
esp_err_t esp_wifi_stop(void);
esp_err_t esp_wifi_connect(void);
esp_err_t esp_event_handler_instance_register(esp_event_base_t, int32_t, void *, void *, esp_event_handler_instance_t *);
esp_err_t esp_event_handler_instance_unregister(esp_event_base_t, int32_t, esp_event_handler_instance_t);
int getaddrinfo(const char *, const char *, const struct addrinfo *, struct addrinfo **);
void freeaddrinfo(struct addrinfo *);
esp_http_client_handle_t esp_http_client_init(const esp_http_client_config_t *);
esp_err_t esp_http_client_perform(esp_http_client_handle_t);
int esp_http_client_get_status_code(esp_http_client_handle_t);
void esp_http_client_cleanup(esp_http_client_handle_t);
esp_err_t esp_crt_bundle_attach(void *);
const char *esp_err_to_name(esp_err_t);
size_t strlcpy(char *, const char *, size_t);
'''

harness = r'''
#include <assert.h>
#include <stdio.h>
#include "SOURCE"
static EventBits_t event_bits, waits[8];
static unsigned wait_count, wait_index, connects, delays, dns_calls, http_calls, cleanups;
static int dns_results[4], dns_index, http_statuses[4], http_index;
static esp_err_t http_results[4];
static bool bundle_attached;
static int netif_value;
static struct addrinfo address;
static void reset(void) {
    event_bits=0; wait_count=wait_index=connects=delays=dns_calls=http_calls=cleanups=0;
    dns_index=http_index=0; bundle_attached=false;
    for (unsigned i=0;i<8;i++) waits[i]=WIFI_CONNECTED;
    for (unsigned i=0;i<4;i++) { dns_results[i]=0; http_results[i]=ESP_OK; http_statuses[i]=200; }
    s_retries=0;
}
EventGroupHandle_t xEventGroupCreate(void){return &event_bits;}
void vEventGroupDelete(EventGroupHandle_t h){}
EventBits_t xEventGroupWaitBits(EventGroupHandle_t h,EventBits_t b,int c,int a,int t){
    ++wait_count; return waits[wait_index++];
}
EventBits_t xEventGroupSetBits(EventGroupHandle_t h,EventBits_t b){return event_bits|=b;}
EventBits_t xEventGroupClearBits(EventGroupHandle_t h,EventBits_t b){return event_bits&=~b;}
void vTaskDelay(int t){++delays;}
esp_err_t nvs_flash_init(void){return ESP_OK;}
esp_err_t esp_netif_init(void){return ESP_OK;}
esp_err_t esp_event_loop_create_default(void){return ESP_OK;}
esp_netif_t *esp_netif_create_default_wifi_sta(void){return (esp_netif_t *)&netif_value;}
void esp_netif_destroy(esp_netif_t *n){}
esp_err_t esp_wifi_init(const wifi_init_config_t *c){return ESP_OK;}
esp_err_t esp_wifi_deinit(void){return ESP_OK;}
esp_err_t esp_wifi_set_mode(int m){return ESP_OK;}
esp_err_t esp_wifi_set_config(int i,const wifi_config_t *c){return ESP_OK;}
esp_err_t esp_wifi_start(void){return ESP_OK;}
esp_err_t esp_wifi_stop(void){return ESP_OK;}
esp_err_t esp_wifi_connect(void){++connects; return ESP_OK;}
esp_err_t esp_event_handler_instance_register(esp_event_base_t b,int32_t i,void *h,void *a,esp_event_handler_instance_t *o){*o=1;return ESP_OK;}
esp_err_t esp_event_handler_instance_unregister(esp_event_base_t b,int32_t i,esp_event_handler_instance_t h){return ESP_OK;}
int getaddrinfo(const char *h,const char *s,const struct addrinfo *i,struct addrinfo **o){
    ++dns_calls; int r=dns_results[dns_index++]; *o=r?NULL:&address; return r;
}
void freeaddrinfo(struct addrinfo *a){}
esp_http_client_handle_t esp_http_client_init(const esp_http_client_config_t *c){
    bundle_attached=c->crt_bundle_attach==esp_crt_bundle_attach; return &http_calls;
}
esp_err_t esp_http_client_perform(esp_http_client_handle_t h){++http_calls;return http_results[http_index];}
int esp_http_client_get_status_code(esp_http_client_handle_t h){return http_statuses[http_index++];}
void esp_http_client_cleanup(esp_http_client_handle_t h){++cleanups;}
esp_err_t esp_crt_bundle_attach(void *p){return ESP_OK;}
const char *esp_err_to_name(esp_err_t e){return "mock";}
size_t strlcpy(char *d,const char *s,size_t n){size_t l=strlen(s);if(n){size_t c=l<n-1?l:n-1;memcpy(d,s,c);d[c]=0;}return l;}
int main(void) {
    reset(); assert(authentication_failure(WIFI_REASON_AUTH_FAIL));
    assert(authentication_failure(WIFI_REASON_4WAY_HANDSHAKE_TIMEOUT));
    assert(authentication_failure(WIFI_REASON_HANDSHAKE_TIMEOUT));
    assert(!authentication_failure(200));

    reset(); wifi_event_sta_disconnected_t temporary={.reason=200};
    for(unsigned i=0;i<5;i++) wifi_event_handler(NULL,WIFI_EVENT,WIFI_EVENT_STA_DISCONNECTED,&temporary);
    assert(connects==5 && s_retries==5 && !(event_bits&WIFI_FAILED));
    wifi_event_handler(NULL,WIFI_EVENT,WIFI_EVENT_STA_DISCONNECTED,&temporary);
    assert(connects==5 && (event_bits&WIFI_FAILED));

    reset(); wifi_event_sta_disconnected_t auth={.reason=WIFI_REASON_AUTH_FAIL};
    wifi_event_handler(NULL,WIFI_EVENT,WIFI_EVENT_STA_DISCONNECTED,&auth);
    assert(connects==0 && (event_bits&WIFI_FAILED));
    ip_event_got_ip_t got={0}; s_retries=4;
    wifi_event_handler(NULL,IP_EVENT,IP_EVENT_STA_GOT_IP,&got);
    assert(s_retries==0 && (event_bits&WIFI_CONNECTED));

    reset(); assert(msgflow_wifi_internet_test_credentials("","12345678")==ESP_ERR_INVALID_ARG);
    assert(msgflow_wifi_internet_test_credentials("ssid","short")==ESP_ERR_INVALID_ARG);
    char long_ssid[34]; memset(long_ssid,'s',33); long_ssid[33]=0;
    assert(msgflow_wifi_internet_test_credentials(long_ssid,"12345678")==ESP_ERR_INVALID_ARG);

    reset(); assert(msgflow_wifi_internet_test_credentials("ssid","12345678")==ESP_OK);
    assert(dns_calls==1 && http_calls==1 && cleanups==1 && bundle_attached);

    reset(); http_statuses[0]=299;
    assert(msgflow_wifi_internet_test_credentials("ssid","12345678")==ESP_OK);
    reset(); http_statuses[0]=300; http_statuses[1]=300; http_statuses[2]=300;
    assert(msgflow_wifi_internet_test_credentials("ssid","12345678")==ESP_ERR_INVALID_RESPONSE);
    assert(http_calls==3 && delays==2);

    reset(); dns_results[0]=1; dns_results[1]=0;
    assert(msgflow_wifi_internet_test_credentials("ssid","12345678")==ESP_OK);
    assert(dns_calls==2 && http_calls==1 && delays==1);

    reset(); dns_results[0]=dns_results[1]=dns_results[2]=1;
    assert(msgflow_wifi_internet_test_credentials("ssid","12345678")==ESP_FAIL);
    assert(dns_calls==3 && http_calls==0 && delays==2);

    reset(); dns_results[0]=1; waits[0]=WIFI_CONNECTED; waits[1]=WIFI_CONNECTED; waits[2]=WIFI_FAILED;
    assert(msgflow_wifi_internet_test_credentials("ssid","12345678")==ESP_ERR_TIMEOUT);
    assert(dns_calls==1 && delays==1);
    puts("PASS: 18 Wi-Fi state/TLS/DNS/HTTP scenarios (mock hardware)");
}
'''

with tempfile.TemporaryDirectory(prefix="msgflow-wifi-host-") as name:
    tmp = Path(name)
    (tmp / "mock.h").write_text(mock)
    headers = [
        "sdkconfig.h", "wifi_connectivity.h", "esp_event.h", "esp_crt_bundle.h",
        "esp_http_client.h", "esp_log.h", "esp_netif.h", "esp_wifi.h",
        "nvs_flash.h", "sys/socket.h", "netdb.h", "freertos/FreeRTOS.h",
        "freertos/event_groups.h", "freertos/task.h",
    ]
    for header in headers:
        path = tmp / header
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text('#include "mock.h"\n')
    (tmp / "test.c").write_text(harness.replace("SOURCE", source.as_posix()))
    subprocess.run(
        ["cl", "/nologo", "/TC", "/std:c11", "/utf-8", "/I" + str(tmp), "test.c", "/Fe:test.exe"],
        cwd=tmp,
        check=True,
    )
    subprocess.run([str(tmp / "test.exe")], cwd=tmp, check=True)
