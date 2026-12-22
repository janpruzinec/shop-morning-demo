/* Tiny inline-SVG chart helpers (no libraries). Colours via CSS classes in styles.css. */
(function (root) {
  'use strict';
  const esc = function (s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  const max = function (a) { return Math.max.apply(null, a); };
  const min = function (a) { return Math.min.apply(null, a); };

  function spark(values, o) {
    o = o || {};
    const w = o.w || 300, h = o.h || 44, pad = 4;
    const lo = min(values), hi = max(values), span = hi - lo || 1;
    const pts = values.map(function (v, i) {
      return [pad + (i * (w - 2 * pad)) / (values.length - 1), h - pad - ((v - lo) / span) * (h - 2 * pad)];
    });
    const d = pts.map(function (p, i) { return (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1); }).join(' ');
    const last = pts[pts.length - 1];
    return '<svg class="spark" viewBox="0 0 ' + w + ' ' + h + '" role="img" aria-label="' + esc(o.label || 'Trend, last 14 days') + '">' +
      '<path class="c-area" d="' + d + ' L' + last[0] + ' ' + (h - pad) + ' L' + pts[0][0] + ' ' + (h - pad) + 'Z"/>' +
      '<path class="c-line" d="' + d + '" fill="none"/>' +
      '<circle class="c-dot" cx="' + last[0].toFixed(1) + '" cy="' + last[1].toFixed(1) + '" r="3.2"/></svg>';
  }

  // Vertical bars. opts: labels[], hi (index of highlighted bar), prevCut (bars before this index are "previous week"), fmt
  function bars(values, o) {
    const w = 340, h = 170, padL = 6, padB = 22, padT = 16;
    const hi = max(values) * 1.1, bw = (w - padL * 2) / values.length;
    let s = '<svg class="chart" viewBox="0 0 ' + w + ' ' + h + '" role="img" aria-label="' + esc(o.aria || 'Bar chart') + '">';
    s += '<line class="c-axis" x1="0" x2="' + w + '" y1="' + (h - padB) + '" y2="' + (h - padB) + '"/>';
    values.forEach(function (v, i) {
      const bh = (v / hi) * (h - padB - padT), x = padL + i * bw + bw * 0.14;
      const cls = o.cut != null && i < o.cut ? 'c-bar c-prev' : 'c-bar' + (i === values.length - 1 ? ' c-hi' : '');
      s += '<rect class="' + cls + '" x="' + x.toFixed(1) + '" y="' + (h - padB - bh).toFixed(1) + '" width="' + (bw * 0.72).toFixed(1) + '" height="' + bh.toFixed(1) + '" rx="3"><title>' + esc(o.labels[i] + ': ' + o.fmt(v)) + '</title></rect>';
      if (i % 2 === (values.length - 1) % 2) s += '<text class="c-text" x="' + (x + bw * 0.36).toFixed(1) + '" y="' + (h - 6) + '" text-anchor="middle">' + esc(o.labels[i].slice(2)) + '</text>';
    });
    s += '<text class="c-text c-val" x="' + (w - 4) + '" y="12" text-anchor="end">' + esc(o.fmt(values[values.length - 1])) + ' yesterday</text>';
    return s + '</svg>';
  }

  // Line with soft area. Axis min/max labelled.
  function line(values, o) {
    const w = 340, h = 150, padL = 8, padR = 8, padB = 22, padT = 22;
    let lo = min(values), hi = max(values);
    const m = (hi - lo) * 0.2 || hi * 0.1 || 1; lo -= m; hi += m;
    const pts = values.map(function (v, i) {
      return [padL + (i * (w - padL - padR)) / (values.length - 1), padT + (1 - (v - lo) / (hi - lo)) * (h - padT - padB)];
    });
    const d = pts.map(function (p, i) { return (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1); }).join(' ');
    let s = '<svg class="chart" viewBox="0 0 ' + w + ' ' + h + '" role="img" aria-label="' + esc(o.aria || 'Line chart') + '">';
    s += '<line class="c-axis" x1="0" x2="' + w + '" y1="' + (h - padB) + '" y2="' + (h - padB) + '"/>';
    s += '<path class="c-area" d="' + d + ' L' + pts[pts.length - 1][0] + ' ' + (h - padB) + ' L' + pts[0][0] + ' ' + (h - padB) + 'Z"/><path class="c-line" d="' + d + '" fill="none"/>';
    pts.forEach(function (p, i) {
      s += '<circle class="c-pt' + (i === pts.length - 1 ? ' c-dot' : '') + '" cx="' + p[0].toFixed(1) + '" cy="' + p[1].toFixed(1) + '" r="' + (i === pts.length - 1 ? 3.6 : 2.2) + '"><title>' + esc(o.labels[i] + ': ' + o.fmt(values[i])) + '</title></circle>';
    });
    s += '<text class="c-text" x="' + padL + '" y="' + (h - 6) + '">' + esc(o.labels[0]) + '</text>';
    s += '<text class="c-text" x="' + (w - padR) + '" y="' + (h - 6) + '" text-anchor="end">' + esc(o.labels[o.labels.length - 1]) + '</text>';
    s += '<text class="c-text c-val" x="' + (w - padR) + '" y="12" text-anchor="end">' + esc(o.fmt(values[values.length - 1])) + ' yesterday</text>';
    return s + '</svg>';
  }

  // Horizontal bars with a previous-week tick. items: [{label,value,prev}]
  function hbars(items, o) {
    const w = 340, rowH = 38, h = items.length * rowH + 4, labW = 0;
    const hi = max(items.map(function (i) { return Math.max(i.value, i.prev || 0); })) * 1.05;
    let s = '<svg class="chart" viewBox="0 0 ' + w + ' ' + h + '" role="img" aria-label="' + esc(o.aria || 'Top products') + '">';
    items.forEach(function (it, i) {
      const y = i * rowH + 2, bw = (it.value / hi) * (w - labW - 4), px = (it.prev / hi) * (w - labW - 4);
      s += '<text class="c-text c-lab" x="0" y="' + (y + 12) + '">' + esc(it.label) + '</text>';
      s += '<text class="c-text c-val" x="' + w + '" y="' + (y + 12) + '" text-anchor="end">' + esc(o.fmt(it.value)) + '</text>';
      s += '<rect class="c-track" x="0" y="' + (y + 18) + '" width="' + w + '" height="10" rx="5"/>';
      s += '<rect class="c-bar c-hi" x="0" y="' + (y + 18) + '" width="' + Math.max(bw, 4).toFixed(1) + '" height="10" rx="5"><title>' + esc(it.label + ': ' + o.fmt(it.value) + ' (last week ' + o.fmt(it.prev) + ')') + '</title></rect>';
      s += '<rect class="c-tick" x="' + Math.max(px - 1, 0).toFixed(1) + '" y="' + (y + 15) + '" width="2.5" height="16" rx="1"/>';
    });
    return s + '</svg>';
  }

  const api = { spark: spark, bars: bars, line: line, hbars: hbars, esc: esc };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Charts = api;
})(typeof window !== 'undefined' ? window : globalThis);
