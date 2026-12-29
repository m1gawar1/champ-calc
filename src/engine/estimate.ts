// 逆算: 受けた・与えたダメージから、相手の振り方・持ち物・特性を絞る
import type { BattleConditions, ChampionsData, Move, PokemonBuild, SpAlloc } from '../types';
import { calcDamage, displayHitCount, maxTotal, minTotal, resolveSide } from './damage';

// 特殊技でも相手の防御で受ける技
export const HITS_DEFENSE = new Set(['Psyshock', 'Psystrike', 'Secret Sword']);

export type EstimateStat = 'atk' | 'def' | 'spa' | 'spd';
export const STAT_LETTER: Record<EstimateStat, string> = { atk: 'A', def: 'B', spa: 'C', spd: 'D' };

// 画面に出ているHPの変化。自分は実数値、相手は％で見える
export interface Observation { unit: 'hp' | 'pct'; before: number; after: number }

export interface Fit { label: string; sp: Partial<SpAlloc>; stat: EstimateStat; mult: number }
export interface Candidate {
  ability: string;      // '' = ダメージに関わる特性なし
  item: string;         // '' = ダメージに関わる持ち物なし
  rate: number | null;  // その持ち物の採用率
  fits: Fit[];
  common: boolean;      // 特化や無振りなど、よくある振り方で説明できる
  detail: string;       // 当てはまるSPの範囲
}
export type EstimateResult =
  | { kind: 'fit'; stat: EstimateStat; candidates: Candidate[] }
  | { kind: 'none'; stat: EstimateStat; tooBig: boolean };

const MULTS = [{ mult: 1.1, label: '補正↑' }, { mult: 1, label: '補正なし' }, { mult: 0.9, label: '補正↓' }];

// 相手の側（攻めているか受けているか）で変わる、調べる能力。イカサマのように相手の振り方が2つ絡む技は null
export function estimatedStat(move: Move, target: 'attacker' | 'defender'): EstimateStat | null {
  if (move.name === 'Foul Play') return null;
  if (target === 'defender') return move.category === 'Physical' || HITS_DEFENSE.has(move.name) ? 'def' : 'spd';
  if (move.name === 'Body Press') return 'def';
  return move.category === 'Physical' ? 'atk' : 'spa';
}

// 減ったHPがその数字に見えるか。％は端数の丸め方がわからないので、前後それぞれ1％の幅を見る
function matches(o: Observation, damage: number, maxHp: number): boolean {
  if (o.unit === 'hp') return o.after <= 0 ? damage >= o.before : damage === o.before - o.after;
  const lost = damage / maxHp * 100;
  if (o.after <= 0) return lost > o.before - 1;
  return Math.abs(lost - (o.before - o.after)) < (o.before >= 100 ? 1 : 2);
}

