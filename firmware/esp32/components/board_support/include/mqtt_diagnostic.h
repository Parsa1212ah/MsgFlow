#pragma once

#include "esp_err.h"

/**
 * Run one bounded MQTT-over-TLS publish diagnostic using local sdkconfig
 * credentials. No modem or SMS operation is performed.
 */
esp_err_t msgflow_mqtt_diagnostic_start(void);
