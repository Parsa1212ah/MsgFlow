#include <ctype.h>
#include <stdbool.h>
#include <stdio.h>
#include <string.h>
#include "sdkconfig.h"
#include "wifi_connectivity.h"
#include "esp_event.h"
#include "esp_http_server.h"
#include "esp_log.h"
#include "esp_mac.h"
#include "esp_netif.h"
#include "esp_system.h"
#include "esp_wifi.h"
#include "driver/gpio.h"
#include "freertos/task.h"
#include "freertos/FreeRTOS.h"
#include "freertos/task.h"
#include "nvs.h"
#include "nvs_flash.h"

#ifdef CONFIG_MSGFLOW_WIFI_PROVISIONING
static const char *TAG = "wifi_setup";
#define MSGFLOW_RESET_BUTTON_GPIO GPIO_NUM_33
#define MSGFLOW_RESET_HOLD_MS 10000
static const char PAGE[] =
    "<!doctype html><html><head><meta name=viewport content='width=device-width,initial-scale=1'>"
    "<title>MsgFlow setup</title><style>body{font-family:sans-serif;max-width:28rem;margin:3rem auto;padding:1rem}"
    "input,button{box-sizing:border-box;width:100%;padding:.8rem;margin:.5rem 0}button{font-weight:bold}</style></head>"
    "<body><h1>MsgFlow Wi-Fi setup</h1><p>Enter your 2.4 GHz home Wi-Fi details.</p>"
    "<form method=post action=/save><label>Network name</label><input name=ssid maxlength=32 required>"
    "<label>Password</label><input name=password type=password minlength=8 maxlength=63 required>"
    "<button type=submit>Save and connect</button></form></body></html>";

static bool hex_value(char ch, unsigned *value)
{
    if (ch >= '0' && ch <= '9') *value = (unsigned)(ch - '0');
    else if (ch >= 'a' && ch <= 'f') *value = (unsigned)(ch - 'a' + 10);
    else if (ch >= 'A' && ch <= 'F') *value = (unsigned)(ch - 'A' + 10);
    else return false;
    return true;
}

static bool decode_field(const char *body, const char *name, char *out, size_t capacity)
{
    const size_t name_len = strlen(name);
    const char *p = body;
    while (*p) {
        if ((p == body || p[-1] == '&') && !strncmp(p, name, name_len) && p[name_len] == '=') {
            p += name_len + 1;
            size_t used = 0;
            while (*p && *p != '&') {
                char value;
                if (*p == '+') { value = ' '; ++p; }
                else if (*p == '%' && p[1] && p[2]) {
                    unsigned high, low;
                    if (!hex_value(p[1], &high) || !hex_value(p[2], &low)) return false;
                    value = (char)((high << 4) | low); p += 3;
                } else value = *p++;
                if (value == '\0' || used + 1 >= capacity) return false;
                out[used++] = value;
            }
            out[used] = 0;
            return used > 0;
        }
        const char *next = strchr(p, '&');
        if (!next) break;
        p = next + 1;
    }
    return false;
}

static esp_err_t page_get(httpd_req_t *request)
{
    httpd_resp_set_type(request, "text/html; charset=utf-8");
    httpd_resp_set_hdr(request, "Cache-Control", "no-store");
    return httpd_resp_send(request, PAGE, HTTPD_RESP_USE_STRLEN);
}

