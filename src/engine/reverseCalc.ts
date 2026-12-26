// ダメージ逆算エンジン
// 観測ダメージから相手のSP振り・性格の組み合わせを逆算する

import type { ChampionsData, PokemonBuild, BattleConditions, Move } from '../types';
import { calcDamage, displayHitCount, maxTotal, minTotal, resolveSide } from './damage';

export type Correction = 'up' | 'neutral' | 'down';

export interface ReverseEntry {
  statValue: number;      // 実数値
  spMin: number;          // この実数値になる最小SP
  spMax: number;          // この実数値になる最大SP
}

export interface ReverseGroup {
  correction: Correction; // 補正区分
  label: string;          // '補正あり (↑)' / '無補正' / '下降補正 (↓)'
  entries: ReverseEntry[];// 観測ダメージに一致した実数値の候補
}

export interface ReverseResult {
  statLabel: string;      // '防御(B)' or '特防(D)'
  groups: ReverseGroup[]; // ↑ / 無 / ↓ の3グループ
}

type StatKey = 'atk' | 'def' | 'spa' | 'spd';

const STAT_LABEL: Record<StatKey, string> = { atk: '攻撃(A)', def: '防御(B)', spa: '特攻(C)', spd: '特防(D)' };
const CORRECTIONS: { correction: Correction; label: string; mult: number }[] = [
  { correction: 'up', label: '補正あり (↑)', mult: 1.1 },
  { correction: 'neutral', label: '無補正', mult: 1.0 },
  { correction: 'down', label: '下降補正 (↓)', mult: 0.9 },
];

// 特殊技でも相手の防御で受ける技
export const HITS_DEFENSE = new Set(['Psyshock', 'Psystrike', 'Secret Sword']);

// 相手の SP(0〜32) と性格補正を総当たりし、観測ダメージが乱数の範囲に入る実数値を集める
function solve(
  data: ChampionsData, attacker: PokemonBuild, defender: PokemonBuild,
  move: Move, cond: BattleConditions, observedDamage: number,
  unknown: 'attacker' | 'defender', statKey: StatKey,
): ReverseResult | null {
  const known = resolveSide(data, unknown === 'attacker' ? defender : attacker);
  if (!known) return null;
  const target = unknown === 'attacker' ? attacker : defender;

  const groups: ReverseGroup[] = [];
  for (const { correction, label, mult } of CORRECTIONS) {
    const byStat = new Map<number, ReverseEntry>();
    for (let sp = 0; sp <= 32; sp++) {
      const side = resolveSide(data, {
        ...target,
        sp: { ...target.sp, [statKey]: sp },
        statMult: { ...target.statMult, [statKey]: mult },
      });
      if (!side) return null;
      const [atk, def] = unknown === 'attacker' ? [side, known] : [known, side];
      const { hitRolls } = calcDamage(atk, def, move, cond);
      const hits = hitRolls.slice(0, displayHitCount(move, atk.build.ability, hitRolls));
      if (observedDamage < minTotal(hits) || observedDamage > maxTotal(hits)) continue;
      const statValue = side.stats[statKey];
      const entry = byStat.get(statValue);
      if (entry) entry.spMax = sp;
      else byStat.set(statValue, { statValue, spMin: sp, spMax: sp });
    }
    groups.push({ correction, label, entries: [...byStat.values()].sort((a, b) => a.statValue - b.statValue) });
  }
  return { statLabel: STAT_LABEL[statKey], groups };
}

// 与えたダメージ（HP実数値での減少量）から、相手の耐久の振り方を逆算する
export function reverseCalcDefense(
  data: ChampionsData, attacker: PokemonBuild, defender: PokemonBuild,
  move: Move, cond: BattleConditions, observedDamage: number,
): ReverseResult | null {
  // イカサマは「相手の攻撃」と「相手の防御」の2変数に依存し逆算が成立しない
  if (move.name === 'Foul Play') return null;
  const statKey = move.category === 'Physical' || HITS_DEFENSE.has(move.name) ? 'def' : 'spd';
  return solve(data, attacker, defender, move, cond, observedDamage, 'defender', statKey);
}

// 受けたダメージから、相手の火力の振り方を逆算する
export function reverseCalcAttack(
  data: ChampionsData, attacker: PokemonBuild, defender: PokemonBuild,
  move: Move, cond: BattleConditions, observedDamage: number,
): ReverseResult | null {
  // イカサマは自分の攻撃に依存するため、相手の火力は逆算できない
  if (move.name === 'Foul Play') return null;
  // ボディプレスは相手の防御で殴ってくる
  const statKey = move.name === 'Body Press' ? 'def' : move.category === 'Physical' ? 'atk' : 'spa';
  return solve(data, attacker, defender, move, cond, observedDamage, 'attacker', statKey);
}
