import { OAuthWait } from '../ui/OAuthWait';
import { useUpdate, startUpdateCheck, fmtMb } from '../game/appUpdate';
import React, { useEffect, useState } from 'react';
import { COUNTRIES, buildWorld, countryName, leagueName, shortOf, Gender } from '@fi/shared';
import { t, LANGS, detectLanguage, setLang, getLang } from '../i18n';
import { useStore } from '../game/store';
import { isSignedOut, clearSignedOut, setSess } from '../game/online';
import { beginLocalCareer } from '../game/adminSync';
import { newSave, world } from '../game/state';
import { teamLogoPath } from '@fi/shared';
import { Emblem, Jersey, Modal, asset, AVATARS, TEAM_LOGOS, SL_LOGOS } from '../ui/common';

/** var(--x) içindeki url() stil dosyasına göre çözülür; mutlak adres ver. */
const abs = (u: string) => { try { return new URL(u, document.baseURI).href; } catch { return u; } };
/** V3.1/17: Açılış ekranı — görsel sabit; "Yükleniyor" + ilerleme çubuğu AYRI katman ve GERÇEK yükleme adımlarına bağlı (sahte sayaç yok).
 *  Adımlar: yazı tipleri, açılış görseli, logo, ana arka plan. Kritik adım (görsel/logo) 8 sn içinde bitmezse hata + "Tekrar dene". */
