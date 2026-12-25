// 라벨과 프로필을 견준다. 공고에 적힌 사실로 확실히 안 되는 것만 뺀다.
// 모르는 것은 빼지 않고 '확인'으로 남긴다. 마지막 판단은 에이전트가 원문과 이력서를 읽고 한다.
import { ROLE_NAMES } from './labels.mjs';
import { tell } from './applied.mjs';

const FIELDS = {
  years: 'number', roles: 'list', queries: 'list', keywords: 'list', english: 'boolean', driving: 'boolean', coding: 'boolean', video: 'boolean', licenses: 'list',
  minPay: 'number', locations: 'list', employment: 'list', minEmployees: 'number', excludeCompanies: 'list', excludeWords: 'list',
};
const kind = v => Array.isArray(v) && v.every(x => typeof x === 'string') ? 'list' : typeof v;

export function checkProfile(p) {
  for (const [k, v] of Object.entries(p)) {
    if (!FIELDS[k]) throw new Error(`profile.json에 모르는 칸: ${k} (가능: ${Object.keys(FIELDS).join(', ')})`);
    if (v !== null && kind(v) !== FIELDS[k]) throw new Error(`profile.json의 ${k}는 ${FIELDS[k]}이어야 한다`);
  }
  const bad = (p.roles || []).filter(r => !ROLE_NAMES.includes(r));
  if (bad.length) throw new Error(`모르는 직무: ${bad.join(', ')} (가능: ${ROLE_NAMES.join(', ')})`);
  return p;
}

const has = (text, words) => (words || []).filter(w => w && text.toLowerCase().includes(w.toLowerCase()));

const SIDO = ['서울', '부산', '대구', '인천', '광주', '대전', '울산', '세종', '경기', '강원', '충북', '충남', '전북', '전남', '경북', '경남', '제주'];
const place = s => s.replace(/충청(북|남)도/g, '충$1').replace(/전라(북|남)도/g, '전$1').replace(/경상(북|남)도/g, '경$1').replace(/전북특별자치도/g, '전북')
  .replace(/(특별자치|특별|광역)(시|도)/g, '').replace(/([가-힣]{2,})(시|도)(?![가-힣])/g, '$1');

// 'yes' | 'no' | 'ask'
export function inPlace(loc, wants) {
  const l = place(loc), w = wants.map(place);
  if (has(l, w).length) return 'yes';
  const sido = SIDO.filter(s => l.includes(s));
  if (!sido.length || /전국|재택|원격|외\s*\d/.test(l)) return 'ask';
  const onlySido = l.replace(/대한민국|[\s,]/g, '') === sido.join('');
  return onlySido && w.some(x => !SIDO.includes(x)) ? 'ask' : 'no';
}

export function judge(row, p, past = { others: [] }) {
  const l = row.labels, no = [], ask = [], good = [];
  let score = 0;

  if (p.years != null) {
    const { value, min, why } = l.career;
    if (value === '신입 가능') { if (p.years < 1) { score += 2; good.push('신입 가능'); } }
    else if (min > 0 && p.years < min) no.push(`경력 ${min}년 이상: ${why}`);
    else if (value === '경력') { if (p.years < 1) no.push(`경력직: ${why}`); else if (min === undefined) ask.push(`필요한 경력 연수를 모름: ${why}`); }
    else ask.push(`경력 조건 ${value}${why ? `: ${why}` : ''}`);
  }
  for (const [k, name] of [['english', '영어'], ['driving', '운전'], ['coding', '코딩'], ['video', '영상 편집']]) {
    if (p[k] === true) continue;
    if (l[k].value === '필수') (p[k] === false ? no : ask).push(`${name} 필수: ${l[k].why}`);
    if (p[k] === false && l[k].value === '언급') ask.push(`${name} 언급: ${l[k].why}`);
  }
  if (/필수|언급$/.test(l.license.value) && !has(l.license.why, p.licenses).length) ask.push(`자격증 조건: ${l.license.why}`);
  if (p.minPay) {
    const { value, min, max } = l.pay;
    if (value !== '명시') ask.push('급여 표시 없음');
    else if (max !== undefined && max < p.minPay) no.push(`급여 최대 ${max}만원`);
    else if (max === undefined && min < p.minPay) ask.push(`급여 ${min}만원부터`);
    else { score += 2; good.push(max === undefined ? `급여 ${min}만원 이상` : min === max ? `급여 ${min}만원` : `급여 ${min}~${max}만원`); }
  }
  if (p.locations?.length) {
    const at = l.location.value === '모름' ? 'ask' : inPlace(l.location.value, p.locations);
    if (at === 'ask') ask.push(`지역 ${l.location.value}`);
    if (at === 'no') no.push(`지역 ${l.location.value}`);
  }
  if (p.employment?.length) {
    const all = l.employment.all, head = s => s.split('(')[0];
    if (!all) ask.push(l.employment.value === '모름' ? '고용 형태 표시 없음' : `고용 형태: ${l.employment.why}`);
    else if (!all.some(a => has(a, p.employment).length)) {
      // "인턴(전환형)"을 원하는데 공고가 전환을 말하지 않았을 뿐이면 물어볼 일이다.
      if (all.some(a => p.employment.some(w => w.includes('전환') && head(w) === a))) ask.push(`정규직 전환 여부 모름: ${l.employment.value}`);
      else no.push(`고용 형태 ${l.employment.value}`);
    }
  }
  if (p.minEmployees) {
    if (!row.employees) ask.push('회사 규모 표시 없음');
    else if (row.employees < p.minEmployees) no.push(`직원 ${row.employees}명`);
  }
  if (past.exact) no.push(`이미 지원한 공고: ${tell(past.exact)}`);
  if (past.others.length) ask.push(`전에 지원한 회사: ${past.others.map(tell).join(' / ')}`);
  if (has(row.company, p.excludeCompanies).length) no.push('제외한 회사');
  const banned = has(row.title, p.excludeWords);
  if (banned.length) no.push(`제외한 말: ${banned.join(', ')}`);

  if (p.roles?.length) {
    const hit = (l.role.all || []).filter(r => p.roles.includes(r));
    if (hit.length) { score += 4; good.push(hit.join('·')); }
    else if (l.role.all) score -= 4; // 다른 직무로 확인된 공고는 아래로
  }
  const inTitle = has(row.title, p.keywords), inBody = has(row.body || '', p.keywords);
  score += Math.min(4, inTitle.length * 2) + Math.min(4, inBody.length);
  const words = [...new Set([...inTitle, ...inBody])];
  if (words.length) good.push(`겹치는 말: ${words.slice(0, 6).join(', ')}`);
  if (l.read.value !== '본문 읽음') ask.push('본문을 다 읽지 못함');

  return { verdict: no.length ? '제외' : ask.length ? '확인' : '맞음', score, no, ask, good };
}
