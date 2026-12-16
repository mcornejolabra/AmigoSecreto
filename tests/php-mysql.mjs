// Prueba de integración para una instalación de prueba de PHP y MySQL.
import assert from 'node:assert/strict';

const base = process.env.AMIGO_TEST_URL;
const key = process.env.AMIGO_TEST_KEY;
assert.ok(base && key, 'Define AMIGO_TEST_URL y AMIGO_TEST_KEY para una instalación de prueba.');

function call(action, data) {
  const url = new URL('api.php', base);
  url.searchParams.set('action', action);
  return fetch(url, {
    method: 'POST', headers: { 'Content-Type': 'application/json; charset=utf-8' },
    body: JSON.stringify(data)
  });
}

const page = await fetch(base);
assert.equal(page.status, 200);
assert.match(await page.text(), /data-server="php"/);
const items = ['José', 'Ana 🦊', 'Mía'].map((g, i, names) => ({
  g, r: names[(i + 1) % names.length], e: 'Navidad 🎁', b: '$20.000', d: '2027-12-24', w: 'Café y té 🍵'
}));
assert.equal((await call('create', { items, key: '' })).status, 403);
assert.equal((await call('create', { items: items.slice(0, 2), key })).status, 400);
assert.equal((await call('create', { items: [...items, items[0]], key })).status, 400);
const response = await call('create', { key, items });
const data = await response.json();
assert.equal(response.status, 201, data.error);
const { owner, tokens, expires } = data;
try {
  assert.equal(tokens.length, items.length);
  assert.equal(new Set([owner, ...tokens]).size, items.length + 1);
  assert.ok(Math.abs(expires - Date.now() - 90 * 86400000) < 60000);
  const status = async () => (await (await call('status', { owner })).json()).viewed;
  assert.equal((await call('status', { owner: tokens[0] })).status, 404);
  assert.equal((await call('open', { token: owner })).status, 404);
  for (const [i, token] of tokens.entries()) {
    const { g, e, b, d } = items[i];
    const preview = await call('preview', { token });
    assert.equal(preview.headers.get('cache-control'), 'no-store');
    assert.deepEqual(await preview.json(), { g, e, b, d });
  }
  assert.deepEqual(await status(), [false, false, false]);
  for (const i of [1, 1, 0]) {
    const { r, w } = items[i];
    assert.deepEqual(await (await call('open', { token: tokens[i] })).json(), { r, w });
  }
  assert.deepEqual(await status(), [true, true, false]);
} finally {
  assert.equal((await call('revoke', { owner })).status, 200);
}
assert.equal((await call('status', { owner })).status, 404);
for (const token of tokens) {
  assert.equal((await call('preview', { token })).status, 404);
  assert.equal((await call('open', { token })).status, 404);
}
console.log('PHP y MySQL verificados. El sorteo de prueba se revocó correctamente.');
