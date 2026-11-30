import http from 'k6/http';
import { check, group, sleep } from 'k6';

/**
 * Clauthor SaaS — Grafana k6 Load, Resilience & Security-Headers Smoke Test
 *
 * Usage:
 *   k6 run -e BASE_URL=https://seu-dominio-clauthor.com tests/load/clauthor-k6.js
 *
 * Optional:
 *   -e PEAK_VUS=50   (default: 30 virtual users)
 */

const BASE_URL = (__ENV.BASE_URL || 'http://localhost:3000').replace(/\/+$/, '');
const PEAK_VUS = Number(__ENV.PEAK_VUS || 30);

export const options = {
  stages: [
    { duration: '15s', target: Math.max(5, Math.round(PEAK_VUS * 0.25)) },
    { duration: '30s', target: PEAK_VUS },
    { duration: '15s', target: 0 },
  ],
  thresholds: {
    http_req_failed: ['rate<0.01'],
    http_req_duration: ['p(95)<1500'],
    checks: ['rate>0.98'],
  },
};

export default function () {
  group('Public Landing & Security Headers', () => {
    const res = http.get(`${BASE_URL}/`);
    check(res, {
      'home status 200': (r) => r.status === 200,
      'has x-content-type-options nosniff': (r) =>
        String(r.headers['X-Content-Type-Options'] || '').toLowerCase() === 'nosniff',
      'has x-frame-options': (r) => Boolean(r.headers['X-Frame-Options']),
    });
  });

  group('Key Public Funnel Routes', () => {
    const loginRes = http.get(`${BASE_URL}/login`);
    check(loginRes, { 'login status 200': (r) => r.status === 200 });

    const inflRes = http.get(`${BASE_URL}/time-de-influencer-ia`);
    check(inflRes, { 'influencer landing status 200': (r) => r.status === 200 });
  });

  group('Defensive Auth Guard (Unauthenticated Admin Endpoints Must Block)', () => {
    const healthRes = http.post(`${BASE_URL}/api/functions/health-check`, '{}', {
      headers: { 'Content-Type': 'application/json' },
    });
    check(healthRes, {
      'health-check rejects unauthenticated (401/403)': (r) => r.status === 401 || r.status === 403,
    });

    const integRes = http.post(
      `${BASE_URL}/api/functions/manage-integration`,
      JSON.stringify({ action: 'test', integrationId: 'google_gemini' }),
      { headers: { 'Content-Type': 'application/json' } },
    );
    check(integRes, {
      'manage-integration rejects unauthenticated (401/403)': (r) => r.status === 401 || r.status === 403,
    });
  });

  sleep(1);
}