export function estimate({ data, attacker, defender, move, cond, target, observation, itemRates, hits }: {
  data: ChampionsData; attacker: PokemonBuild; defender: PokemonBuild; move: Move; cond: BattleConditions;
  target: 'attacker' | 'defender'; observation: Observation;
  itemRates: Record<string, number>; // 相手の持ち物の採用率
  hits?: number;                     // 連続技が当たった回数
}): EstimateResult | null {
  const stat = estimatedStat(move, target);
  const known = resolveSide(data, target === 'attacker' ? defender : attacker);
  const base = target === 'attacker' ? attacker : defender;
  if (!stat || !known || !resolveSide(data, base)) return null;

  const run = (patch: { ability: string; item: string }, sp: number, mult: number) => {
    const side = resolveSide(data, { ...base, ...patch, sp: { ...base.sp, [stat]: sp }, statMult: { ...base.statMult, [stat]: mult } })!;
    const { hitRolls } = target === 'attacker' ? calcDamage(side, known, move, cond) : calcDamage(known, side, move, cond);
    return hitRolls.slice(0, hits ?? displayHitCount(move, target === 'attacker' ? patch.ability : attacker.ability, hitRolls));
  };

  // ダメージが変わらない特性や持ち物は「なし」と同じなので、まとめて1つにする
  const print = (ability: string, item: string) => run({ ability, item }, 0, 1).join('|');
  const entry = data.roster.find(r => r.name === (base.isMega && base.megaFormName ? base.megaFormName : base.rosterName));
  const abilityPool = base.ability ? [base.ability] : [...new Set(Object.values(entry?.abilities ?? {}))];
  const plain = print('', '');
  const notable = abilityPool.filter(a => print(a, '') !== plain);
  const abilities = [...(notable.length < abilityPool.length || !abilityPool.length ? [''] : []), ...notable];
  const items = base.item ? [base.item] : ['', ...Object.keys(itemRates).filter(i => print('', i) !== plain)];
  const plainRate = Math.max(0, 100 - items.reduce((sum, i) => sum + (itemRates[i] ?? 0), 0));

  // HPの振り方も、受ける側なら効いてくる（％で見えるため）
  const hpOf = (sp: number) => resolveSide(data, { ...base, sp: { ...base.sp, hp: sp } })!.stats.hp;
  const hps = target === 'defender' ? [{ sp: 32, hp: hpOf(32) }, { sp: 0, hp: hpOf(0) }] : [{ sp: null, hp: known.stats.hp }];
  const letter = STAT_LETTER[stat];
  let largest = 0;

  const candidates = abilities.flatMap(ability => items.map((item): Candidate => {
    // possible[HPの振り方][補正][SP]
    const possible = hps.map(() => MULTS.map(() => Array<boolean>(33).fill(false)));
    MULTS.forEach(({ mult }, m) => {
      for (let sp = 0; sp <= 32; sp++) {
        const rolls = run({ ability, item }, sp, mult);
        const [min, max] = [minTotal(rolls), maxTotal(rolls)];
        const totals = rolls.length === 1 ? rolls[0] : Array.from({ length: max - min + 1 }, (_, i) => min + i);
        hps.forEach(({ hp }, h) => {
          possible[h][m][sp] = totals.some(d => matches(observation, d, hp));
          largest = Math.max(largest, observation.unit === 'hp' ? max : max / hp * 100);
        });
      }
    });
    const fit = (label: string, h: number, m: number, sp: number): Fit[] => possible[h][m][sp]
      ? [{ label, sp: { [stat]: sp, ...(hps[h].sp !== null && { hp: hps[h].sp }) }, stat, mult: MULTS[m].mult }] : [];
    const fits = target === 'attacker'
      ? [...fit(`${letter}特化`, 0, 0, 32), ...fit(`${letter}全振り（補正なし）`, 0, 1, 32), ...fit(`${letter}無振り`, 0, 1, 0)]
      : [
          ...fit(`H${letter}特化`, 0, 0, 32), ...fit(`H${letter}全振り（補正なし）`, 0, 1, 32),
          ...fit('H振り', 0, 1, 0), ...fit('無振り', 1, 1, 0),
        ];
    const ranges = possible.flatMap((byMult, h) => byMult.flatMap((row, m) => {
      const [first, last] = [row.indexOf(true), row.lastIndexOf(true)];
      if (first < 0) return [];
      const hpText = hps[h].sp === null ? '' : `H${hps[h].sp}・`;
      const middle = Math.round((first + last) / 2);
      return [{
        text: `${hpText}${letter}${first === last ? first : `${first}〜${last}`}（${MULTS[m].label}）`,
        h, m, sp: row[middle] ? middle : first,
      }];
    }));
    // 下降補正はめずらしいので、ほかで説明できるときは出さない
    const likely = ranges.filter(r => MULTS[r.m].mult >= 1);
    return {
      ability, item, rate: base.item ? null : item ? itemRates[item] : plainRate,
      // よくある振り方に当てはまらないときだけ、範囲の真ん中を候補にする
      fits: fits.length ? fits : (likely.length ? likely : ranges).flatMap(r => fit(r.text, r.h, r.m, r.sp)),
      common: fits.length > 0,
      detail: (likely.length ? likely : ranges).map(r => r.text).join('、'),
    };
  })).filter(c => c.fits.length > 0);

  if (candidates.length === 0) {
    const seen = observation.before - observation.after;
    return { kind: 'none', stat, tooBig: seen > largest };
  }
  return { kind: 'fit', stat, candidates: candidates.sort((a, b) => Number(b.common) - Number(a.common) || (b.rate ?? 0) - (a.rate ?? 0)) };
}
