#pragma once
#include "esp_err.h"

#define MSGFLOW_E164_MAX_CHARS 16

/** Strict ASCII Iranian mobile normalization. Output size must be >=16 bytes. */
esp_err_t msgflow_normalize_iranian_mobile(const char *input,
                                           char output[MSGFLOW_E164_MAX_CHARS]);
