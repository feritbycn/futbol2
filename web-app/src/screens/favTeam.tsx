// V4.0.5 — Tuttuğum Takım (profilde kart + seçim penceresi; ayrıca tam ekran). Katalog sunucudan: yalnız admin panelinde YAYINDA olan takımlar, özgün ad/arma.
// Gerçek takım adı/sağlayıcı kimliği istemciye gelmez. Favori gerçek takım, oyuncunun kariyer kulübünden bağımsızdır; değiştirmek ücretsizdir.
import { useEffect, useMemo, useState } from 'react';
import { getLang } from '../i18n';
import { api, getSess } from '../game/online';
import { refreshLive, useLive, setLivePref, useLiveSize, crestUrl, safeColor } from '../game/liveBubble';
import { raise } from '../game/alerts';
import { Page } from './main';
import { Icon, Modal } from '../ui/common';

const L = (tr: string, en: string) => (getLang() === 'tr' ? tr : en);
export interface CT { id: string; name: string; short: string; country: string; league?: string; crest: string | null; primaryColor?: string | null; secondaryColor?: string | null; live?: boolean }
interface Pref { teamId?: string; pin: boolean; onlyLive: boolean; pre: boolean; showResult: boolean; anim: boolean; sound: boolean; vibrate: boolean; notif: { start: boolean; goal: boolean; ht: boolean; ft: boolean } }
const DEF: Pref = { pin: true, onlyLive: true, pre: false, showResult: true, anim: true, sound: false, vibrate: false, notif: { start: false, goal: false, ht: false, ft: false } };

export function TeamCrest({ t, size = 44 }: { t?: { crest?: string | null; short?: string; primaryColor?: string | null; secondaryColor?: string | null }; size?: number }) {
  const u = crestUrl(t?.crest); const [bad, setBad] = useState(false); const p = safeColor(t?.primaryColor, '#e6c35c'), q = safeColor(t?.secondaryColor, '#16306b');
  return <span className="fv-crest" style={{ width: size, height: size, borderColor: p, boxShadow: `0 2px 0 0 ${q}`, background: q }} aria-hidden>{u && !bad ? <img src={u} alt="" width={size} height={size} onError={() => setBad(true)} /> : <Icon name="shield" size={Math.round(size * 0.55)} />}</span>;
}
function usePrefs() {
  const [me, setMe] = useState<any>(null); const [cat, setCat] = useState<CT[] | null>(null); const [err, setErr] = useState(false); const [loading, setLoading] = useState(true); const [cached, setCached] = useState(false);
  const load = async () => {
    setLoading(true); const c = await api('GET', '/api/lf/catalog'); setLoading(false); if (c.ok) { setCat((c.data as any).teams); setErr(false); setCached(false); try { localStorage.setItem('fi.lf.cat', JSON.stringify((c.data as any).teams)); } catch { /* */ } } else { setErr(true); try { const v = JSON.parse(localStorage.getItem('fi.lf.cat') || 'null'); setCat(v); setCached(!!v?.length); } catch { /* */ } }
    const m = await api('GET', '/api/lf/me'); if (m.ok) setMe(m.data);
  };
  useEffect(() => { if (getSess()) void load(); }, []);
  return { me, cat, err, loading, cached, load, pref: { ...DEF, ...(me?.pref || {}), notif: { ...DEF.notif, ...(me?.pref?.notif || {}) } } as Pref };
}

