// V4.3.193: Klan Savaşları > Otomatik Savaş (ücretli savaş hakkı paketi + otomatik yenileme). Tüm işlemler sunucuda doğrulanır.
import React, { useCallback, useEffect, useState } from 'react';
import { getLang } from '../i18n';
import { api } from '../game/online';
import { useStore } from '../game/store';
import { applyDebits, opIdFor, clearOpId, isRetryable, type AwPack, type AwView } from '../game/autoWar';
import { askConfirm } from './confirmBox';
import { Select } from './Select';
import { toastPush } from '../game/toastMgr';
import { APP_VERSION } from '../game/version';

const L = (tr: string, en: string) => (getLang() === 'tr' ? tr : en);
const nf = (n: number) => Math.round(n).toLocaleString(getLang() === 'tr' ? 'tr-TR' : undefined);
const INFO = 'M12 8h.01M11 12h1v5h1M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Z';
const Svg = ({ d, s = 14, w = 2.4 }: { d: string; s?: number; w?: number }) => <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={d} /></svg>;
const X = 'M7 7l10 10M17 7 7 17', TICK = 'M5 12.5l4.5 4.5L19 7.5', LOOP = 'M20 11a8 8 0 0 0-14.5-4.2M4 4v4h4M4 13a8 8 0 0 0 14.5 4.2M20 20v-4h-4', PAUSE = 'M9 7v10M15 7v10';
const ERR: Record<string, [string, string]> = {
  insufficient: ['Elmas bakiyen yetersiz.', 'Not enough diamonds.'], forbidden: ['Bu işlem için klan başkanı veya savaş yetkisi gerekir.', 'Clan leader or war permission required.'], disabled: ['Otomatik Savaş şu an kapalı.', 'Auto War is currently off.'],
  limit_wars: ['Klanın saklayabileceği savaş hakkı sınırına ulaşıldı.', 'The clan war-right limit was reached.'], limit_clans: ['Otomatik Savaş kullanan klan sınırına ulaşıldı.', 'The active-clan limit was reached.'], renew_disabled: ['Otomatik yenileme şu an kapalı.', 'Auto renew is currently off.'],
  unknown_pack: ['Paket bulunamadı.', 'Pack not found.'], no_pack: ['Önce bir paket satın al.', 'Buy a pack first.'], no_clan: ['Klan bulunamadı.', 'No clan.'], pack_removed: ['Bu paket artık satılmıyor.', 'This pack is no longer sold.'], confirm_required: ['Paket fiyatı değişti; yeniden onay gerekir.', 'The pack price changed; confirm again.'],
};
const errToast = (r: any, srvBuild?: string) => { const k = String(r?.data?.error || '').split(':')[0]; let msg: string;
  if (k === 'invalid' && r?.data?.field) msg = L(`Geçersiz istek — ${r.data.field}: ${r.data.reason || 'reddedildi'}`, `Invalid request — ${r.data.field}: ${r.data.reason || 'rejected'}`);
  else if (ERR[k]) msg = errTxt(r.data.error);
  else { const mine = APP_VERSION; const diff = srvBuild && mine !== 'dev' && srvBuild !== mine ? L(` Sunucu ${srvBuild}, uygulama ${mine}: sürümler farklı, güncelle.`, ` Server ${srvBuild}, app ${mine}: versions differ, update.`) : ''; msg = errTxt(r?.data?.error) + ` (${k || (r?.status ? 'HTTP ' + r.status : 'bağlantı')}${r?.data?.detail ? ': ' + r.data.detail : ''})` + diff; }
  toastPush({ msg, cat: 'error' }); };
