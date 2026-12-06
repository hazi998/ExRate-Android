const FAV = ['USD', 'EUR', 'GBP', 'CHF', 'JPY', 'SAR', 'RUB'];
const TYPES = ['Döviz Alış', 'Döviz Satış', 'Efektif Alış', 'Efektif Satış'];
const pages = ['rates', 'conv'];
// rates: 1 birimin TL karşılığı (TCMB gösterge kuru), prev: bir önceki bültenin kurları
let rates = {}, prev = {}, names = {}, meta = {}, shown = {}, lastRes = '', busy = false, cur = null, last = 'rates', angle = 0, tm, dn;
let S = { theme: 'light', amt: '1', from: 'USD', to: 'TRY', type: TYPES[0], all: false };
try { Object.assign(S, JSON.parse(localStorage.exrate)) } catch (e) { }
if (!TYPES.includes(S.type)) S.type = TYPES[0];
const save = () => { try { localStorage.exrate = JSON.stringify(S) } catch (e) { } };
try { dn = new Intl.DisplayNames(['tr'], { type: 'currency' }) } catch (e) { }
const name = c => { let n; try { n = dn.of(c) } catch (e) { } return (n && n !== c) ? n : (names[c] || c) };
const nf = (v, d = 2) => v.toLocaleString('tr-TR', { minimumFractionDigits: d, maximumFractionDigits: d });
const ready = new Promise(r => { if (window.pywebview) r(); else { addEventListener('pywebviewready', r); setTimeout(r, 900) } });

function tween(el, to, fmt) {
    const f = +el._v || 0, t0 = performance.now(); el._v = to; cancelAnimationFrame(el._r);
    const k = t => { const p = Math.min(1, (t - t0) / 450); el.textContent = fmt(f + (to - f) * (1 - Math.pow(1 - p, 3))); if (p < 1) el._r = requestAnimationFrame(k) }; el._r = requestAnimationFrame(k)
}
function toast(t) { const e = $('toast'); e.textContent = t; e.classList.add('on'); clearTimeout(e._t); e._t = setTimeout(() => e.classList.remove('on'), 3200) }

// ---- gezinme ----
function moveInd() { const a = document.querySelector('.tab.on'), i = $('ind'); if (a && a.offsetWidth) { i.style.width = a.offsetWidth + 'px'; i.style.transform = 'translateX(' + a.offsetLeft + 'px)' } }
function show(p) {
    if (p === cur) return; clearTimeout(tm); const old = cur ? $(cur) : null; cur = p;
    document.querySelectorAll('.tab').forEach(a => a.classList.toggle('on', a.dataset.p === p)); moveInd();
    const go = () => { pages.forEach(x => $(x).classList.remove('on', 'out')); $(p).classList.add('on') };
    old ? (old.classList.add('out'), tm = setTimeout(go, 220)) : go()
}
document.querySelectorAll('.tab').forEach(a => a.onclick = () => show(a.dataset.p));
addEventListener('resize', moveInd);

// ---- tema ----
function theme(t) {
    S.theme = t; document.documentElement.dataset.t = t;
    COLS = t == 'dark' ? ['rgba(255,255,255,.06)', 'rgba(255,255,255,.10)', 'rgba(255,255,255,.18)', 'rgba(110,168,255,.30)'] : ['rgba(11,12,15,.10)', 'rgba(11,12,15,.17)', 'rgba(11,12,15,.30)', 'rgba(31,111,235,.30)'];
    dirty = true; save(); ready.then(() => { try { pywebview.api.set_theme(t) } catch (e) { } })
}
const mq = matchMedia('(prefers-color-scheme: dark)');
mq.addEventListener('change', () => theme(mq.matches ? 'dark' : 'light'));

