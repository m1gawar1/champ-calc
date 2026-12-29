import { describe, expect, it } from 'vitest';
import { opponentBuild, type BattleHistoryEntry } from '../store';
import { partyStats, winRate } from './battleStats';

const party = (...names: string[]) => names.map(n => opponentBuild(n));
const MINE = party('Garchomp', 'Toxapex', 'Umbreon', 'Floette');
let time = 0;
const battle = (patch: Partial<BattleHistoryEntry>): BattleHistoryEntry => ({
  id: String(++time), timestamp: time, myPartyName: 'A', myParty: MINE, opponentParty: party('Dragonite', 'Primarina'),
  mySelection: [], opponentSelection: [], mySelectionOrder: [0, 1, 2], opponentSelectionOrder: [], result: 'win', ...patch,
});

describe('対戦の集計', () => {
  it('選出率・先発・勝率を出す', () => {
    const [s] = partyStats([
      battle({}),
      battle({ mySelectionOrder: [0, 2, 1], result: 'lose' }),
      battle({ mySelectionOrder: [3, 1, 2], result: null }),
      battle({ mySelectionOrder: [], result: 'win' }), // 選出を入れていない対戦は選出率に数えない
    ]);
    expect([s.battles, s.withPicks, s.score]).toEqual([4, 3, { win: 2, lose: 1 }]);
    const garchomp = s.members.find(m => m.build.rosterName === 'Garchomp')!;
    expect(garchomp).toMatchObject({ battles: 3, picked: 2, lead: 2, score: { win: 1, lose: 1 } });
    // 後ろの2体は順番が違っても同じ選出
    expect(s.picks[0]).toEqual({ names: ['Garchomp', 'Toxapex', 'Umbreon'], count: 2, score: { win: 1, lose: 1 } });
  });

  it('古い記録・途中までの相手の選出・ギルガルドの姿の違いを読める', () => {
    const [s] = partyStats([
      battle({ myParty: undefined, mySelectionOrder: undefined, mySelection: party('Garchomp', 'Toxapex'), opponentParty: party('Aegislash Blade'), opponentSelectionOrder: [0] }),
      battle({ opponentParty: party('Aegislash'), result: 'lose' }),
    ]);
    expect(s.opponents).toEqual([{ name: 'Aegislash', met: 2, known: 0, picked: 0, lead: 0, score: { win: 1, lose: 1 } }]);
    expect(s.withPicks).toBe(2);
  });

  it('相手の選出率は、3体ともわかっている対戦だけで出す', () => {
    const opponentParty = party('Dragonite', 'Primarina', 'Heatran', 'Garchomp');
    const [s] = partyStats([
      battle({ opponentParty, opponentSelectionOrder: [1, 0, 2] }),
      battle({ opponentParty, opponentSelectionOrder: [3, 1, 2] }),
      battle({ opponentParty, opponentSelectionOrder: [0] }),
    ]);
    expect(s.withOpponentPicks).toBe(2);
    expect(s.opponents.find(o => o.name === 'Dragonite')).toMatchObject({ met: 3, known: 2, picked: 1, lead: 0 });
    expect(s.opponents.find(o => o.name === 'Primarina')).toMatchObject({ met: 3, known: 2, picked: 2, lead: 1 });
  });

  it('パーティごとに分け、最後に使ったものを先にする', () => {
    expect(partyStats([battle({}), battle({ myPartyName: 'B' })]).map(s => s.name)).toEqual(['B', 'A']);
    expect(winRate({ win: 0, lose: 0 })).toBeNull();
  });
});
