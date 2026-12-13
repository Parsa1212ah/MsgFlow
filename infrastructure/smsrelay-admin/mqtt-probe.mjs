import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const envPath = process.argv[2] || '/etc/smsrelay-admin.env';
const env = Object.fromEntries(readFileSync(envPath, 'utf8').trim().split(/\r?\n/).map((line) => {
  const index = line.indexOf('=');
  return [line.slice(0, index), line.slice(index + 1)];
}));
const clientModule = process.argv[3] || '/home/aschkan/Desktop/smsrelay-admin-service/mqtt-wss-client.mjs';
const { MqttWssClient } = await import(pathToFileURL(clientModule).href);
const client = new MqttWssClient({
  uri: env.SMSRELAY_MQTT_URI,
  username: env.SMSRELAY_MQTT_USER,
  password: env.SMSRELAY_MQTT_PASSWORD,
  clientId: `smsrelay-admin-probe-${randomUUID()}`,
  timeoutMs: 8000,
});
client.on('error', () => {});

try {
  await client.connect();
  const deviceUid = env.SMSRELAY_TEST_DEVICE_UID || '';
  if (!/^[A-Za-z0-9][A-Za-z0-9._:-]{7,127}$/.test(deviceUid)) throw new Error('DEVICE_UID_INVALID');
  await client.subscribe(`smsrelay/v1/devices/${deviceUid}/events/message`);
  await client.subscribe(`smsrelay/v1/devices/${deviceUid}/events/device`);
  console.log('mqtt_authentication=pass device_event_subscriptions=pass publish=not_attempted');
} catch (error) {
  const code = String(error?.message || 'UNKNOWN').replace(/[^A-Z0-9_]/gi, '').slice(0, 48);
  console.error(`mqtt_authentication=fail code=${code || 'UNKNOWN'}`);
  process.exitCode = 1;
} finally {
  client.close();
}
