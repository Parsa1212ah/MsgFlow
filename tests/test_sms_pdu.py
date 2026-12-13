"""Compile the production PDU encoder and independently decode its output.

Run from a Visual Studio Developer shell: python tests/test_sms_pdu.py
This verifies encoding only; it cannot establish carrier or handset delivery.
"""

from pathlib import Path
import subprocess
import tempfile


ROOT = Path(__file__).resolve().parents[1]
PDU = ROOT / "firmware/esp32/components/sms_pdu"
DESTINATION = "+989332926862"
VECTORS = [
    "سلام! این یک پیام آزمایشی از دستگاه MsgFlow مبتنی بر ESP32 و SIM800C است.",
    "سلام! این یک پیام آزمایشی از دستگاه MsgFlow مبتنی بر ESP32 و SIM800C است. تست دوم.",
    "ش" * 70,
    "ش" * 71,
    "ش" * 134,
    "ش" * 135,
]


def c_utf8_literal(value: str) -> str:
    return '"' + "".join(f"\\x{byte:02x}" for byte in value.encode("utf-8")) + '"'


def decode_submit(hex_pdu: str, tpdu_octets: int, reference: int, total: int, index: int) -> str:
    raw = bytes.fromhex(hex_pdu)
    assert raw[0] == 0  # modem-provided SMSC
    assert len(raw) - 1 == tpdu_octets
    p = 1
    assert raw[p] == (0x41 if total > 1 else 0x01)  # SMS-SUBMIT, UDHI
    p += 1
    assert raw[p] == 0  # TP-MR
    p += 1
    digit_count = raw[p]
    p += 1
    assert raw[p] == 0x91
    p += 1
    address = raw[p:p + (digit_count + 1) // 2]
    p += len(address)
    digits = "".join(f"{byte & 15:x}{byte >> 4:x}" for byte in address)[:digit_count]
    assert "+" + digits == DESTINATION
    assert raw[p:p + 2] == bytes([0, 8])  # TP-PID, UCS-2 DCS
    p += 2
    udl = raw[p]
    p += 1
    ud = raw[p:]
    assert len(ud) == udl
    assert 0 < udl <= 140
    if total > 1:
        assert ud[:6] == bytes([5, 0, 3, reference, total, index])
        ud = ud[6:]
        assert len(ud) <= 134
    assert len(ud) % 2 == 0
    return ud.decode("utf-16-be")


with tempfile.TemporaryDirectory(prefix="msgflow-pdu-") as name:
    tmp = Path(name)
    (tmp / "esp_err.h").write_text(
        "typedef int esp_err_t;\n#define ESP_OK 0\n#define ESP_ERR_INVALID_ARG 1\n"
        "#define ESP_ERR_INVALID_SIZE 2\n"
    )
    literals = ",\n".join("    " + c_utf8_literal(text) for text in VECTORS)
    harness = f'''
#include <stdio.h>
#include "sms_pdu.h"
static const char *vectors[] = {{
{literals}
}};
int main(void) {{
    msgflow_sms_pdu_segment_t segments[MSGFLOW_SMS_MAX_SEGMENTS];
    size_t count = 0;
    for (size_t vector = 0; vector < sizeof(vectors) / sizeof(vectors[0]); ++vector) {{
        if (msgflow_sms_encode_ucs2_submit("{DESTINATION}", vectors[vector], 0x5A,
                                           segments, &count) != ESP_OK) return 1;
        printf("vector=%zu count=%zu\\n", vector, count);
        for (size_t i = 0; i < count; ++i)
            printf("part=%zu octets=%zu hex=%s\\n", i + 1,
                   segments[i].tpdu_octets, segments[i].hex);
    }}
    if (msgflow_sms_encode_ucs2_submit("{DESTINATION}", "\\xF0\\x9F\\x98\\x80",
                                       0x5A, segments, &count) == ESP_OK) return 2;
    if (msgflow_sms_encode_ucs2_submit("{DESTINATION}", "\\xC0\\xAF",
                                       0x5A, segments, &count) == ESP_OK) return 3;
    return 0;
}}
'''
    (tmp / "test.c").write_text(harness, encoding="ascii")
    subprocess.run(
        ["cl", "/nologo", "/TC", "/std:c11", "/I" + str(tmp),
         "/I" + str(PDU / "include"), str(PDU / "sms_pdu.c"),
         "test.c", "/Fe:test.exe"],
        cwd=tmp, check=True, capture_output=True, text=True,
    )
    lines = subprocess.run([str(tmp / "test.exe")], cwd=tmp, check=True,
                           capture_output=True, text=True).stdout.splitlines()

cursor = 0
for vector, expected in enumerate(VECTORS):
    prefix, count_text = lines[cursor].split(" count=")
    assert prefix == f"vector={vector}"
    count = int(count_text)
    assert count == (1 if len(expected) <= 70 else (len(expected) + 66) // 67)
    cursor += 1
    decoded = []
    for index in range(1, count + 1):
        fields = dict(field.split("=", 1) for field in lines[cursor].split())
        assert int(fields["part"]) == index
        decoded.append(decode_submit(fields["hex"], int(fields["octets"]),
                                     0x5A, count, index))
        cursor += 1
    assert "".join(decoded) == expected
    if vector == 1:
        assert [len(part) for part in decoded] == [67, 15]
        assert decoded[-1].endswith("تست دوم.")
assert cursor == len(lines)
print("PASS: production PDU encoder, multipart UDH and UTF-16BE reassembly (host only)")
