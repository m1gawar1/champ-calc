import { useState } from 'react';
import { useTheme } from '../theme';

// よくある負け筋。書く余裕がないときに1タップで残せるようにする
const REASONS = ['選出ミス', 'プレイミス', '読み負け', '運負け', '構築の相性'];
const LIMIT = 200;

// 対戦のひとことメモ。入力したそばから保存されるので、保存ボタンはない
export function BattleNote({ value, onChange, suggest }: {
  value: string; onChange: (note: string) => void; suggest: boolean;
}) {
  const t = useTheme();
  // 書き終えたメモには候補を出さない。押した直後に消えると2つ目が選べないので、開いたときの状態で決める
  const [showReasons] = useState(suggest && !value);
  const parts = value.split('、').filter(Boolean);
  return (
    <div>
      {showReasons && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 6 }}>
          {REASONS.map(reason => {
            const on = parts.includes(reason);
            return (
              <button key={reason} aria-pressed={on}
                onClick={() => onChange((on ? parts.filter(p => p !== reason) : [...parts, reason]).join('、').slice(0, LIMIT))}
                style={{
                  padding: '7px 11px', borderRadius: 99, cursor: 'pointer', fontFamily: 'inherit', fontSize: 12, fontWeight: 700,
                  background: on ? 'rgba(90,200,250,0.25)' : t.glassChip,
                  border: `1px solid ${on ? t.accentAtk : t.rim}`, color: on ? t.accentAtk : t.textMuted,
                }}>{reason}</button>
            );
          })}
        </div>
      )}
      <input type="text" value={value} maxLength={LIMIT} onChange={e => onChange(e.target.value)}
        aria-label="対戦のメモ" placeholder="ひとことメモ（なくてもOK）"
        style={{
          width: '100%', boxSizing: 'border-box', padding: '9px 12px', borderRadius: 10, outline: 'none', fontFamily: 'inherit',
          // 16px 未満だと iPhone で入力時に画面が拡大される
          fontSize: 16, background: t.inputBg, border: `1px solid ${t.rim}`, color: t.text,
        }} />
    </div>
  );
}
