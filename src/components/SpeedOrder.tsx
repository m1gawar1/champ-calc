import { useState, type CSSProperties } from 'react';
import { compareSpeed, SPEED_ABILITIES, type SpeedPresetKey, type SpeedVerdict } from '../engine/speed';
import { NO_TWEAK, speedOrder, type Side, type SpeedOrderOptions, type SpeedRow, type Tweak } from '../engine/speedOrder';
import { abilityJaName, displayPokemonName } from '../i18n';
import { getItemSpriteUrl, getSpriteUrl } from '../sprites';
import { useTheme, useThemeName } from '../theme';
import type { ChampionsData, PokemonBuild } from '../types';
import { Glass } from './Glass';
import { ToggleChip } from './SpeedControls';
import { verdictBg, verdictColor } from './verdictColors';

const INITIAL: SpeedOrderOptions = {
  mega: true, line: 'fastest', tweaks: {}, tailwind: { my: false, opp: false }, trickRoom: false,
};
const LINES: [SpeedPresetKey, string][] = [['fastest', '最速'], ['fast', '準速'], ['neutral', '無振り']];
const SIDES: [Side, string][] = [['my', '自分'], ['opp', '相手']];
const VERDICT: Record<SpeedVerdict, string> = { faster: '抜ける', tie: '同速', slower: '抜かれる' };
const SCARF_ICON = getItemSpriteUrl('Choice Scarf');

// ダメ計と行き来しても対戦中の補正が消えないように覚えておく。相手が変わったら1体ごとの設定だけ戻す
let remembered = { battle: '', options: INITIAL };
const remember = (battle: string, options: SpeedOrderOptions) => { remembered = { battle, options }; };

const pokemonName = (row: SpeedRow) => displayPokemonName(row.rosterName).replace('(えいえん)', '');
// 「メガ」「メガZ」「メガ前」など
const formLabel = (row: SpeedRow, form: string) => form === row.rosterName
  ? 'メガ前' : `メガ${form.replace(`Mega ${row.rosterName}`, '').trim() || (row.forms.length > 2 ? '' : '後')}`;

function Segments<T extends string>({ label, items, value, onChange }: {
  label: string; items: [T, string][]; value: T; onChange: (v: T) => void;
}) {
  const t = useTheme();
  return (
    <div role="group" aria-label={label} style={{ flex: items.length, display: 'flex', gap: 2, padding: 3, borderRadius: 99, background: t.track }}>
      {items.map(([key, text]) => (
        <button key={key} aria-pressed={value === key} onClick={() => onChange(key)} style={{
          flex: 1, padding: '7px 0', borderRadius: 99, border: 0, cursor: 'pointer', fontFamily: 'inherit', fontSize: 12, fontWeight: 700, whiteSpace: 'nowrap',
          background: value === key ? t.tabActiveBg : 'transparent', boxShadow: value === key ? t.tabActiveShadow : 'none',
          color: value === key ? t.text : t.textMuted,
        }}>{text}</button>
      ))}
    </div>
  );
}

