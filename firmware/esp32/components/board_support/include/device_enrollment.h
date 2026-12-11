#pragma once

#include "esp_err.h"

/** Send one authenticated HTTPS hello for this board. Never logs the bearer. */
esp_err_t msgflow_device_enrollment_hello(void);
