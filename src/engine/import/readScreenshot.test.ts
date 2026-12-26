import { describe, expect, it } from 'vitest';
import { loadData } from '../../data';
import { buildPrompt, toImportResult } from './readScreenshot';

const data = loadData();
const garchomp = {
  name: 'ガブリアス', types: ['ドラゴン', 'じめん'], gender: '♂', ability: 'さめはだ', item: 'ガブリアスナイトZ',
  moves: ['りゅうせいぐん', 'かえんほうしゃ', 'だいちのちから', 'ステルスロック'],
  stats: { hp: 185, atk: 135, def: 115, spa: 132, spd: 105, spe: 169 },
  sp: { hp: 2, atk: 0, def: 0, spa: 32, spd: 0, spe: 32 }, up: 'spe', down: 'atk',
};
const select = (...pokemon: object[]) => toImportResult({ screen: 'select', pokemon }, data)!;
const team = (...pokemon: object[]) => toImportResult({ screen: 'team', pokemon }, data)!;

describe('スクショの読み取り結果', () => {
  it('チーム画面から持ち物・技・性格・SPまで登録する', () => {
    const { kind, members, warnings } = team(garchomp);
    expect(kind).toBe('team');
    expect(warnings).toEqual([]);
    expect(members[0]).toMatchObject({
      rosterName: 'Garchomp', isMega: true, megaFormName: 'Mega Garchomp Z', nature: 'Timid',
      moves: ['Draco Meteor', 'Flamethrower', 'Earth Power', 'Stealth Rock'], sp: garchomp.sp,
    });
  });
  it('SPを読み間違えると、実数値と合わないことを知らせる', () => {
    expect(team({ ...garchomp, sp: { ...garchomp.sp, hp: 12, spa: 22 } }).warnings)
      .toEqual(['ガブリアス: HP・特攻が画面の実数値と合いません']);
  });
  it('選出画面の相手6体を登録する', () => {
    const { kind, members, warnings } = select(
      { name: 'ムクホーク', types: ['ノーマル', 'ひこう'] }, { name: 'セグレイブ', types: ['ドラゴン', 'こおり'] },
      { name: 'カイリュー', types: ['ドラゴン', 'ひこう'] }, { name: 'ガオガエン', types: ['ほのお', 'あく'] },
      { name: 'ゴリランダー', types: ['くさ'] }, { name: 'オーロンゲ', types: ['あく', 'フェアリー'] },
    );
    expect(kind).toBe('opponent');
    expect(warnings).toEqual([]);
    expect(members.map(m => m.rosterName))
      .toEqual(['Staraptor', 'Baxcalibur', 'Dragonite', 'Incineroar', 'Rillaboom', 'Grimmsnarl']);
  });
  it('同じ名前のフォーム違いをタイプと性別で見分ける', () => {
    expect(select(
      { name: 'キュウコン', types: ['こおり', 'フェアリー'] }, { name: 'キュウコン', types: ['ほのお'] },
      { name: 'ロトム', types: ['でんき', 'みず'] }, { name: 'フラエッテ', types: ['フェアリー'] },
      { name: 'イダイトウ', types: ['みず', 'ゴースト'], gender: '♀' }, { name: 'ギルガルド', types: ['はがね', 'ゴースト'] },
    ).members.map(m => m.rosterName))
      .toEqual(['Alolan Ninetales', 'Ninetales', 'Wash Rotom', 'Floette', 'Basculegion F', 'Aegislash']);
  });
  it('分からないポケモンは空けて、怪しいものは知らせる', () => {
    const { members, warnings } = select({ name: '', types: ['みず'] }, { name: 'カイリュー', types: ['みず'] });
    expect(members.map(m => m.rosterName)).toEqual(['', 'Dragonite']);
    expect(warnings).toEqual(['1体目が分かりません', 'カイリュー: タイプのアイコンと合いません']);
  });
  it('関係のない画像や形の崩れた答えは登録しない', () => {
    for (const answer of [{ screen: 'other' }, null, 'x', { screen: 'team' }, { screen: 'select', pokemon: [{}] }]) {
      expect(toImportResult(answer, data)).toBeNull();
    }
  });
  it('指示文に全ポケモンの名前が入る', () => {
    expect(buildPrompt(data)).toContain('オーロンゲ');
  });
});
