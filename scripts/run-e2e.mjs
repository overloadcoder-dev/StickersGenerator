import { spawn } from 'node:child_process';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const server = spawn(
  process.execPath,
  [
    resolve(root, 'node_modules/vite/bin/vite.js'),
    'preview',
    '--host',
    '127.0.0.1',
    '--port',
    '4173',
  ],
  {
    cwd: root,
    stdio: 'inherit',
  },
);

async function waitForServer() {
  for (let attempt = 0; attempt < 80; attempt += 1) {
    if (server.exitCode !== null)
      throw new Error(`Preview server exited with code ${server.exitCode}.`);
    try {
      const response = await fetch('http://127.0.0.1:4173/');
      if (response.ok) return;
    } catch {
      // The server is still starting.
    }
    await new Promise((resolveDelay) => setTimeout(resolveDelay, 250));
  }
  throw new Error('Preview server did not become ready within 20 seconds.');
}

let testCode;
try {
  await waitForServer();
  const testProcess = spawn(
    process.execPath,
    [resolve(root, 'node_modules/@playwright/test/cli.js'), 'test', ...process.argv.slice(2)],
    {
      cwd: root,
      stdio: 'inherit',
    },
  );
  testCode = await new Promise((resolveCode) =>
    testProcess.once('exit', (code) => resolveCode(code ?? 1)),
  );
} finally {
  server.kill();
}
process.exitCode = testCode;
