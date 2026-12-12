#!/usr/bin/env node
/**
 * Zero-dependency mock of the API gateway, so the storefront can be developed and demoed without
 * Postgres/Redis/Kafka/16 containers:
 *
 *     npm run mock            # http://localhost:8080
 *     npm run dev             # in another terminal
 *
 * It follows the REAL backend contract (see docs/api-contracts.md): filtered/paged catalogue, facets, batch live
 * stock + SSE with named events, atomic cart replace, Idempotency-Key on POST /orders, order ownership (403),
 * the abandoned-hold sweep, and a payment webhook verified with HMAC-SHA256. State is in memory.
 *
 * Demo logins (password Password@123): customer@shop.test, retailer@shop.test, bulk@shop.test, admin@shop.test
 * Simulate a payment:  POST /api/v1/payments/webhook  with header X-Webhook-Signature = hex HMAC-SHA256(body, WEBHOOK_SECRET)
 * or start with AUTO_PAY_MS=8000 to confirm every payment automatically.
 */
import http from 'node:http';
import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';

const PORT = Number(process.env.PORT || 8080);
const ORIGIN = process.env.CORS_ORIGIN || 'http://localhost:3000';
const DELAY = Number(process.env.MOCK_LATENCY_MS || 0);
const SECRET = process.env.WEBHOOK_SECRET || 'dev-only-webhook-secret-change-me';
const HOLD_MS = Number(process.env.HOLD_MS || 300_000);          // shopper-facing hold (5 min)
const SWEEP_AFTER_MS = HOLD_MS + 30_000;                          // sweeper cutoff (same +30s as order-service)
const AUTO_PAY_MS = process.env.AUTO_PAY_MS ? Number(process.env.AUTO_PAY_MS) : 0;

