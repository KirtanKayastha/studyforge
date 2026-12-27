import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createServer } from 'node:net';
import { setTimeout as delay } from 'node:timers/promises';

const socket = createServer().listen(0, '127.0.0.1');
await once(socket, 'listening');
const { port } = socket.address();
await new Promise((resolve, reject) =>
  socket.close((error) => (error ? reject(error) : resolve())),
);
const url = 'http://127.0.0.1:' + port;
const app = spawn(
  process.execPath,
  ['node_modules/next/dist/bin/next', 'start', '--hostname', '127.0.0.1', '--port', String(port)],
  {
    stdio: 'inherit',
    env: { ...process.env, NEXT_TELEMETRY_DISABLED: '1' },
  },
);

let tests;
function stop() {
  tests?.kill();
  app.kill();
}
process.once('SIGINT', stop);
process.once('SIGTERM', stop);
try {
  const deadline = Date.now() + 30_000;
  let ready = false;
  while (app.exitCode === null && Date.now() < deadline) {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(1000) });
      if (response.ok) {
        ready = true;
        break;
      }
    } catch {
      /* Wait for the production server to listen. */
    }
    await delay(250);
  }
  if (!ready) throw new Error('The test server did not start. Run npm run build first.');
  tests = spawn(
    process.execPath,
    ['node_modules/@playwright/test/cli.js', 'test', ...process.argv.slice(2)],
    {
      stdio: 'inherit',
      env: { ...process.env, STUDYFORGE_TEST_URL: url },
    },
  );
  const [exitCode] = await once(tests, 'exit');
  process.exitCode = exitCode ?? 1;
} finally {
  app.kill();
}
