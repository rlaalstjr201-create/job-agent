// 사이트마다 list(목록 → {id,url,...})와 detail(상세 → 공고)만 구현한다.
// 새 사이트를 넣으려면 여기 하나 추가하면 된다. 요청은 반드시 http.mjs를 거친다.
import { getText } from './http.mjs';
import { strip, decode, nextData, jobPosting } from './text.mjs';

const uniq = a => [...new Set(a)];
const EMP = { FULL_TIME: '정규직', FULL_TIME_WORKER: '정규직', CONTRACT: '계약직', CONTRACT_WORKER: '계약직', INTERN: '인턴', INTERN_WORKER: '인턴', PART_TIME: '아르바이트', PART_TIME_WORKER: '아르바이트', FREELANCER: '프리랜서', CONTRACTOR: '계약직', TEMPORARY: '계약직' };
const emp = v => [v].flat().filter(Boolean).map(x => EMP[x] || x).join(', ');
const day = v => {
  if (!v) return null;
  const d = typeof v === 'number' ? new Date(v + 9 * 3600e3) : null;
  return d ? d.toISOString().slice(0, 10) : String(v).slice(0, 10);
};
const parts = (...pairs) => pairs.filter(([, v]) => v).map(([h, v]) => (h ? h + '\n' : '') + strip(v)).join('\n');
const need = (v, what) => { if (!v) throw new Error(`${what} 없음: 페이지 구조가 바뀐 것 같다`); return v; };

const linkareer = {
  async *list({ pages }) {
    for (let page = 1; page <= pages; page++) {
      const st = need(nextData(await getText(`https://linkareer.com/list/recruit?page=${page}`))?.props?.pageProps?.__APOLLO_STATE__, '링커리어 목록');
      for (const a of Object.values(st)) {
        // type 5 = 채용. 대외활동·공모전은 뺀다.
        if (a.__typename === 'Activity' && a.type === 5) yield { id: a.id, url: `https://linkareer.com/activity/${a.id}` };
      }
    }
  },
  async detail(s) {
    const st = need(nextData(await getText(s.url))?.props?.pageProps?.__APOLLO_STATE__, '링커리어 상세');
    const a = need(st[`Activity:${s.id}`], '링커리어 공고');
    const types = a.jobTypes || [];
    const career = [types.includes('NEW') && '신입', types.includes('EXPERIENCED') && '경력'].filter(Boolean).join('/');
    return {
      title: a.title, company: a.organizationName, deadline: day(a.recruitCloseAt),
      careerText: career, employmentText: emp(types.filter(t => EMP[t])),
      payText: a.minSalary ? `연봉 ${a.minSalary}만원 이상` : '',
      location: (a.regions || []).map(r => r.name).join(', '), body: strip(st[a.detailText?.__ref]?.text),
    };
  },
};

const rallit = {
  async *list() {
    const xml = await getText('https://www.rallit.com/server-sitemap.xml');
    const rows = [...xml.matchAll(/<loc>\s*(https:\/\/www\.rallit\.com\/positions\/(\d+)[^<\s]*)[\s\S]*?(?:<lastmod>([^<]+)|<\/url>)/g)];
    rows.sort((a, b) => (b[3] || '').localeCompare(a[3] || '') || b[2] - a[2]);
    for (const r of rows) yield { id: r[2], url: `https://www.rallit.com/positions/${r[2]}` };
  },
  async detail(s) {
    const p = need(nextData(await getText(s.url))?.props?.pageProps?.position, '랠릿 공고');
    if (p.status?.code && p.status.code !== 'HIRING') return null;
    const lv = p.jobLevels || []; // jobLevel(단수)은 모두 IRRELEVANT라 쓰지 않는다
    return {
      title: p.title, company: p.companyName, deadline: p.isAlwaysHiring ? null : day(p.endedAt),
      careerText: lv.some(x => /INTERN|BEGINNER/.test(x)) ? '신입' : lv.includes('IRRELEVANT') ? '경력무관' : lv.length ? `경력 (${uniq(lv).join('·')})` : '',
      payText: p.minimumSalary ? `연봉 ${p.minimumSalary}만원 이상` : '', location: p.addressRegion?.name || p.addressMain, applyUrl: p.applyUrl,
      body: parts(['포지션 소개', p.description], ['주요 업무', p.responsibilities], ['자격요건', p.basicQualifications], ['우대사항', p.preferredQualifications], ['혜택 및 복지', p.benefits]),
    };
  },
};

