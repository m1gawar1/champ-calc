import { useMemo, useState, type ReactNode } from 'react';
import { partyStats, winRate, type OpponentStat, type Score } from '../engine/battleStats';
import { displayPokemonName } from '../i18n';
import { getSpriteUrl } from '../sprites';
import type { BattleHistoryEntry } from '../store';
import { useTheme } from '../theme';
import { Glass } from './Glass';

const FEW = 8; // はじめに見せる相手の数
const percent = (v: number) => `${Math.round(v * 100)}%`;
const record = (s: Score) => `${s.win}勝${s.lose}敗`;

type Sort = 'met' | 'picked' | 'lose';
const SORTS: { value: Sort; label: string }[] = [
  { value: 'met', label: 'よく当たる順' }, { value: 'picked', label: 'よく選出される順' }, { value: 'lose', label: '負けが多い順' },
];
function sortOpponents(list: OpponentStat[], sort: Sort): OpponentStat[] {
  if (sort === 'picked') return list.filter(o => o.picked > 0).sort((a, b) => b.picked - a.picked || a.known - b.known || b.lead - a.lead);
  if (sort === 'lose') return list.filter(o => o.score.lose > 0).sort((a, b) => b.score.lose - a.score.lose || a.score.win - b.score.win);
  return list;
}

function Icon({ name, size = 40 }: { name: string; size?: number }) {
  return (
    <img src={getSpriteUrl(name)} alt="" onError={e => { e.currentTarget.style.opacity = '0'; }}
      style={{ width: size, height: size, flexShrink: 0, objectFit: 'contain', imageRendering: 'pixelated' }} />
  );
}

function Section({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  const t = useTheme();
  return (
    <Glass tint={t.glassTint} radius={8} padding={14}>
      <div style={{ fontSize: 14, fontWeight: 800, color: t.text }}>{title}</div>
      {note && <div style={{ marginTop: 2, fontSize: 11, color: t.textMuted }}>{note}</div>}
      <div style={{ marginTop: 6 }}>{children}</div>
    </Glass>
  );
}

// 左に絵と名前、右に勝率。勝敗の数を必ず添えて、少ない対戦数の勝率だとわかるようにする
function Row({ icons, title, sub, bar, score }: { icons: string[]; title?: string; sub: string; bar?: number; score: Score }) {
  const t = useTheme();
  const rate = winRate(score);
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '7px 0', borderTop: `1px solid ${t.btnSoftRim}` }}>
      {icons.map(name => <Icon key={name} name={name} />)}
      <div style={{ flex: 1, minWidth: 0 }}>
        {title && <div style={{ fontSize: 13, fontWeight: 700, color: t.text }}>{title}</div>}
        <div style={{ fontSize: 11, color: t.textMuted }}>{sub}</div>
        {bar !== undefined && (
          <div style={{ height: 5, marginTop: 4, borderRadius: 99, background: t.glassChip, overflow: 'hidden' }}>
            <div style={{ width: percent(bar), height: '100%', background: t.accentAtk }} />
          </div>
        )}
      </div>
      <div style={{ width: 62, flexShrink: 0, textAlign: 'right' }}>
        <div style={{ fontSize: 15, fontWeight: 800, color: t.text }}>{rate === null ? '－' : percent(rate)}</div>
        <div style={{ fontSize: 11, color: t.textMuted }}>{record(score)}</div>
      </div>
    </div>
  );
}

