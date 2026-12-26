import { describe, expect, it } from 'vitest';
import { loadData } from '../data';
import { DEFAULT_CONDITIONS, DEFAULT_IVS, DEFAULT_SP, type BattleConditions, type PokemonBuild, type SpAlloc } from '../types';
import { buildResult, calcDamage, koProbability, resolveSide } from './damage';
import { asAttacker, asDefender } from './stance';
import { reverseCalcAttack, reverseCalcDefense } from './reverseCalc';

const data = loadData();

type Options = Partial<Omit<PokemonBuild, 'sp'>> & { sp?: Partial<SpAlloc> };
function build(name: string, { sp, ...rest }: Options = {}): PokemonBuild {
  const megaOf = data.baseStats.find(b => b.name === name)?.megaOf;
  return {
    rosterName: megaOf ?? name, isMega: !!megaOf, megaFormName: megaOf ? name : '',
    nature: 'Hardy', ivs: DEFAULT_IVS, item: '', ability: '', moves: [], ...rest, sp: { ...DEFAULT_SP, ...sp },
  };
}
const side = (name: string, o?: Options) => resolveSide(data, build(name, o))!;
const move = (name: string) => data.moves.find(m => m.name === name)!;
const cond = (c: Partial<BattleConditions> = {}): BattleConditions => ({ ...DEFAULT_CONDITIONS, ...c });
const rolls = (a: ReturnType<typeof side>, d: ReturnType<typeof side>, m: string, c?: Partial<BattleConditions>) =>
  calcDamage(a, d, move(m), cond(c)).hitRolls[0];
const range = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => from + i);

// ゲーム内で実測されたダメージ（最低乱数が出ない不具合は 2026-04-24 に修正済み）
// https://saburoh326.hatenablog.com/entry/2026/04/15/220949
// https://saburoh326.hatenablog.com/entry/2026/04/24/205307
describe('ゲーム内の実測値', () => {
  const skeledirge = side('Skeledirge');
  const reuniclus = side('Reuniclus', { nature: 'Lonely' }); // 防御↓
  const aggron = (atk: number) => side('Aggron', { nature: 'Adamant', sp: { atk } });

  it('前提の実数値が一致する', () => {
    expect(side('Garchomp', { sp: { atk: 32 } }).stats.atk).toBe(182);
    expect(skeledirge.stats).toMatchObject({ def: 120, spd: 95 });
    expect(reuniclus.stats.def).toBe(85);
    expect([aggron(14).stats.atk, aggron(16).stats.atk]).toEqual([158, 160]);
  });
  it('ガブリアスのドラゴンクロー（タイプ一致）', () => {
    expect(rolls(side('Garchomp', { sp: { atk: 32 } }), skeledirge, 'Dragon Claw'))
      .toEqual([69, 70, 70, 72, 72, 73, 75, 75, 76, 76, 78, 78, 79, 79, 81, 82]);
  });
  it('ボスゴドラのすてみタックル（不一致）', () => {
    expect(rolls(aggron(14), reuniclus, 'Double-Edge')).toEqual(range(85, 100));
  });
  it('やわらかいすなを持ったじしん', () => {
    expect(rolls(side('Aggron', { nature: 'Adamant', sp: { atk: 16 }, item: 'Soft Sand' }), reuniclus, 'Earthquake'))
      .toEqual([85, 86, 87, 88, 89, 90, 91, 92, 93, 94, 95, 96, 97, 98, 99, 101]);
  });
  it('いかくで攻撃が1段階下がったとき', () => {
    expect(rolls(aggron(16), reuniclus, 'Double-Edge', { atkRank: -1 }))
      .toEqual([56, 57, 58, 58, 59, 60, 60, 61, 62, 62, 63, 64, 64, 65, 66, 67]);
  });
  it('フェアリーオーラのムーンフォース（いまひとつ）', () => {
    expect(rolls(side('Mega Floette', { nature: 'Modest', sp: { spa: 32 }, ability: 'Fairy Aura' }), skeledirge, 'Moonblast'))
      .toEqual([84, 86, 87, 87, 89, 90, 90, 92, 93, 93, 95, 96, 96, 98, 99, 100]);
  });
});

