import { useTheme, useThemeName } from '../theme';

// ─── ランクステッパー ───
export function RankStepper({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  const t = useTheme();
  const btnStyle = (disabled: boolean): React.CSSProperties => ({
    width: 28, height: 28, borderRadius: 8,
    background: t.glassChip, border: `0.5px solid ${t.rim}`,
    color: disabled ? t.textWeak : t.text,
    fontSize: 16, fontWeight: 700, cursor: disabled ? 'default' : 'pointer',
    display: 'flex', alignItems: 'center', justifyContent: 'center',
    transition: 'opacity 0.15s',
    opacity: disabled ? 0.4 : 1,
    flexShrink: 0,
  });
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
      <button style={btnStyle(value <= -6)} onClick={() => onChange(Math.max(-6, value - 1))}>−</button>
      <span style={{
        width: 28, textAlign: 'center',
        fontSize: 14, fontWeight: 800,
        color: value > 0 ? 'rgba(80,220,160,0.95)' : value < 0 ? 'rgba(255,110,110,0.95)' : t.text,
      }}>
        {value > 0 ? `+${value}` : value}
      </span>
      <button style={btnStyle(value >= 6)} onClick={() => onChange(Math.min(6, value + 1))}>＋</button>
    </div>
  );
}

// ─── トグルチップ ───
export function ToggleChip({ label, active, onClick }: { label: string; active: boolean; onClick: () => void }) {
  const t = useTheme();
  const isDark = useThemeName() === 'dark';
  return (
    <button
      onClick={onClick}
      style={{
        padding: '5px 11px', borderRadius: 20, border: 'none',
        background: active
          ? (isDark ? 'rgba(0,220,160,0.28)' : 'rgba(0,180,130,0.22)')
          : t.glassChip,
        boxShadow: active
          ? `inset 0 0 0 1.5px rgba(0,220,160,0.75)`
          : `inset 0 0 0 0.5px ${t.rim}`,
        color: active ? (isDark ? 'rgba(0,255,200,0.95)' : 'rgba(0,140,100,0.95)') : t.textMuted,
        fontSize: 12, fontWeight: 700, cursor: 'pointer',
        transition: 'all 0.18s',
        whiteSpace: 'nowrap',
      }}
    >
      {label}
    </button>
  );
}
