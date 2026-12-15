#!/usr/bin/env python3
"""Root-owned, socket-activated exact MQTT ACL manager for factory tests."""

from __future__ import annotations

import json
import os
import pwd
import re
import shutil
import socket
import struct
import subprocess
import time
from pathlib import Path


ENV_FILE = Path("/etc/smsrelay-admin.env")
ACL_FILE = Path("/etc/mosquitto/acl-esp32-diagnostic")
PASSWORD_FILE = Path("/etc/mosquitto/passwd-tls")
BACKUP_DIR = Path("/var/lib/smsrelay-admin-device-manager")
ADMIN_USER = "smsrelay-panel-admin"
DEVICE_UID = re.compile(r"esp32-[0-9a-f]{12}")
MAX_DEVICES = 32
MAX_REQUEST_BYTES = 4096
RUN_UID = pwd.getpwnam("aschkan").pw_uid


class ManagerError(Exception):
    pass


def load_env() -> dict[str, str]:
    values: dict[str, str] = {}
    for line in ENV_FILE.read_text(encoding="utf-8").splitlines():
        key, separator, value = line.partition("=")
        if separator:
            values[key] = value
    return values


def parse_uids(raw: str) -> list[str]:
    values = [value.strip() for value in raw.split(",") if value.strip()]
    if len(values) > MAX_DEVICES or len(set(values)) != len(values) or any(
        not DEVICE_UID.fullmatch(value) for value in values
    ):
        raise ManagerError("DEVICE_UID_INVALID")
    return values


def user_block(lines: list[str], username: str) -> tuple[int, int]:
    starts = [index for index, line in enumerate(lines) if line == f"user {username}"]
    if len(starts) != 1:
        raise ManagerError("MQTT_ACL_USER_NOT_UNIQUE")
    start = starts[0]
    end = next((index for index in range(start + 1, len(lines)) if lines[index].startswith("user ")), len(lines))
    return start, end


def verify_device_principal(uid: str, password_text: str, acl_lines: list[str]) -> None:
    if not any(line.startswith(f"{uid}:") for line in password_text.splitlines()):
        raise ManagerError("DEVICE_CREDENTIALS_NOT_READY")
    start, end = user_block(acl_lines, uid)
    expected = {
        f"topic read smsrelay/v1/devices/{uid}/commands",
        f"topic write smsrelay/v1/devices/{uid}/events/message",
        f"topic write smsrelay/v1/devices/{uid}/events/device",
    }
    actual = [line for line in acl_lines[start + 1:end] if line.startswith(("topic ", "pattern "))]
    if len(actual) != 3 or set(actual) != expected:
        raise ManagerError("DEVICE_ACL_NOT_READY")


def reject_customer_owned(uids: list[str]) -> None:
    if not uids:
        return
    query = "SELECT device_uid FROM app.devices WHERE device_uid = ANY(string_to_array(:'device_uids', ',')) AND organization_id IS NOT NULL AND revoked_at IS NULL"
    try:
        result = subprocess.run(
            ["runuser", "-u", "postgres", "--", "psql", "-d", "smsrelay", "-v", "ON_ERROR_STOP=1",
             "-v", f"device_uids={','.join(uids)}", "-Atqc", query],
            check=True, capture_output=True, text=True, timeout=5,
        )
    except Exception as error:
        raise ManagerError("DEVICE_OWNERSHIP_CHECK_UNAVAILABLE") from error
    if result.stdout.strip():
        raise ManagerError("CUSTOMER_DEVICE_CANNOT_BE_FACTORY_TESTED")


def admin_acl(uids: list[str]) -> str:
    lines = [f"user {ADMIN_USER}"]
    for uid in uids:
        lines.extend((
            f"topic write smsrelay/v1/devices/{uid}/commands",
            f"topic read smsrelay/v1/devices/{uid}/events/message",
            f"topic read smsrelay/v1/devices/{uid}/events/device",
        ))
    return "\n".join(lines)


def replace_user_block(content: str, username: str, replacement: str) -> str:
    lines = content.splitlines()
    start, end = user_block(lines, username)
    updated = lines[:start] + replacement.splitlines() + lines[end:]
    return "\n".join(updated).rstrip("\n") + "\n"


def write_existing(path: Path, content: bytes) -> None:
    # The systemd unit grants write access to these exact files, not their
    # parent directories. Backups are made first and ACL is written before the
    # env list, so an interrupted update fails closed at the application layer.
    with path.open("wb") as stream:
        stream.write(content)
        stream.flush()
        os.fsync(stream.fileno())


def backup_files(env_bytes: bytes, acl_bytes: bytes) -> Path:
    BACKUP_DIR.mkdir(mode=0o700, parents=True, exist_ok=True)
    os.chmod(BACKUP_DIR, 0o700)
    backup = BACKUP_DIR / f"factory-acl-{time.strftime('%Y%m%dT%H%M%SZ', time.gmtime())}-{os.urandom(3).hex()}"
    backup.mkdir(mode=0o700)
    for name, content in (("admin-env", env_bytes), ("mqtt-acl", acl_bytes)):
        path = backup / name
        path.write_bytes(content)
        os.chmod(path, 0o600)
    return backup


