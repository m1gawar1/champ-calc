export interface RosterEntry {
  name: string;
  dexNumber: number;
  types: string[];
  form: string; // "Base" | "Mega" | "Regional"
  abilities: Record<string, string>;
  showdownName: string; // 計算エンジン側の名前
  sprite: string;       // スプライトのファイル名（拡張子なし）
}

export interface BaseStats {
  name: string;
  dexNumber: number;
  form: string;
  hp: number;
  atk: number;
  def: number;
  spa: number;
  spd: number;
  spe: number;
  total: number;
  megaOf?: string; // メガシンカ前のロスター名（メガのみ）
}

export interface Move {
  name: string;
  type: string;
  category: 'Physical' | 'Special' | 'Status';
  power: number;
  accuracy: number | null;
  pp: number;
  priority: number;
  multihit?: [number, number]; // 連続技のヒット数（最小・最大）
}

export interface Nature {
  name: string;
  increasedStat: string | null;
  decreasedStat: string | null;
}

export interface SpAlloc {
  hp: number; atk: number; def: number;
  spa: number; spd: number; spe: number;
}

export interface IvAlloc {
  hp: number; atk: number; def: number;
  spa: number; spd: number; spe: number;
}

export const DEFAULT_IVS: IvAlloc = { hp: 31, atk: 31, def: 31, spa: 31, spd: 31, spe: 31 };
export const DEFAULT_SP: SpAlloc = { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 };

export interface PokemonBuild {
  rosterName: string;
  isMega: boolean;
  megaFormName: string;
  nature: string;
  ivs: IvAlloc;
  sp: SpAlloc;
  item: string;       // 英語アイテム名（なし = ''）
  ability: string;    // 英語特性名（なし = ''）
  moves: string[];    // 英語技名（最大4つ）
  // 計算タブ用: ステータス別の性格補正倍率（0.9/1.0/1.1）を直接指定。
  // 未指定のステータスは nature から算出（後方互換）。相手の性格不明時の予測計算用。
  statMult?: Partial<Record<keyof Omit<SpAlloc, 'hp'>, number>>;
  // タイプ手動上書き（英語名1〜2個）。へんげんじざい変化後・テラスタル・みずびたし等の
  // タイプ変化を再現するための任意指定。未指定なら素タイプを使用（後方互換）。
  typeOverride?: string[];
}

// バトル状況（計算オプション）
export interface BattleConditions {
  weather: 'sun' | 'rain' | 'sand' | 'hail' | null; // hail は「ゆき」（保存データ互換のため名前は据え置き）
  field: 'electric' | 'grassy' | 'psychic' | 'misty' | null;
  isCrit: boolean;
  isBurned: boolean;
  atkRank: number;
  defRank: number;
  defAtFullHp: boolean;
  // スクリーン
  reflect: boolean;
  lightScreen: boolean;
  auroraVeil: boolean;
  // 消耗ダメージ（防御側）
  stealthRock: boolean;
  spikes: number;      // 0〜3層
  sandTurns: number;   // 砂嵐ダメージ経過ターン数
  // 以下は後から足した項目。古い計算履歴には入っていないので省略可
  atkLowHp?: boolean;     // 攻撃側のHPが1/3以下（もうか等・きしかいせい等）
  fireBoost?: boolean;    // もらいび発動済み（メガシンカ後も残る）
  abilityOn?: boolean;    // 条件つき特性が発動中（はりこみ・アナライズ・スロースタート等）
  alliesFainted?: number; // 倒れた味方の数（そうだいしょう）
  defStatus?: 'poison' | 'other' | null; // 防御側の状態異常（たたりめ・ベノムショック等）
}

export const DEFAULT_CONDITIONS: BattleConditions = {
  weather: null, field: null,
  isCrit: false, isBurned: false,
  atkRank: 0, defRank: 0,
  defAtFullHp: true,
  reflect: false, lightScreen: false, auroraVeil: false,
  stealthRock: false, spikes: 0, sandTurns: 0,
};

export interface DamageResult {
  rolls: number[];      // 1ヒット目の16段階
  hitRolls: number[][]; // ヒットごとの16段階（連続技は最大ヒット数ぶん）
  hits: number;         // 割合と確率に使ったヒット数
  ko1: number;          // 1回で倒す確率（0〜1）
  ko2: number;          // 2回で倒す確率（0〜1）
  defenderHp: number;
  minPercent: number;
  maxPercent: number;
  ko1Chance: number;    // ko1 を16段階で表した値（履歴の保存形式）
  guaranteed2HKO: boolean;
  effectiveness: number;
  moveName: string;
  moveType: string;
  movePower: number;
  moveCategory: string;
}

// 覚え技データ
export interface LearnsetEntry {
  dexNumber: number;
  form: string;
  moves: { name: string }[];
}

export interface ChampionsData {
  roster: RosterEntry[];
  baseStats: BaseStats[];
  moves: Move[];
  natures: Nature[];
  learnsets: Record<string, LearnsetEntry>;
}
