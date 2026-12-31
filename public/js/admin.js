(() => {
  const $ = (s, c = document) => c.querySelector(s);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const TYPE = { care_request: 'Care request', contact: 'Message', application: 'Application' };
  const ST = { new: 'New', in_progress: 'In progress', done: 'Done' };
  const state = { type: '', status: '', q: '' };
  let previousStats = {};
  let pushRegistration;
  let pushEnabled = false;
  const api = (u, o = {}) => fetch(u, { headers: { 'Content-Type': 'application/json' }, ...o }).then(async r => {
    if (r.status === 401) { show(false); throw new Error('auth'); }
    const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || 'Error'); return j;
  });
  const show = on => { $('#login').hidden = on; $('#dash').hidden = !on; };

  $('#login-form').addEventListener('submit', async e => {
    e.preventDefault(); const f = e.target, err = $('.err', f);
    try {
      await api('/api/admin/login', { method: 'POST', body: JSON.stringify({ username: f.username.value, password: f.password.value }) });
      err.classList.remove('show'); f.password.value = ''; show(true); load();
    } catch (x) { err.textContent = x.message; err.classList.add('show'); }
  });
  $('#logout').onclick = async () => { await api('/api/admin/logout', { method: 'POST' }).catch(() => {}); show(false); };

  $('#stats').addEventListener('click', e => {
    const card = e.target.closest('[data-filter]');
    if (!card) return;
    state.type = card.dataset.type || '';
    state.status = card.dataset.status || '';
    $('#status').value = state.status;
    load();
  });
  $('#status').onchange = e => { state.status = e.target.value; load(); };
  let t; $('#q').oninput = e => { clearTimeout(t); t = setTimeout(() => { state.q = e.target.value; load(); }, 250); };

  $('#enable-alerts').addEventListener('click', enablePush);

  const fmt = iso => new Date(iso).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
  const label = k => k.replace(/([A-Z])/g, ' $1').replace(/^./, c => c.toUpperCase());

  function animateNumber(element, from, to) {
    if (from === to) { element.textContent = String(to); return; }
    const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduceMotion) { element.textContent = String(to); return; }
    const started = performance.now();
    const duration = 550;
    const frame = now => {
      const progress = Math.min((now - started) / duration, 1);
      const eased = 1 - (1 - progress) ** 3;
      element.textContent = String(Math.round(from + (to - from) * eased));
      if (progress < 1) requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  }

  function statsCard(label, value, type = '', status = '') {
    const key = `${type}:${status}:${label}`;
    const previous = previousStats[key] ?? value;
    previousStats[key] = value;
    const selected = state.type === type && state.status === status;
    return `<button class="a-stat ${label === 'New' ? 'hot' : ''} ${selected ? 'selected' : ''}" type="button"
        data-filter data-type="${type}" data-status="${status}" aria-pressed="${selected}">
      <span class="a-stat-label">${esc(label)}</span><b data-count="${key}" data-from="${previous}">${value}</b>
      <span class="a-stat-hint">View inbox <span aria-hidden="true">→</span></span>
    </button>`;
  }

  async function load() {
    try {
      const qs = new URLSearchParams(Object.fromEntries(Object.entries(state).filter(([, v]) => v)));
      const { stats, items } = await api('/api/admin/inquiries?' + qs);
      $('#stats').innerHTML = [
        statsCard('All inbox', stats.total),
        statsCard('New', stats.new, '', 'new'),
        statsCard('Care requests', stats.care_request, 'care_request'),
        statsCard('Messages', stats.contact, 'contact'),
        statsCard('Applications', stats.application, 'application')
      ].join('');
      document.querySelectorAll('#stats [data-count]').forEach(element => {
        animateNumber(element, Number(element.dataset.from), Number(element.textContent));
      });
      $('#list').innerHTML = items.length ? items.map(row).join('') : '<div class="a-empty">Nothing here yet. New requests will appear as soon as they arrive.</div>';
      openLinkedInquiry();
    } catch (e) { if (e.message !== 'auth') console.error(e); }
  }

  function openLinkedInquiry() {
    const match = location.hash.match(/^#inquiry-(\d+)$/);
    if (!match) return;
    const item = $(`[data-id="${match[1]}"]`);
    if (!item) return;
    item.classList.add('open');
    const behavior = matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
    requestAnimationFrame(() => item.scrollIntoView({ behavior, block: 'center' }));
  }

  function openInboxLink(value) {
    let target;
    try {
      target = new URL(value, location.origin);
    } catch {
      return;
    }
    if (target.origin !== location.origin ||
        !['/admin', '/admin.html'].includes(target.pathname) ||
        !/^#inquiry-\d+$/.test(target.hash)) return;
    if (location.hash !== target.hash) {
      location.hash = target.hash;
      return;
    }
    state.type = '';
    state.status = '';
    state.q = '';
    $('#status').value = '';
    $('#q').value = '';
    load();
  }

  window.addEventListener('hashchange', () => {
    if ($('#dash').hidden) return;
    state.type = '';
    state.status = '';
    state.q = '';
    $('#status').value = '';
    $('#q').value = '';
    load();
  });
  navigator.serviceWorker?.addEventListener('message', event => {
    if (event.data?.type === 'open-inbox') openInboxLink(event.data.url);
  });

  function row(r) {
    const p = Object.entries(r.payload).filter(([, v]) => v !== '' && !(Array.isArray(v) && !v.length))
      .map(([k, v]) => `<dt>${esc(label(k))}</dt><dd>${esc(Array.isArray(v) ? v.join(', ') : v)}</dd>`).join('');
    return `<article class="a-item ${r.status === 'new' ? 'new' : ''}" data-id="${r.id}">
      <div class="a-head"><span class="a-type ${r.type}">${TYPE[r.type]}</span>
        <div class="a-who"><b>${esc(r.name)}</b><small>${esc([r.phone, r.email].filter(Boolean).join(' · '))}</small></div>
        <span class="a-st ${r.status}">${ST[r.status]}</span><span class="a-when">${fmt(r.created_at)}</span></div>
      <div class="a-body">
        <dl class="a-kv">${p}<dt>Phone</dt><dd>${r.phone ? `<a href="tel:${esc(r.phone)}">${esc(r.phone)}</a>` : '—'}</dd><dt>Email</dt><dd>${r.email ? `<a href="mailto:${esc(r.email)}">${esc(r.email)}</a>` : '—'}</dd></dl>
        <div class="a-edit">
          <select data-f="status">${Object.entries(ST).map(([k, v]) => `<option value="${k}" ${k === r.status ? 'selected' : ''}>${v}</option>`).join('')}</select>
          <textarea data-f="notes" placeholder="Internal notes (only the team sees these)">${esc(r.notes)}</textarea>
          <button class="btn" data-act="save">Save</button><button class="btn a-del" data-act="del">Delete</button>
        </div></div></article>`;
  }

  $('#list').addEventListener('click', async e => {
    const item = e.target.closest('.a-item'); if (!item) return;
    const id = item.dataset.id, act = e.target.dataset.act;
    if (!act) { if (e.target.closest('.a-head')) item.classList.toggle('open'); return; }
    if (act === 'save') {
      await api('/api/admin/inquiries/' + id, { method: 'PATCH', body: JSON.stringify({ status: $('[data-f=status]', item).value, notes: $('[data-f=notes]', item).value }) });
      const open = item.classList.contains('open'); await load(); if (open) $(`[data-id="${id}"]`)?.classList.add('open');
    }
    if (act === 'del' && confirm('Delete this entry permanently?')) { await api('/api/admin/inquiries/' + id, { method: 'DELETE' }); load(); }
  });

  function decodeKey(value) {
    const padding = '='.repeat((4 - value.length % 4) % 4);
    return Uint8Array.from(atob((value + padding).replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
  }

  async function configurePush() {
    const button = $('#enable-alerts');
    if (!('serviceWorker' in navigator) || !('PushManager' in window) || !window.isSecureContext) {
      button.hidden = true;
      return;
    }
    try {
      const config = await api('/api/admin/push/config');
      if (!config.enabled) {
        button.textContent = 'Alerts not configured';
        button.disabled = true;
        return;
      }
      pushEnabled = true;
      pushRegistration = await navigator.serviceWorker.register('/service-worker.js');
      const existing = await pushRegistration.pushManager.getSubscription();
      if (existing) {
        await api('/api/admin/push/subscriptions', {
          method: 'POST',
          body: JSON.stringify(existing)
        });
        button.textContent = 'Browser alerts on';
        button.classList.add('enabled');
      }
    } catch (error) {
      console.error('[push] setup failed:', error);
    }
  }

  async function enablePush() {
    const button = $('#enable-alerts');
    if (!pushEnabled || !pushRegistration) return;
    button.disabled = true;
    try {
      const permission = await Notification.requestPermission();
      if (permission !== 'granted') {
        button.textContent = permission === 'denied' ? 'Alerts blocked in browser' : 'Enable browser alerts';
        return;
      }
      const config = await api('/api/admin/push/config');
      const subscription = await pushRegistration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: decodeKey(config.publicKey)
      });
      await api('/api/admin/push/subscriptions', {
        method: 'POST',
        body: JSON.stringify(subscription)
      });
      button.textContent = 'Browser alerts on';
      button.classList.add('enabled');
    } catch (error) {
      console.error('[push] subscription failed:', error);
      button.textContent = 'Could not enable alerts';
      button.disabled = false;
    }
  }

  api('/api/admin/me').then(async r => {
    show(r.signedIn);
    if (r.signedIn) {
      await configurePush();
      load();
    }
  }).catch(() => show(false));
  setInterval(() => { if (!$('#dash').hidden && document.visibilityState === 'visible') load(); }, 20000);
})();
