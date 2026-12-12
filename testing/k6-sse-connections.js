// How many concurrent live-stock SSE connections can the gateway + inventory-service hold?
// Each virtual user opens one stream and keeps it open for HOLD seconds.
//   k6 run -e BASE_URL=http://localhost:8080 -e PRODUCT_ID=<uuid> -e VUS=500 testing/k6-sse-connections.js
import http from 'k6/http';
import { check } from 'k6';
import { Rate } from 'k6/metrics';

const BASE = __ENV.BASE_URL || 'http://localhost:8080';
const HOLD = Number(__ENV.HOLD_SECONDS || 20);
const opened = new Rate('sse_stream_opened');

export const options = {
  scenarios: { sse: { executor: 'constant-vus', vus: Number(__ENV.VUS || 200), duration: `${Number(__ENV.DURATION_SECONDS || 60)}s` } },
  thresholds: { sse_stream_opened: ['rate>0.99'] },
};

export default function () {
  const id = __ENV.PRODUCT_ID || '00000000-0000-4000-8000-000000000001';
  // The server never ends the stream, so the request "completes" when our timeout elapses: that IS success.
  const res = http.get(`${BASE}/api/v1/inventory/stream/${id}`, {
    headers: { Accept: 'text/event-stream' },
    timeout: `${HOLD}s`,
    responseType: 'text',
  });
  // 200 + event-stream means connected; a timeout surfaces as status 0 after HOLD seconds.
  const connected = res.status === 200 || (res.status === 0 && String(res.error_code) === '1050');
  opened.add(connected);
  check(res, { 'stream accepted (not 4xx/5xx)': (r) => r.status === 0 || r.status === 200 });
}