const errTxt = (e?: string) => { if (e === 'op_restricted') return L('İşlem tamamlanamadı.', 'Could not complete.'); const k = String(e || '').split(':')[0]; return ERR[k] ? L(...ERR[k]) : L('İşlem tamamlanamadı.', 'Could not complete.'); };
const INFO_TXT = 'Otomatik Savaş sistemi, mevcut klan savaşınız tamamlandığında sizin yerinize yeni rakip arar. Oyunda olmasanız bile çalışır. Otomatik yenileme açık olduğunda paket tamamlanınca aynı paket elmas bakiyenizden tekrar satın alınır. Yetersiz bakiye durumunda sistem duraklatılır. Otomatik yenilemeyi istediğiniz zaman kapatabilirsiniz. Kullanılmamış savaş haklarınız korunur.';
const INFO_EN = 'Auto War looks for a new opponent for you when your current clan war is finished. It works even when you are offline. With auto renew on, the same pack is bought again from your diamonds when the pack is used up. If your balance is not enough the system pauses. You can turn auto renew off at any time. Unused war rights are kept.';

function InfoHead({ t }: { t: string }) { const [o, setO] = useState(false); return <><div className="aw-h"><b>{t}</b><button type="button" className="aw-i" onClick={() => setO((x) => !x)} aria-label={L('Bilgi', 'Info')} aria-expanded={o}><Svg d="M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM12 11v5M12 8h.01" s={16} w={2} /></button></div>{o && <p className="aw-itx" role="note">{L(INFO_TXT, INFO_EN)}</p>}</>; }

