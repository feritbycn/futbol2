import React from 'react';
import { getLang } from '../i18n';
import { useStore } from '../game/store';
import * as G from '../game/state';
import * as Gl from '../game/goals';
import { Page } from './main';

const L = (tr: string, en: string) => (getLang() === 'tr' ? tr : en);
const NM: Record<Gl.Metric, [string, string]> = { played: ['Maç oyna', 'Play matches'], won: ['Maç kazan', 'Win matches'], bought: ['Transfer yap', 'Make transfers'], trained: ['Antrenman yap', 'Train'], stat: ['Oyuncu yıldızı yükselt', 'Upgrade a player star'], academy: ['Akademiden oyuncu al', 'Promote a youth player'], sponsor: ['Sponsor anlaşması', 'Sign a sponsor'] };
const PER: Record<Gl.Period, [string, string]> = { daily: ['Günlük', 'Daily'], weekly: ['Haftalık', 'Weekly'], season: ['Sezon', 'Season'] };
/** Kişisel XP hedefleri: ilerleme gerçek işlemlerden; ödül dönem başına bir kez. */
export function GoalsScreen() {
  const s = useStore((x) => x.save as G.Save), mut = useStore((x) => x.mutate), notify = useStore((x) => x.notify); const v = Gl.view(s);
  return <Page title={L('XP hedefleri', 'XP goals')} back>
    <div className="card sm">{L('Hedefler yaptığın gerçek işlemlerle ilerler. XP sunucu tarafında da günlük sınırla doğrulanır.', 'Goals progress with real actions. XP is also validated on the server with a daily cap.')}</div>
    {(['daily', 'weekly', 'season'] as Gl.Period[]).map((p) => <div key={p} className="card"><b>{L(...PER[p])}</b>{v.filter((g) => g.period === p).map((g) => <div key={g.id} className="row sm" style={{ marginTop: 6, gap: 8 }}><span className="sp">{L(...NM[g.metric])} {g.progress}/{g.target} • +{g.xp} XP</span>
      <button className="btn sm" disabled={!g.done || g.claimed} onClick={() => { const r = mut((x: G.Save) => Gl.claim(x, g.id)); notify(r.ok ? L(`+${r.xp} XP`, `+${r.xp} XP`) : L('Alınamadı', 'Cannot claim')); }}>{g.claimed ? L('Alındı', 'Claimed') : L('Al', 'Claim')}</button></div>)}</div>)}
  </Page>;
}
