/* Shop Morning - insight rules.
 * Pure functions: data in, plain objects out. No DOM, no network, so this file
 * can later run unchanged in a Cloudflare Worker (or Node) on real shop data.
 *
 * Data shape expected (what a Shopify/WooCommerce sync would produce):
 *   { shop:{currency}, dates:['YYYY-MM-DD',...oldest..yesterday],
 *     products:[{sku,name,price,cost,lead,stock}],
 *     orders:[{id,day,lines:[{sku,qty,price}],total}],
 *     refunds:[{day,sku,qty,amount,reason}],
 *     carts:[{day,count,value}] }
 * "day" is an index into dates; the last index is yesterday.
 *
 * THE RULES (also documented in README.md):
 *  R1 revenue   z-score of yesterday vs the same weekday in the previous 4 weeks (28 days).
 *  R2 bestseller top product by revenue yesterday; "x usual" = yesterday units / its 28-day daily mean.
 *  R3 stock     days-of-stock = stock on hand / average daily units of the last 14 days.
 *               Urgent if days < supplier lead time; soon if < lead + 7 days safety.
 *  R4 returns   per product: refunds yesterday vs its trailing 28-day daily mean; flag if >=3 and z >= 3.
 *  R5 carts     abandoned-cart value yesterday vs same-weekday mean (z-score); recoverable = 10% (assumption).
 *  R6 action    candidates get a money impact; the biggest wins and gets a plain-English "why".
 */
