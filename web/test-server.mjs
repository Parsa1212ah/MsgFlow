import { randomUUID } from 'node:crypto';
import { createReadStream, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { normalizeIranianMobile } from '../packages/sms-core/src/phone-numbers.ts';
import { MqttWssClient } from './mqtt-wss-client.mjs';

const root = resolve(fileURLToPath(new URL('.', import.meta.url)));
const webRoot = root;
const projectRoot = resolve(root, '..');
const configPath = resolve(projectRoot, 'firmware/esp32/sdkconfig.mqtt');
const commandTopic = 'smsrelay/v1/devices/diagnostic/command';
const resultTopic = 'smsrelay/v1/devices/diagnostic/events/test-sms';
const fixedMessage = 'سلام! این یک پیام آزمایشی از دستگاه MsgFlow مبتنی بر ESP32 و SIM800C است.';
const MAX_BODY_BYTES = 1024;
const jobs = new Map();
let oneShotUsed = false;
let mqttReady = false;
let activeJobId = null;

function parseSdkconfig(path) {
  const contents = readFileSync(path, 'utf8');
  const result = {};
  for (const key of [
    'CONFIG_MSGFLOW_MQTT_BROKER_URI',
    'CONFIG_MSGFLOW_MQTT_USERNAME',
    'CONFIG_MSGFLOW_MQTT_PASSWORD',
  ]) {
    const line = contents.split(/\r?\n/).find((row) => row.startsWith(`${key}=`));
    if (!line) throw new Error(`LOCAL_CONFIG_MISSING_${key}`);
    const raw = line.slice(key.length + 1);
    try { result[key] = JSON.parse(raw); }
    catch { throw new Error(`LOCAL_CONFIG_INVALID_${key}`); }
  }
  return result;
}

function maskPhone(phone) {
  return `${phone.slice(0, 4)}••••${phone.slice(-3)}`;
}

function loopback(address = '') {
  return address === '::1' || address === '127.0.0.1' || address.startsWith('::ffff:127.');
}

function mimeType(path) {
  return ({ '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml' })[extname(path)] || 'application/octet-stream';
}

function sendJson(response, status, value) {
  response.writeHead(status, { 'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store', 'x-content-type-options': 'nosniff' });
  response.end(JSON.stringify(value));
}

function readBody(request) {
  return new Promise((resolveBody, reject) => {
    let size = 0;
    const chunks = [];
    request.on('data', (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        reject(new Error('BODY_TOO_LARGE'));
        request.destroy();
        return;
      }
      chunks.push(chunk);
    });
    request.on('end', () => resolveBody(Buffer.concat(chunks).toString('utf8')));
    request.on('error', reject);
  });
}

const config = parseSdkconfig(configPath);
if (!config.CONFIG_MSGFLOW_MQTT_USERNAME || !config.CONFIG_MSGFLOW_MQTT_PASSWORD) {
  throw new Error('LOCAL_MQTT_CREDENTIALS_MISSING');
}
if (!process.env.MSGFLOW_TEST_DESTINATION) {
  throw new Error('Set MSGFLOW_TEST_DESTINATION locally before starting the one-shot test panel.');
}
const destination = normalizeIranianMobile(process.env.MSGFLOW_TEST_DESTINATION.trim());

const mqtt = new MqttWssClient({
  uri: config.CONFIG_MSGFLOW_MQTT_BROKER_URI,
  username: config.CONFIG_MSGFLOW_MQTT_USERNAME,
  password: config.CONFIG_MSGFLOW_MQTT_PASSWORD,
  clientId: `smsrelay-panel-${randomUUID()}`,
});

mqtt.on('message', (topic, bytes) => {
  if (topic !== resultTopic || !activeJobId) return;
  let event;
  try { event = JSON.parse(bytes.toString('utf8')); }
  catch { return; }
  if (event.command_id !== activeJobId || typeof event.status !== 'string') return;
  const job = jobs.get(activeJobId);
  if (!job) return;
  job.deviceStatus = event.status;
  job.receiptVerified = false;
  job.updatedAt = new Date().toISOString();
  if (event.status === 'MODEM_ACCEPTED') job.status = 'modem_accepted';
  else if (event.status === 'MODEM_REJECTED') job.status = 'modem_rejected';
  else if (event.status === 'OUTCOME_UNKNOWN') job.status = 'outcome_unknown';
  else if (event.status === 'NOT_SUBMITTED') job.status = 'not_submitted';
  else if (event.status === 'DUPLICATE_REFUSED') job.status = 'duplicate_refused';
  else job.status = 'device_error';
});
mqtt.on('close', () => {
  mqttReady = false;
  if (activeJobId) {
    const job = jobs.get(activeJobId);
    if (job && ['queued', 'broker_accepted', 'waiting_device'].includes(job.status)) {
      job.status = 'outcome_unknown';
      job.updatedAt = new Date().toISOString();
    }
  }
});
mqtt.on('error', () => { mqttReady = false; });

