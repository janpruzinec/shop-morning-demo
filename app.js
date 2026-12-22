/* Shop Morning - UI. All data comes from data.js (fake) and all rules from insights.js. */
(function () {
  'use strict';
  const D = ShopData.generate();
  const A = Insights.analyze(D);
  const cur = D.shop.currency;
  const KEY = 'shopMorning.settings', DONE = 'shopMorning.done';
  const view = document.getElementById('view');
  const esc = Charts.esc;

  const money = function (n) { return cur + Math.round(n).toLocaleString('en-GB'); };
  const money2 = function (n) { return cur + n.toFixed(2); };
  const defaults = { tone: 'calm', time: '07:30', theme: 'auto', owner: D.shop.owner };
  function load(k, d) { try { return Object.assign({}, d, JSON.parse(localStorage.getItem(k) || '{}')); } catch (e) { return Object.assign({}, d); } }
  function save(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* private mode: ignore */ } }
  let S = load(KEY, defaults);
  let done = load(DONE, {});

  function applyTheme() { document.documentElement.dataset.theme = S.theme === 'auto' ? 'auto' : S.theme; }
  applyTheme();
  document.getElementById('logo').innerHTML = Mascot.svg('calm', '');
  document.getElementById('shopchip').textContent = D.shop.name + ' · demo';

  function toast(msg) {
    const t = document.createElement('div');
    t.className = 'toast'; t.setAttribute('role', 'status'); t.textContent = msg;
    document.body.appendChild(t);
    setTimeout(function () { t.remove(); }, 2800);
  }

  // ---------- Brief ----------
  function dateLabel() {
    const d = new Date(D.today + 'T00:00:00Z');
    return d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
  }
  function greeting(b) {
    const n = esc(S.owner || 'there');
    const calm = { good: ['Good morning, ' + n, 'Yesterday went well. Here is the short version, and one thing worth doing.'], steady: ['Good morning, ' + n, 'A steady day yesterday. Here is what is worth a minute of your attention.'], quiet: ['Good morning, ' + n, 'Yesterday was quiet, nothing to worry about. Here is the short version.'] };
    const cheer = { good: ['Morning, ' + n + '! Coffee is on.', 'Yesterday was a lovely one! Quick tour, then one small thing to do.'], steady: ['Morning, ' + n + '! Coffee is on.', 'Steady as she goes. Here is your quick tour.'], quiet: ['Morning, ' + n + '! Coffee is on.', 'A quiet one yesterday, but I found a few things to sparkle up.'] };
    return (S.tone === 'cheerful' ? cheer : calm)[b.mood];
  }
  function cardHtml(c, i, n) {
    let body = '';
    const how = '<details class="how"><summary>How do we know?</summary><p>' + esc(c.rule) + '</p></details>';
    const spark = c.spark ? Charts.spark(c.spark.values, { label: c.label + ', last 14 days' }) : '';
    if (c.kind === 'stock') {
      body = '<p class="num">' + esc(c.big) + '</p><p class="sub">' + esc(c.sub) + '</p>' +
        (c.items.length ? '<ul class="stocklist">' + c.items.slice(0, 3).map(function (it) {
          return '<li><span>' + esc(it.name) + '</span><span class="days ' + it.status + '">' + it.daysLeft.toFixed(1) + ' days</span></li>';
        }).join('') + '</ul>' : '') + (c.chip ? '<p class="chip">' + esc(c.chip) + '</p>' : '');
    } else {
      const textual = c.kind === 'bestseller' || c.kind === 'returns';
      body = '<p class="num' + (textual ? ' text' : '') + '">' + esc(c.big) + '</p><p class="sub">' + esc(c.sub) + '</p>' +
        (c.chip ? '<p class="chip">' + esc(c.chip) + '</p>' : '') + (c.detail ? '<p class="detail">' + esc(c.detail) + '</p>' : '') + spark;
    }
    return '<article class="card" data-tone="' + c.tone + '" data-i="' + i + '" aria-label="Card ' + (i + 1) + ' of ' + n + '"><p class="label"><span>' + esc(c.label) + '</span><span aria-hidden="true">' + (i + 1) + '/' + n + '</span></p>' + body + how + '</article>';
  }
  function renderBrief() {
    const b = A.brief, g = greeting(b), a = b.action;
    const isDone = !!done[b.date + a.kind];
    view.innerHTML =
      '<div class="view">' +
      '<section class="hero"><div class="mascot" id="mascot">' + Mascot.svg(S.tone) + '</div><div class="bubble"><p class="eyebrow">' + dateLabel() + '</p><h1>' + g[0] + '</h1><p class="lead">' + g[1] + '</p><span class="readtime" id="rt"></span></div></section>' +
      '<p class="swipehint">Swipe sideways through ' + b.cards.length + ' cards</p>' +
      '<div class="deck" id="deck" tabindex="0" role="region" aria-label="Today’s cards. Scroll sideways.">' + b.cards.map(function (c, i) { return cardHtml(c, i, b.cards.length); }).join('') + '</div>' +
      '<div class="dots" id="dots">' + b.cards.map(function (c, i) { return '<button aria-label="Go to card ' + (i + 1) + '" ' + (i === 0 ? 'aria-current="true"' : '') + ' data-go="' + i + '"></button>'; }).join('') + '</div>' +
      '<section class="action' + (isDone ? ' done' : '') + '" aria-labelledby="act-h"><div><p class="eyebrow">One thing for today</p><h2 id="act-h">' + esc(a.title) + '</h2>' + (a.impactText ? '<p class="impact" style="margin-top:8px">' + esc(a.impactText) + '</p>' : '') + '</div>' +
      '<div><p class="why"><b>Why:</b> ' + esc(a.why) + '</p>' + (a.steps ? '<p class="meta" style="margin-top:8px;color:inherit;opacity:.85">' + esc(a.steps) + '</p>' : '') + '</div>' +
      '<div class="row span"><button class="btn coral" id="done">' + (isDone ? 'Done ✓ (tap to undo)' : 'Mark as done') + '</button><button class="btn ghost" id="snooze">Remind me tomorrow</button></div>' +
      (b.alternatives.length ? '<p class="meta span" style="color:inherit;opacity:.8">Also on the list: ' + b.alternatives.map(esc).join(' · ') + '</p>' : '') +
      '</section></div>';

    // reading time: words on screen (excluding the "how do we know" text) at ~3.3 words/second
    const clone = view.cloneNode(true);
    clone.querySelectorAll('details, .readtime, .swipehint, .dots, svg').forEach(function (n) { n.remove(); });
    const words = clone.textContent.trim().split(/\s+/).length;
    const secs = Math.max(20, Math.round(words / 3.3 / 5) * 5);
    document.getElementById('rt').textContent = '≈ ' + secs + ' s to read · ' + b.cards.length + ' cards · 1 action';

    const deck = document.getElementById('deck'), dots = document.getElementById('dots');
    function go(i) { const c = deck.children[i]; if (c) deck.scrollTo({ left: c.offsetLeft - (deck.clientWidth - c.offsetWidth) / 2, behavior: 'smooth' }); }
    dots.addEventListener('click', function (e) { const t = e.target.closest('[data-go]'); if (t) go(+t.dataset.go); });
    let raf = 0;
    deck.addEventListener('scroll', function () {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(function () {
        const mid = deck.scrollLeft + deck.clientWidth / 2;
        let best = 0, bd = 1e9;
        Array.prototype.forEach.call(deck.children, function (c, i) { const d = Math.abs(c.offsetLeft + c.offsetWidth / 2 - mid); if (d < bd) { bd = d; best = i; } });
        Array.prototype.forEach.call(dots.children, function (d, i) { if (i === best) d.setAttribute('aria-current', 'true'); else d.removeAttribute('aria-current'); });
      });
    }, { passive: true });
    document.getElementById('done').onclick = function () {
      done[b.date + a.kind] = !done[b.date + a.kind]; save(DONE, done); renderBrief();
      if (done[b.date + a.kind]) toast('Nice. Marked as done (stored on this device only).');
    };
    document.getElementById('snooze').onclick = function () { toast('Prototype: reminders are not wired up yet.'); };
  }

  // ---------- Week ----------
  function deltaHtml(p, goodUp) {
    const cls = p === 0 ? 'flat' : (p > 0) === (goodUp !== false) ? 'up' : 'down';
    return '<span class="delta ' + cls + '">' + (p > 0 ? '▲ +' : p < 0 ? '▼ ' : '') + p + '% vs last week</span>';
  }
  function renderWeek() {
    const w = A.week, t = w.totals;
    const fR = function (v) { return money(v); }, fO = function (v) { return Math.round(v) + ' orders'; }, fA = function (v) { return money2(v); };
    view.innerHTML = '<div class="view"><div class="page-h"><p class="eyebrow">Last 7 days vs the 7 before</p><h1>Your week</h1></div>' +
      '<div class="kpis"><div class="kpi"><p class="k">Revenue</p><p class="v">' + money(t.revenue.now) + '</p>' + deltaHtml(t.revenue.pct) + '</div>' +
      '<div class="kpi"><p class="k">Orders</p><p class="v">' + t.orders.now + '</p>' + deltaHtml(t.orders.pct) + '</div>' +
      '<div class="kpi"><p class="k">Avg order</p><p class="v">' + money2(t.aov.now) + '</p>' + deltaHtml(t.aov.pct) + '</div></div>' +
      '<div class="grid two">' +
      '<section class="panel wide"><h2>Revenue per day</h2><p class="muted">Last 14 days. Grey = the week before.</p>' + Charts.bars(w.revenue, { labels: w.labels, fmt: fR, cut: 7, aria: 'Daily revenue, last 14 days' }) + '</section>' +
      '<section class="panel"><h2>Orders per day</h2><p class="muted">Counts, last 14 days.</p>' + Charts.line(w.orders, { labels: w.labels, fmt: fO, aria: 'Orders per day' }) + '</section>' +
      '<section class="panel"><h2>Average order value</h2><p class="muted">Revenue ÷ orders, per day.</p>' + Charts.line(w.aov, { labels: w.labels, fmt: fA, aria: 'Average order value per day' }) + '</section>' +
      '<section class="panel wide"><h2>Top products this week</h2><p class="muted">By revenue. The coral tick marks the week before.</p>' + Charts.hbars(w.top.map(function (p) { return { label: p.name, value: p.value, prev: p.prev }; }), { fmt: fR, aria: 'Top six products by revenue' }) + '</section>' +
      '</div></div>';
  }

  // ---------- Stock ----------
  let filter = 'all';
  function renderStock() {
    const counts = { all: A.stock.length, urgent: 0, soon: 0, ok: 0 };
    A.stock.forEach(function (s) { counts[s.status]++; });
    const list = A.stock.filter(function (s) { return filter === 'all' || s.status === filter; });
    const names = { all: 'All', urgent: 'Reorder now', soon: 'Soon', ok: 'Fine' };
    view.innerHTML = '<div class="view"><div class="page-h"><p class="eyebrow">Days of stock = on hand ÷ average daily units (last 14 days)</p><h1>Stock watch</h1></div>' +
      '<div class="chips" role="group" aria-label="Filter">' + Object.keys(names).map(function (k) { return '<button class="fchip" data-f="' + k + '" aria-pressed="' + (filter === k) + '">' + names[k] + ' (' + counts[k] + ')</button>'; }).join('') + '</div>' +
      '<ul class="stock-list">' + list.map(function (s) {
        const pct = Math.min(100, (s.daysLeft / 45) * 100);
        const dl = isFinite(s.daysLeft) ? s.daysLeft.toFixed(1) + ' days' : 'no sales';
        return '<li class="stock-item"><div class="head"><span class="name">' + esc(s.name) + '</span><span class="days ' + s.status + '">' + dl + '</span></div>' +
          '<div class="meter" role="img" aria-label="' + dl + ' of stock"><i class="' + s.status + '" style="width:' + pct + '%"></i></div>' +
          '<p class="hint">' + esc(s.hint) + '</p><p class="meta">' + s.stock + ' on hand · ' + s.avgDaily.toFixed(1) + '/day · supplier lead ' + s.lead + ' days</p></li>';
      }).join('') + '</ul></div>';
    view.querySelector('.chips').addEventListener('click', function (e) { const b = e.target.closest('[data-f]'); if (b) { filter = b.dataset.f; renderStock(); const f = view.querySelector('[data-f="' + filter + '"]'); if (f) f.focus(); } });
  }

  // ---------- Settings ----------
  function renderSettings() {
    view.innerHTML = '<div class="view"><div class="page-h"><p class="eyebrow">Mock screen</p><h1>Settings</h1></div><div class="grid two">' +
      '<section class="panel"><h2>Connect your shop <span class="badge">Not working yet</span></h2><p class="muted">This prototype only shows fake data. Real connections come in the MVP (read-only access).</p><div class="connect" style="margin-top:12px">' +
      '<button class="btn" data-nope="Shopify">Connect Shopify <span class="badge">Prototype</span></button>' +
      '<button class="btn" data-nope="WooCommerce">Connect WooCommerce <span class="badge">Prototype</span></button></div></section>' +
      '<section class="panel"><h2>Your brief</h2>' +
      '<div class="field"><label for="owner">Your first name</label><input id="owner" type="text" maxlength="24" value="' + esc(S.owner) + '" autocomplete="off"></div>' +
      '<div class="field"><label for="time">Brief time</label><input id="time" type="time" value="' + esc(S.time) + '"><p class="meta">Saved, but nothing is sent in this prototype.</p></div>' +
      '<div class="field"><span class="lbl" id="tone-l">Tone</span><div class="seg" role="radiogroup" aria-labelledby="tone-l"><label><input type="radio" name="tone" value="calm"' + (S.tone === 'calm' ? ' checked' : '') + '>Calm</label><label><input type="radio" name="tone" value="cheerful"' + (S.tone === 'cheerful' ? ' checked' : '') + '>Cheerful</label></div></div>' +
      '<div class="field"><span class="lbl" id="theme-l">Look</span><div class="seg" role="radiogroup" aria-labelledby="theme-l">' + ['auto', 'light', 'dark'].map(function (t) { return '<label><input type="radio" name="theme" value="' + t + '"' + (S.theme === t ? ' checked' : '') + '>' + t[0].toUpperCase() + t.slice(1) + '</label>'; }).join('') + '</div></div>' +
      '</section>' +
      '<section class="panel wide"><h2>Delivery <span class="badge">Off</span></h2><p class="muted">Email and push are switched off by default and not built yet. In the prototype you read the brief here.</p>' +
      '<div class="row" style="margin-top:10px"><button class="btn solid" disabled>Email brief (off)</button><button class="btn solid" disabled>Push notification (off)</button><button class="btn ghost" id="reset">Reset demo settings</button></div></section>' +
      '</div></div>';
    view.addEventListener('click', onNope);
    view.querySelector('#owner').addEventListener('input', function (e) { S.owner = e.target.value.trim() || defaults.owner; save(KEY, S); });
    view.querySelector('#time').addEventListener('change', function (e) { S.time = e.target.value || defaults.time; save(KEY, S); toast('Brief time saved (' + S.time + '). Nothing is scheduled in this prototype.'); });
    view.querySelectorAll('input[name=tone]').forEach(function (r) { r.addEventListener('change', function () { S.tone = r.value; save(KEY, S); toast(r.value === 'calm' ? 'Tone: calm' : 'Tone: cheerful. Check the Brief!'); }); });
    view.querySelectorAll('input[name=theme]').forEach(function (r) { r.addEventListener('change', function () { S.theme = r.value; save(KEY, S); applyTheme(); }); });
    view.querySelector('#reset').addEventListener('click', function () { S = Object.assign({}, defaults); done = {}; save(KEY, S); save(DONE, done); applyTheme(); renderSettings(); toast('Reset.'); });
  }
  function onNope(e) { const b = e.target.closest('[data-nope]'); if (b) toast(b.dataset.nope + ' is not connected: this prototype is not wired to any real shop.'); }

  // ---------- router ----------
  const routes = { brief: renderBrief, week: renderWeek, stock: renderStock, settings: renderSettings };
  function route(focus) {
    const r = (location.hash || '#brief').slice(1);
    const name = routes[r] ? r : 'brief';
    view.removeEventListener('click', onNope);
    routes[name]();
    document.querySelectorAll('.tabs a').forEach(function (a) { if (a.dataset.r === name) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
    document.title = { brief: 'Brief', week: 'Week', stock: 'Stock watch', settings: 'Settings' }[name] + ' · Shop Morning (prototype)';
    window.scrollTo(0, 0);
    if (focus) view.focus({ preventScroll: true });
  }
  window.addEventListener('hashchange', function () { route(true); });
  route(false);
})();
