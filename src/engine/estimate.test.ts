import { expect, test } from 'vitest';
import { loadData } from '../data';
import { DEFAULT_CONDITIONS, DEFAULT_IVS, DEFAULT_SP, type PokemonBuild } from '../types';
import { calcDamage, resolveSide } from './damage';
import { estimate, type Candidate, type Observation } from './estimate';

const data = loadData();
const build = (rosterName: string, extra: Partial<PokemonBuild> = {}): PokemonBuild => ({
  rosterName, isMega: false, megaFormName: '', nature: 'Hardy', ivs: DEFAULT_IVS, sp: DEFAULT_SP, item: '', ability: '', moves: [], ...extra,
});
const move = (name: string) => data.moves.find(m => m.name === name)!;
const cond = DEFAULT_CONDITIONS;
const roll = (a: PokemonBuild, d: PokemonBuild, name: string, i: number) => calcDamage(resolveSide(data, a)!, resolveSide(data, d)!, move(name), cond).hitRolls[0][i];
const hippo = build('Hippowdon', { nature: 'Impish', sp: { ...DEFAULT_SP, hp: 32, def: 32 } });
const hippoHp = resolveSide(data, hippo)!.stats.hp;
const rates = { 'Choice Specs': 7, 'Sitrus Berry': 17, 'Assault Vest': 60 };
const run = (attacker: PokemonBuild, defender: PokemonBuild, name: string, target: 'attacker' | 'defender', observation: Observation) =>
  estimate({ data, attacker, defender, move: move(name), cond, target, observation, itemRates: rates })!;
const labels = (c: Candidate[]) => c.map(x => [x.item, x.fits.map(f => f.label)]);

test('受けた数字から、実際の振り方と持ち物が候補に入る', () => {
  const real = build('Primarina', { sp: { ...DEFAULT_SP, spa: 32 }, statMult: { spa: 1.1 } });
  for (const item of ['', 'Choice Specs']) for (const i of [0, 8, 15]) {
    const taken = roll({ ...real, item }, hippo, 'Moonblast', i);
    const r = run(build('Primarina'), hippo, 'Moonblast', 'attacker', { unit: 'hp', before: hippoHp, after: hippoHp - taken });
    if (r.kind !== 'fit') throw new Error('候補なし');
    expect(r.candidates.find(c => c.item === item)!.fits.map(f => f.label)).toContain('C特化');
  }
});

test('与えた％から、相手の耐久の振り方が候補に入る', () => {
  const chomp = build('Garchomp', { nature: 'Jolly', sp: { ...DEFAULT_SP, atk: 32 } });
  const bulky = build('Primarina', { sp: { ...DEFAULT_SP, hp: 32, def: 32 }, statMult: { def: 1.1 } });
  const hp = resolveSide(data, bulky)!.stats.hp;
  const after = Math.floor((hp - roll(chomp, bulky, 'Earthquake', 7)) / hp * 100);
  const r = run(chomp, build('Primarina'), 'Earthquake', 'defender', { unit: 'pct', before: 100, after });
  if (r.kind !== 'fit') throw new Error('候補なし');
  expect(labels(r.candidates)[0][1]).toContain('HB特化');
  expect(labels(r.candidates)[0][1]).not.toContain('無振り');
});

test('特性がわからなければ、ダメージに関わる特性も候補にする', () => {
  const chomp = build('Garchomp', { nature: 'Jolly', sp: { ...DEFAULT_SP, atk: 32 } });
  const real = build('Dragonite', { ability: 'Multiscale' });
  const hp = resolveSide(data, real)!.stats.hp;
  const after = Math.floor((hp - roll(chomp, real, 'Dragon Claw', 7)) / hp * 100);
  const r = run(chomp, build('Dragonite'), 'Dragon Claw', 'defender', { unit: 'pct', before: 100, after });
  if (r.kind !== 'fit') throw new Error('候補なし');
  expect(r.candidates.find(c => c.ability === 'Multiscale')!.fits.map(f => f.label)).toContain('無振り');
});

test('どの振り方でも合わない数字は、大きすぎるか小さすぎるかを返す', () => {
  const at = (after: number) => run(build('Primarina'), hippo, 'Aqua Jet', 'attacker', { unit: 'hp', before: hippoHp, after });
  expect(at(1)).toMatchObject({ kind: 'none', tooBig: true });
  expect(at(hippoHp - 1)).toMatchObject({ kind: 'none', tooBig: false });
});

test('相手の振り方だけでは決まらない技は逆算しない', () => {
  expect(estimate({ data, attacker: build('Umbreon'), defender: hippo, move: move('Foul Play'), cond, target: 'attacker', observation: { unit: 'hp', before: 100, after: 50 }, itemRates: {} })).toBeNull();
});
