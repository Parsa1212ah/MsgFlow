#pragma once

#include "esp_err.h"

/** Run the bounded opt-in customer SMS command window; boot alone sends no SMS. */
esp_err_t msgflow_mqtt_sms_test_start(void);