// ---- mini mod ----
function setMode(m) {
    const mini = m == 'mini';
    if (mini) { last = cur || 'rates'; document.body.classList.add('mini'); cur = null; show('conv') }
    else { document.body.classList.remove('mini'); cur = null; show(last) }
    $('mn').textContent = mini ? '⤢' : '⤡'; $('mn').title = mini ? 'Tam uygulama' : 'Mini mod';
    try { pywebview.api.set_mode(m) } catch (e) { } setTimeout(moveInd, 300)
}
$('mn').onclick = () => setMode(document.body.classList.contains('mini') ? 'full' : 'mini');

// ---- kur türü + tüm kurlar ----
function renderSeg() {
    $('seg').innerHTML = TYPES.map(t => `<button data-t="${t}" class="${t == S.type ? 'on' : ''}">${t}</button>`).join('');
    $('all').textContent = S.all ? 'Sık kullanılanlar' : 'Tüm kurlar';
}
$('seg').onclick = e => { const b = e.target.closest('button'); if (!b || b.dataset.t == S.type) return; S.type = b.dataset.t; save(); renderSeg(); refresh() };
$('all').onclick = () => { S.all = !S.all; save(); renderSeg(); renderList(); paintRates() };

// ---- kurlar listesi ----
function listCodes() {
    const have = Object.keys(rates).filter(c => c != 'TRY');
    if (!have.length) return FAV;
    if (!S.all) return FAV.filter(c => have.includes(c));
    return [...FAV.filter(c => have.includes(c)), ...have.filter(c => !FAV.includes(c)).sort()]
}
function renderList() {
    $('list').innerHTML = listCodes().map((c, i) => `<div class="row" style="--i:${Math.min(i, 12)}"><div class="cd">${c}</div><div class="nm"><b>${c}</b><i>${name(c)}</i></div><div class="vl"><span class="v" id="v${c}">—</span><em class="dl" id="d${c}"></em></div></div>`).join('');
    shown = {}
}
function paintRates() {
    if (!rates.USD) return;
    listCodes().forEach(c => {
        const el = $('v' + c), d = $('d' + c), v = rates[c]; if (!el) return;
        if (v === undefined) { el.textContent = '—'; return }
        const p = prev[c], o = shown[c];
        tween(el, v, x => nf(x, 4) + ' ₺');
        if (p) {
            const diff = v - p;
            if (Math.abs(diff) > 1e-9) d.className = 'dl ' + (diff > 0 ? 'up' : 'dn'), d.textContent = (diff > 0 ? '▲ ' : '▼ ') + nf(Math.abs(diff) / p * 100, 2) + '%';
            else d.className = 'dl', d.textContent = '— 0,00%';
        } else { d.className = 'dl'; d.textContent = '' }
        if (o !== undefined && Math.abs(v - o) > 1e-9) { el.classList.remove('fu', 'fd'); void el.offsetWidth; el.classList.add(v > o ? 'fu' : 'fd') }
        shown[c] = v
    });
    tween($('mr'), rates.USD, x => nf(x, 4) + ' ₺')
}

function status(k, t) { $('dot').className = 'dot ' + k; $('stt').textContent = t }
async function refresh() {
    if (busy) return; busy = true; const t0 = Date.now(); $('rf').classList.add('spin'); $('list').classList.add('busy'); status('wait', 'Güncelleniyor…');
    try {
        await ready;
        if (!(window.pywebview && pywebview.api)) throw new Error('TCMB kurları yalnızca ExRate uygulaması içinde alınabilir.');
        const r = await pywebview.api.get_rates(S.type); if (!r.ok) throw new Error(r.error);
        rates = r.rates; prev = r.prev || {}; names = r.names || {}; meta = r;
        await new Promise(z => setTimeout(z, Math.max(0, 1000 - (Date.now() - t0))));
        $('list').classList.remove('busy'); renderList(); paintRates(); calc();
        document.querySelectorAll('.vl').forEach((e, i) => { e.style.setProperty('--i', Math.min(i, 12)); e.classList.remove('pop'); void e.offsetWidth; e.classList.add('pop') });
        if (r.cached) { status('wait', 'Önbellek · TCMB ' + r.date); toast('İnternet yok. Son kaydedilen TCMB kurları gösteriliyor.') }
        else status('ok', 'TCMB ' + r.date + ' · Bülten ' + r.number)
        $('src').textContent = 'ExRate 1.2 · Kurlar T.C. Merkez Bankası gösterge kurlarıdır (' + r.type + ')'
    }
    catch (e) { $('list').classList.remove('busy'); status('err', 'Çevrimdışı'); toast('Kurlar yenilenemedi. Bağlantını kontrol et.') }
    finally { busy = false; $('rf').classList.remove('spin') }
}
$('rf').onclick = refresh; setInterval(refresh, 300000);

