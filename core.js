/* 計算とデータ検証だけを置く。画面には触らないので node でそのままテストできる */
(function (root) {
'use strict';
const CATEGORIES = {
  '🍚 食費': ['食料品', '外食', 'カフェ・喫茶', 'お菓子・デザート', '宅配・デリバリー'],
  '🏠 日用品': ['消耗品', '掃除用品', '洗剤・柔軟剤', 'キッチン用品', 'その他日用品'],
  '👔 衣服・美容': ['衣服', 'クリーニング', '美容院・理髪', '化粧品', 'アクセサリー'],
  '🚃 交通費': ['電車・バス', 'タクシー', '新幹線・特急', '自転車・シェアサイクル', 'その他交通'],
  '🎮 趣味・娯楽': ['映画・音楽・ゲーム', '本・雑誌', 'スポーツ・アウトドア', '旅行', 'その他趣味'],
  '💊 健康・医療': ['病院・診察', '薬・サプリ', 'フィットネス', 'ボディケア・マッサージ', 'その他医療'],
  '📱 通信': ['携帯電話', 'インターネット', 'サブスク', 'その他通信'],
  '👶 子育て・教育': ['保育園・幼稚園', '学費・塾', 'おもちゃ・絵本', '子供服', 'その他子育て'],
  '🎁 交際費': ['飲み会', 'プレゼント', '冠婚葬祭', '会費', 'その他交際'],
  '🛋️ 特別支出': ['家具・家電', '引越し・住居', '旅行・レジャー', '医療機器', 'その他特別'],
  '🛍️ その他': ['コンビニ', 'ドラッグストア', 'その他'],
};
const OTHER = '🛍️ その他', MAX = 99999999;
const p2 = n => String(n).padStart(2, '0');
const ymd = d => d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate());
function parseYmd(s) {
  const m = /^(20\d\d)-(\d\d)-(\d\d)$/.exec(s || '');
  if (!m) return null;
  const d = new Date(+m[1], +m[2] - 1, +m[3]);
  return ymd(d) === s ? d : null;
}
const dim = (y, m) => new Date(y, m + 1, 0).getDate();
const addDays = (s, n) => { const d = parseYmd(s); d.setDate(d.getDate() + n); return ymd(d); };
const int = (v, lo = 0) => { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.min(MAX, Math.max(lo, n)) : 0; };
const str = (v, n = 200) => v == null ? '' : String(v).slice(0, n);

function bigOf(it) {
  if (CATEGORIES[it.big]) return it.big;
  const name = it.sub || it.cat || '';
  for (const k in CATEGORIES) if (k === name || CATEGORIES[k].includes(name)) return k;
  return OTHER;
}
/* 旧版(v5)の記録も読む。知らない項目は捨てずに残す */
function normalize(raw, key) {
  if (!raw || typeof raw !== 'object') return null;
  const dateKey = key || raw.dateKey;
  if (!parseYmd(dateKey)) return null;
  const r = Object.assign({}, raw, { dateKey });
  r.items = (Array.isArray(raw.items) ? raw.items : []).filter(i => i && int(i.amt) > 0).map(i => {
    const o = { cat: str(i.cat || i.sub || i.big || 'その他', 40), big: str(i.big, 40), sub: str(i.sub, 40), amt: int(i.amt) };
    if (i.memo) o.memo = str(i.memo, 60);
    return o;
  });
  r.income = int(raw.income);
  /* 内訳がなく合計だけの記録は、金額を失わないよう1件に置き換える */
  const old = int(raw.total);
  if (!r.items.length && old > 0) r.items = [{ cat: 'その他', big: OTHER, sub: 'その他', amt: old, memo: '内訳なしの記録' }];
  if (raw.budget != null) r.budget = int(raw.budget); else delete r.budget;
  for (const k of ['mood', 'praise', 'stress', 'ariaMsg', 'dateLabel']) if (raw[k] != null) r[k] = str(raw[k], 400);
  if (raw.score != null) r.score = Math.min(100, int(raw.score));
  return r;
}
function recalc(r, D) {
  if (r.budget == null) r.budget = D;
  r.total = r.items.reduce((s, i) => s + i.amt, 0);
  r.net = r.total - r.income;
  r.achieved = r.net <= r.budget;
  return r;
}
const netOf = r => r.items.reduce((s, i) => s + i.amt, 0) - r.income;
const budOf = (r, D) => r.budget == null ? D : r.budget;

/* 今日の残り。未入力の日は「予算どおり使った」とみなし、入力漏れで残額が増えないようにする */
function allowance(map, today, D, extra = 0) {
  const t = parseYmd(today), y = t.getFullYear(), m = t.getMonth(), d = t.getDate();
  const R = dim(y, m) - d + 1;
  let carry = 0;
  const missing = [], first = Object.keys(map).sort()[0];
  for (let i = 1; i < d; i++) {
    const k = y + '-' + p2(m + 1) + '-' + p2(i), r = map[k];
    if (r) carry += budOf(r, D) - netOf(r);
    else if (first && k > first) missing.push(k);
  }
  const spent = (map[today] ? netOf(map[today]) : 0) + extra;
  const allow = D + Math.floor(carry / R), monthLeft = D * R + carry - spent;
  return { allow, spent, left: allow - spent, carry, daysLeft: R, monthLeft, missing,
    tomorrow: R > 1 ? Math.floor(monthLeft / (R - 1)) : null };
}
function streak(map, today, D) {
  let n = 0, k = today;
  for (let i = 0; i < 3660; i++, k = addDays(k, -1)) {
    const r = map[k];
    if (r && netOf(r) <= budOf(r, D)) n++;
    else if (r || i > 0) break;
  }
  return n;
}
function month(map, y, m, D, upto = 31) {
  const o = { total: 0, income: 0, net: 0, days: 0, ok: 0, cats: {}, items: [], len: dim(y, m), plan: 0 };
  for (let i = 1; i <= o.len; i++) {
    const k = y + '-' + p2(m + 1) + '-' + p2(i), r = map[k];
    o.plan += r ? budOf(r, D) : D;
    if (!r || i > upto) continue;
    o.days++; o.income += r.income;
    if (netOf(r) <= budOf(r, D)) o.ok++;
    r.items.forEach((it, idx) => {
      const b = bigOf(it); o.total += it.amt; o.cats[b] = (o.cats[b] || 0) + it.amt;
      o.items.push({ date: k, idx, it });
    });
  }
  o.net = o.total - o.income;
  return o;
}
/* 余剰：臨時収入を除いた、予算と支出の差の累計。未入力の日は数えない */
function surplus(map, y, m, D, upto = 31) {
  const o = { amount: 0, days: 0, income: 0 };
  for (let i = 1; i <= Math.min(upto, dim(y, m)); i++) { const r = map[y + '-' + p2(m + 1) + '-' + p2(i)]; if (r) { o.days++; o.income += r.income; o.amount += budOf(r, D) - netOf(r) - r.income; } }
  return o;
}
const DESTS = ['赤字の圧縮', '備え', '積立'];
/* 月末の精算 {"2026-12":{amt,dest}} */
function cleanMoves(j) {
  const o = {}; if (j && typeof j === 'object' && !Array.isArray(j)) for (const k in j) if (/^20\d\d-(0[1-9]|1[0-2])$/.test(k) && j[k] && int(j[k].amt) > 0) o[k] = { amt: int(j[k].amt), dest: DESTS.includes(j[k].dest) ? j[k].dest : DESTS[0] };
  return o;
}
/* 月末の着地見込み。記録が5日未満なら出さない */
function forecast(map, today, D) {
  const t = parseYmd(today), s = month(map, t.getFullYear(), t.getMonth(), D, t.getDate());
  if (s.days < 5) return null;
  const f = Math.round(s.net + s.net / s.days * (s.len - s.days));
  return { amount: f, diff: s.plan - f, days: s.days };
}
/* 評点(100点満点)。その日の予算60、月のペース25、記録の継続10、ふりかえり5。気分やストレスは点にしない */
function score(map, k, D) {
  const r = map[k], B = budOf(r, D), n = netOf(r), a = allowance(map, k, D), pace = a.carry + B - n;
  let c = 0; for (let x = k; c < 5 && map[x]; x = addDays(x, -1)) c++;
  const parts = [
    ['その日の予算', Math.round(n <= 0 ? 60 : n <= B ? 60 - 20 * n / B : Math.max(0, 40 - 40 * (n - B) / B)), 60],
    ['今月のペース', Math.round(pace >= 0 ? 25 : Math.max(0, 25 + 25 * pace / (B * 5))), 25],
    ['記録の継続', c * 2, 10],
    ['今日の一言', r.praise ? 5 : 0, 5]];
  return { total: parts.reduce((s, p) => s + p[1], 0), parts, pace };
}
/* 積立シミュレーション(万円)。50年で届かなければ null */
function fireMonths(asset, monthly, target, rate) {
  let c = asset, n = 0;
  while (c < target && n < 600) { c = c * (1 + rate / 12) + monthly; n++; }
  return c >= target ? n : null;
}
function after(asset, monthly, rate, years) {
  let c = asset; for (let i = 0; i < years * 12; i++) c = c * (1 + rate / 12) + monthly; return Math.round(c);
}
const SETTINGS = ['aria_budget', 'aria_asset', 'aria_monthly', 'aria_fire_target', 'aria_age', 'aria_breakdown', 'aria_allocation', 'aria_checklist', 'aria_voice', 'aria_tags', 'aria_post_len', 'aria_hide_amount', 'aria_moves'];
const isSetting = k => SETTINGS.includes(k) || /^aria_check_20\d\d-\d\d_\w+$/.test(k);
function cleanSetting(k, v) {
  if (typeof v !== 'string' || v.length > 20000 || !isSetting(k)) return null;
  if (/^aria_check_/.test(k)) return v === '1' ? '1' : '0';
  if (k === 'aria_voice' || k === 'aria_tags') return str(v.replace(/[\r\n\t]+/g, ' ').trim(), k === 'aria_tags' ? 80 : 120);
  if (k === 'aria_moves') { try { return JSON.stringify(cleanMoves(JSON.parse(v))); } catch (e) { return null; } }
  if (k === 'aria_post_len') return v === '1' || v === 'w' ? v : '2';
  if (k === 'aria_hide_amount') return v === '1' ? '1' : '0';
  if (/breakdown|allocation|checklist/.test(k)) {
    try {
      const a = JSON.parse(v); if (!Array.isArray(a)) return null;
      return JSON.stringify(a.filter(x => x && typeof x === 'object').slice(0, 50).map(x => k === 'aria_checklist'
        ? { main: str(x.main, 80), sub: str(x.sub, 120) } : { label: str(x.label, 60), amount: Math.max(0, Number(x.amount) || 0) }));
    } catch (e) { return null; }
  }
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 && n <= MAX && (k !== 'aria_budget' || n >= 1) ? String(n) : null;
}
const cleanSkip = s => s && parseYmd(s.dateKey) && int(s.amt) > 0
  ? { id: str(s.id || s.dateKey + Math.random(), 40), dateKey: s.dateKey, amt: int(s.amt), cat: CATEGORIES[s.cat] ? s.cat : OTHER } : null;
/* バックアップ。v5が書き出した version:2 (日報だけ) も読める */
function parseBackup(text) {
  let j; try { j = JSON.parse(text); } catch (e) { throw new Error('ファイルを読み取れません。Ariaで書き出した .json を選んでください'); }
  if (!j || !Array.isArray(j.records)) throw new Error('Ariaのバックアップではないファイルです');
  const records = {}; let bad = 0;
  j.records.forEach(r => { const n = normalize(r); if (n) records[n.dateKey] = n; else bad++; });
  const settings = {};
  if (j.settings && typeof j.settings === 'object') for (const k in j.settings) { const v = cleanSetting(k, j.settings[k]); if (v != null) settings[k] = v; }
  return { records, settings, skips: (Array.isArray(j.skips) ? j.skips : []).map(cleanSkip).filter(Boolean), bad };
}
function toCsv(map) {
  const q = v => { v = String(v); if (/^[=+\-@\t\r]/.test(v)) v = "'" + v; return '"' + v.replace(/"/g, '""') + '"'; };
  const L = [['日付', '種別', '大分類', '中分類', '金額', 'メモ'].map(q).join(',')];
  Object.keys(map).sort().forEach(k => {
    const r = map[k];
    r.items.forEach(i => L.push([q(k), q('支出'), q(bigOf(i).replace(/^\S+ /, '')), q(i.sub || i.cat), i.amt, q(i.memo || '')].join(',')));
    if (r.income) L.push([q(k), q('臨時収入'), q(''), q(''), r.income, q('')].join(','));
  });
  return '\ufeff' + L.join('\r\n');
}
/* Xの文字数。全角は2、半角は1で、上限280 */
const xLen = s => [...s].reduce((n, c) => { const p = c.codePointAt(0); return n + (p <= 0x10FF || (p >= 0x2000 && p <= 0x200D) || (p >= 0x2010 && p <= 0x201F) || (p >= 0x2032 && p <= 0x2037) ? 1 : 2); }, 0);
const api = { CATEGORIES, OTHER, MAX, ymd, parseYmd, dim, addDays, int, bigOf, normalize, recalc, netOf, budOf, allowance, streak, month, forecast, surplus, DESTS, cleanMoves, score, fireMonths, after, SETTINGS, isSetting, cleanSetting, cleanSkip, parseBackup, toCsv, xLen, p2 };
if (typeof module !== 'undefined') module.exports = api; else root.Core = api;
})(typeof self !== 'undefined' ? self : this);
