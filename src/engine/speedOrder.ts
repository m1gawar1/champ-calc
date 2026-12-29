// 自分の6体と相手の6体の素早さを求めて、先に動ける順に並べる
import { findBaseStats, getMegaForms } from '../data';
import { getMegaStone } from '../data/megaStones';
import type { ChampionsData, PokemonBuild } from '../types';
import { computeStats } from './stats';
import { DEFAULT_SPEED_CONDITIONS, detectSpeedAbility, finalSpeed, speedPresets, type SpeedPresetKey } from './speed';

export type Side = 'my' | 'opp';

// 1体ごとの設定。form（姿の名前）と line（相手の素早さの仮定）は、未指定なら全体の設定に従う
export interface Tweak { rank: number; scarf?: boolean; paralyzed: boolean; ability: boolean; form?: string; line?: SpeedPresetKey }
export const NO_TWEAK: Tweak = { rank: 0, paralyzed: false, ability: false };

export interface SpeedRow {
  id: string;         // 設定の保存先（側とポケモン名）
  side: Side;
  rosterName: string;
  formName: string;   // メガなら 'Mega X'、それ以外は rosterName
  forms: string[];    // 切り替えられる姿（速いメガから、最後がメガ前）
  baseSpe: number;    // 種族値
  speed: number;
  scarf: boolean;
  abilityName: string | null;
  line: SpeedPresetKey | null; // 相手だけ。数字がわかっているときは null
}

export interface SpeedOrderOptions {
  mega: boolean;      // メガできるポケモンをメガ後で見るか
  line: SpeedPresetKey;
  tweaks: Record<string, Tweak>;
  tailwind: Record<Side, boolean>;
  trickRoom: boolean;
}

export const rowId = (side: Side, rosterName: string) => `${side}:${rosterName}`;

// メガシンカの候補を速い順に。自分は持っている石のもの、相手はわかっていなければ全部
function megaNames(data: ChampionsData, side: Side, build: PokemonBuild): string[] {
  if (build.isMega && build.megaFormName) return [build.megaFormName];
  const all = getMegaForms(data.baseStats, build.rosterName).sort((a, b) => b.spe - a.spe).map(f => f.name);
  const held = all.filter(name => build.item && getMegaStone(name)?.en === build.item);
  return side === 'my' || build.item ? held : all;
}

export function speedOrder(data: ChampionsData, side: Side, builds: (PokemonBuild | null)[], options: SpeedOrderOptions): SpeedRow[] {
  const rows = builds.flatMap((build): SpeedRow[] => {
    if (!build?.rosterName) return [];
    const id = rowId(side, build.rosterName);
    const tweak = options.tweaks[id] ?? NO_TWEAK;
    const forms = [...megaNames(data, side, build), build.rosterName];
    const formName = tweak.form && forms.includes(tweak.form) ? tweak.form : options.mega ? forms[0] : build.rosterName;
    const isMega = formName !== build.rosterName;
    const bs = findBaseStats(data.baseStats, build.rosterName, isMega, isMega ? formName : '');
    if (!bs) return [];

    const entry = data.roster.find(r => r.name === formName);
    const ability = detectSpeedAbility(entry?.abilities ?? {}, (!isMega && !build.isMega && build.ability) || undefined);
    // メガシンカするポケモンはメガストーンを持つので、スカーフは持てない
    const scarf = !isMega && (tweak.scarf ?? build.item === 'Choice Scarf');
    const known = side === 'my' || build.sp.spe > 0 || build.statMult?.spe !== undefined || build.nature !== 'Hardy';
    const line = known ? null : tweak.line ?? options.line;
    const nature = data.natures.find(n => n.name === build.nature) ?? { name: 'Hardy', increasedStat: null, decreasedStat: null };
    const stat = line
      ? speedPresets(bs.spe).find(p => p.key === line)!.stat
      : computeStats(bs, build.ivs, build.sp, nature, build.statMult).spe;
    const speed = finalSpeed(stat, {
      ...DEFAULT_SPEED_CONDITIONS, rank: tweak.rank, paralyzed: tweak.paralyzed, scarf, tailwind: options.tailwind[side],
      ...(ability && tweak.ability ? { abilityMod: ability.info.mod, ignoreParaSpeed: ability.info.ignorePara } : {}),
    });
    return [{ id, side, rosterName: build.rosterName, formName, forms, baseSpe: bs.spe, speed, scarf, abilityName: ability?.en ?? null, line }];
  });
  return rows.sort((a, b) => options.trickRoom ? a.speed - b.speed : b.speed - a.speed);
}
