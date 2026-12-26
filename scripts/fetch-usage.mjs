// アーティファクト版に入れる技の採用率（シングル）を集めて .artifact/usage.json に書く。
//   node scripts/fetch-usage.mjs
// 出典: Pokemon Champions Battle Data（https://championsbattledata.com/api-rules/）
// 個人利用と出典の表示が条件で、データの再配布は禁止。取得したデータはコミットしない。
import { mkdir, readFile, writeFile } from 'node:fs/promises';

const API = 'https://championsbattledata.com/api';
const root = new URL('../', import.meta.url);
const out = new URL('.artifact/usage.json', root);
const champions = JSON.parse(await readFile(new URL('src/data/champions.json', root), 'utf8'));
const id = name => name.toLowerCase().replace(/[^a-z0-9]/g, '');

async function get(path) {
  for (let attempt = 1; ; attempt++) {
    const res = await fetch(`${API}/${path}`).catch(error => ({ ok: false, status: error.message }));
    if (res.ok) return res.json();
    if (attempt === 3) throw new Error(`${path}: ${res.status}`);
    await new Promise(resolve => setTimeout(resolve, attempt * 2000));
  }
}

const { dataVersion, generatedAt, rankings } = await get('rankings?format=Singles&limit=1000');
const previous = await readFile(out, 'utf8').then(JSON.parse, () => null);
if (previous?.dataVersion === dataVersion) {
  console.log(`採用率は最新です（${previous.date}）`);
  process.exit();
}

// 先方の Showdown ID と、こちらの画像ファイル名（Showdown 形式）を突き合わせる
const slugs = new Map(rankings.map(r => [id(r.showdownId), r.slug]));
const learnsets = new Map(champions.pokemon.map(p => [p.name, new Map(p.moves.map(m => [id(m), m]))]));
const moves = {};
const missing = [];
// 先方では別の姿の名前で登録されているもの、戦闘中に変わる姿（元の姿のデータを使う）
const ALIASES = { 'Aegislash Blade': 'aegislash', 'Palafin Hero': 'palafin' };
const startsWith = name => rankings.find(r => id(r.showdownId).startsWith(id(name)))?.slug;
const queue = champions.pokemon.filter(p => p.form !== 'Mega');
const total = queue.length;
await Promise.all(Array.from({ length: 4 }, async () => {
  for (let p; (p = queue.shift());) {
    const slug = slugs.get(id(p.sprite)) ?? slugs.get(id(p.name)) ?? ALIASES[p.name] ?? startsWith(p.name);
    const rows = slug ? (await get(`battle/Singles/${slug}`)).rows.filter(r => r.category === 'move') : [];
    const known = rows.flatMap(r => {
      const name = learnsets.get(p.name).get(id(r.name));
      if (!name) missing.push(`${p.name} の技 ${r.name}`);
      return name ? [[name, r.percentage_value]] : [];
    });
    if (known.length) moves[p.name] = Object.fromEntries(known);
    else missing.push(p.name);
  }
}));

await mkdir(new URL('.artifact/', root), { recursive: true });
await writeFile(out, JSON.stringify({ date: generatedAt.slice(0, 10), dataVersion, moves }));
console.log(`${Object.keys(moves).length}/${total} 体の採用率（${generatedAt.slice(0, 10)}）`);
if (missing.length) console.log(`データなし:\n  ${missing.join('\n  ')}`);
