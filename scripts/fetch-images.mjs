// アーティファクト版に埋め込む画像を集めて .artifact/images.json に書く。
//   node scripts/fetch-images.mjs
// 取得済みの画像は .artifact/cache に残し、次からは取り直さない。
import { mkdir, readFile, writeFile } from 'node:fs/promises';

const root = new URL('../', import.meta.url);
const cache = new URL('.artifact/cache/', root);
const champions = JSON.parse(await readFile(new URL('src/data/champions.json', root), 'utf8'));

const SPRITES = 'https://play.pokemonshowdown.com/sprites';
const ITEMS = 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items';
const slug = name => name.toLowerCase().replace(/['.]/g, '').replace(/\s+/g, '-');

const jobs = [
  ...champions.pokemon.map(p => ({
    kind: 'pokemon', key: p.sprite, urls: [`${SPRITES}/gen5/${p.sprite}.png`, `${SPRITES}/dex/${p.sprite}.png`],
  })),
  ...[...champions.items.map(i => i.name ?? i), 'Key Stone'].map(name => ({
    kind: 'items', key: name, urls: [`${ITEMS}/${name === 'Leek' ? 'stick' : slug(name)}.png`],
  })),
];

async function load({ kind, key, urls }) {
  const file = new URL(`${kind}-${slug(key)}.png`, cache);
  const cached = await readFile(file).catch(() => null);
  if (cached) return cached;
  for (const url of urls) {
    const res = await fetch(url);
    if (!res.ok) continue;
    const body = Buffer.from(await res.arrayBuffer());
    if (body.subarray(1, 4).toString() !== 'PNG') continue;
    await writeFile(file, body);
    return body;
  }
  return null;
}

await mkdir(cache, { recursive: true });
const images = { pokemon: {}, items: {} };
const missing = [];
const queue = [...jobs];
await Promise.all(Array.from({ length: 12 }, async () => {
  for (let job; (job = queue.shift());) {
    const body = await load(job);
    if (body) images[job.kind][job.key] = `data:image/png;base64,${body.toString('base64')}`;
    else missing.push(`${job.kind}: ${job.key}`);
  }
}));

const json = JSON.stringify(images);
await writeFile(new URL('.artifact/images.json', root), json);
console.log(`${jobs.length - missing.length}/${jobs.length} 件、${(json.length / 1e6).toFixed(1)} MB`);
if (missing.length) console.log(`画像なし:\n  ${missing.join('\n  ')}`);
