// V4.0.4.1 — Tuttuğum Takım + Canlı Skor ayarları. Katalog sunucudan (yalnız yayınlanan, seçilebilir takımlar; özgün adlar). Kullanıcı Kaydet'e basmadan izleme başlamaz.
import { useEffect, useMemo, useState } from 'react';
import { getLang } from '../i18n';
import { useStore } from '../game/store';
import { api, getSess } from '../game/online';
import { refreshLive, useLive } from '../game/liveBubble';
import { Page } from './main';
import { Icon } from '../ui/common';

const L = (tr: string, en: string) => (getLang() === 'tr' ? tr : en);
interface CT { id: string; name: string; short: string; country: string; league?: string; crest: string | null }
interface Pref { teamId?: string; pin: boolean; onlyLive: boolean; pre: boolean; showResult: boolean; anim: boolean; sound: boolean; vibrate: boolean; notif: { start: boolean; goal: boolean; ht: boolean; ft: boolean } }
const DEF: Pref = { pin: true, onlyLive: true, pre: false, showResult: true, anim: true, sound: false, vibrate: false, notif: { start: false, goal: false, ht: false, ft: false } };
export function FavTeamScreen() {
  const notify = useStore((x) => x.notify); const sess = getSess(); const [cat, setCat] = useState<CT[] | null>(null); const [err, setErr] = useState(false); const [q, setQ] = useState(''); const [country, setCountry] = useState(''); const [me, setMe] = useState<any>(null);
  const [draft, setDraft] = useState<Pref>(DEF); const [pick, setPick] = useState<string | undefined>(undefined); const [busy, setBusy] = useState(false); const [base, setBase] = useState(''); const live = useLive();
  const load = async () => { const c = await api('GET', '/api/lf/catalog'); if (c.ok) { setCat((c.data as any).teams); setErr(false); try { localStorage.setItem('fi.lf.cat', JSON.stringify((c.data as any).teams)); } catch { /* */ } } else { setErr(true); try { setCat(JSON.parse(localStorage.getItem('fi.lf.cat') || 'null')); } catch { /* */ } } // katalog erişilemezse son doğrulanmış liste + hata durumu; tercih silinmez
    const m = await api('GET', '/api/lf/me'); if (m.ok) { const d: any = m.data; setMe(d); const dd = { ...DEF, ...d.pref, notif: { ...DEF.notif, ...d.pref.notif } }; setDraft(dd); setPick(d.pref.teamId); setBase(JSON.stringify({ d: dd, p: d.pref.teamId })); } };
  useEffect(() => { if (sess) void load(); }, []);
  const countries = useMemo(() => [...new Set((cat || []).map((t) => t.country))].sort(), [cat]);
  const list = (cat || []).filter((t) => (!country || t.country === country) && (!q.trim() || (t.name + ' ' + t.short + ' ' + (t.league || '')).toLocaleLowerCase('tr').includes(q.trim().toLocaleLowerCase('tr'))));
  const cur = me?.team; const dirty = JSON.stringify({ d: draft, p: pick }) !== base;
  const save = async () => { setBusy(true); try { const r = await api('PUT', '/api/lf/pref', { ...draft, teamId: pick ?? null }); notify((r.data as any)?.ok ? L('Kaydedildi', 'Saved') : L('Kaydedilemedi: takım artık seçilemiyor olabilir', 'Could not save: team may no longer be selectable')); await load(); await refreshLive(); } finally { setBusy(false); } };
  const Tg = ({ k, a, b, sub }: { k: keyof Pref; a: string; b: string; sub?: string }) => <label className="row" style={{ gap: 8, minHeight: 44, alignItems: 'center' }}><input type="checkbox" checked={!!draft[k]} onChange={(e) => setDraft({ ...draft, [k]: e.target.checked } as Pref)} style={{ width: 22, height: 22 }} /><span className="sp">{L(a, b)}{sub && <small className="mut" style={{ display: 'block' }}>{sub}</small>}</span></label>;
  const Nt = ({ k, a, b }: { k: keyof Pref['notif']; a: string; b: string }) => <label className="row" style={{ gap: 8, minHeight: 40, alignItems: 'center' }}><input type="checkbox" checked={draft.notif[k]} onChange={(e) => setDraft({ ...draft, notif: { ...draft.notif, [k]: e.target.checked } })} style={{ width: 22, height: 22 }} /><span className="sp">{L(a, b)}</span></label>;
  if (!sess) return <Page title={L('Tuttuğum Takım', 'My Team')} back><div className="card sm mut">{L('Gerçek maç canlı skoru için çevrimiçi hesap gerekir. Tercihler hesabında saklanır.', 'An online account is required for live scores; preferences are stored on your account.')}</div></Page>;
  return <Page title={L('Tuttuğum Takım', 'My Team')} back>
    <div className="card sm mut">{L('Gerçek maç • Temsili takım isimleri. Oyun, gerçek kulüplerle resmî bağlantılı değildir; takım adları ve armaları özgündür. Seçim isteğe bağlıdır.', 'Real match • Representative team names. The game has no official affiliation with real clubs; names and crests are original. Choosing is optional.')}</div>
    {!live.enabled && !live.test && <div className="card sm" style={{ borderColor: '#f59e0b' }}><Icon name="lock" size={14} /> {L('Canlı skor yayını şu an yönetimce kapalı. Takımını seçebilirsin; veri açıldığında otomatik görünür.', 'Live scores are currently off. You can pick a team; it will appear when enabled.')}</div>}
    {err && <div className="card sm" style={{ borderColor: '#f59e0b' }}>{L('Katalog yüklenemedi; son doğrulanmış liste gösteriliyor. Tercihin silinmedi.', 'Catalog unavailable; showing last verified list. Your choice is kept.')}</div>}
    {cur && cur.unavailable && <div className="card sm" style={{ borderColor: '#e0584f' }}>{L('Seçtiğin takım artık seçilemiyor. Tercihin silinmedi; aşağıdan alternatif seçebilirsin.', 'Your team can no longer be selected. Your choice was not deleted; pick an alternative below.')}</div>}
    {cur && <div className="card row"><span className="lfb-crest"><Icon name="shield" size={14} /></span><b className="sp">{cur.name} <small className="mut">{cur.short}</small></b><button className="btn sec sm" onClick={() => setPick(undefined)}>{L('Kaldır', 'Remove')}</button></div>}
    <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}><input className="inp" value={q} onChange={(e) => setQ(e.target.value)} placeholder={L('Takım / lig ara', 'Search team / league')} style={{ minHeight: 44, flex: 1 }} /><select className="inp" value={country} onChange={(e) => setCountry(e.target.value)} style={{ minHeight: 44 }}><option value="">{L('Tüm ülkeler', 'All countries')}</option>{countries.map((c) => <option key={c}>{c}</option>)}</select></div>
    {cat && cat.length === 0 && <div className="card sm mut">{L('Henüz seçilebilir takım yayınlanmadı.', 'No selectable teams published yet.')}</div>}
    {list.map((t) => <button key={t.id} className="card row" style={{ width: '100%', textAlign: 'start', gap: 8, borderColor: pick === t.id ? '#e6c35c' : undefined }} onClick={() => setPick(t.id)} aria-pressed={pick === t.id}><span className="lfb-crest">{t.crest ? <img src={t.crest} width={22} height={22} alt="" /> : <Icon name="shield" size={14} />}</span><span className="sp"><b>{t.name}</b> <small className="mut">{t.short}</small><small className="mut" style={{ display: 'block' }}>{t.country}{t.league ? ` • ${t.league}` : ''}</small></span>{pick === t.id && <Icon name="check" size={16} />}</button>)}
    <div className="card"><b>{L('Canlı skor', 'Live score')}</b>
      <Tg k="pin" a="Canlı skoru otomatik sabitle (önerilen)" b="Auto-pin live score (recommended)" /><Tg k="onlyLive" a="Sadece canlı maç sırasında göster" b="Only while the match is live" /><Tg k="pre" a="Maç öncesi de göster" b="Also show before kick-off" sub={L('Maçtan 10 dakika önce, başlangıç saatiyle', '10 minutes before, with the start time')} />
      <Tg k="showResult" a="Maç sonucunu 15 dakika göster" b="Show the result for 15 minutes" /><Tg k="anim" a="Gol animasyonu" b="Goal animation" /><Tg k="sound" a="Gol sesi" b="Goal sound" /><Tg k="vibrate" a="Titreşim" b="Vibration" />
      <b style={{ display: 'block', marginTop: 8 }}>{L('Telefon bildirimleri', 'Phone notifications')}</b><div className="sm mut">{L('Mevcut bildirim izinlerine tabidir; anında teslim garanti edilmez.', 'Subject to your notification permissions; instant delivery is not guaranteed.')}</div>
      <Nt k="start" a="Maç başladı" b="Match started" /><Nt k="goal" a="Gol" b="Goal" /><Nt k="ht" a="Devre arası" b="Half-time" /><Nt k="ft" a="Maç sonucu" b="Full-time" /></div>
    <button className="btn full" style={{ minHeight: 48 }} disabled={busy || !dirty} title={!dirty ? L('Değişiklik yok', 'No changes') : undefined} onClick={save}>{L('Kaydet', 'Save')}</button>
  </Page>;
}
