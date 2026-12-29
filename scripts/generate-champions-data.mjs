// ポケモンチャンピオンズの現行レギュレーションのデータを生成する。
//
//   git clone --depth 1 https://github.com/smogon/pokemon-showdown <dir>
//   node scripts/generate-champions-data.mjs <dir> "M-D"
//
// Showdown の data/mods/champions は現行レギュレーションの内容に保たれているので、
// レギュレーションが変わったら clone し直して実行するだけで更新できる。
// 出力: src/data/champions.json / items-ja.json と、*-ja.json への不足分の追記
import { readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readTable, mergeMod } from './lib/readShowdownTable.mjs';
import { MEGA_STONE_JA, FORM_JA, ABILITY_JA_EXTRA } from './lib/championsNames.mjs';

const [showdownDir, regulation] = process.argv.slice(2);
if (!showdownDir || !regulation) {
  console.error('使い方: node scripts/generate-champions-data.mjs <pokemon-showdown のパス> <レギュレーション名>');
  process.exit(1);
}
const OUT = join(dirname(fileURLToPath(import.meta.url)), '../src/data');
const table = p => readTable(join(showdownDir, 'data', p));
const modded = f => mergeMod(table(f), table(`mods/champions/${f}`));
const legal = x => !x.isNonstandard;

const pokedex = table('pokedex.ts');
const formats = modded('formats-data.ts');
const learnsetTable = table('mods/champions/learnsets.ts');
const moveTable = modded('moves.ts');
const itemTable = modded('items.ts');
const natureTable = table('natures.ts');
const toId = s => s.toLowerCase().replace(/[^a-z0-9]/g, '');

// ── ポケモン ──
const REGION = { Alola: 'Alolan', Galar: 'Galarian', Hisui: 'Hisuian' };
// 能力も特性も元の姿と同じ、または計算に影響しない見た目違い
const SKIP = new Set([
  'castformsunny', 'castformrainy', 'castformsnowy',
  'squawkabillyblue', 'squawkabillywhite',
  'tatsugiridroopy', 'tatsugiristretchy', 'tatsugiridroopymega', 'tatsugiristretchymega',
]);
// 保存済みデータとの互換のため、アプリ内の名前は従来の規則（Mega X / Alolan X / Heat Rotom）を保つ
const NAME_OVERRIDES = {
  floetteeternal: 'Floette',
  meowsticmmega: 'Mega Meowstic',
  meowsticfmega: 'Mega Meowstic F',
  tatsugiricurlymega: 'Mega Tatsugiri',
  taurospaldeacombat: 'Paldean Tauros',
  taurospaldeablaze: 'Paldean Tauros Blaze',
  taurospaldeaaqua: 'Paldean Tauros Aqua',
};
// メガシンカ前の姿（指定が無ければ baseSpecies）
const MEGA_BASE = { floettemega: 'floetteeternal', meowsticfmega: 'meowsticf' };

function appName(id) {
  if (NAME_OVERRIDES[id]) return NAME_OVERRIDES[id];
  const s = pokedex[id];
  if (!s.forme) return s.name;
  const mega = s.forme.match(/^Mega(?:-([XYZ]))?$/);
  if (mega) return `Mega ${s.baseSpecies}${mega[1] ? ` ${mega[1]}` : ''}`;
  if (REGION[s.forme]) return `${REGION[s.forme]} ${s.baseSpecies}`;
  if (s.baseSpecies === 'Rotom') return `${s.forme} Rotom`;
  return `${s.baseSpecies} ${s.forme.replace(/-/g, ' ')}`;
}

// 使用可能リストに単独では載らないフォーム。元の姿が使えるときに足す
const EXTRA_FORMS = { aegislash: 'aegislashblade', palafin: 'palafinhero', meowstic: 'meowsticf' };
const speciesIds = Object.keys(pokedex).filter(id =>
  formats[id] && legal(formats[id]) && formats[id].tier !== 'Illegal' && !SKIP.has(id));
for (const [base, form] of Object.entries(EXTRA_FORMS)) {
  if (speciesIds.includes(base) && !speciesIds.includes(form)) speciesIds.push(form);
}

function learnsetOf(id) {
  const s = pokedex[id];
  const own = learnsetTable[id]?.learnset;
  if (own) return Object.keys(own);
  const base = MEGA_BASE[id] ?? toId(s.baseSpecies ?? '');
  return base && base !== id ? learnsetOf(base) : null;
}

