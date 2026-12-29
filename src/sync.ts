// アーティファクトとして開いたときだけ、パーティなどを保存先（claude.use('db')）と同期する。
// ふつうのWebアプリとして開いたときは window.claude が無いので、何もせず localStorage だけを使う。
import { useEffect, useRef, useState } from 'react';
import type { Collection } from './claude';
import { saveStore, type AppStore } from './store';
import { readLocalJson, writeLocal } from './storage';
import { changedIds, fromDocs, mergeDocs, sameDoc, startingBase, toDocs, type Body, type Docs } from './syncDocs';

export type SyncStatus = 'local' | 'connecting' | 'saving' | 'synced' | 'error';
export const SYNC_LABEL: Record<SyncStatus, string> = {
  local: 'この端末だけに保存',
  connecting: '接続中…',
  saving: '保存中…',
  synced: '全端末で共有中',
  error: '共有できていません（この端末には保存済み）',
};

const BASE_KEY = 'champ_sync_v1';
const COLLECTION = 'store';
const WRITE_DELAY = 600;
const RETRY_DELAY = 8000;

export function useSync(store: AppStore, applyRemote: (merge: (store: AppStore) => AppStore) => void): SyncStatus {
  const [status, setStatus] = useState<SyncStatus>(() => (window.claude ? 'connecting' : 'local'));
  const latest = useRef(store);
  const schedule = useRef<(delay: number) => void>(() => {});

  useEffect(() => {
    latest.current = store;
    schedule.current(WRITE_DELAY);
  }, [store]);

  useEffect(() => {
    if (!window.claude) return;
    let base = startingBase(readLocalJson<Docs>(BASE_KEY) ?? {}, toDocs(latest.current));
    let closed = false;
    let ready = false;      // 保存先の内容を一度読むまでは書き込まない
    let writing = false;
    let held: Docs | null = null; // 書き込み中に届いた内容
    let timer = 0;
    let unsubscribe = () => {};
    let collection: Collection;

    const setBase = (next: Docs) => { base = next; writeLocal(BASE_KEY, JSON.stringify(next)); };

    function receive(remote: Docs) {
      const previous = base;
      const merge = (current: AppStore) => {
        const local = toDocs(current);
        const merged = mergeDocs(local, previous, remote);
        return changedIds(merged, local).length ? fromDocs(merged, current) : current;
      };
      latest.current = merge(latest.current);
      // 控えだけが先に進むと、次に開いたとき「この端末で消した」と誤解するので、必ず中身を先に保存する
      saveStore(latest.current);
      setBase(remote);
      applyRemote(merge);
      schedule.current(0);
    }

    async function flush() {
      if (!ready || writing || closed) return;
      const pending = changedIds(toDocs(latest.current), base);
      if (pending.length === 0) { setStatus('synced'); return; }
      writing = true;
      setStatus('saving');
      let failed = false;
      for (const id of pending) {
        const doc = toDocs(latest.current)[id];
        if (sameDoc(doc, base[id])) continue;
        try {
          await (doc ? collection.doc(id).set(doc) : collection.doc(id).delete());
          const next = { ...base };
          if (doc) next[id] = doc; else delete next[id];
          setBase(next);
        } catch {
          failed = true;
          break;
        }
      }
      writing = false;
      if (closed) return;
      if (failed) { setStatus('error'); schedule.current(RETRY_DELAY); return; }
      if (held) { const remote = held; held = null; receive(remote); return; }
      schedule.current(0);
    }

    schedule.current = delay => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => void flush(), delay);
    };

    window.claude.use('db').then(db => {
      if (closed) return;
      if (!db) { setStatus('error'); return; }
      collection = db.collection(COLLECTION);
      unsubscribe = collection.onSnapshot(snapshot => {
        // 確定していない内容（前回の控えや、自分の書き込みの途中経過）では判断しない
        if (snapshot.metadata.fromCache || snapshot.metadata.hasPendingWrites) return;
        const remote: Docs = Object.fromEntries(snapshot.docs.map(d => [d.id, d.data() as Body]));
        ready = true;
        if (writing) held = remote; else receive(remote);
      }, () => { ready = false; setStatus('error'); });
    }).catch(() => setStatus('error'));

    return () => { closed = true; window.clearTimeout(timer); unsubscribe(); schedule.current = () => {}; };
  }, [applyRemote]);

  return status;
}
