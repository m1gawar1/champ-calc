// 記録する前の選出（対戦中に少しずつ入れる）。端末に残すので、ページを閉じても途中から続けられる。
import { readLocalJson, writeLocal } from './storage';

export interface BattleDraft {
  opponents: string[]; // どの対戦の選出か（相手6体の名前）
  mine: string[];      // 自分の選出（ポケモン名、出した順）
  theirs: string[];
}
export const EMPTY_DRAFT: BattleDraft = { opponents: [], mine: [], theirs: [] };
export const PICK_LIMIT = 3;

const KEY = 'champ_battle_draft_v1';
export const loadDraft = (): BattleDraft => readLocalJson<BattleDraft>(KEY) ?? EMPTY_DRAFT;
export const saveDraft = (draft: BattleDraft) => writeLocal(KEY, JSON.stringify(draft));

// 今のパーティに合う選出だけを残す。相手の半分以上が入れ替わっていたら次の対戦なので空にする
// （読み間違いを1体直しただけなら、入れた選出は残る）
export function currentDraft(draft: BattleDraft, mine: string[], opponents: string[]): BattleDraft {
  const kept = opponents.filter(name => draft.opponents.includes(name)).length;
  if (kept * 2 <= opponents.length) return { ...EMPTY_DRAFT, opponents };
  return {
    opponents,
    mine: draft.mine.filter(name => mine.includes(name)),
    theirs: draft.theirs.filter(name => opponents.includes(name)),
  };
}

export function togglePick(picks: string[], name: string): string[] {
  if (picks.includes(name)) return picks.filter(p => p !== name);
  return picks.length < PICK_LIMIT ? [...picks, name] : picks;
}
