// 공고의 사실만 라벨로 만든다. 누구에게 맞는지는 여기서 판단하지 않는다.
// 라벨마다 근거 문장(why)을 남긴다. 근거가 없으면 '모름', 서로 다르면 '확인 필요'.

const L = (value, why = '') => ({ value, why: why.slice(0, 200) });
const UNKNOWN = L('모름');

// 제목 말만으로 이루어진 줄만 제목으로 본다. "비즈니스 영어 필수"처럼 내용이 섞인 줄은 조건이다.
const HEADS = [
  ['unknown', /^(자격\s*(요건|조건)?|필수)\s*(및|\/|·|&)\s*우대\s*(사항|조건|요건)?$/],
  ['preferred', /^(우대\s*(사항|조건|요건|역량)?|.{0,16}있으면\s*(더|더욱)?\s*좋.{0,8}|이런\s*분이면\s*더.{0,10}|이런\s*분을?\s*우대.{0,6}|preferred(\s*qualifications?)?|nice to have|plus)$/i],
  ['required', /^((지원|응모)?\s*자격\s*(요건|조건|사항)?|필수\s*(사항|요건|조건|자격|역량)?|(필요|요구)\s*(역량|조건|사항)|이런\s*분을?\s*(찾|원|기다|모|환영).{0,12}|.{0,14}(함께하고\s*싶|찾고\s*있|기다리고\s*있|모시고\s*싶).{0,8}|(basic\s*)?(requirements?|qualifications?))$/i],
  ['other', /^((주요|담당|상세|수행|모집)?\s*(업무|역할|직무|부문|분야)\s*(내용|소개|안내|상세)?|.{0,10}(하는|할)\s*일.{0,6}|.{0,14}(업무를|일을)\s*(하|합|해|담당).{0,8}|(복지|혜택|복리\s*후생).{0,10}|(채용|전형|지원)\s*(절차|과정|프로세스|일정|안내|방법|서류).{0,8}|근무\s*(조건|환경|지|지역|형태|시간|요일)|(회사|기업|팀|조직|포지션|서비스)\s*소개|(유의|참고|기타|안내)\s*사항|(접수|제출)\s*(방법|서류|기간)|benefits|about\b.{0,14})$/i],
];
const EDGE = /^[\s\[\]<>()【】「」■●▶◆◇○□#*\-–•·✔✅👉🔎:：]+|[\s\[\]<>()【】「」■●◆#*\-–•·:：!?.~]+$/gu;
const bareOf = t => t.replace(/^\s*\d+[.)]\s*/, '').replace(EDGE, '');
const headOf = t => { const b = bareOf(t).replace(/\s*\([^)]*\)$/, ''); return b.length <= 30 ? HEADS.find(([, re]) => re.test(b))?.[0] : undefined; };

// 줄마다 가장 가까운 위쪽 제목의 구역을 붙인다. 줄 안에 필수·우대가 적혀 있으면 그것이 먼저다.
export function sections(body) {
  let cur = 'unknown';
  return String(body ?? '').split('\n').map(text => {
    const head = headOf(text);
    if (head) { cur = head; return { text, section: cur, head: true }; }
    const colon = text.match(/^([^:：]{2,14})[:：]\s*\S/);
    const inHead = colon && headOf(colon[1]);
    if (inHead) cur = inHead;
    const section = /우대|있으면\s*좋/.test(text) ? 'preferred' : /필수/.test(text) ? 'required' : cur;
    return { text, section, head: false };
  });
}

const DENIED = /없어도|없으셔도|못\s*해도|못하셔도|몰라도|무관|불필요|필수\s*(가|는)?\s*아(님|니|닙)|상관\s*없|필요\s*없|처음이어도/;

// 여러 직무를 한 공고에 모아 뽑으면, 한 직무의 조건을 전체 조건으로 읽으면 안 된다.
const isMulti = (p, lines) => /각\s*(분야|부문|직무)|부문별|분야별|대규모|수시\s*채용|공개\s*채용|신입\s*및\s*경력\s*(사원)?\s*(채용|모집)/.test(p.title) || lines.filter(l => l.head && l.section === 'required').length >= 2;

