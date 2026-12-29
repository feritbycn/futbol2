import { adPaused, adLbl } from '../game/adPause';
import { AdPauseNote } from '../ui/AdPauseNote';
import { nextIsCup } from '../ui/NextCupBar';
import { useEffect, useState } from 'react';
import { getLang } from '../i18n';
import { useStore } from '../game/store';
import * as G from '../game/state';
import * as Cal from '../game/calendar';
import * as S from '@fi/shared';
import * as MD from '../game/matchday';
import * as CTm from '../game/careerTime';
import { playAd } from '../game/ads';
import { Emblem, Icon } from '../ui/common';

const L = (tr: string, en: string) => (getLang() === 'tr' ? tr : en);
export const fmtMs = (ms: number) => { const t = Math.max(0, Math.round(ms / 1000)), h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), sec = t % 60; return h ? `${h}${L('sa', 'h')} ${m}${L('dk', 'm')}` : `${m}:${String(sec).padStart(2, '0')}`; };
/** Maç Tarihine Git: önce doğrula, sunucudan hak al (tek-kez anahtar), sonra takvimi maç gününe ilerlet. Başarısızsa hak iade edilir. Aradaki günler Cal.advanceDay ile TEK TEK işlenir. */
export async function jumpToMatch(): Promise<{ ok: boolean; err?: string; resetMs?: number; days?: number }> {
  const st = useStore.getState(); const s = st.save as G.Save; const nm = Cal.nextMatch(s); const nd = Cal.nextUserDay(s); if (!nm || nd === undefined || s.seasonStarted === false) return { ok: false, err: 'none' };
  const cal = Cal.calRead(s); const waiting = nd <= cal.day && !MD.gate(s).ok; /* maç günündeyiz ama kickoff bekleniyor: hak bu beklemeyi atlar */ if (nd <= cal.day && !waiting) return { ok: false, err: 'already_today' };
  if (MD.view(s).status === 'IN_PROGRESS') return { ok: false, err: 'in_progress' }; /* devam eden maç bitmeden tarih atlanmaz */
  const c = await CTm.claimJump(s); if (!c.ok) return { ok: false, err: c.err, resetMs: c.resetMs };
  const r = st.mutate((x: G.Save) => { const res = nd > cal.day ? Cal.goToNextMatch(x) : ({ ok: true, days: 0 } as any); if (res.days > 0) (x as any).calTick = { at: Date.now() }; const skipped = MD.skipWait(x); return { ...res, skipped }; }) as any;
  if (!r || (!r.days && !r.skipped)) { await c.release(); return { ok: false, err: r?.reason || 'blocked' }; }
  return { ok: true, days: r.days };
}
/** Test yetkisi (yönetici verir): sunucu her kullanımda doğrular. Devam eden maça dokunmaz; yalnız bekleme/sonraki maç gününe geçişi atlar. */
export interface TAccess { active: boolean; to: number | null }
export async function testAccess(): Promise<TAccess> { try { const { api, getSess } = await import('../game/online'); if (!getSess()) return { active: false, to: null }; const r = await api<any>('GET', '/api/me/test-access'); return r.ok ? { active: !!r.data?.active, to: r.data?.to ?? null } : { active: false, to: null }; } catch { return { active: false, to: null }; } }
export async function testSkip(): Promise<{ ok: boolean; err?: string }> {
  const st = useStore.getState(); const s = st.save as G.Save; const nm = Cal.nextMatch(s); const nd = Cal.nextUserDay(s); if (!nm || nd === undefined || s.seasonStarted === false) return { ok: false, err: 'none' };
  if (MD.view(s).status === 'IN_PROGRESS') return { ok: false, err: 'in_progress' }; /* canlı maçta test atlaması yok */
  const cal = Cal.calRead(s); const waiting = nd <= cal.day && !MD.gate(s).ok; if (nd <= cal.day && !waiting) return { ok: false, err: 'already_today' };
  const { api } = await import('../game/online'); const r = await api<any>('POST', '/api/me/test-access/use', { key: `${s.season}:${nm.round}:${nm.home}-${nm.away}`.replace(/[^\w:.-]/g, '_').slice(0, 80) }); if (!r.ok) return { ok: false, err: r.status === 403 && r.data?.err === 'not_authorized' ? 'not_authorized' : r.status === 429 ? 'rate' : r.status === 0 ? 'offline' : `server:${r.status}:${String((r.data as any)?.err || (r.data as any)?.error || '').slice(0, 30)}` };
  const out = st.mutate((x: G.Save) => { const res = nd > cal.day ? Cal.goToNextMatch(x) : ({ ok: true, days: 0 } as any); if (res.days > 0) (x as any).calTick = { at: Date.now() }; const skipped = MD.skipWait(x); return { ...res, skipped }; }) as any;
  return out && (out.days || out.skipped) ? { ok: true } : { ok: false, err: 'blocked' };
}
/** Reklamla süreyi azalt: reklam TAMAMLANMADAN ödül yok; yüklenmezse/kapatılırsa hak tüketilmez. */
export async function adSpeedUp(): Promise<{ ok: boolean; err?: string; before?: number; after?: number }> {
  const st = useStore.getState(); const s0 = st.save as G.Save; const a = await CTm.adState(s0); if (a.left <= 0) return { ok: false, err: 'no_ads_left' };
  const r = await playAd({ cat: 'time', pid: 'time' }); if (!r.ok) return { ok: false, err: r.err };
  if (a.source === 'local') CTm.noteLocalAd(st.save as G.Save);
  const out = st.mutate((x: G.Save) => G.speedUpMatch(x, Date.now())) as any; return { ok: true, before: out?.before, after: out?.after };
}
export const errTxt = (e0?: string) => { const e = e0?.startsWith('server:') ? 'server' : e0; const det = e0?.startsWith('server:') ? ` (${e0.slice(7)})` : ''; return errTxt0(e) + det; };
const errTxt0 = (e?: string) => ({ in_progress: L('Devam eden maç bitmeden kullanılamaz.', 'Not available during a live match.'), not_authorized: L('Bu işlem şu an kullanılamıyor.', 'Not available right now.'), rate: L('Çok hızlı denedin; biraz bekle.', 'Too fast; wait a moment.'), offline: L('Sunucuya ulaşılamadı.', 'Server unreachable.'), server: L('Sunucu isteği reddetti; tekrar dene.', 'Server rejected the request; try again.'), no_jumps_left: L('Ücretsiz hakkın kalmadı (0 hak).', 'No free jumps left (0).'), no_ads_left: L('Bugünkü reklam hakkın bitti.', 'No ad speed-ups left today.'), ads_unavailable: L('Reklam şu an kullanılamıyor.', 'Ads are unavailable right now.'), already_today: L('Zaten maç günündesin.', 'It is already match day.'), no_fill: L('Reklam yüklenemedi; hak harcanmadı.', 'Ad did not load; nothing spent.') } as Record<string, string>)[e || ''] || L('İşlem yapılamadı; hak harcanmadı.', 'Could not complete; nothing was spent.');
/** Yaklaşan karşılaşma kartı (Maçlar ekranı): rakip, armalar, tür, tarih, kalan oyun günü, kalan gerçek süre, ilerleme çubuğu, haklar ve altı eylem. */
export function MatchTimeCard() {
  const s = useStore((x) => x.save as G.Save), go = useStore((x) => x.go), notify = useStore((x) => x.notify); const [, tick] = useState(0); const [js, setJs] = useState<CTm.JumpState | null>(null), [ad, setAd] = useState<CTm.AdState | null>(null), [busy, setBusy] = useState(false);
  const [ta, setTa] = useState<TAccess>({ active: false, to: null }); const refresh = () => { void CTm.jumpState(s).then(setJs); void CTm.adState(s).then(setAd); void testAccess().then(setTa); };
  useEffect(() => { refresh(); const id = setInterval(() => tick((n) => n + 1), 1000); return () => clearInterval(id); }, []);
  if (nextIsCup(s)) return null; const nm = Cal.nextMatch(s); if (!nm || G.seasonOver(s)) return null; const tr = getLang() === 'tr';
  const home = nm.home === G.MY_ID, oppId = home ? nm.away : nm.home, opp = G.clubDef(s, oppId), md = S.matchDay(nm.round), today = Cal.calRead(s).day, left = Math.max(0, md - today); const eta = G.nextMatchEta(s, Date.now());
  const prev = Cal.myFixtures(s).filter((f) => f.played).map((f) => S.matchDay(f.round)).pop() ?? 0; const span = Math.max(1, md - prev), prog = Math.min(1, Math.max(0, (today - prev + (eta ? eta.frac : 0)) / span));
  const matchDay = left === 0, started = s.seasonStarted !== false;
  const run = async (f: () => Promise<{ ok: boolean; err?: string; resetMs?: number }>, okMsg: string) => { if (busy) return; setBusy(true); try { const r = await f(); notify(r.ok ? okMsg : errTxt(r.err)); } finally { setBusy(false); refresh(); } };
  const unl = !!js?.unlimited; const jumpLbl = unl ? L('Maç Tarihine Git', 'Go to Match Date') : `${L('Maç Tarihine Git', 'Go to Match Date')} — ${js ? `${js.left}/${js.max}` : '…'} ${L('Hak', 'left')}`;
  return <div className="card mtc" aria-label={L('Yaklaşan maç', 'Upcoming match')}>
    <div className="mtc-top"><div className="mtc-t"><Emblem club={home ? s.club : opp} size={34} /><b>{home ? s.club.short : opp.short}</b></div><div className="mtc-mid"><small>{L('Lig maçı', 'League match')} · {L('Hafta', 'Week')} {nm.round}</small><b>{Cal.dateStr(s, md, tr ? 'tr' : 'en')}</b></div><div className="mtc-t"><b>{home ? opp.short : s.club.short}</b><Emblem club={home ? opp : s.club} size={34} /></div></div>
    <div className="mtc-stats"><span><small>{L('Kalan oyun günü', 'Game days left')}</small><b>{matchDay ? L('Maç günü', 'Match day') : left}</b></span><span><small>{L('Kalan gerçek süre', 'Real time left')}</small><b>{matchDay || !started ? '—' : fmtMs(eta?.realMs ?? 0)}</b></span>{!unl && <span><small>{L('Ücretsiz atlama', 'Free jumps')}</small><b>{js ? `${js.left}/${js.max}` : '…'}</b></span>}<span><small>{L('Reklamla hızlandırma', 'Ad speed-ups')}</small><b>{ad ? `${ad.left}/${ad.max}` : '…'}</b></span></div>
    <div className="mtc-bar" role="progressbar" aria-valuenow={Math.round(prog * 100)} aria-valuemin={0} aria-valuemax={100}><i style={{ width: `${Math.round(prog * 100)}%` }} /></div>
    <div className="mtc-gt">{L('Süreyi ilerlet', 'Advance time')}</div>
    <div className="mtc-btns two">
      <button className="btn sm" disabled={busy || (matchDay && MD.view(s).canStart) || !started || !js || js.left <= 0} onClick={() => run(async () => { const r = await jumpToMatch(); return r; }, L('Maç gününe gelindi.', 'Match day reached.'))}><Icon name="clock" size={15} /> {jumpLbl}</button>
      <button className="btn sm sec" disabled={adPaused('time') || busy || matchDay || !started || !ad || ad.left <= 0} onClick={() => run(adSpeedUp, L('Kalan süre yarıya indi.', 'Remaining time cut.'))}><Icon name="ads" size={15} /> {adLbl('time', L('Reklamla Süreyi Azalt', 'Watch Ad to Cut Time'), L('Ücretsiz Süreyi Azalt', 'Cut Time Free'))}</button>
      {ta.active && <button className="btn sm" style={{ borderColor: '#34d399' }} disabled={busy || !started || MD.view(s).status === 'IN_PROGRESS' || (matchDay && MD.gate(s).ok)} title={MD.view(s).status === 'IN_PROGRESS' ? L('Devam eden maç bitmeden kullanılamaz', 'Not available during a live match') : (matchDay && MD.gate(s).ok) ? L('Maç zaten başlatılabilir', 'Match can already be started') : ''} onClick={() => run(testSkip, L('Sonraki maça geçildi (test yetkisi).', 'Advanced to next match (test access).'))}>{L('Sonraki Maça Geç (Test)', 'Skip to Next Match (Test)')}</button>}
    </div>
    <AdPauseNote k="time" />
    <div className="mtc-gt">{L('Hazırlık', 'Preparation')}</div>
    <div className="mtc-btns">
      <button className="btn sm sec" onClick={() => go('autotd')}><Icon name="staff" size={15} /> {L('Teknik Ekibe Devret', 'Hand to Staff')}</button>
      <button className="btn sm sec" onClick={() => go('oppAnalysis', { opp: oppId })}><Icon name="search" size={15} /> {L('Rakibi İncele', 'Scout Opponent')}</button>
      <button className="btn sm sec" onClick={() => go('team')}><Icon name="shirt" size={15} /> {L('Kadroyu Hazırla', 'Prepare Squad')}</button>
      <button className="btn sm sec" onClick={() => go('home')}><Icon name="home" size={15} /> {L('Normal İlerlemeyi Bekle', 'Wait Normally')}</button>
    </div>
    {js && !unl && js.left <= 0 && <p className="sm mut" style={{ margin: '6px 0 0' }}>{L('Ücretsiz haklar yenilenmesine', 'Free jumps renew in')} {fmtMs(js.resetMs)}</p>}
    {ad && ad.left <= 0 && <p className="sm mut" style={{ margin: '4px 0 0' }}>{L('Reklam hakkı yenilenmesine', 'Ad rights renew in')} {fmtMs(js?.resetMs ?? 0)}</p>}
  </div>;
}