static esp_err_t save_post(httpd_req_t *request)
{
    if (request->content_len <= 0 || request->content_len > 256) {
        httpd_resp_send_err(request, HTTPD_400_BAD_REQUEST, "Invalid request");
        return ESP_FAIL;
    }
    char body[257] = {0};
    int total = 0;
    while (total < request->content_len) {
        int count = httpd_req_recv(request, body + total, request->content_len - total);
        if (count <= 0) return ESP_FAIL;
        total += count;
    }
    char ssid[33] = {0}, password[64] = {0};
    bool valid = decode_field(body, "ssid", ssid, sizeof(ssid)) &&
                 decode_field(body, "password", password, sizeof(password)) &&
                 strlen(password) >= 8;
    memset(body, 0, sizeof(body));
    if (!valid) {
        memset(password, 0, sizeof(password));
        httpd_resp_send_err(request, HTTPD_400_BAD_REQUEST, "Invalid Wi-Fi settings");
        return ESP_FAIL;
    }
    nvs_handle_t nvs = 0;
    esp_err_t err = nvs_open("msgflow_wifi", NVS_READWRITE, &nvs);
    if (err == ESP_OK) err = nvs_set_str(nvs, "ssid", ssid);
    if (err == ESP_OK) err = nvs_set_str(nvs, "password", password);
    if (err == ESP_OK) err = nvs_set_u8(nvs, "setup_done", 1);
    if (err == ESP_OK) err = nvs_commit(nvs);
    if (err == ESP_OK) nvs_close(nvs);
    else if (nvs) nvs_close(nvs);
    memset(password, 0, sizeof(password));
    memset(ssid, 0, sizeof(ssid));
    if (err != ESP_OK) {
        ESP_LOGE(TAG, "credential save failed error=%s", esp_err_to_name(err));
        httpd_resp_send_err(request, HTTPD_500_INTERNAL_SERVER_ERROR, "Save failed");
        return err;
    }
    ESP_LOGI(TAG, "credentials saved; values redacted; restarting into STA mode");
    httpd_resp_set_type(request, "text/html");
    httpd_resp_sendstr(request, "<h1>Saved</h1><p>MsgFlow is restarting and connecting to Wi-Fi.</p>");
    vTaskDelay(pdMS_TO_TICKS(1000));
    esp_restart();
    return ESP_OK;
}

static esp_err_t load_saved(char ssid[33], char password[64])
{
    nvs_handle_t nvs;
    esp_err_t err = nvs_open("msgflow_wifi", NVS_READONLY, &nvs);
    if (err != ESP_OK) return err;
    size_t ssid_len = 33, password_len = 64;
    err = nvs_get_str(nvs, "ssid", ssid, &ssid_len);
    if (err == ESP_OK) err = nvs_get_str(nvs, "password", password, &password_len);
    nvs_close(nvs);
    return err;
}

static bool setup_ap_already_configured(void)
{
    nvs_handle_t nvs = 0;
    uint8_t configured = 0;
    if (nvs_open("msgflow_wifi", NVS_READONLY, &nvs) == ESP_OK) {
        (void)nvs_get_u8(nvs, "setup_done", &configured);
        nvs_close(nvs);
    }
    return configured == 1;
}

static esp_err_t start_setup_ap(void)
{
    const size_t ap_password_len = strlen(CONFIG_MSGFLOW_SETUP_AP_PASSWORD);
    if (ap_password_len < 8 || ap_password_len > 63) {
        ESP_LOGE(TAG, "setup AP password must be 8-63 characters in local sdkconfig");
        return ESP_ERR_INVALID_ARG;
    }
    esp_err_t err = esp_netif_init();
    if (err != ESP_OK && err != ESP_ERR_INVALID_STATE) return err;
    err = esp_event_loop_create_default();
    if (err != ESP_OK && err != ESP_ERR_INVALID_STATE) return err;
    if (!esp_netif_create_default_wifi_ap()) return ESP_ERR_NO_MEM;
    wifi_init_config_t init = WIFI_INIT_CONFIG_DEFAULT();
    err = esp_wifi_init(&init);
    if (err != ESP_OK) return err;
    uint8_t mac[6] = {0};
    err = esp_read_mac(mac, ESP_MAC_WIFI_SOFTAP);
    if (err != ESP_OK) return err;
    wifi_config_t ap = {0};
    snprintf((char *)ap.ap.ssid, sizeof(ap.ap.ssid), "MsgFlow-Setup-%02X%02X", mac[4], mac[5]);
    strlcpy((char *)ap.ap.password, CONFIG_MSGFLOW_SETUP_AP_PASSWORD, sizeof(ap.ap.password));
    ap.ap.ssid_len = strlen((char *)ap.ap.ssid);
    ap.ap.channel = 1;
    ap.ap.max_connection = 1;
    ap.ap.authmode = WIFI_AUTH_WPA2_PSK;
    err = esp_wifi_set_mode(WIFI_MODE_AP);
    if (err == ESP_OK) err = esp_wifi_set_config(WIFI_IF_AP, &ap);
    memset(ap.ap.password, 0, sizeof(ap.ap.password));
    if (err == ESP_OK) err = esp_wifi_start();
    if (err != ESP_OK) return err;
    httpd_config_t server_config = HTTPD_DEFAULT_CONFIG();
    httpd_handle_t server = NULL;
    err = httpd_start(&server, &server_config);
    if (err != ESP_OK) return err;
    httpd_uri_t root = {.uri = "/", .method = HTTP_GET, .handler = page_get};
    httpd_uri_t save = {.uri = "/save", .method = HTTP_POST, .handler = save_post};
    err = httpd_register_uri_handler(server, &root);
    if (err == ESP_OK) err = httpd_register_uri_handler(server, &save);
    if (err != ESP_OK) {
        (void)httpd_stop(server);
        return err;
    }
    ESP_LOGI(TAG, "state=AP_SETUP_READY ssid=%s page=http://192.168.4.1 password=redacted",
             (char *)ap.ap.ssid);
    return ESP_OK;
}