const server = createServer(async (request, response) => {
  if (!loopback(request.socket.remoteAddress)) {
    sendJson(response, 403, { error: 'LOCAL_ONLY' });
    return;
  }
  const host = request.headers.host;
  if (host !== 'localhost:4173' && host !== '127.0.0.1:4173') {
    sendJson(response, 403, { error: 'HOST_NOT_ALLOWED' });
    return;
  }
  const origin = request.headers.origin;
  if (origin && origin !== `http://${host}`) {
    sendJson(response, 403, { error: 'ORIGIN_NOT_ALLOWED' });
    return;
  }

  const url = new URL(request.url, `http://${host}`);
  if (request.method === 'GET' && url.pathname === '/api/test-config') {
    sendJson(response, 200, {
      destination: maskPhone(destination),
      message: fixedMessage,
      mode: 'one-shot-staging-test',
      brokerConnected: mqttReady,
      sendAvailable: mqttReady && !oneShotUsed,
    });
    return;
  }
  if (request.method === 'POST' && url.pathname === '/api/test-sms') {
    if (!request.headers['content-type']?.startsWith('application/json')) {
      sendJson(response, 415, { error: 'JSON_REQUIRED' });
      return;
    }
    let body;
    try { body = JSON.parse(await readBody(request)); }
    catch (error) {
      sendJson(response, error.message === 'BODY_TOO_LARGE' ? 413 : 400,
        { error: error.message === 'BODY_TOO_LARGE' ? 'BODY_TOO_LARGE' : 'INVALID_JSON' });
      return;
    }
    if (body?.confirm !== true) {
      sendJson(response, 400, { error: 'EXPLICIT_CONFIRMATION_REQUIRED' });
      return;
    }
    if (oneShotUsed) {
      sendJson(response, 409, { error: 'ONE_SHOT_ALREADY_USED' });
      return;
    }
    if (!mqttReady) {
      sendJson(response, 503, { error: 'BROKER_NOT_CONNECTED' });
      return;
    }
    oneShotUsed = true;
    const id = randomUUID();
    activeJobId = id;
    const job = { id, status: 'queued', destination: maskPhone(destination),
      createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
      receiptVerified: false };
    jobs.set(id, job);
    try {
      const command = JSON.stringify({ command_id: id, type: 'sms.test.send', version: 1 });
      await mqtt.publishQos1(commandTopic, command);
      job.status = 'broker_accepted';
      job.updatedAt = new Date().toISOString();
      sendJson(response, 202, { id, status: job.status });
      const timer = setTimeout(() => {
        if (['broker_accepted', 'waiting_device'].includes(job.status)) {
          job.status = 'outcome_unknown';
          job.updatedAt = new Date().toISOString();
        }
      }, 120000);
      timer.unref();
    } catch {
      job.status = 'outcome_unknown';
      job.updatedAt = new Date().toISOString();
      sendJson(response, 202, { id, status: job.status });
    }
    return;
  }
  const statusMatch = request.method === 'GET' && url.pathname.match(/^\/api\/test-sms\/([0-9a-f-]{36})$/i);
  if (statusMatch) {
    const job = jobs.get(statusMatch[1]);
    if (!job) { sendJson(response, 404, { error: 'JOB_NOT_FOUND' }); return; }
    sendJson(response, 200, job);
    return;
  }

  if (request.method !== 'GET' && request.method !== 'HEAD') {
    sendJson(response, 405, { error: 'METHOD_NOT_ALLOWED' });
    return;
  }
  const requested = url.pathname === '/' ? '/index.html' : url.pathname;
  const file = resolve(webRoot, `.${decodeURIComponent(requested)}`);
  if (!file.startsWith(`${webRoot}${sep}`)) { response.writeHead(404).end(); return; }
  try {
    response.writeHead(200, { 'content-type': mimeType(file), 'x-content-type-options': 'nosniff' });
    if (request.method === 'HEAD') response.end();
    else createReadStream(file).pipe(response);
  } catch { response.writeHead(404).end(); }
});

async function start() {
  await mqtt.connect();
  await mqtt.subscribe(resultTopic);
  mqttReady = true;
  server.listen(4173, '127.0.0.1', () => {
    console.log(`test_panel=http://localhost:4173/app.html#send`);
    console.log(`mqtt=connected transport=wss credentials=redacted destination=${maskPhone(destination)}`);
    console.log('mode=one_shot test_only local_bind=127.0.0.1 automatic_sms=false');
  });
}

function shutdown() {
  mqtt.close();
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(1), 2000).unref();
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

if (resolve(process.argv[1] || '') === fileURLToPath(import.meta.url)) {
  start().catch((error) => {
    console.error(`test_panel_start_failed=${error.message}`);
    mqtt.close();
    process.exitCode = 1;
  });
}