def apply_request(request: dict[str, object]) -> dict[str, object]:
    if set(request) != {"action", "deviceUid", "expectedUids"}:
        raise ManagerError("REQUEST_INVALID")
    action = request.get("action")
    uid = request.get("deviceUid")
    expected_uids = request.get("expectedUids")
    if not isinstance(action, str) or action not in {"add", "remove"} or \
        not isinstance(uid, str) or not DEVICE_UID.fullmatch(uid):
        raise ManagerError("REQUEST_INVALID")
    if not isinstance(expected_uids, list) or any(not isinstance(value, str) for value in expected_uids):
        raise ManagerError("REQUEST_INVALID")

    env_values = load_env()
    if "SMSRELAY_TEST_DEVICE_UIDS" not in env_values:
        raise ManagerError("EXPLICIT_ALLOWLIST_REQUIRED")
    current = parse_uids(env_values["SMSRELAY_TEST_DEVICE_UIDS"])
    expected = parse_uids(",".join(expected_uids))
    if current != expected:
        raise ManagerError("DEVICE_LIST_CHANGED_RELOAD_PANEL")
    legacy_uid = env_values.get("SMSRELAY_TEST_DEVICE_UID", "")
    if action == "add":
        if uid == legacy_uid:
            raise ManagerError("CUSTOMER_DEVICE_CANNOT_BE_FACTORY_TESTED")
        if uid in current:
            raise ManagerError("DEVICE_ALREADY_ALLOWED")
        if len(current) >= MAX_DEVICES:
            raise ManagerError("DEVICE_ALLOWLIST_FULL")
        current.append(uid)
    else:
        if uid not in current:
            raise ManagerError("DEVICE_NOT_ALLOWED")
        current.remove(uid)

    acl_lines = ACL_FILE.read_text(encoding="utf-8").splitlines()
    password_text = PASSWORD_FILE.read_text(encoding="utf-8")
    reject_customer_owned(current)
    for factory_uid in current:
        verify_device_principal(factory_uid, password_text, acl_lines)

    env_old = ENV_FILE.read_bytes()
    acl_old = ACL_FILE.read_bytes()
    backup_files(env_old, acl_old)
    env_lines = env_old.decode("utf-8").splitlines()
    matches = [index for index, line in enumerate(env_lines) if line.startswith("SMSRELAY_TEST_DEVICE_UIDS=")]
    if len(matches) != 1:
        raise ManagerError("ALLOWLIST_SETTING_NOT_UNIQUE")
    env_lines[matches[0]] = f"SMSRELAY_TEST_DEVICE_UIDS={','.join(current)}"
    new_acl = replace_user_block(ACL_FILE.read_text(encoding="utf-8"), ADMIN_USER, admin_acl(current))
    try:
        write_existing(ACL_FILE, new_acl.encode("utf-8"))
        write_existing(ENV_FILE, ("\n".join(env_lines) + "\n").encode("utf-8"))
        subprocess.run(
            ["/usr/bin/systemctl", "kill", "--signal=HUP", "--kill-who=main", "mosquitto.service"],
            check=True, timeout=5, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
        )
    except Exception as error:
        write_existing(ENV_FILE, env_old)
        write_existing(ACL_FILE, acl_old)
        subprocess.run(
            ["/usr/bin/systemctl", "kill", "--signal=HUP", "--kill-who=main", "mosquitto.service"],
            check=False, timeout=5, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
        )
        raise ManagerError("DEVICE_ACL_UPDATE_FAILED") from error
    return {"ok": True, "testDeviceUids": current}


def respond(connection: socket.socket, payload: dict[str, object]) -> None:
    connection.sendall(json.dumps(payload, separators=(",", ":")).encode("utf-8") + b"\n")


def handle_connection(connection: socket.socket) -> None:
    credentials = connection.getsockopt(socket.SOL_SOCKET, socket.SO_PEERCRED, struct.calcsize("3i"))
    _, peer_uid, _ = struct.unpack("3i", credentials)
    if peer_uid != RUN_UID:
        respond(connection, {"ok": False, "error": "CALLER_NOT_ALLOWED"})
        return
    data = bytearray()
    while len(data) <= MAX_REQUEST_BYTES:
        chunk = connection.recv(1024)
        if not chunk:
            break
        data.extend(chunk)
        if b"\n" in data:
            break
    if len(data) > MAX_REQUEST_BYTES or b"\n" not in data:
        respond(connection, {"ok": False, "error": "REQUEST_INVALID"})
        return
    try:
        request = json.loads(bytes(data).split(b"\n", 1)[0].decode("utf-8"))
        if not isinstance(request, dict):
            raise ManagerError("REQUEST_INVALID")
        respond(connection, apply_request(request))
    except ManagerError as error:
        respond(connection, {"ok": False, "error": str(error)})
    except Exception:
        respond(connection, {"ok": False, "error": "DEVICE_MANAGER_FAILED"})


def main() -> None:
    if os.geteuid() != 0:
        raise SystemExit("RUN_AS_ROOT_REQUIRED")
    listener = socket.socket(fileno=3)
    if listener.family != socket.AF_UNIX:
        raise SystemExit("SOCKET_ACTIVATION_REQUIRED")
    while True:
        connection, _ = listener.accept()
        with connection:
            handle_connection(connection)


if __name__ == "__main__":
    main()
