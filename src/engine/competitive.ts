// 持ち物・特性の選択リスト
import { getItemSpriteUrl } from '../sprites';
import champions from '../data/champions.json';
import itemsJa from '../data/items-ja.json';

const ITEMS_JA = itemsJa as Record<string, string>;

export interface CompetitiveItem {
  en: string;
  ja: string;
  note?: string; // 効果メモ（UI表示用）
}

// ── 持ち物カテゴリ定義（パーティ編集モーダルのフィルタ用） ──
export const ITEM_CATEGORIES: { key: string; label: string }[] = [
  { key: 'stat',     label: '能力' },
  { key: 'power',    label: '威力' },
  { key: 'defense',  label: '防御' },
  { key: 'recovery', label: '回復' },
  { key: 'extend',   label: '効果延長' },
  { key: 'berry',    label: 'きのみ' },
  { key: 'other',    label: 'その他' },
];

// タイプ半減きのみ18種
const RESIST_BERRIES = new Set([
  'Passho Berry', 'Payapa Berry', 'Occa Berry', 'Kasib Berry', 'Shuca Berry',
  'Wacan Berry', 'Tanga Berry', 'Babiri Berry', 'Colbur Berry', 'Kebia Berry',
  'Haban Berry', 'Chilan Berry', 'Charti Berry', 'Yache Berry', 'Chople Berry',
  'Coba Berry', 'Rindo Berry', 'Roseli Berry',
]);

// HP・状態回復きのみ
const RECOVERY_BERRIES = new Set([
  'Sitrus Berry', 'Oran Berry', 'Chesto Berry', 'Persim Berry', 'Cheri Berry',
  'Rawst Berry', 'Pecha Berry', 'Lum Berry', 'Leppa Berry', 'Aspear Berry',
]);

// 全きのみ
const ALL_BERRIES = new Set([...RESIST_BERRIES, ...RECOVERY_BERRIES]);

// カテゴリ別アイテムセット定義
const STAT_ITEMS   = new Set([
  'White Herb', 'Choice Scarf', 'Choice Band', 'Choice Specs', 'Light Ball', 'Mirror Herb', 'Weakness Policy',
  'Adrenaline Orb', 'Electric Seed', 'Grassy Seed', 'Misty Seed', 'Psychic Seed',
]);
const POWER_ITEMS  = new Set([
  'Muscle Band', 'Wise Glasses', 'Expert Belt', 'Life Orb', 'Metronome',
  'Charcoal', 'Mystic Water', 'Magnet', 'Miracle Seed', 'Never-Melt Ice',
  'Black Belt', 'Poison Barb', 'Soft Sand', 'Sharp Beak', 'Twisted Spoon',
  'Silver Powder', 'Hard Stone', 'Spell Tag', 'Dragon Fang', 'Black Glasses',
  'Metal Coat', 'Silk Scarf', 'Fairy Feather', 'Normal Gem',
]);
const DEFENSE_ITEMS = new Set(['Focus Band', 'Focus Sash', 'Assault Vest', 'Rocky Helmet', 'Air Balloon']);
const RECOVERY_ITEMS = new Set(['Mental Herb', 'Leftovers', 'Shell Bell', 'Big Root']);
const EXTEND_ITEMS  = new Set(['Light Clay', 'Heat Rock', 'Icy Rock', 'Smooth Rock', 'Damp Rock', 'Terrain Extender']);
const OTHER_ITEMS   = new Set([
  'Bright Powder', "Quick Claw", "King's Rock", 'Scope Lens',
  'Wide Lens', 'Zoom Lens', 'Iron Ball', 'Shed Shell', 'Leek', 'Binding Band',
  'Eject Button', 'Red Card', 'Flame Orb', 'Toxic Orb',
]);

/**
 * 英語名からカテゴリキー配列を返す。
 * きのみは複数カテゴリに重複所属（例: 半減きのみ → defense + berry）。
 * ITEM_CATEGORIES の順で返す。
 */
function itemCategories(en: string): string[] {
  const result: string[] = [];
  if (STAT_ITEMS.has(en))                       result.push('stat');
  if (POWER_ITEMS.has(en))                      result.push('power');
  if (DEFENSE_ITEMS.has(en) || RESIST_BERRIES.has(en)) result.push('defense');
  if (RECOVERY_ITEMS.has(en) || RECOVERY_BERRIES.has(en)) result.push('recovery');
  if (EXTEND_ITEMS.has(en))                     result.push('extend');
  if (ALL_BERRIES.has(en))                      result.push('berry');
  if (OTHER_ITEMS.has(en))                      result.push('other');
  return result;
}