/** Türkçe duyarlı normalizasyon: ı/İ/ş/ğ/ü/ö/ç ve büyük-küçük harf fark etmez. */
const nz = (x: string) => x.replace(/İ/g, 'i').replace(/I/g, 'i').toLocaleLowerCase('tr').replace(/ı/g, 'i').replace(/ş/g, 's').replace(/ğ/g, 'g').replace(/ü/g, 'u').replace(/ö/g, 'o').replace(/ç/g, 'c');
/** Takım seçim penceresi (renkli): arama + ülke/lig filtresi; durumlar: yükleniyor / hata+tekrar dene / boş / sonuç yok / önbellek / kaydediliyor / kayıt hatası (pencere açık kalır). */
function Picker({ cat, loading, err, cached, retry, cur, onClose, onSave }: { cat: CT[] | null; loading: boolean; err: boolean; cached: boolean; retry: () => void; cur?: string; onClose: () => void; onSave: (id: string) => Promise<{ ok: boolean; err?: string }> }) {
  const [q, setQ] = useState(''); const [country, setCountry] = useState(''); const [league, setLeague] = useState(''); const [pick, setPick] = useState<string | undefined>(cur); const [busy, setBusy] = useState(false); const [serr, setSerr] = useState('');
  const countries = useMemo(() => [...new Set((cat || []).map((t) => t.country))].sort((a, b) => a.localeCompare(b, 'tr')), [cat]);
  const leagues = useMemo(() => [...new Set((cat || []).filter((t) => !country || t.country === country).map((t) => t.league).filter(Boolean) as string[])].sort((a, b) => a.localeCompare(b, 'tr')), [cat, country]);
  const list = (cat || []).filter((t) => (!country || t.country === country) && (!league || t.league === league) && (!q.trim() || nz(t.name + ' ' + t.short + ' ' + (t.league || '') + ' ' + t.country).includes(nz(q.trim()))));
  const save = async () => { if (!pick) return; setBusy(true); setSerr(''); try { const r = await onSave(pick); if (r.ok) onClose(); else setSerr(r.err === 'team_not_selectable' ? L('Bu takım artık seçilemiyor. Listeyi yenileyip başka bir takım seçin.', 'This team can no longer be selected. Refresh and choose another.') : L('Kaydedilemedi. Bağlantını kontrol edip tekrar dene.', 'Could not save. Check your connection and try again.')); } catch { setSerr(L('Kaydedilemedi. Bağlantını kontrol edip tekrar dene.', 'Could not save. Check your connection and try again.')); } finally { setBusy(false); } };
  return <Modal onClose={onClose}><div className="fv-pick">
    <h3 style={{ margin: 0 }}>{L('Tuttuğum Takımı Seç', 'Choose your team')}</h3><p className="sm mut" style={{ margin: '2px 0 6px' }}>{L('Gerçek maç • Temsili takım isimleri. Değiştirmek ücretsizdir.', 'Real match • Representative team names. Changing is free.')}</p>
    <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}><input className="inp" style={{ flex: 1, minWidth: 140, minHeight: 40 }} value={q} onChange={(e) => setQ(e.target.value)} placeholder={L('Takım / lig ara', 'Search team / league')} aria-label={L('Ara', 'Search')} />
      <select className="inp" style={{ minHeight: 40 }} value={country} onChange={(e) => { setCountry(e.target.value); setLeague(''); }} aria-label={L('Ülke', 'Country')}><option value="">{L('Tüm ülkeler', 'All countries')}</option>{countries.map((c) => <option key={c}>{c}</option>)}</select>
      {leagues.length > 1 && <select className="inp" style={{ minHeight: 40 }} value={league} onChange={(e) => setLeague(e.target.value)} aria-label={L('Lig', 'League')}><option value="">{L('Tüm ligler', 'All leagues')}</option>{leagues.map((c) => <option key={c}>{c}</option>)}</select>}</div>
    {cached && <div className="sm" style={{ color: '#f59e0b' }}>{L('Sunucuya ulaşılamadı; son doğrulanmış liste gösteriliyor.', 'Server unreachable; showing the last verified list.')} <button className="btn sec sm" onClick={retry}>{L('Tekrar dene', 'Retry')}</button></div>}
    <div className="fv-list">
      {loading && !cat && <div className="sm mut" style={{ padding: 10 }} role="status">{L('Takımlar yükleniyor…', 'Loading teams…')}</div>}
      {!loading && err && !cat?.length && <div className="sm" style={{ padding: 10 }} role="alert">{L('Takım listesi yüklenemedi.', 'Could not load the team list.')} <button className="btn sm" style={{ minHeight: 40 }} onClick={retry}>{L('Tekrar dene', 'Retry')}</button></div>}
      {!loading && !err && cat && cat.length === 0 && <div className="sm mut" style={{ padding: 10 }}>{L('Yönetim henüz takım seçimini açmadı.', 'Team selection has not been opened yet.')}</div>}
      {cat && cat.length > 0 && list.length === 0 && <div className="sm mut" style={{ padding: 10 }}>{L('Aramanla eşleşen takım yok.', 'No team matches your search.')}</div>}
      <div className="fv-grid">{list.map((t) => { const p = safeColor(t.primaryColor, '#e6c35c'), c2 = safeColor(t.secondaryColor, '#16306b'); return <button key={t.id} className={`fv-it${pick === t.id ? ' on' : ''}`} style={{ borderInlineStart: `5px solid ${p}`, boxShadow: `inset 0 -3px 0 0 ${c2}` }} aria-pressed={pick === t.id} onClick={() => { setPick(t.id); setSerr(''); }}><TeamCrest t={t} size={40} /><span className="sp"><b>{t.name}</b> <small className="mut">{t.short}</small><small className="mut" style={{ display: 'block' }}>{t.country}{t.league ? ` • ${t.league}` : ''}</small></span>{pick === t.id && <Icon name="check" size={16} />}</button>; })}</div></div>
    {serr && <div className="sm" role="alert" style={{ color: '#ff8b84' }}>{serr}</div>}
    <div className="row fv-foot" style={{ gap: 8 }}><button className="btn sec sp" onClick={onClose}>{L('Vazgeç', 'Cancel')}</button><button className="btn sp" disabled={!pick || pick === cur || busy} title={!pick ? L('Bir takım seçin', 'Pick a team') : pick === cur ? L('Zaten seçili', 'Already selected') : undefined} onClick={() => void save()}>{busy ? L('Kaydediliyor…', 'Saving…') : L('Kaydet', 'Save')}</button></div>
  </div></Modal>;
}

export function FavCard({ compact = false }: { compact?: boolean }) {
  const sess = getSess(); const { me, cat, err, loading, cached, load, pref } = usePrefs(); const live = useLive(); const size = useLiveSize((x) => x.size); const setSize = useLiveSize((x) => x.set); const [open, setOpen] = useState(false); const [more, setMore] = useState(!compact);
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
    <div className="row" style={{ gap: 6, margin: '6px 0', alignItems: 'center' }}><span className="sp sm">{L('Canlı skor boyutu', 'Live score size')}</span>{(['compact', 'normal'] as const).map((k) => <button key={k} className={`btn sm ${size === k ? '' : 'sec'}`} style={{ minHeight: 40 }} aria-pressed={size === k} onClick={() => setSize(k)}>{k === 'compact' ? L('Kompakt', 'Compact') : L('Normal', 'Normal')}</button>)}</div>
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
    {open && <Picker cat={cat} loading={loading} err={err} cached={cached} retry={() => void load()} cur={team?.id} onClose={() => setOpen(false)} onSave={async (id) => { const r = await setLivePref({ teamId: id } as any); if (r.ok) { await refreshLive(); void load(); return { ok: true }; } return { ok: false, err: (r as any).err || (r as any).data?.err }; }} />}
  </div>;
}

export function FavTeamScreen() { return <Page title={L('Tuttuğum Takım', 'My Team')} back><div className="pf" style={{ gridTemplateColumns: 'minmax(0,560px)' }}><FavCard /></div></Page>; }