function need(lines, re, bodyRead, multi) {
  const hits = lines.filter(l => re.test(l.text) && !DENIED.test(l.text));
  const by = s => hits.find(h => h.section === s);
  if (by('required')) return multi ? L('언급', `여러 직무 공고: ${by('required').text}`) : L('필수', by('required').text);
  if (by('preferred')) return L('우대', by('preferred').text);
  if (hits[0]) return L('언급', hits[0].text);
  return bodyRead ? L('언급 없음') : UNKNOWN;
}

// "경력 3~10년", "3년 이상"에서 최소 연수. "2026년"은 연수가 아니다.
const minYears = t => {
  const m = String(t).match(/(?<![\d.])(\d{1,2})\s*(?:[~\-–]\s*\d{1,2}\s*)?(?:년(?!제|도|\s*\d{1,2}\s*월)|\+?\s*years?)/i);
  return m && Number(m[1]) <= 30 ? Number(m[1]) : undefined;
};

function career(p, lines, multi) {
  const c = p.careerText || '';
  const open = /신입|무관|newcomer|entry/i.test(c);
  const title = /(?<!\d)\d{1,2}\s*(?:[~\-–]\s*\d{1,2}\s*)?년\s*(차|이상|↑|~)|경력\s*(직|사원|\d)/.test(p.title) && !/신입|무관|인턴/.test(p.title) ? p.title : '';
  const body = lines.find(l => !l.head && (l.section === 'required' || /^\W*경력\s*[:：]/.test(l.text)) && minYears(l.text) > 0
    && /경력|경험|실무|이상|experience/i.test(l.text) && !/신입|무관|졸업|재학|병역|만\s*\d/.test(l.text))?.text;
  const hard = title || body;
  if (open) return hard ? L('확인 필요', `${c} / 원문: ${hard}`) : L('신입 가능', c);
  if (c) {
    const said = minYears(c), found = minYears(title) ?? minYears(body);
    if (said === 0) return { ...L('확인 필요', body ? `${c} / 원문: ${body}` : c), min: 0 };
    if (said === undefined) return { ...L('경력', found ? `${c} / 원문: ${hard}` : c), min: found };
    if (found && found > said) return { ...L('확인 필요', `${c} / 원문: ${minYears(title) ? title : body}`), min: said };
    return { ...L('경력', c), min: said };
  }
  const said = lines.find(l => /경력\s*무관|신입\s*(?:가능|지원|\/|·|및|환영)|신입[,/·]\s*경력/.test(l.text))?.text || (/신입|경력\s*무관/.test(p.title) && p.title);
  if (said) return hard && hard !== said ? L('확인 필요', `${said} / ${hard}`) : L('신입 가능', said);
  if (hard) return multi ? L('확인 필요', `여러 직무 공고: ${hard}`) : { ...L('경력', hard), min: minYears(title) ?? minYears(body) };
  return /경력/.test(p.title) ? L('경력', p.title) : UNKNOWN;
}

const TYPES = [
  ['정규직', /정규직|full[_ -]?time/i], ['계약직', /계약직|contract|기간제|temporary/i], ['인턴', /인턴|intern(?!al|ation)/i],
  ['프리랜서·위촉', /프리랜서|위촉|freelance/i], ['파견', /파견/], ['아르바이트', /아르바이트|알바|파트\s*타(임|이머)|(?<![가-힣])파트(?=\s*[·,/]|\s*$)|part[_ -]?time/i],
];
const typesIn = t => { const s = String(t || '').replace(/비정규직/g, '계약직').replace(/정규직\s*(으로\s*)?(채용\s*)?(전환|연계)|정규직\s*채용\s*(가능|기회)/g, ''); return TYPES.filter(([, re]) => re.test(s)).map(([n]) => n); };

