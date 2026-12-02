#pragma once

#include "esp_err.h"

/* One bounded station/DHCP/DNS/HTTPS diagnostic. It never starts MQTT. */
esp_err_t msgflow_wifi_internet_test(void);

/* First boot: use saved STA credentials or serve the local SoftAP setup page. */
esp_err_t msgflow_wifi_provisioning_start(void);

/* Internal provisioning handoff; caller-provided buffers are never logged. */
esp_err_t msgflow_wifi_internet_test_credentials(const char *ssid, const char *password);
