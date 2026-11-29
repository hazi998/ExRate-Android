const API='https://open.er-api.com/v6/latest/USD',FAV=['USD','EUR','GBP','CHF','JPY','SAR','RUB','TRY'];
const pages=['rates','conv'];
let rates={},prev={},busy=false,cur=null,angle=0,tm,dn,lastOk=0;
let S={theme:'light',amt:'1',from:'USD',to:'TRY'};
try{Object.assign(S,JSON.parse(localStorage.exrate))}catch(e){}
const save=()=>{try{localStorage.exrate=JSON.stringify(S)}catch(e){}};
try{dn=new Intl.DisplayNames(['tr'],{type:'currency'})}catch(e){}
const name=c=>{try{return dn.of(c)||c}catch(e){return c}};
const nf=(v,d=2)=>v.toLocaleString('tr-TR',{minimumFractionDigits:d,maximumFractionDigits:d});

function tween(el,to,fmt){const f=+el._v||0,t0=performance.now();el._v=to;cancelAnimationFrame(el._r);
const k=t=>{const p=Math.min(1,(t-t0)/450);el.textContent=fmt(f+(to-f)*(1-Math.pow(1-p,3)));if(p<1)el._r=requestAnimationFrame(k)};el._r=requestAnimationFrame(k)}
function toast(t){const e=$('toast');e.textContent=t;e.classList.add('on');clearTimeout(e._t);e._t=setTimeout(()=>e.classList.remove('on'),3200)}

// ---- gezinme ----
function moveInd(){const a=document.querySelector('.tab.on'),i=$('ind');if(a&&a.offsetWidth){i.style.width=a.offsetWidth+'px';i.style.transform='translateX('+a.offsetLeft+'px)'}}
function show(p){if(p===cur)return;clearTimeout(tm);const old=cur?$(cur):null;cur=p;
document.querySelectorAll('.tab').forEach(a=>a.classList.toggle('on',a.dataset.p===p));moveInd();
const go=()=>{pages.forEach(x=>$(x).classList.remove('on','out'));$(p).classList.add('on')};
old?(old.classList.add('out'),tm=setTimeout(go,220)):go()}
document.querySelectorAll('.tab').forEach(a=>a.onclick=()=>show(a.dataset.p));
addEventListener('resize',moveInd);

// ---- tema (sistem temasını izler) ----
function theme(t){S.theme=t;document.documentElement.dataset.t=t;
COLS=t=='dark'?['rgba(255,255,255,.06)','rgba(255,255,255,.10)','rgba(255,255,255,.18)','rgba(110,168,255,.30)']:['rgba(11,12,15,.10)','rgba(11,12,15,.17)','rgba(11,12,15,.30)','rgba(31,111,235,.30)'];
dirty=true;save();if(COARSE)draw()}
const mq=matchMedia('(prefers-color-scheme: dark)');
mq.addEventListener('change',()=>theme(mq.matches?'dark':'light'));

// ---- kurlar listesi ----
const favs=FAV.filter(c=>c!='TRY');
$('list').innerHTML=favs.map((c,i)=>`<div class="row" style="--i:${i}"><div class="cd">${c}</div><div class="nm"><b>${c}</b><i>${name(c)}</i></div><div class="vl"><span class="v" id="v${c}">—</span><em class="dl" id="d${c}"></em></div></div>`).join('');
function paintRates(){const T=rates.TRY;if(!T)return;
favs.forEach(c=>{if(!rates[c])return;const v=T/rates[c],el=$('v'+c),d=$('d'+c),p=prev[c];
tween(el,v,x=>nf(x,4)+' ₺');
if(p!==undefined&&Math.abs(v-p)>1e-9){const up=v>p;d.className='dl '+(up?'up':'dn');d.textContent=(up?'▲ ':'▼ ')+nf(Math.abs(v-p)/p*100,3)+'%';
el.classList.remove('fu','fd');void el.offsetWidth;el.classList.add(up?'fu':'fd')}
prev[c]=v})}

