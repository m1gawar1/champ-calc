// ダメージ計算。計算式そのものは vendor/smogon-calc（チャンピオンズ対応の計算エンジン）に任せ、
// ここではアプリのデータ（PokemonBuild など）との橋渡しと、確率の計算を行う。
import { calculate, Field, Generations, Move as CalcMove, Pokemon, type StatsTable } from '../../vendor/smogon-calc/index.js';
import type { BattleConditions, ChampionsData, DamageResult, Move, PokemonBuild } from '../types';
import { findBaseStats } from '../data';
import { computeStats, type ComputedStats } from './stats';
import { getTypeEffectiveness } from './typeChart';
import { RESIST_BERRY_BY_TYPE, TYPE_BOOST_BY_TYPE } from './items';

const CHAMPIONS = Generations.get(0);
const NEUTRAL_NATURE = { name: 'Hardy', increasedStat: null, decreasedStat: null };
// 空文字だとエンジンが種族の代表的な特性を補ってしまうため、「特性なし」を明示する
const NO_ABILITY = 'No Ability';
// 相手の持ち物が未入力のとき、持ち物が必要なポルターガイストだけは「何か持っている」として計算する
const UNKNOWN_ITEM: Record<string, string> = { Poltergeist: 'Leftovers' };

const WEATHER = { sun: 'Sun', rain: 'Rain', sand: 'Sand', hail: 'Snow' } as const;
const TERRAIN = { electric: 'Electric', grassy: 'Grassy', psychic: 'Psychic', misty: 'Misty' } as const;

export interface Side {
  build: PokemonBuild;
  showdownName: string;
  types: string[];
  stats: ComputedStats;
}

// ビルドから計算に必要な情報を引く。未選択や現行データに無いポケモンは null
export function resolveSide(data: ChampionsData, build: PokemonBuild): Side | null {
  const bs = findBaseStats(data.baseStats, build.rosterName, build.isMega, build.megaFormName);
  const entry = bs && data.roster.find(r => r.name === bs.name);
  if (!bs || !entry) return null;
  const nature = data.natures.find(n => n.name === build.nature) ?? NEUTRAL_NATURE;
  return {
    build,
    // エンジン側のギルガルドはシールド/ブレードで名前が分かれている
    showdownName: entry.showdownName === 'Aegislash' ? 'Aegislash-Shield' : entry.showdownName,
    types: build.typeOverride?.length ? build.typeOverride : entry.types,
    stats: computeStats(bs, build.ivs, build.sp, nature, build.statMult),
  };
}

interface SideOptions {
  item: string;
  boosts?: Partial<StatsTable>;
  status?: 'brn' | 'psn' | 'par';
  abilityOn?: boolean;
  alliesFainted?: number;
  curHP?: number;
}

function toCalcPokemon(side: Side, opts: SideOptions): Pokemon {
  const { stats } = side;
  // 実数値は computeStats が正。エンジンの式（種族値+20、HPは+75）を逆に使って同じ実数値にする
  const baseStats = {
    hp: stats.hp - 75, atk: stats.atk - 20, def: stats.def - 20,
    spa: stats.spa - 20, spd: stats.spd - 20, spe: stats.spe - 20,
  };
  // エンジンは配列を要素ごとに上書きするので、単タイプは2つ目を「タイプなし」で埋める
  const types = side.types.length === 1 ? [side.types[0], '???'] : side.types;
  return new Pokemon(CHAMPIONS, side.showdownName, {
    ability: side.build.ability || NO_ABILITY,
    nature: 'Hardy',
    overrides: { baseStats, types },
    ...opts,
  });
}

export interface DamageOutcome {
  hitRolls: number[][];   // 1ヒットごとの16段階のダメージ（連続技は最大ヒット数ぶん）
  effectiveness: number;
  moveType: string;       // 天候・スカイスキン等で変化した後のタイプ
  movePower: number;      // 素早さ・体重などで決まった後の威力
}

// 出るたびに自動でランクが上がる特性。計算に含まれることを画面で示すために使う
export function autoBoostAbility(ability: string): boolean {
  return ability === 'Download' || ability === 'Special Order';
}

