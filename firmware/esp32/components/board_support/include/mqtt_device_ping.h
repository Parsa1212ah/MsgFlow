#pragma once

#include "esp_err.h"

/**
 * Run one bounded, side-effect-free device.ping MQTT command test.
 * No SIM800C UART is initialized and no SMS is sent.
 */
esp_err_t msgflow_mqtt_device_ping_test_start(void);
