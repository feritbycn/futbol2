import { useSubPage } from '../game/friendsLive';
import { useState } from 'react';
import { getLang } from '../i18n';
import { useStore } from '../game/store';
import * as G from '../game/state';
import * as Gl from '../game/goals';
import { Page } from './main';

const L = (tr: string, en: string) => (getLang() === 'tr' ? tr : en);
const NM: Record<Gl.Metric, [string, string]> = { played: ['Maç oyna', 'Play matches'], won: ['Maç kazan', 'Win matches'], bought: ['Transfer yap', 'Make transfers'], trained: ['Antrenman yap', 'Train'], stat: ['Oyuncu yıldızı yükselt', 'Upgrade a player star'], academy: ['Akademiden oyuncu al', 'Sign academy players'], sponsor: ['Sponsor anlaşması yap', 'Sign a sponsor'] };
const PER: Record<Gl.Period, [string, string]> = { daily: ['Günlük', 'Daily'], weekly: ['Haftalık', 'Weekly'], season: ['Sezonluk', 'Season'] };
const RESET: Record<Gl.Period, [string, string]> = { daily: ['Her gün yenilenir', 'Resets daily'], weekly: ['Her hafta yenilenir', 'Resets weekly'], season: ['Sezon sonunda yenilenir', 'Resets at season end'] };
/** Görev Merkezi: üç ince sekme; ilerleme gerçek işlemlerden. Süresi dolan tamamlanmış ödül otomatik tahsil edilir (kaybolmaz). */
export function GoalsScreen() {
  const s = useStore((x) => x.save as G.Save), mut = useStore((x) => x.mutate), notify = useStore((x) => x.notify); const v = Gl.view(s); const [tab, setTab] = useState<Gl.Period>('daily'); useSubPage('goals', tab);
  const ready = (p: Gl.Period) => v.filter((g) => g.period === p && g.done && !g.claimed).length; const auto = ((s as any).goalsAuto || []) as { id: string; period: Gl.Period; xp: number }[];
  return <Page title={L('Görev Merkezi', 'Task Center')} back>
    <div className="seg">{(['daily', 'weekly', 'season'] as Gl.Period[]).map((p) => <button key={p} className={tab === p ? 'on' : ''} onClick={() => setTab(p)}>{L(...PER[p])}{ready(p) > 0 && <b className="hpan-dot" aria-label="ready" />}</button>)}</div>
    <div className="card sm mut">{L(...RESET[tab])} · {L('Hedefler yaptığın gerçek resmi işlemlerle ilerler (dostluk maçı sayılmaz).', 'Goals progress with real official actions (friendlies do not count).')}</div>
    <div className="tgrid">{v.filter((g) => g.period === tab).map((g) => { const st = g.claimed ? L('Alındı', 'Claimed') : g.done ? L('Ödül hazır', 'Reward ready') : L('Aktif', 'Active'); return <div key={g.id} className="card goal-r"><div className="row sm"><b className="sp">{L(...NM[g.metric])}</b><span className="gold">+{g.xp} XP</span></div><div className="row sm" style={{ gap: 8 }}><span>{g.progress}/{g.target}</span><div className="bar y sp"><i style={{ width: `${(g.progress / g.target) * 100}%` }} /></div><span className="mut">{st}</span><button className="btn sm" disabled={!g.done || g.claimed} onClick={() => { const r = mut((x: G.Save) => Gl.claim(x, g.id)); notify(r.ok ? `+${r.xp} XP` : L('Alınamadı', 'Cannot claim')); }}>{g.claimed ? L('Alındı', 'Done') : L('Al', 'Claim')}</button></div></div>; })}</div>
    {auto.length > 0 && <div className="card sm mut">{L('Süresi dolmadan alınmayan ödüller otomatik tahsil edildi', 'Unclaimed rewards were auto-collected at reset')}: {auto.slice(0, 3).map((a) => `${L(...PER[a.period])} +${a.xp} XP`).join(' · ')}</div>}
  </Page>;
}
