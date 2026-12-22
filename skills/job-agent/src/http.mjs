// 모든 요청은 여기만 지난다. 지키는 것 세 가지:
// 1) robots.txt가 막은 주소는 요청하지 않는다. 옮겨 간 주소도 똑같이 확인한다.
// 2) 사이트마다 한 번에 하나씩, 간격을 두고 요청한다.
// 3) 401·403·429를 받으면 그 사이트는 그날 멈춘다. 우회하거나 다시 시도하지 않는다.
import { parseRobots, allowed } from './robots.mjs';

const UA = 'job-agent/0.1 (personal job search)';
const DELAY_MS = Math.max(1000, Number(process.env.JOB_AGENT_DELAY_MS) || 1500);
// 429를 받은 적이 있는 사이트는 처음부터 천천히 간다.
const SLOW = { 'www.catch.co.kr': 10000 };
const NO = [401, 403, 429];

export class Refused extends Error {}

const hosts = new Map(); // host → { tail, last, robots, refused }
const state = host => {
  if (!hosts.has(host)) hosts.set(host, { host, tail: Promise.resolve(), last: 0, robots: null, refused: null });
  return hosts.get(host);
};

let onRefuse = () => {};
// 거절은 그날 하루 기억한다. 중간에 꺼져도 남도록 받는 즉시 알린다(job-agent.mjs가 파일로 저장).
export const whenRefused = fn => { onRefuse = fn; };
export const remember = map => { for (const [h, why] of Object.entries(map)) state(h).refused = why; };
const refuse = (s, why) => { s.refused = why; onRefuse(s.host, why); throw new Refused(why); };

async function raw(url, s, redirect) {
  const wait = s.last + Math.max(DELAY_MS, SLOW[s.host] || 0, (s.robots?.delay || 0) * 1000) - Date.now();
  if (wait > 0) await new Promise(r => setTimeout(r, wait));
  s.last = Date.now();
  return fetch(url, { redirect, headers: { 'user-agent': UA, 'accept-language': 'ko-KR,ko;q=0.9' }, signal: AbortSignal.timeout(30000) });
}

async function robotsFor(origin, s) {
  if (s.robots) return s.robots;
  const res = await raw(origin + '/robots.txt', s, 'follow');
  // S3 파일 창고는 robots.txt가 없을 때 404 대신 403을 준다.
  const missing = res.status === 403 && s.host.endsWith('.amazonaws.com');
  if ((NO.includes(res.status) && !missing) || res.status >= 500) refuse(s, `${s.host} robots.txt ${res.status}`);
  s.robots = parseRobots(res.ok ? await res.text() : '');
  return s.robots;
}

export async function get(url, hops = 0) {
  if (hops > 5) throw new Error(`주소가 계속 옮겨 간다: ${url}`);
  const u = new URL(url);
  const s = state(u.host);
  const run = s.tail.then(async () => {
    if (s.refused) throw new Refused(s.refused);
    if (!allowed(await robotsFor(u.origin, s), u.pathname + u.search)) throw new Refused(`robots.txt가 막은 주소: ${u.pathname}`);
    const res = await raw(url, s, 'manual');
    if (NO.includes(res.status)) refuse(s, `${u.host} ${res.status}`);
    const to = res.status >= 300 && res.status < 400 && res.headers.get('location');
    if (to) return { next: new URL(to, url).href };
    if (!res.ok) throw new Error(`${res.status} ${url}`);
    return { body: Buffer.from(await res.arrayBuffer()) };
  });
  s.tail = run.catch(() => {});
  const r = await run;
  return r.next ? get(r.next, hops + 1) : r.body;
}

export const getText = async url => (await get(url)).toString('utf8');