// 1体分の枠。数字は中央寄りに置き、同じ段の相手と向かい合わせる
function SpeedCard({ row, tweak, verdict, selected, onSelect, onTweak }: {
  row: SpeedRow; tweak: Tweak; verdict: SpeedVerdict | null; selected: boolean; onSelect: () => void; onTweak: (patch: Partial<Tweak>) => void;
}) {
  const t = useTheme();
  const isDark = useThemeName() === 'dark';
  const color = row.side === 'my' ? t.accentAtk : t.accentDef;
  const name = pokemonName(row);
  const direction = row.side === 'my' ? 'row' : 'row-reverse';
  const tint = verdict && verdictBg(verdict, isDark);
  const iconButton = (on: boolean): CSSProperties => ({
    width: 28, height: 28, padding: 0, borderRadius: 7, cursor: 'pointer', flexShrink: 0,
    border: `1.5px solid ${on ? color : t.rim}`, background: on ? t.tabActiveBg : t.glassChip,
  });
  const icon = (src: string, on: boolean) => (
    <img src={src} alt="" style={{ width: '100%', height: '100%', objectFit: 'contain', imageRendering: 'pixelated', filter: on ? 'none' : 'grayscale(1)', opacity: on ? 1 : 0.5 }} />
  );
  const stepButton = (delta: number): CSSProperties => ({
    width: 28, height: 28, padding: 0, borderRadius: 7, border: `1px solid ${t.rim}`, background: t.glassTint, cursor: 'pointer',
    color: delta < 0 ? t.accentAtk : t.accentDef, fontFamily: 'inherit', fontSize: 18, fontWeight: 700, lineHeight: 1,
  });
  const step = (delta: number) => (
    <button aria-label={`${name}の素早さランクを${delta < 0 ? '下げる' : '上げる'}`} disabled={Math.abs(tweak.rank + delta) > 6}
      onClick={() => onTweak({ rank: tweak.rank + delta })} style={stepButton(delta)}>{delta < 0 ? '−' : '＋'}</button>
  );
  return (
    <div style={{
      height: '100%', boxSizing: 'border-box', padding: 5, display: 'flex', flexDirection: 'column', borderRadius: 10, border: `2px solid ${selected ? color : verdict ? verdictColor(verdict, isDark) : t.rim}`,
      background: tint ? `linear-gradient(${tint}, ${tint}), ${t.glassTint}` : t.glassTint,
    }}>
      <div style={{ display: 'flex', flexDirection: direction, justifyContent: 'space-between', gap: 4, fontSize: 11, lineHeight: '16px', whiteSpace: 'nowrap' }}>
        <span style={{ fontWeight: 700, color: t.text, overflow: 'hidden', textOverflow: 'ellipsis' }}>{name}</span>
        {verdict
          ? <b style={{ color: verdictColor(verdict, isDark) }}>{VERDICT[verdict]}</b>
          : <span style={{ color: t.textMuted }}>種族値{row.baseSpe}</span>}
      </div>
      <div style={{ display: 'flex', flexDirection: direction, alignItems: 'center', gap: 2, minHeight: 60, flex: 1 }}>
        <div style={{ width: 28, flexShrink: 0, display: 'flex', flexDirection: 'column', gap: 3 }}>
          {row.forms.slice(0, -1).map(form => {
            const on = form === row.formName;
            return (
              <button key={form} aria-label={`${name}を${formLabel(row, form)}で見る`} aria-pressed={on} style={iconButton(on)}
                onClick={() => onTweak({ form: on ? row.rosterName : form })}>{icon(getSpriteUrl(form), on)}</button>
            );
          })}
          {/* メガシンカするポケモンはスカーフを持てないので、選んだらメガ前に戻す */}
          <button aria-label={`${name}のスカーフ`} aria-pressed={row.scarf} style={iconButton(row.scarf)}
            onClick={() => onTweak(row.scarf ? { scarf: false } : { scarf: true, form: row.rosterName })}>{icon(SCARF_ICON, row.scarf)}</button>
        </div>
        <button aria-label={`${name}を比べる`} aria-pressed={selected} onClick={onSelect} style={{
          flex: 1, minWidth: 0, padding: 0, border: 0, background: 'none', cursor: 'pointer',
        }}>
          <img src={getSpriteUrl(row.formName)} alt="" style={{ display: 'block', margin: '0 auto', width: '100%', maxWidth: 72, height: 56, objectFit: 'contain', imageRendering: 'pixelated' }} />
        </button>
        <div style={{ flexShrink: 0, textAlign: 'center' }}>
          <div style={{ fontSize: 22, fontWeight: 800, lineHeight: '28px', color: t.text, fontVariantNumeric: 'tabular-nums' }}>{row.speed}</div>
          <div style={{ display: 'flex', alignItems: 'center' }}>
            {step(-1)}
            <span style={{ width: 22, fontSize: 13, fontWeight: 800, color: tweak.rank ? t.text : t.textMuted }}>{tweak.rank > 0 ? `+${tweak.rank}` : tweak.rank}</span>
            {step(1)}
          </div>
        </div>
      </div>
      {row.line && (
        <div role="group" aria-label={`${name}の素早さ`} style={{ display: 'flex', gap: 3, marginTop: 4 }}>
          {LINES.map(([key, text]) => {
            const on = key === row.line;
            return (
              <button key={key} aria-pressed={on} onClick={() => onTweak({ line: key })} style={{
                flex: 1, minWidth: 0, minHeight: 28, padding: 0, borderRadius: 7, cursor: 'pointer', fontFamily: 'inherit', fontSize: 11, fontWeight: 700, whiteSpace: 'nowrap',
                border: `1px solid ${on ? color : t.rim}`, background: on ? t.tabActiveBg : t.glassTint, color: on ? t.text : t.textMuted,
              }}>{text}</button>
            );
          })}
        </div>
      )}
    </div>
  );
}

