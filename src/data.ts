import type { RosterEntry, BaseStats, Move, Nature, ChampionsData, LearnsetEntry } from './types';
import champions from './data/champions.json';

// scripts/generate-champions-data.mjs が作る現行レギュレーションのデータ
interface PokemonRow extends RosterEntry {
  megaOf?: string;
  megaStone?: string;
  stats: Omit<BaseStats, 'name' | 'dexNumber' | 'form' | 'total' | 'megaOf'>;
  moves: string[];
}

export const REGULATION: string = champions.regulation;

let cache: ChampionsData | null = null;

export function loadData(): ChampionsData {
  if (cache) return cache;
  const rows = champions.pokemon as unknown as PokemonRow[];
  const learnsets: Record<string, LearnsetEntry> = {};
  const roster: RosterEntry[] = [];
  const baseStats: BaseStats[] = [];
  for (const { stats, moves, megaOf, megaStone: _stone, ...entry } of rows) {
    const { name, dexNumber, form } = entry;
    roster.push(entry);
    baseStats.push({
      name, dexNumber, form, megaOf, ...stats,
      total: Object.values(stats).reduce((a, b) => a + b, 0),
    });
    learnsets[name] = { dexNumber, form, moves: moves.map(m => ({ name: m })) };
  }
  cache = { roster, baseStats, moves: champions.moves as Move[], natures: champions.natures as Nature[], learnsets };
  return cache;
}

// ポケモンの覚え技リストを返す
export function getPokemonLearnset(
  learnsets: Record<string, LearnsetEntry>,
  rosterName: string,
): Set<string> | null {
  const entry = learnsets[rosterName];
  if (!entry) return null;
  return new Set(entry.moves.map(m => m.name));
}

// ロスター名 + isMega + megaFormName からベースステータスを検索
export function findBaseStats(
  baseStatsList: BaseStats[],
  rosterName: string,
  isMega: boolean,
  megaFormName?: string,
): BaseStats | undefined {
  if (isMega) {
    return megaFormName
      ? baseStatsList.find(s => s.name === megaFormName)
      : getMegaForms(baseStatsList, rosterName)[0];
  }
  return baseStatsList.find(s => s.name === rosterName);
}

// メガシンカ候補を返す
export function getMegaForms(baseStatsList: BaseStats[], rosterName: string): BaseStats[] {
  return baseStatsList.filter(s => s.megaOf === rosterName);
}

// ロスターから選択用ポケモンリスト（Megaを除く・dexNumber昇順）
export function getSelectableRoster(roster: RosterEntry[]): RosterEntry[] {
  return roster.filter(r => r.form !== 'Mega').sort((a, b) => a.dexNumber - b.dexNumber);
}

// 特性が1つしかないポケモンはそれを初期値にする
export function defaultAbility(entry: RosterEntry | undefined): string {
  const abilities = new Set(Object.values(entry?.abilities ?? {}));
  return abilities.size === 1 ? [...abilities][0] : '';
}
