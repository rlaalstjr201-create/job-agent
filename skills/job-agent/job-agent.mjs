#!/usr/bin/env node
import { existsSync, writeFileSync, copyFileSync, mkdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { SOURCES, BROWSER } from './src/sources.mjs';
import { Refused, remember, whenRefused } from './src/http.mjs';
import { open, active, today, readJson } from './src/ledger.mjs';
import { html, markdown } from './src/report.mjs';
import { judge, checkProfile } from './src/match.mjs';
import { history, mergeApplied, tell } from './src/applied.mjs';
import { makeReview, withReview, profileHash, hashOf } from './src/reviews.mjs';

const ROOT = dirname(fileURLToPath(import.meta.url));
// 프로필과 모은 공고는 도구 폴더 밖에 둔다. 도구를 업데이트해도 남고, 어느 AI 도구에서 불러도 같은 것을 쓴다.
const DATA = process.env.JOB_AGENT_HOME || join(homedir(), 'job-agent-data');
const number = (v, d) => { const n = Number(v ?? d); if (!(n > 0)) throw new Error(`숫자가 필요하다: ${v}`); return n; };
let opt, args, config, profile;

// 오늘 거절한 사이트는 오늘 다시 묻지 않는다.
function guard() {
  const file = join(DATA, 'refused.json'), old = readJson(file, {});
  const hosts = old.date === today() ? old.hosts : {};
  remember(hosts);
  whenRefused((host, why) => { hosts[host] = why; writeFileSync(file, JSON.stringify({ date: today(), hosts })); });
}

async function collect() {
  const names = opt.source ? opt.source.split(',') : Object.keys(SOURCES).filter(n => !(opt.quick && SOURCES[n].slow));
  const bad = names.filter(n => !SOURCES[n]);
  if (bad.length) throw new Error(`스크립트로 읽는 사이트가 아니다: ${bad.join(', ')} (가능: ${Object.keys(SOURCES).join(', ')})`);
  const limit = number(opt.limit, opt.quick ? 10 : config.limit || 30), pages = number(opt.pages, opt.quick ? 1 : config.pages || 2);
  const led = open(DATA);
  guard();
  const queries = opt.query ? [opt.query] : profile?.queries?.length ? profile.queries : config.queries || [];
  // 사이트끼리는 동시에, 한 사이트 안에서는 하나씩.
  const result = await Promise.all(names.map(async name => {
    const src = SOURCES[name];
    const ctx = { config, queries, pages, found: [] };
    const r = { name, added: 0, known: 0, gone: 0, failed: 0, note: '' };
    let asked = 0, failRow = 0;
    try {
      for await (const s of src.list(ctx)) {
        if (led.has(`${name}:${s.id}`)) { r.known++; continue; }
        if (asked >= Math.min(limit, src.max || Infinity)) break;
        asked++;
        try {
          const p = await src.detail(s, ctx);
          if (p) { led.put({ source: name, id: s.id, url: s.url, ...p }); r.added++; } else { led.skip(name, s.id); r.gone++; }
          failRow = 0;
          if (asked % 5 === 0) led.save(); // 중간에 꺼져도 읽은 것은 남긴다
        } catch (e) {
          if (e instanceof Refused) throw e;
          if (/^(404|410) /.test(e.message)) { led.skip(name, s.id); r.gone++; continue; }
          r.failed++; r.note = e.message;
          if (++failRow >= 3) throw new Error(`연속 3번 실패해 멈춤: ${e.message}`);
        }
      }
    } catch (e) { r.refused = e instanceof Refused; r.note = (r.refused ? '거절됨: ' : '실패: ') + e.message; }
    led.save();
    console.log(`${name}: 새 공고 ${r.added}, 이미 있음 ${r.known}, 없어진 번호 ${r.gone}, 실패 ${r.failed}${r.note ? ` — ${r.note}` : ''}`);
    return r;
  }));
  const refused = result.filter(r => r.refused);
  if (refused.length) console.log(`\n브라우저로 볼 곳: ${refused.map(r => r.name).join(', ')}`);
  report(led);
}

function importFiles() {
  if (!args.length) throw new Error('import할 JSON 파일을 적는다');
  const led = open(DATA);
  let n = 0;
  for (const f of args) for (const p of [readJson(f)].flat()) {
    if (!URL.canParse(p?.url)) throw new Error(`${f}: url이 없거나 잘못됐다: ${JSON.stringify(p).slice(0, 100)}`);
    const u = new URL(p.url);
    led.put({ ...p, checked: today(), source: p.source || u.hostname.replace(/^www\./, ''), id: String(p.id || u.pathname + u.search) });
    n++;
  }
  led.save();
  console.log(`${n}건 넣음`);
  report(led);
}

const APPLIED = join(DATA, 'applied.json'), REVIEWS = join(DATA, 'reviews.json');
const save = (file, v) => writeFileSync(file, JSON.stringify(v, null, 1));

// 읽은 기록을 덧씌우고, 프로필이 있으면 지원 이력과 함께 판정을 붙인다.
function judged(led) {
  const past = readJson(APPLIED, []);
  return active(led.rows, today(), readJson(REVIEWS, {})).map(withReview).map(r => profile ? { ...r, match: judge(r, profile, history(r, past, today())) } : r);
}
const needProfile = () => { if (!profile) throw new Error('profile.json이 없다. SKILL.md의 "프로필"를 먼저 한다'); };
const REASONS = ['이미 지원한 공고', '제외한 회사', '제외한 말', '경력', '고용 형태', '지역', '급여', '영어', '운전', '코딩', '영상 편집', '직원'];
const kinds = r => [...new Set(r.match.no.map(x => REASONS.find(k => x.startsWith(k)) || '기타'))];
const tally = rows => { const n = {}; for (const r of rows) for (const k of kinds(r)) n[k] = (n[k] || 0) + 1; return Object.entries(n).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}`).join(', '); };

// 읽고 추천하지 않은 공고는 공고 글이나 조건이 바뀔 때까지 다시 꺼내지 않는다.
const skipped = r => r.review?.skip && r.review.profile === profileHash(profile);

function match() {
  needProfile();
  const shown = opt.all ? {} : readJson(join(DATA, 'shown.json'), {});
  const fresh = judged(open(DATA)).filter(r => ![r.key, ...(r.keys || [])].some(k => k in shown));
  const out = fresh.filter(r => r.match.verdict === '제외'), left = fresh.filter(r => r.match.verdict !== '제외');
  const rows = left.filter(r => opt.all || !skipped(r));
  console.log(`${opt.all ? '열린 공고' : '아직 추천하지 않은 공고'} ${fresh.length}건: 볼 것 ${rows.length}, 읽고 넘긴 것 ${left.length - rows.length}, 조건에 안 맞아 뺀 것 ${out.length}`);
  if (out.length) console.log(`뺀 이유(겹쳐 셈): ${tally(out)}. 목록은 excluded`);
  const top = [...rows].sort((a, b) => b.match.score - a.match.score || (b.firstSeen || '').localeCompare(a.firstSeen || '')).slice(0, number(opt.top, 30));
  for (const r of top) console.log(`\n${r.key} [${r.match.score}점, ${r.changed ? '글이 바뀜' : r.review ? '읽음' : '안 읽음'}] ${r.company} — ${r.title} (마감 ${r.deadline || '표시 없음'})\n    좋음: ${r.match.good.join(' / ') || '-'}\n    확인: ${r.match.ask.join(' / ') || '-'}${r.review?.skip ? `\n    조건이 바뀌기 전에 넘긴 이유: ${r.review.skip}` : ''}`);
  const lost = rows.filter(r => r.labels.role.value === '모름');
  if (lost.length) console.log(`\n직무를 모르는 공고 ${lost.length}건 (제목을 보고 review로 직무를 채운다)\n${lost.map(r => `${r.key} ${r.company} — ${r.title}`).join('\n')}`);
}

// 조건에 안 맞아 뺀 공고. 이유가 하나뿐이고 점수가 높은 것이 잘못 뺐을 가능성이 크다.
function excluded() {
  needProfile();
  const word = args.join(' ').toLowerCase();
  const found = judged(open(DATA)).filter(r => !word || [r.company, r.title, ...r.match.no].join(' ').toLowerCase().includes(word));
  const rows = found.filter(r => r.match.verdict === '제외');
  console.log(`뺀 공고 ${rows.length}건${rows.length ? ` (이유, 겹쳐 셈: ${tally(rows)})` : ''}`);
  rows.sort((a, b) => a.match.no.length - b.match.no.length || b.match.score - a.match.score);
  for (const r of rows.slice(0, number(opt.top, 30))) console.log(`${r.key} [${r.match.score}점] ${r.company} — ${r.title}\n    뺀 이유: ${r.match.no.join(' / ')}`);
  // 이름을 대고 물으면 빼지 않은 공고가 지금 어떤 상태인지도 알려 준다.
  if (!word) return;
  const shown = readJson(join(DATA, 'shown.json'), {});
  for (const r of found.filter(r => r.match.verdict !== '제외').slice(0, number(opt.top, 30))) {
    const day = [r.key, ...(r.keys || [])].map(k => shown[k]).find(Boolean);
    console.log(`${r.key} ${r.company} — ${r.title}\n    빼지 않음: ${day ? `${day}에 추천함` : skipped(r) ? `${r.review.read}에 읽고 넘김 (${r.review.skip})` : 'match에 나오는 후보'}`);
  }
  if (!found.length) console.log('모아 둔 공고에 없다. 아직 모으지 못했거나 마감된 공고다.');
}

function review() {
  needProfile();
  if (!args.length) throw new Error('review할 JSON 파일을 적는다');
  const { rows } = open(DATA), all = readJson(REVIEWS, {}), bad = [];
  const twins = new Map(active(rows).filter(r => r.keys).flatMap(r => r.keys.map(k => [k, r.keys])));
  let n = 0;
  for (const x of args.flatMap(f => readJson(f))) {
    try {
      const row = rows[x?.key];
      if (!row || row.gone) throw new Error('모아 둔 공고가 아니다');
      all[x.key] = makeReview(x, row, profile, today(), all[x.key]);
      // 다른 사이트에 올라온 같은 공고에도 남긴다. 한쪽이 먼저 닫혀도 다시 읽지 않는다.
      for (const k of twins.get(x.key) || []) if (k !== x.key) all[k] = { ...all[x.key], hash: hashOf(rows[k]) };
      n++;
    } catch (e) { bad.push(`${x?.key || '키 없음'}: ${e.message}`); }
  }
  save(REVIEWS, all);
  console.log(`읽은 기록 ${n}건 저장`);
  if (bad.length) { console.log(`저장하지 못함 ${bad.length}건\n${bad.join('\n')}`); process.exitCode = 1; }
}

function applied() {
  let list = readJson(APPLIED, []);
  if (args.length) { list = mergeApplied(list, args.flatMap(f => readJson(f)), open(DATA).rows); save(APPLIED, list); }
  console.log(`지원 이력 ${list.length}건`);
  for (const a of [...list].sort((x, y) => (y.date || '').localeCompare(x.date || '')).slice(0, number(opt.top, 20))) console.log(`${a.company} — ${tell(a)}`);
}

// 추천 직전에 공고를 다시 열어 마감과 바뀐 내용을 본다.
async function check() {
  if (!args.length) throw new Error('확인할 키를 적는다');
  const led = open(DATA);
  guard();
  const lines = await Promise.all(args.map(async key => {
    const old = led.rows[key], name = old && `${key} ${old.company || ''} — ${old.title || ''}`;
    if (!old?.url) return `없음: ${key}`;
    const src = SOURCES[old.source];
    if (!src) return `브라우저로 확인: ${name} ${old.url}`;
    try {
      const got = await src.detail(old, { config, queries: [], found: [] });
      if (!got && src.unsure) return `확인 실패: ${name} (공고를 못 읽음)`;
      if (!got) { led.close(key); return `마감: ${name}`; }
      const extra = await src.recheck?.(old) || {};
      const { gone, ...kept } = old;
      const next = { ...kept, ...Object.fromEntries(Object.entries({ ...got, ...extra }).filter(([k, v]) => k === 'deadline' || (v != null && v !== ''))), checked: today() };
      const changed = hashOf(next) !== hashOf(old);
      led.put(next);
      const d = led.rows[key].deadline;
      return d && d < today() ? `마감: ${name} (${d})` : `열림: ${name} (마감 ${d || '표시 없음'})${changed ? ' — 글이 바뀜, 다시 읽는다' : ''}`;
    } catch (e) {
      if (/^(404|410) /.test(e.message)) { led.close(key); return `마감: ${name}`; }
      return `확인 실패: ${name} (${e.message})`;
    }
  }));
  led.save();
  console.log(lines.join('\n'));
}

function show() {
  const { rows } = open(DATA);
  for (const k of args) {
    const r = rows[k];
    if (!r || r.gone) { console.log(`## ${k}: 없음\n`); continue; }
    console.log(`## ${k} ${r.company} — ${r.title}\n${r.url}\n마감 ${r.deadline || '표시 없음'} | ${r.careerText || ''} | ${r.employmentText || ''} | ${r.payText || ''} | ${r.location || ''}\n${r.body || '(본문 없음: 원문 화면을 직접 본다)'}\n`);
  }
}