/** Sunucunun gerçek arama durumu: arama sürüyorsa "Otomatik rakip aranıyor...", değilse engelleme nedeni. */
export const whyMsg = (w?: { code: string; text: string } | null) => (!w ? '' : w.code === 'searching' ? L('Otomatik rakip aranıyor...', 'Auto searching for an opponent...') : w.text);
/** Gösterge etiketi: sunucunun bildirdiği gerçek durum. kind: ok = çalışıyor, warn = bekliyor / işlem gerekiyor. */
const ST: Record<string, [string, string, 'ok' | 'warn']> = {
  active: ['Aktif', 'Active', 'ok'], members_busy: ['Aktif · üyeler savaşta', 'Active · members at war', 'ok'], last_wars: ['Son savaşlar sürüyor', 'Last wars running', 'ok'], searching: ['Rakip aranıyor', 'Searching', 'ok'], renewing: ['Paket yenileniyor', 'Renewing pack', 'ok'], repairing: ['Yarım kalan yenileme onarılıyor', 'Repairing renewal', 'warn'],
  waiting_members: ['Uygun üye bekleniyor', 'Waiting for members', 'warn'], need_real: ['Gerçek üye bekleniyor', 'Real members needed', 'warn'], ai_off: ['Uygun üye bekleniyor', 'Waiting for members', 'warn'], insufficient: ['Elmas yetersiz', 'Not enough diamonds', 'warn'], renew_limit: ['Yenileme limiti doldu', 'Renewal limit reached', 'warn'], renew_ended: ['Yenileme sona erdi', 'Renewal ended', 'warn'], daily_limit: ['Günlük savaş limiti doldu', 'Daily war limit', 'warn'], confirm: ['Fiyat onayı bekleniyor', 'Confirm new price', 'warn'], paused: ['Duraklatıldı', 'Paused', 'warn'], server_error: ['Sunucu hatası, yeniden denenecek', 'Server error, retrying', 'warn'], renew_admin_off: ['Yenileme geçici kapalı', 'Renewal is off', 'warn'], admin_off: ['Yönetim durdurdu', 'Stopped by admins', 'warn'], system_off: ['Sistem kapalı', 'System off', 'warn'], no_rights: ['Savaş hakkı bitti', 'No war rights', 'warn'],
};
export function AutoWarBtn({ onChanged }: { onChanged?: () => void } = {}) {
  const [v, setV] = useState<AwView | null>(null); const [open, setOpen] = useState<'buy' | 'manage' | null>(null); const [tick, setTick] = useState(0);
  const notify = useStore((x) => x.notify);
  const load = useCallback(async () => { const r = await api<any>('GET', '/api/autowar'); if (r.ok && r.data && !r.data.error) setV(r.data); }, []);
  useEffect(() => { void applyDebits().then(() => load()); if (tick > 0) onChanged?.(); }, [tick, load]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const i = setInterval(() => setTick((n) => n + 1), 30_000); return () => clearInterval(i); }, []);
  if (!v) return null; if (!v.enabled && !v.state) return null; const s = v.state;
  const active = !!s && s.on && (s.left > 0 || s.inflight > 0 || (!!s.renew?.on && s.renew.status !== 'ended'));
  const low = !!s?.renew?.on && s.renew.status === 'insufficient'; const conf = !!s?.renew?.on && s.renew.status === 'confirm'; const renewOn = !!s?.renew?.on && s.renew.status !== 'ended';
  const code = s?.on ? (s.paused ? 'paused' : low ? 'insufficient' : conf ? 'confirm' : v.why?.code || (active ? 'active' : 'no_rights')) : ''; const lb = code ? ST[code] : undefined; const warn = lb?.[2] === 'warn';
  const cls = !active ? 'off' : warn ? 'pause' : 'on';
  const toggleRenew = async (e: React.SyntheticEvent) => {
    e.stopPropagation(); if (!active || !v.canManage) { setOpen('manage'); return; }
    const to = !renewOn; const ok = await askConfirm(to ? L('Otomatik yenileme açılsın mı? Paket bitince aynı paket elmas bakiyenden otomatik satın alınır.', 'Turn on auto renew? When the pack ends, the same pack is bought again from your diamonds.') : L('Otomatik yenileme kapatılsın mı? Mevcut paketteki savaşlar sürer, yeni paket alınmaz.', 'Turn off auto renew? Current wars continue; no new pack is bought.'), { ok: to ? L('Aç', 'Turn on') : L('Kapat', 'Turn off'), no: L('Vazgeç', 'Cancel') }); if (!ok) return;
    const r = await api<any>('PUT', '/api/autowar/renew', { on: to, confirm: false }); if (!r.ok && r.data?.error === 'confirm_required') { setOpen('manage'); errToast({ data: { error: 'confirm_required' } }); } else notify(r.ok ? (to ? (r.data?.why ? whyMsg(r.data.why) : L('Otomatik yenileme açıldı.', 'Auto renew on.')) : L('Otomatik yenileme kapatıldı.', 'Auto renew off.')) : errTxt(r.data?.error)); setTick((n) => n + 1);
  };
  return <>
    <span className={`aw-btn ${cls}`} role="button" tabIndex={0} onClick={() => setOpen(active ? 'manage' : 'buy')} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setOpen(active ? 'manage' : 'buy'); } }} aria-label={L('Otomatik Savaş', 'Auto War')}>
      <i className={`aw-dot ${active ? (warn ? 'p' : 'g') : 'r'}`}><Svg d={!active ? X : s!.paused ? PAUSE : TICK} s={11} w={3} /></i>
      <b className="aw-t">{L('Otomatik Savaş', 'Auto War')}</b>
      {active && <small className="aw-n">{s!.left}/{s!.total}</small>}
      {lb && code !== 'active' ? <em className={warn ? 'aw-warn' : 'aw-srch'} role="status">{L(lb[0], lb[1])}</em> : null}
      {active && <span className={`aw-loop ${renewOn ? 'on' : ''}`} role="button" tabIndex={0} onClick={(e) => void toggleRenew(e)} onKeyDown={(e) => { if (e.key === 'Enter') void toggleRenew(e); }} aria-label={L('Otomatik yenileme', 'Auto renew')} title={renewOn ? L('Otomatik yenileme açık', 'Auto renew on') : L('Otomatik yenileme kapalı', 'Auto renew off')}><Svg d={LOOP} s={14} w={2.4} /></span>}
    </span>
    {open === 'buy' && <BuyModal v={v} onClose={() => setOpen(null)} onDone={() => { setTick((n) => n + 1); }} />}
    {open === 'manage' && s && <ManageModal v={v} onClose={() => setOpen(null)} onBuy={() => setOpen('buy')} onDone={() => setTick((n) => n + 1)} />}
  </>;
}

