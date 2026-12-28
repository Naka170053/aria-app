// 実行: node --test "tests/*.test.js"
const test = require('node:test'), A = require('node:assert'), C = require('../core.js');
const rec = (k, amt, budget, inc = 0) => C.recalc(C.normalize({ dateKey: k, items: amt ? [{ cat: '外食', big: '🍚 食費', sub: '外食', amt }] : [], income: inc, budget }), budget || 3000);
const map = (...a) => Object.fromEntries(a.map(r => [r.dateKey, r]));
test('月初は1日予算どおり', () => { const a = C.allowance({}, '2026-12-01', 3000); A.equal(a.left, 3000); A.equal(a.tomorrow, 3100); });
test('余りは残り日数で割って上乗せ', () => { const a = C.allowance(map(rec('2026-12-01', 0, 3000)), '2026-12-02', 3000); A.equal(a.left, 3100); });
test('買う前チェック: 明日以降が下がる', () => { const a = C.allowance({}, '2026-12-01', 3000, 9000); A.equal(a.left, -6000); A.equal(a.tomorrow, 2800); });
test('未入力日は残額を増やさない', () => { const a = C.allowance(map(rec('2026-12-01', 3000, 3000)), '2026-12-10', 3000); A.equal(a.left, 3000); A.equal(a.missing.length, 8); });
test('今日いくら使っても 月の総額は一致', () => { for (let x = 0; x < 9000; x += 777) { const a = C.allowance(map(rec('2026-12-01', 1234, 3000)), '2026-12-05', 3000, x); A.equal(a.monthLeft, 3000 * 27 + 1766 - x); } });
test('月末は明日なし', () => A.equal(C.allowance({}, '2026-12-31', 3000).tomorrow, null));
test('うるう年', () => { A.equal(C.dim(2028, 1), 29); A.equal(C.parseYmd('2027-02-29'), null); });
test('連続日数: 今日が未入力でも途切れない', () => { const m = map(rec('2026-12-30', 0, 3000), rec('2026-12-31', 100, 3000)); A.equal(C.streak(m, '2027-01-01', 3000), 2); m['2026-12-31'] = rec('2026-12-31', 9999, 3000); A.equal(C.streak(m, '2027-01-01', 3000), 0); });
test('予算を変えても過去の判定は変わらない', () => A.equal(C.streak(map(rec('2026-12-31', 2500, 3000)), '2026-12-31', 1000), 1));
test('見込みは5日分から', () => { const m = map(...[1, 2, 3, 4].map(i => rec('2026-12-0' + i, 1000, 3000))); A.equal(C.forecast(m, '2026-12-05', 3000), null); m['2026-12-05'] = rec('2026-12-05', 1000, 3000); A.equal(C.forecast(m, '2026-12-05', 3000).amount, 31000); });
test('異常値の正規化', () => { const r = C.normalize({ dateKey: '2026-12-01', items: [{ cat: 'x', amt: 'abc' }, { cat: 'y', amt: -5 }, { cat: 'z', amt: '1200' }, null], income: 'NaN' }); A.equal(r.items.length, 1); A.equal(r.items[0].amt, 1200); A.equal(r.income, 0); A.equal(C.normalize({ dateKey: '2026-13-01' }), null); A.equal(C.normalize({ dateKey: 'x"><img>' }), null); });
test('旧記録: 未知の項目を残し、内訳なしの金額も失わない', () => { const r = C.normalize({ dateKey: '2026-04-10', total: 1800, items: [], tweet1: 'a', investDone: 2 }); A.equal(r.tweet1, 'a'); A.equal(r.investDone, 2); A.equal(C.netOf(r), 1800); });
test('旧カテゴリの推定', () => { A.equal(C.bigOf({ cat: '外食' }), '🍚 食費'); A.equal(C.bigOf({ cat: '謎' }), C.OTHER); });
test('v5のバックアップを読む', () => { const b = C.parseBackup(JSON.stringify({ version: 2, records: [{ dateKey: '2026-04-10', items: [], net: 0 }, { dateKey: 'bad' }] })); A.equal(Object.keys(b.records).length, 1); A.equal(b.bad, 1); });
test('壊れたバックアップを拒否', () => { A.throws(() => C.parseBackup('{')); A.throws(() => C.parseBackup('{}')); A.throws(() => C.parseBackup('null')); });
test('設定は許可した項目だけ', () => { const b = C.parseBackup(JSON.stringify({ records: [], settings: { aria_budget: '4000', evil: '1', aria_age: 'x', aria_monthly: '2.5' } })); A.deepEqual(b.settings, { aria_budget: '4000', aria_monthly: '2.5' }); });
test('CSVの数式を無害化', () => { const r = rec('2026-12-01', 100, 3000); r.items[0].memo = '=1+1"'; const c = C.toCsv(map(r)); A.ok(c.includes(`"'=1+1"""`)); });
test('積立0でも計算できる', () => { A.equal(C.fireMonths(100, 0, 5000, .02), null); A.equal(C.fireMonths(5000, 0, 5000, .02), 0); A.equal(C.after(0, 1, 0, 1), 12); });
test('Xの文字数', () => { A.equal(C.xLen('abc'), 3); A.equal(C.xLen('あい'), 4); });
test('評点: 満点・超過・範囲', () => {
  const m = map(...[1, 2, 3, 4, 5].map(i => rec('2026-12-0' + i, 0, 3000))); m['2026-12-05'].praise = 'x';
  A.equal(C.score(m, '2026-12-05', 3000).total, 100);
  A.equal(C.score(map(rec('2026-12-01', 3000, 3000)), '2026-12-01', 3000).total, 40 + 25 + 2);
  A.equal(C.score(map(rec('2026-12-01', 99999, 3000)), '2026-12-01', 3000).total, 2);
  let p = 101; for (let x = 0; x < 20000; x += 500) { const s = C.score(map(rec('2026-12-01', x, 3000)), '2026-12-01', 3000).total; A.ok(s <= p && s >= 0 && Number.isInteger(s)); p = s; }
});
test('余剰: 臨時収入と未入力の日を除く', () => {
  const m = map(rec('2026-12-24', 9600, 3000), rec('2026-12-25', 2000, 3000, 3500), rec('2026-12-26', 2100, 3000), rec('2026-12-27', 2500, 3000, 3500));
  const s = C.surplus(m, 2026, 11, 3000, 27); A.equal(s.amount, -4200); A.equal(s.days, 4); A.equal(s.income, 7000);
});
test('精算の記録を検査', () => { A.deepEqual(C.cleanMoves({ '2026-12': { amt: '15000', dest: '備え' }, '2026-13': { amt: 1 }, '2026-11': { amt: -5 }, '2026-10': { amt: 5, dest: 'x' } }), { '2026-12': { amt: 15000, dest: '備え' }, '2026-10': { amt: 5, dest: '赤字の圧縮' } }); });
