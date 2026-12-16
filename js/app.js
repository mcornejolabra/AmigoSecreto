(() => {
  'use strict';

  const $ = id => document.getElementById(id);
  const cloneTemplate = id => $(id).content.cloneNode(true);
  const storageKey = 'amigoSecreto.v1';
  const linkKey = 'navidad';

  // Enlaces personales. Se conserva el formato UTF-8 + XOR + hexadecimal.
  function encodeLink(data) {
    const bytes = new TextEncoder().encode(JSON.stringify(data));
    return 'as' + Array.from(bytes, (byte, i) => {
      const value = byte ^ linkKey.charCodeAt(i % linkKey.length);
      return value.toString(16).padStart(2, '0');
    }).join('');
  }

  function decodeLink(hash) {
    if (!/^as([0-9a-f]{2})+$/.test(hash)) return null;

    try {
      const hex = hash.slice(2);
      const bytes = new Uint8Array(hex.length / 2);
      for (let i = 0; i < bytes.length; i++) {
        const value = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
        bytes[i] = value ^ linkKey.charCodeAt(i % linkKey.length);
      }
      return JSON.parse(new TextDecoder().decode(bytes));
    } catch {
      return null;
    }
  }

  function eventDetails(name, budget, date) {
    const details = [];
    if (name) details.push(name);
    if (budget) details.push('Presupuesto: ' + budget);
    if (date) {
      const [year, month, day] = date.split('-').map(Number);
      const formatted = new Date(year, month - 1, day).toLocaleDateString('es-CL', {
        weekday: 'long', day: 'numeric', month: 'long'
      });
      details.push('Entrega: ' + formatted);
    }
    return details;
  }

  function createPaper(recipient) {
    const paper = cloneTemplate('paperTemplate');
    paper.querySelector('.who').textContent = recipient;
    return paper;
  }

  function showPersonalLink(token) {
    document.querySelector('.wrap').hidden = true;
    $('reveal').hidden = false;
    $('revealTitle').textContent = `Hola, ${token.g}`;
    const info = $('revealInfo');
    info.textContent = eventDetails(token.e, token.b, token.d).join(' · ');
    info.hidden = !info.textContent;

    $('openSlip').addEventListener('click', () => {
      $('revealTitle').textContent = `${token.g}, le regalas a…`;
      $('closedSlip').replaceWith(createPaper(token.r));
      info.classList.remove('reveal-info');
      $('revealNote').hidden = false;
    });
  }

  const token = decodeLink(location.hash.slice(1));
  if (token) {
    showPersonalLink(token);
    return;
  }

  // Datos del organizador guardados en este navegador.
  const state = {
    ev: { name: '', budget: '', date: '' },
    people: [],
    ex: [],
    result: null,
    seen: []
  };

  try {
    const saved = localStorage.getItem(storageKey);
    if (saved) Object.assign(state, JSON.parse(saved));
  } catch {
    // Se puede iniciar un sorteo aunque el navegador no permita leer los datos.
  }

  function save() {
    try {
      localStorage.setItem(storageKey, JSON.stringify(state));
    } catch {
      // Si el almacenamiento está bloqueado, los datos quedan en memoria.
    }
  }

  function invalidate() {
    state.result = null;
    state.seen = [];
  }

  function baseUrl() {
    const url = (state.base || '').trim();
    if (url) return url.split('#')[0];
    return /^https?:/.test(location.href) ? location.href.split('#')[0] : '';
  }

  function linkFor(person) {
    const { name, budget, date } = state.ev;
    return baseUrl() + '#' + encodeLink({
      g: person, r: state.result[person], e: name, b: budget, d: date
    });
  }

  // Listas de participantes, exclusiones y resultados.
  function renderParticipants() {
    const count = state.people.length;
    $('count').textContent = count ? `(${count})` : '';
    $('noPeople').hidden = count > 0;

    $('chips').replaceChildren(...state.people.map((person, index) => {
      const chip = cloneTemplate('participantTemplate');
      const button = chip.querySelector('button');
      button.before(person);
      button.dataset.del = index;
      button.setAttribute('aria-label', `Quitar ${person}`);
      return chip;
    }));

    for (const select of [$('exA'), $('exB')]) {
      select.replaceChildren(new Option('Elegir…', ''), ...state.people.map(name => new Option(name, name)));
    }

    $('exList').replaceChildren(...state.ex.map(([a, b], index) => {
      const exclusion = cloneTemplate('exclusionTemplate');
      exclusion.querySelector('b').textContent = `${a} ↔ ${b}`;
      exclusion.querySelector('button').dataset.ex = index;
      return exclusion;
    }));
  }

  function renderResults() {
    const eventName = state.ev.name;
    const subject = 'Tu amigo secreto' + (eventName ? ' – ' + eventName : '');
    $('people').replaceChildren(...state.people.map((person, index) => {
      const row = cloneTemplate('personTemplate');
      const message = `Hola ${person}! 🎁 Este es tu link del amigo secreto${eventName ? ' (' + eventName + ')' : ''}. Ábrelo cuando nadie esté mirando: ${linkFor(person)}`;
      const body = encodeURIComponent(message);
      row.querySelector('b').prepend(person);
      row.querySelector('small').textContent = state.seen.includes(person) ? 'Link copiado' : 'Sin enviar';
      row.querySelector('[data-copy]').dataset.copy = index;
      row.querySelector('[data-p]').dataset.p = index;
      row.querySelector('a.wa').href = `https://wa.me/?text=${body}`;
      row.querySelector('a.sec').href = `mailto:?subject=${encodeURIComponent(subject)}&body=${body}`;
      row.querySelectorAll('[data-sent]').forEach(link => { link.dataset.sent = index; });
      return row;
    }));
  }

  function renderMeta() {
    const { name, budget, date } = state.ev;
    $('meta').replaceChildren(...eventDetails(name, budget, date).map(text => {
      const span = document.createElement('span');
      span.textContent = text;
      return span;
    }));
  }

  function render() {
    renderParticipants();
    const ready = state.people.length >= 3;
    $('drawBtn').disabled = !ready;
    $('drawHint').textContent = ready
      ? 'Nadie puede tocarse a sí mismo ni a sus exclusiones.'
      : 'Agrega al menos 3 participantes para sortear.';
    $('preDraw').hidden = !!state.result;
    $('postDraw').hidden = !state.result;
    if (state.result) renderResults();
    renderMeta();
    save();
  }

  // Edición del intercambio.
  for (const key of ['name', 'budget', 'date']) {
    const input = $('ev' + key[0].toUpperCase() + key.slice(1));
    input.value = state.ev[key] || '';
    input.addEventListener('input', () => {
      state.ev[key] = input.value;
      renderMeta();
      if (state.result) renderResults();
      save();
    });
  }

  $('addForm').addEventListener('submit', event => {
    event.preventDefault();
    const names = $('nameIn').value.split(/[,;\n]/).map(name => name.trim()).filter(Boolean);
    const duplicates = [];
    for (const name of names) {
      if (state.people.some(person => person.toLowerCase() === name.toLowerCase())) {
        duplicates.push(name);
      } else {
        state.people.push(name);
      }
    }
    $('nameIn').value = '';
    $('nameIn').focus();
    if (names.length > duplicates.length) invalidate();
    render();
    if (duplicates.length) {
      showMessage('Nombre repetido', `${duplicates.join(', ')} ya está en la lista. Usa apellido o inicial para diferenciar.`);
    }
  });

  $('chips').addEventListener('click', event => {
    const button = event.target.closest('[data-del]');
    if (!button) return;
    const [name] = state.people.splice(Number(button.dataset.del), 1);
    state.ex = state.ex.filter(pair => !pair.includes(name));
    invalidate();
    render();
  });

  $('exAdd').addEventListener('click', () => {
    const a = $('exA').value;
    const b = $('exB').value;
    if (!a || !b || a === b) return;
    if (!state.ex.some(pair => pair.includes(a) && pair.includes(b))) state.ex.push([a, b]);
    invalidate();
    render();
  });

  $('exList').addEventListener('click', event => {
    const button = event.target.closest('[data-ex]');
    if (!button) return;
    state.ex.splice(Number(button.dataset.ex), 1);
    invalidate();
    render();
  });

  // Sorteo con retroceso sobre un orden aleatorio.
  function shuffle(list) {
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [list[i], list[j]] = [list[j], list[i]];
    }
    return list;
  }

  function blocked(a, b) {
    return a === b || state.ex.some(pair => pair.includes(a) && pair.includes(b));
  }

  function draw() {
    const givers = shuffle([...state.people]);
    const used = new Set();
    const result = Object.create(null);

    function assign(index) {
      if (index === givers.length) return true;
      const giver = givers[index];
      for (const recipient of shuffle([...state.people])) {
        if (used.has(recipient) || blocked(giver, recipient)) continue;
        used.add(recipient);
        result[giver] = recipient;
        if (assign(index + 1)) return true;
        used.delete(recipient);
        delete result[giver];
      }
      return false;
    }

    return assign(0) ? result : null;
  }

  function doDraw() {
    const result = draw();
    $('drawErr').hidden = !!result;
    if (!result) {
      $('drawErr').textContent = 'No hay forma de sortear con estas exclusiones. Quita alguna e intenta de nuevo.';
      return;
    }
    state.result = result;
    state.seen = [];
    render();
  }

  $('drawBtn').addEventListener('click', doDraw);
  $('redraw').addEventListener('click', () => {
    confirmBox(
      '¿Volver a sortear?',
      'Se perderá el sorteo actual y los links que ya enviaste mostrarán el resultado antiguo.',
      'Sí, sortear de nuevo',
      doDraw
    );
  });
  $('edit').addEventListener('click', () => {
    confirmBox(
      '¿Editar participantes?',
      'El sorteo actual se borrará y habrá que sortear otra vez.',
      'Sí, editar',
      () => {
        invalidate();
        render();
      }
    );
  });

  // Diálogos y consulta del resultado en el mismo dispositivo.
  const modal = $('modal');
  const modalBody = $('mBody');
  let lastFocus = null;

  function openModal(title, content) {
    if (modal.hidden) lastFocus = document.activeElement;
    $('mTitle').textContent = title;
    modalBody.replaceChildren(content);
    modal.hidden = false;
    modalBody.querySelector('button').focus();
  }

  function closeModal() {
    modal.hidden = true;
    $('mTitle').textContent = '';
    modalBody.replaceChildren();
    lastFocus?.focus();
  }

  function showMessage(title, message) {
    const content = cloneTemplate('messageTemplate');
    content.querySelector('p').textContent = message;
    openModal(title, content);
  }

  function confirmBox(title, message, yes, onConfirm, cancel = 'Cancelar') {
    const content = cloneTemplate('confirmTemplate');
    content.querySelector('p').textContent = message;
    content.querySelector('[data-x]').textContent = cancel;
    const confirm = content.querySelector('[data-yes]');
    confirm.textContent = yes;
    confirm.addEventListener('click', () => {
      closeModal();
      onConfirm();
    });
    openModal(title, content);
  }

  modalBody.addEventListener('click', event => {
    if (event.target.closest('[data-x]')) closeModal();
  });

  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !modal.hidden) closeModal();
  });

  function showResult(person) {
    const content = cloneTemplate('resultTemplate');
    content.prepend(createPaper(state.result[person]));
    const hint = content.querySelector('.hint');
    hint.textContent = eventDetails('', state.ev.budget, state.ev.date).join(' · ');
    hint.hidden = !hint.textContent;
    content.querySelector('[data-hide]').addEventListener('click', () => {
      markSent(person);
      closeModal();
      render();
    });
    openModal(`${person}, te tocó regalarle a…`, content);
  }

  function confirmPerson(person) {
    const message = state.seen.includes(person)
      ? `Ya viste tu papelito. Si no eres ${person}, no mires.`
      : 'Asegúrate de que nadie más esté mirando la pantalla.';
    confirmBox(`¿Eres ${person}?`, message, 'Sí, mostrar', () => showResult(person), 'No soy yo');
  }

  // Envío y copiado de enlaces.
  $('baseUrl').value = state.base || baseUrl();
  $('baseUrl').addEventListener('change', () => {
    state.base = $('baseUrl').value;
    render();
  });

  function markSent(person) {
    if (!state.seen.includes(person)) state.seen.push(person);
  }

  async function copy(text, button) {
    try {
      await navigator.clipboard.writeText(text);
      if (button.textContent === '¡Copiado!') return;
      const label = button.textContent;
      button.textContent = '¡Copiado!';
      setTimeout(() => { button.textContent = label; }, 1600);
    } catch {
      const content = cloneTemplate('copyTemplate');
      const textarea = content.querySelector('textarea');
      textarea.value = text;
      openModal('Copia este texto', content);
      textarea.select();
    }
  }

  function missingUrl() {
    $('baseUrl').focus();
    showMessage('Falta la dirección', 'Pega arriba la dirección donde publicaste la página para generar los links.');
  }

  $('people').addEventListener('click', async event => {
    const button = event.target.closest('[data-p], [data-copy], [data-sent]');
    if (!button) return;
    const { p, copy: copyIndex, sent } = button.dataset;
    if (p !== undefined) {
      confirmPerson(state.people[p]);
      return;
    }

    const person = state.people[copyIndex ?? sent];
    const status = button.closest('.prow').querySelector('small');
    if (copyIndex !== undefined) {
      if (!baseUrl()) return missingUrl();
      await copy(linkFor(person), button);
      status.textContent = 'Link copiado';
    } else {
      status.textContent = 'Enviado';
    }
    markSent(person);
    save();
  });

  $('copyAll').addEventListener('click', event => {
    if (!baseUrl()) return missingUrl();
    const links = state.people.map(person => `${person}: ${linkFor(person)}`).join('\n');
    copy(links, event.currentTarget);
  });

  render();
})();
