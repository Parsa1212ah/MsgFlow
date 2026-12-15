#!/usr/bin/env python3
"""Install the SMSRelay admin-only physical SMS test panel on the existing Aschkan host.

Run as root from /home/aschkan/Desktop/smsrelay-admin-service after copying
the committed service and web assets there. This does not alter DNS, proxy
routes, listeners, or the ESP32's broker identity.
"""

from __future__ import annotations

import base64
import hashlib
import json
import os
import pty
import grp
import pwd
import re
import secrets
import select
import shutil
import socket
import stat
import subprocess
import sys
import tempfile
import time
from pathlib import Path


SERVICE_DIR = Path("/home/aschkan/Desktop/smsrelay-admin-service")
SITE_DIR = Path("/home/aschkan/Desktop/msgflow-site")
PROXY_CONFIG = Path("/home/aschkan/Desktop/platform-reverse-proxy/data/config.json")
ACL = Path("/etc/mosquitto/acl-esp32-diagnostic")
PASSWORD_FILE = Path("/etc/mosquitto/passwd-tls")
ENV_FILE = Path("/etc/smsrelay-admin.env")
UNIT_FILE = Path("/etc/systemd/system/smsrelay-admin.service")
DEVICE_MANAGER_HELPER = Path("/usr/local/sbin/smsrelay-admin-device-manager.py")
DEVICE_MANAGER_SERVICE = Path("/etc/systemd/system/smsrelay-admin-device-manager.service")
DEVICE_MANAGER_SOCKET = Path("/etc/systemd/system/smsrelay-admin-device-manager.socket")
REMOTE_CREDENTIALS = SERVICE_DIR / ".admin-credentials.txt"
ADMIN_USER = "admin"
MQTT_USER = "smsrelay-panel-admin"
RUN_UID = pwd.getpwnam("aschkan").pw_uid
RUN_GID = grp.getgrnam("aschkan").gr_gid
MOSQUITTO_UID = pwd.getpwnam("mosquitto").pw_uid
MOSQUITTO_GID = grp.getgrnam("mosquitto").gr_gid
TEST_MESSAGE = "سلام! این یک پیام آزمایشی از دستگاه MsgFlow مبتنی بر ESP32 و SIM800C است."
TEST_DEVICE_UID = "esp32-ec94cb6d7380"


def admin_acl(device_uids: list[str]) -> str:
    lines = [f"user {MQTT_USER}"]
    for device_uid in device_uids:
        lines.extend((
            f"topic write smsrelay/v1/devices/{device_uid}/commands",
            f"topic read smsrelay/v1/devices/{device_uid}/events/message",
            f"topic read smsrelay/v1/devices/{device_uid}/events/device",
        ))
    return "\n".join(lines)


def admin_test_device_uids(env: dict[str, str], legacy_uid: str) -> list[str]:
    raw = env.get("SMSRELAY_TEST_DEVICE_UIDS")
    if raw is None:
        return [legacy_uid]
    uids = [value.strip() for value in raw.split(",") if value.strip()]
    if len(uids) > 32 or len(set(uids)) != len(uids) or any(
        not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9._:-]{7,127}", uid) or
        "+" in uid or "/" in uid or "#" in uid
        for uid in uids
    ):
        fail("ADMIN_TEST_DEVICE_UIDS_INVALID")
    return uids


def fail(message: str) -> None:
    raise SystemExit(message)


def node_runtime() -> tuple[str, list[str]]:
    candidates = ["/usr/local/bin/node", shutil.which("node"), "/usr/bin/node"]
    for candidate in dict.fromkeys(path for path in candidates if path):
        version = subprocess.run([candidate, "--version"], capture_output=True, text=True,
                                 check=False, timeout=5).stdout.strip().removeprefix("v").split(".")
        if version and version[0].isdigit() and int(version[0]) >= 22:
            return candidate, version
    fail("NODE_22_REQUIRED")
    raise AssertionError("unreachable")


def atomic_write(path: Path, contents: bytes, mode: int, uid: int, gid: int) -> None:
    fd, temporary = tempfile.mkstemp(prefix=f".{path.name}.", dir=path.parent)
    try:
        with os.fdopen(fd, "wb") as stream:
            stream.write(contents)
            stream.flush()
            os.fsync(stream.fileno())
        os.chmod(temporary, mode)
        os.chown(temporary, uid, gid)
        os.replace(temporary, path)
    finally:
        if os.path.exists(temporary):
            os.unlink(temporary)