const NOW = Date.now(), day = 86400000;
const P = (n, sku, name, brand, category, price, mrp, description, ageDays, stock) => ({
  product: { id: `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`, sku, name, brand, category, price, mrp, description, retailerId: '22222222-2222-4222-8222-222222222222', active: true, updatedAt: new Date(NOW - ageDays * day).toISOString() },
  stock,
});
const CATALOG = [
  P(1, 'NEON-JKT', 'Cyber-Jacket with LED Piping', 'Neon Styles', 'Apparel', 199.99, 299.99, 'A glowing neon jacket with built-in LEDs. Water-resistant shell, reflective seams and a rechargeable battery pack in the hem pocket.', 1, 50),
  P(2, 'NEON-SNK', 'Cyber High-Top Sneakers', 'Neon Styles', 'Footwear', 129.5, 179, 'High-top sneakers with customizable neon soles. Cushioned air unit, breathable mesh upper and a lace-lock system.', 2, 200),
  P(3, 'NEON-VSR', 'Cyber Visor Sunglasses', 'Neon Styles', 'Accessories', 49.99, 79.99, 'A futuristic glowing visor for the ultimate cyberpunk look. UV400 lenses, flexible frame.', 3, 7),
  P(4, 'RETRO-CAS', 'Retro Portable Cassette Player', 'Retro Tech', 'Electronics', 85, 110, 'A sleek 1980s style portable cassette player with auto-reverse and a built-in tuner.', 4, 30),
  P(5, 'RETRO-ARC', 'Mini Wooden Arcade Cabinet', 'Retro Tech', 'Gaming', 299.99, 379.99, 'Miniature wooden arcade cabinet with 60 classic games, a real joystick and a CRT-style screen.', 5, 3),
  P(6, 'RETRO-CRT', 'Vintage Beige CRT Monitor', 'Retro Tech', 'Electronics', 150, 150, 'A classic vintage beige CRT computer monitor from the 1990s, refurbished and tested.', 6, 5),
  P(7, 'SKU-001', 'Neon Noise-Cancelling Headphones', 'Volt Audio', 'Electronics', 89.99, 139.99, 'Noise-cancelling over-ear headphones with 40-hour battery life and customisable light rings.', 7, 100),
  P(8, 'SKU-002', 'Neon Trail Running Shoes', 'Stride Labs', 'Footwear', 64.5, 99, 'Lightweight trail running shoes with a grippy outsole and glow-in-the-dark accents.', 8, 0),
  P(9, 'SKU-003', 'Neon-Drip Espresso Machine', 'Neon Drip', 'Home', 249, 329, 'Compact home espresso machine with a 15-bar pump, steam wand and programmable shots.', 9, 20),
  P(10, 'NEON-HOD', 'Cyberpunk Stealth Tech-Hoodie', 'Neon Styles', 'Apparel', 149, 199, 'Water-resistant softshell tech-hoodie with magnetic headphone loops, discreet arm stash pockets, and ambient glow trim.', 2, 45),
  P(11, 'VOLT-KB1', 'Volt Cyber-Deck Mechanical Keyboard', 'Volt Audio', 'Gaming', 179.99, 229.99, 'Hot-swappable tactile mechanical keyboard with custom per-key RGB backlighting, rotary volume dial, and CNC aluminum chassis.', 3, 35),
  P(12, 'VOLT-MOU', 'Volt Precision Wireless Gaming Mouse', 'Volt Audio', 'Gaming', 79.99, 109.99, 'Ultra-lightweight 58g ergonomic wireless mouse with 26,000 DPI optical sensor, PTFE glide feet, and 80-hour battery life.', 4, 80),
  P(13, 'RETRO-VMC', 'Retro Handheld Pixel Console', 'Retro Tech', 'Gaming', 119.5, 149, 'Pocket-sized retro console with a 3.5-inch IPS display, dual analog sticks, stereo speakers, and 500+ preloaded 16-bit classics.', 5, 15),
  P(14, 'STRD-SLD', 'Stride Recovery Slides', 'Stride Labs', 'Footwear', 39.99, 55, 'Dual-density EVA foam recovery slides designed for post-run foot decompression and all-day shock absorption.', 6, 120),
  P(15, 'STRD-TRK', 'Stride Aero-Fit Track Pants', 'Stride Labs', 'Apparel', 89, 119, 'Breathable four-way stretch athletic track pants with zippered taper cuffs and reflective night-run panels.', 7, 60),
  P(16, 'QUANT-RNG', 'Quantum Smart Ring Gen 3', 'Volt Audio', 'Electronics', 299, 349, 'Aero-grade titanium smart ring measuring continuous heart rate, blood oxygen, sleep cycles, and skin temperature.', 8, 25),
  P(17, 'DRIP-MUG', 'Neon-Drip Smart Temperature Mug', 'Neon Drip', 'Home', 99, 129, 'App-controlled heated ceramic mug that maintains your beverage at your exact drinking temperature for up to 3 hours.', 9, 40),
  P(18, 'DRIP-KTL', 'Neon-Drip Gooseneck Electric Kettle', 'Neon Drip', 'Home', 135, 165, 'Precision pour-over gooseneck kettle with variable digital temperature control, LCD display, and rapid boiling element.', 10, 18),
  P(19, 'NEON-BAG', 'Cyber Modular Sling Bag', 'Neon Styles', 'Accessories', 69, 89, 'Weatherproof ballistic nylon crossbody sling bag featuring Fidlock magnetic buckles and padded tablet compartment.', 11, 55),
  P(20, 'RETRO-MIC', 'Retro Studio Dynamic Microphone', 'Retro Tech', 'Electronics', 159, 199, 'Classic vintage chrome broadcast microphone with modern neodymium capsule, integrated shock mount, and XLR/USB dual outputs.', 12, 8),
  P(21, 'NEON-GLV', 'Cyber Haptic Touchscreen Gloves', 'Neon Styles', 'Apparel', 59.99, 79.99, 'Conductive microfiber touchscreen gloves with carbon-fiber knuckle guards, thermal fleece lining, and luminescent circuit patterns.', 2, 65),
  P(22, 'NEON-CAP', 'LED Matrix Programmable Cap', 'Neon Styles', 'Accessories', 45, 65, 'Bluetooth-connected 5-panel cap featuring a flexible, ultrabright scrolling LED matrix display programmable via smartphone app.', 3, 40),
  P(23, 'STRD-RUN', 'Stride Carbon-Plate Marathon Racers', 'Stride Labs', 'Footwear', 189.99, 249.99, 'Elite marathon racing shoes with a full-length curved carbon fiber propulsion plate, supercritical nitrogen-infused foam, and featherlight mono-mesh upper.', 1, 30),
  P(24, 'STRD-WND', 'Stride Ultra-Light Ripstop Windbreaker', 'Stride Labs', 'Apparel', 110, 140, 'Packable 95g water-repellent ripstop windbreaker with laser-cut underarm ventilation and 360-degree reflective prismatic striping.', 2, 50),
  P(25, 'RETRO-CAM', 'Retro Instant Print Film Camera', 'Retro Tech', 'Electronics', 95, 125, 'Vintage-styled instant camera with dual optical glass lens, built-in selfie mirror, vintage warm flash, and instant ZINK photo printing.', 3, 22),
  P(26, 'RETRO-SYN', 'Retro 8-Bit Chiptune Synthesizer', 'Retro Tech', 'Gaming', 139.99, 189.99, 'Pocket synthesizer workstation with authentic 8-bit sound chip, 16-step sequencer, parameter locks, and arcade-button drum pads.', 4, 18),
  P(27, 'VOLT-DAC', 'Volt Hi-Fi Audiophile USB-C DAC', 'Volt Audio', 'Electronics', 129, 169, 'Ultra-low distortion dual ES9038Q2M DAC and balanced headphone amplifier delivering studio-grade 32-bit/768kHz high-resolution audio.', 5, 35),
  P(28, 'VOLT-PAD', 'Volt Cyber-Grip Pro Wireless Controller', 'Volt Audio', 'Gaming', 89.99, 119.99, 'Hall-effect anti-drift analog sticks, mechanical tactile microswitch buttons, adjustable trigger stops, and customizable rear paddles.', 2, 70),
  P(29, 'DRIP-LMP', 'Neon-Drip Cyberpunk Smart Ambient Lamp', 'Neon Drip', 'Home', 79, 109, 'Acoustic music-sync RGBIC desktop light bar with flowing gradient effects, dynamic circadian rhythm lighting, and voice assistant support.', 3, 50),
  P(30, 'DRIP-AIR', 'Neon-Drip Ultrasonic Aroma Diffuser', 'Neon Drip', 'Home', 69.99, 89.99, 'Whisper-quiet ultrasonic cool mist essential oil diffuser featuring ambient glowing flame simulation and auto-shutoff safety sensor.', 4, 38),
];
const stock = new Map(CATALOG.map(({ product, stock: s }) => [product.id, s]));
const products = CATALOG.map((c) => c.product);

