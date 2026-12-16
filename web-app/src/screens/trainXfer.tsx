// V4.3.22 — Antrenman Aktarımı ekranı: kaynak/hedef kartları, canlı önizleme (GEN düşüş kırmızı / artış yeşil), limit/ücret, enerji aktarım animasyonu, geçmiş, bilgi.
import React, { useEffect, useMemo, useState } from 'react';
import { planTransfer, poolPoints, type Player } from '@fi/shared';
import { getLang } from '../i18n';
import { useStore } from '../game/store';
import { PlayerCard, Icon, money } from '../ui/common';
import { Page } from './main';
import * as X from '../game/trainXfer';
import { listedIds } from '../game/upgrade';

const L = (tr: string, en: string) => (getLang() === 'tr' ? tr : en);
const fmt = (n: number) => n.toLocaleString('tr-TR');
const dur = (ms: number) => { const m = Math.max(0, Math.ceil(ms / 60000)); const h = Math.floor(m / 60); return h > 0 ? `${h} sa ${m % 60} dk` : `${m} dk`; };
const RED = '#ff6b6b', GREEN = '#4cc38a';
const GenDelta = ({ a, b }: { a: number; b: number }) => <span className="xf-gen"><b>{a}</b><i aria-hidden>→</i><b style={{ color: b < a ? RED : b > a ? GREEN : undefined }}>{b}</b>{b !== a && <small style={{ color: b < a ? RED : GREEN }}>{b > a ? '▲' : '▼'} {Math.abs(b - a)}</small>}</span>;