function employment(p, lines) {
  const i = lines.findIndex(l => /(고용|근무|채용|계약)\s*형태/.test(l.text));
  const line = i < 0 ? '' : typesIn(lines[i].text).length ? lines[i].text : lines[i + 1]?.text || '';
  const conv = [p.employmentText, p.title, ...lines.map(l => l.text)].find(t => t && /정규직\s*(으로\s*)?(채용\s*)?(전환|연계)|전환형|채용\s*전환|전환\s*(가능|검토|기회)/.test(t));
  const named = (types, why) => {
    const all = types.map(t => t === '인턴' ? (/체험형/.test(p.title + why) ? '인턴(체험형)' : conv ? '인턴(전환형)' : t) : t === '계약직' && conv ? '계약직(전환 언급)' : t);
    return { ...L(all.join('·'), conv && all.some(a => /전환/.test(a)) ? conv : why), all };
  };
  const given = typesIn(p.employmentText), inTitle = typesIn(p.title), inLine = typesIn(line);
  if (given.length === 1 && given[0] === '정규직') {
    // 표기는 정규직인데 제목이 인턴이거나, 본문이 "계약직 3개월 후 전환"인 공고가 있다.
    if (inTitle.length && !inTitle.includes('정규직')) return named(inTitle, p.title);
    if (inLine.length && !inLine.includes('정규직')) return L('확인 필요', `${p.employmentText} / 원문: ${line}`);
  }
  if (given.length) return named(given, p.employmentText);
  if (inTitle.length) return named(inTitle, p.title);
  return inLine.length ? named(inLine, line) : UNKNOWN;
}

// 만원 단위 금액들. "4,000~5,000만원", "1억 2,000만원"을 읽는다.
export function amounts(text) {
  const s = String(text).replace(/(\d),(?=\d{3})/g, '$1')
    .replace(/(평균\s*연봉|축하금|보너스|인센티브|성과급|상여|보상금|매출|투자|지원금|복지|거래액)[^,/|\n]*/g, ' ')
    .replace(/(\d{4,5})(\s*[~\-–]\s*)(?=\d{4,5}\s*만)/g, '$1만$2');
  // 월급은 열두 달치로 바꿔 견준다.
  const month = [...s.matchAll(/월\s*(?:급여?|급)?\s*[:：]?\s*(?:약\s*)?(\d{3})\s*만/g)].map(m => Number(m[1]) * 12);
  if (month.length) return month;
  return [...s.matchAll(/(\d+(?:\.\d+)?)\s*억\s*(?:(\d{1,4})\s*만)?|(?<!\d)(\d{4,5})\s*만/g)]
    .map(m => m[3] ? Number(m[3]) : Math.round(Number(m[1]) * 10000) + Number(m[2] || 0)).filter(n => n >= 1000 && n <= 50000);
}

function pay(p, lines) {
  const cand = [p.payText, p.title, ...lines.map(l => l.text)].filter(Boolean);
  const stated = cand.find(t => (t === p.payText || /연봉|초봉|기본급|급여|월급|연\s*\d|월\s*\d{3}\s*만/.test(t)) && amounts(t).length);
  if (stated) {
    const n = amounts(stated);
    const floor = n.length === 1 && /이상|부터|최소|~\s*(협의)?\s*$/.test(stated);
    return { ...L('명시', stated), min: Math.min(...n), ...(floor ? {} : { max: Math.max(...n) }) };
  }
  const talk = cand.find(t => /(연봉|급여|처우)[^\n]{0,20}(협의|협상)|내규|면접\s*후\s*결정/.test(t));
  return talk ? L('협의', talk) : UNKNOWN;
}

const ROLES = [
  ['PM·PO·기획', /\bP[MO]\b|프로덕트\s*(매니저|오너)|product\s*(manager|owner)|서비스\s*기획|기획자|프로젝트\s*매니저/i],
  ['AI 빌더', /AI[- ]?native|AX\b|\bAI\b.{0,20}(빌더|builder)|AI\s*(빌더|builder|에이전트|활용|전환|컨설턴트|솔루션)|노코드|자동화\s*(매니저|담당)/i],
  ['개발·데이터', /개발자|엔지니어|engineer|developer|프론트엔드|백엔드|데이터(?!\s*센터)|(iOS|안드로이드|flutter|웹|앱|서버|소프트웨어)\s*개발|\bML\b|\bQA\b/i],
  ['영업·사업개발', /영업|세일즈|sales|사업\s*개발|\bB[DS]\b|\bSDR\b|\bBDR\b|어카운트|account\s*(manager|executive)|파트너십|제휴/i],
  ['고객 성공·CS', /\bCSM?\b|\bCX\b|고객\s*(성공|경험|지원|상담)|customer\s*success|온보딩/i],
  ['마케팅', /마케[터팅]|marketing|marketer|그로스|growth|퍼포먼스|브랜드|\bCRM\b/i],
  ['콘텐츠·엔터', /콘텐츠|컨텐츠|에디터|\bPD\b|\bA&R\b|매니지먼트|공연|팬덤|영상|음원|음반|엔터테인먼트/i],
  ['디자인', /디자이너|디자인|designer/i],
  ['운영·지원', /운영|operation|총무|인사|\bHR\b|리크루[터팅]|채용\s*(담당|매니저)|회계|재무|경영\s*지원|\bMD\b/i],
];
export const ROLE_NAMES = ROLES.map(([n]) => n);
export const roleOf = title => ROLES.filter(([, re]) => re.test(title)).map(([n]) => n);

