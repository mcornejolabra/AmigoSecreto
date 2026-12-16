globalThis.Participantes = (() => {
  'use strict';

  // Admite separadores habituales de Excel y comillas dobles escapadas.
  function csv(text) {
    const rows = [];
    let row = [], value = '', quoted = false;
    const first = text.split(/\r?\n/, 1)[0].replace(/"[^"]*"/g, '');
    const delimiter = first.includes(';') ? ';' : first.includes('\t') ? '\t' : ',';
    for (let i = 0; i < text.length; i++) {
      const char = text[i];
      if (char === '"') {
        if (quoted && text[i + 1] === '"') {
          value += '"';
          i++;
        } else quoted = !quoted;
      } else if (!quoted && (char === delimiter || char === '\n' || char === '\r')) {
        row.push(value);
        value = '';
        if (char !== delimiter) {
          rows.push(row);
          row = [];
          if (char === '\r' && text[i + 1] === '\n') i++;
        }
      } else value += char;
    }
    if (quoted) throw new Error('Hay comillas sin cerrar en el CSV.');
    rows.push([...row, value]);
    return rows;
  }

  async function read(file) {
    if (file.size > 2 * 1024 * 1024) throw new Error('El archivo debe pesar menos de 2 MB.');
    let rows;
    if (/\.xlsx$/i.test(file.name)) {
      rows = await readXlsxFile(file);
    } else if (/\.csv$/i.test(file.name)) {
      rows = csv((await file.text()).replace(/^\uFEFF/, ''));
    } else throw new Error('Elige un archivo CSV o un libro de Excel (.xlsx).');
    const entries = rows.map(([name, wish]) => [String(name ?? '').trim(), String(wish ?? '').trim()])
      .filter(([name]) => name);
    if (/^(nombre|nombres|participantes?|name)$/i.test(entries[0]?.[0])) entries.shift();
    if (!entries.length) throw new Error('No encontramos nombres en la primera columna.');
    return entries;
  }

  function add(event, entries) {
    const known = new Set(event.people.map(name => name.toLowerCase()));
    const duplicates = [], fresh = [];
    for (const [name, wish = ''] of entries) {
      if (!name) continue;
      if (name.length > 100 || wish.length > 400) {
        throw new Error('Usa hasta 100 caracteres por nombre y 400 por lista de deseos.');
      }
      if (known.has(name.toLowerCase())) duplicates.push(name);
      else {
        known.add(name.toLowerCase());
        fresh.push([name, wish]);
      }
    }
    if (known.size > Archivo.maxPeople) throw new Error('Cada sorteo admite hasta ' + Archivo.maxPeople + ' personas.');
    for (const [name, wish] of fresh) {
      event.people.push(name);
      event.wishes.push(wish);
      event.status.push('pending');
    }
    return { duplicates, added: fresh.length };
  }

  function remove(event, index) {
    const [name] = event.people.splice(index, 1);
    event.wishes.splice(index, 1);
    event.status.splice(index, 1);
    event.ex = event.ex.filter(pair => !pair.includes(name));
  }
  return { add, remove, read, csv };
})();
