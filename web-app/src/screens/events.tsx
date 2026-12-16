import { useEffect, useState } from 'react';
import { getLang } from '../i18n';
import { useStore } from '../game/store';
import * as EV from '../game/events';
const L = (tr: string, en: string) => (getLang() === 'tr' ? tr : en);
const ERR: Record<string, string> = { expired: 'Olayın süresi doldu.', already: 'Bu olay zaten işlendi.', goal_not_met: 'Hedef henüz tamamlanmadı.', offline: 'Bağlantı yok.', not_active: 'Önce olayı kabul et.' };
const TI: Record<string, [string, string, string[]]> = { press: ['🎤', 'Basın toplantısı', ['confident', 'calm', 'defend']], playtime: ['🪑', 'Yedek oyuncu süre istiyor', ['promise', 'refuse']], sponsor: ['🤝', 'Sponsor hedefi (oyun içi)', ['accept']], fanGoal: ['📣', 'Taraftar hedefi', ['accept']], youth: ['🌱', 'Genç yetenek fırsatı', ['accept']] };
const OL: Record<string, string> = { confident: 'Özgüvenli konuş', calm: 'Sakin kal', defend: 'Takımı savun', promise: 'Süre sözü ver', refuse: 'Reddet', accept: 'Kabul et' };
export function EventsCard() {
  const s = useStore((x) => x.save)!; const mut = useStore((x) => x.mutate), notify = useStore((x) => x.notify); const [, b] = useState(0); const [busy, setBusy] = useState(false);
  useEffect(() => { if (s && !(s as any).guest) void EV.syncEvents(s).then(() => b((n) => n + 1)); }, []);
  if (!s || (s as any).guest || !EV.EVS.loaded || !EV.EVS.enabled) return null; const list = EV.EVS.events.filter((e) => e.state === 'open' || (e.state === 'active' && (() => { const q = EV.progress(s, e); return !!q && q.won >= e.params.wins; })())); /* devam eden görev gizlenir; tamamlanınca ödül butonuyla görünür, alınınca kalkar */ if (!list.length) return null;
  const run = async (f: () => Promise<{ ok: boolean; err?: string; text?: string }>) => { if (busy) return; setBusy(true); try { const r = await f(); notify(r.ok ? (r.text || L('Tamam.', 'Done.')) : (ERR[r.err || ''] || L('İşlem yapılamadı.', 'Could not complete.'))); } finally { setBusy(false); b((n) => n + 1); } };
  return <div className="card" role="region" aria-label={L('Günlük olaylar', 'Daily events')}><b>📰 {L('Günün olayları', "Today's events")}</b><div className="sm mut">{L('Oyun içi kurgusal olaylar; isteğe bağlıdır, geçebilirsin.', 'In-game fictional events; optional, you can skip them.')}</div>
    {list.map((e) => { const t = TI[e.type]; const pr = e.state === 'active' ? EV.progress(s, e) : null; const done = pr && pr.won >= e.params.wins; const left = Math.max(0, Math.round((e.expiresAt - Date.now()) / 3600_000)); return <div key={e.id} className="card sm" style={{ marginTop: 6 }}>
      <b>{t[0]} {t[1]}{e.params.sponsor ? ` · ${e.params.sponsor}` : ''}</b>{e.params.playerName && <div>{e.params.playerName}</div>}{e.params.wins && <div>{L(`Son ${e.params.window} maçta ${e.params.wins} galibiyet → ${e.params.reward.toLocaleString('en-US')} Altın`, `${e.params.wins} wins in ${e.params.window} matches → ${e.params.reward} Altın`)}</div>}{e.type === 'youth' && <div>{L(`OVR ${e.params.ovr} · ${e.params.age} yaş · akademi indirimi %${e.params.discountPct}`, `OVR ${e.params.ovr} · age ${e.params.age}`)}</div>}
      <div className="mut">{L(`Süre: ~${left} saat`, `~${left}h left`)}</div>
      {pr ? <div className="row" style={{ gap: 6, marginTop: 4 }}><span className="sp">{L(`İlerleme ${pr.won}/${e.params.wins} (${pr.played}/${e.params.window} maç)`, `${pr.won}/${e.params.wins}`)}</span><button className="btn" style={{ minHeight: 44 }} disabled={busy || !done} onClick={() => run(() => EV.claim(s, mut, e))}>{done ? L('Ödülü al', 'Claim') : L('Henüz değil', 'Not yet')}</button></div>
        : <div className="row" style={{ gap: 6, marginTop: 4, flexWrap: 'wrap' }}>{t[2].map((o) => <button key={o} className="btn" style={{ minHeight: 44 }} disabled={busy} onClick={() => run(() => EV.choose(s, mut, e.id, o))}>{OL[o]}</button>)}<button className="btn sec" style={{ minHeight: 44 }} disabled={busy} onClick={() => run(() => EV.choose(s, mut, e.id, 'decline'))}>{L('Geç', 'Skip')}</button></div>}
    </div>; })}</div>;
}
