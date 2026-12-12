// End-to-end acceptance + load test of the WHOLE checkout loop:
//   register -> login -> replace cart -> place order (Idempotency-Key) -> retry same key (must return the SAME
//   order) -> payment appears (order outbox -> Kafka -> payment-service) -> signed webhook -> order CONFIRMED.
//
// Run against the gateway with the loadtest rate-limit profile (otherwise per-IP limits will throttle k6):
//   docker compose -f docker-compose.yml -f docker-compose.loadtest.yml up -d
//   k6 run -e BASE_URL=http://localhost:8080 -e WEBHOOK_SECRET=dev-only-webhook-secret-change-me testing/k6-checkout-flow.js
import http from 'k6/http';
import crypto from 'k6/crypto';
import { check, sleep, fail } from 'k6';
import { Trend, Rate } from 'k6/metrics';
import { uuidv4 } from 'https://jslib.k6.io/k6-utils/1.4.0/index.js';

const BASE = __ENV.BASE_URL || 'http://localhost:8080';
const SECRET = __ENV.WEBHOOK_SECRET || 'dev-only-webhook-secret-change-me';

const placeLatency = new Trend('checkout_place_order_ms', true);
const confirmLatency = new Trend('checkout_confirmed_after_webhook_ms', true);
const idempotentReplayOk = new Rate('checkout_idempotent_replay_ok');
const loopCompleted = new Rate('checkout_loop_completed');

export const options = {
  scenarios: {
    checkout: {
      executor: 'ramping-vus',
      startVUs: 1,
      stages: [
        { duration: '30s', target: Number(__ENV.VUS || 20) },
        { duration: '60s', target: Number(__ENV.VUS || 20) },
        { duration: '15s', target: 0 },
      ],
    },
  },
  thresholds: {
    http_req_failed: ['rate<0.02'],
    checkout_place_order_ms: ['p(95)<1000'],
    checkout_idempotent_replay_ok: ['rate>0.99'],
    checkout_loop_completed: ['rate>0.95'],
  },
};

const json = { headers: { 'Content-Type': 'application/json' } };
const auth = (t, extra = {}) => ({ headers: Object.assign({ 'Content-Type': 'application/json', Authorization: `Bearer ${t}` }, extra) });

export function setup() {
  // Products with stock to buy (the demo seed has several).
  const list = http.get(`${BASE}/api/v1/products?size=50`).json('content') || [];
  if (list.length === 0) fail('no products: run demo_seed.sql / seed-db.sh first');
  const ids = list.map((p) => p.id);
  const stock = http.get(`${BASE}/api/v1/inventory/stock?ids=${ids.join(',')}`).json();
  const buyable = ids.filter((id) => (stock[id] || 0) > 50);
  if (buyable.length === 0) fail('no product has stock > 50; raise stock before load testing');
  return { buyable };
}

export default function (data) {
  const email = `k6-${uuidv4()}@loadtest.test`;
  const reg = http.post(`${BASE}/api/v1/auth/register`, JSON.stringify({ email, password: 'Password@123', fullName: 'k6', role: 'CUSTOMER' }), json);
  if (!check(reg, { 'registered': (r) => r.status === 201 || r.status === 200 })) return;
  const token = reg.json('accessToken');

  const productId = data.buyable[Math.floor(Math.random() * data.buyable.length)];
  check(http.put(`${BASE}/api/v1/cart`, JSON.stringify({ items: [{ productId, quantity: 1 }] }), auth(token)), { 'cart replaced': (r) => r.status === 204 });

  const key = uuidv4();
  const t0 = Date.now();
  const placed = http.post(`${BASE}/api/v1/orders`, null, auth(token, { 'Idempotency-Key': key }));
  placeLatency.add(Date.now() - t0);
  if (!check(placed, { 'order placed': (r) => r.status === 201 })) return;
  const orderId = placed.json('orderId');

  // A client retry with the SAME key must return the ORIGINAL order, not place a second one.
  const replay = http.post(`${BASE}/api/v1/orders`, null, auth(token, { 'Idempotency-Key': key }));
  idempotentReplayOk.add(replay.status === 201 && replay.json('orderId') === orderId);

  // The payment is created asynchronously (outbox -> Kafka -> payment-service): poll for it.
  let payment = null;
  for (let i = 0; i < 20 && !payment; i++) {
    sleep(0.5);
    const r = http.get(`${BASE}/api/v1/payments/order/${orderId}`, auth(token));
    if (r.status === 200 && r.json().length > 0) payment = r.json()[0];
  }
  if (!check(payment, { 'payment created from the order event': (p) => p !== null })) { loopCompleted.add(false); return; }

  // Simulate the payment provider: HMAC-SHA256 over the raw body.
  const body = JSON.stringify({ providerReference: payment.providerReference, status: 'SUCCEEDED' });
  const sig = crypto.hmac('sha256', SECRET, body, 'hex');
  const hook = http.post(`${BASE}/api/v1/payments/webhook`, body, { headers: { 'Content-Type': 'application/json', 'X-Webhook-Signature': sig } });
  check(hook, { 'webhook accepted': (r) => r.status === 204 });
  const forged = http.post(`${BASE}/api/v1/payments/webhook`, body, { headers: { 'Content-Type': 'application/json', 'X-Webhook-Signature': 'deadbeef' } });
  check(forged, { 'forged webhook rejected': (r) => r.status === 401 });

  const t1 = Date.now();
  let confirmed = false;
  for (let i = 0; i < 20 && !confirmed; i++) {
    sleep(0.5);
    confirmed = http.get(`${BASE}/api/v1/orders/${orderId}`, auth(token)).json('status') === 'CONFIRMED';
  }
  if (confirmed) confirmLatency.add(Date.now() - t1);
  loopCompleted.add(confirmed);
  check(null, { 'order CONFIRMED after payment': () => confirmed });
}
