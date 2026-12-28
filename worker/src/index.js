/* Ariaの本人専用AIコメント中継。APIキーをブラウザへ出さないために置く。
   受け取るのは決まった項目だけで、自由な指示文は受け付けない（合言葉が漏れても汎用AIとしては使えない） */
const ORIGIN = 'https://naka170053.github.io';
const MODEL = 'claude-haiku-5-5';
const THEMES = ['先に貯蓄分を分けてから使う', '固定費の見直しは効果が続く', '生活費の備えを先に持つ', '投資は手数料の低さを確かめる', '積立は無理なく続く額にする', '買う前に少し待つ', '余ったお金の行き先を先に決める', '記録は責めるためでなく次を決めるために使う'];
const CATS = ['食費', '日用品', '衣服・美容', '交通費', '趣味・娯楽', '健康・医療', '通信', '子育て・教育', '交際費', '特別支出', 'その他'];

const SYSTEM = `あなたは家計アプリ「Aria」のコメント担当です。1日の家計データを読み、資産形成に役立つ短いコメントを日本語で書きます。
守ること:
- データにある事実だけに触れる。原因や気持ちを推測しない
- 数字は書かない（金額と点数はアプリが別に表示する）
- 個別の銘柄・商品・会社名を出さない。買う、売るを勧めない。利益や利回りを約束しない
- 著名人の言葉、研究、統計を引用しない。行動経済学の用語を使わない
- 説教や大げさな褒め言葉を避け、明日できる行動を1つだけ具体的に示す
- 過去のコメントと同じ内容や言い回しを繰り返さない
- 絵文字、ハッシュタグ、改行を使わない
出力はJSONだけ: {"short":"Xに載せる一文。45字以内","long":"レポート用の説明。150字以内"}`;

const num = (v, lo, hi) => { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : 0; };
const line = (v, n) => String(v == null ? '' : v).replace(/[\u0000-\u001f<>{}]/g, ' ').trim().slice(0, n);

export function clean(b) {
  if (!b || typeof b !== 'object' || !/^20\d\d-\d\d-\d\d$/.test(b.date)) return null;
  const M = 99999999;
  return {
    date: b.date, score: num(b.score, 0, 100), spent: num(b.spent, -M, M), budget: num(b.budget, 1, M), monthLeft: num(b.monthLeft, -M, M),
    daysLeft: num(b.daysLeft, 0, 31), streak: num(b.streak, 0, 3660), skipped: num(b.skipped, 0, M),
    cats: (Array.isArray(b.cats) ? b.cats : []).filter(c => c && CATS.includes(c.name)).slice(0, 5).map(c => ({ name: c.name, amt: num(c.amt, 0, M) })),
    recent: (Array.isArray(b.recent) ? b.recent : []).slice(0, 3).map(s => line(s, 80)).filter(Boolean),
  };
}
export function prompt(d) {
  const day = Math.floor(Date.parse(d.date) / 864e5);
  return `<data>
評点 ${d.score}/100
使ったお金 ${d.spent}円、1日の予算 ${d.budget}円（${d.spent <= d.budget ? '予算内' : '予算超過'}）
今日のカテゴリ ${d.cats.map(c => c.name + ' ' + c.amt + '円').join('、') || 'なし'}
買わずに見送った額 ${d.skipped}円
今月の残り ${d.monthLeft}円、翌日以降の残り日数 ${d.daysLeft}日
予算内の連続日数 ${d.streak}日
</data>
<past_comments>${d.recent.join(' / ') || 'なし'}</past_comments>
今日の切り口: ${THEMES[day % THEMES.length]}`;
}
/* AIの出力をそのまま信じず、数字や断定が混じったものは捨てる */
export function check(text) {
  let j; try { j = JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1)); } catch (e) { return null; }
  const c = v => typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : '';
  const s = c(j.short), l = c(j.long);
  if (!s || !l || s.length > 70 || l.length > 260) return null;
  if (/[0-9０-９#＃<>]|https?:|必ず(儲|増え|利益)|元本保証|確実に(儲|増え|利益)|バフェット|アインシュタイン/.test(s + l)) return null;
  return { short: s, long: l };
}
async function same(a, b) {
  const h = async s => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
  const [x, y] = await Promise.all([h(a), h(b)]); let d = 0; for (let i = 0; i < x.length; i++) d |= x[i] ^ y[i]; return d === 0;
}
export default {
  async fetch(req, env) {
    const head = { 'Access-Control-Allow-Origin': ORIGIN, 'Access-Control-Allow-Headers': 'content-type,x-aria-pass', 'Access-Control-Allow-Methods': 'POST', 'Vary': 'Origin', 'Cache-Control': 'no-store' };
    const out = (s, o) => new Response(JSON.stringify(o), { status: s, headers: { ...head, 'content-type': 'application/json; charset=utf-8' } });
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: head });
    if (req.method !== 'POST') return out(405, { error: 'method' });
    if (req.headers.get('origin') !== ORIGIN) return out(403, { error: 'origin' });
    if (!env.ANTHROPIC_API_KEY || !env.ARIA_PASS || env.ARIA_PASS.length < 20) return out(503, { error: 'setup' });
    if (!await same(req.headers.get('x-aria-pass') || '', env.ARIA_PASS)) return out(401, { error: 'pass' });
    const raw = await req.text(); if (raw.length > 4000) return out(413, { error: 'size' });
    let d; try { d = clean(JSON.parse(raw)); } catch (e) {}
    if (!d) return out(400, { error: 'data' });
    if (new URL(req.url).pathname === '/test') return out(200, { ok: true });
    for (let i = 0; i < 2; i++) {
      let r; try {
        r = await fetch('https://api.anthropic.com/v1/messages', { method: 'POST', signal: AbortSignal.timeout(25000),
          headers: { 'content-type': 'application/json', 'x-api-key': env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01' },
          body: JSON.stringify({ model: MODEL, max_tokens: 2000, system: SYSTEM, messages: [{ role: 'user', content: prompt(d) }] }) });
      } catch (e) { return out(504, { error: 'timeout' }); }
      if (!r.ok) { console.log('anthropic', r.status); return out(502, { error: r.status === 401 ? 'key' : r.status === 429 ? 'busy' : 'ai', status: r.status }); }
      const j = await r.json(), ok = check((j.content || []).filter(b => b.type === 'text').map(b => b.text).join(''));
      if (ok) return out(200, ok);
    }
    return out(502, { error: 'quality' });
  },
};
