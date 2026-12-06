// Android icin TCMB veri katmani (PC surumundeki Python tcmb.py'nin JS karsiligi).
// app.js "pywebview.api.get_rates" cagirir; burada ayni isimle taklit ediyoruz.
(function () {
  const BASE = 'https://www.tcmb.gov.tr/kurlar';
  const RATE_TYPES = { 'Döviz Alış': 'ForexBuying', 'Döviz Satış': 'ForexSelling', 'Efektif Alış': 'BanknoteBuying', 'Efektif Satış': 'BanknoteSelling' };
  const DEFAULT = 'Döviz Alış';
  const FALLBACK = ['ForexSelling', 'ForexBuying', 'BanknoteSelling', 'BanknoteBuying'];
  const TR = { USD: 'ABD Doları', AUD: 'Avustralya Doları', DKK: 'Danimarka Kronu', EUR: 'Euro', GBP: 'İngiliz Sterlini', CHF: 'İsviçre Frangı', SEK: 'İsveç Kronu', CAD: 'Kanada Doları', KWD: 'Kuveyt Dinarı', NOK: 'Norveç Kronu', SAR: 'Suudi Arabistan Riyali', JPY: 'Japon Yeni', BGN: 'Bulgar Levası', RON: 'Rumen Leyi', RUB: 'Rus Rublesi', IRR: 'İran Riyali', CNY: 'Çin Yuanı', PKR: 'Pakistan Rupisi', QAR: 'Katar Riyali', KRW: 'Güney Kore Wonu', AZN: 'Azerbaycan Manatı', AED: 'BAE Dirhemi', XDR: 'Özel Çekme Hakkı (SDR)' };

  const num = t => { if (t == null) return null; t = String(t).trim().replace(',', '.'); const v = parseFloat(t); return t && isFinite(v) ? v : null };
  const pad = n => String(n).padStart(2, '0');
  const iso = d => d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate());
  const store = {
    get(k) { try { return localStorage.getItem('tcmb_' + k) } catch (e) { return null } },
    set(k, v) { try { localStorage.setItem('tcmb_' + k, v) } catch (e) { } }
  };

  function parse(xml) {
    const doc = new DOMParser().parseFromString(xml, 'text/xml');
    const root = doc.documentElement;
    if (!root || root.nodeName !== 'Tarih_Date') throw new Error('Beklenmeyen TCMB yanıtı.');
    const [dd, mm, yy] = root.getAttribute('Tarih').split('.').map(Number);
    const day = new Date(Date.UTC(yy, mm - 1, dd));
    const cur = {};
    root.querySelectorAll('Currency').forEach(n => {
      const code = n.getAttribute('Kod') || n.getAttribute('CurrencyCode'); if (!code) return;
      const txt = tag => { const e = n.querySelector(tag); return e ? e.textContent : null };
      const e = { name: TR[code] || (txt('Isim') || code).trim(), unit: Math.max(parseInt(txt('Unit')) || 1, 1) };
      Object.values(RATE_TYPES).forEach(k => e[k] = num(txt(k)));
      cur[code] = e;
    });
    if (!Object.keys(cur).length) throw new Error('Bültende kur bulunamadı.');
    return { day, number: root.getAttribute('Bulten_No') || '', cur };
  }
  function perUnit(b, code, label) {
    if (code === 'TRY') return 1;
    const c = b.cur[code]; if (!c) return null;
    let v = c[RATE_TYPES[label] || 'ForexBuying'];
    if (v == null) for (const k of FALLBACK) { v = c[k]; if (v != null) break }
    return v == null ? null : v / (c.unit || 1);
  }
  function rateMap(b, label) {
    const r = { TRY: 1 };
    Object.keys(b.cur).forEach(c => { const v = perUnit(b, c, label); if (v != null && v > 0) r[c] = v });
    return r;
  }
  async function get(url) {
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 15000);
    try { return await fetch(url, { signal: ctl.signal }) } finally { clearTimeout(t) }
  }
  async function fetchLatest() {
    const r = await get(BASE + '/today.xml'); if (!r.ok) throw new Error('HTTP ' + r.status);
    const xml = await r.text(), b = parse(xml);
    store.set('latest', xml); store.set('day_' + iso(b.day), xml);
    return b;
  }
  function cachedLatest() { const x = store.get('latest'); try { return x ? parse(x) : null } catch (e) { return null } }
  async function fetchDay(day, network) {
    const c = store.get('day_' + iso(day)); if (c) { try { return parse(c) } catch (e) { } }
    if (!network) return null;
    const r = await get(BASE + '/' + day.getUTCFullYear() + pad(day.getUTCMonth() + 1) + '/' + pad(day.getUTCDate()) + pad(day.getUTCMonth() + 1) + day.getUTCFullYear() + '.xml');
    if (r.status === 404) return null; if (!r.ok) throw new Error('HTTP ' + r.status);
    const xml = await r.text(), b = parse(xml);
    if (iso(b.day) !== iso(day)) return null;
    store.set('day_' + iso(day), xml); return b;
  }
  async function fetchPrevious(day, network) {
    const d = new Date(day.getTime());
    for (let i = 0; i < 10; i++) {
      d.setUTCDate(d.getUTCDate() - 1);
      if (d.getUTCDay() === 0 || d.getUTCDay() === 6) continue;
      const b = await fetchDay(new Date(d.getTime()), network); if (b) return b;
    }
    return null;
  }

  const api = {
    async get_rates(type) {
      const label = RATE_TYPES[type] ? type : DEFAULT;
      let b, cached = false, warn = null;
      try { b = await fetchLatest() } catch (e) { b = cachedLatest(); if (!b) return { ok: false, error: String(e) }; cached = true; warn = String(e) }
      let prev = {};
      try { const p = await fetchPrevious(b.day, !cached); if (p) prev = rateMap(p, label) } catch (e) { }
      const names = { TRY: 'Türk Lirası' }; Object.keys(b.cur).forEach(c => names[c] = b.cur[c].name);
      return {
        ok: true, cached, warn, type: label, types: Object.keys(RATE_TYPES),
        date: pad(b.day.getUTCDate()) + '.' + pad(b.day.getUTCMonth() + 1) + '.' + b.day.getUTCFullYear(),
        number: b.number, rates: rateMap(b, label), prev, names
      };
    },
    set_theme() { }, set_mode() { }
  };
  window.pywebview = { api };
})();
