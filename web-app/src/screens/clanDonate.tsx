// V4.3.167: Klan Bağış Merkezi. Sol: reklamla bağış (reklam başı 250 Altın, günde 4; ödül doğrudan klan kasasına). Sağ: bakiyeden bağış.
// Alt: bağış geçmişim + haftalık üye sıralaması. Tüm kurallar sunucuda denetlenir; burada yalnız gösterim ve istek vardır.
import { adPaused, adFree, useAdModes } from '../game/adPause';
import { AdPauseNote } from '../ui/AdPauseNote';
import React, { useEffect, useRef, useState } from 'react';
import { useStore } from '../game/store';
import { api } from '../game/online';
import { askConfirm } from '../ui/confirmBox';
import { Crest } from '../ui/common';
import { FxName } from '../ui/FxName';
import { showForNonce, adMode, freeUse } from '../game/ads';
import { L } from './clanCenter';
import { TLogo } from './clanWars';
import { useApi, errText } from './clanv2';

const N = (n: number) => Math.round(n).toLocaleString('tr-TR');
const QUICK = [1000, 5000, 10000];
const cdText = (ms: number) => { const s = Math.max(0, Math.ceil(ms / 1000)); const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60); return `${h} sa ${String(m).padStart(2, '0')} dk`; };
const fdt = (ts: number) => new Date(ts).toLocaleString('tr-TR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

export function DonationCenter() {
  const notify = useStore((x) => x.notify), mut = useStore((x) => x.mutate); const [tick, setTick] = useState(0); const c = useApi<any>('/api/clan/don/center', [tick]); const w = useApi<any>('/api/me/wallet', [tick]); const tk = useApi<any>('/api/clan/tasks', [tick]);
  const [amt, setAmt] = useState(''); const [busy, setBusy] = useState(false); const [adBusy, setAdBusy] = useState<string | null>(null); const [, force] = useState(0); const live = useRef(true);
  useEffect(() => { live.current = true; const i = setInterval(() => force((n) => n + 1), 30_000); return () => { live.current = false; clearInterval(i); }; }, []);
  const d = c.d; const avail = w.d?.donatable ?? w.d?.earned ?? 0; const lim = tk.d?.donate; const n = Math.floor(Number(amt) || 0);
  const skew = d ? d.serverNow - Date.now() : 0; const left = d ? d.ad.nextReset - (Date.now() + skew) : 0;
  const reason = !lim ? '' : n <= 0 ? '' : n < lim.min ? `En az ${N(lim.min)} Altın.` : n > lim.max ? `Tek seferde en fazla ${N(lim.max)} Altın.` : n > lim.leftDay ? `Bugün en fazla ${N(lim.leftDay)} Altın daha.` : n > lim.leftWeek ? `Bu hafta en fazla ${N(lim.leftWeek)} Altın daha.` : n > avail ? 'Bağışlanabilir bakiyen yetersiz.' : '';
  const donate = async (v: number) => { if (busy || v <= 0) return; if (!(await askConfirm(`${N(v)} Altın klan kasasına bağışlansın mı? Tutar kişisel bakiyenden düşer.`, { ok: 'Bağışla', no: 'Vazgeç' }))) return;
    setBusy(true); try { const key = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`; const r = await api<any>('POST', '/api/clan/donate', { amount: v, key }); if (r.ok) { if (r.data?.fromBank > 0) mut((x: any) => { x.money = Math.max(0, x.money - r.data.fromBank); }); notify(`${N(v)} Altın klan kasasına eklendi.`); setAmt(''); setTick((x) => x + 1); } else notify(errText(r.data?.error)); } finally { setBusy(false); } };
  const watchAd = async () => { if (adBusy || !d || d.ad.left <= 0) return; if (adFree('clanDon')) { setAdBusy('…'); try { const f = await freeUse('clanDon', {}); if (f.ok) { notify(`Klan kasasına +${N(f.data?.credited || 0)} Altın eklendi.`); setTick((x) => x + 1); } else notify(f.err === 'limit' ? 'Bugünkü hakkın doldu.' : f.err === 'ads_paused' ? 'Bu özellik şu an kapalı.' : errText(f.err)); } finally { setAdBusy(null); } return; } setAdBusy('Reklam hazırlanıyor…');
    try { const st = await api<any>('POST', '/api/clan/don/ad/start', {}); if (!st.ok) { notify(errText(st.data?.error)); return; } const nonce: string = st.data.nonce; const sh = await showForNonce(nonce);
      if (sh !== 'shown') { await api('POST', '/api/clan/don/ad/cancel', { nonce }); notify(sh === 'unavailable' ? 'Reklam bu cihazda/sürümde kullanılamıyor.' : 'Şu an gösterilecek reklam yok. Hakkın düşmedi.'); return; }
      setAdBusy('Doğrulanıyor…'); const until = Date.now() + 30_000; let done = false; while (Date.now() < until && live.current) { const s = await api<any>('GET', `/api/clan/don/ad/status?nonce=${nonce}`); if (s.ok && s.data.state === 'done') { done = true; break; } if (s.ok && s.data.state !== 'pending') break; await new Promise((r) => setTimeout(r, 1500)); }
      notify(done ? `${N(d.ad.reward)} Altın klan kasasına eklendi.` : 'Doğrulama bekleniyor; onaylanınca kasaya eklenir.'); setTick((x) => x + 1);
    } finally { setAdBusy(null); } };
  if (c.loading && !d) return <div className="card sm mut">Yükleniyor…</div>; if (!d) return <div className="card sm mut">{c.err || 'Bağış bilgisi yüklenemedi.'}</div>;
  const ad = d.ad; const dayAd = ad.used * ad.reward;
  return <div className="dn-wrap">
    <div className="dn-top"><small>Klan kasası</small><b className="gold">{N(d.balance)} Altın</b></div>
    <div className="dn-grid">
      <section className="dn-card" aria-label="Reklamla bağış"><h4>Reklamla bağış</h4><p className="sm mut">Her tamamlanan ödüllü reklam {N(ad.reward)} Altın; kişisel bakiyen değişmez, tutar doğrudan klan kasasına gider.</p>
        <div className="dn-prog"><div className="dn-pl"><span>Reklam</span><b>{ad.used}/{ad.perDay}</b></div><i><u style={{ width: `${Math.min(100, (ad.used / ad.perDay) * 100)}%` }} /></i><div className="dn-pl"><span>Bugünkü bağış</span><b>{N(dayAd)}/{N(ad.dayCap)}</b></div><i><u style={{ width: `${Math.min(100, (dayAd / ad.dayCap) * 100)}%` }} /></i></div>
        <button className="btn full" disabled={!!adBusy || ad.left <= 0 || adMode('clanDon') === 'off'} onClick={watchAd}>{adBusy || (ad.left > 0 ? adFree('clanDon') ? 'Ücretsiz bağışla' : 'Reklam izle ve bağışla' : 'Bugünkü hakkın doldu')}</button>
        {ad.left <= 0 && <p className="sm mut">Yenilenmesine: <b>{cdText(left)}</b></p>}<AdPauseNote k="clanDon" />{ad.left > 0 && adMode('clanDon') === 'off' && !adPaused('clanDon') && <p className="sm mut">Reklam bu cihazda/sürümde kullanılamıyor.</p>}
        <p className="sm mut">Hak her gün sunucu saatiyle 00:00'da yenilenir; klan değiştirmek veya yeniden kurmak hakkı sıfırlamaz.</p></section>
      <section className="dn-card" aria-label="Bakiyeden bağış"><h4>Bakiyeden bağış</h4><p className="sm mut">Bağışlanabilir bakiyen: <b>{N(avail)} Altın</b></p>
        <div className="dn-q">{QUICK.map((q) => <button key={q} className="btn sec sm" disabled={busy || q > avail || (lim && (q > lim.max || q > lim.leftDay || q > lim.leftWeek))} onClick={() => donate(q)}>{N(q)}</button>)}</div>
        <div className="row" style={{ gap: 6 }}><input className="cl3-search" style={{ flex: 1, margin: 0 }} inputMode="numeric" value={amt} placeholder="Tutar" aria-label="Bağış tutarı" onChange={(e) => setAmt(e.target.value.replace(/\D/g, '').slice(0, 9))} /><button className="btn" disabled={busy || n <= 0 || !!reason} onClick={() => donate(n)}>Bağışla</button></div>
        {reason && <p className="sm" style={{ color: '#e08a6a' }}>{reason}</p>}{lim && <p className="sm mut">Limitler: tek seferde {N(lim.min)}–{N(lim.max)}; bugün kalan {N(lim.leftDay)}, bu hafta kalan {N(lim.leftWeek)}.</p>}</section>
    </div>
    <section className="dn-card"><h4>Katkım</h4><div className="dn-sum">{([['Bugün', d.mine.day], ['Bu hafta', d.mine.week], ['Toplam', d.mine.all]] as const).map(([l, b]) => <div key={l}><small>{l}</small><b>{N(b.total)}</b><small>Reklam {N(b.ad)} • Bakiye {N(b.balance)}</small></div>)}</div>
      <div className="dn-hist">{d.recent.length === 0 ? <p className="sm mut">Henüz bağışın yok.</p> : d.recent.map((r: any) => <div key={r.id} className="dn-hr"><TLogo cr={d.club.crest} size={22} /><span className="sp"><b>{d.club.name}</b><small className="mut"> • {r.kind === 'ad' ? 'Reklam' : r.kind === 'free' ? 'Ücretsiz' : 'Bakiye'} • {fdt(r.ts)}</small></span><b className="gold">+{N(r.amount)}</b></div>)}</div></section>
    <section className="dn-card"><h4>Haftalık bağış sıralaması</h4>{d.ranking.length === 0 ? <p className="sm mut">Bu hafta bağış yok.</p> : d.ranking.map((r: any) => <div key={r.userId} className={`dn-hr${r.me ? ' me' : ''}`}><b className="dn-rk">{r.rank}</b><span className="sp"><FxName kind="user" id={r.userId}>{r.name}</FxName><small className="mut"> • Reklam {N(r.ad)} • Bakiye {N(r.balance)}</small></span><b className="gold">{N(r.total)}</b></div>)}</section>
  </div>;
}
