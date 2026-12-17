(() => {
  'use strict';

  const KEY = 'cerva:v1';
  const WATER_EVERY = 3;
  const STALE_HOURS = 8;
  const SERVICE_RATE = 0.1;

  const $ = (s) => document.querySelector(s);
  const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
  const hhmm = new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit' });
  const dayFmt = new Intl.DateTimeFormat('pt-BR', { weekday: 'short', day: 'numeric', month: 'short' });
  const uid = () => Math.random().toString(36).slice(2, 9) + Date.now().toString(36);
  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  const beers = (n) => (n === 1 ? 'cerveja' : 'cervejas');
  const esc = (s) =>
    String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

  // ---------- Estado ----------

  function newNight(prev) {
    return {
      startedAt: null,
      people: prev && prev.people.length
        ? prev.people.map((p) => ({ id: uid(), name: p.name }))
        : [{ id: uid(), name: 'Eu' }],
      drinks: [],
      price: prev ? prev.price : 0,
      service: prev ? prev.service : true,
    };
  }

  function load() {
    try {
      const s = JSON.parse(localStorage.getItem(KEY));
      if (s && s.night && Array.isArray(s.night.people) && s.night.people.length && Array.isArray(s.night.drinks)) {
        return {
          night: s.night,
          history: Array.isArray(s.history) ? s.history : [],
          settings: { water: true, ...(s.settings || {}) },
        };
      }
    } catch (_) {
      // dados ilegíveis: começa do zero
    }
    return { night: newNight(), history: [], settings: { water: true } };
  }

  let state = load();

  function save() {
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
    } catch (_) {
      toast('Não consegui salvar neste navegador');
    }
  }

  const night = () => state.night;
  const drinksOf = (pid) => night().drinks.filter((d) => d.personId === pid);
  const personById = (id) => night().people.find((p) => p.id === id);
  const cost = (n, nt = night()) => n * nt.price * (nt.service ? 1 + SERVICE_RATE : 1);

  // ---------- Textos de tempo ----------

  function ago(ms) {
    const min = Math.floor(ms / 60000);
    if (min < 1) return 'agorinha';
    if (min < 60) return `há ${min} min`;
    const h = Math.floor(min / 60);
    if (h >= 24) {
      const d = Math.floor(h / 24);
      return `há ${d} ${d === 1 ? 'dia' : 'dias'}`;
    }
    return `há ${h}h${String(min % 60).padStart(2, '0')}`;
  }

  function metaText() {
    const n = night();
    const total = n.drinks.length;
    if (!total) return 'Toca no + quando a primeira chegar';
    const now = Date.now();
    const parts = [`desde ${hhmm.format(n.startedAt)}`, `última ${ago(now - n.drinks[total - 1].t)}`];
    // ritmo só depois de meia hora, senão o número sai absurdo
    if (total >= 2 && now - n.startedAt >= 30 * 60000) {
      const hours = (now - n.startedAt) / 3.6e6;
      parts.push(`${(total / hours).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} por hora`);
    }
    return parts.join(' · ');
  }

  // ---------- Render ----------

  const els = {
    total: $('#total'),
    meta: $('#meta'),
    people: $('#people'),
    price: $('#price'),
    service: $('#service'),
    water: $('#water'),
    bill: $('#bill-total'),
    undo: $('#undo'),
    history: $('#history'),
    historySummary: $('#history-summary'),
    toast: $('#toast'),
  };

  let peopleSig = '';

  function renderPeople() {
    const n = night();
    const sig = n.people.map((p) => `${p.id}\u0000${p.name}`).join('\u0001');
    if (sig !== peopleSig) {
      peopleSig = sig;
      els.people.innerHTML = n.people
        .map(
          (p) => `<li class="person" data-id="${p.id}">
            <button class="person-info" type="button" data-act="edit" aria-label="Editar ${esc(p.name)}">
              <span class="person-name">${esc(p.name)}</span>
              <span class="person-sub"></span>
            </button>
            <button class="minus" type="button" data-act="minus" aria-label="Tirar uma de ${esc(p.name)}">−</button>
            <span class="count"></span>
            <button class="plus" type="button" data-act="plus" aria-label="Mais uma pra ${esc(p.name)}">+</button>
          </li>`
        )
        .join('');
    }
    for (const li of els.people.children) {
      const ds = drinksOf(li.dataset.id);
      const c = ds.length;
      let sub = 'toca no nome pra editar';
      if (n.price > 0) sub = brl.format(cost(c));
      else if (c) sub = `última às ${hhmm.format(ds[c - 1].t)}`;
      li.querySelector('.count').textContent = c;
      li.querySelector('.minus').disabled = !c;
      li.querySelector('.person-sub').textContent = sub;
    }
  }

  function renderHistory() {
    const h = state.history;
    const totalBeers = h.reduce((s, x) => s + x.total, 0);
    const totalValue = h.reduce((s, x) => s + (x.value || 0), 0);
    els.historySummary.textContent = h.length
      ? `${h.length} ${h.length === 1 ? 'noite' : 'noites'} · ${totalBeers} ${beers(totalBeers)}` +
        (totalValue ? ` · ${brl.format(totalValue)}` : '')
      : 'Nenhuma noite fechada ainda. Quando você fechar a conta, ela aparece aqui.';
    els.history.innerHTML = h
      .map((x) => {
        const ppl = x.people.filter((p) => p.count > 0);
        return `<li class="card night" data-id="${x.id}">
          <div class="night-head">
            <div><strong>${esc(cap(dayFmt.format(x.startedAt)))}</strong>
              <span class="muted"> · ${hhmm.format(x.startedAt)}–${hhmm.format(x.endedAt)}</span></div>
            <button class="icon-btn small" type="button" data-act="del" aria-label="Apagar essa noite" title="Apagar">
              <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>
            </button>
          </div>
          <div class="night-total"><span class="big">${x.total}</span> ${beers(x.total)}${x.value ? ` · ${brl.format(x.value)}` : ''}</div>
          ${ppl.length > 1 ? `<div class="night-people">${ppl.map((p) => `<span class="chip">${esc(p.name)} <b>${p.count}</b></span>`).join('')}</div>` : ''}
        </li>`;
      })
      .join('');
  }

  function render() {
    const n = night();
    els.total.textContent = n.drinks.length;
    els.meta.textContent = metaText();
    renderPeople();
    if (document.activeElement !== els.price) els.price.value = n.price ? n.price.toFixed(2).replace('.', ',') : '';
    els.service.checked = n.service;
    els.water.checked = state.settings.water;
    els.bill.textContent = brl.format(cost(n.drinks.length));
    els.undo.disabled = !n.drinks.length;
    renderHistory();
  }

  // ---------- Feedback ----------

  let toastTimer;
  function toast(msg) {
    els.toast.textContent = msg;
    els.toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => els.toast.classList.remove('show'), 2800);
  }

  function bump(el) {
    el.classList.remove('pop');
    void el.offsetWidth;
    el.classList.add('pop');
  }

  function floatUp(btn, text) {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const r = btn.getBoundingClientRect();
    const s = document.createElement('span');
    s.className = 'float';
    s.textContent = text;
    s.style.left = `${r.left + r.width / 2}px`;
    s.style.top = `${r.top - 8}px`;
    document.body.appendChild(s);
    s.addEventListener('animationend', () => s.remove());
  }

  const buzz = (ms) => navigator.vibrate && navigator.vibrate(ms);

  // ---------- Diálogo ----------

  const dlg = $('#dlg');
  const dlgEls = {
    title: $('#dlg-title'),
    text: $('#dlg-text'),
    input: $('#dlg-input'),
    ok: $('#dlg-ok'),
    extra: $('#dlg-extra'),
    cancel: $('#dlg-cancel'),
  };

  function ask(opts) {
    if (dlg.open) return Promise.resolve({ action: 'cancel', value: '' });
    return new Promise((resolve) => {
      dlgEls.title.textContent = opts.title;
      dlgEls.text.textContent = opts.text || '';
      dlgEls.text.hidden = !opts.text;
      dlgEls.input.hidden = !opts.input;
      dlgEls.input.required = !!opts.input;
      dlgEls.input.value = opts.value || '';
      dlgEls.input.placeholder = opts.placeholder || '';
      dlgEls.ok.textContent = opts.ok || 'OK';
      dlgEls.ok.className = `btn ${opts.danger ? 'danger' : 'primary'}`;
      dlgEls.extra.hidden = !opts.extra;
      dlgEls.extra.textContent = opts.extra || '';
      dlgEls.cancel.textContent = opts.cancel || 'Cancelar';
      dlgEls.cancel.hidden = opts.cancel === null;
      dlg.returnValue = '';
      dlg.addEventListener(
        'close',
        () => resolve({ action: dlg.returnValue || 'cancel', value: dlgEls.input.value.trim() }),
        { once: true }
      );
      dlg.showModal();
      if (opts.input) {
        dlgEls.input.focus();
        dlgEls.input.select();
      } else {
        dlgEls.ok.focus();
      }
    });
  }

  // fecha ao tocar fora da caixa
  dlg.addEventListener('click', (e) => {
    if (e.target === dlg) dlg.close('cancel');
  });

  // ---------- Ações ----------

  function addDrink(pid, btn) {
    const n = night();
    const p = personById(pid);
    if (!p) return;
    const now = Date.now();
    if (!n.startedAt) n.startedAt = now;
    n.drinks.push({ id: uid(), personId: pid, t: now });
    if (btn) floatUp(btn, '+1');
    save();
    render();
    bump(els.total);
    buzz(25);
    const c = drinksOf(pid).length;
    if (state.settings.water && c % WATER_EVERY === 0) {
      const who = n.people.length > 1 ? `${p.name} já tá` : 'Já tá';
      toast(`💧 ${who} na ${c}ª. Que tal um copo d'água?`);
    }
  }

  function removeDrink(pid) {
    const n = night();
    for (let i = n.drinks.length - 1; i >= 0; i--) {
      if (n.drinks[i].personId === pid) {
        n.drinks.splice(i, 1);
        break;
      }
    }
    if (!n.drinks.length) n.startedAt = null;
    save();
    render();
    buzz(10);
  }

  function undo() {
    const n = night();
    const d = n.drinks.pop();
    if (!d) return;
    if (!n.drinks.length) n.startedAt = null;
    save();
    render();
    const p = personById(d.personId);
    toast(n.people.length > 1 && p ? `Desfeito: −1 pra ${p.name}` : 'Desfeito: uma a menos');
  }

  async function addPerson() {
    const r = await ask({ title: 'Quem chegou?', input: true, placeholder: 'Nome', ok: 'Adicionar' });
    if (r.action !== 'ok' || !r.value) return;
    night().people.push({ id: uid(), name: r.value.slice(0, 24) });
    save();
    render();
  }

  async function editPerson(id) {
    const p = personById(id);
    if (!p) return;
    const canRemove = night().people.length > 1;
    const r = await ask({ title: 'Editar nome', input: true, value: p.name, ok: 'Salvar', extra: canRemove ? 'Remover' : null });
    if (r.action === 'ok' && r.value) {
      p.name = r.value.slice(0, 24);
      save();
      render();
    } else if (r.action === 'extra') {
      const c = drinksOf(id).length;
      if (c) {
        const sure = await ask({
          title: `Remover ${p.name}?`,
          text: c === 1 ? 'A cerveja dessa pessoa sai da conta.' : `As ${c} cervejas dessa pessoa saem da conta.`,
          ok: 'Remover',
          danger: true,
        });
        if (sure.action !== 'ok') return;
      }
      const n = night();
      n.people = n.people.filter((x) => x.id !== id);
      n.drinks = n.drinks.filter((d) => d.personId !== id);
      if (!n.drinks.length) n.startedAt = null;
      save();
      render();
    }
  }

  function archiveNight() {
    const n = night();
    const total = n.drinks.length;
    if (!total) return;
    state.history.unshift({
      id: uid(),
      startedAt: n.startedAt,
      endedAt: n.drinks[total - 1].t,
      closedAt: Date.now(),
      price: n.price,
      service: n.service,
      total,
      value: cost(total, n),
      people: n.people.map((p) => ({ name: p.name, count: drinksOf(p.id).length })),
    });
    state.night = newNight(n);
    save();
    render();
  }

  async function closeNight() {
    const n = night();
    const total = n.drinks.length;
    if (!total) {
      toast('Nada pra fechar ainda 🍺');
      return;
    }
    const value = n.price > 0 ? ` · ${brl.format(cost(total))}` : '';
    const r = await ask({
      title: 'Fechar a conta?',
      text: `${total} ${beers(total)}${value}. A noite vai pro histórico e o contador zera.`,
      ok: 'Fechar',
    });
    if (r.action !== 'ok') return;
    archiveNight();
    toast('Conta fechada. Tá no histórico!');
  }

  async function deleteHistory(id) {
    const r = await ask({ title: 'Apagar essa noite?', text: 'Ela sai do histórico de vez.', ok: 'Apagar', danger: true });
    if (r.action !== 'ok') return;
    state.history = state.history.filter((x) => x.id !== id);
    save();
    render();
  }

  async function share() {
    const n = night();
    const total = n.drinks.length;
    if (!total) {
      toast('Ainda não tem nada pra compartilhar');
      return;
    }
    const lines = [`🍺 Cerva · ${cap(dayFmt.format(n.startedAt))}`];
    if (n.people.length > 1 || n.price > 0) {
      for (const p of n.people) {
        const c = drinksOf(p.id).length;
        if (c) lines.push(`${p.name}: ${c}${n.price > 0 ? ` (${brl.format(cost(c))})` : ''}`);
      }
    }
    lines.push(
      `Total: ${total} ${beers(total)}` +
        (n.price > 0 ? ` · ${brl.format(cost(total))}${n.service ? ' com os 10%' : ''}` : '')
    );
    const text = lines.join('\n');
    if (navigator.share) {
      try {
        await navigator.share({ text });
        return;
      } catch (e) {
        if (e && e.name === 'AbortError') return;
      }
    }
    try {
      await navigator.clipboard.writeText(text);
      toast('Conta copiada. É só colar no grupo!');
    } catch (_) {
      toast('Não deu pra copiar a conta');
    }
  }

  // Se a última cerveja foi há muitas horas, oferece fechar a noite anterior.
  let staleAsked = false;
  async function checkStale() {
    const n = night();
    if (staleAsked || !n.drinks.length) return;
    const last = n.drinks[n.drinks.length - 1].t;
    if (Date.now() - last < STALE_HOURS * 3.6e6) return;
    staleAsked = true;
    const r = await ask({
      title: 'Ficou uma conta aberta',
      text: `A última cerveja foi ${ago(Date.now() - last)}. Fecho aquela noite e começo outra?`,
      ok: 'Fechar e zerar',
      cancel: 'Continuar',
    });
    if (r.action === 'ok') {
      archiveNight();
      toast('Noite anterior foi pro histórico');
    }
  }

  function showView(v) {
    $('#view-now').hidden = v !== 'now';
    $('#view-history').hidden = v !== 'history';
    $('#share').hidden = v !== 'now';
    document.querySelectorAll('.tab').forEach((t) => {
      const on = t.dataset.view === v;
      t.classList.toggle('active', on);
      if (on) t.setAttribute('aria-current', 'page');
      else t.removeAttribute('aria-current');
    });
    window.scrollTo(0, 0);
  }

  // ---------- Instalar na tela inicial ----------

  const installBtn = $('#install');
  const ua = navigator.userAgent;
  const isIOS = /iPad|iPhone|iPod/.test(ua) || (ua.includes('Macintosh') && navigator.maxTouchPoints > 1);
  const isAndroid = /Android/.test(ua);
  const isStandalone = () =>
    matchMedia('(display-mode: standalone)').matches ||
    matchMedia('(display-mode: fullscreen)').matches ||
    navigator.standalone === true;
  let installEvent = null; // o pedido de instalação que o navegador guardou pra gente

  // Aparece sempre que o app não está aberto pela tela inicial. Se o navegador
  // não oferecer a instalação (aba dentro de outro app, iPhone, etc.), o clique
  // mostra o passo a passo.
  function updateInstallBtn() {
    installBtn.hidden = isStandalone();
  }

  function installSteps() {
    if (isIOS) {
      return {
        title: 'Instalar no iPhone',
        text: 'Toca no botão de compartilhar do navegador (o quadrado com a setinha pra cima) e depois em “Adicionar à Tela de Início”.',
      };
    }
    if (isAndroid && /SamsungBrowser/.test(ua)) {
      return {
        title: 'Instalar no celular',
        text: 'Toca no menu (☰) embaixo, depois em “Adicionar página a” → “Tela inicial”.',
      };
    }
    if (isAndroid) {
      return {
        title: 'Instalar no celular',
        text: 'Toca nos ⋮ no canto de cima e depois em “Adicionar à tela inicial” (ou “Instalar app”). Se o link abriu dentro de outro app e essa opção não aparece, toca antes em “Abrir no Chrome”.',
      };
    }
    return {
      title: 'Instalar no computador',
      text: 'No Chrome ou no Edge, clica no ícone de instalar na barra de endereço (ou no menu ⋮ → “Instalar Cerva”). No Safari do Mac: Arquivo → Adicionar ao Dock.',
    };
  }

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    installEvent = e;
  });

  window.addEventListener('appinstalled', () => {
    installEvent = null;
    toast('Pronto! O Cerva tá na tela inicial');
  });

  installBtn.addEventListener('click', async () => {
    if (installEvent) {
      const e = installEvent;
      installEvent = null; // cada pedido só pode ser usado uma vez
      try {
        await e.prompt();
        await e.userChoice;
      } catch (_) {
        // navegador recusou abrir de novo; o próximo clique mostra o passo a passo
      }
      updateInstallBtn();
      return;
    }
    await ask({ ...installSteps(), ok: 'Entendi', cancel: null });
  });

  updateInstallBtn();

  // ---------- Eventos ----------

  els.people.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-act]');
    if (!btn) return;
    const id = btn.closest('.person').dataset.id;
    const act = btn.dataset.act;
    if (act === 'plus') addDrink(id, btn);
    else if (act === 'minus') removeDrink(id);
    else if (act === 'edit') editPerson(id);
  });

  els.history.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-act="del"]');
    if (btn) deleteHistory(btn.closest('.night').dataset.id);
  });

  els.price.addEventListener('input', () => {
    const v = parseFloat(els.price.value.replace(/[^\d,.]/g, '').replace(',', '.'));
    night().price = Number.isFinite(v) && v > 0 ? Math.round(v * 100) / 100 : 0;
    save();
    render();
  });
  els.price.addEventListener('blur', render);
  els.price.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') els.price.blur();
  });

  els.service.addEventListener('change', () => {
    night().service = els.service.checked;
    save();
    render();
  });

  els.water.addEventListener('change', () => {
    state.settings.water = els.water.checked;
    save();
  });

  $('#add-person').addEventListener('click', addPerson);
  $('#undo').addEventListener('click', undo);
  $('#close').addEventListener('click', closeNight);
  $('#share').addEventListener('click', share);
  document.querySelectorAll('.tab').forEach((t) => t.addEventListener('click', () => showView(t.dataset.view)));

  // outra aba mexeu nos dados
  window.addEventListener('storage', (e) => {
    if (e.key !== KEY) return;
    state = load();
    render();
  });

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') return;
    render();
    checkStale();
  });

  setInterval(() => {
    els.meta.textContent = metaText();
  }, 30000);

  render();
  checkStale();

  if ('serviceWorker' in navigator && window.isSecureContext) {
    const hadController = !!navigator.serviceWorker.controller;
    let reloading = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!hadController || reloading) return;
      reloading = true;
      location.reload();
    });
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    });
  }
})();