// ---- çevirici ----
function calc() {
    const a = parseFloat(String(S.amt).replace(/\s/g, '').replace(',', '.')), rv = $('rv');
    if (!isFinite(a)) { rv._v = 0; rv.textContent = 'Geçersiz tutar'; $('rr').innerHTML = '&nbsp;'; lastRes = ''; return }
    if (!rates[S.from] || !rates[S.to]) { rv.textContent = '—'; lastRes = ''; return }
    const out = a * rates[S.from] / rates[S.to];
    lastRes = nf(out);
    $('rl').textContent = nf(a) + ' ' + S.from + ' =';
    tween(rv, out, x => nf(x) + ' ' + S.to);
    $('rr').textContent = '1 ' + S.from + ' = ' + nf(rates[S.from] / rates[S.to], 4) + ' ' + S.to
}
$('cp').onclick = async () => {
    if (!lastRes) return;
    try { await navigator.clipboard.writeText(lastRes) }
    catch (e) { const t = document.createElement('textarea'); t.value = lastRes; document.body.appendChild(t); t.select(); try { document.execCommand('copy') } catch (_) { } t.remove() }
    toast('Kopyalandı: ' + lastRes + ' ' + S.to)
};

function mkSel(host, key) {
    host.innerHTML = '<button class="sel"><span></span><i>▾</i></button><div class="menu"><input placeholder="Ara…"><ul></ul></div>';
    const b = host.firstChild, m = host.lastChild, q = m.firstChild, ul = m.lastChild;
    const label = () => b.firstChild.textContent = S[key];
    const fill = () => {
        const k = q.value.trim().toLowerCase(), all = Object.keys(rates).length ? Object.keys(rates) : [...FAV, 'TRY'], top = [...FAV, 'TRY'];
        const list = [...top.filter(c => all.includes(c)), ...all.filter(c => !top.includes(c)).sort()].filter(c => !k || c.toLowerCase().includes(k) || name(c).toLowerCase().includes(k));
        ul.innerHTML = list.map(c => `<li data-c="${c}" class="${c == S[key] ? 'cur' : ''}"><b>${c}</b><span>${name(c)}</span></li>`).join('')
    };
    b.onclick = e => { e.stopPropagation(); const open = !m.classList.contains('on'); closeMenus(); if (open) { q.value = ''; fill(); m.classList.add('on'); q.focus() } };
    m.onclick = e => e.stopPropagation(); q.oninput = fill;
    ul.onclick = e => { const li = e.target.closest('li'); if (!li) return; S[key] = li.dataset.c; label(); save(); calc(); closeMenus() };
    host._label = label; label()
}
const closeMenus = () => document.querySelectorAll('.menu.on').forEach(x => x.classList.remove('on'));
document.addEventListener('click', closeMenus);
addEventListener('keydown', e => { if (e.key == 'Escape') closeMenus() });
mkSel($('sf'), 'from'); mkSel($('sto'), 'to');

$('amt').value = S.amt; $('amt').oninput = e => { S.amt = e.target.value; save(); calc() };
$('swp').onclick = () => { [S.from, S.to] = [S.to, S.from]; $('sf')._label(); $('sto')._label(); angle += 180; $('swp').style.transform = `rotate(${angle}deg)`; save(); calc() };

theme(mq.matches ? 'dark' : 'light'); show('rates'); renderSeg(); renderList();
(document.fonts && document.fonts.ready || Promise.resolve()).then(moveInd);
refresh();