const pokemon = speciesIds.map(id => {
  const s = pokedex[id];
  const isMega = /^(?:\w+-)?Mega/.test(s.forme ?? '');
  const learnset = learnsetOf(id);
  if (!learnset) throw new Error(`覚える技が見つかりません: ${id}`);
  const [baseSlug, formeSlug] = [toId(s.baseSpecies ?? s.name), toId(s.forme ?? '')];
  return {
    name: appName(id),
    showdownName: s.name,
    dexNumber: s.num,
    form: isMega ? 'Mega' : REGION[s.forme] || s.forme?.startsWith('Paldea') ? 'Regional' : 'Base',
    ...(isMega && { megaOf: appName(MEGA_BASE[id] ?? toId(s.baseSpecies)), megaStone: s.requiredItem }),
    sprite: formeSlug ? `${baseSlug}-${formeSlug}` : baseSlug,
    types: s.types,
    abilities: s.abilities,
    stats: s.baseStats,
    moves: learnset.map(m => moveTable[m].name).sort(),
  };
}).sort((a, b) => a.dexNumber - b.dexNumber);

const names = new Set(pokemon.map(p => p.name));
if (names.size !== pokemon.length) throw new Error('ポケモンの名前が重複しています');
for (const p of pokemon) {
  if (p.megaOf && !names.has(p.megaOf)) throw new Error(`メガシンカ前の姿がありません: ${p.name}`);
}

// ── 技（使用可能なポケモンの誰かが覚えるもの） ──
const learnable = new Set(pokemon.flatMap(p => p.moves));
const moves = Object.values(moveTable).filter(m => learnable.has(m.name)).map(m => ({
  name: m.name,
  type: m.type,
  category: m.category,
  power: m.basePower,
  accuracy: m.accuracy === true ? null : m.accuracy,
  pp: Math.min(m.pp, 20), // チャンピオンズの上限
  priority: m.priority,
  ...(m.multihit && { multihit: [m.multihit].flat().length === 2 ? m.multihit : [m.multihit, m.multihit] }),
})).sort((a, b) => a.name.localeCompare(b.name));

// ── 持ち物 ──
const itemIds = Object.keys(itemTable).filter(id => legal(itemTable[id]));
const megaStones = new Set(pokemon.map(p => p.megaStone).filter(Boolean));
const items = itemIds.map(id => itemTable[id].name).filter(n => !megaStones.has(n)).sort();

const STAT = { atk: 'attack', def: 'defense', spa: 'sp_attack', spd: 'sp_defense', spe: 'speed' };
const natures = Object.values(natureTable).map(n => ({
  name: n.name, increasedStat: STAT[n.plus] ?? null, decreasedStat: STAT[n.minus] ?? null,
}));

const git = (...args) => execFileSync('git', ['-C', showdownDir, ...args], { encoding: 'utf8' }).trim();
const source = { repo: 'smogon/pokemon-showdown', commit: git('rev-parse', 'HEAD'), date: git('log', '-1', '--format=%cs') };

// 1件1行で書き出す（更新時の差分を読みやすくするため）
const rows = list => `[\n${list.map(x => JSON.stringify(x)).join(',\n')}\n]`;
writeFileSync(join(OUT, 'champions.json'), `{
"regulation": ${JSON.stringify(regulation)},
"source": ${JSON.stringify(source)},
"pokemon": ${rows(pokemon)},
"moves": ${rows(moves)},
"items": ${JSON.stringify(items)},
"natures": ${rows(natures)}
}\n`);

// ── 日本語名 ──
const missing = [];
function updateJa(file, needed, official, extra = {}) {
  const path = join(OUT, file);
  let current = {};
  try { current = JSON.parse(readFileSync(path, 'utf8')); } catch { /* 新規作成 */ }
  for (const name of needed) {
    const ja = extra[name] ?? official[toId(name)]?.name ?? current[name];
    if (ja) current[name] = ja; else missing.push(`${file}: ${name}`);
  }
  writeFileSync(path, JSON.stringify(current, null, 2) + '\n');
}
const jaTable = f => table(`text/ja/${f}`);
updateJa('moves-ja.json', moves.map(m => m.name), jaTable('moves.ts'));
updateJa('ability-ja.json', new Set(pokemon.flatMap(p => Object.values(p.abilities))), jaTable('abilities.ts'), ABILITY_JA_EXTRA);
updateJa('items-ja.json', [...items, ...megaStones], jaTable('items.ts'), MEGA_STONE_JA);
// メガシンカ・リージョンフォーム・ロトムは i18n.ts が元の名前から組み立てる
const plain = pokemon.filter(p => FORM_JA[p.name] || !(p.megaOf || p.form === 'Regional' || p.name.endsWith(' Rotom')));
updateJa('pokemon-ja.json', plain.map(p => p.name), jaTable('pokedex.ts'), FORM_JA);

console.log(`${regulation}: ポケモン ${pokemon.length}（うちメガ ${megaStones.size}種の石）/ 技 ${moves.length} / 持ち物 ${items.length}`);
if (missing.length) {
  console.error(`日本語名がありません。scripts/lib/championsNames.mjs に追加してください:\n${missing.join('\n')}`);
  process.exit(1);
}
