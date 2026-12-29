import { useRef } from 'react';
import type { ScreenshotImporter } from '../screenshotImport';
import { useTheme } from '../theme';

// スクショを選んで読み取るボタンと、その結果の表示
export function ScreenshotButton({ importer }: { importer: ScreenshotImporter | null }) {
  const t = useTheme();
  const input = useRef<HTMLInputElement>(null);
  if (!importer) return null;
  const { busy, message, accept, read, dismiss } = importer;

  return (
    <div style={{ marginBottom: 12 }}>
      <input
        ref={input} type="file" accept={accept} multiple hidden
        onChange={e => {
          read([...(e.target.files ?? [])]);
          e.target.value = ''; // 同じ画像をもう一度選べるようにする
        }}
      />
      <button
        onClick={() => input.current?.click()} disabled={busy}
        style={{
          width: '100%', minHeight: 44, padding: '10px 14px', borderRadius: 8,
          background: t.glassTint, border: `1px solid ${t.rimActive}`,
          color: t.accentAtk, fontSize: 14, fontWeight: 700, fontFamily: 'inherit',
          cursor: busy ? 'wait' : 'pointer', opacity: busy ? 0.7 : 1,
        }}
      >{busy ? '読み取り中…' : 'スクショから登録'}</button>
      <div role="status" style={{ fontSize: 12, lineHeight: 1.6, color: t.textMuted }}>
        {!message && !busy && (
          <p style={{ margin: '6px 4px 0' }}>選出画面1枚で相手の6体、チーム画面の「能力」「ステータス」2枚で自分のパーティ</p>
        )}
        {message && (
          <div style={{ display: 'flex', gap: 8, alignItems: 'flex-start', margin: '6px 4px 0' }}>
            <div style={{ flex: 1, minWidth: 0 }}>
              <span style={{ color: message.isError ? t.accentDef : t.text, fontWeight: 700 }}>{message.text}</span>
              {message.details.length > 0 && (
                <>
                  <div>次のところを確認してください。</div>
                  <ul style={{ margin: 0, paddingLeft: 18 }}>{message.details.map(d => <li key={d}>{d}</li>)}</ul>
                </>
              )}
            </div>
            <button onClick={dismiss} aria-label="閉じる"
              style={{ background: 'none', border: 'none', color: t.textMuted, cursor: 'pointer', fontSize: 14, padding: '2px 8px' }}>✕</button>
          </div>
        )}
      </div>
    </div>
  );
}
