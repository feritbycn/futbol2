// V4.0.5 — Tuttuğum Takım (profilde kart + seçim penceresi; ayrıca tam ekran). Katalog sunucudan: yalnız admin panelinde YAYINDA olan takımlar, özgün ad/arma.
// Gerçek takım adı/sağlayıcı kimliği istemciye gelmez. Favori gerçek takım, oyuncunun kariyer kulübünden bağımsızdır; değiştirmek ücretsizdir.
import { useEffect, useMemo, useState } from 'react';
import { getLang } from '../i18n';
import { api, getSess } from '../game/online';
import { refreshLive, useLive, setLivePref } from '../game/liveBubble';
import { raise } from '../game/alerts';
import { Page } from './main';
import { Icon, Modal } from '../ui/common';

const L = (tr: string, en: string) => (getLang() === 'tr' ? tr : en);
export interface CT { id: string; name: string; short: string; country: string; league?: string; crest: string | null }
interface Pref { teamId?: string; pin: boolean; onlyLive: boolean; pre: boolean; showResult: boolean; anim: boolean; sound: boolean; vibrate: boolean; notif: { start: boolean; goal: boolean; ht: boolean; ft: boolean } }
const DEF: Pref = { pin: true, onlyLive: true, pre: false, showResult: true, anim: true, sound: false, vibrate: false, notif: { start: false, goal: false, ht: false, ft: false } };

export function TeamCrest({ t, size = 44 }: { t?: { crest?: string | null; short?: string }; size?: number }) {
  return <span className="fv-crest" style={{ width: size, height: size }} aria-hidden>{t?.crest ? <img src={t.crest} alt="" width={size} height={size} /> : <Icon name="shield" size={Math.round(size * 0.55)} />}</span>;
}

function usePrefs() {
  const [me, setMe] = useState<any>(null); const [cat, setCat] = useState<CT[] | null>(null); const [err, setErr] = useState(false);
  const load = async () => {
    const c = await api('GET', '/api/lf/catalog'); if (c.ok) { setCat((c.data as any).teams); setErr(false); try { localStorage.setItem('fi.lf.cat', JSON.stringify((c.data as any).teams)); } catch { /* */ } } else { setErr(true); try { setCat(JSON.parse(localStorage.getItem('fi.lf.cat') || 'null')); } catch { /* */ } }
    const m = await api('GET', '/api/lf/me'); if (m.ok) setMe(m.data);
  };
  useEffect(() => { if (getSess()) void load(); }, []);
  return { me, cat, err, load, pref: { ...DEF, ...(me?.pref || {}), notif: { ...DEF.notif, ...(me?.pref?.notif || {}) } } as Pref };
}

/** Takım seçim penceresi: arama + ülke filtresi; "Kaydet" ile tercih kaydedilir. */
function Picker({ cat, cur, onClose, onSave }: { cat: CT[]; cur?: string; onClose: () => void; onSave: (id: string) => Promise<void> }) {
  const [q, setQ] = useState(''); const [country, setCountry] = useState(''); const [pick, setPick] = useState<string | undefined>(cur); const [busy, setBusy] = useState(false);
  const countries = useMemo(() => [...new Set(cat.map((t) => t.country))].sort(), [cat]);
  const list = cat.filter((t) => (!country || t.country === country) && (!q.trim() || (t.name + ' ' + t.short + ' ' + (t.league || '')).toLocaleLowerCase('tr').includes(q.trim().toLocaleLowerCase('tr'))));
  return <Modal onClose={onClose}><div className="fv-pick">
    <h3 style={{ margin: 0 }}>{L('Tuttuğum Takımı Seç', 'Choose your team')}</h3><p className="sm mut" style={{ margin: '2px 0 6px' }}>{L('Gerçek maç • Temsili takım isimleri. Değiştirmek ücretsizdir.', 'Real match • Representative team names. Changing is free.')}</p>
    <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}><input className="inp" style={{ flex: 1, minWidth: 140, minHeight: 40 }} value={q} onChange={(e) => setQ(e.target.value)} placeholder={L('Takım / lig ara', 'Search team / league')} aria-label={L('Ara', 'Search')} />
      <select className="inp" style={{ minHeight: 40 }} value={country} onChange={(e) => setCountry(e.target.value)} aria-label={L('Ülke', 'Country')}><option value="">{L('Tüm ülkeler', 'All countries')}</option>{countries.map((c) => <option key={c}>{c}</option>)}</select></div>
    <div className="fv-list">{cat.length === 0 && <div className="sm mut" style={{ padding: 10 }}>{L('Henüz seçilebilir takım yayınlanmadı.', 'No selectable teams published yet.')}</div>}
      {list.map((t) => <button key={t.id} className={`fv-it${pick === t.id ? ' on' : ''}`} aria-pressed={pick === t.id} onClick={() => setPick(t.id)}><TeamCrest t={t} size={34} /><span className="sp"><b>{t.name}</b> <small className="mut">{t.short}</small><small className="mut" style={{ display: 'block' }}>{t.country}{t.league ? ` • ${t.league}` : ''}</small></span>{pick === t.id && <Icon name="check" size={16} />}</button>)}</div>
    <div className="row" style={{ gap: 8, marginTop: 8 }}><button className="btn sec sp" onClick={onClose}>{L('Vazgeç', 'Cancel')}</button><button className="btn sp" disabled={!pick || pick === cur || busy} title={!pick ? L('Bir takım seçin', 'Pick a team') : pick === cur ? L('Zaten seçili', 'Already selected') : undefined} onClick={async () => { if (!pick) return; setBusy(true); try { await onSave(pick); onClose(); } finally { setBusy(false); } }}>{L('Kaydet', 'Save')}</button></div>
  </div></Modal>;
}

