// 보기 화면. 공고 본문은 싣지 않고 제목·라벨·근거 한 줄·원문 링크만 싣는다.
import { BROWSER } from './sources.mjs';
import { today } from './ledger.mjs';
const NAME = { linkareer: '링커리어', rallit: '랠릿', groupby: '그룹바이', catch: '캐치', greeting: '그리팅', saramin: '사람인', jobkorea: '잡코리아', ...Object.fromEntries(Object.entries(BROWSER).map(([k, v]) => [k, v.name])) };
const names = r => r.sources.map(s => NAME[s] || s);
const slim = r => ({
  t: r.title, c: r.company, u: r.url, d: r.deadline || '', s: names(r), f: r.firstSeen, ...(r.match ? { m: r.match } : {}), ...(r.pick ? { p: [String(r.pick.why || ''), String(r.pick.worry || '')] } : {}),
  l: Object.fromEntries(Object.entries(r.labels).map(([k, v]) => [k, [v.value, v.why, ...(v.all ? [v.all] : [])]])),
  ...(r.labels.pay.min ? { w: [r.labels.pay.min, r.labels.pay.max ?? null] } : {}),
});
const byDeadline = (a, b) => (a.deadline || '9999').localeCompare(b.deadline || '9999');
const cell = s => String(s ?? '').replace(/[|\r\n]+/g, ' ').replace(/([\[\]<>])/g, '\\$1');

export function markdown(rows) {
  const out = ['| 마감 | 회사 | 공고 | 경력 | 고용 | 급여 | 직무 | 출처 |', '|---|---|---|---|---|---|---|---|'];
  for (const r of [...rows].sort(byDeadline)) {
    const l = r.labels;
    out.push(`| ${r.deadline || '상시·모름'} | ${cell(r.company)} | [${cell(r.title)}](<${r.url.replace(/[<>\s]/g, encodeURIComponent)}>) | ${cell(l.career.value)} | ${cell(l.employment.value)} | ${l.pay.value}${l.pay.min ? ` ${l.pay.min}만~` : ''} | ${cell(l.role.value)} | ${names(r).join('·')} |`);
  }
  return out.join('\n') + '\n';
}