const ROLE = { admin: 'ADMIN', retailer: 'RETAILER', customer: 'CUSTOMER', bulk: 'BULK_BUYER' };
const IDS = { admin: '11111111-1111-4111-8111-111111111111', retailer: '22222222-2222-4222-8222-222222222222', customer: '33333333-3333-4333-8333-333333333333', bulk: '44444444-4444-4444-8444-444444444444' };
const users = new Map(Object.keys(ROLE).map((n) => [`${n}@shop.test`, { id: IDS[n], email: `${n}@shop.test`, password: 'Password@123', role: ROLE[n] }]));
const carts = new Map(), orders = [], payments = [], bulk = [], idem = new Map();

const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const token = (u) => `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: u.email, userId: u.id, roles: [u.role], exp: Math.floor(Date.now() / 1000) + 3600 })}.mock-signature`;
const authResp = (u) => ({ accessToken: token(u), tokenType: 'Bearer', expiresInSeconds: 3600, email: u.email, role: u.role });
const me = (req) => {
  const h = req.headers.authorization;
  if (!h?.startsWith('Bearer ')) return null;
  try { const p = JSON.parse(Buffer.from(h.slice(7).split('.')[1], 'base64url').toString()); return p.exp * 1000 > Date.now() ? { id: p.userId, role: p.roles[0] } : null; } catch { return null; }
};

const sse = new Map();
const emit = (productId, reason = 'STOCK_CHANGED') => {
  for (const res of sse.get(productId) ?? []) res.write(`event: ${reason}\ndata: ${JSON.stringify({ productId, newAvailableStock: stock.get(productId), changeReason: reason })}\n\n`);
};

