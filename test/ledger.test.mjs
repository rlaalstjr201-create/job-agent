import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { open, active } from '../skills/job-agent/src/ledger.mjs';
import { html, markdown } from '../skills/job-agent/src/report.mjs';
import { mdToDate, descriptionUrl } from '../skills/job-agent/src/sources.mjs';

const mk = (id, o = {}) => ({ source: 'a', id, url: 'https://example.com/' + id, title: '영업 담당자 모집', company: '(주)예시', body: '', ...o });

test('원장: 저장·합치기·마감·없어진 번호', () => {
  const dir = mkdtempSync(join(tmpdir(), 'ja-'));
  try {
    const l = open(dir);
    l.put(mk('1')); l.put(mk('2', { source: 'b', company: '예시', title: '[예시] 영업 담당자', body: '본문' }));
    l.put(mk('3', { title: '기획자', deadline: '2020-01-01' })); l.skip('a', '9'); l.save();
    const again = open(dir);
    assert.ok(again.has('a:9'));
    const rows = active(again.rows, '2026-01-01');
    assert.equal(rows.length, 1);
    assert.deepEqual([rows[0].sources, rows[0].body], [['a', 'b'], '본문']);
    assert.throws(() => l.put(mk('4', { url: 'javascript:alert(1)' })));
    assert.throws(() => l.put(mk('5', { company: '' })));
    assert.throws(() => l.put(mk('6', { title: 123 })));
    assert.equal(l.rows[l.put(mk('7', { deadline: '2026.01.05' }))].deadline, '2026-01-05');
    assert.equal(l.rows[l.put(mk('8', { deadline: '상시' }))].deadline, null);
  } finally { rmSync(dir, { recursive: true }); }
});

test('보기 화면은 공고 글로 깨지지 않는다', () => {
  const l = { rows: {} };
  const dir = mkdtempSync(join(tmpdir(), 'ja-'));
  try { l.rows = (() => { const o = open(dir); o.put(mk('1', { title: '</script><img src=x onerror=alert(1)> | a', body: '비밀본문' })); return o.rows; })(); } finally { rmSync(dir, { recursive: true }); }
  const page = html(active(l.rows));
  assert.equal(page.split('</script>').length, 2);
  assert.ok(!page.includes('비밀본문'));
  assert.equal(markdown(active(l.rows)).trim().split('\n').at(-1).split(' | ').length, 8);
});

test('날짜: 연말에 보는 1월 마감은 내년', () => {
  assert.equal(mdToDate('~ 01/21(목)', new Date('2026-12-22T03:00:00Z')), '2027-01-21');
  assert.equal(mdToDate('~ 12/31(목)', new Date('2026-12-22T03:00:00Z')), '2026-12-31');
  assert.equal(mdToDate('오늘마감', new Date('2026-12-22T03:00:00Z')), '2026-12-22');
  assert.equal(mdToDate('상시채용'), null);
});

test('잡코리아 본문 주소를 길이만큼만 자른다', () => {
  const u = 'https://job-hub-files-x.s3.amazonaws.com/a.html?x=1&y=2';
  const page = `<script>self.__next_f.push([1,${JSON.stringify(`3e:T${u.length.toString(16)},${u}3f:[]`)}])</script>`;
  assert.equal(descriptionUrl(page), u);
  assert.equal(descriptionUrl('<p></p>'), null);
});

test('다른 공고를 하나로 합치지 않는다', () => {
  const dir = mkdtempSync(join(tmpdir(), 'ja-'));
  try {
    const l = open(dir), n = (a, b, o) => { for (const k in l.rows) delete l.rows[k]; l.put(mk('1', { title: a })); l.put(mk('2', { title: b, ...o })); return active(l.rows).length; };
    assert.equal(n('개발자 (신입)', '개발자 (경력 5년 이상)', { source: 'b' }), 2);
    assert.equal(n('[서울] 매장 영업', '[부산] 매장 영업', { source: 'b' }), 2);
    assert.equal(n('영업', '영업'), 2);
    assert.equal(n('[예시] 영업', '영업 채용', { source: 'b' }), 1);
  } finally { rmSync(dir, { recursive: true }); }
});
