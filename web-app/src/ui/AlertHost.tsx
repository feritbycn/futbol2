// V4.3.209: uyarılar ekranı karartmaz. Bilgi/başarı/hata üst ortada 4 sn'lik kompakt bildirimdir (toastMgr); yalnız kritik (güvenlik/kayıt) uyarı düğmeli üst kart olarak kalır.
// Kaçırılan bildirim kaybolmaz: sunucu olayları gelen kutusunda, yerel olaylar Bildirimler günlüğünde durur.
import { splitRoute } from '../game/arena';
import React, { useEffect, useRef } from 'react';
import { getLang } from '../i18n';
import { useStore } from '../game/store';
import { api, getSess } from '../game/online';
import * as Cal from '../game/calendar';
import * as Eco2 from '../game/eco2';
import { setEcoRate } from '../game/packs';
import * as G from '../game/state';
import * as S from '@fi/shared';
import { useAlerts, nextCritical, nextSoft, toastCatOf, ack, snooze, wake, expire, setOwner, syncServer, careerAlerts, raise } from '../game/alerts';
import { useToasts, toastPush } from '../game/toastMgr';
import { usePresent, isBusy, useTurn } from '../game/present';
import { Icon } from './common';
import { asset } from './card';
import * as NL from '../game/notifLog';