const groupby = {
  // 목록 한 쪽에 열두 건만 실려 있어, 상세에 딸린 비슷한 공고를 따라가며 넓힌다.
  async *list({ found }) {
    const html = await getText('https://groupby.kr/positions');
    const queue = uniq([...html.matchAll(/\/positions\/(\d+)/g)].map(m => m[1]));
    const seen = new Set();
    while (queue.length || found.length) {
      queue.push(...found.splice(0));
      const id = queue.shift();
      if (!id || seen.has(id)) continue;
      seen.add(id);
      yield { id, url: `https://groupby.kr/positions/${id}` };
    }
  },
  async detail(s, { found }) {
    const pp = need(nextData(await getText(s.url))?.props?.pageProps, '그룹바이 상세');
    const p = need(pp.fallbackDataRaw, '그룹바이 공고');
    found.push(...(pp.relatedPositionsFallback || []).map(x => String(x.id)));
    const r = p.experienceRange;
    return {
      title: p.name, company: p.startup?.name, employees: p.startup?.memberCount, deadline: day(p.dueDate),
      careerText: [p.careerType, r?.min != null && !/신입|무관/.test(p.careerType || '') && `${r.min}~${r.max}년`].filter(Boolean).join(' '), employmentText: emp(p.employmentType),
      payText: p.minDesiredSalary ? `연봉 ${p.minDesiredSalary}만원 ~ ${p.maxDesiredSalary}만원` : '', location: p.location?.fullName,
      body: parts(['주요 업무', p.task], ['자격요건', p.qualification], ['우대사항', p.preferred], ['전형 절차', p.hiringProcess]),
    };
  },
};

const catchjob = {
  unsure: true, // 지워진 번호와 점검 화면을 가를 수 없다
  slow: true, max: 6, // 7건 만에 429를 받은 적이 있다
  // 목록이 추천 몇 건만 실어 줘서, 거기서 본 가장 새 번호부터 거꾸로 내려간다.
  async *list() {
    const html = await getText('https://www.catch.co.kr/NCS/RecruitSearch');
    const top = Math.max(...[...html.matchAll(/RecruitInfoDetails\/(\d+)/g)].map(m => Number(m[1])));
    if (!Number.isFinite(top)) throw new Error('캐치 목록 없음: 페이지 구조가 바뀐 것 같다');
    for (let id = top; id > top - 3000; id--) yield { id: String(id), url: `https://www.catch.co.kr/NCS/RecruitInfoDetails/${id}` };
  },
  async detail(s) {
    const j = jobPosting(await getText(s.url));
    if (!j) return null; // 지워진 번호
    const body = strip(j.description);
    const pick = k => (body.match(new RegExp(`^${k}\\s*:\\s*(.+)$`, 'm')) || [])[1] || '';
    return {
      title: decode(j.title).replace(/\s*채용$/, ''), company: j.hiringOrganization?.name, deadline: day(j.validThrough),
      careerText: pick('경력'), employmentText: pick('고용형태') || emp(j.employmentType), location: pick('근무지'),
      applyUrl: j.hiringOrganization?.sameAs, body, bodyRead: false, // 캐치는 요약만 준다
    };
  },
};

