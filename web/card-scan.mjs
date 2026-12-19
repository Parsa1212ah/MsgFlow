import { createConnection } from 'node:net';

// ClamAV must be available on the private network before accepting identity images.
export function scanCard(bytes) {
  const host = process.env.SMSRELAY_CLAMAV_HOST;
  const port = Number(process.env.SMSRELAY_CLAMAV_PORT);
  const socketPath = process.env.SMSRELAY_CLAMAV_SOCKET;
  if (!socketPath && (!host || !Number.isInteger(port) || port < 1 || port > 65535)) return Promise.resolve(false);
  return new Promise((resolve) => {
    const socket = createConnection(socketPath ? { path: socketPath } : { host, port });
    let reply = '', done = false;
    const finish = (ok) => { if (done) return; done = true; socket.destroy(); resolve(ok); };
    socket.setTimeout(15000, () => finish(false));
    socket.on('error', () => finish(false));
    socket.on('end', () => finish(reply.includes('stream: OK')));
    socket.on('data', (data) => {
      reply += data.toString('utf8');
      if (reply.length > 1024) finish(false);
      else if (reply.includes('\0')) finish(reply.includes('stream: OK'));
    });
    socket.on('connect', () => {
      socket.write('zINSTREAM\0');
      const length = Buffer.alloc(4); length.writeUInt32BE(bytes.length);
      socket.write(length); socket.write(bytes); socket.write(Buffer.alloc(4));
    });
  });
}
