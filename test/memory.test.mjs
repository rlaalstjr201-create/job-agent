// 지원 이력, 읽은 기록, 마감 재확인. 회사와 문장은 모두 지어낸 것이다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { spawn } from 'node:child_process';
import { label } from '../skills/job-agent/src/labels.mjs';
import { open, active } from '../skills/job-agent/src/ledger.mjs';
import { judge } from '../skills/job-agent/src/match.mjs';
import { history, mergeApplied, sameCompany } from '../skills/job-agent/src/applied.mjs';
import { makeReview, withReview, profileHash } from '../skills/job-agent/src/reviews.mjs';
import { saraminDeadline } from '../skills/job-agent/src/sources.mjs';

const T = '2027-01-10', P = { years: 0, roles: ['영업·사업개발'], english: false };
const mk = (o = {}) => { const p = { source: 'a', id: '1', url: 'https://example.com/1', title: '사업개발 매니저', company: '가나랩스', careerText: '신입', body: '자격요건\n• 영어 메일 작성 가능하신 분\n' + '소개합니다. '.repeat(40), ...o }; return { ...p, key: `${p.source}:${p.id}`, labels: label(p) }; };
const verdict = (row, list) => judge(row, { years: 0, english: true }, history(row, list, T));

test('지원한 공고만 빼고, 같은 회사의 다른 직무는 이력을 달아 남긴다', () => {
  const list = [{ company: '(주)가나랩스', title: '마케팅 인턴', key: 'a:9', date: '2026-12-10', result: '불합격' }];
  const other = verdict(mk(), list);
  assert.equal(other.verdict, '확인');
  assert.match(other.ask[0], /전에 지원한 회사: 마케팅 인턴 \(2026-12-10, 불합격\)/);
  assert.equal(verdict(mk({ id: '9' }), list).verdict, '제외');
  // 다른 사이트에 올라온 같은 공고
  assert.equal(verdict(mk({ source: 'b', id: '77', title: '[가나랩스] 마케팅 인턴 채용' }), list).verdict, '제외');
  // 오래전에 지원한 같은 이름의 공고는 새로 뽑는 것일 수 있다
  assert.equal(verdict(mk({ source: 'b', id: '77', title: '마케팅 인턴' }), [{ ...list[0], date: '2026-05-01' }]).verdict, '확인');
  assert.equal(verdict(mk({ company: '다라푸드' }), list).verdict, '맞음');
});

test('꼬리표나 회사가 다르면 지원한 공고로 보지 않는다', () => {
  const on = (a, r) => verdict(mk({ source: 'a', id: '77', ...r }), [{ company: '가나랩스', key: 'a:9', date: '2027-01-02', ...a }]).verdict;
  assert.equal(on({ title: '[화장품사업부] 영업 관리' }, { title: '[식품사업부] 영업 관리' }), '확인');
  assert.equal(on({ company: '가나전자', title: '매장 관리' }, { company: '가나전자서비스', title: '매장 관리' }), '확인');
  assert.equal(on({ company: '다라(본사)', title: '회계 담당' }, { company: '마바(본사)', title: '회계 담당' }), '맞음');
  assert.equal(on({ title: '[식품사업부] 영업 관리' }, { title: '[식품사업부] 영업 관리' }), '제외');
});

test('회사 이름: 괄호 속 이름은 같고, 짧은 이름은 겹쳐도 다르다', () => {
  assert.ok(sameCompany('가나랩스(다라톡)', '다라톡'));
  assert.ok(sameCompany('마바사아', '마바사아컴퍼니'));
  assert.ok(!sameCompany('다음', '다음세대교육'));
  assert.ok(!sameCompany('주식회사', '가나랩스'));
});

test('지원 이력: 같은 공고는 결과만 고치고, 키로 회사와 제목을 채운다', () => {
  const rows = { 'a:1': mk() };
  let list = mergeApplied([], [{ key: 'a:1', date: '2027.1.5' }], rows);
  assert.deepEqual(list, [{ company: '가나랩스', title: '사업개발 매니저', key: 'a:1', date: '2027-01-05' }]);
  list = mergeApplied(list, [{ key: 'a:1', result: '불합격' }, { company: '가나랩스', title: '디자이너' }], rows);
  assert.deepEqual(list.map(a => a.result), ['불합격', undefined]);
  assert.throws(() => mergeApplied([], [{ title: '회사 없음' }]), /회사/);
  assert.throws(() => mergeApplied([], [{ company: '가', date: '어제' }]), /날짜/);
});

