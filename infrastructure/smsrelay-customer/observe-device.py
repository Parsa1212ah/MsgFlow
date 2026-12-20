"""Passive 72-hour observation. Only timestamps and counts go to the journal."""
import re
import subprocess
import sys
import time

uid = sys.argv[1]
if not re.fullmatch(r'esp32-[0-9a-f]{12}', uid):
    raise SystemExit('invalid device')
sql = "SELECT extract(epoch from last_seen_at)::bigint FROM app.devices WHERE device_uid='" + uid + "'"
start = time.monotonic()
samples = stale = errors = longest = 0
while time.monotonic() - start < 72 * 3600:
    try:
        seen = int(subprocess.check_output(
            ['psql', '-XAt', '-d', 'smsrelay', '-c', sql], timeout=10))
        age = max(0, int(time.time()) - seen)
        samples += 1
        stale += int(age > 90)
        longest = max(longest, age)
    except (subprocess.SubprocessError, ValueError):
        errors += 1
    print(f'samples={samples} stale={stale} errors={errors} max_age_s={longest}', flush=True)
    time.sleep(30)
print('observation complete', flush=True)
