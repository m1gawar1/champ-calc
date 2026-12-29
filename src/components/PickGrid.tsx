import { PICK_LIMIT } from '../battleDraft';
import { displayPokemonName } from '../i18n';
import { getSpriteUrl } from '../sprites';
import { useTheme } from '../theme';
import type { PokemonBuild } from '../types';

// 6体から選出を出した順にタップで選ぶ
export function PickGrid({ title, members, picks, accent, onPick }: {
  title: string; members: PokemonBuild[]; picks: string[]; accent: string; onPick: (name: string, at: number) => void;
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
            <button key={m.rosterName} onClick={e => onPick(m.rosterName, e.timeStamp)}
              aria-label={displayPokemonName(name)} aria-pressed={selected}
              style={{
                position: 'relative', aspectRatio: '1', padding: 0, borderRadius: 12, border: 'none', cursor: 'pointer', touchAction: 'manipulation',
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
