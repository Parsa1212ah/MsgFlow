#pragma once

#include "esp_err.h"

/* One bounded station/DHCP/DNS/HTTPS diagnostic. It never starts MQTT. */
esp_err_t msgflow_wifi_internet_test(void);
