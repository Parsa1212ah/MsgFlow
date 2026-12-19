import assert from 'node:assert/strict';
import { createServer } from 'node:net';
import test from 'node:test';
import { scanCard } from '../web/card-scan.mjs';

test('card scanner rejects missing configuration and accepts only clean scanner results', async (t) => {
  const oldHost = process.env.SMSRELAY_CLAMAV_HOST, oldPort = process.env.SMSRELAY_CLAMAV_PORT;
  t.after(() => {
    if (oldHost === undefined) delete process.env.SMSRELAY_CLAMAV_HOST; else process.env.SMSRELAY_CLAMAV_HOST = oldHost;
    if (oldPort === undefined) delete process.env.SMSRELAY_CLAMAV_PORT; else process.env.SMSRELAY_CLAMAV_PORT = oldPort;
  });
  delete process.env.SMSRELAY_CLAMAV_HOST;
  assert.equal(await scanCard(Buffer.from('test')), false);
  let clean = true;
  const server = createServer((socket) => {
    let data = Buffer.alloc(0);
    socket.on('data', (chunk) => {
      data = Buffer.concat([data, chunk]);
      if (data.length >= 17) socket.end(clean ? 'stream: OK\0' : 'stream: FOUND\0');
    });
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => server.close());
  process.env.SMSRELAY_CLAMAV_HOST = '127.0.0.1';
  process.env.SMSRELAY_CLAMAV_PORT = String(server.address().port);
  assert.equal(await scanCard(Buffer.from('test')), true);
  clean = false;
  assert.equal(await scanCard(Buffer.from('test')), false);
});