function listProducts(url) {
  const sp = url.searchParams, q = sp.get('q')?.toLowerCase();
  const cats = sp.getAll('category').flatMap((c) => c.split(',')), brands = sp.getAll('brand').flatMap((c) => c.split(','));
  const min = sp.has('minPrice') ? Number(sp.get('minPrice')) : undefined, max = sp.has('maxPrice') ? Number(sp.get('maxPrice')) : undefined;
  let out = products.filter((p) => p.active &&
    (!q || [p.name, p.brand, p.category].join(' ').toLowerCase().includes(q)) &&
    (!cats.length || cats.includes(p.category)) && (!brands.length || brands.includes(p.brand)) &&
    (min === undefined || p.price >= min) && (max === undefined || p.price <= max) && (!sp.get('retailerId') || p.retailerId === sp.get('retailerId')));
  const sort = sp.get('sort') || 'recommended';
  out = [...out].sort({ price_asc: (a, b) => a.price - b.price, price_desc: (a, b) => b.price - a.price }[sort] ?? ((a, b) => b.updatedAt.localeCompare(a.updatedAt)));
  const size = Math.min(Math.max(Number(sp.get('size') || 12), 1), 100), page = Math.max(Number(sp.get('page') || 0), 0);
  return { content: out.slice(page * size, page * size + size), page, size, totalElements: out.length, totalPages: Math.ceil(out.length / size) };
}
function facets() {
  const count = (key) => Object.entries(products.reduce((m, p) => ((m[p[key]] = (m[p[key]] || 0) + 1), m), {})).map(([name, c]) => ({ name, count: c })).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  const prices = products.map((p) => p.price);
  return { categories: count('category'), brands: count('brand'), priceRange: { min: Math.floor(Math.min(...prices)), max: Math.ceil(Math.max(...prices)) } };
}
const view = (o) => ({ orderId: o.id, status: o.status, totalAmount: o.total, items: o.items, createdAt: o.createdAt, holdExpiresAt: new Date(Date.parse(o.createdAt) + HOLD_MS).toISOString() });
const giveBack = (o) => o.items.forEach((i) => { stock.set(i.productId, stock.get(i.productId) + i.quantity); emit(i.productId); });

function createPayment(o) {
  const p = { id: randomUUID(), orderId: o.id, status: 'INITIATED', amount: o.total, providerReference: randomUUID() };
  payments.push(p);
  if (AUTO_PAY_MS) setTimeout(() => applyPayment(p.providerReference, 'SUCCEEDED'), AUTO_PAY_MS);
}
function applyPayment(ref, status) {
  const p = payments.find((x) => x.providerReference === ref);
  if (!p || p.status === status || p.status === 'SUCCEEDED') return !!p;
  p.status = status;
  const o = orders.find((x) => x.id === p.orderId);
  if (o?.status === 'PENDING') { o.status = status === 'SUCCEEDED' ? 'CONFIRMED' : 'CANCELLED'; if (status !== 'SUCCEEDED') giveBack(o); }
  return true;
}
// The abandoned-hold sweep: a PENDING order nobody paid for expires and its stock returns to the shelf.
setInterval(() => {
  for (const o of orders) if (o.status === 'PENDING' && Date.now() - Date.parse(o.createdAt) > SWEEP_AFTER_MS) { o.status = 'EXPIRED'; giveBack(o); }
}, 5000).unref();

