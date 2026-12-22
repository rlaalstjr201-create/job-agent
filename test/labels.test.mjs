import test from 'node:test';
import assert from 'node:assert/strict';
import { label, roleOf } from '../skills/job-agent/src/labels.mjs';
import { parseRobots, allowed } from '../skills/job-agent/src/robots.mjs';
import { sections, amounts } from '../skills/job-agent/src/labels.mjs';
import { strip, normCompany } from '../skills/job-agent/src/text.mjs';

const mk = (o = {}) => ({ source: 't', title: '담당자', body: '', ...o });
const v = (o, k) => label(mk(o))[k].value;

test('필수와 우대를 구역 제목으로 가른다', () => {
  assert.equal(v({ body: '자격요건\n• 비즈니스 영어가 가능하신 분\n우대사항\n• 운전면허 보유' }, 'english'), '필수');
  assert.equal(v({ body: '자격요건\n• 성실한 분\n우대사항\n• 영어 가능하신 분' }, 'english'), '우대');
  assert.equal(v({ body: '자격요건\n• 성실한 분\n• 영어 능통자 우대' }, 'english'), '우대');
});

test('운전면허는 자격증이 아니라 운전으로 센다', () => {
  const body = '자격요건\n• 운전면허 소지자\n' + '설명입니다. '.repeat(40);
  assert.deepEqual([v({ body }, 'driving'), v({ body }, 'license')], ['필수', '언급 없음']);
});

test('본문을 못 읽었으면 언급 없음이 아니라 모름', () => {
  assert.equal(v({ body: '' }, 'english'), '모름');
  assert.equal(v({ body: '소개 문장입니다. '.repeat(40) }, 'english'), '언급 없음');
});

test('경력 판정', () => {
  assert.equal(v({ careerText: '경력무관' }, 'career'), '신입 가능');
  assert.equal(v({ careerText: '경력(3년 이상)' }, 'career'), '경력');
  assert.equal(v({ careerText: '신입/경력', body: '자격요건\n• B2B 영업 경력 3년 이상' }, 'career'), '확인 필요');
  assert.equal(v({ body: '자격요건\n• 관련 경험 2년 이상이신 분' }, 'career'), '경력');
  assert.equal(v({ body: '회사 소개\n설립 10년 이상 된 회사입니다' }, 'career'), '모름');
  assert.equal(v({ body: '자격요건\n• 4년제 대학 졸업 이상' }, 'career'), '모름');
});

test('정규직 전환형 인턴을 정규직으로 읽지 않는다', () => {
  assert.equal(v({ title: '세일즈 인턴 (정규직 전환형)' }, 'employment'), '인턴(전환형)');
  assert.equal(v({ employmentText: '계약직', body: '6개월 후 정규직 전환 가능' }, 'employment'), '계약직(전환 언급)');
  assert.equal(v({ employmentText: 'FULL_TIME' }, 'employment'), '정규직');
  assert.equal(v({ employmentText: '정규직', body: '• 고용 형태: 계약직 3개월 후 정규직 전환' }, 'employment'), '확인 필요');
  assert.equal(v({ title: 'International Sales' }, 'employment'), '모름');
});

test('급여는 회사 평균연봉과 섞지 않는다', () => {
  const p = label(mk({ body: '연봉 4,000만원 ~ 5,000만원' })).pay;
  assert.deepEqual([p.value, p.min], ['명시', 4000]);
  assert.equal(v({ body: '평균연봉 5,800만원' }, 'pay'), '모름');
  assert.equal(v({ body: '급여: 면접 후 결정' }, 'pay'), '협의');
});

test('직무', () => {
  assert.equal(roleOf('B2B 영업 담당자')[0], '영업·사업개발');
  assert.ok(roleOf('AI-native Builder (B2B 영업)').includes('AI 빌더'));
});

test('제목의 연차가 표기와 다르면 확인 필요', () => {
  assert.equal(v({ careerText: '신입', title: '3-8년차 백엔드 개발' }, 'career'), '확인 필요');
  assert.equal(v({ careerText: '신입', title: '경력직 신입 모두 채용' }, 'career'), '신입 가능');
  assert.equal(v({ careerText: '경력 0~20년' }, 'career'), '확인 필요');
  assert.notEqual(roleOf('기관컨설팅본부 채용')[0], '운영·지원');
});

