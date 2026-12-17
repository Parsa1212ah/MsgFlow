"""Tests for the privileged device ownership lookup without a live database."""

import importlib.util
import io
import subprocess
import sys
import types
import unittest
from contextlib import redirect_stderr
from pathlib import Path
from unittest.mock import patch


ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "infrastructure/smsrelay-admin/device_manager.py"
fake_pwd = types.SimpleNamespace(getpwnam=lambda _: types.SimpleNamespace(pw_uid=125, pw_gid=125))
spec = importlib.util.spec_from_file_location("smsrelay_device_manager", SOURCE)
manager = importlib.util.module_from_spec(spec)
with patch.dict(sys.modules, {"pwd": fake_pwd}):
    spec.loader.exec_module(manager)


class DeviceOwnershipTests(unittest.TestCase):
    def test_lookup_drops_privileges_and_ignores_local_configuration(self):
        result = subprocess.CompletedProcess([], 0, '{"organization":"org","status":"online","revoked":false}', "")
        with patch.object(manager.subprocess, "run", return_value=result) as run:
            record = manager.device_record("esp32-0123456789ab")
        self.assertEqual(record["status"], "online")
        args, kwargs = run.call_args
        self.assertIn("-X", args[0])
        self.assertEqual((kwargs["user"], kwargs["group"], kwargs["extra_groups"]), (125, 125, []))
        self.assertNotIn("PGPASSWORD", kwargs["env"])
        self.assertEqual(kwargs["timeout"], 5)

    def test_invalid_uid_never_reaches_database(self):
        with patch.object(manager.subprocess, "run") as run:
            with self.assertRaisesRegex(manager.ManagerError, "DEVICE_UID_INVALID"):
                manager.device_record("invalid")
        run.assert_not_called()

    def test_database_failure_does_not_log_process_output(self):
        error = subprocess.CalledProcessError(1, "psql", stderr="sensitive diagnostic")
        logs = io.StringIO()
        with patch.object(manager.subprocess, "run", side_effect=error), redirect_stderr(logs):
            with self.assertRaisesRegex(manager.ManagerError, "DEVICE_OWNERSHIP_CHECK_UNAVAILABLE"):
                manager.device_record("esp32-0123456789ab")
        self.assertNotIn("sensitive diagnostic", logs.getvalue())
        self.assertNotIn("0123456789ab", logs.getvalue())


if __name__ == "__main__":
    unittest.main()