(function (root) {
  'use strict';

  const CFG = {
    weeks: 4,            // same-weekday baseline length
    stockWindow: 14,     // days used for average daily units
    safetyDays: 7,       // buffer on top of supplier lead time
    soonDays: 7,         // "about to run out" threshold for the card
    zFloorPct: 0.10,     // sd never smaller than 10% of the mean (4 samples can be freakishly calm)
    returnsMinCount: 3,
    returnsZ: 3,
    recoveryRate: 0.10,  // assumed share of abandoned value a reminder email wins back
    coverDays: 28,       // reorder to cover lead time + this many days
  };

  const DAYNAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const sum = function (a) { return a.reduce(function (x, y) { return x + y; }, 0); };
  const mean = function (a) { return a.length ? sum(a) / a.length : 0; };
  const sd = function (a) { const m = mean(a); return Math.sqrt(mean(a.map(function (x) { return (x - m) * (x - m); }))); };
  const r1 = function (x) { return Math.round(x * 10) / 10; };
  const money = function (n, cur) { return (cur || '') + Math.round(n).toLocaleString('en-GB'); };
  const plural = function (n, one, many) { return n + ' ' + (n === 1 ? one : many || one + 's'); };

  function weekday(data, day) { return new Date(data.dates[day] + 'T00:00:00Z').getUTCDay(); }

  // The previous `weeks` same-weekday values of a series, before index `day`.
  function sameWeekday(series, day, weeks) {
    const out = [];
    for (let k = 1; k <= (weeks || CFG.weeks); k++) if (day - 7 * k >= 0) out.push(series[day - 7 * k]);
    return out;
  }

  // z = (value - mean) / max(sd, 10% of mean). Explainable: "how many usual-wobbles away".
  function zscore(value, base) {
    const m = mean(base);
    const s = Math.max(sd(base), m * CFG.zFloorPct, 1e-9);
    return { mean: m, sd: s, z: (value - m) / s };
  }

  function index(data) {
    const N = data.dates.length;
    const zeros = function () { return new Array(N).fill(0); };
    const rev = zeros(), ord = zeros(), refAmt = zeros(), cartVal = zeros();
    const units = {}, prodRev = {}, refCnt = {};
    data.products.forEach(function (p) { units[p.sku] = zeros(); prodRev[p.sku] = zeros(); refCnt[p.sku] = zeros(); });
    data.orders.forEach(function (o) {
      rev[o.day] += o.total; ord[o.day] += 1;
      o.lines.forEach(function (l) { units[l.sku][o.day] += l.qty; prodRev[l.sku][o.day] += l.qty * l.price; });
    });
    data.refunds.forEach(function (f) { refAmt[f.day] += f.amount; refCnt[f.sku][f.day] += f.qty; });
    data.carts.forEach(function (c) { cartVal[c.day] = c.value; });
    const aov = rev.map(function (v, i) { return ord[i] ? v / ord[i] : 0; });
    const byName = {};
    data.products.forEach(function (p) { byName[p.sku] = p; });
    return { N: N, rev: rev, ord: ord, aov: aov, refAmt: refAmt, cartVal: cartVal, units: units, prodRev: prodRev, refCnt: refCnt, bySku: byName };
  }

  function stockTable(data, ix) {
    const day = ix.N - 1;
    return data.products.map(function (p) {
      const u = ix.units[p.sku];
      const avg = mean(u.slice(day + 1 - CFG.stockWindow, day + 1));
      const daysLeft = avg > 0 ? p.stock / avg : Infinity;
      let status = 'ok';
      if (daysLeft < p.lead) status = 'urgent';
      else if (daysLeft < p.lead + CFG.safetyDays) status = 'soon';
      const need = Math.max(0, Math.ceil(avg * (p.lead + CFG.coverDays)) - p.stock);
      const orderInDays = daysLeft - p.lead; // negative: already late
      return {
        sku: p.sku, name: p.name, cat: p.cat, stock: p.stock, lead: p.lead,
        avgDaily: avg, daysLeft: daysLeft, status: status,
        reorderQty: need, orderInDays: orderInDays,
        dailyRevenue: avg * p.price,
        hint: reorderHint(p, avg, daysLeft, status, need, orderInDays),
      };
    }).sort(function (a, b) { return a.daysLeft - b.daysLeft; });
  }

  function reorderHint(p, avg, daysLeft, status, need, orderInDays) {
    if (!isFinite(daysLeft)) return 'Not selling lately. No reorder needed.';
    if (status === 'urgent') {
      const gap = Math.ceil(p.lead - daysLeft);
      return 'Order today: about ' + need + ' units. Supplier takes ' + p.lead + ' days, you will likely be out for ~' + gap + ' days.';
    }
    if (status === 'soon') {
      const d = Math.max(0, Math.floor(orderInDays));
      return 'Order ' + (d === 0 ? 'today' : 'within ' + plural(d, 'day')) + ' (about ' + need + ' units) to avoid a gap.';
    }
    return 'Comfortable. Next reorder in about ' + Math.floor(orderInDays) + ' days.';
  }

  function brief(data, ix, st) {
    const day = ix.N - 1;
    const cur = data.shop.currency;
    const wdName = DAYNAMES[weekday(data, day)];
    const cards = [];

    // R1 revenue
    const rz = zscore(ix.rev[day], sameWeekday(ix.rev, day));
    const rPct = Math.round((ix.rev[day] / rz.mean - 1) * 100);
    cards.push({
      id: 'revenue', kind: 'revenue', order: 0,
      tone: rz.z >= 1 ? 'good' : rz.z <= -1 ? 'alert' : 'info',
      score: Math.min(1, Math.abs(rz.z) / 3) + 0.3,
      label: 'Yesterday’s revenue',
      big: money(ix.rev[day], cur),
      sub: (rPct >= 0 ? '+' : '') + rPct + '% vs a typical ' + wdName + ' (' + money(rz.mean, cur) + ')',
      chip: rz.z >= 1.5 ? 'Unusually strong' : rz.z >= 0.5 ? 'A bit above usual' : rz.z <= -1.5 ? 'Unusually quiet' : rz.z <= -0.5 ? 'A bit below usual' : 'Right on a normal day',
      spark: { values: ix.rev.slice(-14), highlight: 13 },
      detail: plural(ix.ord[day], 'order') + ', average ' + money(ix.aov[day], cur) + ' each.',
      rule: 'R1. Yesterday (' + money(ix.rev[day], cur) + ') compared with the same weekday over the previous 4 weeks (mean ' + money(rz.mean, cur) + ', typical wobble ' + money(rz.sd, cur) + '). z = ' + r1(rz.z) + '. We call it notable from |z| ≥ 1.5.',
      z: rz.z,
    });

    // R2 best seller
    let top = null;
    data.products.forEach(function (p) {
      const v = ix.prodRev[p.sku][day];
      if (!top || v > top.v) top = { p: p, v: v };
    });
    const tu = ix.units[top.p.sku];
    const tUsual = mean(tu.slice(day - 28, day));
    const ratio = tUsual > 0 ? tu[day] / tUsual : 1;
    const share = Math.round((top.v / ix.rev[day]) * 100);
    cards.push({
      id: 'bestseller', kind: 'bestseller', order: 1,
      tone: ratio >= 1.8 ? 'good' : 'info',
      score: Math.min(1, ratio / 3) * 0.8 + 0.1,
      label: 'Best seller',
      big: top.p.name,
      sub: plural(tu[day], 'unit') + ' sold, ' + r1(ratio) + '× its usual day',
      chip: share + '% of yesterday’s revenue',
      spark: { values: tu.slice(-14), highlight: 13 },
      detail: ratio >= 1.8 ? 'Something pushed it (a newsletter? a post?). Worth checking it is in stock.' : 'A steady favourite.',
      rule: 'R2. Top product by revenue yesterday. "× usual" = units yesterday divided by its average daily units over the 28 days before.',
      sku: top.p.sku,
    });

    // R3 stock
    const risky = st.filter(function (s) { return s.daysLeft <= CFG.soonDays; });
    const urgent = st.filter(function (s) { return s.status === 'urgent'; });
    const riskyUrgent = risky.filter(function (s) { return s.status === 'urgent'; }).length;
    cards.push({
      id: 'stock', kind: 'stock', order: 2,
      tone: urgent.length ? 'alert' : risky.length ? 'warn' : 'good',
      score: risky.length ? Math.min(1, 0.55 + 0.15 * risky.length) : 0.1,
      label: 'About to run out',
      big: risky.length ? plural(risky.length, 'product') : 'All good',
      sub: risky.length ? 'less than a week of stock left' : 'Nothing runs out in the next week',
      items: risky.slice(0, 4).map(function (s) { return { name: s.name, daysLeft: s.daysLeft, stock: s.stock, status: s.status, lead: s.lead }; }),
      chip: riskyUrgent ? riskyUrgent + (riskyUrgent === 1 ? ' sells' : ' sell') + ' out before a reorder could arrive' : '',
      rule: 'R3. Days of stock = units on hand ÷ average daily units of the last 14 days. Red when that is shorter than the supplier lead time, amber within lead time + 7 days.',
    });

    // R4 returns
    let worst = null;
    data.products.forEach(function (p) {
      const series = ix.refCnt[p.sku];
      const obs = series[day];
      const base = series.slice(day - 28, day);
      const m = mean(base);
      const s = Math.max(sd(base), Math.sqrt(m), 0.5);
      const z = (obs - m) / s;
      if (!worst || z > worst.z) worst = { p: p, obs: obs, m: m, z: z };
    });
    const flagged = worst.obs >= CFG.returnsMinCount && worst.z >= CFG.returnsZ;
    let reasonTxt = '', refundValue = 0;
    if (flagged) {
      const rs = data.refunds.filter(function (f) { return f.day === day && f.sku === worst.p.sku; });
      refundValue = sum(rs.map(function (f) { return f.amount; }));
      const counts = {};
      rs.forEach(function (f) { counts[f.reason] = (counts[f.reason] || 0) + 1; });
      const top1 = Object.keys(counts).sort(function (a, b) { return counts[b] - counts[a]; })[0];
      reasonTxt = counts[top1] + ' of ' + rs.length + ' say: “' + top1 + '”';
    }
    const totalRef = data.refunds.filter(function (f) { return f.day === day; }).length;
    cards.push({
      id: 'returns', kind: 'returns', order: 3,
      tone: flagged ? 'alert' : 'good',
      score: flagged ? 0.9 : 0.15,
      label: 'Returns & refunds',
      big: flagged ? plural(worst.obs, 'refund') + ' on ' + worst.p.name : 'Nothing unusual',
      sub: flagged ? 'usually about ' + (worst.m < 0.1 ? 'none' : r1(worst.m) + ' a day') + ' for this product' : plural(totalRef, 'refund') + ' yesterday, in the normal range',
      chip: flagged ? reasonTxt : '',
      detail: flagged ? money(refundValue, cur) + ' refunded yesterday on this one product.' : '',
      rule: 'R4. Per product: refunded units yesterday vs its daily mean over the previous 28 days (sd floored at √mean or 0.5). Flagged when ≥ 3 refunds and z ≥ 3. Here z = ' + r1(worst.z) + ' for ' + worst.p.name + '.',
      sku: worst.p.sku, flagged: flagged,
    });

    // R5 abandoned carts
    const cz = zscore(ix.cartVal[day], sameWeekday(ix.cartVal, day));
    const cartRow = data.carts[day];
    const recover = ix.cartVal[day] * CFG.recoveryRate;
    cards.push({
      id: 'carts', kind: 'carts', order: 4,
      tone: cz.z >= 1.5 ? 'warn' : 'info',
      score: Math.min(1, Math.abs(cz.z) / 3) + 0.2,
      label: 'Abandoned carts',
      big: money(ix.cartVal[day], cur),
      sub: plural(cartRow.count, 'cart') + ' left behind, ' + (cz.z >= 0.5 ? 'above' : cz.z <= -0.5 ? 'below' : 'near') + ' the usual ' + money(cz.mean, cur),
      chip: '≈ ' + money(recover, cur) + ' could come back',
      spark: { values: ix.cartVal.slice(-14), highlight: 13 },
      rule: 'R5. Abandoned-cart value yesterday vs the same weekday over 4 weeks (z = ' + r1(cz.z) + '). "Could come back" assumes a reminder email wins back ' + Math.round(CFG.recoveryRate * 100) + '% (an assumption, to be measured per shop).',
      z: cz.z,
    });

    // pick 3-5: revenue first, then by score, keep those that matter (>= 0.3), min 3 total
    const rest = cards.slice(1).sort(function (a, b) { return b.score - a.score; });
    const chosen = [cards[0]];
    rest.forEach(function (c) { if (c.score >= 0.3 && chosen.length < 5) chosen.push(c); });
    rest.forEach(function (c) { if (chosen.length < 3 && chosen.indexOf(c) < 0) chosen.push(c); });

    // R6 action
    const cands = [];
    urgent.forEach(function (s) {
      const outDays = Math.ceil(s.lead - s.daysLeft);
      const impact = s.dailyRevenue * outDays;
      cands.push({
        kind: 'reorder', impact: impact, sku: s.sku,
        title: 'Reorder ' + s.name + ' today',
        why: 'You sell about ' + r1(s.avgDaily) + ' a day and have ' + s.stock + ' left (' + r1(s.daysLeft) + ' days). Your supplier needs ' + s.lead + ' days, so without an order today you would be sold out for ~' + outDays + ' days, roughly ' + money(impact, cur) + ' of sales.',
        impactText: '~' + money(impact, cur) + ' of sales protected',
        steps: 'Suggested quantity: ' + s.reorderQty + ' units (covers the lead time plus ' + CFG.coverDays + ' days).',
      });
    });
    if (worst.obs >= CFG.returnsMinCount && flagged) {
      const impact = refundValue * 7;
      cands.push({
        kind: 'returns', impact: impact, sku: worst.p.sku,
        title: 'Check ' + worst.p.name + ' before more orders ship',
        why: plural(worst.obs, 'refund') + ' yesterday against a normal ~0 (' + reasonTxt + '). If it is a listing or batch problem, every new order is a future refund. Rough cost if it continues a week: ' + money(impact, cur) + '.',
        impactText: '~' + money(impact, cur) + ' of refunds avoided',
        steps: 'Compare the product photos with a real unit, then fix the listing or pause the ad.',
      });
    }
    if (cz.z >= 1) {
      cands.push({
        kind: 'carts', impact: recover, sku: null,
        title: 'Send a gentle reminder to yesterday’s abandoned carts',
        why: money(ix.cartVal[day], cur) + ' was left in carts, more than a usual ' + wdName + '. A friendly reminder typically wins back a few percent; at ' + Math.round(CFG.recoveryRate * 100) + '% that is about ' + money(recover, cur) + '.',
        impactText: '~' + money(recover, cur) + ' possible',
        steps: 'Use your shop’s built-in abandoned-cart email, if you have not already.',
      });
    }
    cands.sort(function (a, b) { return b.impact - a.impact; });
    const action = cands[0] || {
      kind: 'none', impact: 0, title: 'No fires today. Enjoy your coffee.',
      why: 'No stock gaps, no refund spike and no unusual cart behaviour. A good day to improve one product photo.',
      impactText: '', steps: '',
    };

    return {
      date: data.dates[day], weekday: wdName, cards: chosen, action: action,
      alternatives: cands.slice(1, 3).map(function (c) { return c.title; }),
      mood: rz.z >= 1 ? 'good' : rz.z <= -1 ? 'quiet' : 'steady',
    };
  }

  function week(data, ix) {
    const N = ix.N, cur = data.shop.currency;
    const span = function (arr, from, to) { return arr.slice(N - from, N - to); };
    const rev7 = sum(span(ix.rev, 7, 0)), revP = sum(span(ix.rev, 14, 7));
    const ord7 = sum(span(ix.ord, 7, 0)), ordP = sum(span(ix.ord, 14, 7));
    const aov7 = ord7 ? rev7 / ord7 : 0, aovP = ordP ? revP / ordP : 0;
    const pct = function (a, b) { return b ? Math.round((a / b - 1) * 100) : 0; };
    const top = data.products.map(function (p) {
      const r = sum(span(ix.prodRev[p.sku], 7, 0));
      return { name: p.name, value: r, prev: sum(span(ix.prodRev[p.sku], 14, 7)), units: sum(span(ix.units[p.sku], 7, 0)) };
    }).sort(function (a, b) { return b.value - a.value; }).slice(0, 6);
    const labels = data.dates.slice(-14).map(function (d) { return DAYNAMES[new Date(d + 'T00:00:00Z').getUTCDay()].slice(0, 1) + ' ' + d.slice(8); });
    return {
      currency: cur, labels: labels,
      revenue: ix.rev.slice(-14), orders: ix.ord.slice(-14), aov: ix.aov.slice(-14),
      totals: {
        revenue: { now: rev7, prev: revP, pct: pct(rev7, revP) },
        orders: { now: ord7, prev: ordP, pct: pct(ord7, ordP) },
        aov: { now: aov7, prev: aovP, pct: pct(aov7, aovP) },
      },
      top: top,
    };
  }

  function analyze(data) {
    const ix = index(data);
    const stock = stockTable(data, ix);
    return { brief: brief(data, ix, stock), week: week(data, ix), stock: stock, config: CFG };
  }

  const api = { analyze: analyze, zscore: zscore, sameWeekday: sameWeekday, CONFIG: CFG };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Insights = api;
})(typeof window !== 'undefined' ? window : globalThis);