function report(led = open(DATA)) {
  const rows = judged(led);
  const shownFile = join(DATA, 'shown.json'), shown = readJson(shownFile, {});
  for (const p of [readJson(join(DATA, 'picks.json'), [])].flat()) {
    const r = p?.key && rows.find(x => x.key === p.key || x.keys?.includes(p.key));
    if (!r) { console.log(`추천에서 빠짐: ${p?.key || '키 없음'} (없거나 마감된 공고)`); continue; }
    r.pick = { ...p };
    if (!shown[p.key] && r.checked !== today()) console.log(`마감을 다시 확인하지 않은 추천: ${p.key} (check를 돌린다)`);
    shown[p.key] ??= today();
    if (r.match?.verdict === '제외') {
      console.log(`추천인데 조건에 안 맞음: ${p.key} (${r.match.no.join(' / ')})`);
      r.pick.worry = [p.worry, `자동 판정은 제외: ${r.match.no.join(' / ')}`].filter(Boolean).join(' / ');
    }
  }
  writeFileSync(join(DATA, 'report.html'), html(rows));
  writeFileSync(join(DATA, 'report.md'), markdown(rows));
  writeFileSync(shownFile, JSON.stringify(shown));
  if (opt.out) copyFileSync(join(DATA, 'report.html'), opt.out);
  console.log(`\n열린 공고 ${rows.length}건 → ${opt.out || join(DATA, 'report.html')}`);
}