const TONE: Record<string, string> = { gold: '#e6c35c', red: '#e0584f', green: '#4cc38a', blue: '#5aa9ff' };
/** Sunucu gelen kutusu günlüğe alınır: rozet, Bildirim Merkezi açılmadan da doğru sayıyı gösterir. */
const inboxIn = (l: any[]) => { const st = useStore.getState(); if (!st.save || !Array.isArray(l)) return; if (NL.missingInbox(st.save as any, l).length) st.mutate((x: any) => { NL.importInbox(x, l); }); };
const alCat = (c?: string): NL.NCat => (c === 'transfer' ? 'transfer' : c === 'clan' ? 'clan' : c === 'league' ? 'match' : 'system');
export function AlertHost() {
  const pending = useAlerts((s) => s.pending); const screen = useStore((s) => s.screen); const go = useStore((s) => s.go); const save = useStore((s) => s.save); const tr = getLang() === 'tr';
  const live = screen === 'live'; const cur = nextCritical(); const busy = usePresent((s) => isBusy(s)); const crit = useTurn('crit', !!cur); const toastOn = useToasts((s) => !!s.cur); const btn = useRef<HTMLButtonElement>(null); const prevWin = useRef<{ periodId: string; open: boolean } | undefined>(undefined);
  // hesap bağı + sunucu eşitleme (açılış, görünür olunca, 60 sn)
  useEffect(() => { const tick = () => { setOwner(String(getSess()?.id ?? 'local')); expire(); }; tick(); const t = setInterval(tick, 5000); return () => clearInterval(t); }, []);
  useEffect(() => { const run = () => { if (getSess() && document.visibilityState === 'visible') void syncServer(api as any, tr ? 'tr' : 'en', inboxIn); }; run(); const t = setInterval(run, 60_000); document.addEventListener('visibilitychange', run); window.addEventListener('online', run); return () => { clearInterval(t); document.removeEventListener('visibilitychange', run); window.removeEventListener('online', run); }; }, [tr]);
  // V4.0.9 Aşama 70: ekonomi geçişi — yalnız sunucu bayrağı (kurucu onayı) açıksa; tek sefer, idempotent; özet penceresi + sunucuya rapor
  useEffect(() => { if (!save) return; let off = false; void (async () => { try { const r = await api<any>('GET', '/api/eco2/config'); if (off || !r.ok || !r.data) return; setEcoRate(Number(r.data.rate) || 4); if (!r.data.live || Eco2.migrated(save)) return;
    const st = useStore.getState(); let res: Eco2.Eco2Result = { done: false }; st.mutate((x: any) => { res = Eco2.applyEco2(x, Number(r.data.rate) || 4); }); if (!res.done || !res.rec) return; const rec = res.rec;
    raise({ key: `eco2:done:${rec.at}`, sev: 'info', cat: 'general', title: tr ? 'Ekonomi Güncellendi' : 'Economy updated', msg: tr ? `Oyun artık iki para birimi kullanıyor: ALTIN ve ELMAS. Bakiyen: ${res.after!.money.toLocaleString('tr-TR')} Altın · ${res.after!.diamonds.toLocaleString('tr-TR')} Elmas.${rec.before.gold > 0 ? ` Eski premium altınından ${rec.addedDiamonds.toLocaleString('tr-TR')} Elmas eklendi.` : ''} Eski değerlerin arşivde saklanır.` : `The game now uses two currencies: ALTIN and DIAMONDS. Balance: ${res.after!.money.toLocaleString('en-US')} Altın · ${res.after!.diamonds.toLocaleString('en-US')} Diamonds.`, once: true } as any);
    if (getSess()) await api('POST', '/api/eco2/report', { before: rec.before, after: res.after, rate: rec.rate, at: rec.at }); } catch { /* sonraki açılışta yeniden denenir */ } })(); return () => { off = true; }; }, [!!save, (save as any)?.eco2?.v]);
  // V4.0.9 Aşama 61: kiralama bitti → kalıcı bildirim (Tamam'a kadar kalır; geçmişte tutulur)
  useEffect(() => { const re = (save as any)?.rentEnd; if (!re) return; raise({ key: `rent:end:${re.id}`, sev: 'info', cat: 'general', title: tr ? 'Kiralama Süresi Sona Erdi' : 'Rental ended', msg: tr ? 'Kiralık futbolcunun süresi doldu; önceki oyuncun kadroya döndü.' : 'Your rental player has left; your previous player is back.', go: 'team' }); useStore.getState().mutate((x: any) => { delete x.rentEnd; }); }, [(save as any)?.rentEnd?.id]); // eslint-disable-line
  // V4.0.9 Aşama 55: sonuçlanan şikâyetler — sunucudaki gerçek kayıttan, bir kez (anahtar: id+updatedAt); hedefin gizli bilgisi yok
  useEffect(() => { const run = async () => { if (!getSess() || document.visibilityState !== 'visible') return; try { const r = await api<any>('GET', '/api/complaints/mine'); if (!r.ok) return; for (const c of (r.data?.reports || []).filter((x: any) => x.group === 'done' && !x.seen)) raise({ key: `cmp:${c.id}:${c.updatedAt}`, sev: 'info', cat: 'general', title: tr ? `Şikayetin sonuçlandı (${c.ticket})` : `Report resolved (${c.ticket})`, msg: c.userMsg || c.stateTr, go: 'complaints' }); } catch { /* ağ yok: sonra */ } }; void run(); const t = setInterval(run, 120_000); return () => clearInterval(t); }, [tr]);
  // V4.3.56: yönetim hediyesi — sunucudaki alınmamış hediye otomatik teslim alınır (sunucu bir kez verir, tekrar vermez) ve Altın/Elmas hesaba eklenir; bildirim bir kez gösterilir, bildirim geçmişinde kalır
  const giftBusy = useRef(false);
  useEffect(() => { const run = async () => { if (giftBusy.current || !getSess() || document.visibilityState !== 'visible') return; giftBusy.current = true; try { const r = await api<any>('GET', '/api/promo/history?v=2'); if (!r.ok) return; const { applyRewards, rwText } = await import('../screens/giftCode'); for (const e of (r.data?.items || []).filter((x: any) => !x.claimed)) { const c = await api<any>('POST', '/api/promo/claim', { id: e.id }); if (!c.ok) continue; if (!c.data?.replay) useStore.getState().mutate((x: any) => { applyRewards(x, e.rewards || [], e.id); }); const rw = (e.rewards || []).map(rwText).join(' + '); raise({ key: `gift:${e.id}`, sev: 'info', cat: 'general', tone: 'gold', title: tr ? 'Hediyen hesabına eklendi!' : 'Gift added to your account!', msg: tr ? `${e.title || 'Yönetim hediyesi'}: ${rw}.` : `${e.title || 'Gift'}: ${rw}.`, go: 'giftCode' }); } } catch { /* ağ yok: sonra */ } finally { giftBusy.current = false; } }; void run(); const t = setInterval(run, 60_000); document.addEventListener('visibilitychange', run); return () => { clearInterval(t); document.removeEventListener('visibilitychange', run); }; }, [tr]);
  // Aşama 45.1: stadyum bakım zamanı — gerçek kayıttan (bakım puanı, iş kuyruğu, maliyet); sezon+seviye başına bir kez; oyun-içi tarih (gerçek tarih değil)
  useEffect(() => { if (!save || (save as any).guest === undefined && !save.club) return; try { const e: any = (save as any).eco; if (!e || typeof e.maint !== 'number') return; if ((e.jobs || []).some((j: any) => j.kind === 'maint')) return; const lvl = e.maint < 35 ? 'crit' : e.maint < 60 ? 'low' : ''; if (!lvl) return; const key = `stad:maint:s${save.season}:${lvl}`; if (useAlerts.getState().hist.some((h) => h.key === key) || useAlerts.getState().pending.some((h) => h.key === key)) return;
    const cost = S.maintCost(save.stadiumStage, (G.leagueOf(save.leagueId) as any).tier); raise({ key, sev: 'time', cat: 'general', tone: 'gold', title: tr ? 'Stadyum Bakım Zamanı' : 'Stadium Maintenance Due', msg: tr ? `Stadyum durumu %${Math.round(e.maint)}. Bakım maliyeti ${cost.toLocaleString('tr-TR')} Altın (Sezon ${save.season}, Hafta ${save.round}). Otomatik bakım yapılmadı; Stadyum ekranından başlatabilirsin.` : `Stadium condition ${Math.round(e.maint)}%. Maintenance costs ${cost.toLocaleString('en-US')} Altın (Season ${save.season}, Week ${save.round}). It was not done automatically; start it from the Stadium screen.`, go: 'stadium' }); } catch { /* */ } }, [save?.round, save?.season, (save as any)?.eco?.maint]);
  useEffect(() => { wake(); }, []); // uygulama yeniden açılınca beklemede kalanlar tekrar görünür
  // kariyer pazarı eşikleri: yalnız oyun içi takvim
  useEffect(() => { if (!save || S.transferMode.alwaysOpen) return; try { const day = Cal.calOf(save).day; const w = S.careerStatus(save.season, day); const ev = careerAlerts({ periodId: w.periodId, kind: w.kind, open: w.open, daysLeft: w.daysLeft, label: w.label }, prevWin.current); prevWin.current = { periodId: w.periodId, open: w.open }; for (const e of ev) raise({ key: e.key, sev: e.sev, cat: 'transfer', title: tr ? 'Transfer dönemi uyarısı' : 'Transfer window alert', msg: tr ? e.msg[0] : e.msg[1], go: 'transfer', tone: 'gold', ttlMs: 7 * 24 * 3600_000 }); } catch { /* */ } }, [save?.season, save && (Cal.calOf(save) as any).day, tr]);
  // kısa bildirimler: ekranda başka bildirim yokken sıradaki gösterilir ve onaylanmış sayılır (tekrar açılmaz)
  const [vis, setVis] = React.useState(0); useEffect(() => { const f = () => setVis((n) => n + 1); document.addEventListener('visibilitychange', f); return () => document.removeEventListener('visibilitychange', f); }, []);
  useEffect(() => {
    if (toastOn || live || isBusy() || document.hidden) return; const a = nextSoft({ live }); if (!a) return; const open = a.go ? () => { if (a.serverId) useStore.getState().mutate((x: any) => { NL.markRead(x, [`srv:${a.serverId}`]); }); const q = splitRoute(a.go!); go(q.screen as any, a.params || q.params); } : undefined;
    if (NL.catOn(save as any, alCat(a.cat))) toastPush({ key: `al:${a.key}`, cat: toastCatOf(a), title: a.title.toLocaleUpperCase(tr ? 'tr-TR' : 'en-US'), msg: a.msg, onOpen: open, logo: a.logo === 'mod' ? asset('branding/mod-logo-512.png') : undefined }); ack(a.id);
    if (a.serverId) void syncServer(api as any, tr ? 'tr' : 'en', inboxIn); else if (a.go && useStore.getState().save) useStore.getState().mutate((x: any) => { NL.addEntry(x, { id: `al:${a.key}`, cat: alCat(a.cat), icon: 'bell', title: a.title, body: a.msg, go: a.go }); });
  }, [pending, toastOn, live, vis, busy]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!cur || !crit) return null;
  const accent = TONE[cur.tone] || TONE.gold; const rest = pending.filter((a) => a.sev === 'security').length - 1;
  return <div className="alm-top" role="presentation"><div className="alm" role="alertdialog" aria-labelledby="alm-t" aria-describedby="alm-m" style={{ ['--ac' as any]: accent }}>
    <div className="alm-h">{cur.logo === 'mod' ? <img className="alm-logo" src={asset('branding/mod-logo-512.png')} alt="" /> : <span className="alm-ic"><Icon name={cur.sev === 'security' || cur.sev === 'blocking' ? 'lock' : 'swap'} size={20} /></span>}<b id="alm-t">{cur.title}</b></div>
    <div className="alm-b" id="alm-m">{cur.msg}{cur.count > 1 ? <span className="mut"> ×{cur.count}</span> : null}</div>
    {rest > 0 && <div className="alm-n">{tr ? `${rest} uyarı daha bekliyor` : `${rest} more waiting`}</div>}
    <div className="alm-f">{cur.go && <button className="btn sec" onClick={() => { snooze(cur.id); { const q = splitRoute(cur.go!); go(q.screen as any, q.params); } }}>{tr ? 'Detayları Gör' : 'View details'}</button>}<button ref={btn} className="btn" onClick={() => { const sid = (cur as any).serverId as string | undefined; ack(cur.id); if (sid) { try { useStore.getState().mutate((x: any) => { NL.markRead(x, [`srv:${sid}`]); }); } catch { /* sayaç bir sonraki eşitlemede güncellenir */ } void syncServer(api as any, tr ? 'tr' : 'en', inboxIn); } }}>{tr ? 'Tamam' : 'OK'}</button></div>
  </div></div>;
}