def set_mosquitto_password(path: Path, username: str, password: str) -> None:
    """Use mosquitto_passwd's hidden TTY prompt so the password is not argv."""
    master, slave = pty.openpty()
    process = subprocess.Popen(
        ["mosquitto_passwd", str(path), username],
        stdin=slave,
        stdout=slave,
        stderr=slave,
        close_fds=True,
        start_new_session=True,
    )
    os.close(slave)
    output = bytearray()
    sent = 0
    deadline = time.monotonic() + 15
    try:
        while process.poll() is None and time.monotonic() < deadline:
            readable, _, _ = select.select([master], [], [], 0.25)
            if not readable:
                continue
            try:
                output.extend(os.read(master, 2048))
            except OSError:
                break
            prompt = bytes(output).lower()
            while sent < 2 and b"password:" in prompt:
                os.write(master, password.encode("utf-8") + b"\n")
                sent += 1
                output.clear()
                prompt = b""
        if process.poll() is None:
            process.kill()
            fail("MOSQUITTO_PASSWORD_UPDATE_TIMEOUT")
        if process.returncode != 0 or sent != 2:
            fail("MOSQUITTO_PASSWORD_UPDATE_FAILED")
    finally:
        os.close(master)


def verify_password_tool() -> None:
    fd, filename = tempfile.mkstemp(prefix="smsrelay-passwd-smoke-")
    os.close(fd)
    path = Path(filename)
    try:
        set_mosquitto_password(path, "smsrelay-smoke", secrets.token_urlsafe(24))
        if path.stat().st_size < 32:
            fail("MOSQUITTO_PASSWORD_SMOKE_FAILED")
        print("mosquitto_password_prompt=verified")
    finally:
        path.unlink(missing_ok=True)


def load_environment(path: Path) -> dict[str, str]:
    result = {}
    for line in path.read_text(encoding="utf-8").splitlines():
        key, separator, value = line.partition("=")
        if separator:
            result[key] = value
    return result


def replace_user_acl(content: str, replacement: str, username: str) -> str:
    lines = content.splitlines()
    marker = f"user {username}"
    starts = [index for index, line in enumerate(lines) if line == marker]
    if len(starts) != 1:
        fail("ADMIN_MQTT_ACL_USER_NOT_UNIQUE")
    start = starts[0]
    end = next((index for index in range(start + 1, len(lines)) if lines[index].startswith("user ")), len(lines))
    updated = lines[:start] + replacement.splitlines() + lines[end:]
    return "\n".join(updated).rstrip("\n") + "\n"


