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
#include "freertos/FreeRTOS.h"
#include "freertos/task.h"
#include "nvs.h"
#include "nvs_flash.h"

#ifdef CONFIG_MSGFLOW_WIFI_PROVISIONING
static const char *TAG = "wifi_setup";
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
#endif

esp_err_t msgflow_wifi_provisioning_start(void)
{
#ifndef CONFIG_MSGFLOW_WIFI_PROVISIONING
    return ESP_ERR_INVALID_STATE;
#else
    esp_err_t err = nvs_flash_init();
    if (err != ESP_OK) return err;
    char ssid[33] = {0}, password[64] = {0};
    if (load_saved(ssid, password) == ESP_OK) {
        ESP_LOGI(TAG, "saved credentials found; starting STA test; values redacted");
        err = msgflow_wifi_internet_test_credentials(ssid, password);
        memset(password, 0, sizeof(password));
        memset(ssid, 0, sizeof(ssid));
        return err;
    }
    const size_t ap_password_len = strlen(CONFIG_MSGFLOW_SETUP_AP_PASSWORD);
    if (ap_password_len < 8 || ap_password_len > 63) {
        ESP_LOGE(TAG, "setup AP password must be 8-63 characters in local sdkconfig");
        return ESP_ERR_INVALID_ARG;
    }
    err = esp_netif_init();
    if (err != ESP_OK && err != ESP_ERR_INVALID_STATE) return err;
    err = esp_event_loop_create_default();
    if (err != ESP_OK && err != ESP_ERR_INVALID_STATE) return err;
    if (!esp_netif_create_default_wifi_ap()) return ESP_ERR_NO_MEM;
    wifi_init_config_t init = WIFI_INIT_CONFIG_DEFAULT();
    err = esp_wifi_init(&init);
    if (err != ESP_OK) return err;
    uint8_t mac[6];
    esp_read_mac(mac, ESP_MAC_WIFI_SOFTAP);
    wifi_config_t ap = {0};
    snprintf((char *)ap.ap.ssid, sizeof(ap.ap.ssid), "MsgFlow-Setup-%02X%02X", mac[4], mac[5]);
    strlcpy((char *)ap.ap.password, CONFIG_MSGFLOW_SETUP_AP_PASSWORD, sizeof(ap.ap.password));
    ap.ap.ssid_len = strlen((char *)ap.ap.ssid);
    ap.ap.channel = 1;
    ap.ap.max_connection = 1;
    ap.ap.authmode = WIFI_AUTH_WPA2_PSK;
    err = esp_wifi_set_mode(WIFI_MODE_AP);
    if (err == ESP_OK) err = esp_wifi_set_config(WIFI_IF_AP, &ap);
    if (err == ESP_OK) err = esp_wifi_start();
    if (err != ESP_OK) return err;
    httpd_config_t server_config = HTTPD_DEFAULT_CONFIG();
    httpd_handle_t server = NULL;
    err = httpd_start(&server, &server_config);
    if (err != ESP_OK) return err;
    httpd_uri_t root = {.uri = "/", .method = HTTP_GET, .handler = page_get};
    httpd_uri_t save = {.uri = "/save", .method = HTTP_POST, .handler = save_post};
    httpd_register_uri_handler(server, &root);
    httpd_register_uri_handler(server, &save);
    ESP_LOGI(TAG, "state=AP_SETUP_READY ssid=%s page=http://192.168.4.1 password=redacted",
             (char *)ap.ap.ssid);
    return ESP_OK;
#endif
}
