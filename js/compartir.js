globalThis.Compartir = (() => {
  'use strict';
  const available = document.documentElement.hasAttribute('data-server');
  const php = document.documentElement.dataset.server === 'php';
  const page = new URL(php ? 'index.php' : 'amigo-secreto.html', location.href);

  function sameServer(hosted) {
    if (!available || hosted.origin !== location.origin) return false;
    // Los primeros sorteos del servidor Node se publicaban en la raíz del dominio.
    return (hosted.path ?? '/amigo-secreto.html') === page.pathname;
  }

  function base(value) {
    try {
      const url = new URL(value.trim() || location.href);
      if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) return '';
      url.hash = '';
      return url.href;
    } catch {
      return '';
    }
  }

  function payload(event, person) {
    const recipient = event.result[person];
    return {
      g: person, r: recipient, e: event.ev.name, b: event.ev.budget, d: event.ev.date,
      w: event.wishes[event.people.indexOf(recipient)] || ''
    };
  }

  function encode(data) {
    const bytes = new TextEncoder().encode(JSON.stringify(data));
    return btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
  }

  function decode(hash) {
    try {
      let bytes;
      if (/^as(?:[0-9a-f]{2})+$/.test(hash)) {
        // Invitaciones creadas con la versión anterior.
        const key = 'navidad';
        bytes = Uint8Array.from(hash.slice(2).match(/../g), (part, i) =>
          parseInt(part, 16) ^ key.charCodeAt(i % key.length));
      } else if (hash.startsWith('gift-')) {
        const binary = atob(hash.slice(5).replaceAll('-', '+').replaceAll('_', '/'));
        bytes = Uint8Array.from(binary, ch => ch.charCodeAt(0));
      } else return null;
      const data = JSON.parse(new TextDecoder().decode(bytes));
      if (![data.g, data.r, data.e, data.b, data.d, data.w ?? ''].every(s => typeof s === 'string')) return null;
      return data.g && data.r ? data : null;
    } catch {
      return null;
    }
  }

  function link(event, index) {
    if (event.hosted) {
      const { tokens, expires } = event.hosted;
      if (!sameServer(event.hosted) || expires <= Date.now()) return '';
      return page.href + '#id-' + tokens[index];
    }
    const url = base(event.base);
    return url ? url + '#gift-' + encode(payload(event, event.people[index])) : '';
  }

  function drawQR(url) {
    const qr = qrcode(0, 'M');
    qr.addData(url, 'Byte');
    qr.make();
    const size = qr.getModuleCount();
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = (size + 8) * 6;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = 'white';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = 'black';
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        if (qr.isDark(y, x)) ctx.fillRect((x + 4) * 6, (y + 4) * 6, 6, 6);
      }
    }
    return canvas;
  }

  async function api(action, data) {
    if (!available) throw new Error('Este enlace requiere el servidor donde se creó el sorteo.');
    const endpoint = php ? 'api.php?action=' + encodeURIComponent(action) : 'api/' + action;
    let response, value;
    try {
      response = await fetch(new URL(endpoint, page), {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data), cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(15000)
      });
      value = await response.json();
    } catch {
      throw new Error('No se pudo contactar al servidor del sorteo. Comprueba la conexión y la instalación.');
    }
    if (!response.ok) throw new Error(value.error || 'El servidor no pudo completar la operación.');
    return value;
  }

  async function publish(event, key) {
    const items = event.people.map(person => payload(event, person));
    const data = await api('create', { items, key });
    return { ...data, origin: location.origin, path: page.pathname };
  }

  async function manage(event, action) {
    if (!sameServer(event.hosted)) throw new Error('Abre este intercambio en la dirección original del servidor.');
    return api(action, { owner: event.hosted.owner });
  }

  return { available, php, sameServer, base, link, payload, drawQR, decode, publish, manage, api };
})();