// 코드를 직접 짜거나 읽어야 하는 일. "AI 도구로 만들어 본 경험"이나 "개발자와 협업"은 여기에 넣지 않는다.
const NOT_CODE = /바코드|노\s*코드|비개발자?|(\S+\s+)?개발(자|팀|직군)?(들)?\s*(와|과|및).{0,12}(협업|소통|논의)|코드\s*(를\s*)?(작성\s*)?없이|코딩\s*(경험|지식)?\s*(이|을|은|가)?\s*(없|몰|못)[가-힣]*/g;
const CODE_RE = /(?<![가-힣])(소스\s*)?코드(를|의|\s)?\s*.{0,8}(읽|수정|작성|리뷰|이해)|코딩\s*(가능|능력|역량|테스트|경험)|프로그래밍|개발\s*언어|^[^가-힣a-z]*개발\s*(경력|경험)|(백엔드|프론트엔드|서버|풀스택|소프트웨어|SW|웹|앱|시스템|프로그램)\s*개발\s*(경험|경력|역량|능력)|\b(python|sql|java|javascript|typescript|kotlin|react|node\.?js|spring)\b|파이썬|(?<![a-z])c(\+\+|#)(?![a-z])/i;
const CODE = { test: t => CODE_RE.test(t.replace(NOT_CODE, ' ')) || /\bSwift(UI)?\b/.test(t) };
const NOT_CODER = /비개발자?|개발자\s*(채용|교육|커뮤니티|생태계|관계)\s*(담당|매니저|영업|운영|기획|마케)\S*|(상품|제품|식품|화장품|메뉴|신약|제형|교재|콘텐츠|과정|교육|사업|시장|부동산)\s*개발자/g;
const CODER_RE = /개발자|프로그래머|\b(software|product|ai|ml|data|back-?end|front-?end|full[- ]?stack|web|devops|platform|ios|android|cloud|security|machine learning)\b.{0,20}\b(engineer|developer)|(소프트웨어|데이터|백엔드|프론트엔드|서버|풀스택|AI|ML|에이전트|머신러닝|딥러닝|devops|데브옵스|클라우드|임베디드|펌웨어|iOS|안드로이드|android)\s*(개발\s*)?엔지니어|(S\/?W|소프트웨어|백엔드|프론트엔드|서버|풀스택|웹|앱|iOS|안드로이드|android|임베디드|펌웨어)\s*개발/i;
const CODER = { test: t => CODER_RE.test(t.replace(NOT_CODER, ' ')) };

export function label(p) {
  const lines = sections(p.body);
  const len = (p.body || '').length;
  const read = p.bodyRead ?? len >= 200;
  const multi = isMulti(p, lines);
  const roles = roleOf(p.title);
  return {
    career: career(p, lines, multi),
    employment: employment(p, lines),
    pay: pay(p, lines),
    role: roles.length ? { ...L(roles[0], p.title), all: roles } : UNKNOWN,
    english: need(lines, /영어|토익|TOEIC|OPIC|오픽|토스\s*(스피킹|레벨|level|\d)|TOEFL|english/i, read, multi),
    coding: CODER.test(p.title) ? L('필수', p.title) : need(lines, CODE, read, multi),
    driving: need(lines, /운전\s*(면허|가능)|자차|자가\s*차량/, read, multi),
    license: need(lines, /기사\s*자격|자격증\s*(소지|보유|필수)|(?<!운전\s*)면허\s*(소지|보유)/, read, multi),
    video: need(lines, /프리미어|에프터|애프터\s*이펙트|영상\s*(편집|촬영)/, read, multi),
    size: p.employees ? L(`${p.employees}명`, '사이트 표기') : UNKNOWN,
    location: p.location ? L(p.location, '사이트 표기') : UNKNOWN,
    read: L(read ? '본문 읽음' : '본문 부족', `${len}자`),
  };
}
