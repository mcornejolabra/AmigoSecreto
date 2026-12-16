import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { once } from 'node:events';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

test('el servidor reserva el destinatario para la apertura y permite revocar los enlaces', { timeout: 10000 }, async t => {
  const directory = await mkdtemp(join(tmpdir(), 'amigo-test-'));
  const server = spawn(process.execPath, [fileURLToPath(new URL('../server.mjs', import.meta.url))], {
    env: { ...process.env, PORT: '0', HOST: '127.0.0.1', DATA_DIR: directory, PUBLISH_KEY: 'test' }
  });
  t.after(async () => {
    if (server.exitCode === null) {
      const exit = once(server, 'exit');
      server.kill();
      await exit;
    }
    await rm(directory, { recursive: true, force: true });
  });
  const [out] = await once(server.stdout, 'data');
  const base = out.toString().match(/http:\/\/127\.0\.0\.1:\d+/)[0];
  const call = (action, data) => fetch(base + '/api/' + action, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data)
  });
  const items = ['Ana', 'José', 'Tania'].map((g, i, list) => ({
    g, r: list[(i + 1) % list.length], e: 'Navidad', b: '', d: '', w: 'Café'
  }));
  assert.equal((await call('create', { items })).status, 403);
  const { owner, tokens } = await (await call('create', { key: 'test', items })).json();
  assert.equal(new Set(tokens).size, 3);
  const token = tokens[0];
  const status = async () => (await (await call('status', { owner })).json()).viewed;
  assert.deepEqual(await (await call('preview', { token })).json(), { g: 'Ana', e: 'Navidad', b: '', d: '' });
  assert.deepEqual(await status(), [false, false, false]);
  assert.deepEqual(await (await call('open', { token })).json(), { r: 'José', w: 'Café' });
  assert.deepEqual(await status(), [true, false, false]);
  assert.equal((await call('revoke', { owner })).status, 200);
  for (const other of tokens) assert.equal((await call('open', { token: other })).status, 404);
});