def repair_mqtt_permissions_and_reload() -> None:
    if not ENV_FILE.is_file() or not ACL.is_file() or not PASSWORD_FILE.is_file():
        fail("MQTT_SERVICE_FILES_MISSING")
    env = load_environment(ENV_FILE)
    if env.get("SMSRELAY_MQTT_USER") != MQTT_USER or not env.get("SMSRELAY_MQTT_PASSWORD"):
        fail("MQTT_SERVICE_CREDENTIALS_INVALID")
    device_uid = env.get("SMSRELAY_TEST_DEVICE_UID", TEST_DEVICE_UID)
    if not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9._:-]{7,127}", device_uid):
        fail("ADMIN_TEST_DEVICE_UID_INVALID")
    device_uids = admin_test_device_uids(env, device_uid)
    backup_dir = Path("/root") / f"smsrelay-admin-backup-{time.strftime('%Y%m%d-%H%M%S', time.gmtime())}"
    backup_dir.mkdir(mode=0o700, exist_ok=False)
    for source, name in ((ENV_FILE, "admin-env-before-device-topic-upgrade"),
                         (ACL, "acl-before-device-topic-upgrade"),
                         (PASSWORD_FILE, "passwd-before-device-topic-upgrade")):
        backup = backup_dir / name
        shutil.copy2(source, backup)
        os.chmod(backup, 0o600)
    if "SMSRELAY_TEST_DEVICE_UID" not in env:
        env_stat = ENV_FILE.stat()
        current_env = ENV_FILE.read_bytes().rstrip(b"\n")
        atomic_write(ENV_FILE, current_env + f"\nSMSRELAY_TEST_DEVICE_UID={device_uid}\n".encode(),
                     stat.S_IMODE(env_stat.st_mode), env_stat.st_uid, env_stat.st_gid)
    content = ACL.read_text(encoding="utf-8")
    expected = admin_acl(device_uids)
    updated_acl = replace_user_acl(content, expected, MQTT_USER)
    acl_stat = ACL.stat()
    atomic_write(ACL, updated_acl.encode("utf-8"), stat.S_IMODE(acl_stat.st_mode), acl_stat.st_uid, acl_stat.st_gid)
    set_mosquitto_password(PASSWORD_FILE, MQTT_USER, env["SMSRELAY_MQTT_PASSWORD"])
    os.chown(PASSWORD_FILE, MOSQUITTO_UID, MOSQUITTO_GID)
    os.chmod(PASSWORD_FILE, 0o600)
    os.chown(ACL, MOSQUITTO_UID, MOSQUITTO_GID)
    os.chmod(ACL, 0o600)
    subprocess.run(["systemctl", "kill", "--signal=HUP", "--kill-who=main", "mosquitto.service"], check=True)
    probe = subprocess.run(
        ["runuser", "-u", "aschkan", "--", "node", str(SERVICE_DIR / "mqtt-probe.mjs")],
        capture_output=True,
        text=True,
        timeout=15,
        check=False,
    )
    if probe.returncode:
        fail("MQTT_AUTHENTICATION_PROBE_FAILED")
    print("mqtt_password_file=mosquitto_owned_0600 acl=mosquitto_owned_0600")
    print(f"mqtt_authentication_and_device_subscriptions=pass devices={len(device_uids)} publish=not_attempted")
    subprocess.run(["systemctl", "restart", "smsrelay-admin.service"], check=True)
    print("admin_service=restart_requested")


def repair_node_runtime() -> None:
    if not UNIT_FILE.is_file():
        fail("ADMIN_SERVICE_UNIT_MISSING")
    executable, version = node_runtime()
    unit = UNIT_FILE.read_text(encoding="utf-8")
    updated, count = re.subn(r"(?m)^ExecStart=\S+node ", f"ExecStart={executable} ", unit)
    if count != 1:
        fail("ADMIN_SERVICE_EXECSTART_MISMATCH")
    atomic_write(UNIT_FILE, updated.encode(), 0o644, 0, 0)
    subprocess.run(["systemctl", "daemon-reload"], check=True)
    subprocess.run(["systemctl", "restart", "smsrelay-admin.service"], check=True)
    print(f"node_runtime={executable} version={'.'.join(version[:2])}")


def install_device_manager() -> None:
    source_files = {
        DEVICE_MANAGER_HELPER: (SERVICE_DIR / "device_manager.py", 0o750),
        DEVICE_MANAGER_SERVICE: (SERVICE_DIR / "smsrelay-admin-device-manager.service", 0o644),
        DEVICE_MANAGER_SOCKET: (SERVICE_DIR / "smsrelay-admin-device-manager.socket", 0o644),
    }
    env = load_environment(ENV_FILE)
    if "SMSRELAY_TEST_DEVICE_UIDS" not in env:
        fail("EXPLICIT_FACTORY_ALLOWLIST_REQUIRED")
    if not UNIT_FILE.is_file():
        fail("ADMIN_SERVICE_UNIT_MISSING")
    if not all(source.is_file() and not source.is_symlink() for source, _ in source_files.values()):
        fail("DEVICE_MANAGER_DEPLOYMENT_FILES_MISSING")

    unit_before = UNIT_FILE.read_text(encoding="utf-8")
    unit_after = unit_before
    for directive in ("After", "Wants"):
        match = re.search(rf"(?m)^{directive}=([^\r\n]*)$", unit_after)
        if not match:
            fail(f"ADMIN_SERVICE_{directive.upper()}_MISSING")
        dependencies = match.group(1).split()
        if "smsrelay-admin-device-manager.socket" not in dependencies:
            dependencies.append("smsrelay-admin-device-manager.socket")
            unit_after = unit_after[:match.start(1)] + " ".join(dependencies) + unit_after[match.end(1):]

    backup_dir = Path("/root") / f"smsrelay-admin-device-manager-install-{time.strftime('%Y%m%d-%H%M%S', time.gmtime())}"
    backup_dir.mkdir(mode=0o700, exist_ok=False)
    for index, target in enumerate(source_files):
        if target.exists():
            shutil.copy2(target, backup_dir / f"target-{index}")
            os.chmod(backup_dir / f"target-{index}", 0o600)
    shutil.copy2(UNIT_FILE, backup_dir / "admin-service-unit")
    os.chmod(backup_dir / "admin-service-unit", 0o600)

    for target, (source, mode) in source_files.items():
        atomic_write(target, source.read_bytes(), mode, 0, 0)
    unit_stat = UNIT_FILE.stat()
    atomic_write(UNIT_FILE, unit_after.encode("utf-8"), stat.S_IMODE(unit_stat.st_mode),
                 unit_stat.st_uid, unit_stat.st_gid)
    subprocess.run(["systemctl", "daemon-reload"], check=True)
    subprocess.run(["systemctl", "enable", "--now", "smsrelay-admin-device-manager.socket"], check=True)
    if subprocess.run(["systemctl", "is-active", "--quiet", "smsrelay-admin-device-manager.socket"], check=False).returncode:
        fail("DEVICE_MANAGER_SOCKET_NOT_ACTIVE")
    if not Path("/run/smsrelay-admin-device-manager.sock").is_socket():
        fail("DEVICE_MANAGER_SOCKET_MISSING")
    print("device_manager=installed socket=active root_owned=true exact_acl=true")


