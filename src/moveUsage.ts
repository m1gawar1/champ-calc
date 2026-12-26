// ランクバトル（シングル）での技の採用率。アーティファクト版にだけ入っている。
import usage from 'virtual:move-usage';

export const USAGE_DATE = usage.date;

// 0〜100。データにない技は undefined（上位10個ほどしか公開されていない）
export function moveUsage(rosterName: string, move: string): number | undefined {
  return usage.moves[rosterName]?.[move];
}
