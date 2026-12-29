import type { ChampionsData, PokemonBuild } from '../types';
import { getMegaStone } from '../data/megaStones';
import { getMegaForms } from '../data';

export const megaFormNames = (data: ChampionsData, build: PokemonBuild) => getMegaForms(data.baseStats, build.rosterName).map(f => f.name);

const firstAbility = (data: ChampionsData, name: string) => Object.values(data.roster.find(r => r.name === name)?.abilities ?? {})[0] ?? '';

// メガシンカさせる（formName が空なら元の姿に戻す）。特性と持ち物も合わせ、変えていたタイプは元に戻す
export function withMega(data: ChampionsData, build: PokemonBuild, formName: string): PokemonBuild {
  return {
    ...build, isMega: !!formName, megaFormName: formName, typeOverride: undefined,
    ability: firstAbility(data, formName || build.rosterName),
    item: formName ? getMegaStone(formName)?.en ?? '' : '',
  };
}

// アイコンの2回タップで次に見せる姿。元の姿 → メガ（複数あれば順に） → 元の姿
// 登録してある個体が石を持っていれば、その石のメガだけにする
export function nextForm(forms: string[], build: PokemonBuild, heldStone = ''): string {
  const held = forms.filter(f => heldStone && getMegaStone(f)?.en === heldStone);
  const cycle = held.length ? held : forms;
  return build.isMega ? cycle[cycle.indexOf(build.megaFormName) + 1] ?? '' : cycle[0] ?? '';
}
