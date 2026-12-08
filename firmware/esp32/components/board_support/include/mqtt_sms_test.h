#pragma once

#include "esp_err.h"

/** Wait for one authenticated staging MQTT command; no SMS is sent at startup. */
esp_err_t msgflow_mqtt_sms_test_start(void);
