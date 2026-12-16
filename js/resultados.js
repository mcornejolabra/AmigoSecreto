globalThis.Resultados = (() => {
  'use strict';
  const { $, clone } = UI;

  async function personal(hash) {
    $('reveal').hidden = false;
    const token = hash.startsWith('id-') ? hash.slice(3) : null;
    let data;
    try {
      data = token ? await Compartir.api('preview', { token }) : Compartir.decode(hash);
      if (!data) throw new Error('Revisa el enlace completo o pide otro a quien organizó el sorteo.');
    } catch (error) {
      $('revealTitle').textContent = 'Invitación no disponible';
      $('revealError').textContent = error.message;
      $('revealError').hidden = false;
      return;
    }

    $('revealTitle').textContent = 'Hola, ' + data.g;
    $('revealInfo').textContent = UI.details(data);
    const countdown = () => { $('revealCountdown').textContent = UI.countdown(data.d); };
    countdown();
    setInterval(countdown, 60000);
    $('closedSlip').hidden = false;
    $('openSlip').onclick = async () => {
      $('openSlip').disabled = true;
      try {
        const gift = token ? await Compartir.api('open', { token }) : data;
        $('closedSlip').hidden = true;
        $('openedSlip').prepend(UI.paper(gift));
        $('openedSlip').hidden = false;
        $('hideSlip').focus();
        UI.celebrate();
      } catch (e) { UI.error(e); }
      finally { $('openSlip').disabled = false; }
    };
    $('hideSlip').onclick = () => {
      $('openedSlip').hidden = true;
      $('openedSlip').querySelector('.paper')?.remove();
      $('closedSlip').hidden = false;
      $('openSlip').focus();
    };
  }

  async function copy(text, onCopy) {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const area = document.createElement('textarea');
      area.readOnly = true;
      area.value = text;
      area.setAttribute('aria-label', 'Enlaces para copiar');
      area.addEventListener('copy', onCopy, { once: true });
      UI.dialog('Copia el texto', 'Usa la opción de copiar de tu dispositivo.', { extra: area, yes: 'Cerrar' });
      area.select();
      return;
    }
    onCopy();
    UI.toast('Enlace copiado al portapapeles');
  }

  function render(event, save) {
    const { people, ev, hosted, status } = event;
    $('meta').textContent = UI.details({ e: ev.name, b: ev.budget, d: ev.date });
    $('baseSettings').hidden = !!hosted;
    $('sync').hidden = !hosted;
    $('linkHint').textContent = hosted
      ? 'Enlaces del servidor válidos hasta el ' + new Date(hosted.expires).toLocaleDateString('es-CL') + '. Cualquier persona con un enlace puede abrirlo.'
      : 'Cada enlace contiene un resultado codificado. Compártelo solo con su destinatario. Marca los envíos manualmente. Las aperturas en otros dispositivos no se sincronizan.';
    if (document.activeElement !== $('baseUrl')) {
      $('baseUrl').value = event.base || Compartir.base('');
      $('baseSettings').open = !hosted && !Compartir.base(event.base);
    }
    $('urlMessage').textContent = Compartir.base(event.base)
      ? 'Usa una dirección accesible para las personas invitadas.'
      : 'Para compartir, publica la página e ingresa su dirección completa. También puedes usar Ver aquí.';
    $('baseUrl').oninput = () => {
      event.base = $('baseUrl').value.trim();
      render(event, save);
    };

    function update() {
      const delivered = status.filter(value => ['sent', 'viewed'].includes(value)).length;
      $('delivery').textContent = delivered + ' de ' + people.length + ' enviados o vistos';
      $('people').querySelectorAll('select').forEach((select, index) => {
        select.dataset.status = select.value = status[index];
      });
      save();
    }

    function mark(index, next) {
      if (next === 'copied' && ['sent', 'viewed'].includes(status[index])) return;
      if (next === 'sent' && status[index] === 'viewed') return;
      status[index] = next;
    }

    function missing() {
      if (hosted) UI.dialog('Enlaces no disponibles', 'Comprueba la fecha de vencimiento y abre el sorteo en su servidor original.');
      else {
        $('baseSettings').open = true;
        $('baseUrl').focus();
        UI.toast('Ingresa una dirección válida para compartir.');
      }
    }

    $('sync').onclick = async () => {
      try {
        const { viewed } = await Compartir.manage(event, 'status');
        viewed.forEach((seen, i) => { if (seen) mark(i, 'viewed'); });
        update();
        UI.toast('Aperturas actualizadas');
      } catch (e) { UI.error(e); }
    };

    $('copyAll').onclick = () => {
      if (!Compartir.link(event, 0)) return missing();
      const text = people.map((name, index) => name + ': ' + Compartir.link(event, index)).join('\n');
      copy(text, () => {
        people.forEach((_, index) => mark(index, 'copied'));
        update();
      });
    };

    const rows = people.map((name, index) => {
      const row = clone('personTemplate');
      const url = Compartir.link(event, index);
      row.querySelector('b').textContent = name;
      row.querySelector('.avatar').textContent = Array.from(name)[0].toUpperCase();
      const select = row.querySelector('select');
      if (status[index] !== 'unknown') select.querySelector('[value="unknown"]').remove();
      select.setAttribute('aria-label', 'Estado de ' + name);
      select.onchange = () => {
        status[index] = select.value;
        update();
      };
      const message = encodeURIComponent(`¡Hola, ${name}! 🎁 Abre tu papelito de ${ev.name || 'Amigo Secreto'} en privado. ${url}`);
      if (url) {
        row.querySelector('.wa').href = 'https://wa.me/?text=' + message;
        row.querySelector('.mail').href = 'mailto:?subject=' + encodeURIComponent(ev.name || 'Tu amigo secreto') + '&body=' + message;
      }
      row.querySelectorAll('[data-sent]').forEach(button => {
        if (!url) button.href = '#';
        button.onclick = e => {
          if (!url) {
            e.preventDefault();
            return missing();
          }
          if (status[index] !== 'viewed') {
            UI.confirm('¿Enviaste el enlace?', 'Confirma el envío a ' + name + ' cuando hayas terminado.', 'Marcar como enviado', () => {
              mark(index, 'sent');
              update();
            });
          }
        };
      });
      row.querySelector('[data-copy]').onclick = () => {
        if (!url) return missing();
        copy(url, () => {
          mark(index, 'copied');
          update();
        });
      };
      row.querySelector('[data-qr]').onclick = () => {
        if (!url) return missing();
        try {
          UI.dialog('QR de ' + name, 'Muestra este código únicamente a ' + name + '.', {
            yes: 'Cerrar', extra: Compartir.drawQR(url)
          });
        } catch {
          UI.dialog('El enlace es demasiado largo', 'Copia el enlace para compartirlo directamente.');
        }
      };
      row.querySelector('[data-p]').onclick = () => {
        const prompt = status[index] === 'viewed' ? 'Este papelito ya se abrió. ¿Quieres volver a verlo?' : 'Asegúrate de que nadie más esté mirando.';
        UI.confirm('¿Eres ' + name + '?', prompt, 'Sí, mostrar', () => {
          mark(index, 'viewed');
          update();
          UI.dialog('Tu amigo secreto', UI.details({ b: ev.budget, d: ev.date }), {
            yes: 'Listo, ocultar', extra: UI.paper(Compartir.payload(event, name))
          });
          UI.celebrate();
        });
      };
      return row;
    });
    $('people').replaceChildren(...rows);
    update();
  }

  return { personal, render };
})();