export function calcDamage(attacker: Side, defender: Side, move: Move, cond: BattleConditions): DamageOutcome {
  const field = new Field({
    weather: cond.weather ? WEATHER[cond.weather] : undefined,
    terrain: cond.field ? TERRAIN[cond.field] : undefined,
    attackerSide: { isFireBoost: cond.fireBoost },
    defenderSide: {
      isReflect: cond.reflect, isLightScreen: cond.lightScreen, isAuroraVeil: cond.auroraVeil,
      isSR: cond.stealthRock, spikes: cond.spikes,
    },
  });

  // 攻撃側パネルのランクは、その技が攻撃に使う能力に適用する
  // （ボディプレス=自分の防御、イカサマ=相手の攻撃）
  const atkBoosts: Partial<StatsTable> = {};
  const defBoosts: Partial<StatsTable> = { def: cond.defRank, spd: cond.defRank };
  if (move.name === 'Foul Play') defBoosts.atk = cond.atkRank;
  else if (move.name === 'Body Press') atkBoosts.def = cond.atkRank;
  else atkBoosts[move.category === 'Physical' ? 'atk' : 'spa'] = cond.atkRank;

  const run = (attackerItem: string, defenderItem: string) => calculate(
    CHAMPIONS,
    toCalcPokemon(attacker, {
      item: attackerItem,
      boosts: atkBoosts,
      status: cond.isBurned ? 'brn' : undefined,
      // いかくの発動は相手側のランクで入力するので、ここでは起こさない
      abilityOn: !!cond.abilityOn && attacker.build.ability !== 'Intimidate',
      alliesFainted: cond.alliesFainted,
      curHP: cond.atkLowHp ? Math.floor(attacker.stats.hp / 3) : undefined,
    }),
    toCalcPokemon(defender, {
      item: defenderItem,
      boosts: defBoosts,
      status: cond.defStatus === 'poison' ? 'psn' : cond.defStatus === 'other' ? 'par' : undefined,
      curHP: cond.defAtFullHp ? undefined : defender.stats.hp - 1,
    }),
    new CalcMove(CHAMPIONS, move.name, {
      ability: attacker.build.ability,
      isCrit: cond.isCrit,
      hits: move.multihit?.[1],
      overrides: { basePower: move.power },
    }),
    field,
  );

  // 「タイプ強化アイテム」「半減きのみ」は、変化後の技タイプに合う実物へ置き換える
  const { item: atkItem } = attacker.build;
  const { item: defItem } = defender.build;
  let result = run(atkItem === 'TypeBoost' ? '' : atkItem, defItem === 'ResistBerry' ? '' : defItem || UNKNOWN_ITEM[move.name] || '');
  const moveType = result.move.type;
  if (atkItem === 'TypeBoost' || defItem === 'ResistBerry') {
    result = run(
      atkItem === 'TypeBoost' ? TYPE_BOOST_BY_TYPE[moveType] ?? '' : atkItem,
      defItem === 'ResistBerry' ? RESIST_BERRY_BY_TYPE[moveType] ?? '' : defItem || UNKNOWN_ITEM[move.name] || '',
    );
  }

  const hitRolls = normalizeDamage(result.damage);
  const noDamage = hitRolls.every(rolls => rolls[15] === 0);
  return {
    hitRolls,
    effectiveness: noDamage ? 0 : getTypeEffectiveness(moveType, defender.types, move.name, attacker.build.ability),
    moveType,
    movePower: result.rawDesc.moveBP ?? move.power,
  };
}

// エンジンの戻り値（固定ダメージ / 16段階 / ヒットごとの16段階）を、ヒットごとの16段階にそろえる
function normalizeDamage(damage: number | number[] | number[][]): number[][] {
  if (typeof damage === 'number') return [Array(16).fill(damage)];
  if (Array.isArray(damage[0])) return damage as number[][];
  const flat = damage as number[];
  return flat.length === 16 ? [flat] : flat.map(d => Array(16).fill(d));
}

// 2回目に同じ技を受けるときの状況（半減きのみ・ノーマルジュエルは消費済み、HPは満タンでない）
export function calcSecondUse(attacker: Side, defender: Side, move: Move, cond: BattleConditions): DamageOutcome {
  const spentBerry = defender.build.item === 'ResistBerry' || Object.values(RESIST_BERRY_BY_TYPE).includes(defender.build.item);
  const spentGem = attacker.build.item === 'Normal Gem' && move.type === 'Normal';
  return calcDamage(
    spentGem ? { ...attacker, build: { ...attacker.build, item: '' } } : attacker,
    spentBerry ? { ...defender, build: { ...defender.build, item: '' } } : defender,
    move,
    { ...cond, defAtFullHp: false },
  );
}