// ダメ計で選ぶ持ち物（ダメージに影響するものだけ）。
// タイプ強化18種・半減きのみ18種は1つに集約し、技のタイプに合うものとして計算する。
export const COMPETITIVE_ITEMS: CompetitiveItem[] = [
  { en: 'No Item',      ja: 'なし' },
  { en: 'Choice Band',  ja: 'こだわりハチマキ',   note: '攻撃×1.5' },
  { en: 'Choice Specs', ja: 'こだわりメガネ',     note: '特攻×1.5' },
  { en: 'Life Orb',     ja: 'いのちのたま',       note: '全技×1.3' },
  { en: 'TypeBoost',    ja: 'タイプ強化アイテム', note: '同じタイプの技×1.2' },
  { en: 'Expert Belt',  ja: 'たつじんのおび',     note: '効果抜群×1.2' },
  { en: 'Muscle Band',  ja: 'ちからのハチマキ',   note: '物理技×1.1' },
  { en: 'Wise Glasses', ja: 'ものしりメガネ',     note: '特殊技×1.1' },
  { en: 'Normal Gem',   ja: 'ノーマルジュエル',   note: 'ノーマル技×1.3・1回' },
  { en: 'Light Ball',   ja: 'でんきだま',         note: 'ピカチュウの攻撃・特攻×2' },
  { en: 'Assault Vest', ja: 'とつげきチョッキ',   note: '特防×1.5' },
  { en: 'ResistBerry',  ja: '半減きのみ',         note: '該当タイプ×0.5' },
  { en: 'Air Balloon',  ja: 'ふうせん',           note: 'じめん技無効' },
  { en: 'Iron Ball',    ja: 'くろいてっきゅう',   note: 'じめん技が当たる' },
];

// 現行レギュレーションで使える持ち物（メガストーンを除く）
const CHAMPIONS_ITEMS: CompetitiveItem[] = champions.items
  .map(en => ({ en, ja: ITEMS_JA[en] ?? en }))
  .sort((a, b) => a.ja.localeCompare(b.ja, 'ja'));

// UIで特性選択リストを生成（ポケモンの持てる特性）
// 日本語名は i18n の ABILITY_JA（ability-ja.json）を使う
import { ABILITY_JA } from '../i18n';
export { ABILITY_JA };

export function getAbilityItems(pokemonAbilities: Record<string, string>): { label: string; value: string }[] {
  const items: { label: string; value: string }[] = [{ label: 'なし', value: '' }];
  for (const [, abilityEn] of Object.entries(pokemonAbilities)) {
    if (abilityEn && !items.some(i => i.value === abilityEn)) {
      items.push({ label: ABILITY_JA[abilityEn] ?? abilityEn, value: abilityEn });
    }
  }
  return items;
}

// UIで持ち物選択リストを生成（ダメ計用・ダメージ系のみ）
export function getItemItems(): { label: string; value: string; icon: string }[] {
  return COMPETITIVE_ITEMS.map(item => {
    const value = item.en === 'No Item' ? '' : item.en;
    return {
      value,
      label: item.ja + (item.note ? ` (${item.note})` : ''),
      icon: getItemSpriteUrl(value),
    };
  });
}

// 英名 → 表示用 { label, icon }（集約アイテム・通常の持ち物・メガストーン）
export function resolveItem(en: string): { label: string; icon: string } {
  if (!en) return { label: 'なし', icon: '' };
  const hit = COMPETITIVE_ITEMS.find(i => i.en === en);
  const label = hit ? hit.ja + (hit.note ? ` (${hit.note})` : '') : ITEMS_JA[en] ?? en;
  return { label, icon: getItemSpriteUrl(en) };
}

// パーティ/ボックス編集用の全持ち物リスト（名前のみ・管理用）。
// 現行レギュレーションで使える道具を「なし」付きで返す。
// categories はカテゴリフィルタ用（SelectModal の categoryOptions と対応）。
export function getAllItemItems(): { label: string; value: string; icon: string; categories: string[] }[] {
  const out: { label: string; value: string; icon: string; categories: string[] }[] = [
    // 「なし」はカテゴリなし
    { value: '', label: 'なし', icon: '', categories: [] },
  ];
  for (const item of CHAMPIONS_ITEMS) {
    out.push({
      value: item.en,
      label: item.ja,
      icon: getItemSpriteUrl(item.en),
      categories: itemCategories(item.en),
    });
  }
  return out;
}
