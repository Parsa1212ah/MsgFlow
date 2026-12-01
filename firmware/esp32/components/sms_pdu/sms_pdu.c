#include <stdbool.h>
#include <string.h>
#include "sms_pdu.h"

#define MAX_UCS2_UNITS (67 * MSGFLOW_SMS_MAX_SEGMENTS)

static esp_err_t decode_utf8_bmp(const char *text, uint16_t units[MAX_UCS2_UNITS], size_t *count)
{
    if (!text) return ESP_ERR_INVALID_ARG;
    const unsigned char *p = (const unsigned char *)text;
    const size_t length = strlen(text);
    size_t position = 0;
    size_t used = 0;
    while (position < length) {
        uint32_t cp;
        if (p[position] < 0x80) cp = p[position++];
        else if (position + 1 < length && p[position] >= 0xC2 && p[position] <= 0xDF &&
                 (p[position + 1] & 0xC0) == 0x80) {
            cp = ((uint32_t)(p[position] & 0x1F) << 6) | (p[position + 1] & 0x3F); position += 2;
        } else if (position + 2 < length && p[position] >= 0xE0 && p[position] <= 0xEF &&
                   (p[position + 1] & 0xC0) == 0x80 &&
                   (p[position + 2] & 0xC0) == 0x80) {
            cp = ((uint32_t)(p[position] & 0x0F) << 12) |
                 ((uint32_t)(p[position + 1] & 0x3F) << 6) | (p[position + 2] & 0x3F);
            if (cp < 0x800 || (cp >= 0xD800 && cp <= 0xDFFF)) return ESP_ERR_INVALID_ARG;
            position += 3;
        } else return ESP_ERR_INVALID_ARG;
        if (used >= MAX_UCS2_UNITS) return ESP_ERR_INVALID_SIZE;
        units[used++] = (uint16_t)cp;
    }
    if (!used) return ESP_ERR_INVALID_ARG;
    *count = used;
    return ESP_OK;
}

static bool append_byte(uint8_t *bytes, size_t capacity, size_t *used, uint8_t value)
{
    if (*used >= capacity) return false;
    bytes[(*used)++] = value;
    return true;
}

static esp_err_t encode_address(const char *destination, uint8_t *bytes, size_t capacity, size_t *used)
{
    if (!destination || destination[0] != '+') return ESP_ERR_INVALID_ARG;
    const char *digits = destination + 1;
    const size_t count = strlen(digits);
    if (!count || count > 15) return ESP_ERR_INVALID_ARG;
    for (size_t i = 0; i < count; ++i) if (digits[i] < '0' || digits[i] > '9') return ESP_ERR_INVALID_ARG;
    if (!append_byte(bytes, capacity, used, (uint8_t)count) || !append_byte(bytes, capacity, used, 0x91)) {
        return ESP_ERR_INVALID_SIZE;
    }
    for (size_t i = 0; i < count; i += 2) {
        const uint8_t low = (uint8_t)(digits[i] - '0');
        const uint8_t high = i + 1 < count ? (uint8_t)(digits[i + 1] - '0') : 0x0F;
        if (!append_byte(bytes, capacity, used, (uint8_t)((high << 4) | low))) return ESP_ERR_INVALID_SIZE;
    }
    return ESP_OK;
}

static void bytes_to_hex(const uint8_t *bytes, size_t count, char *hex)
{
    static const char digits[] = "0123456789ABCDEF";
    for (size_t i = 0; i < count; ++i) {
        hex[i * 2] = digits[bytes[i] >> 4];
        hex[i * 2 + 1] = digits[bytes[i] & 0x0F];
    }
    hex[count * 2] = 0;
}

esp_err_t msgflow_sms_encode_ucs2_submit(const char *destination, const char *message,
                                         uint8_t reference,
                                         msgflow_sms_pdu_segment_t segments[MSGFLOW_SMS_MAX_SEGMENTS],
                                         size_t *segment_count)
{
    if (!segments || !segment_count) return ESP_ERR_INVALID_ARG;
    uint16_t units[MAX_UCS2_UNITS];
    size_t unit_count = 0;
    esp_err_t err = decode_utf8_bmp(message, units, &unit_count);
    if (err != ESP_OK) return err;
    const bool multipart = unit_count > 70;
    const size_t capacity = multipart ? 67 : 70;
    const size_t total = (unit_count + capacity - 1) / capacity;
    if (!total || total > MSGFLOW_SMS_MAX_SEGMENTS) return ESP_ERR_INVALID_SIZE;

    for (size_t part = 0; part < total; ++part) {
        uint8_t bytes[MSGFLOW_SMS_PDU_HEX_CAPACITY / 2];
        size_t used = 0;
        const size_t offset = part * capacity;
        const size_t text_units = unit_count - offset < capacity ? unit_count - offset : capacity;
        append_byte(bytes, sizeof(bytes), &used, 0x00); /* Use modem SMSC. */
        append_byte(bytes, sizeof(bytes), &used, multipart ? 0x41 : 0x01); /* SMS-SUBMIT, optional UDHI. */
        append_byte(bytes, sizeof(bytes), &used, 0x00); /* TP-MR assigned by modem. */
        err = encode_address(destination, bytes, sizeof(bytes), &used);
        if (err != ESP_OK) return err;
        append_byte(bytes, sizeof(bytes), &used, 0x00); /* TP-PID */
        append_byte(bytes, sizeof(bytes), &used, 0x08); /* UCS-2 */
        append_byte(bytes, sizeof(bytes), &used, (uint8_t)(text_units * 2 + (multipart ? 6 : 0)));
        if (multipart) {
            append_byte(bytes, sizeof(bytes), &used, 0x05);
            append_byte(bytes, sizeof(bytes), &used, 0x00);
            append_byte(bytes, sizeof(bytes), &used, 0x03);
            append_byte(bytes, sizeof(bytes), &used, reference);
            append_byte(bytes, sizeof(bytes), &used, (uint8_t)total);
            append_byte(bytes, sizeof(bytes), &used, (uint8_t)(part + 1));
        }
        for (size_t i = 0; i < text_units; ++i) {
            if (!append_byte(bytes, sizeof(bytes), &used, (uint8_t)(units[offset + i] >> 8)) ||
                !append_byte(bytes, sizeof(bytes), &used, (uint8_t)units[offset + i])) {
                return ESP_ERR_INVALID_SIZE;
            }
        }
        if (used * 2 + 1 > sizeof(segments[part].hex) || used < 2) return ESP_ERR_INVALID_SIZE;
        bytes_to_hex(bytes, used, segments[part].hex);
        segments[part].tpdu_octets = used - 1;
        segments[part].text_units = text_units;
    }
    *segment_count = total;
    return ESP_OK;
}
