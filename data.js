/* Shop Morning - fake data generator.
 * Everything here is FICTIONAL: a made-up home-goods shop, "Hazel & Hearth".
 * Deterministic: same seed -> same 90 days of orders, refunds and abandoned carts.
 * "Today" is fixed to 2026-12-08 so the prototype always tells the same story.
 */
(function (root) {
  'use strict';

  function rng(seed) { // mulberry32
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  const TODAY = '2026-12-08';
  const NDAYS = 90; // day 89 = yesterday

  // sku, name, category, price, cost, popularity weight, supplier lead time (days), target days of stock (today)
  const P = [
    ['CAN-CED', 'Cedar & Smoke Candle', 'Candles', 28, 9, 14, 10, 4.2],
    ['CAN-FIG', 'Fig Leaf Candle', 'Candles', 26, 8.5, 10, 10, 26],
    ['CAN-AMB', 'Amber Hearth Candle', 'Candles', 30, 9.5, 9, 10, 31],
    ['CAN-LIN', 'Linen Mist Candle', 'Candles', 24, 7.5, 7, 10, 44],
    ['CAN-ORA', 'Wild Orange Votive Set', 'Candles', 18, 5, 6, 8, 38],
    ['CAN-TAP', 'Beeswax Taper Pair', 'Candles', 16, 5.5, 6, 8, 52],
    ['CER-MUG', 'Speckle Mug', 'Ceramics', 22, 7, 12, 7, 6.4],
    ['CER-POR', 'Hazel Pour-Over Set', 'Ceramics', 48, 17, 5, 14, 11],
    ['CER-BOW', 'Stoneware Bowl', 'Ceramics', 26, 8, 8, 21, 34],
    ['CER-SAL', 'Salt Cellar', 'Ceramics', 18, 5, 4, 21, 60],
    ['CER-PLT', 'Serving Platter', 'Ceramics', 55, 19, 3, 28, 47],
    ['CER-VAS', 'Bud Vase', 'Ceramics', 20, 6, 6, 21, 29],
    ['CER-DIN', 'Dinner Plate Set', 'Ceramics', 90, 31, 2, 28, 70],
    ['CER-RAM', 'Ramekin Trio', 'Ceramics', 24, 7.5, 4, 21, 33],
    ['CER-TEA', 'Glazed Teapot', 'Ceramics', 52, 18, 3, 28, 41],
    ['LIN-NAP', 'Linen Napkins (set of 4)', 'Linen', 34, 11, 9, 14, 8.6],
    ['LIN-TEA', 'Linen Tea Towel', 'Linen', 16, 4.5, 8, 14, 27],
    ['LIN-THR', 'Stonewashed Throw', 'Linen', 85, 30, 3, 21, 36],
    ['LIN-PIL', 'Linen Pillow Cover', 'Linen', 38, 12, 5, 14, 22],
    ['LIN-RUN', 'Table Runner', 'Linen', 45, 14, 3, 14, 49],
    ['LIN-APR', 'Market Apron', 'Linen', 42, 13, 4, 14, 24],
    ['LIN-LAV', 'Lavender Sachet', 'Linen', 8, 2, 7, 7, 58],
    ['HRT-TRI', 'Cast Iron Trivet', 'Hearth', 20, 7, 4, 21, 43],
    ['HRT-DRY', 'Wool Dryer Balls', 'Hearth', 14, 4, 6, 5, 5.8],
    ['HRT-MAT', 'Matches in a Jar', 'Hearth', 12, 3.5, 7, 7, 17],
    ['HRT-SNU', 'Brass Candle Snuffer', 'Hearth', 19, 6, 4, 14, 55],
    ['HRT-SPN', 'Olive Wood Spoon Set', 'Hearth', 29, 9, 5, 14, 30],
    ['HRT-BSK', 'Kindling Basket', 'Hearth', 60, 22, 2, 21, 45],
    ['HRT-DIF', 'Reed Diffuser', 'Hearth', 32, 10, 6, 10, 19],
    ['CER-HLD', 'Ceramic Candle Holder', 'Ceramics', 25, 8, 5, 21, 25],
  ];

  const REFUND_REASONS = ['Changed mind', 'Arrived late', 'Wrong size', 'Damaged in transit', 'Not as described'];

  function dateOf(i) {
    const t = Date.UTC(2026, 11, 8) - (NDAYS - i) * 86400000;
    return new Date(t).toISOString().slice(0, 10);
  }

  function generate(seed) {
    const r = rng(seed == null ? 20261208 : seed);
    const normal = () => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r());

    const products = P.map(function (p) {
      return { sku: p[0], name: p[1], cat: p[2], price: p[3], cost: p[4], pop: p[5], lead: p[6], target: p[7], stock: 0 };
    });
    const bySku = {};
    products.forEach(function (p) { bySku[p.sku] = p; });

    const dates = [];
    for (let i = 0; i < NDAYS; i++) dates.push(dateOf(i));

    const dow = [1.05, 0.95, 0.9, 0.92, 0.97, 1.08, 1.2]; // Sun..Sat
    const orders = [];
    const carts = [];
    let oid = 4100;

    for (let day = 0; day < NDAYS; day++) {
      const wd = new Date(dates[day] + 'T00:00:00Z').getUTCDay();
      let mean = 34 * dow[wd] * (1 + 0.003 * day);
      if (day === 79) mean *= 1.5;   // Black Friday
      if (day === 80) mean *= 1.25;
      if (day === 89) mean *= 1.42;  // yesterday: Cedar & Smoke featured in the newsletter
      const n = Math.max(8, Math.round(mean + normal() * Math.sqrt(mean) * 0.9));

      const weights = products.map(function (p) {
        let w = p.pop;
        if (p.sku === 'CAN-CED' && day >= 88) w *= day === 89 ? 3.2 : 2;
        if (p.sku === 'LIN-NAP' && day >= 85 && day <= 88) w *= 2.5; // new sage colourway launched
        return w;
      });
      const wsum = weights.reduce(function (a, b) { return a + b; }, 0);

      for (let k = 0; k < n; k++) {
        const u = r();
        const nl = u < 0.55 ? 1 : u < 0.85 ? 2 : 3;
        const chosen = [];
        while (chosen.length < nl) {
          let x = r() * wsum, idx = 0;
          while (idx < weights.length - 1 && x > weights[idx]) { x -= weights[idx]; idx++; }
          if (chosen.indexOf(idx) < 0) chosen.push(idx);
        }
        const lines = chosen.map(function (idx) {
          const p = products[idx];
          return { sku: p.sku, qty: r() < 0.12 ? 2 : 1, price: p.price };
        });
        const total = lines.reduce(function (a, l) { return a + l.qty * l.price; }, 0);
        orders.push({ id: 'HH-' + (oid++), day: day, lines: lines, total: total });
      }

      const cnt = Math.round(n * 1.7 * (0.85 + 0.3 * r()));
      let value = cnt * (46 + 14 * r());
      if (day === 89) value *= 1.45;
      carts.push({ day: day, count: cnt, value: Math.round(value) });
    }

    // Refunds: ~2.5% of lines, requested 1-4 days after the order.
    const refunds = [];
    orders.forEach(function (o) {
      o.lines.forEach(function (l) {
        if (l.sku === 'LIN-NAP' && o.day >= 85 && o.day <= 88) return; // handled below
        if (r() < 0.025) {
          const rd = o.day + 1 + Math.floor(r() * 4);
          if (rd < NDAYS) refunds.push({ day: rd, orderId: o.id, sku: l.sku, qty: l.qty, amount: l.qty * l.price, reason: REFUND_REASONS[Math.floor(r() * REFUND_REASONS.length)] });
        }
      });
    });
    // Planted story: the new sage napkin batch looks different from the photos.
    let planted = 0;
    orders.forEach(function (o) {
      if (o.day < 85 || o.day > 88) return;
      o.lines.forEach(function (l) {
        if (l.sku !== 'LIN-NAP') return;
        if (r() < 0.38 && planted < 6) {
          planted++;
          refunds.push({ day: 89, orderId: o.id, sku: l.sku, qty: l.qty, amount: l.qty * l.price, reason: 'Colour differs from photo' });
        } else if (r() < 0.02) {
          refunds.push({ day: 89, orderId: o.id, sku: l.sku, qty: l.qty, amount: l.qty * l.price, reason: 'Changed mind' });
        }
      });
    });
    if (planted < 4) { // safety net so the story is always present
      orders.filter(function (o) { return o.day >= 85 && o.day <= 88; }).some(function (o) {
        return o.lines.some(function (l) {
          if (l.sku === 'LIN-NAP' && planted < 4) { planted++; refunds.push({ day: 89, orderId: o.id, sku: l.sku, qty: l.qty, amount: l.qty * l.price, reason: 'Colour differs from photo' }); }
          return planted >= 4;
        });
      });
    }

    // Stock on hand today = (last 14 days avg daily units) x target days of cover.
    const units14 = {};
    products.forEach(function (p) { units14[p.sku] = 0; });
    orders.forEach(function (o) {
      if (o.day >= NDAYS - 14) o.lines.forEach(function (l) { units14[l.sku] += l.qty; });
    });
    products.forEach(function (p) {
      p.stock = Math.max(1, Math.round((units14[p.sku] / 14) * p.target));
      delete p.target;
    });

    return {
      shop: { name: 'Hazel & Hearth', owner: 'Maren', currency: '€', tagline: 'Candles, ceramics & linen (fictional shop)' },
      today: TODAY,
      dates: dates,
      products: products,
      orders: orders,
      refunds: refunds,
      carts: carts,
    };
  }

  const api = { generate: generate, rng: rng, TODAY: TODAY, NDAYS: NDAYS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.ShopData = api;
})(typeof window !== 'undefined' ? window : globalThis);
