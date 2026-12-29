import { describe, expect, it } from 'vitest';
import { currentDraft, togglePick } from './battleDraft';
import { addBattleHistory, BATTLE_LIMIT, type AppStore } from './store';

const mine = ['Garchomp', 'Umbreon', 'Toxapex'];
const opponents = ['Primarina', 'Golisopod', 'Glimmora', 'Meowscarada', 'Dragonite', 'Mimikyu'];
const draft = { opponents, mine: ['Umbreon'], theirs: ['Dragonite', 'Mimikyu'] };

describe('対戦中の選出', () => {
  it('同じ対戦なら残り、次の相手になったら空になる', () => {
    expect(currentDraft(draft, mine, opponents)).toEqual(draft);
    const next = ['Staraptor', 'Baxcalibur', 'Dragonite', 'Incineroar', 'Rillaboom', 'Grimmsnarl'];
    expect(currentDraft(draft, mine, next)).toEqual({ opponents: next, mine: [], theirs: [] });
  });
  it('相手を1体直しても、ほかの選出は残る', () => {
    const fixed = opponents.map(n => (n === 'Mimikyu' ? 'Gengar' : n));
    expect(currentDraft(draft, mine, fixed)).toEqual({ opponents: fixed, mine: ['Umbreon'], theirs: ['Dragonite'] });
  });
  it('出した順に3体まで。もう一度押すと外れる', () => {
    const three = ['a', 'b', 'c'].reduce(togglePick, [] as string[]);
    expect(togglePick(three, 'd')).toEqual(['a', 'b', 'c']);
    expect(togglePick(three, 'b')).toEqual(['a', 'c']);
  });
  it('記録は上限まで残り、新しいものが先頭になる', () => {
    let store = { battleHistory: [] } as unknown as AppStore;
    for (let i = 0; i <= BATTLE_LIMIT; i++) {
      store = addBattleHistory(store, { opponentParty: [], myPartyName: String(i), mySelection: [], opponentSelection: [], result: null });
    }
    expect(store.battleHistory).toHaveLength(BATTLE_LIMIT);
    expect(store.battleHistory[0].myPartyName).toBe(String(BATTLE_LIMIT));
  });
});