// 左に自分、右に相手の6体を速い順に縦に並べ、枠の中のボタンで1体ずつ条件を変える
export function SpeedOrder({ data, my, opp }: { data: ChampionsData; my: (PokemonBuild | null)[]; opp: PokemonBuild[] }) {
  const t = useTheme();
  const battle = [...my, ...opp].map(b => b?.rosterName ?? '').join();
  const [options, setOptions] = useState<SpeedOrderOptions>(() => remembered.battle === battle
    ? remembered.options
    : { ...INITIAL, mega: remembered.options.mega, line: remembered.options.line });
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const change = (patch: Partial<SpeedOrderOptions>) => {
    const next = { ...options, ...patch };
    remember(battle, next);
    setOptions(next);
  };
  // 全員をまとめて変えたら、1体ごとに変えてあった分もそろえる
  const changeAll = (key: 'form' | 'line', patch: Partial<SpeedOrderOptions>) => change({
    ...patch, tweaks: Object.fromEntries(Object.entries(options.tweaks).map(([id, tw]) => [id, { ...tw, [key]: undefined }])),
  });
  const tweakOf = (row: SpeedRow) => options.tweaks[row.id] ?? NO_TWEAK;
  const setTweak = (row: SpeedRow, patch: Partial<Tweak>) =>
    change({ tweaks: { ...options.tweaks, [row.id]: { ...tweakOf(row), ...patch } } });

  const rows = { my: speedOrder(data, 'my', my, options), opp: speedOrder(data, 'opp', opp, options) };
  const selected = [...rows.my, ...rows.opp].find(r => r.id === selectedId);

  // 選んだポケモンと、反対側のポケモンの比較。いつも自分から見た言い方にする
  const verdict = (row: SpeedRow): SpeedVerdict | null => {
    if (!selected || row.side === selected.side) return null;
    const [mine, theirs] = selected.side === 'my' ? [selected, row] : [row, selected];
    return options.trickRoom ? compareSpeed(theirs.speed, mine.speed) : compareSpeed(mine.speed, theirs.speed);
  };
  return (
    <>
      <Glass tint={t.glassTint2} radius={8} padding={10} style={{ marginBottom: 8 }}>
        <div style={{ display: 'flex', gap: 6, marginBottom: 8 }}>
          <Segments label="全員のメガシンカ" items={[['mega', 'メガ後'], ['base', 'メガ前']]} value={options.mega ? 'mega' : 'base'}
            onChange={v => changeAll('form', { mega: v === 'mega' })} />
          <Segments label="相手全員の素早さ" items={LINES} value={options.line} onChange={line => changeAll('line', { line })} />
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
          <ToggleChip label="自分おいかぜ" active={options.tailwind.my} onClick={() => change({ tailwind: { ...options.tailwind, my: !options.tailwind.my } })} />
          <ToggleChip label="相手おいかぜ" active={options.tailwind.opp} onClick={() => change({ tailwind: { ...options.tailwind, opp: !options.tailwind.opp } })} />
          <ToggleChip label="トリックルーム" active={options.trickRoom} onClick={() => change({ trickRoom: !options.trickRoom })} />
        </div>
      </Glass>

      {/* 選んでいなくても高さを取っておき、選んだときに下の枠が動かないようにする */}
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 6, minHeight: 36, margin: '0 2px 8px' }}>
        {selected ? (
          <>
            <span style={{ fontSize: 13, fontWeight: 800, color: selected.side === 'my' ? t.accentAtk : t.accentDef }}>{pokemonName(selected)}</span>
            <ToggleChip label="まひ" active={tweakOf(selected).paralyzed} onClick={() => setTweak(selected, { paralyzed: !tweakOf(selected).paralyzed })} />
            {selected.abilityName && (
              <ToggleChip label={`${abilityJaName(selected.abilityName)}（${SPEED_ABILITIES[selected.abilityName].label}）`}
                active={tweakOf(selected).ability} onClick={() => setTweak(selected, { ability: !tweakOf(selected).ability })} />
            )}
          </>
        ) : (
          <span style={{ fontSize: 12, color: t.textMuted }}>絵をタップすると、反対側の6匹を抜けるかが出ます。</span>
        )}
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 6, maxWidth: 560, margin: '0 auto' }}>
        {SIDES.map(([side, title]) => (
          <h2 key={side} style={{ margin: '0 2px', fontSize: 13, fontWeight: 800, color: side === 'my' ? t.accentAtk : t.accentDef, textAlign: side === 'my' ? 'left' : 'right' }}>
            {title}{rows[side].length === 0 && '（未登録）'}
          </h2>
        ))}
        {/* 1段ずつ、自分と相手の同じ順位を向かい合わせる */}
        {Array.from({ length: Math.max(rows.my.length, rows.opp.length) }, (_, i) => SIDES.map(([side]) => {
          const row = rows[side][i];
          if (!row) return <div key={`${side}${i}`} />;
          return <SpeedCard key={row.id} row={row} tweak={tweakOf(row)} verdict={verdict(row)} selected={row === selected}
            onSelect={() => setSelectedId(row === selected ? null : row.id)} onTweak={patch => setTweak(row, patch)} />;
        }))}
      </div>
    </>
  );
}
