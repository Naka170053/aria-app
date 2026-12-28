(function () {
'use strict';
const C = Core, $ = s => document.querySelector(s);
const VERSION = '6.6.0';
const FEEDBACK_URL = ''; // Googleフォーム等のURLを入れると、設定画面に「感想を送る」が出る

const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const yen = n => (n < 0 ? '−' : '') + '¥' + Math.abs(n).toLocaleString('ja-JP');
const today = () => C.ymd(new Date());
const md = k => { const d = C.parseYmd(k); return d.getMonth() + 1 + '月' + d.getDate() + '日'; };
const label = k => md(k) + '(' + '日月火水木金土'[C.parseYmd(k).getDay()] + ')';
const plain = b => b.replace(/^\S+ /, '');

/* ---- 保存 ---- */
const get = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
const keys = () => { const a = []; try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k.startsWith('aria_')) a.push(k); } } catch (e) {} return a; };
const list = k => { try { const a = JSON.parse(get(k) || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; } };
const num = (k, d) => { const v = get(k), n = parseFloat(v); return v !== null && Number.isFinite(n) ? n : d; };
const budget = () => Math.max(1, Math.round(num('aria_budget', 3000)));
const REC = /^aria_(20\d\d-\d\d-\d\d)$/;
let broken = 0;
function records() {
  const m = {}; broken = 0;
  keys().forEach(k => { const x = REC.exec(k); if (!x) return;
    let r = null; try { r = C.normalize(JSON.parse(get(k)), x[1]); } catch (e) {}
    if (r) m[x[1]] = r; else broken++; });
  return m;
}
const skips = () => list('aria_skips').map(C.cleanSkip).filter(Boolean);

/* すべての変更はここを通す。書き込みに失敗したら元へ戻し、成功したら「元に戻す」を出す */
function change(changes, msg, undo = true) {
  const before = {};
  try {
    for (const k in changes) { before[k] = localStorage.getItem(k); changes[k] === null ? localStorage.removeItem(k) : localStorage.setItem(k, changes[k]); }
  } catch (e) {
    restore(before); toast('保存できませんでした。端末の空き容量か、プライベートブラウズの設定を確認してください'); return false;
  }
  if (msg) toast(msg, undo && (() => { restore(before); render(); toast('元に戻しました'); }));
  return true;
}
function restore(b) { for (const k in b) try { b[k] === null ? localStorage.removeItem(k) : localStorage.setItem(k, b[k]); } catch (e) {} }
function pack(r) {
  C.recalc(r, budget()); r.score = C.score(Object.assign(records(), { [r.dateKey]: r }), r.dateKey, budget()).total;
  r.dateLabel = r.dateLabel || C.parseYmd(r.dateKey).toLocaleDateString('ja-JP', { year: 'numeric', month: 'numeric', day: 'numeric', weekday: 'short' });
  r.savedAt = new Date().toISOString();
  return JSON.stringify(r);
}
const blank = k => ({ dateKey: k, items: [], income: 0, budget: budget(), mood: '', praise: '', stress: '' });

/* ---- 画面 ---- */
let ym = null, sel = null, q = '';
const pages = { home, log, report, more, invest, help, day, ai };
const view = () => { const h = location.hash.slice(1); return pages[h] ? h : 'home'; };
function render(top) {
  const v = view(), fresh = get('aria_budget') === null && !keys().some(k => REC.test(k));
  $('#nav').hidden = fresh;
  $('#view').innerHTML = fresh ? start() : pages[v]();
  document.querySelectorAll('[data-w]').forEach(e => { e.style.width = e.dataset.w + '%'; });
  document.querySelectorAll('[data-h]').forEach(e => { e.style.height = e.dataset.h + '%'; });
  document.querySelectorAll('nav a').forEach(a => {
    const on = a.hash === '#' + (v === 'invest' || v === 'help' || v === 'ai' ? 'more' : v === 'day' ? 'log' : v);
    on ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'); });
  if (top) scrollTo(0, 0);
}
function start() {
  const d = new Date(), n = C.dim(d.getFullYear(), d.getMonth());
  return `<div class="start"><h1>1か月に自由に使えるお金はいくらですか？</h1>
  <p class="sub">家賃・光熱費・貯金を除いた、食費や買い物に使う分です。あとで変更できます。</p>
  <input id="m0" inputmode="numeric" placeholder="90,000" aria-label="1か月に自由に使えるお金（円）" data-input="start" data-days="${n}">
  <p id="m1">今月は${n}日あります</p>
  <button class="btn main" data-act="begin" disabled>この予算で始める</button>
  <button class="link" data-act="import">バックアップから復元する</button>
  <p class="sub">登録は不要です。入力した内容はこの端末の中だけに保存されます。</p></div>`;
}
function itemRow(date, idx, it, withDate) {
  return `<li><button class="row" data-act="edit" data-date="${date}" data-i="${idx}"><span>${esc(C.bigOf(it).split(' ')[0])} ${esc(it.sub || (C.CATEGORIES[it.cat] ? plain(it.cat) : it.cat))}${withDate || it.memo ? `<small>${withDate ? md(date) + ' ' : ''}${esc(it.memo || '')}</small>` : ''}</span><b>${yen(it.amt)}</b></button></li>`;
}
function dayRows(k, r) {
  const s = skips().filter(x => x.dateKey === k);
  return (r ? r.items.map((it, i) => itemRow(k, i, it)).join('') + (r.income ? `<li><button class="row" data-act="edit" data-date="${k}" data-i="inc"><span>臨時収入</span><b>+${yen(r.income)}</b></button></li>` : '') : '')
    + s.map(x => `<li><button class="row" data-act="delskip" data-id="${esc(x.id)}"><span>${esc(x.cat.split(' ')[0])} 見送り<small>タップで取り消し</small></span><b class="skip">${yen(x.amt)}</b></button></li>`).join('');
}
function home() {
  const m = records(), t = today(), D = budget(), a = C.allowance(m, t, D), d = C.parseYmd(t), y = d.getFullYear(), mo = d.getMonth(), r = m[t];
  const over = a.left < 0, pre = t.slice(0, 8), sk = skips().filter(s => s.dateKey.startsWith(pre)).reduce((s, x) => s + x.amt, 0);
  const n = C.dim(y, mo), s = C.month(m, y, mo, D);
  let strip = '';
  for (let i = 1; i <= n; i++) {
    const k = pre + C.p2(i), x = m[k], net = x ? C.netOf(x) : 0, ov = x && net > C.budOf(x, D);
    const cls = [i === d.getDate() ? 'now' : i > d.getDate() ? 'fut' : x ? (ov ? 'ov' : '') : 'none'][0];
    strip += `<button class="${cls}" data-act="day" data-date="${k}" ${i > d.getDate() ? 'disabled' : ''} aria-label="${i}日 ${x ? yen(net) : i > d.getDate() ? 'これから' : '未入力'}"><span ${x ? `data-h="${Math.max(3, Math.min(100, net / D * 50))}"` : ''}></span></button>`;
  }
  const last = a.missing[a.missing.length - 1], bk = backupDue(m);
  return `<section class="field"><div class="top"><span>${label(t)}</span><span>今月あと${a.daysLeft}日</span></div>
  <p class="lead">${over ? '今日は使いすぎです' : '今日あと使えるお金'}</p>
  <p class="big"><i>¥</i>${Math.abs(a.left).toLocaleString()}${over ? '<i> 超過</i>' : ''}</p>
  <p class="next">${a.tomorrow === null ? `今月の残り <b>${yen(a.monthLeft)}</b>` : a.tomorrow > 0 ? `今日ここで止めれば、明日から1日 <b>${yen(a.tomorrow)}</b>` : `今月の予算を <b>${yen(-a.monthLeft)}</b> 超えています`}</p>
  <div class="strip">${strip}</div><div class="axis"><span>1日</span><span>点線は1日予算 ${yen(D)}</span><span>${n}日</span></div></section>
  <dl class="facts"><div><dt>今日使った</dt><dd>${yen(a.spent)}</dd></div><div><dt>予算内の連続</dt><dd>${C.streak(m, t, D)}日</dd></div><div><dt>今月の見送り</dt><dd>${yen(sk)}</dd></div></dl>
  ${broken ? `<div class="note over">読み取れない記録が${broken}件あります。データは消さずに残しています。</div>` : ''}
  ${last ? `<div class="note"><b>${label(last)}が未入力です</b><p class="sub">未入力の${a.missing.length}日は、予算どおり使ったとみなして計算しています。</p><div class="two"><button class="btn" data-act="zero" data-date="${last}">使っていない</button><button class="btn" data-act="add" data-date="${last}">入力する</button></div></div>` : ''}
  ${bk ? `<div class="note"><b>${bk}</b><p class="sub">端末の故障や、ブラウザのデータ削除で記録は消えます。</p><button class="btn gap" data-act="backup">バックアップを保存する</button></div>` : ''}
  <h2>今日の記録</h2><ul class="rows">${dayRows(t, r)}</ul>
  ${r && (r.items.length || r.income) ? '' : r ? '<p class="empty">今日は¥0で記録しました。</p>' : `<p class="empty">買う前に＋で金額を入れると、明日からの予算がどう変わるか確かめられます。</p><button class="btn" data-act="zero" data-date="${t}">今日は使っていない</button>`}
  ${r ? `<button class="btn gap" data-act="summary" data-date="${t}">今日の評点とレポートを見る</button>` : ''}`;
}
function backupDue(m) {
  const n = Object.keys(m).length; if (n < 7) return '';
  const last = get('aria_last_backup'); if (!last) return 'まだバックアップがありません';
  const days = Math.floor((Date.now() - Date.parse(last)) / 864e5); return days >= 30 ? `前回のバックアップから${days}日たちました` : '';
}
function setYm() { if (!ym) { const d = new Date(); ym = [d.getFullYear(), d.getMonth()]; } }
function monNav() {
  setYm(); const d = new Date(), end = ym[0] === d.getFullYear() && ym[1] === d.getMonth();
  return `<div class="mon"><button data-act="mon" data-n="-1" aria-label="前の月">‹</button>${ym[0]}年${ym[1] + 1}月<button data-act="mon" data-n="1" aria-label="次の月" ${end ? 'disabled' : ''}>›</button></div>`;
}
function log() {
  setYm(); return `<h1>記録</h1><input class="gap" type="search" id="q" data-input="search" placeholder="カテゴリ・メモで探す" aria-label="記録を検索" value="${esc(q)}"><div id="logbody">${logBody()}</div>`;
}
function logBody() {
  const m = records(), D = budget(), t = today();
  if (q.trim()) {
    const w = q.trim().toLowerCase(), hit = [];
    Object.keys(m).sort().reverse().forEach(k => m[k].items.forEach((it, i) => { if ([C.bigOf(it), it.sub, it.cat, it.memo].join(' ').toLowerCase().includes(w)) hit.push([k, i, it]); }));
    return hit.length ? `<p class="gap">${hit.length}件 合計 <b>${yen(hit.reduce((s, h) => s + h[2].amt, 0))}</b></p><ul class="rows">${hit.slice(0, 200).map(h => itemRow(...h, true)).join('')}</ul>${hit.length > 200 ? '<p class="empty">新しい200件を表示しています。</p>' : ''}` : '<p class="empty">見つかりません。別の言葉で探してください。</p>';
  }
  const pre = ym[0] + '-' + C.p2(ym[1] + 1) + '-', n = C.dim(...ym);
  if (!sel || !sel.startsWith(pre)) sel = t.startsWith(pre) ? t : Object.keys(m).filter(k => k.startsWith(pre)).sort().pop() || pre + '01';
  let g = [...'日月火水木金土'].map(x => `<small>${x}</small>`).join('') + '<i></i>'.repeat(new Date(ym[0], ym[1], 1).getDay());
  for (let i = 1; i <= n; i++) { const k = pre + C.p2(i), r = m[k], net = r ? C.netOf(r) : 0;
    g += `<button data-act="pick" data-date="${k}" aria-pressed="${k === sel}" ${k > t ? 'disabled' : ''} class="${r ? 'has' + (net > C.budOf(r, D) ? ' ov' : '') : ''}">${i}<em>${r ? net.toLocaleString() : '&nbsp;'}</em></button>`; }
  const r = m[sel];
  return monNav() + `<div class="cal">${g}</div><h2>${label(sel)} ${r ? yen(C.netOf(r)) + ' / 予算' + yen(C.budOf(r, D)) : ''}</h2>
  <ul class="rows">${dayRows(sel, r)}</ul>${r ? '' : '<p class="empty">この日は未入力です。</p>'}
  <div class="two gap"><button class="btn" data-act="add" data-date="${sel}">追加する</button>${r ? `<button class="btn" data-act="summary" data-date="${sel}">評点とレポート</button>` : `<button class="btn" data-act="zero" data-date="${sel}">使っていない</button>`}</div>
  ${r ? `<button class="link over gap" data-act="delday" data-date="${sel}">この日の記録を削除</button>` : ''}`;
}
function report() {
  setYm(); const m = records(), D = budget(), d = new Date(), now = ym[0] === d.getFullYear() && ym[1] === d.getMonth(), upto = now ? d.getDate() : 31;
  const s = C.month(m, ...ym, D, upto), pv = new Date(ym[0], ym[1] - 1, 1), p = C.month(m, pv.getFullYear(), pv.getMonth(), D, upto);
  let h = `<h1>レポート</h1>${monNav()}`;
  if (!s.days) return h + '<p class="empty">この月の記録はまだありません。</p>' + year(m, D);
  const f = now ? C.forecast(m, today(), D) : null, sk = skips().filter(x => x.dateKey.startsWith(ym[0] + '-' + C.p2(ym[1] + 1))), left = s.plan - s.net;
  h += `<p class="big2">${yen(s.net)}</p><div class="bar ${left < 0 ? 'ov' : ''}"><span data-w="${Math.max(0, Math.min(100, s.net / s.plan * 100))}"></span></div>
  <p>予算${yen(s.plan)}に対して <b class="${left < 0 ? 'over' : ''}">${left < 0 ? yen(-left) + ' 超過' : '残り ' + yen(left)}</b></p>
  <p class="sub">記録${s.days}日、うち予算内${s.ok}日${s.income ? `、臨時収入${yen(s.income)}を差し引き済み` : ''}</p>`;
  if (now) h += `<div class="note"><b>${f ? `今のペースだと月末 ${yen(f.amount)}（${f.diff < 0 ? yen(-f.diff) + '超過' : yen(f.diff) + '余り'}）` : '月末の見込みは、5日分の記録から表示します'}</b>${f ? `<p class="sub">記録した${f.days}日の平均で、残りの日も使うと仮定した計算です。</p>` : ''}</div>`;
  if (sk.length) h += `<div class="note"><b>見送り ${sk.length}回、${yen(sk.reduce((a, x) => a + x.amt, 0))}</b><p class="sub">自分で「見送った」と記録した金額の合計です。</p></div>`;
  const cs = Object.entries(s.cats).sort((a, b) => b[1] - a[1]);
  if (cs.length) {
    const up = p.days >= 5 ? cs.map(([k, v]) => [k, v - (p.cats[k] || 0)]).filter(x => x[1] >= 1000).sort((a, b) => b[1] - a[1])[0] : null;
    if (up) h += `<div class="note"><b>${esc(plain(up[0]))}が前月より${yen(up[1])}増えています</b><p class="sub">${now ? `前月の${upto}日までと比べています。` : '前月の1か月分と比べています。'}1日あたり${yen(Math.round(up[1] / (now ? upto : s.len)))}の差です。</p></div>`;
    h += `<h2>カテゴリ別</h2>` + cs.map(([k, v]) => { const df = v - (p.cats[k] || 0);
      return `<div class="cat"><div><span>${esc(k)}</span><b>${yen(v)}</b></div><div class="bar"><span data-w="${v / cs[0][1] * 100}"></span></div><small>${Math.round(v / s.total * 100)}%${p.days ? `、前月${now ? '同時期' : ''}比 ${df > 0 ? '+' : ''}${yen(df)}` : ''}</small></div>`; }).join('');
    h += `<h2>大きかった支出</h2><ul class="rows">${s.items.sort((a, b) => b.it.amt - a.it.amt).slice(0, 3).map(x => itemRow(x.date, x.idx, x.it, true)).join('')}</ul>`;
  }
  return h + settle(m, D, upto) + year(m, D);
}
const moves = () => { try { return C.cleanMoves(JSON.parse(get('aria_moves') || '{}')); } catch (e) { return {}; } };
let dest = null;
/* 月末の精算。余剰を実際に移した額を残す。投稿や依頼文には出さない */
function settle(m, D, upto) {
  const key = ym[0] + '-' + C.p2(ym[1] + 1), sp = C.surplus(m, ym[0], ym[1], D, upto), mv = moves(), cur = mv[key], miss = Math.min(upto, C.dim(...ym)) - sp.days, last = Object.keys(mv).sort().pop(), ds = dest || (cur ? cur.dest : last ? mv[last].dest : C.DESTS[0]);
  const yr = Object.keys(mv).filter(k => k.startsWith(ym[0] + '-')), sum = yr.reduce((a, k) => a + mv[k].amt, 0);
  return `<h2>資産形成に回す</h2><p class="big2 ${sp.amount < 0 ? 'over' : ''}">${yen(sp.amount)}</p><p class="sub">${ym[1] + 1}月の余剰です。臨時収入${sp.income ? yen(sp.income) : ''}は含みません。${miss ? `未入力の${miss}日も含みません。` : ''}</p>
  ${sp.amount > 0 || cur ? `<p class="gap">行き先</p><div class="seg wide" role="group" aria-label="余剰の行き先">${C.DESTS.map(x => `<button data-act="dest" data-v="${x}" aria-pressed="${x === ds}">${x}</button>`).join('')}</div>
  <label class="stack gap"><b>実際に移した額（円）</b><input id="mv" inputmode="numeric" value="${cur ? cur.amt : ''}" placeholder="${sp.amount > 0 ? sp.amount.toLocaleString() : '0'}"></label><button class="btn main gap" data-act="mvsave" data-k="${key}" data-d="${ds}">移した額を記録する</button>` : '<p class="gap">今月は移せる余剰がありません。積立は増やさず、超過を取り返すのが先です。</p>'}
  ${sum ? `<p class="gap">${ym[0]}年に移した額 <b>${yen(sum)}</b></p><p class="sub">${C.DESTS.map(x => [x, yr.filter(k => mv[k].dest === x).reduce((a, k) => a + mv[k].amt, 0)]).filter(x => x[1]).map(x => x[0] + yen(x[1])).join('、')}</p>` : ''}`;
}
function year(m, D) {
  const a = []; for (let i = 11; i >= 0; i--) { const d = new Date(ym[0], ym[1] - i, 1); a.push([d.getMonth() + 1, C.month(m, d.getFullYear(), d.getMonth(), D)]); }
  const mx = Math.max(1, ...a.map(x => x[1].net)), has = a.filter(x => x[1].days);
  return has.length < 2 ? '' : `<h2>12か月の推移</h2><div class="year">${a.map((x, i) => `<div class="${i === 11 ? 'cur' : ''}"><span data-h="${Math.max(0, x[1].net / mx * 80)}"></span>${x[0]}</div>`).join('')}</div><p class="sub gap">合計${yen(has.reduce((s, x) => s + x[1].net, 0))}、記録のある${has.length}か月の平均${yen(Math.round(has.reduce((s, x) => s + x[1].net, 0) / has.length))}</p>`;
}
const fld = (id, k, name, unit, v, sub = '') => `<label class="fld"><span>${name}（${unit}）${sub ? `<small><br>${sub}</small>` : ''}</span><input id="${id}" inputmode="decimal" data-set="${k}" value="${esc(v)}"></label>`;
function more() {
  const D = budget(), d = new Date(), last = get('aria_last_backup');
  return `<h1>設定</h1><h2>予算</h2>${fld('sb', 'aria_budget', '1日の予算', '円', D, `今月${C.dim(d.getFullYear(), d.getMonth())}日分で${yen(D * C.dim(d.getFullYear(), d.getMonth()))}`)}
  <p class="sub gap">家賃・光熱費などの固定費は含めません。変更しても、過去の日の達成判定は変わりません。</p>
  <h2>データ</h2><p class="sub">${last ? '前回のバックアップ ' + new Date(last).toLocaleDateString('ja-JP') : 'まだバックアップがありません'}</p>
  <button class="btn main gap" data-act="backup">バックアップを保存する</button>
  <div class="two gap"><button class="btn" data-act="import">復元する</button><button class="btn" data-act="csv">CSVを保存する</button></div>
  <h2>そのほか</h2><ul class="rows"><li><a class="row" href="#invest"><span>積立と資産のメモ</span>›</a></li><li><a class="row" href="#help"><span>使い方とプライバシー</span>›</a></li>
  ${/^https:\/\//.test(FEEDBACK_URL) ? `<li><a class="row" target="_blank" rel="noopener" href="${esc(FEEDBACK_URL)}"><span>感想を送る</span>›</a></li>` : ''}
  ${ai0().url ? '<li><a class="row" href="#ai"><span>AIコメントの接続</span>›</a></li>' : ''}<li><button class="row" data-act="usage"><span>利用状況をコピー<small>日数と件数だけ。金額は含みません</small></span>›</button></li></ul>
  <button class="link over gap" data-act="reset">すべての記録と設定を削除</button><p class="sub gap">Aria ${VERSION}</p>`;
}
function invest() {
  const A = num('aria_asset', 0), M = num('aria_monthly', 0), T = num('aria_fire_target', 5000), G = num('aria_age', 30), br = list('aria_breakdown'), al = list('aria_allocation'), ch = list('aria_checklist');
  const mk = today().slice(0, 7), pct = T > 0 ? Math.min(100, A / T * 100) : 0;
  return `<a href="#more">‹ 設定</a><h1 class="gap">積立と資産のメモ</h1><p class="big2">${A.toLocaleString()}万円</p><div class="bar"><span data-w="${pct}"></span></div><p class="sub">目標${T.toLocaleString()}万円の${Math.floor(pct)}%</p>
  <h2>目標に届く年齢の試算</h2><div class="sims">${[6, 4, 2].map(r => { const n = C.fireMonths(A, M, T, r / 100); return `<div><small>年${r}%</small><b>${n === null ? '50年超' : Math.floor(G + n / 12) + '歳'}</b><small>5年後 ${C.after(A, M, r / 100, 5).toLocaleString()}万円</small></div>`; }).join('')}</div>
  <p class="sub gap">利回りがずっと一定と仮定した計算です。税金・手数料・物価は含みません。</p>
  <h2>前提</h2>${fld('ia', 'aria_asset', '今の資産', '万円', A)}${fld('im', 'aria_monthly', '毎月の積立', '万円', M)}${fld('it', 'aria_fire_target', '目標', '万円', T)}${fld('ig', 'aria_age', '年齢', '歳', G)}
  <h2>今月の積立チェック</h2><ul class="rows">${ch.map((c, i) => { const k = `aria_check_${mk}_dyn${i}`, on = get(k) === '1'; return `<li><button class="row" data-act="check" data-k="${k}" aria-pressed="${on}"><span>${esc(c.main)}${c.sub ? `<small>${esc(c.sub)}</small>` : ''}</span><b>${on ? '済み' : '未確認'}</b></button></li>`; }).join('')}</ul>
  ${editor('aria_checklist', ch, 'main', 'sub', 'チェック項目を編集', '例：積立の引き落とし', '補足')}
  <h2>内訳</h2><ul class="rows">${br.map(b => `<li class="row"><span>${esc(b.label)}</span><b>${Number(b.amount) || 0}万円</b></li>`).join('')}</ul>${editor('aria_breakdown', br, 'label', 'amount', '資産の内訳を編集', '例：投資信託', '万円')}
  <h2>毎月の配分</h2><ul class="rows">${al.map(b => `<li class="row"><span>${esc(b.label)}</span><b>${Number(b.amount) || 0}万円</b></li>`).join('')}</ul>${editor('aria_allocation', al, 'label', 'amount', '積立の配分を編集', '例：全世界株式', '万円')}`;
}
const eRow = (a, b, pa, pb) => `<div class="er"><input value="${esc(a)}" placeholder="${pa}" aria-label="${pa}"><input value="${esc(b)}" placeholder="${pb}" aria-label="${pb}"><button data-act="erdel" aria-label="この行を削除">×</button></div>`;
function editor(k, arr, f1, f2, title, pa, pb) {
  return `<details data-ed="${k}" data-f1="${f1}" data-f2="${f2}" data-pa="${pa}" data-pb="${pb}"><summary>${title}</summary><div class="ers">${(arr.length ? arr : [{}]).map(x => eRow(x[f1] || '', x[f2] || '', pa, pb)).join('')}</div><div class="two"><button class="btn" data-act="eradd">行を追加</button><button class="btn main" data-act="ersave">保存する</button></div></details>`;
}
function help() {
  const q = (s, b) => `<details><summary>${s}</summary><p>${b}</p></details>`;
  return `<a href="#more">‹ 設定</a><h1 class="gap">使い方とプライバシー</h1>
  ${q('買う前に確かめる', '＋を押して金額を入れると、買ったあとの今日の残りと、明日からの1日予算が出ます。買うなら「記録する」、やめるなら「見送る」を押します。')}
  ${q('今日の金額の決まり方', '1日の予算に、これまでの余りや使いすぎを、今日を含む残りの日数で割って足し引きします。未入力の日は予算どおり使ったとみなします。月が変わると計算は最初からになります。')}
  ${q('余剰と資産形成', '余剰は、臨時収入を除いた予算と支出の差を、月ごとに合計したものです。レポートの「資産形成に回す」で、行き先と実際に移した額を記録できます。移した額と行き先は、投稿文やAIへの依頼文に入りません。')}
  ${q('データの保存先', '記録はこの端末のブラウザの中だけに保存されます。通常の利用で、Ariaが記録を外部へ送ることはありません。広告や行動分析の仕組みも入れていません。例外は、本人がAIコメントの接続を設定してボタンを押したときだけです。ページの配信元には、通常のアクセス記録が残ることがあります。')}
  ${q('機種変更と故障への備え', 'ブラウザのデータを消すと記録も消えます。設定の「バックアップを保存する」で定期的に保存し、新しい端末で「復元する」を選んでください。バックアップは暗号化されません。保管場所に注意してください。')}
  ${q('ホーム画面に追加する', 'iPhoneはSafariの共有ボタンから、AndroidはChromeのメニューから「ホーム画面に追加」を選びます。iPhoneでは、追加前のSafariと記録が分かれることがあります。先にバックアップを保存してください。')}
  ${q('評点の決まり方', 'その日の予算が60点、今月のペースが25点、5日続けた記録が10点、今日の一言が5点で、合計100点です。気分やストレスは点に入りません。決まった計算式によるもので、AIの評価ではありません。')}`;
}

/* ---- 入力シート ---- */
let E = null;
function openSheet(o) {
  E = Object.assign({ amt: '', big: '', sub: '', memo: '', date: today(), kind: 'out', edit: null }, o);
  drawSheet(); $('#sheet').showModal();
}
function order() {
  const n = {}, m = records(); Object.keys(m).sort().slice(-60).forEach(k => m[k].items.forEach(i => { const b = C.bigOf(i); n[b] = (n[b] || 0) + 1; }));
  return Object.keys(C.CATEGORIES).map((k, i) => [k, n[k] || 0, i]).sort((a, b) => b[1] - a[1] || a[2] - b[2]).map(x => x[0]);
}
function checkHtml() {
  const amt = +E.amt || 0, m = records(), t = today(), D = budget(), sign = E.kind === 'inc' ? -1 : 1;
  if (E.edit) { const r = m[E.edit.date]; if (r) { if (E.edit.i === 'inc') r.income = 0; else r.items.splice(E.edit.i, 1); } }
  const base = C.allowance(m, t, D);
  if (E.date !== t) { const r = m[E.date] || (m[E.date] = C.normalize(blank(E.date))); r.items.push({ cat: '', amt: sign > 0 ? amt : 0 }); if (sign < 0) r.income += amt; }
  const a = C.allowance(m, t, D, E.date === t ? amt * sign : 0), c = (x, y) => `${amt && x !== y ? `<s>${yen(x)}</s>` : ''}<b class="${y < 0 ? 'over' : ''}">${yen(y)}</b>`;
  if (E.date.slice(0, 7) !== t.slice(0, 7)) return '<div><small>過去の月の記録です</small><b>今月の予算は変わりません</b></div>';
  return `<div><small>今日の残り</small>${c(base.left, a.left)}</div><div><small>${a.tomorrow === null ? '今月の残り' : '明日からの1日'}</small>${a.tomorrow === null ? c(base.monthLeft, a.monthLeft) : c(base.tomorrow, a.tomorrow)}</div>`;
}
function drawSheet() {
  const chips = E.kind === 'out' ? `<div class="chips" role="group" aria-label="カテゴリ">${(E.ord = E.ord || order()).map(k => `<button data-act="big" data-v="${k}" aria-pressed="${E.big === k}">${k}</button>`).join('')}</div>
  ${E.big ? `<div class="chips" role="group" aria-label="細かい分類（任意）">${C.CATEGORIES[E.big].map(k => `<button data-act="sub" data-v="${k}" aria-pressed="${E.sub === k}">${k}</button>`).join('')}</div>` : ''}` : '';
  const sc = [...document.querySelectorAll('#sheet .chips')].map(x => x.scrollLeft);
  $('#sheet').innerHTML = `<div class="head">${E.edit ? `<button class="link over" data-act="delitem">削除</button>` : `<div class="seg"><button data-act="kind" data-v="out" aria-pressed="${E.kind === 'out'}">支出</button><button data-act="kind" data-v="inc" aria-pressed="${E.kind === 'inc'}">臨時収入</button></div>`}<button class="link" data-act="close">閉じる</button></div>
  <div class="amt" aria-live="polite"></div><div class="check"></div>${chips}
  <div class="line"><input type="date" id="ed" aria-label="日付" value="${E.date}" max="${today()}"><input id="em" maxlength="60" placeholder="メモ（任意）" aria-label="メモ" value="${esc(E.memo)}" ${E.kind === 'inc' ? 'hidden' : ''}></div>
  <div class="keys">${['7', '8', '9', '⌫', '4', '5', '6', 'C', '1', '2', '3', '00', '0', '000'].map(k => `<button data-act="key" data-v="${k}" ${k === 'C' ? 'aria-label="消去"' : k === '⌫' ? 'aria-label="1文字消す"' : ''}>${k}</button>`).join('')}</div>
  <div class="foot ${E.edit || E.kind === 'inc' ? '' : 'acts'}">${E.edit || E.kind === 'inc' ? '' : '<button class="btn" data-act="skip">見送る</button>'}<button class="btn main" data-act="save"></button></div>`;
  document.querySelectorAll('#sheet .chips').forEach((x, i) => { x.scrollLeft = sc[i] || 0; });
  paint();
}
function paint() {
  const amt = +E.amt || 0, need = E.kind === 'out' && !E.big;
  $('#sheet .amt').textContent = yen(amt); $('#sheet .check').innerHTML = checkHtml();
  const b = $('#sheet [data-act=save]'); b.disabled = !amt || need; b.textContent = !amt ? '金額を入力' : need ? 'カテゴリを選ぶ' : E.edit ? '変更を保存' : '記録する';
  const s = $('#sheet [data-act=skip]'); if (s) s.disabled = !amt;
}
function key(v) {
  if (v === 'C') E.amt = ''; else if (v === '⌫') E.amt = E.amt.slice(0, -1);
  else { const n = (E.amt + v).replace(/^0+/, ''); if (n.length <= 7) E.amt = n; }
  paint();
}
function save() {
  if ($('#sheet [data-act=save]').disabled) return;
  const amt = +E.amt, m = records(), ch = {}, touch = new Set([E.date]);
  if (E.edit) { const r = m[E.edit.date]; if (!r) { $('#sheet').close(); return render(); } touch.add(E.edit.date); if (E.edit.i === 'inc') r.income = 0; }
  const r = m[E.date] || (m[E.date] = blank(E.date));
  if (E.kind === 'inc') r.income += amt;
  else {
    const it = { cat: E.sub || plain(E.big), big: E.big, sub: E.sub, amt }; if (E.memo.trim()) it.memo = E.memo.trim();
    if (E.edit && E.edit.date === E.date) r.items[E.edit.i] = it;
    else { if (E.edit) m[E.edit.date].items.splice(E.edit.i, 1); r.items.push(it); }
  }
  touch.forEach(k => { ch['aria_' + k] = pack(m[k]); });
  if (change(ch, (E.edit ? '変更しました ' : '記録しました ') + yen(amt))) { $('#sheet').close(); persist(); render(); }
}

/* ---- ふりかえり ---- */
let V = null;
function review(k) {
  const r = records()[k] || blank(k); V = { k, mood: r.mood || '', stress: r.stress || '' };
  const pr = (a, n, v) => `<button data-act="rv" data-n="${n}" data-v="${a}" aria-pressed="${v === a}">${a}</button>`;
  dlg(`<h2>${label(k)}のふりかえり</h2><p class="sub">どれも任意です。</p><b>気分</b><div class="moods">${['つらい', '普通', 'まあまあ', '最高'].map(a => pr(a, 'mood', V.mood)).join('')}</div>
  <b>ストレス（5がいちばん強い）</b><div class="moods five">${['1', '2', '3', '4', '5'].map(a => pr(a, 'stress', V.stress)).join('')}</div>
  <label><b>今日の一言（言い訳・本音・ツッコミ）</b><input id="pr" maxlength="100" placeholder="例：これは必要経費" value="${esc(r.praise || '')}"></label>
  <button class="btn main" data-act="rvsave">保存する</button><button class="btn" data-act="closedlg">閉じる</button>`);
}
function saveReview() {
  const r = records()[V.k] || blank(V.k); r.mood = V.mood; r.stress = V.stress; r.praise = $('#pr').value.trim();
  const s = pack(r); if (!change({ ['aria_' + V.k]: s }, null)) return false;
  render(); return JSON.parse(s);
}
/* ---- 1日のレポート ---- */
let dk = null;
const ai0 = () => { try { const a = JSON.parse(get('aria_ai')); return a && typeof a.url === 'string' && typeof a.pass === 'string' ? a : {}; } catch (e) { return {}; } };
const hide = () => get('aria_hide_amount') === '1';
function facts(k) {
  const m = records(), r = m[k], D = budget(); if (!r) return null;
  const c = {}; r.items.forEach(i => { const b = plain(C.bigOf(i)); c[b] = (c[b] || 0) + i.amt; });
  const a = C.allowance(m, k, D), B = C.budOf(r, D);
  const dt = C.parseYmd(k), sp = C.surplus(m, dt.getFullYear(), dt.getMonth(), D, dt.getDate());
  return { r, B, sp: sp.days >= 3 ? sp : null, net: C.netOf(r), gross: C.netOf(r) + r.income, a, sc: C.score(m, k, D), streak: C.streak(m, k, D), cats: Object.entries(c).sort((x, y) => y[1] - x[1]),
    skipped: skips().filter(s => s.dateKey === k).reduce((s, x) => s + x.amt, 0),
    recent: Object.keys(m).filter(x => x < k && m[x].ai && m[x].ai.short).sort().slice(-3).map(x => String(m[x].ai.short)) };
}
const aiOf = r => r.ai && typeof r.ai === 'object' && r.ai.short ? { short: String(r.ai.short).slice(0, 80), long: String(r.ai.long || '').slice(0, 300), stale: r.ai.net !== C.netOf(r) } : null;
const extraTags = () => (get('aria_tags') || '').trim();
/* Ariaの査定。冷たいが事実は正確に。医療と冠婚葬祭のある日は茶化さない */
const grave = r => r.items.some(i => C.bigOf(i) === '💊 健康・医療' || i.sub === '冠婚葬祭');
function verdict(k) {
  const f = facts(k), h = hide(), y = v => h ? '' : yen(v), n = Math.floor(C.parseYmd(k).getTime() / 864e5), pick = a => a[n % a.length], over = f.net - f.B, top = f.cats[0], pct = Math.round(f.gross / f.B * 100);
  if (grave(f.r)) return over > 0 ? '必要な支出です。残りの日の予算で調整しましょう。' : '予算内です。今日はそれで十分です。';
  if (over > 0) { const a = [`支出は予算の${pct}%です。予算という言葉の意味を確認してください。`, f.a.tomorrow > 0 && !h ? `明日から1日${yen(f.a.tomorrow)}です。今日の分は、未来のあなたが払います。` : '今日の分は、残りの日のあなたが払います。'];
    if (top) a.push(f.net - top[1] <= f.B ? `「${top[0]}」がなければ予算内でした。見直しが最も効果的です。` : `「${top[0]}」がなくても予算超過でした。犯人は一人ではありません。`); return pick(a); }
  if (f.sp && f.sp.amount < 0 && f.gross <= f.B) return pick(['今日は予算内。でも今月はマイナスです。資産形成を語るのは早いです。', '1日勝っただけです。積立を増やす話は、取り返してからです。']);
  if (f.sp && f.sp.amount > 0 && f.gross <= f.B && n % 2) return pick(['余剰は、口座を移すまで資産ではありません。まだただの残金です。', '余剰が出ています。使い道を考える前に、移す日を決めてください。']);
  if (f.gross === 0) return pick(['支出ゼロです。記録忘れでないことを祈ります。', '支出ゼロです。明日の反動に備えます。']);
  if (f.r.income) return f.gross > f.B ? `臨時収入がなければ${h ? '' : yen(f.gross - f.B) + 'の'}超過です。達成と呼ぶのは早いです。` : pick(['臨時収入を除いても予算内でした。では、入った分の行き先は？', '臨時収入は実力に含めません。それでも予算内なので、認めます。']);
  if (-over < f.B * .1) return `残り${h ? 'わずか' : yen(-over)}。達成ですが、余裕とは言いません。`;
  return pick([`${h ? '余りが出ました' : yen(-over) + '余り'}。行き先を決めないと、明日のあなたが使います。`, '予算内です。褒めるのは月末まで待ちます。', `予算の${pct}%で終了。できるなら、なぜ昨日もやらなかったのですか。`.replace('できるなら、なぜ昨日もやらなかったのですか', '再現できて初めて実力です')]);
}
/* 1本目＝Ariaの査定書。初めて見た人にも何の話か分かるよう、見出しで状況を説明する。長いときは一言→内訳の順に縮める */
const tagLine = () => ['#1日予算チャレンジ', extraTags()].filter(Boolean).join(' ');
function postText(k, note) {
  const f = facts(k), h = hide(), ai = aiOf(f.r), d = f.B - f.net, tags = tagLine().split(/\s+/), one = mode() === '1' && !note, sub = {};
  f.r.items.forEach(i => { const n = i.sub || plain(C.bigOf(i)); sub[n] = (sub[n] || 0) + i.amt; });
  const top = Object.entries(sub).sort((a, b) => b[1] - a[1]).map(x => x[0] + (h ? '' : yen(x[1])));
  const res = h ? `支出は予算の${Math.round(f.gross / f.B * 100)}%` : `支出${yen(f.gross)}`, inc = f.r.income ? (h ? '（臨時収入あり）' : `（臨時収入${yen(f.r.income)}）`) : '';
  let sl = f.sp ? `今月の余剰：${h ? (f.sp.amount >= 0 ? 'プラス' : 'マイナス') : (f.sp.amount > 0 ? '+' : '') + yen(f.sp.amount)}${f.sp.income ? '（臨時収入を除く）' : ''}\n` : '';
  const mk = (a, w) => `【${h ? '1日予算' : `1日${yen(f.B)}`}生活の査定書】${md(k)}\n担当：家計アドバイザーAria\n\n評点：${f.sc.total}点\n結果：${res}${inc}、${d >= 0 ? '予算内' : h ? '予算超過' : yen(-d) + '超過'}\n${a ? `内訳：${top.slice(0, a).join(' ')}${top.length > a ? ' ほか' : ''}\n` : ''}${sl}\n所見：${note || (ai ? ai.short : verdict(k))}\n${w ? `本人の反論：${w}\n` : ''}\n${tags.join(' ')}`;
  let w = one ? (f.r.praise || '').trim() : '', a = Math.min(3, top.length), x = mk(a, w);
  while (C.xLen(x) > 280 && w.length > 24) { w = w.replace(/…$/, '').slice(0, -4) + '…'; x = mk(a, w); }
  if (C.xLen(x) > 280 && a > 2) x = mk(a = 2, w);
  while (C.xLen(x) > 280 && tags.length > 1) { tags.pop(); x = mk(a, w); }
  while (C.xLen(x) > 280 && a > 1) x = mk(--a, w);
  if (C.xLen(x) > 280) { sl = sl.replace('（臨時収入を除く）', ''); x = mk(a, w); }
  while (C.xLen(x) > 280 && a) x = mk(--a, w);
  while (C.xLen(x) > 280 && w) { w = w.replace(/…$/, '').slice(0, -4); w = w ? w + '…' : ''; x = mk(a, w); }
  return x;
}
/* 2本目＝本人の返事。一言のあとに、1日だけでは見えない事実を1つ添える */
function replyText(k) {
  const f = facts(k), w = (f.r.praise || '').trim(); if (!w || mode() === '1') return '';
  const d = week(k), sm = q => d.reduce((a, x) => a + q(x), 0), win = d.filter(x => x.win).length, bal = sm(x => x.B - x.g), inc = sm(x => x.r.income);
  return w + (d.length < 3 ? '' : `\n\nただ、記録のある直近${d.length}日は${win}勝${d.length - win}敗。${hide() ? (bal >= 0 ? '合計でも予算内。' : '合計では予算超過。') : `${inc ? '臨時収入を除くと、' : ''}合計${bal >= 0 ? yen(bal) + 'の余り' : yen(-bal) + 'の超過'}。`}`);
}
function reportText(k, bare) {
  const f = facts(k), d = f.B - f.net, ai = bare ? null : aiOf(f.r);
  return [`${label(k)}の家計レポート`, `評点 ${f.sc.total}点（${f.sc.parts.map(p => `${p[0]}${p[1]}/${p[2]}`).join('、')}）`, `使ったお金 ${yen(f.net)}、予算${yen(f.B)}（${d >= 0 ? yen(d) + '余り' : yen(-d) + '超過'}）`,
    f.cats.length ? '内訳 ' + f.cats.map(c => c[0] + yen(c[1])).join('、') : '', f.skipped ? `見送り ${yen(f.skipped)}` : '', f.a.tomorrow === null ? `今月の残り ${yen(f.a.monthLeft)}` : `翌日からの1日予算 ${yen(f.a.tomorrow)}`, f.r.praise ? '本人の一言 ' + f.r.praise : '', ai ? 'AIコメント ' + ai.long : ''].filter(Boolean).join('\n');
}
/* AIに渡す比較材料。計算はすべてここで済ませ、AIには計算させない。データが足りない比較は出さない */
function deep(k) {
  const m = records(), f = facts(k), D = budget(), dt = C.parseYmd(k), y = dt.getFullYear(), mo = dt.getMonth(), dd = dt.getDate(), L = [], gross = f.gross, sg = n => n >= 0 ? `${yen(n)}余り` : `${yen(-n)}超過`;
  if (f.r.income) L.push(`臨時収入を除いた場合：支出${yen(gross)}、予算に対して${sg(f.B - gross)}`);
  const w = []; for (let i = 0; i < 7; i++) { const x = C.addDays(k, -i); if (m[x]) w.push(m[x]); }
  if (w.length >= 3) { const g = w.reduce((s, r) => s + r.items.reduce((a, i) => a + i.amt, 0), 0), inc = w.reduce((s, r) => s + r.income, 0), bb = w.reduce((s, r) => s + C.budOf(r, D), 0);
    L.push(`直近7日のうち記録のある${w.length}日：支出計${yen(g)}、1日平均${yen(Math.round(g / w.length))}、予算内${w.filter(r => C.netOf(r) <= C.budOf(r, D)).length}日、合計では予算に対して${sg(bb - g + inc)}${inc ? `（臨時収入計${yen(inc)}を除くと${sg(bb - g)}）` : ''}`);
    const hi = Math.max(...w.map(r => r.items.reduce((a, i) => a + i.amt, 0))); if (hi > 0 && g > 0 && w.length >= 4) L.push(`そのうち支出が最も多い1日：${yen(hi)}（期間の支出の${Math.round(hi / g * 100)}%）`); }
  const s = C.month(m, y, mo, D, dd), pv = new Date(y, mo - 1, 1), p = C.month(m, pv.getFullYear(), pv.getMonth(), D, dd);
  if (f.sp) L.push(`今月の余剰（臨時収入を除いた予算との差の累計）：${yen(f.sp.amount)}`);
  if (s.days >= 3) L.push(`今月の累計：記録${s.days}日、支出${yen(s.total)}、予算内${s.ok}日`);
  const fc = C.forecast(m, k, D); if (fc) L.push(`今のペースの月末見込み：${yen(fc.amount)}（予算に対して${sg(fc.diff)}）`);
  const c0 = Object.entries(f.r.items.reduce((o, i) => { const b = C.bigOf(i); o[b] = (o[b] || 0) + i.amt; return o; }, {})).sort((a, b) => b[1] - a[1]).slice(0, 3);
  c0.forEach(([b, v]) => { const n = s.items.filter(x => C.bigOf(x.it) === b).length; if (n < 2) return; L.push(`${plain(b)}：今日は支出の${Math.round(v / gross * 100)}%。今月${n}件、計${yen(s.cats[b])}、1件平均${yen(Math.round(s.cats[b] / n))}${p.days >= 5 ? `、前月同時期は${yen(p.cats[b] || 0)}` : ''}`); });
  const g1 = f.B - gross; if (g1) L.push(`仮に今日と同じ${g1 > 0 ? '余り' : '超過'}（臨時収入を除く${yen(Math.abs(g1))}）が毎日続くと：30日で${yen(Math.abs(g1) * 30)}、365日で${yen(Math.abs(g1) * 365)}`);
  return L.map(x => '・' + x).join('\n');
}
const mode = () => { const v = get('aria_post_len'); return v === '1' || v === 'w' ? v : '2'; };
/* 週次決算の材料。その日を含む直近7日 */
function week(k) {
  const m = records(), D = budget(), d = []; for (let i = 6; i >= 0; i--) { const x = C.addDays(k, -i), r = m[x]; if (r) { const net = C.netOf(r), B = C.budOf(r, D), c = facts(x); d.push({ x, r, net, B, g: net + r.income, win: net <= B, top: c.cats[0], sc: c.sc.total }); } }
  return d;
}
function weekText(k) {
  const d = week(k), sm = f => d.reduce((a, x) => a + f(x), 0), g = sm(x => x.g), B = sm(x => x.B), inc = sm(x => x.r.income), hi = d.slice().sort((a, b) => b.g - a.g)[0], sg = n => n >= 0 ? yen(n) + '余り' : yen(-n) + '超過', cat = {};
  d.forEach(x => x.r.items.forEach(i => { const b = plain(C.bigOf(i)); cat[b] = cat[b] || [0, 0]; cat[b][0] += i.amt; cat[b][1]++; }));
  return `期間：${md(d[0].x)}〜${md(d[d.length - 1].x)}（記録${d.length}日）
戦績：${d.filter(x => x.win).length}勝${d.filter(x => !x.win).length}敗、平均${Math.round(sm(x => x.sc) / d.length)}点
支出計：${yen(g)}（予算計${yen(B)}に対して${sg(B - g + inc)}${inc ? `、臨時収入${yen(inc)}を除くと${sg(B - g)}` : ''}）
支出が最も多い日：${label(hi.x)} ${yen(hi.g)}${g ? `、期間の支出の${Math.round(hi.g / g * 100)}%` : ''}
カテゴリ：${Object.entries(cat).sort((a, b) => b[1][0] - a[1][0]).slice(0, 5).map(([n, v]) => `${n}${yen(v[0])}（${v[1]}件）`).join('、') || 'なし'}
${(sp => sp ? `今月の余剰（臨時収入を除いた予算との差の累計）：${yen(sp.amount)}\n` : '')(facts(d[d.length - 1].x).sp)}日ごと：
${d.map(x => `・${label(x.x)} ${x.win ? '勝ち' : '負け'} 支出${yen(x.g)}${x.r.income ? ` 臨時収入${yen(x.r.income)}` : ''} ${x.sc}点${x.top ? ' 最大は' + x.top[0] : ''}${x.r.praise ? ' 一言「' + x.r.praise + '」' : ''}`).join('\n')}`;
}
function askText(k) {
  const v = (get('aria_voice') || '').trim(), f = facts(k), t = ['#1日予算チャレンジ', extraTags()].filter(Boolean).join(' '), M = mode(), w = (f.r.praise || '').trim(), dl = M === 'w' ? week(k) : [], gr = M === 'w' ? dl.some(x => grave(x.r)) : grave(f.r);
  const cast = `登場人物
・Aria：毎日の支出を査定する、家計アプリの冷たいアドバイザー。敬体で短く、数字だけを見て空気を読まない。言うことは正確
・私：採点される本人。常体。言い訳やツッコミをするが、最後は数字を認める${v ? `\n・私の立場と口調：${v}` : ''}`;
  const rule = `守ること
・面白さは「正しいが空気を読まないAria」と「人間くさい私」のずれから出す。人や家族そのものを笑わない
・起きたことを作らない。出来事や気持ちは「本人の一言」と支出の内訳から言える範囲だけにする。買った物や行事を推測で書かない
・数字は「データ」にあるものだけを使い、自分で計算しない。一般的な統計、利回り、制度の話も書かない
・資産形成の視点を1つ入れる。余剰は移して初めて資産になる、赤字の月は積立を増やせない、など。投資額、総資産、家計の赤字額には触れない
・説教、格言、「大切です」「意識しましょう」、大げさな褒め言葉、絵文字を使わない
・個別の銘柄や商品名、売買の勧め、利益の約束、著名人の言葉、行動経済学の用語を入れない
・1文を短くし、2〜3行ごとに空行を入れる${gr ? '\n・医療または冠婚葬祭の支出がある。その支出は冗談にせず、淡々と触れるか触れない' : ''}${hide() ? '\n・金額は書かず、割合・勝敗・件数で表す' : ''}
・各投稿は130字以内（140字を超えない）。投稿ごとに別のコードブロックに入れ、ほかの説明は書かない`;
  if (M === 'w') return `私の1週間の家計データから、Xの連投「週次決算」（4本）を作ってください。

${cast}

構成
1本目：Ariaが出す「週次査定書」。1行目は「【1日予算生活の週次査定書】」と期間、2行目は「担当：家計アドバイザーAria」。続けて戦績（◯勝◯敗）、平均点、収支、Ariaの所見を1〜2文
2本目：今週の名場面。最も差がついた1日について、Ariaの所見と私の反論を描く
3本目：ただし数字はAriaが正しい、と認める回。日ごとに見ると見えないことを1つ示し、なぜそうなるのか、ほかの人の家計にも当てはまる形で説明する
4本目：来週の作戦を1つだけ具体的に書き、読者が一言で答えられる質問で終える。最後の行に ${t}

${rule}

データ（Ariaが計算済み）
${weekText(k)}`;
  const two = M === '2';
  return `私の1日の家計データから、Xの投稿を${two ? '2本（1本目と、それへの返信）' : '1本'}作ってください。

${cast}

構成
1本目：下の「査定書」を使う。【所見】だけをAriaの言葉（1〜2文、45字以内）に置き換え、ほかは一字も変えない。所見は、数字としては正しいが空気を読んでいないものにする${two ? `
2本目：査定書を受け取った私の返事。初めて見た人にも状況が分かるように書く
　・最初の1〜2行：所見に言い返す。「本人の一言」があれば必ず生かす
　・次の2〜4行：ただし数字は正しいと認め、1日だけでは見えないことを比較データから1つ示す
　・最後の1〜2行：読者が自分の家計にも使える気づきを、教える口調ではなく自分の反省として書く
　・ハッシュタグは付けない` : `
末尾のタグの前に「本人の反論：」の行を足し、「本人の一言」を生かした短い返しを書く。なければ内訳と所見から言えることだけで書く`}

所見と返事の見本（調子だけをまねる。内容と数字は使わない）
---
所見：傘は家にもあります。

返事：知ってる。家にあるのは知ってる。
---
${rule}

査定書
${postText(k, '【所見】')}

データ（Ariaが計算済み）
本人の一言：${w || 'なし'}
所見の例：${verdict(k)}
${reportText(k, true)}
${deep(k)}`;
}
function day() {
  dk = dk || today(); const f = facts(dk);
  if (!f) return `<a href="#home">‹ ホーム</a><h1 class="gap">${label(dk)}</h1><p class="empty">この日の記録がないため、評点を出せません。</p><button class="btn main" data-act="add" data-date="${dk}">記録を入力する</button>`;
  const d = f.B - f.net, ai = aiOf(f.r), on = !!ai0().url, t = postText(dk), rep = replyText(dk);
  return `<a href="#home">‹ ホーム</a><h1 class="gap">${label(dk)}のレポート</h1>
  <p class="score"><b>${f.sc.total}</b>点</p>
  <div class="parts">${f.sc.parts.map(p => `<div><span>${p[0]}</span><div class="bar"><span data-w="${p[1] / p[2] * 100}"></span></div><b>${p[1]}<small>/${p[2]}</small></b></div>`).join('')}</div>
  <h2>${d >= 0 ? `予算より${yen(d)}少なく終えました` : `予算を${yen(-d)}超えました`}</h2>
  <ul class="rows"><li class="row"><span>使ったお金</span><b>${yen(f.net)} / ${yen(f.B)}</b></li>${f.cats.map(c => `<li class="row"><span>${esc(c[0])}</span><b>${yen(c[1])}</b></li>`).join('')}${f.skipped ? `<li class="row"><span>買わずに見送り</span><b>${yen(f.skipped)}</b></li>` : ''}
  <li class="row"><span>${f.a.tomorrow === null ? '今月の残り' : '翌日からの1日予算'}</span><b>${yen(f.a.tomorrow === null ? f.a.monthLeft : f.a.tomorrow)}</b></li>${f.sp ? `<li class="row"><span>今月の余剰<small>臨時収入と未入力の日を除く</small></span><b class="${f.sp.amount < 0 ? 'over' : ''}">${yen(f.sp.amount)}</b></li>` : ''}</ul>
  <h2>Ariaの査定</h2><p class="say">${esc(ai ? ai.short : verdict(dk))}</p>
  <label class="stack"><b>あなたの一言（言い訳・本音・ツッコミ）</b><input id="one" maxlength="100" value="${esc(f.r.praise || '')}" placeholder="例：これは必要経費"></label><p class="sub">投稿の面白さはここで決まります。書くと評点に5点入ります。</p><button class="link" data-act="review" data-date="${dk}">気分とストレスも記録する</button>
  ${on || ai ? `<h2>AIコメント</h2>${ai ? `<p>${esc(ai.long)}</p>${ai.stale ? '<p class="sub over">記録を変更する前のコメントです。</p>' : ''}` : '<p class="sub">この日の金額・カテゴリ・評点と、直近3回のコメントを送ります。メモ・気分・ストレス・よかったことは送りません。</p>'}
  ${on ? `<button class="btn ${ai ? '' : 'main'} gap" id="aib" data-act="aigen">${ai ? '作り直す' : 'AIコメントを作る'}</button>` : ''}<p class="sub over" id="aie" role="alert"></p>` : ''}
  <h2>AIに投稿文を作ってもらう</h2>
  <div class="seg wide" role="group" aria-label="投稿の種類">${[['2', '今日の2本'], ['1', '1本だけ'], ['w', '週次決算']].map(x => `<button data-act="plen" data-v="${x[0]}" aria-pressed="${mode() === x[0]}">${x[1]}</button>`).join('')}</div>
  <p class="sub gap">${mode() === 'w' ? (week(dk).length < 4 ? `直近7日の記録が${week(dk).length}日分です。4日分から作れます。` : `${label(week(dk)[0].x)}からの${week(dk).length}日分を、4本の連投にします。`) : '依頼文をコピーしてClaudeなどのAIに貼ると、投稿文が返ります。'}貼った内容はそのAIに送られます。</p>
  <button class="btn main gap" data-act="cpask" ${mode() === 'w' && week(dk).length < 4 ? 'disabled' : ''}>AIへの依頼文をコピーする</button><a class="btn gap" target="_blank" rel="noopener" href="https://claude.ai/new">Claudeを開く</a>
  <details><summary>投稿の設定</summary><label class="stack"><b>書き手の立場と口調</b><input id="pv" data-set="aria_voice" maxlength="120" value="${esc(get('aria_voice') || '')}" placeholder="例：窓際の会社員。Ariaは自作アプリ"></label><label class="stack"><b>追加のハッシュタグ</b><input id="pt" data-set="aria_tags" maxlength="80" value="${esc(get('aria_tags') || '')}" placeholder="例：#資産形成 #FIRE"></label></details>
  <h2>このまま投稿する</h2>${rep ? '<b>1本目（Ariaの査定書）</b>' : ''}<textarea id="tw" rows="11" aria-label="投稿文">${esc(t)}</textarea><p class="sub" id="twn">${count(t)}</p>
  <label class="tick"><input type="checkbox" id="ha" ${hide() ? 'checked' : ''}>金額を載せない</label>
  <button class="btn gap" data-act="cptw">${rep ? '1本目をコピーする' : '投稿文をコピーする'}</button>${rep ? `<label class="stack gap"><b>2本目（あなたの返事）</b><textarea id="tw2" rows="5">${esc(rep)}</textarea></label><p class="sub" id="twn2">${count(rep)}</p><button class="btn gap" data-act="cptw2">2本目をコピーする</button>` : mode() !== '1' ? '<p class="sub gap">上の「あなたの一言」を書くと、2本目の返事もここに出ます。</p>' : ''}<div class="two gap"><a class="btn" id="twx" target="_blank" rel="noopener" href="${xUrl(t)}">Xを開く</a><button class="btn" data-act="cprep">レポートをコピー</button></div>`;
}
const count = t => { const n = Math.ceil(C.xLen(t) / 2); return `全角換算 ${n} / 140字${n > 140 ? '（長すぎます）' : ''}`; };
const xUrl = t => 'https://x.com/intent/post?text=' + encodeURIComponent(t);
let busy = false;
async function aigen() {
  if (busy) return; const k = dk, f = facts(k), a = ai0(), b = $('#aib'); if (!f || !a.url) return;
  busy = true; b.disabled = true; b.textContent = '作成中（10秒ほど）'; $('#aie').textContent = '';
  const body = { date: k, score: f.sc.total, spent: f.net, budget: f.B, monthLeft: f.a.monthLeft, daysLeft: f.a.daysLeft - 1, streak: f.streak, skipped: f.skipped, cats: f.cats.slice(0, 5).map(c => ({ name: c[0], amt: c[1] })), recent: f.recent };
  const j = await call(a, '/', body); busy = false;
  if (j.short) {
    const r = records()[k]; if (r) { r.ai = { short: String(j.short).slice(0, 80), long: String(j.long || '').slice(0, 300), net: f.net, at: new Date().toISOString() }; change({ ['aria_' + k]: pack(r) }, null); }
    if (view() === 'day' && dk === k) render();
  } else if ($('#aib')) { $('#aib').disabled = false; $('#aib').textContent = 'もう一度試す'; $('#aie').textContent = j.msg; }
}
const ERR = { setup: 'Cloudflare側で、APIキーか合言葉（20文字以上）が登録されていません。', pass: '合言葉が一致しません。', key: 'APIキーが無効です。Claude Consoleで確認してください。', busy: 'AIが混み合っています。少し待って試してください。', quality: '条件に合うコメントを作れませんでした。もう一度試してください。', timeout: 'AIの応答がありません。少し待って試してください。', ai: 'AIを呼び出せませんでした。APIの残高を確認してください。', origin: '公開ページ以外からは使えません。' };
async function call(a, path, body) {
  const c = new AbortController(), t = setTimeout(() => c.abort(), 60000);
  try {
    const r = await fetch(a.url + path, { method: 'POST', signal: c.signal, headers: { 'content-type': 'application/json', 'x-aria-pass': a.pass }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({})); return r.ok ? j : { msg: ERR[j.error] || `AIコメントを作れませんでした（${r.status}）。` };
  } catch (e) { return { msg: '接続できません。通信状態と、接続先のURLを確認してください。' }; } finally { clearTimeout(t); }
}
/* 本人専用の接続画面。#ai で直接開く。合言葉はこの端末だけに置き、バックアップにも入れない */
function ai() {
  const a = ai0();
  return `<a href="#more">‹ 設定</a><h1 class="gap">AIコメントの接続</h1><p class="sub gap">管理者用の設定です。自分のCloudflareとClaude APIを使います。</p>
  <h2>合言葉</h2><input id="ap" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="合言葉" value="${esc(a.pass || '')}" placeholder="下のボタンで作れます">
  <div class="two gap"><button class="btn" data-act="mkpass">合言葉を作る</button><button class="btn" data-act="cppass">コピーする</button></div><p class="sub gap">同じ文字列を、Cloudflareの ARIA_PASS に登録します。</p>
  <h2>接続先のURL</h2><input id="au" inputmode="url" autocapitalize="off" spellcheck="false" aria-label="接続先のURL" value="${esc(a.url || '')}" placeholder="https://aria-comment.○○.workers.dev">
  <button class="btn main gap" data-act="aisave">接続を確かめて保存する</button><p id="aie" class="over" role="alert"></p>
  ${a.url ? '<button class="link over gap" data-act="aidel">接続を解除する</button>' : ''}`;
}

/* ---- ダイアログ・通知・ファイル ---- */
const dlg = h => { $('#dlg').innerHTML = h; if (!$('#dlg').open) $('#dlg').showModal(); };
let tt; function toast(msg, undo) {
  const t = $('#toast'); t.innerHTML = `<span>${esc(msg)}</span>${undo ? '<button>元に戻す</button>' : ''}`; t.hidden = false;
  if (undo) t.lastChild.onclick = undo; clearTimeout(tt); tt = setTimeout(() => { t.hidden = true; }, undo ? 8000 : 5000);
}
const persist = () => { try { navigator.storage.persist().catch(() => {}); } catch (e) {} };
async function saveFile(name, text, type) {
  const f = new File([text], name, { type });
  if (matchMedia('(pointer:coarse)').matches && navigator.canShare && navigator.canShare({ files: [f] })) {
    try { await navigator.share({ files: [f] }); return true; } catch (e) { if (e.name === 'AbortError') return false; }
  }
  const u = URL.createObjectURL(f), a = document.createElement('a'); a.href = u; a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 60000); return true;
}
function backupText() {
  const st = {}; keys().filter(C.isSetting).forEach(k => { st[k] = get(k); });
  return JSON.stringify({ app: 'aria', version: 3, exportedAt: new Date().toISOString(), records: Object.values(records()), skips: skips(), settings: st }, null, 1);
}
async function backup() {
  if (await saveFile(`aria_backup_${today()}.json`, backupText(), 'application/json')) { change({ aria_last_backup: new Date().toISOString() }, 'バックアップを書き出しました。ファイルがあるか確認してください', false); render(); }
}
let B = null;
async function readFile(f) {
  try { if (f.size > 2e7) throw new Error('ファイルが大きすぎます'); B = C.parseBackup(await f.text()); } catch (e) { return dlg(`<h2>復元できません</h2><p>${esc(e.message)}</p><button class="btn" data-act="closedlg">閉じる</button>`); }
  const m = records(), n = Object.keys(B.records).length, dup = Object.keys(B.records).filter(k => m[k]).length, cur = Object.keys(m).length;
  dlg(`<h2>バックアップの内容</h2><p>日ごとの記録 <b>${n}日分</b>、見送り <b>${B.skips.length}件</b>、設定 <b>${Object.keys(B.settings).length ? 'あり' : 'なし'}</b></p>${B.bad ? `<p class="over">日付などが正しくない${B.bad}件は読み込みません。</p>` : ''}
  ${cur ? `<p>この端末には${cur}日分の記録があります。${dup ? `${dup}日分は日付が重なっています。` : ''}</p>` : ''}
  <button class="btn main" data-act="merge">${cur ? '今の記録を残して、足りない日だけ追加' : '復元する'}</button>${cur ? '<button class="btn warn" data-act="replace">今の記録を消して置き換える</button>' : ''}<button class="btn" data-act="closedlg">やめる</button>`);
}
function restoreAll(replace) {
  const ch = {}, m = records();
  if (replace) keys().forEach(k => { if (k !== 'aria_ai') ch[k] = null; });
  const wasBroken = k => !m[k] && get('aria_' + k) !== null;
  for (const k in B.records) if (replace || !m[k] && !wasBroken(k)) ch['aria_' + k] = JSON.stringify(C.recalc(B.records[k], +(B.settings.aria_budget || budget())));
  for (const k in B.settings) if (replace || get(k) === null) ch[k] = B.settings[k];
  const s = replace ? [] : skips(), ids = new Set(s.map(x => x.id)); B.skips.forEach(x => ids.has(x.id) || s.push(x));
  if (s.length) ch.aria_skips = JSON.stringify(s);
  if (get('aria_budget') === null && !B.settings.aria_budget || replace && !B.settings.aria_budget) ch.aria_budget = String(budget());
  $('#dlg').close(); if (change(ch, '復元しました')) render(true);
}
const copy = async t => { try { await navigator.clipboard.writeText(t); toast('コピーしました'); } catch (e) { dlg(`<h2>長押しでコピー</h2><pre>${esc(t)}</pre><button class="btn" data-act="closedlg">閉じる</button>`); } };

/* ---- 操作 ---- */
const acts = {
  add: d => openSheet({ date: d.date || today() }), close: () => $('#sheet').close(), closedlg: () => $('#dlg').close(),
  key: d => key(d.v), big: d => { E.big = E.big === d.v ? '' : d.v; E.sub = ''; drawSheet(); }, sub: d => { E.sub = E.sub === d.v ? '' : d.v; drawSheet(); },
  kind: d => { E.kind = d.v; drawSheet(); }, save,
  skip: () => { const a = skips(); a.push({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), dateKey: E.date, amt: +E.amt, cat: E.big || C.OTHER });
    if (change({ aria_skips: JSON.stringify(a) }, `${yen(+E.amt)}を見送りました`)) { $('#sheet').close(); render(); } },
  delskip: d => { change({ aria_skips: JSON.stringify(skips().filter(x => x.id !== d.id)) }, '見送りを取り消しました'); render(); },
  edit: d => { const r = records()[d.date]; if (!r) return render(); if (d.i === 'inc') return openSheet({ kind: 'inc', amt: String(r.income), date: d.date, edit: { date: d.date, i: 'inc' } });
    const it = r.items[+d.i]; if (it) openSheet({ amt: String(it.amt), big: C.bigOf(it), sub: it.sub || (C.CATEGORIES[C.bigOf(it)].includes(it.cat) ? it.cat : ''), memo: it.memo || '', date: d.date, edit: { date: d.date, i: +d.i } }); },
  delitem: () => { const r = records()[E.edit.date]; if (r) { if (E.edit.i === 'inc') r.income = 0; else r.items.splice(E.edit.i, 1); change({ ['aria_' + r.dateKey]: pack(r) }, '削除しました'); } $('#sheet').close(); render(); },
  zero: d => { if (!records()[d.date] && get('aria_' + d.date) === null) change({ ['aria_' + d.date]: pack(blank(d.date)) }, `${md(d.date)}を¥0で記録しました`); render(); },
  day: d => { const x = C.parseYmd(d.date); sel = d.date; ym = [x.getFullYear(), x.getMonth()]; location.hash = 'log'; },
  pick: d => { sel = d.date; $('#logbody').innerHTML = logBody(); },
  mon: d => { dest = null; const x = new Date(ym[0], ym[1] + +d.n, 1); ym = [x.getFullYear(), x.getMonth()]; render(); },
  delday: d => { change({ ['aria_' + d.date]: null }, `${md(d.date)}の記録を削除しました`); render(); },
  review: d => review(d.date), rv: (d, b) => { V[d.n] = V[d.n] === d.v ? '' : d.v; b.parentNode.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x.dataset.v === V[d.n])); },
  rvsave: () => { const r = saveReview(); if (r) { $('#dlg').close(); toast('保存しました'); } },
  summary: d => { dk = d.date; view() === 'day' ? render(true) : location.hash = 'day'; }, aigen,
  dest: d => { dest = d.v; const v = $('#mv').value; render(); $('#mv').value = v; },
  mvsave: d => { const n = C.int(raw($('#mv').value)), a = moves(); if (n > 0) a[d.k] = { amt: n, dest: d.d }; else delete a[d.k]; dest = null; if (change({ aria_moves: JSON.stringify(a) }, n > 0 ? yen(n) + 'を記録しました' : '記録を取り消しました')) render(); },
  cpask: () => copy(askText(dk)), cptw2: () => copy($('#tw2').value), plen: d => { change({ aria_post_len: d.v }, null); render(); }, cptw: () => copy($('#tw').value), cprep: () => copy(reportText(dk)),
  mkpass: () => { const b = crypto.getRandomValues(new Uint8Array(18)); $('#ap').value = btoa(String.fromCharCode(...b)).replace(/\+/g, 'A').replace(/\//g, 'B'); }, cppass: () => $('#ap').value && copy($('#ap').value),
  aisave: async (d, b) => {
    let u; try { u = new URL($('#au').value.trim()); } catch (e) {} const p = $('#ap').value.trim();
    if (!u || u.protocol !== 'https:' || !u.hostname.endsWith('.workers.dev')) return void ($('#aie').textContent = 'https:// で始まり workers.dev で終わるURLを入れてください。');
    if (p.length < 20) return void ($('#aie').textContent = '合言葉は20文字以上にしてください。');
    b.disabled = true; $('#aie').textContent = '確認しています'; const a = { url: u.origin, pass: p }, j = await call(a, '/test', { date: today() });
    if (!j.ok) { b.disabled = false; return void ($('#aie').textContent = j.msg || '接続先がAriaの中継ではありません。'); }
    if (change({ aria_ai: JSON.stringify(a) }, '接続しました。レポートでAIコメントを作れます', false)) render(); },
  aidel: () => { change({ aria_ai: null }, '接続を解除しました'); render(); },
  backup, csv: () => saveFile(`aria_${today()}.csv`, C.toCsv(records()), 'text/csv'), import: () => $('#file').click(),
  merge: () => restoreAll(false), replace: () => restoreAll(true),
  begin: () => { const n = C.int(raw($('#m0').value)); const D = Math.max(1, Math.floor(n / +$('#m0').dataset.days)); if (n > 0 && change({ aria_budget: String(D) }, null)) { location.hash = 'home'; persist(); render(true); } },
  usage: () => { const m = records(), k = Object.keys(m).sort(); copy(`Aria ${VERSION} 利用状況\n最初の記録 ${k[0] || 'なし'}\n記録した日数 ${k.length}\n支出の件数 ${k.reduce((s, x) => s + m[x].items.length, 0)}\n見送りの件数 ${skips().length}`); },
  check: d => { change({ [d.k]: get(d.k) === '1' ? '0' : '1' }, null); render(); },
  eradd: (d, b) => { const e = b.closest('details'); e.querySelector('.ers').insertAdjacentHTML('beforeend', eRow('', '', e.dataset.pa, e.dataset.pb)); },
  erdel: (d, b) => b.parentNode.remove(),
  ersave: (d, b) => { const e = b.closest('details'), x = e.dataset, a = [...e.querySelectorAll('.er')].map(r => { const i = r.querySelectorAll('input'), v = i[1].value.trim(); return { [x.f1]: i[0].value.trim(), [x.f2]: x.f2 === 'amount' ? Math.max(0, parseFloat(raw(v)) || 0) : v }; }).filter(o => o[x.f1]);
    const ch = { [x.ed]: JSON.stringify(a) };
    /* チェックは並び順で保存されるため、項目を変えたら今月分を付け替える */
    if (x.ed === 'aria_checklist') { const mk = `aria_check_${today().slice(0, 7)}_dyn`, on = list(x.ed).filter((c, i) => get(mk + i) === '1').map(c => c.main); for (let i = 0; i < Math.max(a.length, list(x.ed).length); i++) ch[mk + i] = a[i] && on.includes(a[i].main) ? '1' : null; }
    change(ch, '保存しました'); render(); },
  reset: () => dlg('<h2>すべて削除しますか？</h2><p>記録・見送り・予算・積立メモをこの端末から削除します。先にバックアップを保存してください。</p><button class="btn main" data-act="backup">バックアップを保存する</button><button class="btn warn" data-act="wipe">すべて削除する</button><button class="btn" data-act="closedlg">やめる</button>'),
  wipe: () => { const ch = {}; keys().forEach(k => { ch[k] = null; }); $('#dlg').close(); location.hash = 'home'; change(ch, 'すべて削除しました'); render(true); },
};
const raw = s => String(s).replace(/[０-９．]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xFEE0)).replace(/[,，¥￥\s]/g, '');
document.addEventListener('click', e => { const b = e.target.closest('[data-act]'); if (b && !b.disabled) acts[b.dataset.act](b.dataset, b);
  else if (e.target.id === 'dlg') e.target.close(); });
document.addEventListener('input', e => {
  const t = e.target;
  if (t.id === 'em') E.memo = t.value;
  else if (t.id === 'tw2') $('#twn2').textContent = count(t.value);
  else if (t.id === 'tw') { $('#twn').textContent = count(t.value); $('#twx').href = xUrl(t.value); }
  else if (t.dataset.input === 'search') { q = t.value; $('#logbody').innerHTML = logBody(); }
  else if (t.dataset.input === 'start') { const n = C.int(raw(t.value)), D = Math.floor(n / +t.dataset.days); $('#m1').textContent = n > 0 ? `1日あたり ${yen(D)}` : `今月は${t.dataset.days}日あります`; $('[data-act=begin]').disabled = D < 1; }
});
document.addEventListener('change', e => {
  const t = e.target;
  if (t.id === 'file') { if (t.files[0]) readFile(t.files[0]); t.value = ''; }
  else if (t.id === 'one') { const x = records()[dk]; if (x) { x.praise = t.value.trim(); if (change({ ['aria_' + dk]: pack(x) }, '保存しました')) render(); } }
  else if (t.id === 'ha') { change({ aria_hide_amount: t.checked ? '1' : '0' }, null); render(); }
  else if (t.id === 'ed') { if (C.parseYmd(t.value) && t.value <= today()) E.date = t.value; else t.value = E.date; paint(); }
  else if (t.dataset.set) {
    const k = t.dataset.set;
    if (k === 'aria_voice' || k === 'aria_tags') { const v = C.cleanSetting(k, t.value); change({ [k]: v }, '保存しました', false); if ($('#tw')) { $('#tw').value = postText(dk); $('#tw').dispatchEvent(new Event('input', { bubbles: true })); } return; }
    const s = raw(t.value), v = s === '' ? null : C.cleanSetting(k, s);
    if (v === null) { toast(k === 'aria_budget' ? '1円以上の数字を入力してください' : '0以上の数字を入力してください'); return render(); }
    const x = k === 'aria_budget' ? String(Math.max(1, Math.round(+v))) : v, ch = { [k]: x };
    /* 予算を持たない旧記録には、変更前の予算を書き込んで判定を固定する */
    if (k === 'aria_budget') { const m = records(), D = budget(); Object.values(m).forEach(r => { if (r.budget == null) ch['aria_' + r.dateKey] = JSON.stringify(C.recalc(r, D)); }); const r = m[today()]; if (r) { r.budget = +x; ch['aria_' + r.dateKey] = pack(r); } }
    change(ch, '変更しました'); render();
  }
});
document.addEventListener('keydown', e => { if (!$('#sheet').open || e.target.matches('input')) return; if (/^\d$/.test(e.key)) key(e.key); else if (e.key === 'Backspace') key('⌫'); });
addEventListener('hashchange', () => render(true));
/* 日付をまたいで開きっぱなしでも、戻ったときに今日へ更新する */
let shown = today();
const refresh = () => { if (document.hidden) return; if (shown !== today()) { shown = today(); ym = sel = null; if (!$('#sheet').open && !$('#dlg').open) render(); } };
document.addEventListener('visibilitychange', refresh); setInterval(refresh, 30000);
addEventListener('storage', () => { if (!$('#sheet').open && !$('#dlg').open) render(); });
if ('serviceWorker' in navigator && location.protocol === 'https:' || location.hostname === 'localhost') try { navigator.serviceWorker.register('sw.js').catch(() => {}); } catch (e) {}
render();
})();
