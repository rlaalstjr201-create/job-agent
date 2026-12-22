import test from 'node:test';
import assert from 'node:assert/strict';
import { label } from '../skills/job-agent/src/labels.mjs';
import { judge, checkProfile, inPlace } from '../skills/job-agent/src/match.mjs';

const row = o => { const p = { source: 't', title: 'B2B 영업 담당자', company: '예시', body: '소개합니다. '.repeat(40), ...o }; return { ...p, labels: label(p) }; };
const j = (o, p) => judge(row(o), p);

test('신입은 경력직에서 빠지고, 연차가 되면 남는다', () => {
  assert.equal(j({ careerText: '경력 3년 이상' }, { years: 0 }).verdict, '제외');
  assert.equal(j({ careerText: '경력 3~10년' }, { years: 4 }).verdict, '맞음');
  assert.equal(j({ careerText: '경력' }, { years: 0 }).verdict, '제외');
  assert.equal(j({ careerText: '신입' }, { years: 0 }).verdict, '맞음');
});

test('모르는 조건은 빼지 않고 확인으로 남긴다', () => {
  const r = j({}, { years: 0, minPay: 3600, locations: ['서울'], employment: ['정규직'], minEmployees: 30 });
  assert.equal(r.verdict, '확인');
  assert.equal(r.no.length, 0);
  assert.equal(r.ask.length, 5);
});

test('비운 칸은 따지지 않는다', () => {
  assert.equal(j({ careerText: '경력 10년 이상', payText: '연봉 2400만원', location: '부산' }, {}).verdict, '맞음');
  assert.equal(j({ payText: '연봉 2400만원' }, { minPay: null, years: null }).verdict, '맞음');
});

test('급여는 위쪽 값으로 빼고, 영어 필수는 못 할 때만 뺀다', () => {
  assert.equal(j({ payText: '연봉 3000만원 ~ 4000만원' }, { minPay: 3600 }).verdict, '맞음');
  assert.equal(j({ payText: '연봉 3000만원' }, { minPay: 3600 }).verdict, '제외');
  const body = '자격요건\n• 비즈니스 영어 가능하신 분\n' + '설명 문장. '.repeat(40);
  assert.equal(j({ body }, { english: false }).verdict, '제외');
  assert.equal(j({ body }, { english: true }).verdict, '맞음');
});

test('직무와 겹치는 말이 많을수록 위로', () => {
  const p = { roles: ['영업·사업개발'], keywords: ['SaaS'] };
  assert.ok(j({ title: 'SaaS 영업' }, p).score > j({ title: 'SaaS 디자이너' }, p).score);
});

test('프로필의 오타를 잡는다', () => {
  assert.throws(() => checkProfile({ minpay: 3000 }), /모르는 칸/);
  assert.throws(() => checkProfile({ years: '3' }), /number/);
  assert.throws(() => checkProfile({ roles: ['영업'] }), /모르는 직무/);
  checkProfile({ years: 0, minPay: null, roles: ['PM·PO·기획'] });
});

test('확실하지 않은 조건은 빼지 않는다', () => {
  assert.equal(j({ body: '연봉 3,700만원 이상\n' + '소개. '.repeat(80) }, { minPay: 4000 }).verdict, '확인');
  assert.equal(j({ employmentText: '정규직·계약직' }, { employment: ['정규직'] }).verdict, '맞음');
  assert.equal(j({ title: '영업 인턴' }, { employment: ['인턴(전환형)'] }).verdict, '확인');
  assert.equal(j({ careerText: '경력' }, { years: 3 }).verdict, '확인');
  assert.equal(j({ body: '자격요건\n비즈니스 영어 필수\n' + '소개. '.repeat(80) }, { english: null }).verdict, '확인');
  assert.equal(j({ careerText: '경력 3~20년', title: '영업 (경력 5년 이상)' }, { years: 0 }).verdict, '제외');
});

test('지역', () => {
  assert.equal(inPlace('서울특별시 강남구', ['서울시']), 'yes');
  assert.equal(inPlace('경상북도 포항시', ['경북']), 'yes');
  assert.equal(inPlace('성남시 분당구', ['경기']), 'ask');
  assert.equal(inPlace('전국', ['서울']), 'ask');
  assert.equal(inPlace('경기', ['수원']), 'ask');
  assert.equal(inPlace('서울 강남구', ['수원']), 'no');
  assert.equal(inPlace('부산 해운대구', ['서울', '경기']), 'no');
});
