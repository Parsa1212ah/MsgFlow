#pragma once
#include <stddef.h>
#include <stdint.h>
#include "esp_err.h"

#define MSGFLOW_SMS_MAX_SEGMENTS 10
#define MSGFLOW_SMS_PDU_HEX_CAPACITY 321

typedef struct {
    char hex[MSGFLOW_SMS_PDU_HEX_CAPACITY];
    size_t tpdu_octets;
    size_t text_units;
} msgflow_sms_pdu_segment_t;

esp_err_t msgflow_sms_encode_ucs2_submit(const char *e164_destination,
                                         const char *utf8_message,
                                         uint8_t concat_reference,
                                         msgflow_sms_pdu_segment_t segments[MSGFLOW_SMS_MAX_SEGMENTS],
                                         size_t *segment_count);