export const SPLASH_STEPS = ['fonts', 'splash', 'logo', 'stadium'] as const;
const loadImg = (u: string) => new Promise<void>((res, rej) => { const i = new Image(); i.onload = () => res(); i.onerror = () => rej(new Error(u)); i.src = u; });
export function runSplashSteps(onStep: (id: string, ok: boolean) => void, urls: Record<string, string>, timeoutMs = 8000): Promise<{ ok: boolean; failed: string[] }> {
  const withTimeout = <T,>(p: Promise<T>) => Promise.race([p, new Promise<T>((_, rej) => setTimeout(() => rej(new Error('timeout')), timeoutMs))]);
  const fonts = typeof document !== 'undefined' && (document as any).fonts?.ready ? (document as any).fonts.ready : Promise.resolve();
  const jobs: [string, Promise<unknown>, boolean][] = [['fonts', fonts, false], ['splash', loadImg(urls.splash), true], ['logo', loadImg(urls.logo), true], ['stadium', loadImg(urls.stadium), false]];
  const failed: string[] = [];
  return Promise.all(jobs.map(async ([id, p, critical]) => { try { await withTimeout(p); onStep(id, true); } catch { onStep(id, false); if (critical) failed.push(id); } })).then(() => ({ ok: failed.length === 0, failed }));
}
import { SplashRank, SplashTips } from '../ui/SplashRank';
const MIN_SPLASH = 4800; // ms: açılış biraz daha yavaş (kullanıcı isteği)
export function Splash() {
  const up = useUpdate(); useEffect(() => { void startUpdateCheck(); }, []);
  const root = useStore((s) => s.root), save = useStore((s) => s.save);
  const [done, setDone] = useState(0); const [err, setErr] = useState<string[] | null>(null); const [run, setRun] = useState(0); const total = SPLASH_STEPS.length; const [el, setEl] = useState(0); // açılış en az MIN_SPLASH ms sürer; yüzde gerçek adımlarla süreden küçük olanıdır
  useEffect(() => { const t0 = Date.now(); let id = 0, dead = false; const f = () => { if (dead) return; const e = Date.now() - t0; setEl(e); if (e < MIN_SPLASH) id = window.setTimeout(f, 100); }; f(); return () => { dead = true; clearTimeout(id); }; }, [run]);
  useEffect(() => {
    let dead = false; setDone(0); setErr(null); const t0 = Date.now();
    void runSplashSteps(() => { if (!dead) setDone((d) => d + 1); }, { splash: abs(asset('branding/launch-16x9.webp')), logo: abs(asset('branding/logo-512.webp')), stadium: abs(asset('stadium-assets/stadium_8_90000.webp')) }).then((r) => {
      if (dead) return; if (!r.ok) { /* V4.3.158: açılış görselleri süs; yüklenemezse oyuna girişi ENGELLEME — bir kez otomatik yeniden dene, yine olmazsa devam et */ if (run < 1) { setErr(r.failed); setTimeout(() => { if (!dead) setRun((x) => x + 1); }, 1200); return; } }
      const wait = Math.max(0, MIN_SPLASH - (Date.now() - t0)); setTimeout(() => { if (dead) return; if (save) { setLang(save.lang); root(isSignedOut() ? 'auth' : 'home'); } else root('lang'); }, wait);
    });
    return () => { dead = true; };
  }, [run]);
  const pct = Math.min(Math.round((done / total) * 100), Math.min(100, Math.round((el / MIN_SPLASH) * 100)));
  return (
    <div className="splash sp3" style={{ ['--sp' as any]: `url(${abs(asset('branding/launch-16x9.webp'))})`, ['--spl' as any]: `url(${abs(asset('branding/launch-16x9.webp'))})` }}>
      <div className="sp3-bg" aria-hidden /><div className="sp3-shade" aria-hidden /><div className="sp3-mid" aria-hidden />
      <SplashRank />
      <div className="pb splash-ui sp3-load" role="status" aria-live="polite">
        {err ? <><div className="center sm" style={{ color: '#ffb3b3' }}>{t('app.loadFail')}</div><button className="btn sm full" style={{ marginTop: 6 }} onClick={() => setRun((x) => x + 1)}>{t('app.retry')}</button></>
          : <><div className="sp3-pct"><span>{up.state === 'downloading' ? (getLang() === 'tr' ? 'Güncelleniyor...' : 'Updating...') : up.state === 'ready' ? (getLang() === 'tr' ? 'Güncelleme hazır' : 'Update ready') : getLang() === 'tr' ? 'Oyun Yükleniyor...' : 'Loading game...'}</span> <b>{up.state === 'downloading' ? (up.total > 0 ? `${fmtMb(up.done)} MB / ${fmtMb(up.total)} MB` : '…') : `%${pct}`}</b></div><div className="bar y sp3-bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={up.state === 'downloading' && up.total > 0 ? Math.round((up.done / up.total) * 100) : pct}><i style={{ width: `${up.state === 'downloading' && up.total > 0 ? Math.min(100, (up.done / up.total) * 100) : pct}%` }} /></div><SplashTips /></>}
      </div>
    </div>
  );
}

export function LangSelect() {
  const go = useStore((s) => s.go), [sel, setSel] = useState(detectLanguage());
  useEffect(() => { setLang(sel); }, [sel]); const det = LANGS.find((l) => l.code === detectLanguage());
  return (
    <div className="lg-wrap" style={{ ['--lgbg' as any]: `url(${abs(asset('branding/launch-16x9.webp'))})` }}>
      <div className="lg-hero">
        <img className="lg-logo" src={asset('branding/logo-512.webp')} alt="" />
        <h1>{t('lang.choose')}</h1>
        <p>{t('lang.auto')}: <b>{det?.name}</b></p>
      </div>
      <div className="lg-card" role="radiogroup" aria-label={t('lang.choose')}>
        <div className="lg-grid">{LANGS.map((l) => <button key={l.code} role="radio" aria-checked={sel === l.code} className={`lg-t${sel === l.code ? ' on' : ''}`} onClick={() => setSel(l.code)}><span>{l.name}</span>{sel === l.code && <b aria-hidden>✓</b>}</button>)}</div>
        <button className="btn full lg-go" onClick={() => go('auth')}>{t('lang.continue')} ›</button>
      </div>
    </div>
  );
}

const flag = (cc: string) => String.fromCodePoint(...cc.toUpperCase().split('').map((c) => 127397 + c.charCodeAt(0)));
function CountryPicker({ value, onChange }: { value: string; onChange: (cc: string) => void }) {
  const [open, setOpen] = useState(false), [q, setQ] = useState(''); const lang = getLang();
  const list = COUNTRIES.map((c) => ({ cc: c.cc, name: countryName(c.cc, lang) })).filter((c) => c.name.toLowerCase().includes(q.trim().toLowerCase())).sort((a, b) => a.name.localeCompare(b.name, lang));
  return <>
    <button className="pick-btn" onClick={() => setOpen(true)}><span className="pk-f">{flag(value)}</span><span className="sp">{countryName(value, lang)}</span><i>▾</i></button>
    {open && <Modal onClose={() => setOpen(false)}><h3 className="gold" style={{ marginTop: 0 }}>{t('club.country')}</h3>
      <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="🔍" />
      <div className="cty-l">{list.map((c) => <button key={c.cc} className={c.cc === value ? 'on' : ''} onClick={() => { onChange(c.cc); setOpen(false); setQ(''); }}><span className="pk-f">{flag(c.cc)}</span><span className="sp">{c.name}</span>{c.cc === value && <b>✓</b>}</button>)}{list.length === 0 && <p className="sm mut center">{t('center.none')}</p>}</div></Modal>}
  </>;
}

const norm = (u: string) => u.trim().toLowerCase();
const AL = (tr: string, en: string) => (getLang() === 'tr' ? tr : en);
const GoogleG = () => <svg viewBox="0 0 48 48" width="26" height="26" aria-hidden><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" /><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" /><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" /><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" /></svg>;
const FbF = () => <svg viewBox="0 0 24 24" width="28" height="28" aria-hidden><circle cx="12" cy="12" r="12" fill="#fff" /><path d="M13.4 24v-9h3l.5-3.6h-3.5V9.2c0-1 .3-1.7 1.8-1.7h1.9V4.3c-.3 0-1.4-.1-2.7-.1-2.7 0-4.5 1.6-4.5 4.6v2.6H6.9V15h3v9z" fill="#1877f2" /></svg>;
const UserIc = () => <svg viewBox="0 0 24 24" width="26" height="26" aria-hidden><circle cx="12" cy="8" r="4.2" fill="#1b1300" /><path d="M3.8 21c.6-4.2 4-6.4 8.2-6.4s7.6 2.2 8.2 6.4z" fill="#1b1300" /></svg>;
/** Eski hesap kurtarma: kurtarma kodu (sunucuda yalnız özeti saklanır) ile hesaba dönülür; yeni bir parola gizlice üretilir (giriş artık Google/Facebook/misafir ile). */
function LegacyRecover({ onClose, onDone }: { onClose: () => void; onDone: (r: { json?: string; username: string; code: string }) => void }) {
  const [u, setU] = useState(''), [rc, setRc] = useState(''), [busy, setBusy] = useState(false), [err, setErr] = useState(''); const lock = React.useRef(false);
  const go = async () => {
    if (lock.current) return; lock.current = true; setBusy(true); setErr('');
    try {
      const O = await import('../game/oauthClient'); const { api, DEFAULT_SERVER } = await import('../game/online'); const base = DEFAULT_SERVER;
      if (!base) return setErr(AL('Sunucu ayarlı değil.', 'No server configured.'));
      const pw = Array.from(crypto.getRandomValues(new Uint8Array(18)), (b) => b.toString(16).padStart(2, '0')).join('');
      const r = await api<any>('POST', '/api/recover', { username: u.trim(), recoveryCode: rc.trim(), newPassword: pw }, base, { timeoutMs: 15000 });
      if (!r.ok) return setErr(r.status === 0 ? AL('Sunucuya ulaşılamadı. İnternetini kontrol edip tekrar dene.', 'Server unreachable. Check your connection.') : r.status === 429 ? AL('Çok fazla deneme. Biraz sonra tekrar dene.', 'Too many attempts. Try again later.') : AL('Oyuncu ID / giriş adı veya kurtarma kodu hatalı.', 'Wrong ID/login name or recovery code.'));
      const l = await api<any>('POST', '/api/login', { username: u.trim(), password: pw }, base, { timeoutMs: 15000 }); if (!l.ok || !l.data?.token) return setErr(AL('Hesaba giriş tamamlanamadı. Tekrar dene.', 'Sign-in could not be completed. Try again.'));
      const a = await O.adopt({ kind: 'login', created: false, token: l.data.token, user: l.data.user, summary: { id: l.data.user.id, username: l.data.user.username } });
      if (a.banned) return; if (a.offline) { (await import('../game/online')).setSess(null); return setErr(AL('Bağlantı kesildi. Hesabın korunuyor; tekrar dene.', 'Connection lost. Your account is safe; try again.')); } if (a.err) { (await import('../game/online')).setSess(null); return setErr(AL('Hesap kaydı indirilemedi: ', 'Could not download the save: ') + a.err); }
      onDone({ json: a.json, username: l.data.user.username, code: String(r.data?.recoveryCode || '') });
    } catch { setErr(AL('Beklenmeyen bir hata oluştu. Tekrar dene.', 'Unexpected error. Try again.')); } finally { lock.current = false; setBusy(false); }
  };
  return <Modal onClose={busy ? () => {} : onClose}><div className="fa-rec"><h3>{AL('Eski hesabımı kurtar', 'Recover my old account')}</h3>
    <p className="sm mut">{AL('Daha önce e-posta/parola ile açtığın hesabın Oyuncu ID\'si (FI-…) ve kayıtta verilen kurtarma kodu ile hesabına dönebilirsin. Dönünce hesabını Google veya Facebook\'a bağlayarak kalıcı olarak güvene al.', 'Use your Player ID (FI-…) and the recovery code issued at registration, then link the account to Google or Facebook.')}</p>
    <label>{AL('Oyuncu ID veya giriş adı', 'Player ID or login name')}</label><input value={u} onChange={(e) => setU(e.target.value)} autoCapitalize="none" autoComplete="off" placeholder="FI-12345678" />
    <label>{AL('Kurtarma kodu', 'Recovery code')}</label><input value={rc} onChange={(e) => setRc(e.target.value)} autoCapitalize="characters" autoComplete="off" placeholder="XXXXX-XXXXX-XXXXX-XXXXX" />
    {err && <p className="sm fa-err" role="alert">{err}</p>}
    <div className="row2" style={{ gap: 6, marginTop: 8 }}><button className="btn full" disabled={busy || u.trim().length < 3 || rc.trim().length < 10} onClick={() => void go()}>{busy ? AL('Kontrol ediliyor…', 'Checking…') : AL('Hesabı kurtar', 'Recover')}</button><button className="btn sec" disabled={busy} onClick={onClose}>{AL('Vazgeç', 'Cancel')}</button></div></div></Modal>;
}
export function Auth() {
  const { setSave, root } = useStore() as any; const [err, setErr] = useState(''); const [prov, setProv] = useState<{ google: boolean; facebook: boolean; known: boolean }>({ google: true, facebook: true, known: false });
  const [wait, setWait] = useState<string | null>(null), [busy, setBusy] = useState<'google' | 'facebook' | 'guest' | null>(null), [rec, setRec] = useState(false), [recDone, setRecDone] = useState<{ json?: string; username: string; code: string } | null>(null); const cancel = React.useRef({ v: false }); const lock = React.useRef(false);
  useEffect(() => { let live = true; void import('../game/oauthClient').then((m) => m.providerStatus()).then((r) => { if (live && r.ok) setProv({ google: r.google, facebook: r.facebook, known: true }); }); return () => { live = false; }; }, []);
  /** Tek seferde tek işlem: tekrarlanan dokunuşlar yok sayılır. */
  const guarded = async (k: 'google' | 'facebook' | 'guest', f: () => Promise<void>) => { if (lock.current) return; lock.current = true; setBusy(k); setErr(''); try { await f(); } catch { setErr(AL('Beklenmeyen bir hata oluştu. Tekrar dene.', 'Unexpected error. Try again.')); } finally { lock.current = false; setBusy(null); } };
  const social = (p: 'google' | 'facebook') => guarded(p, async () => {
    const O = await import('../game/oauthClient'); cancel.current = { v: false }; setWait(p); const r = await O.run(p, 'login', cancel.current); setWait(null);
    if (r.kind === 'cancelled') return; if (r.kind !== 'login') return setErr(r.kind === 'error' ? (O.ERR_TR[r.error] || AL('Giriş tamamlanamadı. Tekrar dene.', 'Sign-in failed. Try again.')) : AL('Giriş tamamlanamadı. Tekrar dene.', 'Sign-in failed. Try again.'));
    const a = await O.adopt(r); if (a.banned) return;
    if (a.offline) { setSess(null); return setErr(AL('Bağlantı kesildi. Hesabın ve ilerlemen korunuyor; internete bağlanınca tekrar dene.', 'Connection lost. Your account and progress are safe; try again when online.')); } // bulut kaydı doğrulanamadıysa YENİ kayıt oluşturulmaz
    if (a.err) { setSess(null); return setErr(AL('Hesap kaydı indirilemedi: ', 'Could not download the save: ') + (O.ERR_TR[a.err] || a.err)); }
    void import('../game/authToast').then((m) => m.announceAuth(p, 'login'));
    if (a.json) { setSave(JSON.parse(a.json)); const sv = JSON.parse(a.json); root(sv?.pendingClub ? 'club' : 'home'); return; } // kayıtlı hesap: kulüp ve ilerleme yüklenir
    next(false, r.user.username); // kayıtlı hesap yok → sunucu hesabı zaten açıldı; takım kurulumuna git
  });
  const guest = () => guarded('guest', async () => { next(true); void import('../game/adminSync').then((m) => m.ensureAccount()).catch(() => undefined); }); // internet varsa sunucu oturumu açılır; yoksa sonra otomatik denenir
  const next = (isGuest: boolean, forced?: string) => {
    const name = forced ?? (isGuest ? `Misafir${Math.floor(Math.random() * 9000 + 1000)}` : `fi${Math.floor(Math.random() * 90_000_000 + 10_000_000)}`);
    if (!/^[\p{L}\p{N}_.]{3,16}$/u.test(name)) return setErr(t('auth.usernameInvalid'));
    // Yerel kimlikte benzersizlik yalnızca bu cihazda kontrol edilebilir; gerçek benzersizlik sunucuda (UNIQUE LOWER(username)).
    const taken = JSON.parse(localStorage.getItem('fi-usernames') || '[]') as string[];
    if (!forced && taken.includes(norm(name))) return setErr(t('auth.usernameTaken'));
    // Kariyer (hesap) şimdi oluşur; takım bir sonraki adımda (takım kurma ekranı) kurulur.
    const country = navigator.language.toLowerCase().startsWith('tr') ? 'TR' : 'GB'; const lg = world().leagues.filter((l) => l.country === country && l.gender === 'M').sort((a, b) => b.tier - a.tier)[0];
    const nm = `${name} FK`; const sv = newSave({ lang: getLang(), username: name, guest: isGuest, club: { name: nm, short: shortOf(nm), country, leagueId: lg.id, gender: 'M', colors: ['#c0392b', '#ecf0f1'], emblem: { shape: 0, icon: 0, pattern: 0 }, stadiumName: `${nm} Arena`, slogan: '' } });
    sv.rt = true; sv.avatar = '01'; sv.avatarChanges = 0; sv.pendingClub = true; taken.push(norm(name)); localStorage.setItem('fi-usernames', JSON.stringify(taken)); if (!forced) { setSess(null); beginLocalCareer(); clearSignedOut(); } setSave(sv); root('club');
  };
  const legal = async (path: string) => { const O = await import('../game/oauthClient'); const { serverUrl, DEFAULT_SERVER } = await import('../game/online'); const b = (serverUrl() || DEFAULT_SERVER || '').replace(/\/$/, ''); if (b) O.openExternal(`${b}${path}`); };
  const off = (k: 'google' | 'facebook') => prov.known && !prov[k];
  const b = !!busy;
  return (
    <div className="fa-root" style={{ ['--fa-bg' as any]: `url(${abs(asset('stadium-assets/stadium_8_90000.webp'))})` }}>
      <div className="fa-bg" aria-hidden /><div className="fa-shade" aria-hidden />
      <section className="fa-brand" aria-label={AL('Futbol İmparatorluğu', 'Football Empire')}>
        <img className="fa-logo" src={asset('branding/logo-512.webp')} alt="" />
        <h1 className="fa-title"><span>FUTBOL</span><span>İMPARATORLUĞU</span></h1><div className="fa-sub"><i /><b>{AL('MENAJER', 'MANAGER')}</b><i /></div>
      </section>
      <main className="fa-panel" aria-busy={b}>
        <h2>{AL('Futbol İmparatorluğu’na hoş geldin!', 'Welcome to Football Empire!')}</h2>
        <p className="fa-lead">{AL('Kulübünü kur veya kaldığın yerden devam et.', 'Build your club or continue where you left off.')}</p>
        <button className="fa-btn fa-g" disabled={b || off('google')} onClick={() => void social('google')}>{busy === 'google' ? <span className="fa-spin" aria-hidden /> : <GoogleG />}<b>{busy === 'google' ? AL('Bağlanılıyor…', 'Connecting…') : AL('Google ile devam et', 'Continue with Google')}</b></button>
        <button className="fa-btn fa-f" disabled={b || off('facebook')} onClick={() => void social('facebook')} title={off('facebook') ? AL('Facebook girişi henüz etkin değil', 'Facebook sign-in is not enabled yet') : undefined}>{busy === 'facebook' ? <span className="fa-spin w" aria-hidden /> : <FbF />}<b>{busy === 'facebook' ? AL('Bağlanılıyor…', 'Connecting…') : AL('Facebook ile devam et', 'Continue with Facebook')}</b>{off('facebook') && <em>{AL('Yakında', 'Soon')}</em>}</button>
        <div className="fa-or"><i /><span>{AL('veya', 'or')}</span><i /></div>
        <button className="fa-btn fa-u" disabled={b} onClick={() => void guest()}>{busy === 'guest' ? <span className="fa-spin d" aria-hidden /> : <UserIc />}<b>{busy === 'guest' ? AL('Hazırlanıyor…', 'Preparing…') : AL('Misafir olarak oyna', 'Play as guest')}</b></button>
        <p className="fa-note">{AL('Misafir hesabını daha sonra bağlayabilirsin.', 'You can link your guest account later.')}</p>
        {err && <p className="fa-err" role="alert">{err}</p>}
        <button className="fa-old" disabled={b} onClick={() => setRec(true)}>{AL('Eski hesabım var (kurtarma kodu)', 'I have an old account (recovery code)')}</button>
      </main>
      <footer className="fa-legal"><button onClick={() => void legal('/gizlilik')}>{AL('Gizlilik Politikası', 'Privacy Policy')}</button><span aria-hidden>•</span><button onClick={() => void legal('/kosullar')}>{AL('Kullanım Koşulları', 'Terms of Use')}</button></footer>
      {wait && <OAuthWait provider={wait as 'google' | 'facebook'} onCancel={() => { cancel.current.v = true; }} />}
      {rec && !recDone && <LegacyRecover onClose={() => setRec(false)} onDone={setRecDone} />}
      {recDone && <Modal onClose={() => {}}><div className="fa-rec"><h3>{AL('Hesabın kurtarıldı', 'Account recovered')}</h3>
        {recDone.code && <><p className="sm">{AL('Yeni kurtarma kodun (yalnız bir kez gösterilir; güvenli bir yere kaydet):', 'Your new recovery code (shown once; keep it safe):')}</p><div className="card" style={{ textAlign: 'center', fontSize: 18, letterSpacing: 2, userSelect: 'all' }}><b>{recDone.code}</b></div></>}
        <p className="sm mut">{AL('Kalıcı güvenlik için oyuna girince Ayarlar › Hesap ve Oturum bölümünden hesabını Google veya Facebook\'a bağla.', 'For lasting safety, link this account to Google or Facebook in Settings › Account.')}</p>
        <button className="btn full" onClick={() => { const d = recDone; if (d.json) { const sv = JSON.parse(d.json); setSave(sv); root(sv?.pendingClub ? 'club' : 'home'); } else next(false, d.username); }}>{AL('Devam et', 'Continue')}</button></div></Modal>}
    </div>
  );
}

const PALETTE = ['#c0392b', '#e67e22', '#f1c40f', '#27ae60', '#16a085', '#2980b9', '#1f3a93', '#8e44ad', '#d81b60', '#ecf0f1', '#2c3e50', '#111111'];
/** Futbol kategorisi: iki yatay görsel kart (native radio grubu). Başlangıçta ikisi de seçili değil; yalnız seçilen kart altın çerçeve + onay işareti alır. */
const GENDERS: { v: Gender; img: string; sym: string; tr: [string, string]; en: [string, string] }[] = [
  { v: 'M', img: 'erkek', sym: '♂', tr: ['Erkek', 'Erkek futbol takımı oluştur.'], en: ['Men', 'Create a men’s football team.'] },
  { v: 'F', img: 'kadin', sym: '♀', tr: ['Kadın', 'Kadın futbol takımı oluştur.'], en: ['Women', 'Create a women’s football team.'] }];
export function GenderPick({ value, onChange, tr, invalid }: { value: Gender | null; onChange: (g: Gender) => void; tr: boolean; invalid: boolean }) {
  return <div role="radiogroup" aria-label={t('club.gender')} aria-required="true" aria-invalid={invalid} className={`gcats${invalid ? ' bad' : ''}`}>
    <span className="gcats-h">{t('club.gender')}</span>
    {GENDERS.map((g) => { const on = value === g.v, [title, desc] = tr ? g.tr : g.en; return <label key={g.v} className={`gcat gcat-${g.v}${on ? ' on' : ''}`}>
      <input type="radio" name="club-gender" value={g.v} checked={on} onChange={() => onChange(g.v)} />
      <img src={asset(`gender/${g.img}.webp`)} alt="" width={96} height={80} draggable={false} />
      <span className="gcat-tx"><i className="gcat-sym" aria-hidden="true">{g.sym}</i><b>{title}</b><small>{desc}</small></span>
      <span className="gcat-ring" aria-hidden="true">{on ? '✓' : ''}</span></label>; })}
  </div>;
}
import { useClubNameCheck, ClubNameStatus } from '../ui/ClubNameField';
export function ClubCreate() {
  const { params, setSave, root, save: old } = useStore() as any; const fromTeam = !!old?.pendingClub; const P = fromTeam ? { username: old.username, guest: old.guest, email: old.email } : params;
  const [name, setName] = useState(''), [country, setCountry] = useState(navigator.language.toLowerCase().startsWith('tr') ? 'TR' : 'GB'), [gender, setGender] = useState<Gender | null>(null); /* varsayılan YOK: kullanıcı kendisi seçer */
  const [c1, setC1] = useState('#c0392b'), [c2, setC2] = useState('#ecf0f1'), [shape, setShape] = useState(0), [icon, setIcon] = useState(0), [pattern, setPattern] = useState(0), [kp, setKp] = useState(1);
  const [stadium, setStadium] = useState(''), [slogan, setSlogan] = useState(''), [tag, setTag] = useState(''), [logo, setLogo] = useState('01');
  const lg = gender ? world().leagues.filter((l) => l.country === country && l.gender === gender).sort((a, b) => b.tier - a.tier)[0] : undefined; const [tried, setTried] = useState(false), trT = getLang() === 'tr';
  const cn = useClubNameCheck(name); const emblem = { shape, icon, pattern }, colors: [string, string] = [c1, c2];
  const start = () => {
    if (!gender || !lg || !name.trim()) { setTried(true); return; } // V4.3.259: boş ad herkese "Yeni FK" veriyordu ve sunucuda çakışıyordu
    // kategori seçilmeden ve eşleşen lig yokken takım kurulmaz
    const nm = name.normalize('NFKC').trim().replace(/\s+/g, ' ');
    const s = newSave({ lang: getLang(), username: P.username, guest: P.guest, email: P.email,
      club: { name: nm, short: (tag.length >= 2 ? tag : shortOf(nm)).toUpperCase().slice(0, 4), country, leagueId: lg.id, gender, colors, emblem, stadiumName: stadium || `${nm} Arena`, slogan } }); s.rt = true; s.club.logo = logo || undefined; s.logoChanges = 0;
    if (fromTeam) { s.settings = old.settings; s.clanCrest = old.clanCrest; } else { const u = JSON.parse(localStorage.getItem('fi-usernames') || '[]'); u.push(norm(P.username)); localStorage.setItem('fi-usernames', JSON.stringify(u)); }
    setSave(s); root('home');
  };
  const Pick = ({ v, set }: { v: string; set: (c: string) => void }) => <div className="row" style={{ flexWrap: 'wrap' }}>{PALETTE.map((c) => <button key={c} onClick={() => set(c)} style={{ width: 30, height: 30, borderRadius: 8, background: c, border: v === c ? '3px solid #fff' : '1px solid #0006' }} />)}</div>;
  return (
    <div className="content">
      {fromTeam && <button className="btn sec sm" onClick={() => root('home')}>‹ {t('club.createLater')}</button>}
      <h2 className="gold center">{t('club.create.title')}</h2>
      <div className="row" style={{ justifyContent: 'center', gap: 20 }}><Emblem club={{ colors, emblem, logo: logo || undefined }} size={96} /><Jersey c1={c1} c2={c2} pattern={kp} size={96} /></div>
      <div className="card"><h3>{t('logo.title')}</h3>
        <div className="crestgrid"><button className={logo === '' ? 'on' : ''} onClick={() => setLogo('')} aria-label={t('club.design')}><Emblem club={{ colors, emblem }} size={52} /></button>{TEAM_LOGOS.map(([id, nm]) => <button key={id} className={logo === id ? 'on' : ''} onClick={() => setLogo(id)} aria-label={nm}><img src={asset(`team-logos/${id}.png`)} alt={nm} /></button>)}</div>
        <h4 style={{ margin: '12px 0 6px' }}>{t('logo.inspired')}</h4><div className="crestgrid">{SL_LOGOS.map(([id, nm]) => <button key={id} className={logo === id ? 'on' : ''} onClick={() => setLogo(id)} aria-label={nm} title={nm}><img src={asset(teamLogoPath(id))} alt={nm} /></button>)}</div></div>
      <div className="card">
        <label>{t('club.name')}</label><input value={name} onChange={(e) => setName(e.target.value)} maxLength={20} aria-invalid={cn.res.state === 'taken' || cn.res.state === 'invalid'} /><ClubNameStatus res={cn.res} checking={cn.checking} onPick={setName} />{!name.trim() && <p className="sm mut" role="status" style={{ margin: '4px 0 0', ...(tried ? { color: '#ff8a80' } : {}) }}>{trT ? 'Takımına bir ad yaz (en az 3 harf).' : 'Enter a team name (at least 3 letters).'}</p>}
        <label>{t('club.tag')}</label><input value={tag} onChange={(e) => setTag(e.target.value.toUpperCase().replace(/[^\p{L}\p{N}]/gu, '').slice(0, 3))} placeholder={shortOf(name.trim() || 'Yeni FK').slice(0, 3)} maxLength={3} style={{ textTransform: 'uppercase', letterSpacing: 3, width: 110 }} />
        <p className="sm mut">{t('club.tagInfo')}</p>
        <label>{t('club.country')}</label><CountryPicker value={country} onChange={setCountry} />
        <GenderPick value={gender} onChange={setGender} tr={trT} invalid={tried && !gender} />
        <label>{t('club.league')}</label><div className="chip">{lg ? leagueName(lg, getLang()) : <span className="mut">{gender ? (trT ? 'Bu ülke için uygun lig yok' : 'No league for this country') : (trT ? 'Önce futbol kategorisini seç' : 'Choose the football category first')}</span>}</div>
      </div>
      <div className="card"><h3>{t('club.design')}</h3><p className="sm mut">{t('club.designInfo')}</p>
        <label>{t('club.colors')} 1</label><Pick v={c1} set={setC1} /><label>{t('club.colors')} 2</label><Pick v={c2} set={setC2} />
        <label>{t('club.home')}</label><div className="optrow">{[0, 1, 2, 3, 4].map((i) => <button key={i} className={`opt ${kp === i ? 'on' : ''}`} onClick={() => setKp(i)}><Jersey c1={c1} c2={c2} pattern={i} size={50} /></button>)}</div>
      </div>
      <div className="card">
        <label>{t('club.stadium')}</label><input value={stadium} onChange={(e) => setStadium(e.target.value)} maxLength={30} />
        <label>{t('club.slogan')}</label><input value={slogan} onChange={(e) => setSlogan(e.target.value)} maxLength={40} />
      </div>
      {!gender && <p className="sm mut center" role="status" style={tried ? { color: '#ff8a80' } : undefined}>{trT ? 'Lütfen futbol kategorisini seç.' : 'Please choose the football category.'}</p>}
      <button className="btn full" onClick={start} disabled={!gender || !lg || !cn.ok || !name.trim()} aria-disabled={!gender || !lg || !cn.ok || !name.trim()}>{t('club.start')}</button>
      <div style={{ height: 30 }} />
    </div>
  );
}
