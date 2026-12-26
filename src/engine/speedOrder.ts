// 自分の6体と相手の6体の素早さを、メガ前後の姿ごとに求めて順に並べる
import { findBaseStats, getMegaForms } from '../data';
import { getMegaStone } from '../data/megaStones';
import type { ChampionsData, PokemonBuild } from '../types';
import { computeStats } from './stats';
import { DEFAULT_SPEED_CONDITIONS, detectSpeedAbility, finalSpeed, speedPresets, type SpeedPresetKey } from './speed';

export type Side = 'my' | 'opp';
export type Forms = 'both' | 'mega' | 'base';

// 1体ごとの補正。line は相手の素早さの仮定（未指定なら全体の設定に従う）
export interface Tweak { rank: number; scarf?: boolean; paralyzed: boolean; ability: boolean; line?: SpeedPresetKey }
export const NO_TWEAK: Tweak = { rank: 0, paralyzed: false, ability: false };

export interface SpeedRow {
  key: string;        // 行ごとに一意
  id: string;         // 同じポケモンのメガ前後で共通（補正の保存先）
  side: Side;
  rosterName: string;
  formName: string;   // メガなら 'Mega X'、それ以外は rosterName
  isMega: boolean;
  speed: number;
  stat: number;       // 補正前の実数値
  scarf: boolean;
  abilityName: string | null;
  lines: { key: SpeedPresetKey; label: string; speed: number }[]; // 相手だけ。数字がわかっている相手は空
}

export interface SpeedOrderOptions {
  forms: Forms;
  line: SpeedPresetKey;
  tweaks: Record<string, Tweak>;
  tailwind: Record<Side, boolean>;
  trickRoom: boolean;
}

export const rowId = (side: Side, rosterName: string) => `${side}:${rosterName}`;

// メガシンカの候補。自分は持っている石のもの、相手はわかっていなければ全部
function megaNames(data: ChampionsData, side: Side, build: PokemonBuild): string[] {
  if (build.isMega && build.megaFormName) return [build.megaFormName];
  const all = getMegaForms(data.baseStats, build.rosterName).map(f => f.name);
  const held = all.filter(name => build.item && getMegaStone(name)?.en === build.item);
  return side === 'my' || build.item ? held : all;
}

export function speedOrder(data: ChampionsData, my: (PokemonBuild | null)[], opp: PokemonBuild[], options: SpeedOrderOptions): SpeedRow[] {
  const rows: SpeedRow[] = [];
  const add = (side: Side, build: PokemonBuild, megaName: string | null) => {
    const bs = findBaseStats(data.baseStats, build.rosterName, !!megaName, megaName ?? '');
    if (!bs) return;
    const id = rowId(side, build.rosterName);
    const tweak = options.tweaks[id] ?? NO_TWEAK;
    const formName = megaName ?? build.rosterName;
    const entry = data.roster.find(r => r.name === formName);
    const ability = detectSpeedAbility(entry?.abilities ?? {}, (!megaName && !build.isMega && build.ability) || undefined);
    // メガシンカするポケモンはメガストーンを持つので、スカーフは持てない
    const scarf = !megaName && (tweak.scarf ?? build.item === 'Choice Scarf');
    const cond = {
      ...DEFAULT_SPEED_CONDITIONS, rank: tweak.rank, paralyzed: tweak.paralyzed, scarf, tailwind: options.tailwind[side],
      ...(ability && tweak.ability ? { abilityMod: ability.info.mod, ignoreParaSpeed: ability.info.ignorePara } : {}),
    };
    const known = side === 'my' || build.sp.spe > 0 || build.statMult?.spe !== undefined || build.nature !== 'Hardy';
    const presets = speedPresets(bs.spe);
    const nature = data.natures.find(n => n.name === build.nature) ?? { name: 'Hardy', increasedStat: null, decreasedStat: null };
    const stat = known
      ? computeStats(bs, build.ivs, build.sp, nature, build.statMult).spe
      : presets.find(p => p.key === (tweak.line ?? options.line))!.stat;
    rows.push({
      key: `${side}:${formName}`, id, side, rosterName: build.rosterName, formName, isMega: !!megaName,
      speed: finalSpeed(stat, cond), stat, scarf, abilityName: ability?.en ?? null,
      lines: known ? [] : presets.map(p => ({ key: p.key, label: p.label, speed: finalSpeed(p.stat, cond) })),
    });
  };
  const addForms = (side: Side, build: PokemonBuild | null) => {
    if (!build?.rosterName) return;
    const megas = options.forms === 'base' ? [] : megaNames(data, side, build);
    if (options.forms !== 'mega' || megas.length === 0) add(side, build, null);
    megas.forEach(name => add(side, build, name));
  };
  my.forEach(b => addForms('my', b));
  opp.forEach(b => addForms('opp', b));
  const direction = options.trickRoom ? 1 : -1;
  return rows.sort((a, b) => (a.speed - b.speed) * direction);
}

// 1体ごとにまとめる（姿は速い順）。並びは一番先に動ける姿の順のまま
export function groupByPokemon(rows: SpeedRow[], side: Side): SpeedRow[][] {
  const groups = new Map<string, SpeedRow[]>();
  for (const row of rows) if (row.side === side) groups.set(row.id, [...(groups.get(row.id) ?? []), row]);
  return [...groups.values()].map(forms => forms.sort((a, b) => b.speed - a.speed));
}