async function body(req) { const c = []; for await (const x of req) c.push(x); return Buffer.concat(c).toString(); }
const parse = (s) => { try { return JSON.parse(s || '{}'); } catch { return {}; } };

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`), path = url.pathname;
  res.setHeader('Access-Control-Allow-Origin', req.headers.origin || ORIGIN);
  res.setHeader('Access-Control-Allow-Credentials', 'true');
  res.setHeader('Access-Control-Allow-Headers', 'authorization,content-type,idempotency-key,x-webhook-signature');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,DELETE,OPTIONS');
  if (req.method === 'OPTIONS') { res.writeHead(204); return res.end(); }
  const json = (status, data) => { res.writeHead(status, { 'Content-Type': 'application/json' }); res.end(data === undefined ? '' : JSON.stringify(data)); };
  if (DELAY) await new Promise((r) => setTimeout(r, DELAY));
  const user = me(req); let m;
  try {
    if (path === '/api/v1/products' && req.method === 'GET') return json(200, listProducts(url));
    if (path === '/api/v1/products/facets') return json(200, facets());
    if (path === '/api/v1/products/prices') { const out = {}; for (const id of (url.searchParams.get('ids') || '').split(',')) { const p = products.find((x) => x.id === id && x.active); if (p) out[id] = p.price; } return json(200, out); }
    if ((m = path.match(/^\/api\/v1\/products\/([\w-]+)$/)) && req.method === 'GET') { const p = products.find((x) => x.id === m[1] && x.active); return p ? json(200, p) : json(404, { message: 'Product not found' }); }
    if (path === '/api/v1/inventory/stock' && req.method === 'GET') { const out = {}; for (const id of (url.searchParams.get('ids') || url.searchParams.get('productIds') || '').split(',')) if (stock.has(id)) out[id] = stock.get(id); return json(200, out); }
    if ((m = path.match(/^\/api\/v1\/inventory\/stream\/([\w-]+)$/))) {
      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' });
      const id = m[1];
      res.write(`event: SNAPSHOT\ndata: ${JSON.stringify({ productId: id, newAvailableStock: stock.get(id) ?? 0, changeReason: 'SNAPSHOT' })}\n\n`);
      (sse.get(id) ?? sse.set(id, new Set()).get(id)).add(res);
      const ka = setInterval(() => res.write(': keepalive\n\n'), 25000);
      req.on('close', () => { clearInterval(ka); sse.get(id)?.delete(res); });
      return;
    }
    if ((m = path.match(/^\/api\/v1\/inventory\/([\w-]+)\/stock$/)) && req.method === 'PUT') {
      if (!user) return json(401, { message: 'Missing or malformed Authorization header' });
      if (!['ADMIN', 'RETAILER'].includes(user.role)) return json(403, { message: 'Access denied' });
      stock.set(m[1], Number(url.searchParams.get('quantity'))); emit(m[1], 'RETAILER_UPDATE'); return json(200, { productId: m[1], availableStock: stock.get(m[1]) });
    }
    if (path === '/api/v1/auth/login' && req.method === 'POST') { const b = parse(await body(req)); const u = users.get(b.email); return u && u.password === b.password ? json(200, authResp(u)) : json(401, { message: 'Invalid email or password' }); }
    if (path === '/api/v1/auth/register' && req.method === 'POST') {
      const b = parse(await body(req));
      if (b.role === 'ADMIN') return json(403, { message: 'Role ADMIN cannot be self-assigned' });
      if (users.has(b.email)) return json(409, { message: `A user with email ${b.email} already exists` });
      const u = { id: randomUUID(), email: b.email, password: b.password, role: b.role || 'CUSTOMER' }; users.set(u.email, u); return json(201, authResp(u));
    }
    if (path === '/api/v1/payments/webhook' && req.method === 'POST') {
      const raw = await body(req), sig = String(req.headers['x-webhook-signature'] || '');
      const want = createHmac('sha256', SECRET).update(raw).digest('hex');
      if (sig.length !== want.length || !timingSafeEqual(Buffer.from(sig), Buffer.from(want))) return json(401);
      const b = parse(raw); return applyPayment(b.providerReference, b.status) ? json(204) : json(404, { message: 'Unknown payment' });
    }
    if (!user && /^\/api\/v1\/(cart|orders|bulk-orders|payments)/.test(path)) return json(401, { message: 'Missing or malformed Authorization header' });

    if (path === '/api/v1/cart' && req.method === 'PUT') { carts.set(user.id, parse(await body(req)).items || []); return json(204); }
    if (path === '/api/v1/cart/items' && req.method === 'POST') {
      const b = parse(await body(req));
      const cur = carts.get(user.id) || [];
      const idx = cur.findIndex((i) => i.productId === b.productId);
      if (idx >= 0) cur[idx].quantity += b.quantity;
      else cur.push({ productId: b.productId, quantity: b.quantity });
      carts.set(user.id, cur);
      return json(204);
    }
    if (path === '/api/v1/orders' && req.method === 'POST') {
      const key = req.headers['idempotency-key'];
      if (key) {
        if (!/^[A-Za-z0-9_-]{8,64}$/.test(key)) return json(400, { message: "Idempotency-Key must be 8-64 characters: letters, digits, '-' or '_'" });
        const prior = idem.get(`${user.id}:${key}`);
        if (prior === 'P') return json(409, { message: 'A request with this Idempotency-Key is already being processed' });
        if (prior) return json(201, view(orders.find((o) => o.id === prior)));
        idem.set(`${user.id}:${key}`, 'P');
      }
      const fail = (s, message) => { if (key) idem.delete(`${user.id}:${key}`); return json(s, { message }); };
      const items = carts.get(user.id) || [];
      if (!items.length) return fail(400, 'Cart is empty');
      for (const i of items) { if (!products.find((p) => p.id === i.productId && p.active)) return fail(400, 'A product in your bag is no longer available'); if ((stock.get(i.productId) ?? 0) < i.quantity) return fail(409, `Only ${stock.get(i.productId) ?? 0} unit(s) available for one of the items`); }
      const lines = items.map((i) => { stock.set(i.productId, stock.get(i.productId) - i.quantity); emit(i.productId); return { productId: i.productId, quantity: i.quantity, unitPrice: products.find((p) => p.id === i.productId).price }; });
      const o = { id: randomUUID(), userId: user.id, status: 'PENDING', items: lines, total: Math.round(lines.reduce((s, l) => s + l.unitPrice * l.quantity, 0) * 100) / 100, createdAt: new Date().toISOString() };
      orders.push(o); carts.delete(user.id); createPayment(o);
      if (key) idem.set(`${user.id}:${key}`, o.id);
      return json(201, view(o));
    }
    if (path === '/api/v1/orders/mine') return json(200, orders.filter((o) => o.userId === user.id).map(view).reverse());
    if ((m = path.match(/^\/api\/v1\/orders\/([\w-]+)\/cancel$/)) && req.method === 'POST') {
      const o = orders.find((x) => x.id === m[1]); if (!o) return json(404, { message: 'Order not found' });
      if (o.userId !== user.id && user.role !== 'ADMIN') return json(403, { message: `You do not have access to order ${o.id}` });
      if (o.status !== 'PENDING') return json(400, { message: 'Only PENDING orders can be cancelled' });
      o.status = 'CANCELLED'; giveBack(o); return json(204);
    }
    if ((m = path.match(/^\/api\/v1\/orders\/([\w-]+)$/)) && req.method === 'GET') {
      const o = orders.find((x) => x.id === m[1]); if (!o) return json(404, { message: 'Order not found' });
      return o.userId === user.id || user.role === 'ADMIN' ? json(200, view(o)) : json(403, { message: `You do not have access to order ${o.id}` });
    }
    if ((m = path.match(/^\/api\/v1\/payments\/order\/([\w-]+)$/))) return json(200, payments.filter((p) => p.orderId === m[1]));
    if (path === '/api/v1/bulk-orders' && req.method === 'POST') { const b = parse(await body(req)); const r = { id: randomUUID(), userId: user.id, productId: b.productId, quantity: b.quantity, status: 'PENDING_APPROVAL', requestedAt: new Date().toISOString() }; bulk.push(r); return json(201, r); }
    if (path === '/api/v1/bulk-orders/mine') return json(200, bulk.filter((b) => b.userId === user.id));
    if (path === '/api/v1/bulk-orders' && req.method === 'GET') return user.role === 'ADMIN' ? json(200, bulk.filter((b) => b.status === 'PENDING_APPROVAL')) : json(403, { message: 'Access denied' });
    if ((m = path.match(/^\/api\/v1\/bulk-orders\/([\w-]+)\/(approve|reject)$/))) { const r = bulk.find((b) => b.id === m[1]); if (!r) return json(404, { message: 'Not found' }); r.status = m[2] === 'approve' ? 'APPROVED' : 'REJECTED'; return json(200, r); }
    if (path === '/actuator/health') return json(200, { status: 'UP' });
    return json(404, { message: `No mock for ${req.method} ${path}` });
  } catch (e) { return json(500, { message: String(e) }); }
});
server.listen(PORT, () => console.log(`Mock gateway on http://localhost:${PORT} (CORS origin ${ORIGIN})\nDemo login: customer@shop.test / Password@123`));
