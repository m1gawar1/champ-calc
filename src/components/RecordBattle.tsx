import { useState } from 'react';
import { createPortal } from 'react-dom';
import { currentDraft, EMPTY_DRAFT, loadDraft, PICK_LIMIT, saveDraft, togglePick, type BattleDraft } from '../battleDraft';
import { displayPokemonName } from '../i18n';
import { getSpriteUrl } from '../sprites';
import { addBattleHistory, BATTLE_LIMIT, setBattleNote, type AppStore, type BattleHistoryEntry } from '../store';
import { useTheme } from '../theme';
import type { PokemonBuild } from '../types';
import { BattleNote } from './BattleNote';
import { Glass } from './Glass';

type Result = BattleHistoryEntry['result'];
const RESULTS: { value: Result; label: string }[] = [
  { value: 'win', label: '勝ち' }, { value: 'lose', label: '負け' }, { value: null, label: '勝敗なし' },
];

function PickGrid({ title, members, picks, accent, onPick }: {
  title: string; members: PokemonBuild[]; picks: string[]; accent: string; onPick: (name: string) => void;
}) {
  const t = useTheme();
  return (
    <div style={{ marginBottom: 14 }}>
      <div style={{ fontSize: 12, fontWeight: 700, color: accent, marginBottom: 6 }}>{title} {picks.length}/{PICK_LIMIT}</div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, minmax(0, 1fr))', gap: 5 }}>
        {members.map(m => {
          const order = picks.indexOf(m.rosterName);
          const selected = order >= 0;
          const name = m.isMega && m.megaFormName ? m.megaFormName : m.rosterName;
          return (
            <button key={m.rosterName} onClick={() => onPick(m.rosterName)}
              aria-label={displayPokemonName(name)} aria-pressed={selected}
              style={{
                position: 'relative', aspectRatio: '1', padding: 0, borderRadius: 12, border: 'none', cursor: 'pointer',
                background: t.glassChip,
                boxShadow: selected ? `inset 0 0 0 2px ${accent}` : `inset 0 0 0 0.5px ${t.btnSoftRim}`,
                opacity: !selected && picks.length >= PICK_LIMIT ? 0.4 : 1,
              }}>
              <img src={getSpriteUrl(name)} alt="" style={{ width: '88%', height: '88%', margin: 'auto', objectFit: 'contain', imageRendering: 'pixelated' }} />
              {selected && (
                <span style={{
                  position: 'absolute', top: 3, left: 3, width: 17, height: 17, borderRadius: 99, background: accent, color: '#fff',
                  fontSize: 11, fontWeight: 800, display: 'flex', alignItems: 'center', justifyContent: 'center',
                }}>{order + 1}</span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}

// ダメ計の画面から対戦を記録する。選出は対戦中に入れておけて、勝敗を押した時点で保存される
export function RecordBattle({ store, onChange }: { store: AppStore; onChange: (update: (store: AppStore) => AppStore) => void }) {
  const t = useTheme();
  const [open, setOpen] = useState(false);
  const [stored, setStored] = useState<BattleDraft>(loadDraft);
  const [saved, setSaved] = useState<{ id: string; result: Result; opponentParty: PokemonBuild[]; draft: BattleDraft } | null>(null);

  const party = store.myParties.find(p => p.id === store.activePartyId);
  const mine = (party?.members ?? []).filter((m): m is PokemonBuild => !!m?.rosterName);
  const theirs = store.opponentParty.filter(m => m.rosterName);
  const draft = currentDraft(stored, mine.map(m => m.rosterName), theirs.map(m => m.rosterName));

  function changeDraft(next: BattleDraft) {
    setStored(next);
    saveDraft(next);
  }

  function record(result: Result) {
    const order = (members: PokemonBuild[], picks: string[]) => picks.map(name => members.findIndex(m => m.rosterName === name));
    const next = addBattleHistory(store, {
      myParty: mine, myPartyName: party?.name ?? '', opponentParty: theirs,
      // 選出は番号だけで分かるので、同じ内容を重ねて保存しない（端末の保存容量のため）
      mySelection: [], opponentSelection: [],
      mySelectionOrder: order(mine, draft.mine), opponentSelectionOrder: order(theirs, draft.theirs),
      result,
    });
    const entry = next.battleHistory[0];
    onChange(prev => ({ ...prev, battleHistory: [entry, ...prev.battleHistory].slice(0, BATTLE_LIMIT), opponentParty: [] }));
    setSaved({ id: entry.id, result, opponentParty: store.opponentParty, draft });
    changeDraft(EMPTY_DRAFT);
    setOpen(false);
  }

  function undo() {
    if (!saved) return;
    onChange(prev => ({
      ...prev, opponentParty: saved.opponentParty, battleHistory: prev.battleHistory.filter(b => b.id !== saved.id),
    }));
    changeDraft(saved.draft);
    setSaved(null);
  }

  if (theirs.length === 0) {
    if (!saved) return null;
    const entry = store.battleHistory.find(b => b.id === saved.id);
    const label = RESULTS.find(r => r.value === saved.result)!.label;
    return (
      <div style={{ marginTop: 10 }}>
      <div role="status" style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 4, fontSize: 13, color: t.textMuted }}>
        <span>「{label}」で記録しました</span>
        <button onClick={undo} style={{ background: 'none', border: 'none', padding: '6px 4px', color: t.accentAtk, fontSize: 13, fontWeight: 700, cursor: 'pointer' }}>取り消す</button>
      </div>
      {entry && <BattleNote value={entry.note ?? ''} suggest={saved.result === 'lose'} onChange={note => onChange(prev => setBattleNote(prev, saved.id, note))} />}
      </div>
    );
  }
  if (mine.length === 0) return null;

  const picked = draft.mine.length + draft.theirs.length > 0;
  return (
    <>
      <button onClick={() => { setSaved(null); setOpen(true); }}
        style={{
          width: '100%', minHeight: 40, marginTop: 10, borderRadius: 8, cursor: 'pointer', fontFamily: 'inherit',
          background: t.glassChip, border: `1px solid ${t.rim}`, color: t.text, fontSize: 13, fontWeight: 700,
        }}>
        対戦を記録{picked && `（選出 自分${draft.mine.length}・相手${draft.theirs.length}）`}
      </button>
      {open && createPortal(
        <div onClick={() => setOpen(false)} style={{
          position: 'fixed', inset: 0, zIndex: 1000, background: 'rgba(0,0,0,0.5)',
          display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16,
        }}>
          <div role="dialog" aria-label="対戦を記録" onClick={e => e.stopPropagation()} style={{ width: '100%', maxWidth: 460 }}>
            <Glass tint={t.glassTint} radius={18} padding={18}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
                <span style={{ fontSize: 16, fontWeight: 800, color: t.text }}>対戦を記録</span>
                <button onClick={() => setOpen(false)} style={{ background: 'none', border: 'none', color: t.textMuted, fontSize: 13, fontWeight: 700, padding: '6px 4px', cursor: 'pointer' }}>閉じる</button>
              </div>
              <PickGrid title="自分の選出" members={mine} picks={draft.mine} accent={t.accentAtk}
                onPick={name => changeDraft({ ...draft, mine: togglePick(draft.mine, name) })} />
              <PickGrid title="相手の選出" members={theirs} picks={draft.theirs} accent={t.accentDef}
                onPick={name => changeDraft({ ...draft, theirs: togglePick(draft.theirs, name) })} />
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 0.8fr', gap: 8 }}>
                {RESULTS.map(({ value, label }) => (
                  <button key={label} onClick={() => record(value)}
                    style={{
                      minHeight: 48, borderRadius: 10, cursor: 'pointer', fontFamily: 'inherit',
                      background: value === null ? t.glassChip : value === 'win' ? 'rgba(90,200,250,0.3)' : 'rgba(255,110,110,0.3)',
                      border: `1px solid ${value === null ? t.rim : value === 'win' ? t.accentAtk : t.accentDef}`,
                      color: value === null ? t.textMuted : t.text, fontSize: value === null ? 12 : 16, fontWeight: 800,
                    }}>{label}</button>
                ))}
              </div>
              <p style={{ margin: '10px 0 0', fontSize: 11, lineHeight: 1.6, color: t.textMuted }}>
                選出は出した順にタップ。途中で閉じても残ります。勝敗を押すと保存されます。
              </p>
            </Glass>
          </div>
        </div>,
        document.getElementById('root')!,
      )}
    </>
  );
}
