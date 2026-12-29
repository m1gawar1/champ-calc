// メガシンカ → 対応メガストーン（英名=スプライト/キー用、日本語名=表示用）。
// キーはロスターのメガフォーム名（例: "Mega Charizard X"）。
import champions from './champions.json';
import itemsJa from './items-ja.json';

export interface MegaStone { en: string; ja: string }

const ITEMS_JA = itemsJa as Record<string, string>;

export const MEGA_STONES: Record<string, MegaStone> = Object.fromEntries(
  (champions.pokemon as { name: string; megaStone?: string }[])
    .filter(p => p.megaStone)
    .map(p => [p.name, { en: p.megaStone!, ja: ITEMS_JA[p.megaStone!] ?? p.megaStone! }]),
);

// メガフォーム名から対応ストーンを取得（無ければ null）
export function getMegaStone(formName: string): MegaStone | null {
  return MEGA_STONES[formName] ?? null;
}

// メガフォーム名から表示用ラベルを取得
export function getMegaStoneLabel(formName: string): MegaStone {
  return MEGA_STONES[formName] ?? { en: '', ja: 'メガストーン' };
}