export function FavCard({ compact = false }: { compact?: boolean }) {
  const sess = getSess(); const { me, cat, err, load, pref } = usePrefs(); const live = useLive(); const [open, setOpen] = useState(false); const [more, setMore] = useState(!compact);
  const team = me?.team as (CT & { unavailable?: boolean }) | undefined;
  if (!sess) return <div className="pf-c"><h3 className="pf-h">♥ {L('Tuttuğum Takım', 'My Team')}</h3><p className="sm mut">{L('Gerçek maç canlı skoru için çevrimiçi hesap gerekir. Tercihler hesabında saklanır.', 'An online account is required for live scores; preferences are stored on your account.')}</p></div>;
  const save = async (p: any) => { const r = await setLivePref(p); if (!r.ok) raise({ key: 'fav:fail', sev: 'info', cat: 'general', title: L('Kaydedilemedi', 'Not saved'), msg: L('Tercih kaydedilemedi. Takım artık seçilemiyor olabilir; listeyi yenileyip tekrar deneyin.', 'Could not save. The team may no longer be selectable; refresh and retry.') }); await load(); };
  const askPerm = async (k: keyof Pref['notif']) => {
    if (pref.notif[k]) return save({ notif: { [k]: false } });
    // Android: bağlamlı açıklama + sistem izin akışı. Reddedilirse oyun içi skor ve bildirim geçmişi çalışır.
    try { const P = await import('../game/push'); if (P.pushState() === 'unavailable' || P.pushState() === 'pending') { const st = await P.setupPush(getLang()); if (st === 'denied') raise({ key: 'fav:perm', sev: 'info', cat: 'general', title: L('Telefon bildirimi kapalı', 'Phone notifications off'), msg: L('Bildirim izni verilmedi. Oyun içi skor balonu ve bildirim geçmişi çalışmaya devam eder.', 'Notification permission was not granted. The in-game score bubble and notification history keep working.') }); } } catch { /* */ }
    await save({ notif: { [k]: true } });
  };
  const Sw = ({ on, label, sub, onChange }: { on: boolean; label: string; sub?: string; onChange: () => void }) => <button className="pf-sw" role="switch" aria-checked={on} onClick={onChange}><span className="sp">{label}{sub && <small className="mut" style={{ display: 'block' }}>{sub}</small>}</span><span className={`pf-tg${on ? ' on' : ''}`}><i /></span></button>;
  return <div className="pf-c pf-fav"><h3 className="pf-h">♥ {L('Tuttuğum Takım', 'My Team')}</h3>
    {err && <div className="sm" style={{ color: '#f59e0b' }}>{L('Katalog yüklenemedi; son doğrulanmış liste kullanılıyor.', 'Catalog unavailable; using last verified list.')}</div>}
    {team?.unavailable && <div className="sm" style={{ color: '#ff8b84', margin: '4px 0' }}>{L('Seçtiğin takım artık seçilemiyor. Tercihin silinmedi; ücretsiz yeni bir takım seçebilirsin.', 'Your team can no longer be selected. Your choice was not deleted; pick a new one for free.')}</div>}
    <div className="fv-cur"><TeamCrest t={team} size={54} /><div className="sp"><b>{team ? team.name : L('Takım seçilmedi', 'No team selected')}</b><div className="sm mut">{team ? `${team.country}${team.league ? ' • ' + team.league : ''}` : L('Seçim isteğe bağlıdır', 'Optional')}</div></div></div>
    <button className="btn sec full" style={{ minHeight: 40 }} onClick={() => setOpen(true)}>⇄ {team ? L('Takım Değiştir', 'Change Team') : L('Takım Seç', 'Choose Team')}</button>
    {!live.enabled && !live.test && <div className="sm mut" style={{ margin: '6px 0' }}>🔒 {L('Canlı skor yayını şu an yönetimce kapalı; açıldığında otomatik görünür.', 'Live scores are currently off; they appear automatically when enabled.')}</div>}
    <Sw on={pref.pin} label={L('Canlı skoru otomatik sabitle', 'Auto-pin live score')} onChange={() => save({ pin: !pref.pin })} />
    <Sw on={pref.notif.start} label={L('Maç başlangıç bildirimi', 'Match start alert')} onChange={() => askPerm('start')} />
    <Sw on={pref.notif.goal} label={L('Gol bildirimi', 'Goal alert')} onChange={() => askPerm('goal')} />
    <Sw on={pref.notif.ft} label={L('Maç sonucu bildirimi', 'Full-time alert')} onChange={() => askPerm('ft')} />
    {compact && <button className="btn sec sm" style={{ marginTop: 4 }} onClick={() => setMore(!more)}>{more ? L('Gelişmiş ayarları gizle', 'Hide advanced') : L('Gelişmiş ayarlar', 'Advanced')}</button>}
    {more && <><Sw on={pref.notif.ht} label={L('Devre arası bildirimi', 'Half-time alert')} onChange={() => askPerm('ht')} />
      <Sw on={pref.onlyLive} label={L('Sadece canlı maçta göster', 'Only while live')} onChange={() => save({ onlyLive: !pref.onlyLive })} />
      <Sw on={pref.pre} label={L('Maçtan 10 dakika önce göster', 'Show 10 min before kick-off')} onChange={() => save({ pre: !pref.pre })} />
      <Sw on={pref.showResult} label={L('Maç sonunu 15 dakika göster', 'Show the result for 15 min')} onChange={() => save({ showResult: !pref.showResult })} />
      <Sw on={pref.anim} label={L('Gol animasyonu', 'Goal animation')} onChange={() => save({ anim: !pref.anim })} />
      <Sw on={pref.sound} label={L('Gol sesi', 'Goal sound')} onChange={() => save({ sound: !pref.sound })} />
      <Sw on={pref.vibrate} label={L('Titreşim', 'Vibration')} onChange={() => save({ vibrate: !pref.vibrate })} />
      <button className="btn sec sm" style={{ marginTop: 4 }} onClick={() => { try { localStorage.removeItem('fi.lf.pos:l'); localStorage.removeItem('fi.lf.pos:p'); } catch { /* */ } window.dispatchEvent(new Event('resize')); raise({ key: 'fav:pos', sev: 'info', cat: 'general', title: L('Konum sıfırlandı', 'Position reset'), msg: L('Skor balonunun konumu varsayılana döndü.', 'The score bubble position was reset.') }); }}>{L('Balon konumunu sıfırla', 'Reset bubble position')}</button></>}
    <div className="sm mut" style={{ marginTop: 6 }}>{L('Gerçek maç • Temsili takım isimleri. Resmî kulüplerle bağlantı yoktur.', 'Real match • Representative names. No official club affiliation.')}</div>
    {open && cat && <Picker cat={cat} cur={team?.id} onClose={() => setOpen(false)} onSave={async (id) => { await save({ teamId: id }); await refreshLive(); }} />}
  </div>;
}

export function FavTeamScreen() { return <Page title={L('Tuttuğum Takım', 'My Team')} back><div className="pf" style={{ gridTemplateColumns: 'minmax(0,560px)' }}><FavCard /></div></Page>; }