function status(k,t){$('dot').className='dot '+k;$('stt').textContent=t}
async function fetchRates(){
const ctl=new AbortController(),to=setTimeout(()=>ctl.abort(),15000);
try{const res=await fetch(API,{signal:ctl.signal});if(!res.ok)throw new Error('HTTP '+res.status);
const j=await res.json();if(j.result!='success'||!j.rates)throw new Error('Geçersiz veri');return j.rates}
finally{clearTimeout(to)}}
async function refresh(){if(busy)return;busy=true;const t0=Date.now();$('rf').classList.add('spin');$('list').classList.add('busy');status('wait','Güncelleniyor…');
try{const r=await fetchRates();
rates=r;await new Promise(z=>setTimeout(z,Math.max(0,1000-(Date.now()-t0))));$('list').classList.remove('busy');paintRates();calc();lastOk=Date.now();
document.querySelectorAll('.vl').forEach((e,i)=>{e.style.setProperty('--i',i);e.classList.remove('pop');void e.offsetWidth;e.classList.add('pop')});
status('ok','CANLI · '+new Date().toLocaleTimeString('tr-TR'))}
catch(e){$('list').classList.remove('busy');status('err','Çevrimdışı');toast('Kurlar yenilenemedi. Bağlantını kontrol et.')}
finally{busy=false;$('rf').classList.remove('spin')}}
$('rf').onclick=refresh;setInterval(refresh,300000);
// uygulamaya geri dönülünce, son güncellemeden 1 dakikadan fazla geçtiyse yenile
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&Date.now()-lastOk>60000)refresh()});

// ---- çevirici ----
function calc(){const a=parseFloat(String(S.amt).replace(/\s/g,'').replace(',','.')),rv=$('rv');
if(!isFinite(a)){rv._v=0;rv.textContent='Geçersiz tutar';$('rr').innerHTML='&nbsp;';return}
if(!rates[S.from]||!rates[S.to]){rv.textContent='—';return}
$('rl').textContent=nf(a)+' '+S.from+' =';
tween(rv,a/rates[S.from]*rates[S.to],x=>nf(x)+' '+S.to);
$('rr').textContent='1 '+S.from+' = '+nf(rates[S.to]/rates[S.from],4)+' '+S.to}

function mkSel(host,key){
host.innerHTML='<button class="sel"><span></span><i>▾</i></button><div class="menu"><input placeholder="Ara…"><ul></ul></div>';
const b=host.firstChild,m=host.lastChild,q=m.firstChild,ul=m.lastChild;
const label=()=>b.firstChild.textContent=S[key];
const fill=()=>{const k=q.value.trim().toLowerCase(),all=Object.keys(rates).length?Object.keys(rates):FAV;
const list=[...FAV.filter(c=>all.includes(c)),...all.filter(c=>!FAV.includes(c)).sort()].filter(c=>!k||c.toLowerCase().includes(k)||name(c).toLowerCase().includes(k));
ul.innerHTML=list.map(c=>`<li data-c="${c}" class="${c==S[key]?'cur':''}"><b>${c}</b><span>${name(c)}</span></li>`).join('')};
b.onclick=e=>{e.stopPropagation();const open=!m.classList.contains('on');closeMenus();if(open){q.value='';fill();m.classList.add('on');q.focus()}};
m.onclick=e=>e.stopPropagation();q.oninput=fill;
ul.onclick=e=>{const li=e.target.closest('li');if(!li)return;S[key]=li.dataset.c;label();save();calc();closeMenus()};
host._label=label;label()}
const closeMenus=()=>document.querySelectorAll('.menu.on').forEach(x=>x.classList.remove('on'));
document.addEventListener('click',closeMenus);
addEventListener('keydown',e=>{if(e.key=='Escape')closeMenus()});
mkSel($('sf'),'from');mkSel($('sto'),'to');

$('amt').value=S.amt;$('amt').oninput=e=>{S.amt=e.target.value;save();calc()};
$('swp').onclick=()=>{[S.from,S.to]=[S.to,S.from];$('sf')._label();$('sto')._label();angle+=180;$('swp').style.transform=`rotate(${angle}deg)`;save();calc()};

theme(mq.matches?'dark':'light');show('rates');
(document.fonts&&document.fonts.ready||Promise.resolve()).then(moveInd);
refresh();