static void reset_button_task(void *arg)
{
    gpio_config_t io = {
        .pin_bit_mask = 1ULL << MSGFLOW_RESET_BUTTON_GPIO,
        .mode = GPIO_MODE_INPUT,
        .pull_up_en = GPIO_PULLUP_ENABLE,
        .pull_down_en = GPIO_PULLDOWN_DISABLE,
        .intr_type = GPIO_INTR_DISABLE,
    };
    if (gpio_config(&io) != ESP_OK) vTaskDelete(NULL);
    while (gpio_get_level(MSGFLOW_RESET_BUTTON_GPIO) == 0) vTaskDelay(pdMS_TO_TICKS(20));
    for (;;) {
        if (gpio_get_level(MSGFLOW_RESET_BUTTON_GPIO) == 0) {
            uint32_t held = 0;
            while (gpio_get_level(MSGFLOW_RESET_BUTTON_GPIO) == 0 && held < MSGFLOW_RESET_HOLD_MS) {
                vTaskDelay(pdMS_TO_TICKS(100));
                held += 100;
            }
            if (held >= MSGFLOW_RESET_HOLD_MS) {
                nvs_handle_t nvs = 0;
                esp_err_t err = nvs_open("msgflow_wifi", NVS_READWRITE, &nvs);
                if (err == ESP_OK) {
                    nvs_erase_all(nvs);
                    err = nvs_commit(nvs);
                    nvs_close(nvs);
                }
                ESP_LOGW(TAG, "button=LONG_PRESS action=wifi_credentials_reset result=%s restarting_to_ap=true",
                         esp_err_to_name(err));
            } else {
                ESP_LOGI(TAG, "button=SHORT_PRESS action=restart");
            }
            vTaskDelay(pdMS_TO_TICKS(250));
            esp_restart();
        }
        vTaskDelay(pdMS_TO_TICKS(50));
    }
}
#endif

esp_err_t msgflow_wifi_provisioning_start(void)
{
#ifndef CONFIG_MSGFLOW_WIFI_PROVISIONING
    return ESP_ERR_INVALID_STATE;
#else
    esp_err_t err = nvs_flash_init();
    if (err != ESP_OK) return err;
    xTaskCreate(reset_button_task, "msgflow_reset_button", 3072, NULL, 5, NULL);
    char ssid[33] = {0}, password[64] = {0};
#ifdef CONFIG_MSGFLOW_WIFI_SETUP_FORCE_AP
    const bool force_ap = !setup_ap_already_configured();
#else
    const bool force_ap = false;
#endif
    if (!force_ap && load_saved(ssid, password) == ESP_OK) {
        ESP_LOGI(TAG, "saved credentials found; starting STA test; values redacted");
        err = msgflow_wifi_internet_test_credentials(ssid, password);
        memset(password, 0, sizeof(password));
        memset(ssid, 0, sizeof(ssid));
        if (err == ESP_OK) return ESP_OK;
        ESP_LOGW(TAG, "saved STA test failed; reopening setup AP; saved NVS retained");
    }
    if (force_ap) ESP_LOGW(TAG, "setup_ap=FORCED saved_credentials_not_erased=true");
    return start_setup_ap();
#endif
}
