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

const ROOT = dirname(fileURLToPath(import.meta.url));
// 프로필과 모은 공고는 도구 폴더 밖에 둔다. 도구를 업데이트해도 남고, 어느 AI 도구에서 불러도 같은 것을 쓴다.
const DATA = process.env.JOB_AGENT_HOME || join(homedir(), 'job-agent-data');
const number = (v, d) => { const n = Number(v ?? d); if (!(n > 0)) throw new Error(`숫자가 필요하다: ${v}`); return n; };
let opt, args, config, profile;

async function collect() {
  const names = opt.source ? opt.source.split(',') : Object.keys(SOURCES).filter(n => !(opt.quick && SOURCES[n].slow));
  const bad = names.filter(n => !SOURCES[n]);
  if (bad.length) throw new Error(`스크립트로 읽는 사이트가 아니다: ${bad.join(', ')} (가능: ${Object.keys(SOURCES).join(', ')})`);
  const limit = number(opt.limit, opt.quick ? 10 : config.limit || 30), pages = number(opt.pages, opt.quick ? 1 : config.pages || 2);
  const led = open(DATA);
  const refusedFile = join(DATA, 'refused.json');
  const old = readJson(refusedFile, {});
  const refusedToday = old.date === today() ? old.hosts : {};
  remember(refusedToday);
  whenRefused((host, why) => { refusedToday[host] = why; writeFileSync(refusedFile, JSON.stringify({ date: today(), hosts: refusedToday })); });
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
    led.put({ ...p, source: p.source || u.hostname.replace(/^www\./, ''), id: String(p.id || u.pathname + u.search) });
    n++;
  }
  led.save();
  console.log(`${n}건 넣음`);
  report(led);
}

// 프로필이 있으면 판정을 붙인다.
const judged = led => active(led.rows).map(r => profile ? { ...r, match: judge(r, profile) } : r);

function match() {
  if (!profile) throw new Error('profile.json이 없다. SKILL.md의 "프로필"를 먼저 한다');
  const shown = opt.all ? {} : readJson(join(DATA, 'shown.json'), {});
  const rows = judged(open(DATA)).filter(r => ![r.key, ...(r.keys || [])].some(k => k in shown));
  const n = v => rows.filter(r => r.match.verdict === v).length;
  console.log(`${opt.all ? '열린 공고' : '아직 추천하지 않은 공고'} ${rows.length}건: 맞음 ${n('맞음')}, 확인 ${n('확인')}, 제외 ${n('제외')}\n`);
  const top = rows.filter(r => r.match.verdict !== '제외').sort((a, b) => b.match.score - a.match.score || (b.firstSeen || '').localeCompare(a.firstSeen || '')).slice(0, number(opt.top, 30));
  for (const r of top) console.log(`${r.key} [${r.match.verdict} ${r.match.score}] ${r.company} — ${r.title} (마감 ${r.deadline || '표시 없음'})\n    좋음: ${r.match.good.join(' / ') || '-'}\n    확인: ${r.match.ask.join(' / ') || '-'}`);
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
  where() { mkdirSync(join(DATA, 'inbox'), { recursive: true }); console.log(`${DATA}\n프로필: ${profile ? '있음' : '없음'}\n모은 공고: ${Object.values(open(DATA).rows).filter(r => !r.gone).length}건`); },
  collect, match, show, import: importFiles, report: () => report(),
  label() { const led = open(DATA); led.relabel(); led.save(); report(led); },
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
    console.log('쓰는 법: node job-agent.mjs where | collect [--quick] [--source a,b] [--limit 30] [--pages 2] [--query 검색어] | match [--top 30] [--all] | show 키... | import 파일.json | label | report [--out 파일.html] | sources');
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
