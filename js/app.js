(() => {
  'use strict';
  const { $, clone } = UI;
  window.addEventListener('hashchange', () => location.reload());
  if (location.hash.length > 1) {
    Resultados.personal(location.hash.slice(1));
    return;
  }

  let book, event, writable = true, ready = false;
  const steps = ['event', 'participants', 'drawCard', 'postDraw'];
  const heroText = $('heroNote').textContent;

  function warning(message) {
    $('storageWarning').textContent = message;
    $('storageWarning').hidden = false;
    $('saved').textContent = 'Cambios sin guardar. Exporta una copia desde Mis sorteos.';
  }

  try {
    book = Archivo.load();
  } catch {
    writable = false;
    const fresh = Archivo.create();
    book = { version: 2, events: [fresh], active: fresh.id };
    warning('No pudimos abrir los datos locales. Se conservaron sin cambios. Esta sesión funciona en memoria.');
  }

  function save() {
    if (!writable) return;
    try {
      Archivo.save(book);
      $('storageWarning').hidden = true;
      $('saved').textContent = 'Guardado en este navegador';
    } catch {
      warning('No se pudo guardar el sorteo en el navegador.');
    }
  }

  function countdown() {
    $('heroNote').textContent = UI.countdown(event.ev.date) || heroText;
  }

  function renderSteps() {
    steps.forEach((name, i) => { $(name).hidden = i !== event.step; });
    document.querySelectorAll('[data-step]').forEach(button => {
      const step = Number(button.dataset.step);
      if (step === event.step) button.setAttribute('aria-current', 'step');
      else button.removeAttribute('aria-current');
      button.classList.toggle('done', step < event.step);
      button.disabled = (step === 3 && !event.result) || (step === 2 && !ready);
    });
    $('drawBtn').disabled = !ready;
  }

  function renderReview() {
    const { ev, people, ex } = event;
    $('reviewName').textContent = ev.name || 'Amigo Secreto';
    $('reviewMeta').textContent = UI.details({ b: ev.budget, d: ev.date });
    $('reviewPeople').textContent = people.join(' · ');
    $('reviewEx').textContent = ex.length ? 'Exclusiones entre ' + ex.map(pair => pair.join(' y ')).join(', ') : '';
    $('summary').textContent = people.length + ' participantes. Cada persona dará y recibirá un regalo.';
    $('privateOption').hidden = !Compartir.available;
    $('keyField').hidden = !$('useServer').checked;
    $('modeHint').textContent = $('useServer').checked
      ? 'Cada enlace tendrá un identificador aleatorio. Cualquier persona que lo reciba podrá abrirlo.'
      : 'El sorteo se guarda en este navegador. Cada enlace contiene un resultado codificado y seguirá funcionando si repites el sorteo.';
  }

  function go(step, focus = true) {
    if (event.result && step !== 3) return unlock(step);
    if (step === 3 && !event.result) return;
    if (step === 2 && !ready) step = 1;
    event.step = step;
    if (step === 1) renderParticipants();
    if (step === 2) renderReview();
    if (step === 3) Resultados.render(event, save);
    renderSteps();
    save();
    if (focus) {
      $(steps[step]).querySelector('h2').focus({ preventScroll: true });
      $('steps').scrollIntoView({ block: 'nearest' });
    }
  }

  function activate(next) {
    event = next;
    book.active = event.id;
    $('evName').value = event.ev.name;
    $('evBudget').value = event.ev.budget;
    $('evDate').value = event.ev.date;
    $('nameIn').value = '';
    $('useServer').checked = false;
    $('publishKey').value = '';
    $('exclusions').open = !!event.ex.length;
    $('privateOption').open = false;
    $('people').replaceChildren();
    countdown();
    renderParticipants();
    go(event.step, false);
  }

  for (const key of ['name', 'budget', 'date']) {
    const field = $('ev' + key[0].toUpperCase() + key.slice(1));
    field.oninput = () => {
      if (event.result) return;
      event.ev[key] = field.value;
      countdown();
      save();
    };
  }
  document.querySelectorAll('[data-step]').forEach(button => {
    button.onclick = () => go(Number(button.dataset.step));
  });
  $('eventForm').onsubmit = e => { e.preventDefault(); go(1); };
  $('useServer').onchange = renderReview;

  function wishes(index) {
    const area = document.createElement('textarea');
    area.maxLength = 400;
    area.value = event.wishes[index];
    area.placeholder = 'Ej. Una novela, café en grano o una planta';
    area.setAttribute('aria-label', 'Ideas de regalo');
    UI.dialog('Deseos de ' + event.people[index], 'Solo se incluyen en el papelito de quien le regala.', {
      yes: 'Guardar', cancel: 'Cancelar', extra: area,
      action() {
        event.wishes[index] = area.value.trim();
        renderParticipants();
        save();
      }
    });
  }

  function renderParticipants() {
    const { people, ex } = event;
    $('count').textContent = people.length ? '(' + people.length + ')' : '';
    $('chips').replaceChildren(...people.map((name, index) => {
      const item = clone('participantTemplate');
      item.querySelector('.avatar').textContent = Array.from(name)[0].toUpperCase();
      item.querySelector('b').textContent = name;
      const remove = item.querySelector('[data-del]');
      remove.setAttribute('aria-label', 'Quitar a ' + name);
      remove.onclick = () => {
        Participantes.remove(event, index);
        renderParticipants();
        save();
      };
      const wish = item.querySelector('[data-wish]');
      wish.setAttribute('aria-label', 'Deseos de ' + name);
      wish.classList.toggle('filled', !!event.wishes[index]);
      if (event.wishes[index]) wish.querySelector('span').textContent = 'Editar deseos';
      wish.onclick = () => wishes(index);
      return item;
    }));
    for (const select of [$('exA'), $('exB')]) {
      select.replaceChildren(new Option('Elegir…', ''), ...people.map(name => new Option(name, name)));
    }
    $('exCount').textContent = ex.length ? '(' + ex.length + ')' : '(opcional)';
    $('exList').replaceChildren(...ex.map(([a, b], index) => {
      const item = clone('exclusionTemplate');
      item.querySelector('span').textContent = a + ' ↔ ' + b;
      item.querySelector('button').onclick = () => {
        ex.splice(index, 1);
        renderParticipants();
        save();
      };
      return item;
    }));
    ready = !!Sorteo.match(people, ex);
    $('drawErr').hidden = ready || people.length < 3;
    $('drawErr').textContent = 'Con estas exclusiones no todos pueden recibir un regalo. Quita una pareja o agrega participantes.';
    renderSteps();
  }

  function add(entries) {
    const { duplicates, added } = Participantes.add(event, entries);
    if (added) {
      renderParticipants();
      save();
    }
    if (duplicates.length) UI.dialog('Nombres repetidos', 'Se omitieron los nombres que ya estaban en la lista. Usa una inicial o un apellido para distinguirlos.\n' + duplicates.join(', '));
    else if (added) UI.toast(added === 1 ? 'Participante agregado' : added + ' participantes agregados');
  }

  $('addForm').onsubmit = e => {
    e.preventDefault();
    if (event.result) return;
    try {
      add($('nameIn').value.split(/[,;\n]/).map(value => [value.trim()]));
      $('nameIn').value = '';
      $('nameIn').focus();
    } catch (error) { UI.error(error); }
  };

  $('importBtn').onclick = () => $('importFile').click();
  $('importFile').onchange = async e => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file || event.result) return;
    UI.busy('Leyendo participantes…');
    try {
      const entries = await Participantes.read(file);
      UI.confirm('Importar lista', 'Se encontraron ' + entries.length + ' nombres. Se usará la primera columna para los nombres y la segunda para los deseos.\n' +
        entries.slice(0, 4).map(([name, wish]) => [name, wish].filter(Boolean).join(' — ')).join('\n'), 'Agregar a la lista', () => {
        try { add(entries); } catch (error) { UI.error(error); }
      });
    } catch (error) { UI.error(error); }
  };

  $('exForm').onsubmit = e => {
    e.preventDefault();
    if (event.result) return;
    const a = $('exA').value, b = $('exB').value;
    if (!a || !b || a === b) return UI.toast('Elige dos personas diferentes.');
    if (event.ex.some(pair => pair.includes(a) && pair.includes(b))) return UI.toast('Esa pareja ya está excluida.');
    event.ex.push([a, b]);
    renderParticipants();
    save();
  };

  async function draw() {
    const hosted = Compartir.available && $('useServer').checked;
    const key = $('publishKey').value;
    if (hosted && !key) {
      $('privateOption').open = true;
      $('publishKey').focus();
      return UI.toast('Ingresa la clave de publicación del servidor.');
    }
    const result = Sorteo.match(event.people, event.ex, true);
    if (!result) return go(1);
    UI.busy('Mezclando los papelitos…');
    try {
      const remote = hosted ? await Compartir.publish({ ...event, result }, key) : null;
      if (!UI.reduced()) await new Promise(resolve => setTimeout(resolve, 920));
      event.result = result;
      event.hosted = remote;
      event.status = event.people.map(() => 'pending');
      $('publishKey').value = '';
      UI.close();
      go(3);
      UI.celebrate();
    } catch (error) { UI.error(error); }
  }
  $('drawBtn').onclick = draw;

  function unlock(step, redraw = false) {
    const hosted = !!event.hosted;
    const message = hosted
      ? 'Se revocarán los enlaces publicados y se borrará este resultado. Para publicar otro sorteo tendrás que ingresar tu clave.'
      : 'Se borrará este resultado. Los enlaces que ya compartiste seguirán mostrando el sorteo anterior.';
    UI.confirm(redraw ? '¿Volver a sortear?' : '¿Editar el sorteo?', message, redraw ? 'Volver a sortear' : 'Sí, editar', async () => {
      if (hosted) {
        UI.busy('Revocando los enlaces…');
        try { await Compartir.manage(event, 'revoke'); }
        catch (error) { return UI.error(error); }
        UI.close();
      }
      event.hosted = null;
      event.result = null;
      event.status = event.people.map(() => 'pending');
      $('people').replaceChildren();
      $('useServer').checked = hosted;
      $('privateOption').open = hosted;
      go(step);
      if (redraw && !hosted) draw();
    });
  }
  $('edit').onclick = () => unlock(1);
  $('redraw').onclick = () => unlock(2, true);

  function selectEvent(item) {
    UI.close();
    activate(item);
  }

  function deleteEvent(item) {
    const revoke = item.hosted && item.hosted.origin === location.origin && Compartir.available;
    const message = revoke
      ? 'También se revocarán los enlaces del servidor.'
      : 'Se eliminará la copia local. Los enlaces compartidos seguirán funcionando.';
    UI.confirm('¿Eliminar ' + (item.ev.name || 'este sorteo') + '?', message, 'Eliminar sorteo', async () => {
      if (revoke) {
        UI.busy('Revocando enlaces…');
        try { await Compartir.manage(item, 'revoke'); }
        catch (error) { return UI.error(error); }
        UI.close();
      }
      book.events = book.events.filter(other => other !== item);
      if (!book.events.length) book.events.push(Archivo.create());
      activate(item === event ? book.events[0] : event);
    });
  }

  $('eventsBtn').onclick = () => {
    const content = clone('eventsTemplate');
    for (const [index, item] of book.events.entries()) {
      const row = clone('eventItem');
      const select = row.querySelector('.event-select');
      const name = item.ev.name || 'Sorteo ' + (index + 1);
      if (item === event) select.setAttribute('aria-current', 'true');
      select.querySelector('b').textContent = name;
      select.querySelector('small').textContent = item.people.length + ' participantes · ' + (item.result ? 'Sorteado' : 'En preparación');
      select.onclick = () => selectEvent(item);
      const remove = row.querySelector('[data-delete]');
      remove.setAttribute('aria-label', 'Eliminar ' + name);
      remove.onclick = () => deleteEvent(item);
      content.querySelector('#eventList').append(row);
    }
    content.querySelector('#newEvent').onclick = () => {
      const fresh = Archivo.create();
      book.events.push(fresh);
      selectEvent(fresh);
    };
    content.querySelector('#backup').onclick = () => Archivo.backup(book);
    content.querySelector('#restore').onclick = () => $('backupFile').click();
    UI.show('Mis sorteos', content);
  };

  $('backupFile').onchange = async e => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    try {
      const incoming = Archivo.restore(await file.text());
      const copies = incoming.filter(item => !item.hosted || !book.events.some(old => old.hosted?.owner === item.hosted.owner));
      if (!copies.length) return UI.dialog('Sorteos ya guardados', 'Estos sorteos del servidor ya existen en este navegador.');
      UI.confirm('Restaurar respaldo', 'Se agregarán ' + copies.length + ' sorteos sin sustituir los actuales. Los sorteos del servidor ya guardados se omiten.', 'Restaurar', () => {
        for (const item of copies) {
          if (book.events.some(other => other.id === item.id)) {
            item.id = Archivo.id();
            item.ev.name = (item.ev.name || 'Sorteo') + ' (copia)';
          }
          book.events.push(item);
        }
        selectEvent(copies[0]);
      });
    } catch {
      UI.dialog('Respaldo inválido', 'Selecciona un archivo JSON exportado desde Amigo Secreto. Tus sorteos actuales se conservaron.');
    }
  };

  $('organizer').hidden = false;
  $('eventsBtn').hidden = false;
  activate(book.events.find(item => item.id === book.active));
  setInterval(countdown, 60000);
})();
