// ─── 比較結果の色 ───
export function verdictColor(verdict: 'faster' | 'tie' | 'slower', isDark: boolean): string {
  if (verdict === 'faster')  return isDark ? 'rgba(60,220,120,0.95)' : 'rgba(0,140,70,0.95)';
  if (verdict === 'tie')     return isDark ? 'rgba(255,210,0,0.95)'  : 'rgba(180,130,0,0.95)';
  return isDark ? 'rgba(255,90,90,0.95)' : 'rgba(200,30,30,0.95)';
}
export function verdictBg(verdict: 'faster' | 'tie' | 'slower', isDark: boolean): string {
  if (verdict === 'faster')  return isDark ? 'rgba(60,220,120,0.18)' : 'rgba(0,180,90,0.14)';
  if (verdict === 'tie')     return isDark ? 'rgba(255,210,0,0.18)'  : 'rgba(200,150,0,0.14)';
  return isDark ? 'rgba(255,90,90,0.18)' : 'rgba(200,30,30,0.12)';
}
