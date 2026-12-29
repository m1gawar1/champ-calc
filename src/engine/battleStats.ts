// 対戦記録から、パーティごとの勝率・選出率・相手別の成績を出す
import type { BattleHistoryEntry } from '../store';
import { PICK_LIMIT } from '../battleDraft';
import type { PokemonBuild } from '../types';
import { asDefender } from './stance';

export interface Score { win: number; lose: number }
export interface MemberStat { build: PokemonBuild; battles: number; picked: number; lead: number; score: Score }
export interface PickStat { names: string[]; count: number; score: Score } // 先頭が先発、残りは順不同
// known は相手の選出が3体ともわかっている対戦の数。途中までの記録では「出てこなかった」と言えないので、選出率はこの中で出す
export interface OpponentStat { name: string; met: number; known: number; picked: number; lead: number; score: Score }
export interface PartyStats {
  name: string;
  battles: number;
  score: Score;
  withPicks: number; // 自分の選出が入っている対戦の数（選出率の分母）
  withOpponentPicks: number; // 相手の選出が3体ともわかっている対戦の数
  members: MemberStat[];
  picks: PickStat[];
  opponents: OpponentStat[];
}

// 勝敗をつけていない対戦は勝率に入れない
export const winRate = ({ win, lose }: Score): number | null => (win + lose ? win / (win + lose) : null);

function addResult(score: Score, result: BattleHistoryEntry['result']) {
  if (result) score[result]++;
}

const speciesOf = (build: PokemonBuild) => asDefender(build).rosterName;
// 選出は番号で持つ。古い記録には個体そのものが入っている
function pickedNames(party: PokemonBuild[], order: number[] | undefined, selection: PokemonBuild[]): string[] {
  const builds = order?.length ? order.map(i => party[i]) : selection;
  return builds.filter(b => b?.rosterName).map(speciesOf);
}

function entryOf<T>(map: Map<string, T>, key: string, create: () => T): T {
  const found = map.get(key) ?? create();
  map.set(key, found);
  return found;
}

function statsOf(name: string, battles: BattleHistoryEntry[]): PartyStats {
  const score: Score = { win: 0, lose: 0 };
  const members = new Map<string, MemberStat>();
  const picks = new Map<string, PickStat>();
  const opponents = new Map<string, OpponentStat>();
  let withPicks = 0;
  let withOpponentPicks = 0;

  for (const b of battles) {
    addResult(score, b.result);
    const mine = pickedNames(b.myParty ?? [], b.mySelectionOrder, b.mySelection);
    if (mine.length) {
      withPicks++;
      for (const build of b.myParty ?? b.mySelection) {
        if (!build.rosterName) continue;
        const species = speciesOf(build);
        const m = entryOf(members, species, () => ({ build, battles: 0, picked: 0, lead: 0, score: { win: 0, lose: 0 } }));
        m.battles++;
        if (!mine.includes(species)) continue;
        m.picked++;
        if (mine[0] === species) m.lead++;
        addResult(m.score, b.result);
      }
      const names = [mine[0], ...mine.slice(1).sort()];
      const p = entryOf(picks, names.join('/'), () => ({ names, count: 0, score: { win: 0, lose: 0 } }));
      p.count++;
      addResult(p.score, b.result);
    }

    const theirs = pickedNames(b.opponentParty, b.opponentSelectionOrder, b.opponentSelection);
    const known = theirs.length >= PICK_LIMIT;
    if (known) withOpponentPicks++;
    for (const species of new Set(b.opponentParty.filter(o => o.rosterName).map(speciesOf))) {
      const o = entryOf(opponents, species, () => ({ name: species, met: 0, known: 0, picked: 0, lead: 0, score: { win: 0, lose: 0 } }));
      o.met++;
      if (known) {
        o.known++;
        if (theirs.includes(species)) o.picked++;
        if (theirs[0] === species) o.lead++;
      }
      addResult(o.score, b.result);
    }
  }

  return {
    name, battles: battles.length, score, withPicks, withOpponentPicks,
    members: [...members.values()].sort((a, b) => b.picked / b.battles - a.picked / a.battles || b.lead - a.lead),
    picks: [...picks.values()].sort((a, b) => b.count - a.count || b.score.win - a.score.win),
    opponents: [...opponents.values()].sort((a, b) => b.met - a.met || b.score.lose - a.score.lose),
  };
}

// パーティは名前で分ける。最後に使ったものから順に並べる
export function partyStats(history: BattleHistoryEntry[]): PartyStats[] {
  const groups = new Map<string, BattleHistoryEntry[]>();
  for (const b of [...history].sort((a, b) => b.timestamp - a.timestamp)) entryOf(groups, b.myPartyName, () => []).push(b);
  return [...groups].map(([name, battles]) => statsOf(name, battles));
}
