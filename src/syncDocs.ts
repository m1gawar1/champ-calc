// AppStore と、端末間で同期する文書の集まりとの相互変換とマージ。
// パーティ・ボックス・対戦記録は1件1文書にして、別々の端末での追加や編集がぶつからないようにする。
// 計算履歴とポケモンの選択履歴は端末ごとのもので、同期しない。
import type { AppStore, BattleHistoryEntry, BoxPokemon, SavedParty } from './store';

export type Json = null | boolean | number | string | Json[] | { [key: string]: Json };
export type Body = { [key: string]: Json };
export type Docs = Record<string, Body>;

const plain = (value: unknown) => JSON.parse(JSON.stringify(value)) as Body;

// 保存先でキーの順番が変わっても同じ内容なら等しいとみなす
function sortKeys(value: Json): Json {
  if (Array.isArray(value)) return value.map(sortKeys);
  if (value === null || typeof value !== 'object') return value;
  return Object.fromEntries(Object.keys(value).sort().map(k => [k, sortKeys(value[k])]));
}
export function sameDoc(a: Body | undefined, b: Body | undefined): boolean {
  if (!a || !b) return a === b;
  return JSON.stringify(sortKeys(a)) === JSON.stringify(sortKeys(b));
}

export function toDocs(store: AppStore): Docs {
  const docs: Docs = {};
  // 初期状態のままなら文書を作らない（初めて開いた端末が、保存済みの内容を空で上書きしないため）
  if (store.activePartyId || store.opponentParty.length > 0) {
    docs.state = plain({ activePartyId: store.activePartyId, opponentParty: store.opponentParty });
  }
  store.myParties.forEach((p, order) => { docs[`party:${p.id}`] = plain({ ...p, order }); });
  store.box.forEach(b => { docs[`box:${b.id}`] = plain(b); });
  store.battleHistory.forEach(b => { docs[`battle:${b.id}`] = plain(b); });
  return docs;
}

export function fromDocs(docs: Docs, local: AppStore): AppStore {
  const list = <T>(kind: string) =>
    Object.keys(docs).filter(id => id.startsWith(`${kind}:`)).sort().map(id => docs[id] as unknown as T);
  const state = docs.state as unknown as Pick<AppStore, 'activePartyId' | 'opponentParty'> | undefined;
  return {
    ...local,
    activePartyId: state?.activePartyId ?? null,
    opponentParty: state?.opponentParty ?? [],
    myParties: list<SavedParty & { order: number }>('party')
      .sort((a, b) => a.order - b.order)
      .map(({ id, name, members }) => ({ id, name, members })),
    box: list<BoxPokemon>('box').sort((a, b) => b.createdAt - a.createdAt),
    battleHistory: list<BattleHistoryEntry>('battle').sort((a, b) => b.timestamp - a.timestamp),
  };
}

// 開いた時点で中身が無い文書は、消したのではなく端末の保存が失われたとみなして保存先から取り直す。
// （消した直後に閉じると戻ることがあるが、全端末から消えるよりよい）
export function startingBase(base: Docs, local: Docs): Docs {
  return Object.fromEntries(Object.entries(base).filter(([id]) => local[id]));
}

// base = この端末が最後に保存先と一致していた内容。
// base から変えた文書はこの端末の変更を残し、それ以外は保存先の内容に合わせる。
export function mergeDocs(local: Docs, base: Docs, remote: Docs): Docs {
  const merged: Docs = {};
  for (const id of new Set([...Object.keys(local), ...Object.keys(remote)])) {
    const doc = sameDoc(local[id], base[id]) ? remote[id] : local[id];
    if (doc) merged[id] = doc;
  }
  return merged;
}

export function changedIds(local: Docs, base: Docs): string[] {
  return [...new Set([...Object.keys(local), ...Object.keys(base)])].filter(id => !sameDoc(local[id], base[id]));
}