describe('アプリの設定が計算に反映される', () => {
  const chomp = side('Garchomp', { sp: { atk: 32 } });
  const max = (r: number[]) => r[15];

  it('全ての技と全てのポケモンをエラーなく計算できる', () => {
    const target = side('Snorlax');
    for (const p of data.roster) {
      const attacker = side(p.name, { ability: Object.values(p.abilities)[0] });
      expect(attacker.stats.hp, p.name).toBeGreaterThan(60);
      expect(calcDamage(attacker, target, move('Body Slam'), cond()).hitRolls[0], p.name).toHaveLength(16);
      expect(calcDamage(chomp, attacker, move('Dragon Claw'), cond()).hitRolls[0], p.name).toHaveLength(16);
    }
    for (const m of data.moves) {
      const { hitRolls } = calcDamage(chomp, target, m, cond());
      expect(hitRolls.flat().every(Number.isFinite), m.name).toBe(true);
    }
  });
  it('特性「なし」のとき、エンジンが特性を補わない', () => {
    expect(max(rolls(chomp, side('Rotom'), 'Earthquake'))).toBeGreaterThan(0);
    expect(max(rolls(chomp, side('Rotom', { ability: 'Levitate' }), 'Earthquake'))).toBe(0);
  });
  it('単タイプへのタイプ変更で、元の2つ目のタイプが残らない', () => {
    // ドラゴン/じめん → みず単。くさ技は4倍や等倍でなく2倍
    const r = calcDamage(side('Venusaur'), side('Garchomp', { typeOverride: ['Water'] }), move('Energy Ball'), cond());
    const same = calcDamage(side('Venusaur'), side('Garchomp', { typeOverride: ['Water', 'Normal'] }), move('Energy Ball'), cond());
    expect(r.effectiveness).toBe(2);
    expect(r.hitRolls).toEqual(same.hitRolls);
  });
  it('スカイスキンでタイプが変わり、タイプ強化アイテムもそのタイプに合わせる', () => {
    const mence = (item: string) => side('Mega Salamence', { ability: 'Aerilate', item });
    const r = calcDamage(mence('TypeBoost'), side('Snorlax'), move('Double-Edge'), cond());
    expect(r.moveType).toBe('Flying');
    expect(r.hitRolls).toEqual(calcDamage(mence('Sharp Beak'), side('Snorlax'), move('Double-Edge'), cond()).hitRolls);
  });
  it('半減きのみは効果抜群のときだけ効き、2回目は効かない', () => {
    const heatran = (item: string) => side('Heatran', { item, sp: { hp: 32 } });
    const [bare, berry] = ['', 'ResistBerry'].map(i => buildResult(chomp, heatran(i), move('Earthquake'), cond()));
    expect(berry.maxPercent).toBeLessThan(bare.maxPercent);
    expect(berry.ko2).toBeGreaterThan(koProbability([berry.rolls, berry.rolls], berry.defenderHp) - 1e-9);
    expect(rolls(chomp, side('Snorlax', { item: 'ResistBerry' }), 'Earthquake')).toEqual(rolls(chomp, side('Snorlax'), 'Earthquake'));
  });
  it('雪はこおりタイプの防御、砂はいわタイプの特防を1.5倍にする', () => {
    const ice = side('Glaceon');
    expect(max(rolls(chomp, ice, 'Dragon Claw', { weather: 'hail' }))).toBeLessThan(max(rolls(chomp, ice, 'Dragon Claw')));
    const rock = side('Tyranitar');
    expect(max(rolls(side('Gengar'), rock, 'Sludge Bomb', { weather: 'sand' }))).toBeLessThan(max(rolls(side('Gengar'), rock, 'Sludge Bomb')));
  });
  it('もらいび・しんりょく等・そうだいしょうを状況パネルから効かせられる', () => {
    const lax = side('Snorlax');
    const heatran = side('Mega Heatran', { ability: 'Water Compaction' });
    expect(max(rolls(heatran, lax, 'Magma Storm', { fireBoost: true }))).toBeGreaterThan(max(rolls(heatran, lax, 'Magma Storm')) * 1.4);
    const zard = side('Charizard', { ability: 'Blaze' });
    expect(max(rolls(zard, lax, 'Flamethrower', { atkLowHp: true }))).toBeGreaterThan(max(rolls(zard, lax, 'Flamethrower')) * 1.4);
    const gambit = side('Kingambit', { ability: 'Supreme Overlord' });
    expect(max(rolls(gambit, lax, 'Iron Head', { alliesFainted: 2 }))).toBeGreaterThan(max(rolls(gambit, lax, 'Iron Head')) * 1.1);
  });
  it('連続技はヒットごとに計算し、マルチスケイルは1ヒット目だけ半減する', () => {
    const dnite = side('Dragonite', { ability: 'Multiscale' });
    const r = calcDamage(side('Weavile'), dnite, move('Triple Axel'), cond());
    expect(r.hitRolls).toHaveLength(3);
    expect(max(r.hitRolls[1])).toBeGreaterThan(max(r.hitRolls[0]) * 3); // 威力2倍 × 半減なし
    expect(calcDamage(side('Mega Kangaskhan', { ability: 'Parental Bond' }), dnite, move('Body Slam'), cond()).hitRolls).toHaveLength(2);
  });
  it('倒せる確率は、ヒットごとの乱数を独立に扱う', () => {
    const die = range(1, 16);
    expect(koProbability([die], 16)).toBeCloseTo(1 / 16);
    expect(koProbability([die, die], 32)).toBeCloseTo(1 / 256);
    expect(koProbability([die, die], 2)).toBe(1);
  });
});