def main() -> None:
    if os.geteuid() != 0:
        fail("RUN_AS_ROOT_REQUIRED")
    if sys.argv[1:] == ["--verify-password-tool"]:
        verify_password_tool()
        return
    if sys.argv[1:] == ["--repair-mqtt"]:
        repair_mqtt_permissions_and_reload()
        return
    if sys.argv[1:] == ["--repair-node-runtime"]:
        repair_node_runtime()
        return
    if sys.argv[1:] == ["--install-device-manager"]:
        install_device_manager()
        return
    if ENV_FILE.exists() or UNIT_FILE.exists():
        fail("ADMIN_SERVICE_ALREADY_INSTALLED; inspect existing installation before retry")
    if not SERVICE_DIR.is_dir() or SERVICE_DIR.stat().st_uid != RUN_UID:
        fail("SERVICE_DIRECTORY_INVALID")
    if not SITE_DIR.is_dir() or not PROXY_CONFIG.is_file() or not ACL.is_file() or not PASSWORD_FILE.is_file():
        fail("SERVER_LAYOUT_INCOMPLETE")
    if subprocess.run(["systemctl", "is-active", "--quiet", "mosquitto"], check=False).returncode:
        fail("MOSQUITTO_NOT_ACTIVE")
    with PROXY_CONFIG.open(encoding="utf-8") as stream:
        routes = json.load(stream).get("sites", [])
    route = next((item for item in routes if item.get("domain", "").lower() == "smsrelay.ir"), None)
    if not route or route.get("target") != "http://127.0.0.1:8102" or not route.get("enabled"):
        fail("SMSRELAY_HTTPS_ROUTE_MISMATCH")
    with socket.socket() as probe:
        if probe.connect_ex(("127.0.0.1", 8102)) == 0:
            fail("UPSTREAM_8102_ALREADY_IN_USE")

    assets = ["index.html", "app.html", "app.js", "styles.css", "admin.html", "admin.js", "admin.css"]
    service_files = ["admin-server.mjs", "mqtt-wss-client.mjs", "mqtt-probe.mjs", "device_manager.py",
                     "smsrelay-admin-device-manager.service", "smsrelay-admin-device-manager.socket"]
    for name in assets + service_files:
        path = SERVICE_DIR / name
        if not path.is_file() or path.is_symlink():
            fail(f"DEPLOYMENT_ASSET_INVALID_{name.replace('.', '_').upper()}")
    if any((SITE_DIR / name).exists() for name in ["admin.html", "admin.js", "admin.css"]):
        fail("ADMIN_ASSET_COLLISION")
    existing_acl = ACL.read_bytes()
    if f"user {MQTT_USER}".encode() in existing_acl:
        fail("ADMIN_MQTT_ACL_ALREADY_EXISTS; inspect existing installation before retry")

    passwd_stat = PASSWORD_FILE.stat()
    acl_stat = ACL.stat()
    backup_dir = Path("/root/smsrelay-admin-backup-20261208")
    backup_dir.mkdir(mode=0o700, exist_ok=True)
    shutil.copy2(ACL, backup_dir / "acl")
    shutil.copy2(PASSWORD_FILE, backup_dir / "passwd-tls")
    os.chmod(backup_dir / "acl", 0o600)
    os.chmod(backup_dir / "passwd-tls", 0o600)

    admin_password = secrets.token_urlsafe(36)
    mqtt_password = secrets.token_urlsafe(32)
    salt = secrets.token_bytes(16)
    password_hash = hashlib.pbkdf2_hmac("sha256", admin_password.encode(), salt, 600_000, 32)

    new_acl = existing_acl.rstrip(b"\n") + (
        f"\n\n{admin_acl([])}\n"
    ).encode("utf-8")
    atomic_write(ACL, new_acl, stat.S_IMODE(acl_stat.st_mode), acl_stat.st_uid, acl_stat.st_gid)
    try:
        set_mosquitto_password(PASSWORD_FILE, MQTT_USER, mqtt_password)
        os.chown(PASSWORD_FILE, MOSQUITTO_UID, MOSQUITTO_GID)
        os.chmod(PASSWORD_FILE, 0o600)
        os.chown(ACL, MOSQUITTO_UID, MOSQUITTO_GID)
        os.chmod(ACL, 0o600)
        password_stat_after = PASSWORD_FILE.stat()
        if password_stat_after.st_size <= passwd_stat.st_size:
            fail("MOSQUITTO_PASSWORD_FILE_NOT_UPDATED")
    except BaseException:
        shutil.copy2(backup_dir / "acl", ACL)
        shutil.copy2(backup_dir / "passwd-tls", PASSWORD_FILE)
        raise

    # Keep the existing public files recoverable before switching the upstream.
    for name in assets:
        target = SITE_DIR / name
        if target.exists() and name not in {"index.html", "app.html", "app.js", "styles.css"}:
            fail("ADMIN_ASSET_COLLISION")
        shutil.copyfile(SERVICE_DIR / name, target)
        os.chown(target, RUN_UID, RUN_GID)
        os.chmod(target, 0o644)
    for name in service_files:
        path = SERVICE_DIR / name
        os.chown(path, RUN_UID, RUN_GID)
        os.chmod(path, 0o644)
    os.chmod(SERVICE_DIR / "device_manager.py", 0o600)

    env_values = {
        "SMSRELAY_PUBLIC_ORIGIN": "https://smsrelay.ir",
        "SMSRELAY_ADMIN_USER": ADMIN_USER,
        "SMSRELAY_ADMIN_PASSWORD_SALT": base64.b64encode(salt).decode("ascii"),
        "SMSRELAY_ADMIN_PASSWORD_HASH": base64.b64encode(password_hash).decode("ascii"),
        "SMSRELAY_MQTT_URI": "ws://127.0.0.1:9001/mqtt",
        "SMSRELAY_MQTT_USER": MQTT_USER,
        "SMSRELAY_MQTT_PASSWORD": mqtt_password,
        "SMSRELAY_TEST_DEVICE_UID": TEST_DEVICE_UID,
        "SMSRELAY_TEST_DEVICE_UIDS": "",
        "SMSRELAY_TEST_DESTINATION": "+989332926862",
        "SMSRELAY_TEST_MESSAGE": TEST_MESSAGE,
        "SMSRELAY_ADMIN_BIND": "127.0.0.1",
        "SMSRELAY_ADMIN_PORT": "8102",
        "SMSRELAY_DEVICE_MANAGER_SOCKET": "/run/smsrelay-admin-device-manager.sock",
        "SMSRELAY_WEB_ROOT": str(SITE_DIR),
        "SMSRELAY_STATE_FILE": "/var/lib/smsrelay-admin/test-state.json",
    }
    env_data = ("\n".join(f"{key}={value}" for key, value in env_values.items()) + "\n").encode()
    atomic_write(ENV_FILE, env_data, 0o640, 0, RUN_GID)

    node_executable, node_version = node_runtime()

    unit = f"""[Unit]
Description=SMSRelay admin-only physical SMS test panel
After=network-online.target mosquitto.service
Wants=network-online.target

[Service]
Type=simple
User=aschkan
Group=aschkan
WorkingDirectory=/home/aschkan/Desktop/smsrelay-admin-service
EnvironmentFile=/etc/smsrelay-admin.env
StateDirectory=smsrelay-admin
StateDirectoryMode=0700
UMask=0077
ExecStart={node_executable} /home/aschkan/Desktop/smsrelay-admin-service/admin-server.mjs
Restart=on-failure
RestartSec=3
TimeoutStopSec=5
NoNewPrivileges=true
PrivateTmp=true
ProtectSystem=strict
ProtectHome=read-only
ProtectKernelTunables=true
ProtectKernelModules=true
ProtectControlGroups=true
RestrictSUIDSGID=true
LockPersonality=true
RestrictAddressFamilies=AF_UNIX AF_INET AF_INET6
ReadWritePaths=/var/lib/smsrelay-admin

[Install]
WantedBy=multi-user.target
"""
    atomic_write(UNIT_FILE, unit.encode(), 0o644, 0, 0)
    credentials = f"SMSRelay administrator login\nUsername: {ADMIN_USER}\nPassword: {admin_password}\nURL: https://smsrelay.ir/admin\n".encode()
    atomic_write(REMOTE_CREDENTIALS, credentials, 0o600, RUN_UID, RUN_GID)

    subprocess.run(["systemctl", "kill", "--signal=HUP", "--kill-who=main", "mosquitto.service"], check=True)
    subprocess.run(["systemctl", "daemon-reload"], check=True)
    install_device_manager()
    subprocess.run(["systemctl", "enable", "--now", "smsrelay-admin.service"], check=True)

    # Verify the HTTPS upstream APIs locally without ever publishing an SMS.
    base = "http://127.0.0.1:8102"
    import urllib.error
    import urllib.request

    def request(path: str, method: str = "GET", body: dict | None = None, cookie: str | None = None):
        data = json.dumps(body).encode() if body is not None else None
        headers = {"Origin": "https://smsrelay.ir"} if method == "POST" else {}
        if data is not None:
            headers["Content-Type"] = "application/json"
        if cookie:
            headers["Cookie"] = cookie
        req = urllib.request.Request(base + path, data=data, headers=headers, method=method)
        try:
            with urllib.request.urlopen(req, timeout=5) as response:
                return response.status, response.headers, response.read()
        except urllib.error.HTTPError as error:
            return error.code, error.headers, error.read()

    for _ in range(25):
        try:
            code, _, _ = request("/")
            if code == 200:
                break
        except Exception:
            time.sleep(0.5)
    else:
        fail("SITE_UPSTREAM_HEALTH_CHECK_FAILED")
    if request("/admin")[0] != 200:
        fail("ADMIN_PAGE_HEALTH_CHECK_FAILED")
    if request("/api/admin/status")[0] != 401:
        fail("ADMIN_AUTH_GUARD_HEALTH_CHECK_FAILED")
    code, _, payload = request("/api/test-config")
    if code != 200 or json.loads(payload) != {
        "mode": "admin-auth-required", "adminPath": "/admin", "sendAvailable": False
    }:
        fail("PUBLIC_SEND_ROUTE_HEALTH_CHECK_FAILED")
    code, headers, _ = request("/api/admin/login", "POST", {"username": ADMIN_USER, "password": admin_password})
    if code != 200:
        fail("ADMIN_LOGIN_HEALTH_CHECK_FAILED")
    cookie = headers.get("Set-Cookie", "").split(";", 1)[0]
    if not cookie:
        fail("ADMIN_SESSION_HEALTH_CHECK_FAILED")
    code, _, payload = request("/api/admin/status", cookie=cookie)
    status = json.loads(payload) if code == 200 else {}
    if code != 200 or "csrfToken" not in status:
        fail("ADMIN_STATUS_HEALTH_CHECK_FAILED")

    print("install=complete")
    print("site_root=200 admin_page=200 unauthenticated_status=401")
    print("public_send_route=secure_admin_only sms_publish=not_attempted")
    print(f"admin_broker_connected={str(status.get('brokerConnected') is True).lower()}")
    print(f"device_reachability={status.get('deviceReachability', 'unknown')}")
    print("credentials_written=restricted_local_file")


if __name__ == "__main__":
    main()
