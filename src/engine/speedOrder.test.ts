import { expect, test } from 'vitest';
import { loadData } from '../data';
import { DEFAULT_IVS, DEFAULT_SP, type PokemonBuild } from '../types';
import { NO_TWEAK, rowId, speedOrder, type Side, type SpeedOrderOptions } from './speedOrder';

const data = loadData();
const build = (rosterName: string, extra: Partial<PokemonBuild> = {}): PokemonBuild => ({
  rosterName, isMega: false, megaFormName: '', nature: 'Hardy', ivs: DEFAULT_IVS, sp: DEFAULT_SP, item: '', ability: '', moves: [], ...extra,
});
const garchomp = build('Garchomp', {
  isMega: true, megaFormName: 'Mega Garchomp Z', item: 'Garchompite Z', nature: 'Timid', sp: { ...DEFAULT_SP, spe: 32 },
});
const order = (side: Side, builds: (PokemonBuild | null)[], o: Partial<SpeedOrderOptions> = {}) =>
  speedOrder(data, side, builds, { mega: true, line: 'fastest', tweaks: {}, tailwind: { my: false, opp: false }, trickRoom: false, ...o });
const short = (...args: Parameters<typeof order>) => order(...args).map(r => [r.formName, r.speed]);
const tweak = (side: Side, name: string, t: object) => ({ tweaks: { [rowId(side, name)]: { ...NO_TWEAK, ...t } } });

test('1体1枠で速い順に並び、メガ前後を全体でも1体ずつでも変えられる', () => {
  const team = [build('Hippowdon'), null, garchomp];
  expect(short('my', team)).toEqual([['Mega Garchomp Z', 223], ['Hippowdon', 67]]);
  expect(short('my', team, { mega: false })).toEqual([['Garchomp', 169], ['Hippowdon', 67]]);
  expect(short('my', team, tweak('my', 'Garchomp', { form: 'Garchomp' }))[0]).toEqual(['Garchomp', 169]);
});

test('相手のメガは、わかっていなければ候補を全部選べて、最初は一番速いもの', () => {
  expect(order('opp', [build('Garchomp')])[0]).toMatchObject({ formName: 'Mega Garchomp Z', forms: ['Mega Garchomp Z', 'Mega Garchomp', 'Garchomp'] });
  expect(order('opp', [garchomp])[0].forms).toEqual(['Mega Garchomp Z', 'Garchomp']);
});

test('相手の最速・準速は1体ずつ変えられる', () => {
  expect(short('opp', [build('Hippowdon'), build('Toxapex')], { ...tweak('opp', 'Hippowdon', { line: 'neutral' }) }))
    .toEqual([['Toxapex', 95], ['Hippowdon', 67]]);
});

test('スカーフはメガ前にだけ効く', () => {
  expect(short('opp', [garchomp], tweak('opp', 'Garchomp', { scarf: true }))).toEqual([['Mega Garchomp Z', 223]]);
  expect(short('opp', [garchomp], { mega: false, ...tweak('opp', 'Garchomp', { scarf: true }) })).toEqual([['Garchomp', 253]]);
});

test('おいかぜは片側だけ、トリックルームは遅い順', () => {
  const o = { mega: false, tailwind: { my: true, opp: false }, trickRoom: true };
  expect(short('my', [garchomp, build('Hippowdon')], o)).toEqual([['Hippowdon', 134], ['Garchomp', 338]]);
  expect(short('opp', [build('Hippowdon')], o)).toEqual([['Hippowdon', 108]]);
});