export function TrainXferScreen() {
  const s = useStore((x) => x.save)!; const rp = useStore((x) => x.params) as any; const mutate = useStore((x) => x.mutate); const notify = useStore((x) => x.notify);
  const [src, setSrc] = useState<string | null>(rp?.pid || null), [tgt, setTgt] = useState<string | null>(null); const [pick, setPick] = useState<'src' | 'tgt' | null>(null); const [amt, setAmt] = useState(0);
  const [st, setSt] = useState<X.XferStatus | null>(null), [hist, setHist] = useState<any[]>([]), [listed, setListed] = useState<Set<string>>(new Set()), [busy, setBusy] = useState(false), [info, setInfo] = useState(false), [fx, setFx] = useState(false), [msg, setMsg] = useState(''), [err, setErr] = useState(false), [res, setRes] = useState<any>(null);
  const reload = async () => { const [a, h, l] = await Promise.all([X.fetchStatus(), X.fetchHistory(), listedIds()]); setSt(a); setHist(h); setListed(l); setErr(!a); };
  useEffect(() => { void reload(); }, []);
  const [left, setLeft] = useState(0); useEffect(() => { if (!st) return; setLeft(st.resetInMs); const t0 = Date.now(); const i = setInterval(() => setLeft(Math.max(0, st.resetInMs - (Date.now() - t0))), 30000); return () => clearInterval(i); }, [st]);
  const P = (id: string | null) => (id ? s.players.find((p) => p.id === id) || null : null); const a = P(src), b = P(tgt); const cfg = st ? X.cfgOf(st) : null;
  const pool = a ? poolPoints(a) : 0; const maxAmt = cfg ? Math.min(pool, cfg.max) : 0;
  useEffect(() => { if (cfg && a) setAmt((v) => Math.max(Math.min(cfg.min, maxAmt), Math.min(v || Math.min(maxAmt, 500), maxAmt))); }, [src, st?.max, pool]); // eslint-disable-line
  const plan = useMemo(() => (a && b && cfg && amt > 0 ? planTransfer(a, b, amt, cfg) : null), [a, b, cfg, amt, s.players]); // eslint-disable-line
  const ba = a ? X.blockReason(s, a, listed) : null, bb = b ? X.blockReason(s, b, listed) : null;
  const why = !st ? L('Sunucu bilgisi yok (çevrimiçi hesap gerekir)', 'Server info unavailable') : !cfg!.enabled ? X.REASON_TR.disabled : st.daily.left <= 0 || st.weekly.left <= 0 ? '' : !a || !b ? L('Kaynak ve hedef futbolcu seç', 'Pick source and target') : ba ? `${a.name}: ${X.REASON_TR[ba]}` : bb ? `${b.name}: ${X.REASON_TR[bb]}` : a.id === b.id ? X.REASON_TR.same : pool < 1 ? X.REASON_TR.no_points : !plan ? '' : !plan.ok ? X.REASON_TR[plan.err!] : s.money < plan.fee ? X.REASON_TR.no_gold : '';
  const limitHit = !!st && (st.daily.left <= 0 || st.weekly.left <= 0);
  const go = async () => { if (!a || !b || busy || !plan?.ok) return; setBusy(true); setMsg(''); const r = await X.runTransfer(() => useStore.getState().save as any, mutate as any, a.id, b.id, amt); setBusy(false);
    if (r.ok) { setRes({ sg: r.plan!.srcGen, tg: r.plan!.tgtGen, d: r.plan!.delivered, l: r.plan!.lost, sn: a.name, tn: b.name }); setFx(true); setTimeout(() => setFx(false), 2200); notify(L(`${a.name} → ${b.name}: ${fmt(r.plan!.delivered)} puan aktarıldı`, 'Transfer complete')); void reload(); } else { setMsg(X.REASON_TR[r.err || 'server'] || L('İşlem tamamlanamadı; altın, puan ve hakkın korundu.', 'Failed; nothing was lost.')); void reload(); } };
  const mine = [...s.players].sort((x, y) => poolPoints(y) - poolPoints(x) || y.ovr - x.ovr);
  return <Page title={L('Antrenman Aktarımı', 'Training Transfer')} back right={<button className="rbtn" aria-label={L('Nasıl çalışır?', 'How it works')} onClick={() => setInfo(true)}><Icon name="info" size={18} /></button>}>
    <div className="xf-bar">
      <div><small>{L('Günlük aktarım hakkı', 'Daily transfers')}</small><b>{st ? `${st.daily.left}/${st.daily.limit}` : '—'}</b></div>
      <div><small>{L('Haftalık kalan', 'Weekly left')}</small><b>{st ? `${st.weekly.left}/${st.weekly.limit}` : '—'}</b></div>
      <div><small>{L('Yenilenmeye kalan', 'Resets in')}</small><b>{st ? dur(left) : '—'}</b></div>
      <div><small>{L('Aktarım kaybı', 'Transfer loss')}</small><b>%{st?.loss ?? 10}</b></div>
    </div>
    {err && <div className="card"><p className="sm" style={{ color: RED, margin: 0 }}>{L('Aktarım için sunucu bağlantısı gerekir. Çevrimiçi hesapla giriş yapıp tekrar dene.', 'Server connection needed.')}</p></div>}
    {limitHit && <div className="card xf-warn"><p style={{ margin: 0 }}>{L('Günlük antrenman aktarımı hakkını kullandın. Hakların yenilendiğinde tekrar aktarım yapabilirsin.', 'You used your daily transfers. Try again when they renew.')}</p></div>}
    <div className={`xf-stage${fx ? ' fx' : ''}`}>
      <div className="xf-side"><b className="xf-lb">{L('KAYNAK', 'SOURCE')}</b>{a ? <PlayerCard p={a} variant="large" /> : <div className="xf-empty">{L('Futbolcu seç', 'Pick player')}</div>}<button className="btn sec sm" onClick={() => setPick('src')}>{a ? L('Değiştir', 'Change') : L('Kaynak Seç', 'Pick source')}</button>
        {a && <div className="xf-pts"><small>{L('Aktarılabilir antrenman puanı', 'Transferable points')}</small><b>{fmt(pool)}</b>{plan?.ok && <GenDelta a={plan.srcGen[0]} b={plan.srcGen[1]} />}</div>}</div>
      <div className="xf-mid" aria-hidden><div className="xf-beam"><i /><i /><i /><i /><i /></div><Icon name="swap" size={26} /></div>
      <div className="xf-side"><b className="xf-lb">{L('HEDEF', 'TARGET')}</b>{b ? <PlayerCard p={b} variant="large" /> : <div className="xf-empty">{L('Futbolcu seç', 'Pick player')}</div>}<button className="btn sec sm" onClick={() => setPick('tgt')}>{b ? L('Değiştir', 'Change') : L('Hedef Seç', 'Pick target')}</button>
        {b && <div className="xf-pts"><small>{L('Potansiyel', 'Potential')} {b.potential} · GEN {b.ovr}</small>{plan?.ok ? <GenDelta a={plan.tgtGen[0]} b={plan.tgtGen[1]} /> : <b>{b.ovr}</b>}</div>}</div>
    </div>
    {res && <div className="card" style={{ border: '1px solid rgba(76,195,138,.5)' }}><b style={{ color: GREEN }}>{L('Aktarım tamamlandı', 'Transfer complete')}</b><div className="xf-h"><span>{res.sn} GEN</span><GenDelta a={res.sg[0]} b={res.sg[1]} /></div><div className="xf-h"><span>{res.tn} GEN</span><GenDelta a={res.tg[0]} b={res.tg[1]} /></div><small className="mut">{L(`Hedefe ${fmt(res.d)} puan geçti, ${fmt(res.l)} puan kaybedildi.`, 'Done')}</small></div>}
    <div className="card xf-calc">
      <label className="xf-l">{L('Aktarılacak puan', 'Points to transfer')}<div className="xf-row"><input type="range" min={cfg ? Math.min(cfg.min, Math.max(1, maxAmt)) : 0} max={Math.max(1, maxAmt)} step={10} value={Math.min(amt, Math.max(1, maxAmt))} disabled={!a || pool < 1 || !cfg} onChange={(e) => setAmt(+e.target.value)} /><input className="xf-n" type="number" inputMode="numeric" value={amt} min={0} max={maxAmt} disabled={!a || pool < 1} onChange={(e) => setAmt(Math.max(0, Math.min(maxAmt, Math.floor(+e.target.value || 0))))} /></div></label>
      <div className="xf-q">{[25, 50, 100].map((q) => <button key={q} className="btn sec sm" disabled={!a || pool < 1} onClick={() => setAmt(Math.max(cfg?.min || 1, Math.floor((maxAmt * q) / 100)))}>%{q}</button>)}</div>
      <div className="xf-grid">
        <div><small>{L('Kaynaktan düşecek', 'Taken')}</small><b>{plan?.ok ? fmt(plan.taken) : '—'}</b></div>
        <div><small>{L('Hedefe geçecek', 'Delivered')}</small><b style={{ color: plan?.ok ? GREEN : undefined }}>{plan?.ok ? fmt(plan.delivered) : '—'}</b></div>
        <div><small>{L('Kaybedilecek puan', 'Lost')}</small><b style={{ color: plan?.ok ? RED : undefined }}>{plan?.ok ? fmt(plan.lost) : '—'}</b></div>
        <div><small>{L('İşlem ücreti', 'Fee')}</small><b>{plan?.ok ? `${fmt(plan.fee)} ${L('Altın', 'Gold')}` : '—'}</b></div>
      </div>
      {plan?.ok && plan.leftover > 0 && <p className="sm mut" style={{ margin: 0 }}>{L(`Hedefe sığmayan ${fmt(plan.leftover)} puan kaynak futbolcuda kalır.`, `${fmt(plan.leftover)} points stay with the source.`)}</p>}
      <p className="sm mut" style={{ margin: 0 }}>{L('Bakiyen', 'Balance')}: {money(s.money)} {L('Altın', 'Gold')}{cfg ? ` · ${L('Miktar', 'Range')}: ${fmt(cfg.min)}–${fmt(cfg.max)}` : ''}</p>
      {(why || msg) && <p className="sm" style={{ color: RED, margin: 0 }}>{msg || why}</p>}
      <button className="btn" style={{ minHeight: 48 }} disabled={busy || !plan?.ok || !!why || limitHit} onClick={() => void go()}>{busy ? '…' : L('Aktarımı Onayla', 'Confirm transfer')}</button>
    </div>
    <div className="card"><b className="gold">{L('Aktarım geçmişi', 'History')}</b>{hist.length ? hist.slice(0, 15).map((h) => <div key={h.opId} className="xf-h"><span style={{ minWidth: 0, overflowWrap: 'anywhere' }}>{h.srcName} → {h.tgtName}<small className="mut" style={{ display: 'block' }}>{new Date(h.at).toLocaleString('tr-TR')}</small></span><span style={{ textAlign: 'right' }}><b>{fmt(h.delivered)}</b> <small className="mut">/ {fmt(h.taken)}</small><small style={{ display: 'block', color: RED }}>−{fmt(h.lost)} · {fmt(h.gold)} {L('Altın', 'Gold')}</small></span></div>) : <p className="sm mut" style={{ margin: '6px 0 0' }}>{L('Henüz aktarım yapmadın.', 'No transfers yet.')}</p>}</div>
    {pick && <div className="modal" role="dialog" aria-modal="true" onClick={() => setPick(null)}><div className="sheet xf-pick" onClick={(e) => e.stopPropagation()}><b>{pick === 'src' ? L('Kaynak futbolcu', 'Source player') : L('Hedef futbolcu', 'Target player')}</b>
      <div className="xf-list">{mine.filter((p) => (pick === 'src' ? true : p.id !== src)).map((p) => { const r = X.blockReason(s, p, listed); const pp = poolPoints(p); const dis = !!r || (pick === 'src' && pp < 1) || (pick === 'tgt' && p.ovr >= p.potential);
        return <button key={p.id} className="xf-it" disabled={dis} onClick={() => { if (pick === 'src') { setSrc(p.id); if (tgt === p.id) setTgt(null); } else setTgt(p.id); setPick(null); }}><PlayerCard p={p} variant="mini" /><span className="xf-in"><b>{p.name}</b><small>GEN {p.ovr} · {L('Pot.', 'Pot.')} {p.potential} · {pp} {L('puan', 'pts')}</small>{(r || (pick === 'src' && pp < 1) || (pick === 'tgt' && p.ovr >= p.potential)) && <small style={{ color: RED }}>{r ? X.REASON_TR[r] : pick === 'src' ? L('Aktarılabilir puan yok', 'No points') : L('Potansiyel sınırında', 'At potential')}</small>}</span></button>; })}</div>
      <button className="btn sec" onClick={() => setPick(null)}>{L('Kapat', 'Close')}</button></div></div>}
    {info && <div className="modal" role="dialog" aria-modal="true" onClick={() => setInfo(false)}><div className="sheet xf-pick" onClick={(e) => e.stopPropagation()}><b>{L('Nasıl çalışır?', 'How it works')}</b>
      <ul className="xf-ul"><li>{L('Yalnız antrenmanla kazandığın gelişim aktarılır. Doğal güç, yıldız, seviye, potansiyel, özel yetenekler, normal XP ve kart geliştirmeleri aktarılmaz.', 'Only training progress moves.')}</li><li>{L(`Her aktarımda puanın %${st?.loss ?? 10}'u kaybolur; aktarım yeni gelişim üretmez.`, 'Each transfer loses a share of points.')}</li><li>{L('Hedef futbolcunun potansiyel sınırı aşılmaz; sığmayan puan kaynak futbolcuda kalır.', 'Potential cap is never exceeded.')}</li><li>{L('Kaynak futbolcu silinmez; aktarılan gelişim kaynaktan düşer ve GEN değeri azalabilir.', 'The source loses the moved progress.')}</li><li>{L('Günlük ve haftalık hak sınırı vardır; ek hak reklam veya elmasla alınamaz, kullanılmayan haklar devretmez.', 'Daily and weekly limits apply.')}</li><li>{L('Kiralık, pazarda satışta, antrenmanda veya maçtaki futbolcu aktarıma katılamaz.', 'Rented, listed, training or live players are blocked.')}</li><li>{L('İşlem ücreti aktarılan puana göre değişir; başarısız işlemde altın ve hak düşmez.', 'Fee depends on points; failures cost nothing.')}</li></ul>
      {st && <div className="sm mut">{st.tiers.map((t, i) => <div key={i}>{i ? fmt(st.tiers[i - 1].upTo + 1) : 1}–{fmt(t.upTo)} {L('puan', 'pts')}: {fmt(t.fee)} {L('Altın', 'Gold')}</div>)}</div>}
      <button className="btn" onClick={() => setInfo(false)}>{L('Anladım', 'Got it')}</button></div></div>}
  </Page>;
}
