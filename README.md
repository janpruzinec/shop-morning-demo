# Shop Morning (prototype)

A 60-second morning brief for small e-shop owners (Shopify / WooCommerce, 1-10 people, no analyst). A friendly original mascot, **Fennel the fox**, reads yesterday's numbers and says what matters today, plus one suggested action with a "why".

Status: **prototype.** Runs locally, makes no network calls, and uses only made-up data.

## How to open

- Double-click `index.html`, or
- `python3 -m http.server 9555` in this folder, then open http://localhost:9555/

Pages: `index.html` (Brief, Week, Stock watch, Settings via tabs) and `landing.html` (pitch page draft; not published, `noindex`).

No build step, no npm, no CDN. Plain HTML/CSS/JS, system fonts, inline SVG charts. Light and dark (follows system, or choose in Settings), respects `prefers-reduced-motion`.

## Files

| File | Role |
| --- | --- |
| `data.js` | Seeded fake dataset generator (fictional shop "Hazel & Hearth") |
| `insights.js` | **All the rules.** Pure functions, no DOM; runs in browser or Node/Worker |
| `charts.js` | Tiny SVG chart helpers (sparkline, bars, line, horizontal bars) |
| `mascot.js` | Fennel the fox, inline SVG, "calm" and "cheerful" moods |
| `app.js`, `styles.css`, `index.html` | UI |
| `landing.html` | Pitch page |

## What is faked

Everything. `data.js` generates 90 days of orders for 30 products of a made-up home-goods store (candles, ceramics, linen, hearth), with a seeded random generator, so the same story appears every time. "Today" is fixed to 2026-12-08. Planted story: a newsletter lifted Cedar & Smoke Candle (now low on stock), yesterday revenue was unusually strong, a new napkin colourway is being refunded ("colour differs from photo"), and abandoned carts jumped. Connect buttons, email/push delivery and reminders are mock-ups and clearly labelled as not working. Settings (name, tone, time, theme) and "mark as done" are saved in `localStorage` only.

## The insight rules (`insights.js`)

Config lives in `CFG` at the top of the file.

1. **R1 Revenue.** z = (yesterday - mean) / sd over the same weekday in the previous 4 weeks (28 days). sd is floored at 10% of the mean, because 4 samples can look freakishly calm. Notable from |z| >= 1.5.
2. **R2 Best seller.** Top product by revenue yesterday; "x usual" = yesterday units / its average daily units over the 28 days before.
3. **R3 Stock.** days of stock = stock on hand / average daily units of the last 14 days. Urgent if shorter than the supplier lead time, soon if shorter than lead time + 7 days. Reorder quantity covers lead time + 28 days. The "about to run out" card lists products with <= 7 days.
4. **R4 Returns spike.** Per product, refunded units yesterday vs its daily mean over 28 days (sd floored at sqrt(mean) or 0.5). Flag when >= 3 refunds and z >= 3. Shows the most common refund reason.
5. **R5 Abandoned carts.** Value yesterday vs the same weekday mean (z-score). "Could come back" assumes a 10% recovery rate (an assumption to measure).
6. **R6 One action.** Candidates (reorder, check a product, send cart reminder) each get a money impact: lost sales until restock for reorders, 7 days of the refund rate for returns, 10% of cart value for carts. The largest wins; its "why" line states the numbers.
7. **Card selection.** Revenue always first; others ranked by a score, those with score >= 0.3 kept, 3 to 5 cards total.

Every card has a "How do we know?" line printing the rule and the z-score. No black box.

## MVP plan

Goal: one real shop (a friendly beta) gets a real brief by email or in a web page, read-only, for a week.

1. **Repo and runtime.** Cloudflare Worker (module syntax) with a `scheduled` handler (Cron Trigger every 15 min; per shop, run when the local brief time is due) and a `fetch` handler for the web view. KV or D1 for shop config and cached daily aggregates.
2. **Move `insights.js` as is** into the Worker (it already takes plain data). Keep the same data shape as `data.js` as the internal contract.
3. **Shopify connector (read-only).** Custom app or OAuth with scopes `read_orders`, `read_products`, `read_inventory` (add `read_customers` only if needed). Use the Admin GraphQL API; pull orders from the last 90 days once (bulk operation), then daily incremental by `updated_at`. Refunds come with orders (`refunds`). Abandoned checkouts: `abandonedCheckouts` query (check scope needs and plan availability).
4. **WooCommerce connector (read-only).** REST API v3 with a read-only key: `/orders`, `/products`, `/orders/<id>/refunds`, `/reports`. Paginate with `after`/`modified_after`. Needs a site with HTTPS; abandoned carts require a plugin, so treat as optional for Woo.
5. **Normalise** both into the internal shape (`orders`, `lines`, `refunds`, `carts`, `products` with `stock` and `lead` days). Lead time is not in either platform: ask the owner once per supplier or default to 14 days and let them edit.
6. **Compute** with `insights.analyze(data)` into a JSON of cards plus one action.
7. **Write the text.** Send the computed numbers (never raw customer data) to the Claude API with a short system prompt: tone (calm or cheerful), at most 25 words per card, never invent numbers, use only fields provided. Validate that every number in the output appears in the input; fall back to the template strings from `insights.js` if not.
8. **Delivery.** Web page first (the current UI reading from the Worker). Email (e.g. a transactional email service) and web push are **OFF by default**, enabled per shop only after an explicit opt-in.
9. **Safety.** Encrypt tokens, read-only scopes only, no write calls, a "disconnect and delete my data" button, store aggregates rather than customer details.
10. **Beta.** 3 to 5 shops, check opens and replies, ask "did this change a decision?" after a week.

## Product questions to validate

- Do owners actually open a brief every morning, and at what time? Is 60 seconds the right length?
- Which of the five cards would they miss most? Which are noise?
- Is a suggested action useful, or too presumptuous? Does the "why" earn trust?
- Do they trust stock numbers without supplier lead times? Will they enter lead times?
- Is the mascot charming or childish for a business tool? Does tone (calm vs cheerful) matter?
- Email, web or push: where do they want to read it?
- Will they connect a shop with read-only access? What do they fear about it?
- What would they pay (per month) and what do they use today instead (Shopify analytics, Google Analytics, nothing)?
- Is a z-score vs same weekday good enough for small shops with a few orders a day, or do we need weekly or monthly baselines?
- Which platforms and markets first (Shopify vs Woo; EUR/CZK/USD; languages)?

## Licence

MIT
