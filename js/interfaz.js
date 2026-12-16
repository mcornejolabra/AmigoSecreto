globalThis.UI = (() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const clone = id => $(id).content.cloneNode(true);
  const modal = $('modal');
  const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const prefersDark = matchMedia('(prefers-color-scheme: dark)');
  let theme, toastTimer;
  try { theme = localStorage.getItem('amigoSecreto.tema'); } catch { /* Sesión privada. */ }

  function updateTheme() {
    if (theme) document.documentElement.dataset.theme = theme;
    const dark = theme ? theme === 'dark' : prefersDark.matches;
    $('themeBtn').querySelector('use').setAttribute('href', dark ? '#sun' : '#moon');
    $('themeBtn').setAttribute('aria-label', dark ? 'Activar tema claro' : 'Activar tema oscuro');
  }
  $('themeBtn').onclick = () => {
    theme = (theme ? theme === 'dark' : prefersDark.matches) ? 'light' : 'dark';
    try { localStorage.setItem('amigoSecreto.tema', theme); } catch { /* Solo durante esta sesión. */ }
    updateTheme();
  };
  prefersDark.addEventListener('change', updateTheme);
  updateTheme();

  function toast(message) {
    clearTimeout(toastTimer);
    $('toast').textContent = message;
    $('toast').hidden = false;
    toastTimer = setTimeout(() => { $('toast').hidden = true; }, 3200);
  }

  function close() {
    modal.close();
    $('mBody').replaceChildren();
  }

  function show(title, content) {
    $('mTitle').textContent = title;
    $('mBody').replaceChildren(content);
    if (!modal.open) modal.showModal();
    $('mBody').querySelector('textarea, button')?.focus();
  }

  modal.addEventListener('cancel', e => {
    e.preventDefault();
    if (!$('drawing')) close();
  });
  modal.onclick = e => { if (e.target.closest('[data-x]')) close(); };

  function dialog(title, text, { yes = 'Entendido', cancel = '', action, extra } = {}) {
    const fragment = clone('dialogTemplate');
    fragment.querySelector('p').textContent = text;
    const back = fragment.querySelector('[data-x]');
    back.hidden = !cancel;
    back.textContent = cancel;
    const ok = fragment.querySelector('[data-yes]');
    ok.textContent = yes;
    if (extra) fragment.querySelector('.actions').before(extra);
    ok.onclick = () => {
      close();
      action?.();
    };
    show(title, fragment);
    if (extra?.matches('textarea')) extra.focus();
    else if (cancel) back.focus();
    else ok.focus();
  }

  function confirm(title, text, yes, action) {
    dialog(title, text, { yes, cancel: 'Cancelar', action });
  }

  function error(reason) {
    dialog('No se pudo completar', reason.message || 'Inténtalo de nuevo.');
  }

  function busy(title) {
    const img = new Image(84, 84);
    img.id = 'drawing';
    img.alt = '';
    img.src = 'assets/images/gift.svg';
    show(title, img);
  }

  function celebrate() {
    if (reduced()) return;
    const layer = document.createElement('div');
    layer.className = 'confetti';
    layer.setAttribute('aria-hidden', 'true');
    for (let i = 0; i < 56; i++) {
      const piece = document.createElement('i');
      piece.style.setProperty('--x', Math.random() * 100 + '%');
      piece.style.setProperty('--drift', (Math.random() - .5) * 210 + 'px');
      piece.style.setProperty('--delay', Math.random() * .45 + 's');
      layer.append(piece);
    }
    (modal.open ? modal : document.body).append(layer);
    setTimeout(() => layer.remove(), 2600);
  }

  function paper(data) {
    const node = clone('paperTemplate').querySelector('.paper');
    node.querySelector('.who').textContent = data.r;
    if (data.w) {
      const wish = node.querySelector('.wishes');
      wish.textContent = 'Lista de deseos\n' + data.w;
      wish.hidden = false;
    }
    return node;
  }

  function details({ e, b, d }) {
    const parts = [e, b && 'Presupuesto de ' + b];
    if (d) {
      const date = new Date(d + 'T12:00:00');
      if (!Number.isNaN(date.getTime())) parts.push(date.toLocaleDateString('es-CL', { dateStyle: 'long' }));
    }
    return parts.filter(Boolean).join(' · ');
  }

  function countdown(date) {
    if (!date) return '';
    const now = new Date();
    const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
    const days = (Date.parse(date + 'T00:00:00Z') - today) / 86400000;
    if (days === 0) return '¡Hoy es el intercambio!';
    if (days === 1) return '¡Mañana es el intercambio!';
    return days > 0 ? 'Faltan ' + days + ' días para el intercambio.' : '';
  }

  return { $, clone, reduced, toast, close, show, dialog, confirm, error, busy, celebrate, paper, details, countdown };
})();
