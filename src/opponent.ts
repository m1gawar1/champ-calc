import type { PokemonBuild } from './types';

// 相手の振り方はわからないので、攻撃側に回ったときは A・C とも特化（SP32・性格補正1.1）と仮定する。
// 自分で数字や性格を入れてあるときはそのまま使う。
export function assumeMaxOffence(build: PokemonBuild): PokemonBuild {
  const { sp, statMult } = build;
  const known = sp.atk > 0 || sp.spa > 0 || statMult?.atk !== undefined || statMult?.spa !== undefined || build.nature !== 'Hardy';
  if (!build.rosterName || known) return build;
  return { ...build, sp: { ...sp, atk: 32, spa: 32 }, statMult: { ...statMult, atk: 1.1, spa: 1.1 } };
}
