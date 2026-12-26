import { describe, expect, it } from 'vitest';
import type { AppStore } from './store';
import { opponentBuild } from './store';
import { changedIds, fromDocs, mergeDocs, sameDoc, startingBase, toDocs } from './syncDocs';

const empty: AppStore = {
  myParties: [], opponentParty: [], activePartyId: null, pokemonHistory: [], calcHistory: [], battleHistory: [], box: [],
};
const party = (id: string, name = id) => ({ id, name, members: [opponentBuild('Garchomp'), null, null, null, null, null] });
const full: AppStore = {
  ...empty, activePartyId: 'a', opponentParty: [opponentBuild('Gliscor')], myParties: [party('b'), party('a')],
  box: [{ id: 'y', build: opponentBuild('Aegislash'), createdAt: 2 }, { id: 'x', build: opponentBuild('Gliscor'), createdAt: 1 }],
};

describe('端末間の同期', () => {
  it('文書にして戻しても同じ内容になる', () => {
    expect(fromDocs(toDocs(full), empty)).toEqual(full);
  });
  it('初めて開いた端末は、保存済みの内容をそのまま受け取る', () => {
    const remote = toDocs(full);
    expect(mergeDocs(toDocs(empty), {}, remote)).toEqual(remote);
  });
  it('端末の保存が失われて控えだけ残っていても、保存先の内容を消さない', () => {
    const remote = toDocs(full);
    const local = toDocs(empty);
    expect(mergeDocs(local, startingBase(remote, local), remote)).toEqual(remote);
  });
  it('別々の端末で足したパーティが両方残る', () => {
    const base = toDocs({ ...empty, myParties: [party('a')] });
    const local = toDocs({ ...empty, myParties: [party('a'), party('phone')] });
    const remote = toDocs({ ...empty, myParties: [party('a'), party('ipad')] });
    expect(Object.keys(mergeDocs(local, base, remote)).sort()).toEqual(['party:a', 'party:ipad', 'party:phone']);
  });
  it('この端末で消したものは戻らず、他の端末で消したものは消える', () => {
    const base = toDocs({ ...empty, myParties: [party('a'), party('b')] });
    const withoutB = { 'party:a': base['party:a'] };
    const withoutA = { 'party:b': base['party:b'] };
    expect(Object.keys(mergeDocs(withoutB, base, base))).toEqual(['party:a']);
    expect(Object.keys(mergeDocs(base, base, withoutA))).toEqual(['party:b']);
  });
  it('この端末の未保存の編集は、保存先の古い内容で上書きされない', () => {
    const base = toDocs({ ...empty, myParties: [party('a', '旧')] });
    const local = toDocs({ ...empty, myParties: [party('a', '新')] });
    expect(mergeDocs(local, base, base)).toEqual(local);
    expect(changedIds(local, base)).toEqual(['party:a']);
  });
  it('キーの順番だけの違いは変更とみなさない', () => {
    expect(sameDoc({ a: 1, b: { c: 1, d: 2 } }, { b: { d: 2, c: 1 }, a: 1 })).toBe(true);
  });
});
