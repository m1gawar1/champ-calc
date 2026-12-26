import { expect, test } from 'vitest';
import { loadData } from '../data';
import { DEFAULT_IVS, DEFAULT_SP, type PokemonBuild } from '../types';
import { groupByPokemon, NO_TWEAK, rowId, speedOrder, type SpeedOrderOptions } from './speedOrder';

const data = loadData();
const build = (rosterName: string, extra: Partial<PokemonBuild> = {}): PokemonBuild => ({
  rosterName, isMega: false, megaFormName: '', nature: 'Hardy', ivs: DEFAULT_IVS, sp: DEFAULT_SP, item: '', ability: '', moves: [], ...extra,
});
const garchomp = build('Garchomp', {
  isMega: true, megaFormName: 'Mega Garchomp Z', item: 'Garchompite Z', nature: 'Timid', sp: { ...DEFAULT_SP, spe: 32 },
});
const order = (my: (PokemonBuild | null)[], opp: PokemonBuild[], o: Partial<SpeedOrderOptions> = {}) =>
  speedOrder(data, my, opp, { forms: 'both', line: 'fastest', tweaks: {}, tailwind: { my: false, opp: false }, trickRoom: false, ...o })
    .map(r => [r.formName, r.speed]);

test('自分はメガ前後の両方が、速い順に並ぶ', () => {
  expect(order([garchomp, null], [build('Hippowdon')])).toEqual([['Mega Garchomp Z', 223], ['Garchomp', 169], ['Hippowdon', 108]]);
});

test('メガ前・メガ後だけに絞れる', () => {
  expect(order([garchomp], [], { forms: 'base' })).toEqual([['Garchomp', 169]]);
  expect(order([garchomp], [], { forms: 'mega' })).toEqual([['Mega Garchomp Z', 223]]);
});

test('相手のメガは、わかっていなければ候補を全部出す', () => {
  expect(order([], [build('Garchomp')]).map(r => r[0]).sort()).toEqual(['Garchomp', 'Mega Garchomp', 'Mega Garchomp Z']);
  expect(order([], [garchomp]).map(r => r[0]).sort()).toEqual(['Garchomp', 'Mega Garchomp Z']);
});

test('1体ごとの補正。スカーフはメガ前にだけ効く', () => {
  const tweaks = { [rowId('opp', 'Garchomp')]: { ...NO_TWEAK, scarf: true, line: 'fast' as const } };
  expect(order([], [garchomp], { tweaks })).toEqual([['Garchomp', 253], ['Mega Garchomp Z', 223]]);
  expect(order([], [build('Garchomp')], { tweaks, forms: 'base' })).toEqual([['Garchomp', 231]]);
});

test('おいかぜは片側だけ、トリックルームは遅い順', () => {
  expect(order([build('Hippowdon', { nature: 'Impish' })], [build('Garchomp')], { forms: 'base', tailwind: { my: true, opp: false }, trickRoom: true }))
    .toEqual([['Hippowdon', 134], ['Garchomp', 169]]);
});

test('側ごとに1体1枠で、一番速い姿の順にまとめる', () => {
  const rows = speedOrder(data, [build('Hippowdon'), build('Meowscarada', { sp: { ...DEFAULT_SP, spe: 32 } }), garchomp], [build('Toxapex')],
    { forms: 'both', line: 'fastest', tweaks: {}, tailwind: { my: false, opp: false }, trickRoom: false });
  expect(groupByPokemon(rows, 'my').map(g => g.map(r => r.formName)))
    .toEqual([['Mega Garchomp Z', 'Garchomp'], ['Meowscarada'], ['Hippowdon']]);
});