const greeting = {
  async *list({ config }) {
    for (const c of config.greeting || []) {
      const base = /^https?:/.test(c) ? c.replace(/\/$/, '') : `https://${c}.career.greetinghr.com`;
      try {
        const q = nextData(await getText(base + '/home'))?.props?.pageProps?.dehydratedState?.queries || [];
        for (const o of need(q.find(x => x.queryHash === '["openings"]')?.state?.data, `그리팅 ${c} 목록`)) {
          const jp = o.openingJobPosition?.openingJobPositions?.[0] || {};
          yield { id: String(o.openingId), url: `${base}/o/${o.openingId}`, career: jp.jobPositionCareer, employment: jp.jobPositionEmployment?.employmentType, place: jp.workspacePlace?.place, group: o.group?.name };
        }
      } catch (e) { console.error(`  그리팅 ${c}: ${e.message}`); }
    }
  },
  async detail(s) {
    const q = need(nextData(await getText(s.url))?.props?.pageProps?.dehydratedState?.queries, '그리팅 상세');
    const d = need(q.find(x => x.queryHash.includes('getOpeningById'))?.state?.data?.data, '그리팅 공고');
    const o = d.openingsInfo;
    if (o.status !== 'OPEN' || /인재\s*(등록|풀)/.test(o.title)) return null;
    const c = s.career;
    return {
      title: o.title, company: d.groupInfo?.name || s.group, deadline: day(o.dueDate && Date.parse(o.dueDate)),
      careerText: !c ? '' : c.careerType === 'EXPERIENCED' ? `경력 ${c.careerFrom ?? ''}년 이상` : /NEW/.test(c.careerType) ? '신입' : '경력무관',
      employmentText: emp(s.employment), location: s.place, body: strip(o.detail),
    };
  },
};

