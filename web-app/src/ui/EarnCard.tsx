import React, { useState } from 'react';
import { getLang } from '../i18n';
import { useStore } from '../game/store';
import * as G from '../game/state';
import * as C from '../game/club';
import { hintGain } from '../game/earnLog';
import { playAd } from '../game/ads';
import { adEarn, adLbl, useAdModes } from '../game/adPause';
import { errTxt } from '../screens/discipline';
/** V4.3.244 — Günlük Altın/Elmas kazanma: miktar, hak ve mod Reklam Yönetimi'nden gelir; hak sunucuda düşer. Kapalıysa kart görünmez. */
export function EarnCard({ k }: { k: 'gold' | 'diamond' }) {
  useAdModes(); const L = (a: string, b: string) => (getLang() === 'tr' ? a : b); const mut = useStore((x) => x.mutate), notify = useStore((x) => x.notify); const [busy, setBusy] = useState(false); const e = adEarn(k); if (!e || e.n <= 0 || e.left <= 0) return null;
  const unit = k === 'gold' ? 'Altın' : L('Elmas', 'Diamonds'); const go = async () => { if (busy) return; setBusy(true); try { const id = `${k}-${Date.now().toString(36)}`; const r = await playAd({ cat: k, pid: id } as any); if (!r.ok) return notify(errTxt(r.err)); mut((x: G.Save) => { if (k === 'gold') { C.book(x, { cat: 'other', amt: e.n, key: `earn:${id}`, note: 'starter' } as any); } else { x.diamonds += e.n; hintGain('task', 0, e.n); } }); } finally { setBusy(false); } };
  return <div className="card row" style={{ gap: 8 }}><span className="sp"><b>{L(`Günlük ${unit}`, `Daily ${unit}`)}: +{e.n.toLocaleString('tr-TR')}</b><div className="sm mut">{L(`Günde ${e.left} kez alınabilir.`, `Available ${e.left} times a day.`)}</div></span><button type="button" className="btn sm" style={{ minHeight: 44 }} disabled={busy} onClick={() => void go()}>{busy ? '…' : adLbl(k, L('Reklam İzle', 'Watch Ad'), L('Ücretsiz Al', 'Claim Free'))}</button></div>;
}
