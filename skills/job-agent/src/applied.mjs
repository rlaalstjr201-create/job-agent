// 지원 이력. 회사가 아니라 공고 단위로 견준다. 같은 회사의 다른 직무는 빼지 않고 이력만 알려 준다.
import { normCompany } from './text.mjs';
import { titleKey, tagsOf, isoDate } from './ledger.mjs';

const REPOST_DAYS = 90; // 이보다 오래된 같은 이름의 공고는 새로 뽑는 것일 수 있다

// "가나랩스(다라톡)"는 두 이름 모두로 찾는다.
const COMMON = /^(본사|지사|.*지점|서울|부산|대구|인천|광주|대전|경기|제주|코리아|한국|korea)$/;
const names = c => normCompany(c).split(/[()（）[\]/]/).filter(x => x.length > 1 && !COMMON.test(x));
const sameName = (a, b) => names(a).some(x => names(b).includes(x));
// 이름이 겹치기만 해도 알려는 준다. 공고를 빼는 데는 쓰지 않는다.
export const sameCompany = (a, b) => names(a).some(x => names(b).some(y => x === y || (Math.min(x.length, y.length) >= 4 && (x.includes(y) || y.includes(x)))));

// 같은 사이트에 번호가 다른 공고면 꼬리표까지 같아야 같은 공고로 본다.
function sameTitle(a, row, keys) {
  if (!a.title || titleKey(a.title, a.company) !== titleKey(row.title, row.company)) return false;
  const x = tagsOf(a.title, a.company), y = tagsOf(row.title, row.company);
  const sameSite = a.key && keys.some(k => k.split(':')[0] === a.key.split(':')[0]);
  return sameSite ? x.join() === y.join() : !x.length || !y.length || x.some(t => y.includes(t));
}
const recent = (a, today) => !a.date || (Date.parse(today) - Date.parse(a.date)) / 864e5 <= REPOST_DAYS;

export function history(row, list, today) {
  const keys = [row.key, ...(row.keys || [])];
  const others = list.filter(a => sameCompany(a.company, row.company));
  const exact = list.find(a => a.key && keys.includes(a.key)) || others.find(a => sameName(a.company, row.company) && sameTitle(a, row, keys) && recent(a, today));
  return { exact, others: others.filter(a => a !== exact).map(a => sameName(a.company, row.company) ? a : { ...a, title: `${a.company} ${a.title || ''}`.trim() }) };
}

export const tell = a => `${a.title || '직무 기록 없음'} (${[a.date, a.result || '결과 모름'].filter(Boolean).join(', ')})`;

// 같은 공고를 다시 넣으면 결과를 고쳐 쓴다. 키가 있으면 회사와 제목은 모아 둔 공고에서 채운다.
export function mergeApplied(list, added, rows = {}) {
  const out = list.map(a => ({ ...a }));
  for (const x of added) {
    const row = rows[x.key];
    const a = Object.fromEntries(Object.entries({ company: x.company || row?.company, title: x.title || row?.title, key: x.key, date: x.date, result: x.result }).filter(([, v]) => v));
    if (Object.values(a).some(v => typeof v !== 'string') || !a.company?.trim()) throw new Error(`지원 이력에는 회사 이름이 글로 있어야 한다: ${JSON.stringify(x).slice(0, 120)}`);
    if (a.date && !(a.date = isoDate(a.date))) throw new Error(`날짜는 2027-01-31 꼴로 적는다: ${x.date}`);
    const old = out.find(o => o.key && a.key ? o.key === a.key
      : normCompany(o.company) === normCompany(a.company) && titleKey(o.title || '', o.company) === titleKey(a.title || '', a.company));
    if (old) Object.assign(old, a); else out.push(a);
  }
  return out;
}
