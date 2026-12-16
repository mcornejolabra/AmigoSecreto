globalThis.Archivo = (() => {
  'use strict';
  const key = 'amigoSecreto.v2';
  const legacyKey = 'amigoSecreto.v1';
  const statuses = ['pending', 'copied', 'sent', 'viewed', 'unknown'];
  const maxPeople = 500;
  const id = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), byte => byte.toString(16).padStart(2, '0')).join('');

  function create() {
    return {
      id: id(), ev: { name: '', budget: '', date: '' }, people: [], ex: [],
      wishes: [], status: [], result: null, base: '', step: 0, hosted: null
    };
  }

  function check(condition) {
    if (!condition) throw new Error('El respaldo contiene datos incompletos o inválidos.');
  }

  function validate(data, legacy = false) {
    const { ev, people, ex, result } = data;
    check(ev && [ev.name, ev.budget, ev.date].every(value => typeof value === 'string'));
    check(!ev.date || /^\d{4}-\d{2}-\d{2}$/.test(ev.date));
    check(Array.isArray(people) && people.length <= maxPeople);
    check(people.every(p => typeof p === 'string' && p.trim()));
    check(new Set(people.map(name => name.toLowerCase())).size === people.length);
    check(Array.isArray(ex) && ex.every(pair => Array.isArray(pair) && pair.length === 2 &&
      pair[0] !== pair[1] && pair.every(p => people.includes(p))));
    check(result === null || Sorteo.valid(people, ex, result));
    const event = create();
    Object.assign(event, { ev: { name: ev.name, budget: ev.budget, date: ev.date }, people, ex, result });
    event.base = typeof data.base === 'string' ? data.base : '';
    if (legacy) {
      event.step = result ? 3 : people.length ? 1 : 0;
      event.wishes = people.map(() => '');
      // La versión anterior mezclaba copias, envíos y aperturas.
      event.status = people.map(name => data.seen?.includes(name) ? 'unknown' : 'pending');
      return event;
    }
    check(typeof data.id === 'string' && /^[a-f0-9]{32}$/.test(data.id));
    check([0, 1, 2, 3].includes(data.step));
    check(Array.isArray(data.wishes) && data.wishes.length === people.length &&
      data.wishes.every(wish => typeof wish === 'string' && wish.length <= 400));
    check(Array.isArray(data.status) && data.status.length === people.length &&
      data.status.every(status => statuses.includes(status)));
    if (data.hosted) {
      const { owner, tokens, origin, expires, path } = data.hosted;
      check(result && typeof origin === 'string' && Array.isArray(tokens) && tokens.length === people.length);
      check([owner, ...tokens].every(token => typeof token === 'string' && /^[a-f0-9]{48}$/.test(token)));
      check(Number.isSafeInteger(expires));
      event.hosted = { owner, tokens, origin, expires };
      if (path !== undefined) {
        check(typeof path === 'string' && path.startsWith('/'));
        event.hosted.path = path;
      }
    }
    event.id = data.id;
    event.status = data.status;
    event.wishes = data.wishes;
    event.step = result ? 3 : Math.min(data.step, 2);
    return event;
  }

  function parse(data) {
    check(data?.version === 2 && Array.isArray(data.events) && data.events.length > 0);
    const events = data.events.map(event => validate(event));
    check(new Set(events.map(event => event.id)).size === events.length);
    check(events.some(event => event.id === data.active));
    return { version: 2, active: data.active, events };
  }

  function load() {
    const raw = localStorage.getItem(key);
    if (raw) return parse(JSON.parse(raw));
    const old = localStorage.getItem(legacyKey);
    const event = old ? validate(JSON.parse(old), true) : create();
    return { version: 2, active: event.id, events: [event] };
  }

  function backup(data) {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = 'amigo-secreto-' + new Date().toISOString().slice(0, 10) + '.json';
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }

  function restore(text) {
    const data = JSON.parse(text);
    if (data?.people && data.ev) return [validate(data, true)];
    return parse(data).events;
  }

  return { create, id, load, backup, restore, maxPeople, key, save: data => localStorage.setItem(key, JSON.stringify(data)) };
})();