test('읽은 기록: 근거가 원문에 있을 때만 받고, 규칙 라벨을 덮는다', () => {
  const row = mk();
  assert.equal(judge(row, P).verdict, '제외'); // 규칙은 영어 필수로 읽는다
  const fix = why => makeReview({ labels: { english: { value: '우대', why } } }, row, P, T);
  assert.throws(() => fix('영어는 우대합니다'), /원문에 없다/);
  assert.equal(judge(withReview({ ...row, review: fix('영어 메일 작성 가능하신 분') }), P).verdict, '맞음');
  assert.throws(() => makeReview({ labels: { english: { value: '아마도', why: '영어' } } }, row, P, T), /가운데 하나/);
  assert.throws(() => makeReview({ labels: { role: { all: ['없는 직무'] } } }, row, P, T), /all/);
  assert.throws(() => makeReview({ labels: { size: { value: '10명' } } }, row, P, T), /고칠 수 없는/);
  assert.throws(() => makeReview({}, row, P, T), /하나는/);
  assert.equal(makeReview({ labels: { role: { all: [] } } }, row, P, T).labels.role.value, '해당 없음');
});

test('읽은 기록은 글이 바뀌면 버리고, 다른 사이트의 같은 공고와 합쳐도 남는다', () => {
  const a = mk(), b = mk({ source: 'b', id: '2', body: a.body + ' 더 긴 글' });
  const reviews = { 'a:1': makeReview({ skip: '외근이 많음' }, a, P, T) };
  assert.equal(active({ a }, T, reviews)[0].review.skip, '외근이 많음');
  assert.equal(active({ a, b }, T, reviews)[0].review.skip, '외근이 많음');
  const [c] = active({ a: { ...a, body: a.body + '\n운전 필수' } }, T, reviews);
  assert.deepEqual([c.review, c.changed], [undefined, true]);
  // 라벨만 더해도 넘긴 이유는 남는다
  assert.equal(makeReview({ labels: { role: { all: ['마케팅'] } } }, a, P, T, reviews['a:1']).skip, '외근이 많음');
});

test('조건이 바뀌면 다시 보고, 검색어만 바뀌면 그대로 둔다', () => {
  assert.notEqual(profileHash(P), profileHash({ ...P, minPay: 4000 }));
  assert.equal(profileHash(P), profileHash({ ...P, coding: null, licenses: [] }));
  assert.equal(profileHash(P), profileHash({ ...P, queries: ['영업'], excludeWords: ['TM'] }));
});

test('저장: 여는 사이에 다른 명령이 넣은 공고를 지우지 않고, 옛 라벨은 새로 붙인다', () => {
  const dir = mkdtempSync(join(tmpdir(), 'ja-'));
  try {
    const a = open(dir); a.put(mk()); a.save();
    const slow = open(dir), other = open(dir);
    other.put(mk({ id: '8' })); other.save();
    slow.close('a:1'); slow.save();
    const now = open(dir).rows;
    assert.deepEqual([now['a:1'].gone, !!now['a:8']], [true, true]);
    const file = join(dir, 'ledger.json'), old = JSON.parse(readFileSync(file, 'utf8'));
    delete old['a:8'].labels.coding; writeFileSync(file, JSON.stringify(old));
    assert.ok(open(dir).rows['a:8'].labels.coding);
  } finally { rmSync(dir, { recursive: true }); }
});

test('사람인 마감일을 요약에서 읽고, 못 읽으면 실패로 둔다', () => {
  const page = d => `<meta name="description" content="가나랩스, 영업, 경력:신입, 마감일:${d}, 홈페이지:x">`;
  assert.equal(saraminDeadline(page('2027-01-21')), '2027-01-21');
  assert.equal(saraminDeadline(page('채용시')), null);
  assert.throws(() => saraminDeadline('<title>점검 중</title>'), /못 읽음/);
});

