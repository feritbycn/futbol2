import { OAuthWait } from '../ui/OAuthWait';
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
  const root = useStore((s) => s.root), save = useStore((s) => s.save);
  const [done, setDone] = useState(0); const [err, setErr] = useState<string[] | null>(null); const [run, setRun] = useState(0); const total = SPLASH_STEPS.length; const [el, setEl] = useState(0); // açılış en az MIN_SPLASH ms sürer; yüzde gerçek adımlarla süreden küçük olanıdır
  useEffect(() => { const t0 = Date.now(); let id = 0, dead = false; const f = () => { if (dead) return; const e = Date.now() - t0; setEl(e); if (e < MIN_SPLASH) id = window.setTimeout(f, 100); }; f(); return () => { dead = true; clearTimeout(id); }; }, [run]);
  useEffect(() => {
    let dead = false; setDone(0); setErr(null); const t0 = Date.now();
    void runSplashSteps(() => { if (!dead) setDone((d) => d + 1); }, { splash: abs(asset('branding/launch-16x9.webp')), logo: abs(asset('branding/logo-512.webp')), stadium: abs(asset('stadium-assets/stadium_8_90000.webp')) }).then((r) => {
      if (dead) return; if (!r.ok) { setErr(r.failed); return; }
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
          : <><div className="sp3-pct"><span>{getLang() === 'tr' ? 'Oyun Yükleniyor...' : 'Loading game...'}</span> <b>%{pct}</b></div><div className="bar y sp3-bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}><i style={{ width: `${pct}%` }} /></div><SplashTips /></>}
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
export function Auth() {
  const { setSave, root } = useStore() as any; const [u, setU] = useState(''), [em, setEm] = useState(''), [pw, setPw] = useState(''), [err, setErr] = useState(''); const [prov, setProv] = useState<{ google: boolean; facebook: boolean }>({ google: false, facebook: false }), [wait, setWait] = useState<string | null>(null); const cancel = React.useRef({ v: false });
  useEffect(() => { void import('../game/oauthClient').then((m) => m.providers().then(setProv)); }, []);
  const social = async (p: 'google' | 'facebook') => {
    const O = await import('../game/oauthClient'); cancel.current = { v: false }; setErr(''); setWait(p); const r = await O.run(p, 'login', cancel.current); setWait(null);
    if (r.kind === 'cancelled') return; if (r.kind !== 'login') return setErr(r.kind === 'error' ? (O.ERR_TR[r.error] || r.error) : 'Giriş tamamlanamadı');
    const a = await O.adopt(r); if (a.banned) return; if (a.err) return setErr('Hesap kaydı indirilemedi: ' + a.err);
    void import('../game/oauthClient').then((m) => m.successSpec(p, 'login', r.user.username)).then((sp) => import('../game/resultMgr').then((q) => q.showResult(sp)));
    if (a.json) { setSave(JSON.parse(a.json)); root('home'); return; } next(false, r.user.username);
  };
  const next = (guest: boolean, forced?: string) => {
    const name = forced ?? (guest && !u ? `Misafir${Math.floor(Math.random() * 9000 + 1000)}` : u.trim() || `fi${Math.floor(Math.random() * 90_000_000 + 10_000_000)}`);
    if (!/^[\p{L}\p{N}_.]{3,16}$/u.test(name)) return setErr(t('auth.usernameInvalid'));
    // Yerel demoda benzersizlik yalnızca bu cihazda kontrol edilebilir; gerçek benzersizlik sunucuda (bkz. server/ users: UNIQUE LOWER(username)).
    const taken = JSON.parse(localStorage.getItem('fi-usernames') || '[]') as string[];
    if (!forced && taken.includes(norm(name))) return setErr(t('auth.usernameTaken'));
    // Kariyer (hesap) şimdi oluşur; takım, oyuna girdikten sonra "Takım" sekmesine basınca kurulur.
    const country = navigator.language.toLowerCase().startsWith('tr') ? 'TR' : 'GB'; const lg = world().leagues.filter((l) => l.country === country && l.gender === 'M').sort((a, b) => b.tier - a.tier)[0];
    const nm = `${name} FK`; const sv = newSave({ lang: getLang(), username: name, guest, email: em, club: { name: nm, short: shortOf(nm), country, leagueId: lg.id, gender: 'M', colors: ['#1f3a93', '#f1c40f'], emblem: { shape: 0, icon: 0, pattern: 0 }, stadiumName: `${nm} Arena`, slogan: '' } });
    sv.rt = true; sv.avatar = '01'; sv.avatarChanges = 0; sv.pendingClub = true; taken.push(norm(name)); localStorage.setItem('fi-usernames', JSON.stringify(taken)); if (!forced) { setSess(null); beginLocalCareer(); clearSignedOut(); } setSave(sv); root('home');
  };
  return (
    <div className="content onb-auth">
      <img className="logo" src={asset('branding/logo-512.webp')} alt="" />
      <div className="card" style={{ marginTop: 12 }}>
        <p className="sm mut">{getLang() === 'tr' ? 'Takım adını bir sonraki adımda seçeceksin; ayrı kullanıcı adı yoktur.' : 'You will pick your team name next; there is no separate username.'}</p>
        <label>{t('auth.email')}</label><input value={em} onChange={(e) => setEm(e.target.value)} type="email" />
        <label>{t('auth.password')}</label><input value={pw} onChange={(e) => setPw(e.target.value)} type="password" />
        {err && <p style={{ color: 'var(--red)' }} className="sm">{err}</p>}
        <button className="btn full" style={{ marginTop: 12 }} onClick={() => next(false)}>{t('auth.register')}</button>
        <button className="btn sec full" style={{ marginTop: 8 }} onClick={() => next(true)}>{t('auth.guest')}</button>
        {(prov.google || prov.facebook) && <div style={{ display: 'grid', gap: 8, marginTop: 8 }}>{prov.google && <button className="btn sec full" disabled={!!wait} onClick={() => social('google')}>G&nbsp; Google ile devam et</button>}{prov.facebook && <button className="btn sec full" disabled={!!wait} onClick={() => social('facebook')}>f&nbsp; Facebook ile devam et</button>}</div>}
        {wait && <OAuthWait provider={wait as 'google' | 'facebook'} onCancel={() => { cancel.current.v = true; }} />}
      </div>
      <p className="sm mut">{t('auth.demoNote')}</p>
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
  const [c1, setC1] = useState('#1f3a93'), [c2, setC2] = useState('#f1c40f'), [shape, setShape] = useState(0), [icon, setIcon] = useState(0), [pattern, setPattern] = useState(0), [kp, setKp] = useState(1);
  const [stadium, setStadium] = useState(''), [slogan, setSlogan] = useState(''), [tag, setTag] = useState(''), [logo, setLogo] = useState('01');
  const lg = gender ? world().leagues.filter((l) => l.country === country && l.gender === gender).sort((a, b) => b.tier - a.tier)[0] : undefined; const [tried, setTried] = useState(false), trT = getLang() === 'tr';
  const cn = useClubNameCheck(name); const emblem = { shape, icon, pattern }, colors: [string, string] = [c1, c2];
  const start = () => {
    if (!gender || !lg) { setTried(true); return; } // kategori seçilmeden ve eşleşen lig yokken takım kurulmaz
    const nm = name.trim() || 'Yeni FK';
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
        <label>{t('club.name')}</label><input value={name} onChange={(e) => setName(e.target.value)} maxLength={24} aria-invalid={cn.res.state === 'taken' || cn.res.state === 'invalid'} /><ClubNameStatus res={cn.res} checking={cn.checking} onPick={setName} />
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
      <button className="btn full" onClick={start} disabled={!gender || !lg || !cn.ok} aria-disabled={!gender || !lg || !cn.ok}>{t('club.start')}</button>
      <div style={{ height: 30 }} />
    </div>
  );
}