// 各ヒットの乱数は独立なので、合計が hp 以上になる確率を分布の畳み込みで求める（0〜1）
export function koProbability(hitRolls: number[][], hp: number): number {
  let dist = new Map<number, number>([[0, 1]]);
  for (const rolls of hitRolls) {
    const next = new Map<number, number>();
    for (const [sum, p] of dist) {
      for (const r of rolls) {
        const total = Math.min(hp, sum + r); // 倒しきった分はまとめる
        next.set(total, (next.get(total) ?? 0) + p / rolls.length);
      }
    }
    dist = next;
  }
  // 丸め誤差で確定が 0.9999… になるのを防ぐ
  const p = dist.get(hp) ?? 0;
  return p > 1 - 1e-9 ? 1 : p;
}

export const minTotal = (hitRolls: number[][]) => hitRolls.reduce((sum, r) => sum + r[0], 0);
export const maxTotal = (hitRolls: number[][]) => hitRolls.reduce((sum, r) => sum + r[15], 0);

// 代表のヒット数。ヒット数が決まっていない技は3回、スキルリンクなら最大
export function displayHitCount(move: Move, ability: string, hitRolls: number[][]): number {
  if (!move.multihit || move.multihit[0] === move.multihit[1] || ability === 'Skill Link') return hitRolls.length;
  return Math.min(3, hitRolls.length);
}

// 画面と履歴に出す1技ぶんの結果
export function buildResult(attacker: Side, defender: Side, move: Move, cond: BattleConditions): DamageResult {
  const first = calcDamage(attacker, defender, move, cond);
  const hits = displayHitCount(move, attacker.build.ability, first.hitRolls);
  const shown = first.hitRolls.slice(0, hits);
  const second = calcSecondUse(attacker, defender, move, cond).hitRolls.slice(0, hits);
  const hp = defender.stats.hp;
  const percent = (d: number) => Math.floor((d / hp) * 1000) / 10;
  const ko2 = koProbability([...shown, ...second], hp);
  return {
    rolls: first.hitRolls[0],
    hitRolls: first.hitRolls,
    hits,
    defenderHp: hp,
    minPercent: percent(minTotal(shown)),
    maxPercent: percent(maxTotal(shown)),
    ko1: koProbability(shown, hp),
    ko2,
    ko1Chance: koProbability(shown, hp) * 16,
    guaranteed2HKO: ko2 === 1,
    effectiveness: first.effectiveness,
    moveName: move.name,
    moveType: first.moveType,
    movePower: first.movePower,
    moveCategory: move.category,
  };
}

// ── 消耗ダメージ計算（ステルスロック・まきびし・砂嵐） ──
export interface HazardDamage {
  stealthRock: number;
  spikes: number;
  sand: number;
  total: number;
}

export function calcHazardDamage(
  defenderHp: number,
  defenderTypes: string[],
  defenderAbility: string,
  defenderItem: string,
  cond: { stealthRock: boolean; spikes: number; sandTurns: number },
): HazardDamage {
  const noIndirect = defenderAbility === 'Magic Guard';
  const grounded = defenderItem === 'Iron Ball' ||
    !(defenderTypes.includes('Flying') || ['Levitate', 'Eelevate'].includes(defenderAbility) || defenderItem === 'Air Balloon');
  const sandImmune = defenderTypes.some(t => ['Rock', 'Steel', 'Ground'].includes(t)) ||
    ['Overcoat', 'Sand Force', 'Sand Rush', 'Sand Veil'].includes(defenderAbility);

  const stealthRock = cond.stealthRock && !noIndirect
    ? Math.max(1, Math.floor(defenderHp * getTypeEffectiveness('Rock', defenderTypes) / 8)) : 0;
  const spikes = grounded && !noIndirect && cond.spikes > 0
    ? Math.floor(defenderHp / [0, 8, 6, 4][Math.min(cond.spikes, 3)]) : 0;
  const sand = !sandImmune && !noIndirect && cond.sandTurns > 0
    ? Math.floor(defenderHp / 16) * cond.sandTurns : 0;
  return { stealthRock, spikes, sand, total: stealthRock + spikes + sand };
}
