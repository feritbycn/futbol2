// Aşama 93: haftalık sıralama ödülü penceresi. Ödül sunucuda "verildi" kaydıdır; "Ödülü Al" tek sunucu işlemiyle alınır ve bakiye yerelde YALNIZ BİR KEZ eklenir (save.wkApplied[id]).
import React, { useEffect, useState } from 'react';
import { getLang } from '../i18n';
import { api, getSess } from '../game/online';
import { demoBlocked } from '../game/devGate';
import { useStore } from '../game/store';
import { noteEarn } from '../game/earnLog';
import * as P from '../game/packs';
const L = (tr: string, en: string) => (getLang() === 'tr' ? tr : en);
const PACK_TR: Record<string, string> = { premium: 'Premium Paket', gold: 'Altın Paket', silver: 'Gümüş Paket' };
function applyOnce(it: any): boolean {
  const st = useStore.getState(); if (!st.save) return false; let added = false;
  st.mutate((y: any) => { const ap: Record<string, number> = (y.wkApplied ||= {}); if (ap[it.id]) return; if (it.gold > 0) { y.money += it.gold; noteEarn('feedback', it.gold); } if (it.diamonds > 0) y.diamonds = (y.diamonds ?? 0) + it.diamonds; if (it.pack) P.grantPack(y, it.pack, 'weekly-rank'); ap[it.id] = Date.now(); added = true; });
  return added;
}
export function WeeklyReward() {
  const [it, setIt] = useState<any>(null), [busy, setBusy] = useState(false), [done, setDone] = useState(false);
  useEffect(() => {
    let live = true; const poll = async () => {
      if (!getSess() || document.hidden || !useStore.getState().save) return; const r = await api<any>('GET', '/api/rankings/rewards'); if (!live || !r.ok) return;
      const ap = (useStore.getState().save as any)?.wkApplied || {}; for (const x of r.data.items || []) if (x.state === 'claimed' && !ap[x.id]) applyOnce(x);
      const next = (r.data.items || []).find((x: any) => x.state === 'granted'); if (next) setIt((c: any) => c || next);
    };
    void poll(); const i = setInterval(() => void poll(), 60_000); return () => { live = false; clearInterval(i); };
  }, []);
  if (!it) return null;
  const claim = async () => { if (busy || demoBlocked()) return; setBusy(true); const r = await api<any>('POST', `/api/rankings/rewards/claim/${encodeURIComponent(it.id)}`, {}); setBusy(false); if (r.ok) { applyOnce(r.data.reward); setDone(true); } else if (r.data?.error === 'already_claimed') setIt(null); };
  const title = it.scope === 'clan' ? L('Haftalık Klan Ödülü', 'Weekly clan reward') : L('Haftalık Sıralama Ödülü', 'Weekly ranking reward');
  return <div className="modal swl-wrap" role="dialog" aria-modal="true"><div className="swl">
    <h3>{title}</h3><div className="swl-nm">{it.rank}. {L('sıra', 'place')}{it.clan ? ` · ${it.clan}` : ''}</div>
    <div className="row" style={{ gap: 14, justifyContent: 'center', margin: '10px 0', flexWrap: 'wrap' }}>{it.gold > 0 && <b>🪙 {it.gold.toLocaleString('tr-TR')}</b>}{it.diamonds > 0 && <b>💎 {it.diamonds}</b>}{it.pack && <b>🎁 {PACK_TR[it.pack] || it.pack}</b>}</div>
    {done ? <><div className="swl-ok">{L('Ödül hesabına eklendi', 'Reward added')}</div><button className="btn" onClick={() => { setDone(false); setIt(null); }}>{L('Kapat', 'Close')}</button></>
      : <button className="btn" disabled={busy} onClick={() => void claim()}>{L('Ödülü Al', 'Claim')}</button>}
  </div></div>;
}