describe('逆算', () => {
  const attacker = build('Garchomp', { nature: 'Jolly', sp: { atk: 20 } });
  const defender = build('Skeledirge', { nature: 'Bold', sp: { hp: 32, def: 12 } });
  const dealt = calcDamage(resolveSide(data, attacker)!, resolveSide(data, defender)!, move('Dragon Claw'), cond()).hitRolls[0][7];
  it('防御側・攻撃側とも、実際の振り方が候補に入る', () => {
    const def = reverseCalcDefense(data, attacker, defender, move('Dragon Claw'), cond(), dealt)!;
    expect(def.groups[0].entries.some(e => e.spMin <= 12 && 12 <= e.spMax)).toBe(true); // ずぶとい=補正あり
    const atk = reverseCalcAttack(data, attacker, defender, move('Dragon Claw'), cond(), dealt)!;
    expect(atk.groups[1].entries.some(e => e.spMin <= 20 && 20 <= e.spMax)).toBe(true); // ようき=攻撃は無補正
  });
});

describe('ギルガルドのバトルスイッチ', () => {
  const shield = build('Aegislash', { nature: 'Adamant', sp: { hp: 24, atk: 30, spd: 1, spe: 11 }, ability: 'Stance Change' });
  it('攻撃側ではブレード、防御側ではシールドの実数値になる', () => {
    const blade = asAttacker(shield);
    expect(resolveSide(data, blade)!.stats).toMatchObject({ hp: 159, atk: 209, def: 70, spd: 71 });
    expect(resolveSide(data, asDefender(blade))!.stats).toMatchObject({ hp: 159, atk: 110, def: 160, spd: 161 });
  });
});

it('相手の持ち物が未入力でもポルターガイストを計算する', () => {
  const attacker = side('Aegislash Blade', { sp: { atk: 32 } });
  expect(rolls(attacker, side('Toxapex'), 'Poltergeist')).toEqual(rolls(attacker, side('Toxapex', { item: 'Leftovers' }), 'Poltergeist'));
  expect(rolls(attacker, side('Toxapex'), 'Poltergeist')[0]).toBeGreaterThan(0);
});
