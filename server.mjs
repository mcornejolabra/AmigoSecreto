// Servidor opcional para enlaces revocables. El sitio estático no lo necesita.
import { createServer } from 'node:http';
import { randomBytes } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { mkdirSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, extname } from 'node:path';

const directory = process.env.DATA_DIR || join(homedir(), '.amigo-secreto');
mkdirSync(directory, { recursive: true, mode: 0o700 });
const db = new DatabaseSync(join(directory, 'sorteos.sqlite'));
db.exec(`
  CREATE TABLE IF NOT EXISTS gifts (
    token TEXT PRIMARY KEY,
    owner TEXT NOT NULL,
    position INTEGER NOT NULL,
    data TEXT NOT NULL,
    expires INTEGER NOT NULL,
    viewed INTEGER DEFAULT 0
  );
  CREATE INDEX IF NOT EXISTS by_owner ON gifts(owner, position);
  CREATE INDEX IF NOT EXISTS by_expiry ON gifts(expires);
`);
const newId = () => randomBytes(24).toString('hex');
const publishKey = process.env.PUBLISH_KEY || newId();
const insert = db.prepare('INSERT INTO gifts(token, owner, position, data, expires) VALUES (?, ?, ?, ?, ?)');
const lookup = db.prepare('SELECT data FROM gifts WHERE token = ? AND expires > ?');
const cleanup = () => db.prepare('DELETE FROM gifts WHERE expires <= ?').run(Date.now());
cleanup();
setInterval(cleanup, 3600000).unref();

function send(res, status, data) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(data));
}

function createDraw({ key, items }, res) {
  if (key !== publishKey) return send(res, 403, { error: 'Clave de publicación incorrecta.' });
  if (!Array.isArray(items) || items.length < 3 || items.length > 500 ||
      !items.every(item => item && item.g && item.r && item.g !== item.r &&
        [item.g, item.r, item.e, item.b, item.d, item.w].every(s => typeof s === 'string' && s.length <= 400))) {
    return send(res, 400, { error: 'Datos del sorteo inválidos.' });
  }
  const owner = newId();
  const expires = Date.now() + 90 * 86400000;
  const tokens = items.map(newId);
  db.exec('BEGIN');
  try {
    items.forEach((item, i) => insert.run(tokens[i], owner, i, JSON.stringify(item), expires));
    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
  send(res, 201, { owner, tokens, expires });
}

async function api(action, req, res) {
  if (req.method !== 'POST' || req.headers['content-type'] !== 'application/json') {
    return send(res, 400, { error: 'Solicitud inválida.' });
  }
  const chunks = [];
  let bytes = 0;
  for await (const chunk of req) {
    bytes += chunk.length;
    if (bytes > 2000000) return send(res, 413, { error: 'Datos demasiado grandes.' });
    chunks.push(chunk);
  }
  const data = JSON.parse(Buffer.concat(chunks).toString('utf8'));
  if (action === 'create') return createDraw(data, res);
  const unavailable = () => send(res, 404, { error: 'El enlace no existe, venció o fue revocado.' });
  const { owner, token } = data;

  if (action === 'revoke' || action === 'status') {
    if (typeof owner !== 'string') return unavailable();
    if (action === 'revoke') {
      db.prepare('DELETE FROM gifts WHERE owner = ?').run(owner);
      return send(res, 200, { revoked: true });
    }
    const rows = db.prepare('SELECT viewed FROM gifts WHERE owner = ? AND expires > ? ORDER BY position').all(owner, Date.now());
    return rows.length ? send(res, 200, { viewed: rows.map(row => Boolean(row.viewed)) }) : unavailable();
  }
  if (typeof token !== 'string') return unavailable();
  const row = lookup.get(token, Date.now());
  if (!row) return unavailable();
  const item = JSON.parse(row.data);
  if (action === 'preview') {
    const { g, b, d, e } = item;
    return send(res, 200, { g, b, d, e });
  }
  if (action === 'open') {
    db.prepare('UPDATE gifts SET viewed = 1 WHERE token = ?').run(token);
    return send(res, 200, { r: item.r, w: item.w });
  }
  return unavailable();
}

const types = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.woff2': 'font/woff2'
};

const server = createServer(async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  try {
    const path = new URL(req.url, 'http://localhost').pathname;
    if (path.startsWith('/api/')) return await api(path.slice(5), req, res);
    const file = path === '/' ? '/index.html' : path;
    if (!/^\/(index\.html|amigo-secreto\.html|css\/[\w-]+\.css|js\/(vendor\/)?[\w.-]+\.js|assets\/(images\/[\w-]+\.svg|fonts\/[\w-]+\.woff2))$/.test(file)) {
      return send(res, 404, { error: 'Archivo no encontrado.' });
    }
    let content = readFileSync(new URL('.' + file, import.meta.url));
    if (file === '/amigo-secreto.html') {
      content = content.toString().replace('<html lang="es">', '<html lang="es" data-server>');
    }
    res.writeHead(200, { 'Content-Type': types[extname(file)] });
    res.end(content);
  } catch (error) {
    if (error.code === 'ENOENT') return send(res, 404, { error: 'Archivo no encontrado.' });
    if (error instanceof SyntaxError || error instanceof TypeError) return send(res, 400, { error: 'Solicitud inválida.' });
    send(res, 500, { error: 'No se pudo completar la operación.' });
  }
});

server.listen(Number(process.env.PORT || 3000), process.env.HOST || '127.0.0.1', () => {
  console.log('Amigo Secreto en http://' + server.address().address + ':' + server.address().port);
  if (!process.env.PUBLISH_KEY) console.log('Clave temporal de publicación para esta sesión:', publishKey);
});
