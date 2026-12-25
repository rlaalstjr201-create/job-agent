// 원장: 한 번 읽은 공고는 다시 요청하지 않는다. data/ 는 git에 올라가지 않는다.
import { readFileSync, writeFileSync, renameSync, mkdirSync, existsSync } from 'node:fs';
import { join, basename } from 'node:path';
import { label } from './labels.mjs';
import { normCompany } from './text.mjs';
import { hashOf } from './reviews.mjs';

export const today = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);

export function readJson(file, fallback) {
  if (!existsSync(file)) { if (fallback === undefined) throw new Error(`파일이 없다: ${file}`); return fallback; }
  try { return JSON.parse(readFileSync(file, 'utf8').replace(/^\uFEFF/, '')); } catch (e) { throw new Error(`${basename(file)}의 JSON이 깨져 있다: ${e.message}`); }
}

export const isoDate = d => {
  const m = String(d ?? '').match(/^(\d{4})[.\-/]\s*(\d{1,2})[.\-/]\s*(\d{1,2})/);
  return m ? `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}` : null;
};
const TEXT = ['title', 'company', 'careerText', 'employmentText', 'payText', 'location', 'body'];

export function open(dir) {
  mkdirSync(dir, { recursive: true });
  const file = join(dir, 'ledger.json');
  const rows = readJson(file, {}), touched = new Set();
  // 라벨은 공고 글에서 다시 만들 수 있다. 규칙이 바뀐 뒤에도 옛 라벨이 남지 않게 열 때마다 붙인다.
  for (const r of Object.values(rows)) if (!r.gone) r.labels = label(r);
  return {
    rows,
    has: key => key in rows,
    put(p) {
      const bad = TEXT.filter(k => p[k] != null && typeof p[k] !== 'string');
      if (bad.length) throw new Error(`글이어야 하는 칸: ${bad.join(', ')} (${p.url})`);
      if (!/^https?:\/\//.test(p.url || '') || !p.title?.trim() || !p.company?.trim()) throw new Error(`url·title·company가 필요하다: ${JSON.stringify(p).slice(0, 120)}`);
      const key = `${p.source}:${p.id}`;
      const row = { ...p, deadline: isoDate(p.deadline), firstSeen: rows[key]?.firstSeen || today() };
      rows[key] = { ...row, labels: label(row) };
      touched.add(key);
      return key;
    },
    // 지워졌거나 마감된 번호도 적어 둬야 다음에 다시 묻지 않는다.
    skip(source, id) { rows[`${source}:${id}`] = { source, id, gone: true, firstSeen: today() }; touched.add(`${source}:${id}`); },
    close(key) { rows[key].gone = true; touched.add(key); },
    // 모으는 동안 다른 명령이 저장한 공고를 지우지 않도록, 파일을 다시 읽어 이번에 고친 것만 바꾼다.
    save() {
      const now = readJson(file, {});
      for (const k of touched) now[k] = rows[k];
      const tmp = `${file}.${process.pid}.tmp`;
      writeFileSync(tmp, JSON.stringify(now, null, 1)); renameSync(tmp, file);
    },
  };
}

// 괄호 안은 대개 회사 이름이지만, 경력·고용·지역이 적혀 있으면 다른 공고라는 뜻이다.
const DIFFERENT = /신입|경력|\d+\s*년|인턴|정규|계약|파견|서울|부산|대구|인천|광주|대전|울산|세종|경기|강원|충|전북|전남|전라|경북|경남|경상|제주|지점|지역/;
export const titleKey = (t, company) => t.toLowerCase().replace(/[\[(（【]([^\])）】]*)[\])）】]/g, (_, x) => DIFFERENT.test(x) ? x : '').replaceAll(company.toLowerCase(), '').replace(/채용|모집|공고|담당자|[^\p{L}\p{N}]/gu, '');

// "[화장품사업부] 영업"과 "[식품사업부] 영업"은 다른 공고다. 회사 이름은 꼬리표로 치지 않는다.
export const tagsOf = (t, company) => [...t.matchAll(/[\[(（【]([^\])）】]*)[\])）】]/g)].map(m => normCompany(m[1]).replace(/[^\p{L}\p{N}]/gu, '')).filter(x => x && !normCompany(company).includes(x) && !x.includes(normCompany(company).replace(/[(（].*/, '')));
const clash = (a, b) => { const x = tagsOf(a.title, a.company), y = tagsOf(b.title, b.company); return x.length > 0 && y.length > 0 && !x.some(t => y.includes(t)); };

// 마감 지난 것은 빼고, 다른 사이트에 올라온 같은 공고는 하나로 합친다. 한 사이트 안에서는 합치지 않는다.
// reviews는 공고 글이 그때와 같을 때만 붙인다.
export function active(rows, date = today(), reviews = {}) {
  const out = [], by = new Map();
  for (const r of Object.values(rows)) {
    if (r.gone || (r.deadline && r.deadline < date)) continue;
    const key = `${r.source}:${r.id}`, rv = reviews[key], valid = rv && rv.hash === hashOf(r);
    const mine = { ...r, key, sources: [r.source], ...(valid ? { review: rv } : rv ? { changed: true } : {}) };
    const k = normCompany(r.company) + '|' + (titleKey(r.title, r.company) || r.title);
    const same = by.get(k) || by.set(k, []).get(k);
    const prev = same.find(x => !x.sources.includes(r.source) && !clash(x, r));
    if (!prev) { same.push(mine); out.push(mine); continue; }
    const best = (r.body || '').length > (prev.body || '').length ? mine : { ...prev };
    const review = best.review || prev.review || mine.review;
    const checked = [prev.checked, mine.checked].filter(Boolean).sort().at(-1);
    Object.assign(prev, best, { ...(review ? { review } : {}), ...(checked ? { checked } : {}), sources: [...prev.sources, r.source], keys: [...(prev.keys || [prev.key]), mine.key], firstSeen: prev.firstSeen < r.firstSeen ? prev.firstSeen : r.firstSeen });
  }
  return out;
}
