// Aşama 93: haftalık sıralama ödülü penceresi. Ödül sunucuda "verildi" kaydıdır; "Ödülü Al" tek sunucu işlemiyle alınır ve bakiye yerelde YALNIZ BİR KEZ eklenir (save.wkApplied[id]).
import { useTurn } from '../game/present';
import * as NL from '../game/notifLog';
import React, { useEffect, useState } from 'react';
import { getLang } from '../i18n';
import { api, getSess } from '../game/online';
import { useStore } from '../game/store';
import { noteEarn, hintGain } from '../game/earnLog';
import * as P from '../game/packs';
import { Crest, Emblem } from './common';
import { BAL_ICON, onIconErr } from './balIcons';
import { FxTag } from './FxName';
import { asset } from './card';
const L = (tr: string, en: string) => (getLang() === 'tr' ? tr : en);
const PACK_TR: Record<string, string> = { premium: 'Premium Paket', gold: 'Altın Paket', silver: 'Gümüş Paket' };
function applyOnce(it: any, shown = false): boolean {
  const st = useStore.getState(); if (!st.save) return false; let added = false;
  st.mutate((y: any) => { const ap: Record<string, number> = (y.wkApplied ||= {}); if (ap[it.id]) return; if (it.gold > 0) { y.money += it.gold; noteEarn('feedback', it.gold); } if (it.diamonds > 0) y.diamonds = (y.diamonds ?? 0) + it.diamonds; if (it.pack) P.grantPack(y, it.pack, 'weekly-rank'); hintGain(shown ? 'shown' : it.kind === 'mod' ? 'mod' : it.scope === 'clan' ? 'clan' : 'weekly', it.gold || 0, it.diamonds || 0); ap[it.id] = Date.now(); added = true; });
  return added;
}
/** Ödül alınınca tutar 0'dan hedefe sayar (azaltılmış harekette doğrudan yazılır). */
function Count({ to, run }: { to: number; run: boolean }) {
  const [v, setV] = useState(0); useEffect(() => { if (!run) return; if (typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches) { setV(to); return; } const t0 = performance.now(); let id = 0; const f = (t: number) => { const k = Math.min(1, (t - t0) / 900); setV(Math.round(to * (1 - Math.pow(1 - k, 3)))); if (k < 1) id = requestAnimationFrame(f); }; id = requestAnimationFrame(f); return () => cancelAnimationFrame(id); }, [run, to]);
  return <>{(run ? v : to).toLocaleString('tr-TR')}</>;
}
export function WeeklyReward() {
  const club = useStore((x) => x.save?.club);
  const [it, setIt] = useState<any>(null), [busy, setBusy] = useState(false), [done, setDone] = useState(false);
  useEffect(() => {
    let live = true; const poll = async () => {
      if (!getSess() || document.hidden || !useStore.getState().save) return; const r = await api<any>('GET', '/api/rankings/rewards'); if (!live || !r.ok) return;
      const ap = (useStore.getState().save as any)?.wkApplied || {}; for (const x of r.data.items || []) if (x.state === 'claimed' && !ap[x.id]) applyOnce(x);
      const next = (r.data.items || []).find((x: any) => x.state === 'granted'); if (next) setIt((c: any) => c || next);
    };
    void poll(); const i = setInterval(() => void poll(), 60_000); return () => { live = false; clearInterval(i); };
  }, []);
  const live = useStore((x) => x.screen === 'live'); const turn = useTurn('weekly', !!it && !live);
  if (!it || !turn) return null; const isMod = it.kind === 'mod', isAr = it.kind === 'arena';
  const claim = async () => { if (busy) return; setBusy(true); const r = await api<any>('POST', `/api/rankings/rewards/claim/${encodeURIComponent(it.id)}`, {}); setBusy(false); if (r.ok) { applyOnce(r.data.reward, true); setDone(true); useStore.getState().mutate((x: any) => { NL.resolveSrv(x, isMod ? `modrew:${it.wk}` : `wkr:${it.id}`); }); } else if (r.data?.error === 'already_claimed') setIt(null); };
  const title = isMod ? L('Moderatör Haftalık Ödülü', 'Weekly moderator reward') : isAr ? L('Haftalık Arena Ödülü', 'Weekly Arena reward') : it.scope === 'clan' ? L('Haftalık Klan Ödülü', 'Weekly clan reward') : L('Haftalık Sıralama Ödülü', 'Weekly ranking reward');
  return <div className="modal swl-wrap" role="dialog" aria-modal="true"><div className="swl">
    {isMod ? <img className="wkr-modlogo" src={asset('branding/mod-logo-512.png')} alt="" /> : isAr ? <img src="./assets/arena/08_arena_siralamasi.png" alt="" width={84} height={84} /> : <div className={`wkr-crest t${it.rank}`}>{it.scope === 'clan' ? <Crest id={it.crest} size={72} /> : club ? <Emblem club={club} size={72} /> : null}</div>}
    <h3>{title}</h3><div className="swl-nm">{isMod ? L(`Haftalık performans: ${it.score ?? 0}/100`, `Weekly performance: ${it.score ?? 0}/100`) : <>{it.rank}. {L('sıra', 'place')}{it.clan ? <> · <FxTag tag={it.tag} /> {it.clan}</> : ''}</>}</div>
    <div className={`wkr-row${done ? ' got' : ''}`}>{it.gold > 0 && <b><img src={BAL_ICON.gold} alt="" width={26} height={26} onError={onIconErr} />{done ? '+' : ''}<Count to={it.gold} run={done} /> <small>Altın</small></b>}{it.diamonds > 0 && <b><img src={BAL_ICON.diamond} alt="" width={26} height={26} onError={onIconErr} />{done ? '+' : ''}<Count to={it.diamonds} run={done} /> <small>{L('Elmas', 'Diamonds')}</small></b>}{it.pack && <b>{PACK_TR[it.pack] || it.pack}</b>}</div>
    {done ? <><div className="swl-ok">{L('Ödül hesabına eklendi', 'Reward added')}</div><button className="btn" onClick={() => { setDone(false); setIt(null); }}>{L('Kapat', 'Close')}</button></>
      : <button className="btn" disabled={busy} onClick={() => void claim()}>{L('Ödülü Al', 'Claim')}</button>}
  </div></div>;
}