const COMMANDS = {
  where() { mkdirSync(join(DATA, 'inbox'), { recursive: true }); console.log(`${DATA}\n프로필: ${profile ? '있음' : '없음'}\n모은 공고: ${Object.values(open(DATA).rows).filter(r => !r.gone).length}건\n지원 이력: ${readJson(APPLIED, []).length}건`); },
  collect, match, excluded, review, applied, check, show, import: importFiles, report: () => report(),
  label() { report(); },
  sources() {
    console.log('스크립트로 읽음: ' + Object.keys(SOURCES).join(', '));
    console.log('브라우저로 읽음:\n' + Object.entries(BROWSER).map(([k, v]) => `  ${k} (${v.name}) ${v.url}`).join('\n'));
  },
};

try {
  const parsed = parseArgs({ allowPositionals: true, options: { ...Object.fromEntries(['source', 'limit', 'pages', 'query', 'top', 'out'].map(k => [k, { type: 'string' }])), quick: { type: 'boolean' }, all: { type: 'boolean' } } });
  opt = parsed.values;
  const [cmd, ...rest] = parsed.positionals;
  args = rest;
  if (!COMMANDS[cmd]) {
    console.log('쓰는 법: node job-agent.mjs where | collect [--quick] [--source a,b] [--limit 30] [--pages 2] [--query 검색어] | match [--top 30] [--all] | excluded [말] | show 키... | review 파일.json | check 키... | applied [파일.json] | import 파일.json | label | report [--out 파일.html] | sources');
    process.exitCode = cmd ? 1 : 0;
  } else {
    config = readJson([join(DATA, 'config.json'), join(ROOT, 'config.example.json')].find(existsSync));
    const saved = readJson(join(DATA, 'profile.json'), null);
    profile = saved && checkProfile(saved);
    await COMMANDS[cmd]();
  }
} catch (e) {
  console.error('멈춤: ' + e.message);
  process.exitCode = 1;
}
