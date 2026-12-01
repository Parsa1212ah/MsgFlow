#include <stddef.h>
#include <stdbool.h>
#include <string.h>
#include "phone_normalization.h"

static bool ascii_digits(const char *value, size_t length)
{
    for (size_t i = 0; i < length; ++i) {
        if (value[i] < '0' || value[i] > '9') return false;
    }
    return true;
}

esp_err_t msgflow_normalize_iranian_mobile(const char *input,
                                           char output[MSGFLOW_E164_MAX_CHARS])
{
    if (!input || !output || !input[0]) return ESP_ERR_INVALID_ARG;
    const size_t length = strlen(input);
    const char *subscriber = NULL;

    if (length == 11 && input[0] == '0' && input[1] == '9') subscriber = input + 1;
    else if (length == 12 && input[0] == '9' && input[1] == '8' && input[2] == '9') subscriber = input + 2;
    else if (length == 13 && input[0] == '+' && input[1] == '9' && input[2] == '8' && input[3] == '9') subscriber = input + 3;
    else if (length == 14 && !memcmp(input, "00989", 5)) subscriber = input + 4;
    else return ESP_ERR_INVALID_ARG;

    if (strlen(subscriber) != 10 || subscriber[0] != '9' || !ascii_digits(subscriber, 10)) {
        return ESP_ERR_INVALID_ARG;
    }
    output[0] = '+';
    output[1] = '9';
    output[2] = '8';
    memcpy(output + 3, subscriber, 10);
    output[13] = 0;
    return ESP_OK;
}
