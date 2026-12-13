#pragma once

#include "esp_err.h"

/** Run the bounded opt-in customer SMS command window; boot alone sends no SMS. */
esp_err_t msgflow_mqtt_sms_test_start(void);

/** Run the always-on prototype service; modem/SMS actions require valid cloud commands. */
esp_err_t msgflow_mqtt_sms_service_start(void);
