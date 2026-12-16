import test from 'node:test';
import assert from 'node:assert/strict';
import '../js/sorteo.js';
import '../js/storage.js';
import '../js/participantes.js';

test('respeta todas las combinaciones de exclusiones entre cinco personas', () => {
  const names = ['Ana', 'Paz', 'José', 'Mía', '__proto__'];
  const pairs = names.flatMap((name, index) => names.slice(index + 1).map(other => [name, other]));

  // Referencia independiente por enumeración, solo para grupos pequeños.
  function possible(exclusions, chosen = []) {
    if (chosen.length === names.length) return true;
    const giver = names[chosen.length];
    return names.some(recipient => giver !== recipient && !chosen.includes(recipient) &&
      !exclusions.some(pair => pair.includes(giver) && pair.includes(recipient)) &&
      possible(exclusions, [...chosen, recipient]));
  }

  for (let mask = 0; mask < 2 ** pairs.length; mask++) {
    const ex = pairs.filter((pair, i) => (mask & (1 << i)) !== 0);
    const expected = possible(ex);
    for (const random of [false, true]) {
      const result = Sorteo.match(names, ex, random);
      assert.equal(!!result, expected);
      if (result) assert.ok(Sorteo.valid(names, ex, result));
    }
  }
});

test('agrega nombres únicos, conserva las comillas del CSV y elimina datos asociados', () => {
  const event = Archivo.create();
  const rows = Participantes.csv('"Paz, A";"Libro ""El viaje"""\r\nAna;Chocolates\r\nana;Otro\r\n');
  const added = Participantes.add(event, rows);
  assert.equal(added.added, 2);
  assert.deepEqual(added.duplicates, ['ana']);
  assert.equal(event.wishes[0], 'Libro "El viaje"');
  event.ex.push([...event.people]);
  assert.equal(Sorteo.match(event.people, event.ex), null);
  Participantes.remove(event, 0);
  assert.deepEqual(event.wishes, ['Chocolates']);
  assert.deepEqual(event.status, ['pending']);
  assert.deepEqual(event.ex, []);
});

test('migra un sorteo antiguo y valida el respaldo antes de restaurarlo', () => {
  const old = {
    ev: { name: 'Navidad', date: '', budget: '' },
    people: ['Ana', 'Pedro', 'Juan'], ex: [], seen: ['Ana'],
    result: { Ana: 'Pedro', Pedro: 'Juan', Juan: 'Ana' }
  };
  const [event] = Archivo.restore(JSON.stringify(old));
  assert.equal(event.step, 3);
  assert.equal(event.status[0], 'unknown');
  const backup = { version: 2, active: event.id, events: [event] };
  assert.deepEqual(Archivo.restore(JSON.stringify(backup)), [event]);
  event.result.Ana = 'Ana';
  assert.throws(() => Archivo.restore(JSON.stringify(backup)));
});
