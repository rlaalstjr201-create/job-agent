import test from 'node:test';
import assert from 'node:assert/strict';
import { get, remember, whenRefused, Refused } from '../skills/job-agent/src/http.mjs';

// 진짜 사이트에 묻지 않는다. fetch를 가짜로 바꿔 끼운다.
function fake(routes) {
  const asked = [];
  globalThis.fetch = async url => {
    asked.push(String(url));
    const [status, body = '', headers = {}] = routes[url] ?? (String(url).endsWith('/robots.txt') ? [404] : [200, 'ok']);
    return new Response(status === 204 || (status >= 300 && status < 400) ? null : body, { status, headers });
  };
  return asked;
}
const saved = [];
whenRefused((h, why) => saved.push([h, why]));

test('옮겨 간 주소도 robots.txt를 확인한다', { concurrency: true }, async () => {
  const asked = fake({ 'https://a.test/robots.txt': [200, 'User-agent: *\nDisallow: /private'], 'https://a.test/go': [302, '', { location: '/private/x' }] });
  await assert.rejects(get('https://a.test/go'), Refused);
  assert.ok(!asked.includes('https://a.test/private/x'));
});

test('거절은 거절한 사이트에 바로 적히고, 다시 묻지 않는다', async () => {
  const asked = fake({ 'https://b.test/go': [302, '', { location: 'https://c.test/x' }], 'https://c.test/x': [403] });
  await assert.rejects(get('https://b.test/go'), Refused);
  assert.deepEqual(saved.map(s => s[0]), ['c.test']);
  const n = asked.length;
  await assert.rejects(get('https://c.test/y'), Refused);
  assert.equal(asked.length, n);
});

test('robots.txt가 403이면 멈추고, 기억한 거절은 요청하지 않는다', async () => {
  const asked = fake({ 'https://d.test/robots.txt': [403] });
  await assert.rejects(get('https://d.test/job'), Refused);
  assert.deepEqual(asked, ['https://d.test/robots.txt']);
  remember({ 'e.test': '어제 말고 오늘 거절' });
  await assert.rejects(get('https://e.test/'), Refused);
  assert.equal(asked.length, 1);
});