export function BattleStats({ battles }: { battles: BattleHistoryEntry[] }) {
  const t = useTheme();
  const parties = useMemo(() => partyStats(battles), [battles]);
  const [chosen, setChosen] = useState<string | null>(null);
  const [sort, setSort] = useState<Sort>('met');
  const [all, setAll] = useState(false);
  const party = parties.find(p => p.name === chosen) ?? parties[0];
  if (!party) return null;

  const rate = winRate(party.score);
  const opponents = sortOpponents(party.opponents, sort);
  const chip = (on: boolean) => ({
    minHeight: 36, padding: '6px 12px', borderRadius: 8, cursor: 'pointer', fontFamily: 'inherit', fontSize: 13, fontWeight: 700, color: t.text,
    background: on ? t.tabActiveBg : t.glassChip, border: `1px solid ${on ? t.accentAtk : t.rim}`,
  });

  return (
    <>
      {parties.length > 1 && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 12 }}>
          {parties.map(p => (
            <button key={p.name} aria-pressed={p === party} onClick={() => { setChosen(p.name); setAll(false); }} style={chip(p === party)}>
              {p.name || '名前なし'}（{p.battles}戦）
            </button>
          ))}
        </div>
      )}
      <Glass tint={t.glassTint} radius={8} padding={14} style={{ marginBottom: 12 }}>
        <div style={{ fontSize: 13, fontWeight: 700, color: t.textMuted }}>{party.name || '名前なし'}</div>
        <div style={{ display: 'flex', alignItems: 'baseline', flexWrap: 'wrap', gap: 10, color: t.text }}>
          <span style={{ fontSize: 32, fontWeight: 800 }}>{rate === null ? '－' : percent(rate)}</span>
          <span style={{ fontSize: 15, fontWeight: 700 }}>{record(party.score)}</span>
          {party.battles > party.score.win + party.score.lose && (
            <span style={{ fontSize: 12, color: t.textMuted }}>ほかに勝敗なし{party.battles - party.score.win - party.score.lose}戦</span>
          )}
        </div>
      </Glass>
      <div className="cards">
        <Section title="自分の選出" note="右は選出したときの勝率">
          {party.members.map(m => {
            const name = m.build.isMega && m.build.megaFormName ? m.build.megaFormName : m.build.rosterName;
            return (
              <Row key={m.build.rosterName} icons={[name]} title={displayPokemonName(name)} score={m.score} bar={m.picked / m.battles}
                sub={`選出率${percent(m.picked / m.battles)}（${m.picked}/${m.battles}戦）・先発${m.lead}回`} />
            );
          })}
          {party.withPicks === 0 && <div style={{ fontSize: 12, color: t.textMuted }}>自分の選出を入れて記録すると出ます</div>}
        </Section>
        {party.picks.length > 0 && (
          <Section title="選出の組み合わせ" note="左端が先発。後ろの2体は順番を問わない">
            {party.picks.slice(0, FEW).map(p => <Row key={p.names.join()} icons={p.names} sub={`${p.count}回`} score={p.score} />)}
          </Section>
        )}
        <Section title="相手のポケモン別" note={`右は相手のパーティにいたときの勝率。選出率は、相手の3体がわかる${party.withOpponentPicks}戦から計算`}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, margin: '4px 0 8px' }}>
            {SORTS.map(s => (
              <button key={s.value} aria-pressed={sort === s.value} onClick={() => setSort(s.value)} style={chip(sort === s.value)}>{s.label}</button>
            ))}
          </div>
          {(all ? opponents : opponents.slice(0, FEW)).map(o => (
            <Row key={o.name} icons={[o.name]} title={displayPokemonName(o.name)} score={o.score}
              bar={o.known ? o.picked / o.known : undefined}
              sub={o.known ? `選出率${percent(o.picked / o.known)}（${o.picked}/${o.known}戦）・先発${o.lead}回` : `${o.met}回遭遇・選出は不明`} />
          ))}
          {opponents.length === 0 && <div style={{ fontSize: 12, color: t.textMuted }}>{sort === 'lose' ? 'まだ負けていません' : '相手の選出を3体とも入れて記録すると出ます'}</div>}
          {!all && opponents.length > FEW && (
            <button onClick={() => setAll(true)} style={{ ...chip(false), width: '100%', marginTop: 8 }}>残り{opponents.length - FEW}匹も見る</button>
          )}
        </Section>
      </div>
    </>
  );
}