export const fmtReset = (ms: number) => { const m = Math.max(1, Math.ceil(ms / 60000)), h = Math.floor(m / 60), r = m % 60; return h ? `${h} sa. ${r} dk.` : `${r} dk.`; };
/** Maç Hazırlığı "Beklemeyi Atla": hak sayısı SUNUCU kaydından; 0 hakta pasif + gerçek yenilenme süresi; yetkili test hesabı → (TEST), harcama/reklam yok (yetki her kullanımda sunucuda doğrulanır). */
export function SkipWaitBtn({ disabledBase, wait }: { disabledBase: boolean; wait: number }) {
  const s = useStore((x) => x.save as G.Save), notify = useStore((x) => x.notify); const [js, setJs] = useState<CTm.JumpState | null>(null); const [ta, setTa] = useState<TAccess>({ active: false, to: null }); const [busy, setBusy] = useState(false); const [, tick] = useState(0); const lg = getLang() === 'tr';
  const refresh = () => { void CTm.jumpState(s).then(setJs); void testAccess().then(setTa); };
  useEffect(() => { refresh(); const a = setInterval(() => tick((n) => n + 1), 30_000), b = setInterval(refresh, 60_000); const f = () => document.visibilityState === 'visible' && refresh(); document.addEventListener('visibilitychange', f); return () => { clearInterval(a); clearInterval(b); document.removeEventListener('visibilitychange', f); }; }, []); // eslint-disable-line
  const resetMs = js ? Math.max(0, js.resetMs - 0) : 0; const noHak = !ta.active && !!js && js.left <= 0;
  const click = async () => { if (busy) return; setBusy(true); try { const r = ta.active ? await testSkip() : await jumpToMatch(); notify(r.ok ? (ta.active ? L('Maç hazır (test yetkisi).', 'Match ready (test access).') : L('Maç gününe gelindi.', 'Match day reached.')) : errTxt(r.err)); } finally { setBusy(false); refresh(); } };
  const base = wait > 0 ? L('Maç Gününe Git', 'Go to match day') : L('Beklemeyi Atla', 'Skip Wait'); const label = ta.active ? `${base} (TEST)` : js?.unlimited ? base : `${base} (${js ? js.left : '…'} ${L('Hak', 'left')})`;
  return <button className="pm2-skip" style={ta.active ? { borderColor: '#34d399' } : undefined} disabled={busy || disabledBase || !js && !ta.active || noHak} onClick={click} title={noHak ? `${L('Hakkın yenilenmesine', 'Renews in')} ${fmtReset(resetMs)} ${L('kaldı.', '')}` : ''}><span>📅 {label}</span>{noHak && <small style={{ display: 'block', fontSize: 11, fontWeight: 500 }}>{L('Hakkın yenilenmesine', 'Renews in')} {fmtReset(resetMs)} {L('kaldı.', '')}</small>}{ta.active && <small style={{ display: 'block', fontSize: 11, fontWeight: 500 }}>{L('Hak harcanmaz • Reklam yok', 'No cost • No ad')}</small>}</button>;
}