export function html(rows) {
  const data = JSON.stringify([...rows].sort(byDeadline).map(slim)).replace(/</g, '\\u003c').replace(/\u2028|\u2029/g, ' ');
  return `<!DOCTYPE html>
<html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>모은 공고</title>
<meta name="claude:search" content="여러 채용 사이트에서 모은 공고를 카드로 보는 페이지. 직무 버튼과 정렬, 검색으로 추리고, 카드를 누르면 라벨의 근거와 원문 링크가 상세 창에 나온다. 흰 바탕에 빨간 포인트를 쓴 신문 지면 같은 채용 게시판.">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link href="https://fonts.googleapis.com/css2?family=Noto+Serif+KR:wght@600;700&display=swap" rel="stylesheet">
<style>
:root{color-scheme:light dark;--bg:light-dark(#fff,#10191e);--ink:light-dark(#121212,#eef2f4);--mute:light-dark(#5a6268,#9aa7ae);--red:light-dark(#d9110a,#ff6a5f);--slate:light-dark(#2e6f8e,#7fb6cf);--panel:light-dark(#e3ecf0,#1a2830);--rule:light-dark(#d5dadd,#2c3a42);--track:light-dark(#eef2f4,#1d2b33);--serif:"Noto Serif KR","Source Serif 4",Georgia,serif}
:root[data-theme=light]{color-scheme:light}:root[data-theme=dark]{color-scheme:dark}
*{box-sizing:border-box;min-width:0}[hidden]{display:none!important}
body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.55 Pretendard,"Apple SD Gothic Neo","Malgun Gothic",system-ui,sans-serif;overflow-x:clip;word-break:keep-all;overflow-wrap:anywhere}
.band{padding:clamp(24px,3.5vw,44px) max(5vw,16px)}.wrap{max-width:1240px;margin:0 auto}
.tab{display:block;width:44px;height:8px;background:var(--red);margin-bottom:14px}
h1{font:700 clamp(32px,5vw,48px)/1.1 var(--serif);letter-spacing:-.02em;margin:0}
h2{font:600 clamp(20px,2.4vw,26px)/1.2 var(--serif);margin:0 0 14px}
.meta{display:flex;flex-wrap:wrap;gap:6px 22px;margin-top:12px;color:var(--mute);font-size:14px}.meta b{color:var(--ink);font-weight:600}
.top{display:grid;grid-template-columns:minmax(0,1.5fr) minmax(0,1fr);gap:32px;margin-top:26px;border-top:1px solid var(--ink);padding-top:20px}
button{font:inherit;color:inherit;cursor:pointer}:focus-visible{outline:3px solid var(--slate);outline-offset:2px}
.row{display:grid;grid-template-columns:8.5em minmax(0,1fr) 2.5em;gap:10px;align-items:center;width:100%;min-height:32px;background:none;border:0;padding:0;text-align:left;font-size:15px}
.row i{display:block;height:18px;background:var(--track)}.row i i{background:var(--slate)}.row:first-child i i{background:var(--red)}
.row b{text-align:right;font-variant-numeric:tabular-nums}.row:hover span,.soon button:hover span{text-decoration:underline}
.soon{background:var(--panel);padding:20px 22px}.soon button{display:grid;grid-template-columns:4.2em minmax(0,1fr);gap:8px;width:100%;background:none;border:0;padding:7px 0;text-align:left}
.soon small{display:block;color:var(--mute);font-size:13px}
.ctrl{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-bottom:12px}
.chip,select,input[type=search]{border:1px solid var(--rule);background:var(--bg);color:var(--ink);border-radius:999px;padding:8px 14px;font:500 14px/1.4 inherit;font-family:inherit;min-height:44px}
input[type=search]{flex:1 1 220px;font-size:16px;border-radius:6px}select{border-radius:6px;font-size:16px;max-width:100%}
.chip[aria-pressed=true]{background:var(--ink);color:var(--bg);border-color:var(--ink)}
#n{color:var(--mute);font-size:14px;margin:4px 0 14px}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,310px),1fr));gap:18px}
.card{border:1px solid var(--rule);border-top:3px solid var(--ink);padding:18px;background:var(--bg);display:flex;flex-direction:column;gap:8px;text-align:left}
.card:hover,.card.best{border-top-color:var(--red)}
.card h3{font:600 19px/1.35 var(--serif);margin:0;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}
.hd{display:flex;justify-content:space-between;gap:12px;align-items:baseline;font-size:15px;font-weight:600}
.dd{color:var(--mute);white-space:nowrap;font-weight:600;font-variant-numeric:tabular-nums}.dd.hot{color:var(--red)}
.badges{display:flex;flex-wrap:wrap;gap:6px}.bd{font-size:13px;padding:3px 8px;background:var(--panel);border-radius:3px}
.bd.key{background:var(--ink);color:var(--bg)}.bd.ask{background:color-mix(in srgb,var(--red) 12%,var(--bg))}
.why{margin:0;font-size:15px}.why b{color:var(--red)}
.foot{display:flex;justify-content:space-between;gap:10px;font-size:14px;color:var(--mute);margin-top:auto;padding-top:9px;border-top:1px solid var(--rule)}
.foot span:first-child{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.foot span:last-child{flex:none;max-width:60%}
#more{display:block;margin:22px auto 0}
dialog{width:min(760px,94vw);max-height:90vh;border:0;padding:0;background:var(--bg);color:var(--ink);box-shadow:0 10px 40px rgba(0,0,0,.25)}dialog::backdrop{background:rgba(10,15,18,.55)}
.dh{position:sticky;top:0;background:var(--bg);display:flex;justify-content:space-between;gap:12px;align-items:start;padding:18px 22px;border-bottom:1px solid var(--rule)}.dh h2{margin:0}.dh p{margin:0 0 4px;color:var(--mute);font-size:15px}
.x{border:1px solid var(--rule);background:var(--bg);width:44px;height:44px;font-size:20px;flex:none}
.db{padding:18px 22px 26px;display:grid;gap:18px}.go{justify-self:start;background:var(--red);color:var(--bg);padding:11px 20px;font-weight:600;text-decoration:none;border-radius:4px}
.box{background:var(--panel);padding:14px 16px}.box h4{margin:0 0 4px;font-size:15px}.box h4:not(:first-child){margin-top:12px}.box p{margin:0}
dl{display:grid;grid-template-columns:max-content minmax(0,1fr);gap:8px 16px;font-size:15px;margin:0}dt{color:var(--mute)}dd{margin:0}dd small{display:block;color:var(--mute);font-size:14px}
@media(max-width:800px){.top{grid-template-columns:minmax(0,1fr)}}
</style></head><body>
<header class="band"><div class="wrap"><span class="tab"></span><h1>모은 공고</h1><div class="meta" id="meta"></div>
<div class="top"><div><h2>직무별 공고 수</h2><div id="bars"></div></div><div class="soon"><h2>곧 마감</h2><div id="soon"></div></div></div></div></header>
<main class="band" style="padding-top:0"><div class="wrap"><h2>공고 카드</h2>
<div class="ctrl" id="roles"></div>
<div class="ctrl"><input id="q" type="search" placeholder="회사나 공고 이름" aria-label="회사나 공고 이름으로 찾기">
<select id="fit" aria-label="나와 맞는지"><option value="pick">추천만</option><option value="ok">안 맞는 것 빼기</option><option value="">전부 보기</option></select>
<select id="exp" aria-label="경력"><option value="">경력 전체</option><option value="new">경력직 빼기</option></select>
<select id="emp" aria-label="고용 형태"></select><select id="src" aria-label="출처"></select>
<select id="sort" aria-label="정렬"><option value="fit">잘 맞는 순</option><option value="due">마감 빠른 순</option><option value="new">새로 모은 순</option></select></div>
<p id="n" aria-live="polite"></p><div class="grid" id="list"></div><button class="chip" id="more" type="button">더 보기</button></div></main>
<dialog id="dlg" aria-labelledby="dT"><div class="dh"><div><p id="dC"></p><h2 id="dT"></h2></div><button class="x" id="dX" type="button" aria-label="닫기">×</button></div><div class="db" id="dB"></div></dialog>
<script>
{
const D=${data};
const MADE='${today()}';
const $=i=>document.getElementById(i),N={career:'경력',employment:'고용 형태',pay:'급여',role:'직무',location:'지역',size:'회사 규모',english:'영어',driving:'운전',coding:'코딩',license:'자격증',video:'영상 편집',read:'본문'};
const el=(t,c,...x)=>{const e=document.createElement(t);if(c)e.className=c;e.append(...x.filter(v=>v||v===0));return e};
const btn=(c,f,...x)=>{const b=el('button',c,...x);b.type='button';b.onclick=f;return b};
const roles=r=>r.l.role[2]||['분류 안 됨'];
const now=new Date();now.setHours(0,0,0,0);
const left=r=>r.d?Math.round((new Date(r.d+'T00:00:00')-now)/864e5):null;
const dday=r=>{const n=left(r);return n===null?'마감일 모름':n<0?'마감됨':n===0?'오늘 마감':'D-'+n};
const due=r=>el('span','dd'+(left(r)!==null&&left(r)<=3?' hot':''),dday(r));
const pay=r=>r.w?'연봉 '+(r.w[0]===r.w[1]||!r.w[1]?r.w[0].toLocaleString():r.w[0].toLocaleString()+'~'+r.w[1].toLocaleString())+'만원'+(r.w[1]?'':' 이상'):r.l.pay[0]==='협의'?'급여 협의':'';
const M=D.some(r=>r.m||r.p),P=D.some(r=>r.p);
let role='',shown=60;
const fill=(i,name,vals)=>$(i).append(new Option(name+' 전체',''),...[...new Set(vals)].sort().map(v=>new Option(v,v)));
fill('emp','고용 형태',D.map(r=>r.l.employment[0]));fill('src','출처',D.flatMap(r=>r.s));
if(!M){$('fit').remove();$('sort').options[0].remove();$('exp').value='new'}else{if(!P)$('fit').options[0].remove();$('fit').value=P?'pick':'ok'}
const fits=r=>{const v=$('fit')?.value;return !v||(v==='pick'?!!r.p:!!r.p||r.m?.verdict!=='제외')};
const base=()=>D.filter(r=>left(r)===null||left(r)>=0).filter(r=>{const q=$('q').value.trim().toLowerCase();return fits(r)&&(!q||(r.t+' '+r.c).toLowerCase().includes(q))&&(!$('exp').value||r.p||r.l.career[0]!=='경력')&&(!$('emp').value||r.l.employment[0]===$('emp').value)&&(!$('src').value||r.s.includes($('src').value))});
const sorts={fit:(a,b)=>!!b.p-!!a.p||(b.m?.score??0)-(a.m?.score??0),due:(a,b)=>(a.d||'9').localeCompare(b.d||'9'),new:(a,b)=>(b.f||'').localeCompare(a.f||'')};
function badges(r){
  const g=el('div','badges'),add=(t,c)=>t&&t!=='모름'&&g.append(el('span','bd'+(c||''),t));
  const c=r.l.career[0],e=r.l.employment[0];
  add(c==='확인 필요'?'경력 조건 확인':c==='경력'?'경력직':c,c==='신입 가능'?' key':c==='확인 필요'?' ask':'');
  add(e==='확인 필요'?'고용 형태 확인':e,e==='확인 필요'?' ask':'');add(pay(r));for(const x of r.l.role[2]||[])add(x);
  for(const k of ['english','driving','coding','license','video'])if(r.l[k][0]==='필수')add(N[k]+' 필수',' ask');
  if(r.l.read[0]!=='본문 읽음')add('원문 직접 확인',' ask');return g}
function open(r){
  $('dC').replaceChildren(r.c,' · ',due(r));$('dT').textContent=r.t;const b=$('dB');
  const go=el('a','go','원문 보기');go.href=r.u;go.target='_blank';go.rel='noopener noreferrer';b.replaceChildren(go);
  const x=el('div','box'),add=(h,t)=>t&&x.append(el('h4','',h),el('p','',t));
  if(r.p){add('왜 맞나',r.p[0]);add('걸리는 점',r.p[1])}
  if(r.m){add('맞는 점',r.m.good.join(' / '));add('확인할 점',r.m.ask.join(' / '));add('안 맞는 점',r.m.no.join(' / '))}
  if(x.childNodes.length)b.append(x);
  const dl=el('dl');for(const k in N){const [v,w]=r.l[k];dl.append(el('dt','',N[k]),el('dd','',k==='pay'&&pay(r)||v,w&&w!==v&&el('small','',w)))}
  dl.append(el('dt','','마감일'),el('dd','',r.d||'표시 없음'),el('dt','','본 곳'),el('dd','',r.s.join(', ')));b.append(dl);
  if(!$('dlg').open)$('dlg').showModal();$('dlg').scrollTop=0}
function card(r){
  const w=r.p?r.p[0]:r.m?.good.filter(x=>x.startsWith('겹치는 말')).join('');
  return btn('card'+(r.p?' best':''),()=>open(r),el('div','hd',el('span','',r.c),due(r)),el('h3','',r.t),badges(r),w&&el('p','why',r.p&&el('b','','추천 '),w),el('div','foot',el('span','',r.l.location[0]==='모름'?'지역 모름':r.l.location[0]),el('span','',r.s.join('·'))))}
function draw(){
  const B=base(),cnt={};for(const r of B)for(const x of roles(r))cnt[x]=(cnt[x]||0)+1;
  if(role&&!cnt[role])role='';
  const C=Object.entries(cnt).sort((a,b)=>(a[0]==='분류 안 됨')-(b[0]==='분류 안 됨')||b[1]-a[1]),max=Math.max(1,...C.map(c=>c[1]));
  const pick=v=>()=>{role=v;shown=60;draw()};
  $('bars').replaceChildren(...C.map(([k,v])=>{const f=el('i');f.style.width=v/max*100+'%';return btn('row',pick(k),el('span','',k),el('i','',f),el('b','',v))}));
  $('roles').replaceChildren(...[['','전체'],...C.map(([k])=>[k,k])].map(([v,t])=>{const b=btn('chip',pick(v),t);b.setAttribute('aria-pressed',role===v);return b}));
  const S=B.filter(r=>r.d).sort(sorts.due).slice(0,3);
  $('soon').replaceChildren(...(S.length?S.map(r=>btn('',()=>open(r),due(r),el('span','',r.t,el('small','',r.c)))):['마감일이 적힌 공고가 없습니다.']));
  const R=B.filter(r=>!role||roles(r).includes(role)).sort(sorts[$('sort').value]);
  $('meta').replaceChildren(...[['만든 날',MADE],['열린 공고',D.length+'건'],['지금 보이는 공고',R.length+'건'],['사이트',new Set(D.flatMap(r=>r.s)).size+'곳']].map(([a,b])=>el('span','',a+' ',el('b','',b))));
  $('n').textContent=R.length?R.length+'건':'조건에 맞는 공고가 없습니다. 검색어나 조건을 바꿔 보세요.';
  $('list').replaceChildren(...R.slice(0,shown).map(card));$('more').hidden=R.length<=shown}
$('more').onclick=()=>{shown+=60;draw()};$('dX').onclick=()=>$('dlg').close();$('dlg').onclick=e=>{if(e.target===$('dlg'))$('dlg').close()};
for(const i of ['q','fit','exp','emp','src','sort'])$(i)?.addEventListener('input',()=>{shown=60;draw()});draw();
addEventListener('claude:export',e=>e.detail.setRows('#list',D.map(r=>({마감:r.d||'표시 없음',회사:r.c,공고:r.t,경력:r.l.career[0],고용:r.l.employment[0],급여:pay(r)||r.l.pay[0],출처:r.s.join('·'),링크:r.u}))));
}
</script></body></html>
`;
}