test('명령: 읽고 넘긴 공고와 지원한 공고는 다시 나오지 않는다', () => {
  const dir = mkdtempSync(join(tmpdir(), 'ja-'));
  const put = (f, v) => { writeFileSync(join(dir, f), JSON.stringify(v)); return join(dir, f); };
  const run = (...a) => { const r = spawnSync(process.execPath, [fileURLToPath(new URL('../skills/job-agent/job-agent.mjs', import.meta.url)), ...a], { env: { ...process.env, JOB_AGENT_HOME: dir }, encoding: 'utf8' }); return { out: r.stdout + r.stderr, code: r.status }; };
  try {
    put('profile.json', { years: 0, roles: ['영업·사업개발'] });
    const post = (id, title) => ({ source: 'wanted', id, url: 'https://example.com/' + id, title, company: '가나랩스', careerText: '신입', body: '소개합니다. '.repeat(40) });
    run('import', put('in.json', [post('1', '사업개발 매니저'), post('2', 'B2B 영업'), post('3', '파트너십 매니저'), post('4', '수수께끼 요원')]));
    assert.match(run('match').out, /볼 것 4, 읽고 넘긴 것 0/);
    assert.match(run('match').out, /직무를 모르는 공고 1건/);
    run('applied', put('a.json', [{ key: 'wanted:1', date: '2027-01-02' }]));
    run('review', put('r.json', [{ key: 'wanted:2', skip: '전화 영업 위주' }, { key: 'wanted:4', labels: { role: { all: ['운영·지원'] } } }]));
    const m = run('match').out;
    assert.match(m, /볼 것 2, 읽고 넘긴 것 1, 조건에 안 맞아 뺀 것 1/);
    assert.ok(!/직무를 모르는/.test(m) && !m.includes('wanted:2 '));
    assert.match(run('excluded', '지원한').out, /이미 지원한 공고: 사업개발 매니저/);
    assert.match(run('excluded', 'B2B').out, /읽고 넘김 \(전화 영업 위주\)/);
    assert.match(run('excluded', '없는회사').out, /모아 둔 공고에 없다/);
    const bad = run('review', put('b.json', [{ key: 'wanted:3', labels: { career: { value: '경력', why: '없는 문장' } } }, { key: 'wanted:3', skip: '이유' }]));
    assert.match(bad.out, /기록 1건 저장[\s\S]*저장하지 못함 1건/);
    assert.equal(bad.code, 1);
    // 같은 공고가 두 사이트에 있으면 한쪽이 닫혀도 넘긴 기록이 남는다
    run('import', put('in2.json', [{ ...post('1', '파트너십 매니저'), source: 'remember' }]));
    run('review', put('r2.json', [{ key: 'wanted:3', skip: '외근' }]));
    const f = JSON.parse(readFileSync(join(dir, 'ledger.json'), 'utf8')); f['wanted:3'].gone = true; put('ledger.json', f);
    assert.ok(!run('match').out.includes('remember:1 '));
    delete f['wanted:3'].gone; put('ledger.json', f);
    // 조건이 바뀌면 넘긴 공고가 이유와 함께 돌아온다
    put('profile.json', { years: 0, roles: ['영업·사업개발'], locations: ['서울'] });
    assert.match(run('match').out, /조건이 바뀌기 전에 넘긴 이유: 전화 영업 위주/);
    assert.match(run('excluded', 'b2b').out, /match에 나오는 후보/);
    assert.match(run('check', 'wanted:3').out, /브라우저로 확인/);
    put('picks.json', [{ key: 'wanted:3', why: '맞음' }]);
    assert.ok(!/다시 확인하지 않은/.test(run('report').out)); // 오늘 넣은 공고
    const led = JSON.parse(readFileSync(join(dir, 'ledger.json'), 'utf8'));
    assert.ok(led['wanted:3'].checked);
  } finally { rmSync(dir, { recursive: true }); }
});

test('check: 점검 화면과 요청 실패는 마감이 아니다', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'ja-'));
  const put = (f, v) => { writeFileSync(join(dir, f), v); return join(dir, f); };
  const tool = fileURLToPath(new URL('../skills/job-agent/job-agent.mjs', import.meta.url));
  const run = (page, ...a) => new Promise(done => {
    const stub = put('stub.mjs', `globalThis.fetch = async u => new Response(String(u).endsWith('/robots.txt') ? '' : ${JSON.stringify(page)}, { status: 200 });`);
    const p = spawn(process.execPath, ['--import', 'file:///' + stub.replaceAll('\\', '/').replace(/^\//, ''), tool, ...a], { env: { ...process.env, JOB_AGENT_HOME: dir } });
    let out = ''; p.stdout.on('data', d => out += d); p.stderr.on('data', d => out += d); p.on('close', () => done(out));
  });
  try {
    const post = (source, id) => ({ source, id, url: `https://${source}.example.com/${id}`, title: '영업 ' + id, company: '가나' + id });
    await run('', 'import', put('in.json', JSON.stringify([post('jobkorea', '5'), post('linkareer', '7')])));
    const down = await run('<title>서비스 점검 중입니다</title>', 'check', 'jobkorea:5', 'linkareer:7');
    assert.equal(down.match(/확인 실패/g)?.length, 2, down);
    assert.match(await run('', 'where'), /모은 공고: 2건/);
    assert.match(await run('<p>마감되었습니다.</p>', 'check', 'jobkorea:5'), /마감: jobkorea:5/);
  } finally { rmSync(dir, { recursive: true }); }
});
