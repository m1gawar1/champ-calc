// ポケモンと持ち物の画像。ふだんは配信元のURLを使い、外部に接続できないアーティファクト版では
// ビルド時に埋め込んだ画像（vite.config.ts の embeddedImages）を使う。
import embedded from 'virtual:embedded-images';
import champions from './data/champions.json';

const SHOWDOWN = 'https://play.pokemonshowdown.com/sprites/gen5';
const POKEAPI  = 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon';

const SPRITE_FILE = new Map(champions.pokemon.map(p => [p.name, p.sprite]));

// ポケモンのスプライト。name はロスター名・メガフォーム名のどちらでもよい
export function getSpriteUrl(name: string): string {
  const file = SPRITE_FILE.get(name);
  if (!file) return '';
  return embedded.pokemon[file] ?? `${SHOWDOWN}/${file}.png`;
}

// 読み込めなかったときの代わり（図鑑番号ベース）
export function getFallbackSpriteUrl(dexNumber: number): string {
  return `${POKEAPI}/${dexNumber}.png`;
}

// 持ち物アイコン（PokeAPI item スプライト）。英語名 → スラッグ変換。
// 集約アイテム（TypeBoost/ResistBerry）や「なし」は実物が無いので '' を返す。
// 一部（heavy-duty-boots 等）は404のため、表示側は onError でアイコンを隠すこと。
const POKEAPI_ITEMS = 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items';
// PokeAPI に無い道具アイコンの個別差し替え（読み込み失敗時は表示側で自動非表示）
const ITEM_ICON_OVERRIDES: Record<string, string> = {
  'Fairy Feather': 'https://www.serebii.net/itemdex/sprites/fairyfeather.png',
};
export function getItemSpriteUrl(en: string): string {
  if (!en || en === 'TypeBoost' || en === 'ResistBerry') return '';
  if (embedded.items[en]) return embedded.items[en];
  if (ITEM_ICON_OVERRIDES[en]) return ITEM_ICON_OVERRIDES[en];
  const slug = en.toLowerCase().replace(/['.]/g, '').replace(/\s+/g, '-');
  return `${POKEAPI_ITEMS}/${slug}.png`;
}

// キーストーン（メガシンカ共通の目印アイコン）。ポケモン非依存なので独自メガにも使える。
export const KEY_STONE_ICON = embedded.items['Key Stone'] ?? `${POKEAPI_ITEMS}/key-stone.png`;
