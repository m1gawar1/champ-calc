import { expect, test } from 'vitest';
import { assumeMaxOffence } from './opponent';
import type { PokemonBuild } from './types';

const zero = { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 };
const blank: PokemonBuild = {
  rosterName: 'Garchomp', isMega: false, megaFormName: '', nature: 'Hardy',
  ivs: { hp: 31, atk: 31, def: 31, spa: 31, spd: 31, spe: 31 }, sp: zero, item: '', ability: '', moves: [],
};

test('振り方がわからない相手は A・C とも特化にし、耐久の入力は残す', () => {
  const b = assumeMaxOffence({ ...blank, sp: { ...zero, hp: 32 } });
  expect(b.sp).toEqual({ ...zero, hp: 32, atk: 32, spa: 32 });
  expect(b.statMult).toEqual({ atk: 1.1, spa: 1.1 });
});

test('自分で入れた数字や性格は変えない', () => {
  for (const b of [
    { ...blank, sp: { ...zero, atk: 10 } },
    { ...blank, statMult: { atk: 1 } },
    { ...blank, nature: 'Jolly' },
    { ...blank, rosterName: '' },
  ]) expect(assumeMaxOffence(b)).toBe(b);
});