function BuyModal({ v, onClose, onDone }: { v: AwView; onClose: () => void; onDone: () => void }) {
  const notify = useStore((x) => x.notify); const local = useStore((x) => (x.save as any)?.diamonds ?? 0) as number;
  const [pid, setPid] = useState<string>(v.packs.find((p) => p.wars === 10)?.id || v.packs[0]?.id || ''); const [renew, setRenew] = useState(false); const [max, setMax] = useState(0); const [busy, setBusy] = useState(false); const [bal, setBal] = useState(v.balanceKnown ? v.balance : local);
  useEffect(() => { void (async () => { try { await (await import('../game/adminSync')).syncNow(); const r = await api<any>('GET', '/api/autowar'); if (r.ok && r.data?.balanceKnown) setBal(r.data.balance); } catch { /* */ } })(); }, []);
  const p: AwPack | undefined = v.packs.find((x) => x.id === pid); const after = bal - (p?.diamonds ?? 0); const can = v.canManage && !!p && after >= 0 && v.enabled && !busy;
  const buy = async () => { if (!p || !can) return; setBusy(true); try {
    const wantRenew = !!(renew && v.renewEnabled); const maxRenew = wantRenew && Number.isInteger(max) && max >= 0 ? max : 0; // "İptal edilene kadar" = sayısal 0
    const opId = opIdFor(`${p.id}|${wantRenew ? 1 : 0}|${maxRenew}`);
    const r = await api<any>('POST', '/api/autowar/buy', { packId: p.id, opId, renew: wantRenew, maxRenew, price: p.diamonds });
    if (r.ok && r.data?.ok) { clearOpId(); await applyDebits(); notify(L(`Otomatik Savaş başladı: ${p.wars} savaş hakkı. `, `Auto War started: ${p.wars} war rights. `) + whyMsg(r.data?.why)); onDone(); onClose(); }
    else if (r.data?.error === 'price_changed') { clearOpId(); notify(L('Bilgiler güncellendi. Tekrar deneyin.', 'Details updated. Try again.')); onDone(); onClose(); } /* güncel fiyat yüklenir; yeniden onay gerekir */
    else { if (!isRetryable(r)) clearOpId(); errToast(r, v.build); if (isRetryable(r)) notify(L('Bağlantı kesilmiş olabilir; tekrar bastığında aynı işlem kimliği kullanılır, elmas iki kez düşmez.', 'The connection may have dropped; retrying reuses the same operation id, so diamonds are not charged twice.')); }
  } catch { toastPush({ msg: L('Bağlantı hatası, satın alma tamamlanamadı. Tekrar denersen aynı işlem kimliği kullanılır.', 'Connection error. Retrying reuses the same operation id.'), cat: 'error' }); } finally { setBusy(false); } };
  return <div className="modal aw-modal" role="dialog" aria-modal="true" onClick={onClose}><div className="aw-sheet" onClick={(e) => e.stopPropagation()}>
    <InfoHead t={L('Otomatik Savaş', 'Auto War')} />
    <p className="aw-sub">{L('1 hak = bir klan savaşının tamamı. Hak, savaş başarıyla kurulduğunda düşer.', '1 right = one whole clan war. A right is used when a war is successfully created.')}</p>
    <div className="aw-packs">{v.packs.map((x) => <button key={x.id} className={`aw-pk${x.id === pid ? ' sel' : ''}`} onClick={() => setPid(x.id)} aria-pressed={x.id === pid}><b>{x.wars} {L('savaş', x.wars > 1 ? 'wars' : 'war')}</b><span>{nf(x.diamonds)} {L('elmas', 'diamonds')}</span></button>)}</div>
    <div className="aw-sum"><div><span>{L('Mevcut bakiye', 'Balance')}</span><b>{nf(bal)}</b></div><div><span>{L('Paket ücreti', 'Pack price')}</span><b>{nf(p?.diamonds ?? 0)}</b></div><div className={after < 0 ? 'bad' : ''}><span>{L('Satın alma sonrası', 'After purchase')}</span><b>{after < 0 ? L('Yetersiz', 'Not enough') : nf(after)}</b></div></div>
    {v.renewEnabled && <label className="aw-ren"><span><b>{L('Otomatik Yenile', 'Auto renew')}</b><small>{L('Paket bitince aynı paket bakiyenden otomatik alınır.', 'The same pack is bought again when it ends.')}</small></span><button role="switch" aria-checked={renew} className={`cw-sw${renew ? ' on' : ''}`} onClick={() => setRenew((x) => !x)} aria-label={L('Otomatik Yenile', 'Auto renew')}><i /></button></label>}
    {renew && v.renewEnabled && <label className="aw-mx"><span>{L('En fazla yenileme', 'Max renewals')}</span><Select value={max} onChange={(e) => setMax(Number(e.target.value))}><option value={0}>{L('İptal edilene kadar', 'Until cancelled')}</option>{[1, 2, 3, 5, 10].map((n) => <option key={n} value={n}>{n}</option>)}</Select></label>}
    {!v.canManage && <p className="aw-note">{L('Satın alma ve yönetim yalnızca klan başkanı veya savaş yetkisi olan üyeler içindir.', 'Only the clan leader or members with war permission can buy and manage.')}</p>}
    <div className="aw-f"><button className="btn sec" onClick={onClose}>{L('Vazgeç', 'Cancel')}</button><button className="btn" disabled={!can} onClick={() => void buy()}>{busy ? '…' : L('Satın Al ve Başlat', 'Buy and Start')}</button></div>
  </div></div>;
}