const saramin = {
  async *list({ queries, pages }) {
    for (const q of queries) for (let page = 1; page <= pages; page++) {
      const html = await getText(`https://www.saramin.co.kr/zf_user/search/recruit?searchType=search&searchword=${encodeURIComponent(q)}&recruitSort=reg_dt&recruitPageCount=40&recruitPage=${page}`);
      const cards = html.split('class="item_recruit"').slice(1);
      if (!cards.length) break;
      for (const c of cards) {
        const id = (c.match(/^\s*value="(\d+)"/) || [])[1];
        if (!id) continue;
        const cond = [...((c.match(/class="job_condition">([\s\S]*?)<\/div>/) || [])[1] || '').matchAll(/<span>([\s\S]*?)<\/span>/g)].map(m => strip(m[1]));
        yield {
          id, url: `https://www.saramin.co.kr/zf_user/jobs/relay/view?rec_idx=${id}`,
          title: decode((c.match(/class="job_tit">[\s\S]*?title="([^"]*)"/) || [])[1]),
          company: strip((c.match(/class="corp_name">([\s\S]*?)<\/strong>/) || [])[1]).replace(/\n/g, ' '),
          deadline: mdToDate(strip((c.match(/class="date">([^<]*)/) || [])[1])), location: cond[0],
          careerText: cond.find(x => /경력|신입/.test(x)), employmentText: cond.find(x => /직$|인턴|프리랜서|위촉|파견|아르바이트/.test(x)),
        };
      }
    }
  },
  async detail(s) {
    return { ...s, body: strip(await getText(`https://www.saramin.co.kr/zf_user/jobs/relay/view-detail?rec_idx=${s.id}&rec_seq=0`)) };
  },
  // 본문 주소는 마감 뒤에도 열린다. 마감일은 공고 화면의 요약에서 다시 읽는다.
  async recheck(s) { return { deadline: saraminDeadline(await getText(s.url)) }; },
};

export function saraminDeadline(html) {
  const m = html.match(/<meta[^>]*name="description"[^>]*content="[^"]*마감일:\s*([^,"]*)/);
  if (!m) throw new Error('사람인 마감일을 못 읽음');
  return /^\d{4}-/.test(m[1]) ? m[1].trim() : null;
}

// "~ 01/21(목)" → 올해 또는 내년 날짜
export function mdToDate(t, today = new Date()) {
  const m = (t || '').match(/(\d{1,2})[/.](\d{1,2})/);
  if (!m) return /오늘/.test(t) ? day(today.getTime()) : /내일/.test(t) ? day(today.getTime() + 864e5) : null;
  const now = new Date(today.getTime() + 9 * 3600e3);
  const y = now.getUTCFullYear() + (Number(m[1]) < now.getUTCMonth() + 1 - 6 ? 1 : 0);
  return `${y}-${m[1].padStart(2, '0')}-${m[2].padStart(2, '0')}`;
}

const jobkorea = {
  async *list({ queries, pages }) {
    for (const q of queries) for (let page = 1; page <= pages; page++) {
      const html = await getText(`https://www.jobkorea.co.kr/Search/?stext=${encodeURIComponent(q)}&tabType=recruit&Page_No=${page}`);
      const cards = html.split('data-sentry-component="CardJob"').slice(1);
      if (!cards.length) break;
      for (const c of cards) {
        const id = (c.match(/GI_Read\/(\d+)/) || [])[1];
        if (id) yield { id, url: `https://www.jobkorea.co.kr/Recruit/GI_Read/${id}`, careerText: (strip(c).match(/^(경력|신입)[^•\n]*/m) || [])[0]?.trim(), location: strip((c.match(/data-sentry-component="GrayChip"[\s\S]*?<\/span><\/div><span[^>]*>([^<]*)/) || [])[1]) };
      }
    }
  },
  async detail(s) {
    const html = await getText(s.url);
    const j = jobPosting(html);
    // 점검 화면을 마감으로 읽지 않는다. 닫힌 공고에는 이 문구가 있다.
    if (!j) { if (/마감되었습니다/.test(html)) return null; throw new Error('잡코리아 공고를 못 읽음'); }
    let body = strip(decode((html.match(/srcDoc="([^"]*)"/i) || [])[1]));
    const link = !body && descriptionUrl(html);
    if (link) body = strip(await getText(link));
    return {
      title: decode(j.title), company: decode(j.hiringOrganization?.name), deadline: day(j.validThrough),
      careerText: s.careerText || j.experienceRequirements, employmentText: emp(j.employmentType),
      location: s.location || j.jobLocation?.address?.streetAddress, body,
    };
  },
};

// 잡코리아 새 화면은 본문을 별도 파일로 두고, 주소를 길이가 붙은 조각(T<16진수>,)으로 실어 보낸다.
export function descriptionUrl(html) {
  let flight = '';
  for (const m of html.matchAll(/self\.__next_f\.push\(\[1,("(?:[^"\\]|\\.)*")\]\)/g)) flight += JSON.parse(m[1]);
  const m = flight.match(/:T([0-9a-f]+),(?=https:\/\/job-hub-files[^/]*\.amazonaws\.com\/)/);
  return m ? flight.slice(m.index + m[0].length, m.index + m[0].length + parseInt(m[1], 16)) : null;
}

export const SOURCES = { linkareer, rallit, groupby, catch: catchjob, greeting, saramin, jobkorea };

// 스크립트가 거절당하는 사이트. 사용자의 브라우저로 읽어 import로 넣는다.
export const BROWSER = {
  wanted: { name: '원티드', url: 'https://www.wanted.co.kr/search?query={q}&tab=position' },
  remember: { name: '리멤버', url: 'https://career.rememberapp.co.kr/job/postings' },
  jobplanet: { name: '잡플래닛', url: 'https://www.jobplanet.co.kr/job' },
  rocketpunch: { name: '로켓펀치', url: 'https://www.rocketpunch.com/jobs?keywords={q}' },
  incruit: { name: '인크루트', url: 'https://search.incruit.com/list/search.asp?col=job&kw={q}' },
  jumpit: { name: '점핏', url: 'https://jumpit.saramin.co.kr/positions' },
  ninehire: { name: '나인하이어', url: 'https://{회사}.ninehire.site' },
  work24: { name: '고용24', url: 'https://www.work24.go.kr/wk/a/b/1200/retriveDtlEmpSrchList.do' },
};
