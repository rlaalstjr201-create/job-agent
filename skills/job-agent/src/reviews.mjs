// 에이전트가 원문을 읽고 남긴 기록. 규칙 라벨을 고친 것과, 추천하지 않은 이유를 담는다.
// 공고 글이 바뀌면 기록은 효력을 잃고, 프로필이 바뀌면 추천하지 않은 이유만 효력을 잃는다.
import { createHash } from 'node:crypto';
import { ROLE_NAMES } from './labels.mjs';

const TEXT = ['title', 'careerText', 'employmentText', 'payText', 'location', 'body'];
const hash = s => createHash('sha1').update(s).digest('hex').slice(0, 12);
const squash = s => String(s ?? '').replace(/\s+/g, '');
export const hashOf = row => hash(TEXT.map(k => squash(row[k])).join('|'));

// 검색어와 제외 목록은 도구가 그때그때 적용하므로, 바뀌어도 다시 읽을 이유가 아니다.
const LISTS = ['queries', 'keywords', 'excludeCompanies', 'excludeWords'];
export const profileHash = p => hash(JSON.stringify(Object.entries(p || {}).filter(([k]) => !LISTS.includes(k)).filter(([, v]) => v != null && !(Array.isArray(v) && !v.length)).sort(([a], [b]) => a.localeCompare(b))));

const NEED = ['필수', '우대', '언급', '언급 없음'];
const VALUES = { career: ['신입 가능', '경력', '확인 필요', '모름'], pay: ['명시', '협의', '모름'], english: NEED, driving: NEED, coding: NEED, license: NEED, video: NEED };
const LISTED = { role: ROLE_NAMES, employment: ['정규직', '계약직', '계약직(전환 언급)', '인턴', '인턴(전환형)', '인턴(체험형)', '프리랜서·위촉', '파견', '아르바이트'] };

function clean(name, x, row) {
  const bad = m => { throw new Error(`${name}: ${m}`); };
  if (!x || typeof x !== 'object') bad('{ "value": ..., "why": ... } 꼴이어야 한다');
  const out = { value: x.value, why: x.why ?? '', by: 'AI' };
  if (LISTED[name]) {
    if (!Array.isArray(x.all) || x.all.some(v => !LISTED[name].includes(v))) bad(`all은 이 가운데서 고른 목록이어야 한다: ${LISTED[name].join(', ')}`);
    if (name === 'employment' && !x.all.length) bad('all이 비었다');
    out.all = [...new Set(x.all)];
    out.value = out.all.length ? (name === 'role' ? out.all[0] : out.all.join('·')) : '해당 없음';
    if (name === 'role') out.why ||= row.title;
  } else if (!VALUES[name]) bad(`고칠 수 없는 라벨 (가능: ${[...Object.keys(VALUES), ...Object.keys(LISTED)].join(', ')})`);
  else if (!VALUES[name].includes(x.value)) bad(`value는 이 가운데 하나여야 한다: ${VALUES[name].join(', ')}`);
  for (const k of ['min', 'max']) if (x[k] != null) { if (!Number.isFinite(x[k])) bad(`${k}은 숫자여야 한다`); out[k] = x[k]; }
  if (name === 'pay' && out.value === '명시' && out.min == null) bad('min에 연봉을 만원 단위로 적는다');
  // 근거는 원문에 그대로 있는 문장만 받는다. 지어낸 근거를 막는다.
  if (!['언급 없음', '모름'].includes(out.value)) {
    const why = squash(out.why);
    if (why.length < 2 || !TEXT.some(k => squash(row[k]).includes(why))) bad(`why가 원문에 없다: ${String(out.why).slice(0, 80)}`);
  }
  out.why = String(out.why).slice(0, 200);
  return out;
}

export function makeReview(x, row, profile, today, old) {
  if (!x.labels && x.skip === undefined) throw new Error('labels나 skip 가운데 하나는 있어야 한다');
  if (x.skip !== undefined && typeof x.skip !== 'string') throw new Error('skip은 추천하지 않은 이유를 적은 글이어야 한다');
  const now = hashOf(row), keep = old?.hash === now ? old : {};
  const labels = { ...keep.labels };
  for (const [k, v] of Object.entries(x.labels || {})) labels[k] = clean(k, v, row);
  const skip = x.skip !== undefined ? x.skip.trim() : keep.skip;
  return { hash: now, read: today, labels, ...(skip ? { skip, profile: x.skip !== undefined ? profileHash(profile) : keep.profile } : {}) };
}

export const withReview = row => row.review ? { ...row, labels: { ...row.labels, ...row.review.labels } } : row;
