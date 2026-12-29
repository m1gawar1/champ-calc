// ランクバトル（シングル）での技と持ち物の採用率。アーティファクト版にだけ入っている。
import usage from 'virtual:usage';
import type { ChampionsData, PokemonBuild } from './types';
import type { SelectItem } from './components/SelectModal';
import { resolveItem } from './engine/competitive';

export const USAGE_DATE = usage.date;

// 0〜100。データにない技は undefined（上位10個ほどしか公開されていない）
export function moveUsage(rosterName: string, move: string): number | undefined {
  return usage.pokemon[rosterName]?.moves[move];
}

export const itemRates = (rosterName: string): Record<string, number> => usage.pokemon[rosterName]?.items ?? {};

// 持ち物の選択肢に採用率を付け、一覧にない採用例（メガストーンやダメージに関係しない道具）を足す
export function withItemUsage(items: SelectItem[], rosterName: string): SelectItem[] {
  const rates = usage.pokemon[rosterName]?.items ?? {};
  const listed = new Set(items.map(i => i.value));
  const extra = Object.keys(rates).filter(en => !listed.has(en)).map(en => ({ value: en, ...resolveItem(en) }));
  return [...items, ...extra].map(i => ({ ...i, usage: rates[i.value] }));
}

// ダメ計の技4枠の初期値。登録した技があればそれを、なければ採用率の高い攻撃技を入れる
export function initialMoves(data: ChampionsData, build: PokemonBuild): string[] {
  const own = (build.moves ?? []).filter(Boolean);
  const popular = () => Object.entries(usage.pokemon[build.rosterName]?.moves ?? {})
    .sort((a, b) => b[1] - a[1])
    .map(([name]) => name)
    .filter(name => data.moves.some(m => m.name === name && m.category !== 'Status'));
  return [...(own.length ? own : popular()), '', '', '', ''].slice(0, 4);
}