function ManageModal({ v, onClose, onBuy, onDone }: { v: AwView; onClose: () => void; onBuy: () => void; onDone: () => void }) {
  const notify = useStore((x) => x.notify); const s = v.state!; const [busy, setBusy] = useState(false); const [max, setMax] = useState(s.renew?.max ?? 0); const r = s.renew; const renewOn = !!r?.on && r.status !== 'ended'; const can = v.canManage && !busy;
  const act = async (p: Promise<any>, ok: string) => { setBusy(true); try { const x = await p; if (x.ok && !x.data?.error) notify(x.data?.why ? whyMsg(x.data.why) : ok); else errToast(x); onDone(); } finally { setBusy(false); } };
  const cur = s.packNow || s.pack; const rs = !r ? L('Kapalı', 'Off') : r.status === 'insufficient' ? L('Bakiye yetersiz (duraklatıldı)', 'Low balance (paused)') : r.status === 'confirm' ? L('Onay bekliyor', 'Needs confirmation') : renewOn ? (r.max > 0 ? L(`Açık (${r.count}/${r.max})`, `On (${r.count}/${r.max})`) : L('Açık (iptal edilene kadar)', 'On (until cancelled)')) : L('Kapalı', 'Off');
  const toggle = async () => { if (!can) return; const to = !renewOn; const q = await askConfirm(to ? L('Otomatik yenileme açılsın mı?', 'Turn on auto renew?') : L('Otomatik yenileme kapatılsın mı? Mevcut paketteki savaşlar sürer, yeni paket alınmaz.', 'Turn off auto renew? Current wars continue; no new pack is bought.'), { ok: to ? L('Aç', 'Turn on') : L('Kapat', 'Turn off'), no: L('Vazgeç', 'Cancel') }); if (!q) return; await act(api('PUT', '/api/autowar/renew', { on: to, maxRenew: max, confirm: false }), to ? L('Otomatik yenileme açıldı.', 'Auto renew on.') : L('Otomatik yenileme kapatıldı.', 'Auto renew off.')); };
  const approveNew = async () => { if (!can) return; const q = await askConfirm(L(`Yeni paket: ${cur?.wars} savaş, ${cur?.diamonds} elmas. Bu fiyatla otomatik yenileme onaylansın mı?`, `New pack: ${cur?.wars} wars, ${cur?.diamonds} diamonds. Confirm auto renew at this price?`), { ok: L('Onayla', 'Confirm'), no: L('Vazgeç', 'Cancel') }); if (q) await act(api('PUT', '/api/autowar/renew', { on: true, maxRenew: max, confirm: true }), L('Yeni fiyat onaylandı.', 'New price confirmed.')); };
  return <div className="modal aw-modal" role="dialog" aria-modal="true" onClick={onClose}><div className="aw-sheet" onClick={(e) => e.stopPropagation()}>
    <InfoHead t={L('Otomatik Savaş Yönetimi', 'Auto War')} />
    {v.why && s.on && <p className="aw-why" role="status"><b>{L('Durum', 'Status')}:</b> {v.why.text}{v.why.extra?.teams ? ` · ${L('Aranan ekip', 'Searching teams')}: ${v.why.extra.teams}` : ''}{v.why.extra?.eligible != null && v.why.code === 'waiting_members' ? ` · ${L('Uygun üye', 'Eligible')}: ${v.why.extra.eligible}` : ''}</p>}
    {v.adminStopped && <p className="aw-note">{L('Bu klan için Otomatik Savaş yönetim tarafından durduruldu.', 'Auto War is stopped for this clan by the admins.')}</p>}
    <div className="aw-grid">
      <div><span>{L('Kalan savaş hakkı', 'Rights left')}</span><b>{s.left}/{s.total}</b></div><div><span>{L('Tamamlanan savaş', 'Wars done')}</span><b>{s.completed}</b></div>
      <div><span>{L('Mevcut paket ücreti', 'Pack price')}</span><b>{cur ? `${nf(cur.diamonds)} ${L('elmas', 'dia.')}` : '—'}</b></div><div><span>{L('Otomatik yenileme', 'Auto renew')}</span><b className={r?.status === 'insufficient' ? 'warn' : ''}>{rs}</b></div>
      <div><span>{L('Gerçekleşen yenileme', 'Renewals')}</span><b>{s.renewals}</b></div><div><span>{L('Toplam harcanan elmas', 'Diamonds spent')}</span><b>{nf(s.spent)}</b></div>
    </div>
    {s.inflight > 0 && <p className="aw-sub">{L(`${s.inflight} savaş sürüyor; boştaki üyelerle yeni ekip kurulmaya devam eder.`, `${s.inflight} war(s) in progress; free members keep forming new teams.`)}</p>}
    {r?.changed && r.on && <p className="aw-note">{L(`Paket fiyatı/içeriği değişti: ${cur?.wars} savaş, ${cur?.diamonds} elmas. Otomatik yenileme için yeniden onay gerekir.`, `Pack price/content changed: ${cur?.wars} wars, ${cur?.diamonds} diamonds. Re-confirm to keep auto renew.`)}</p>}
    {v.canManage ? <>
      {!renewOn && v.renewEnabled && <label className="aw-mx"><span>{L('En fazla yenileme', 'Max renewals')}</span><Select value={max} onChange={(e) => setMax(Number(e.target.value))}><option value={0}>{L('İptal edilene kadar', 'Until cancelled')}</option>{[1, 2, 3, 5, 10].map((n) => <option key={n} value={n}>{n}</option>)}</Select></label>}
      <div className="aw-acts">
        {v.renewEnabled && <button className="btn sec" disabled={!can} onClick={() => void toggle()}>{renewOn ? L('Yenilemeyi Kapat', 'Turn off renew') : L('Yenilemeyi Aç', 'Turn on renew')}</button>}
        {(r?.status === 'confirm' || r?.changed) && r?.on && <button className="btn sec" disabled={!can} onClick={() => void approveNew()}>{L('Yeni Fiyatı Onayla', 'Confirm new price')}</button>}
        <button className={`btn ${s.paused ? '' : 'sec'}`} disabled={!can || v.adminStopped} onClick={() => void act(api('PUT', '/api/autowar/pause', { paused: !s.paused }), s.paused ? L('Otomatik Savaş devam ediyor.', 'Auto War resumed.') : L('Otomatik Savaş durduruldu; kalan haklar saklanır.', 'Auto War paused; rights are kept.'))}>{s.paused ? L('Devam Ettir', 'Resume') : L('Durdur', 'Pause')}</button>
      </div>
      <button className="aw-link" onClick={onBuy}>{L('Paket ekle', 'Add a pack')}</button>
    </> : <p className="aw-note">{L('Durumu görebilirsin; ayarları yalnızca klan başkanı veya yetkili üyeler değiştirebilir.', 'You can view the status; only the leader or authorised members can change settings.')}</p>}
    <div className="aw-f"><button className="btn sec" onClick={onClose}>{L('Kapat', 'Close')}</button></div>
  </div></div>;
}
