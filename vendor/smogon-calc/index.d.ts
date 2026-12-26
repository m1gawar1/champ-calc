// @smogon/calc のうち、このアプリで使う部分だけの型
export interface Generation { num: number }
export const Generations: { get(gen: number): Generation };

export interface StatsTable { hp: number; atk: number; def: number; spa: number; spd: number; spe: number }

export class Pokemon {
  constructor(gen: Generation, name: string, options?: {
    ability?: string;
    abilityOn?: boolean;
    alliesFainted?: number;
    item?: string;
    nature?: string;
    evs?: Partial<StatsTable>;
    boosts?: Partial<StatsTable>;
    curHP?: number;
    status?: '' | 'brn' | 'par' | 'psn' | 'tox' | 'slp' | 'frz';
    overrides?: { types?: string[]; baseStats?: Partial<StatsTable> };
  });
  name: string;
  types: string[];
  species: { name: string };
}

export class Move {
  constructor(gen: Generation, name: string, options?: {
    ability?: string;
    isCrit?: boolean;
    hits?: number;
    overrides?: { basePower?: number };
  });
  name: string;
  type: string;
  bp: number;
  category: 'Physical' | 'Special' | 'Status';
}

export class Field {
  constructor(options?: {
    gameType?: 'Singles' | 'Doubles';
    weather?: 'Sun' | 'Rain' | 'Sand' | 'Snow';
    terrain?: 'Electric' | 'Grassy' | 'Psychic' | 'Misty';
    attackerSide?: { isFireBoost?: boolean };
    defenderSide?: {
      isReflect?: boolean; isLightScreen?: boolean; isAuroraVeil?: boolean;
      isSR?: boolean; spikes?: number;
    };
  });
}

export interface Result {
  damage: number | number[] | number[][];
  move: Move;
  rawDesc: { moveBP?: number };
}

export function calculate(gen: Generation, attacker: Pokemon, defender: Pokemon, move: Move, field?: Field): Result;
