// ギルガルドのバトルスイッチ。攻撃技を出すときは必ずブレード、場に出た直後はシールドになる。
import type { PokemonBuild } from '../types';

const SHIELD = 'Aegislash';
const BLADE = 'Aegislash Blade';

function withForm(build: PokemonBuild, from: string, to: string): PokemonBuild {
  return build.rosterName === from ? { ...build, rosterName: to } : build;
}
export const asAttacker = (build: PokemonBuild) => withForm(build, SHIELD, BLADE);
export const asDefender = (build: PokemonBuild) => withForm(build, BLADE, SHIELD);
// フォルムの違いを除いて同じポケモンかどうか
export const sameSpecies = (a: string, b: string) => (a === BLADE ? SHIELD : a) === (b === BLADE ? SHIELD : b);