test('robots.txt', () => {
  const r = parseRobots('User-agent: *\nDisallow: /api/\nAllow: /api/open\nDisallow: /*.pdf$\n\nUser-agent: other\nDisallow: /');
  assert.equal(allowed(r, '/api/x'), false);
  assert.equal(allowed(r, '/api/open'), true);
  assert.equal(allowed(r, '/a.pdf'), false);
  assert.equal(allowed(r, '/a.pdf?x=1'), true);
  assert.equal(allowed(parseRobots('User-agent: *\nDisallow:'), '/x'), true);
});

test('글 정리', () => {
  assert.equal(strip('<p>가&nbsp;나</p><li>다&lt;라</li><script>x</script>'), '가 나\n다<라');
  assert.equal(normCompany('(주) 예시 회사'), '예시회사');
});

const long = '\n' + '회사를 소개하는 문장입니다. '.repeat(20);

test('짧은 필수 줄을 제목으로 삼키지 않는다', () => {
  assert.equal(v({ body: '자격요건\n비즈니스 영어 필수' + long }, 'english'), '필수');
  assert.equal(v({ body: '자격요건\n영업 업무 경험자\n자차 소지 필수' + long }, 'driving'), '필수');
  assert.equal(v({ careerText: '신입', body: '지원자격 : 경력 3년 이상' }, 'career'), '확인 필요');
});

test('우대 제목의 여러 꼴', () => {
  for (const h of ['있으면 좋아요', '이런 경험이 있으면 좋아요', '우대', '• 우대사항', '- 우대사항 -', '[우대 조건]', '이런 분이면 더 좋아요']) assert.equal(v({ body: '자격요건\nPM 경험\n' + h + '\n영어 회화 가능자' }, 'english'), '우대', h);
  for (const h of ['자격요건', '[지원자격]', '1. 자격 요건', '■ 필수 사항', '이런 분을 찾고 있어요']) assert.equal(sections(h + '\n가')[1].section, 'required', h);
});

test('필수가 아닌 말을 필수로 읽지 않는다', () => {
  for (const t of ['토스, 배달의민족 같은 앱을 즐겨 쓰시는 분', '영어 못해도 괜찮아요']) assert.notEqual(v({ body: '자격요건\n' + t }, 'english'), '필수', t);
  assert.notEqual(v({ body: '자격요건\n운전면허 없어도 지원 가능' }, 'driving'), '필수');
});

test('경력 연수', () => {
  const c = o => { const { value, min } = label(mk(o)).career; return [value, min]; };
  assert.deepEqual(c({ careerText: '경력', body: '자격요건\n경력 7년 이상' }), ['경력', 7]);
  assert.deepEqual(c({ careerText: '경력' }), ['경력', undefined]);
  assert.deepEqual(c({ careerText: '경력 3~20년', title: '마케터 (경력 5년 이상)' }), ['확인 필요', 3]);
  assert.deepEqual(c({ title: '2026년 경력직 마케터 채용' }), ['경력', undefined]);
  assert.deepEqual(c({ body: '자격요건\n관련 경력 3~5년' }), ['경력', 3]);
});

test('금액', () => {
  assert.deepEqual(amounts('연봉 1억 2,000만원'), [12000]);
  assert.deepEqual(amounts('8,000만원 ~ 1억 2,000만원'), [8000, 12000]);
  assert.deepEqual(amounts('연봉 4,000~5,000만원'), [4000, 5000]);
  assert.deepEqual(amounts('급여 외 입사축하금 1,000만원'), []);
  const p = label(mk({ body: '연봉 3,700만원 이상' })).pay;
  assert.deepEqual([p.min, p.max], [3700, undefined]);
});

test('고용 형태가 여럿이면 모두 남긴다', () => {
  assert.deepEqual(label(mk({ employmentText: '정규직·계약직' })).employment.all, ['정규직', '계약직']);
  assert.equal(v({ title: '마케팅 채용전환형 인턴', employmentText: '정규직' }, 'employment'), '인턴(전환형)');
});

test('여러 직무 공고의 한 직무 조건은 전체 조건이 아니다', () => {
  assert.equal(v({ title: '각 부문별 신입 채용', body: '자격요건\n영어 능통자' }, 'english'), '언급');
});

test('월급은 연봉으로 바꾼다', () => {
  const p = label(mk({ title: '[체험형/월350만원] 운영 인턴' })).pay;
  assert.deepEqual([p.value, p.min, p.max], ['명시', 4200, 4200]);
  assert.deepEqual(amounts('복지: 월 100만원 지원'), []);
  assert.equal(v({ body: '월 매출 500만원 달성' }, 'pay'), '모름');
});
