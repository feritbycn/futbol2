import React, { useEffect, useState } from 'react';
import { COUNTRIES, buildWorld, countryName, leagueName, shortOf, Gender } from '@fi/shared';
import { t, LANGS, detectLanguage, setLang, getLang } from '../i18n';
import { useStore } from '../game/store';
import { newSave, world } from '../game/state';
import { Emblem, Jersey, asset, AVATARS, TEAM_LOGOS } from '../ui/common';

export function Splash() {
  const root = useStore((s) => s.root), save = useStore((s) => s.save);
  const [p, setP] = useState(0);
  useEffect(() => {
    const i = setInterval(() => setP((x) => Math.min(100, x + 5)), 90);
    const d = setTimeout(() => { if (save) { setLang(save.lang); root('home'); } else root('lang'); }, 2100);
    return () => { clearInterval(i); clearTimeout(d); };
  }, []);
  return (
    <div className="splash" style={{ backgroundImage: `url(${asset('branding/splash.webp')})` }}>
      <div className="pb"><div className="bar y"><i style={{ width: `${p}%` }} /></div><div className="center sm mut" style={{ marginTop: 6 }}>{t('app.loading')}</div></div>
    </div>
  );
}

export function LangSelect() {
  const go = useStore((s) => s.go), [sel, setSel] = useState(getLang() === 'tr' && !navigator.language.startsWith('tr') ? detectLanguage() : detectLanguage());
  useEffect(() => { setLang(sel); }, [sel]);
  return (
    <div className="content" style={{ paddingTop: 30 }}>
      <img className="logo" src={asset('branding/logo-512.webp')} alt="" />
      <h2 className="center gold">{t('lang.choose')}</h2>
      <p className="center mut sm">{t('lang.auto')}: {LANGS.find((l) => l.code === detectLanguage())?.name}</p>
      <div className="langgrid">{LANGS.map((l) => <button key={l.code} className={sel === l.code ? 'on' : ''} onClick={() => setSel(l.code)}>{l.name}</button>)}</div>
      <button className="btn full" style={{ marginTop: 16 }} onClick={() => go('auth')}>{t('lang.continue')}</button>
    </div>
  );
}

const norm = (u: string) => u.trim().toLowerCase();
export function Auth() {
  const { setSave, root } = useStore() as any; const [u, setU] = useState(''), [em, setEm] = useState(''), [pw, setPw] = useState(''), [err, setErr] = useState('');
  const next = (guest: boolean) => {
    const name = guest && !u ? `Misafir${Math.floor(Math.random() * 9000 + 1000)}` : u.trim();
    if (!/^[\p{L}\p{N}_.]{3,16}$/u.test(name)) return setErr(t('auth.usernameInvalid'));
    // Yerel demoda benzersizlik yalnızca bu cihazda kontrol edilebilir; gerçek benzersizlik sunucuda (bkz. server/ users: UNIQUE LOWER(username)).
    const taken = JSON.parse(localStorage.getItem('fi-usernames') || '[]') as string[];
    if (taken.includes(norm(name)) ) return setErr(t('auth.usernameTaken'));
    // Kariyer (hesap) şimdi oluşur; takım, oyuna girdikten sonra "Takım" sekmesine basınca kurulur.
    const country = navigator.language.toLowerCase().startsWith('tr') ? 'TR' : 'GB'; const lg = world().leagues.filter((l) => l.country === country && l.gender === 'M').sort((a, b) => b.tier - a.tier)[0];
    const nm = `${name} FK`; const sv = newSave({ lang: getLang(), username: name, guest, email: em, club: { name: nm, short: shortOf(nm), country, leagueId: lg.id, gender: 'M', colors: ['#1f3a93', '#f1c40f'], emblem: { shape: 0, icon: 0, pattern: 0 }, stadiumName: `${nm} Arena`, slogan: '' } });
    sv.avatar = '01'; sv.avatarChanges = 0; sv.pendingClub = true; taken.push(norm(name)); localStorage.setItem('fi-usernames', JSON.stringify(taken)); setSave(sv); root('home');
  };
  return (
    <div className="content" style={{ paddingTop: 24 }}>
      <img className="logo" src={asset('branding/logo-512.webp')} alt="" />
      <div className="card" style={{ marginTop: 12 }}>
        <label>{t('auth.username')}</label><input value={u} onChange={(e) => { setU(e.target.value); setErr(''); }} maxLength={16} />
        <label>{t('auth.email')}</label><input value={em} onChange={(e) => setEm(e.target.value)} type="email" />
        <label>{t('auth.password')}</label><input value={pw} onChange={(e) => setPw(e.target.value)} type="password" />
        {err && <p style={{ color: 'var(--red)' }} className="sm">{err}</p>}
        <button className="btn full" style={{ marginTop: 12 }} onClick={() => next(false)}>{t('auth.register')}</button>
        <button className="btn sec full" style={{ marginTop: 8 }} onClick={() => next(true)}>{t('auth.guest')}</button>
        <button className="btn sec full" style={{ marginTop: 8 }} disabled>{t('auth.google')} — {t('common.needsServer')}</button>
      </div>
      <p className="sm mut">{t('auth.demoNote')}</p>
    </div>
  );
}

const PALETTE = ['#c0392b', '#e67e22', '#f1c40f', '#27ae60', '#16a085', '#2980b9', '#1f3a93', '#8e44ad', '#d81b60', '#ecf0f1', '#2c3e50', '#111111'];
export function ClubCreate() {
  const { params, setSave, root, save: old } = useStore() as any; const fromTeam = !!old?.pendingClub; const P = fromTeam ? { username: old.username, guest: old.guest, email: old.email } : params;
  const [name, setName] = useState(''), [country, setCountry] = useState(navigator.language.toLowerCase().startsWith('tr') ? 'TR' : 'GB'), [gender, setGender] = useState<Gender>('M');
  const [c1, setC1] = useState('#1f3a93'), [c2, setC2] = useState('#f1c40f'), [shape, setShape] = useState(0), [icon, setIcon] = useState(0), [pattern, setPattern] = useState(0), [kp, setKp] = useState(1);
  const [stadium, setStadium] = useState(''), [slogan, setSlogan] = useState(''), [av, setAv] = useState('01'), [logo, setLogo] = useState('01');
  const lg = world().leagues.filter((l) => l.country === country && l.gender === gender).sort((a, b) => b.tier - a.tier)[0];
  const emblem = { shape, icon, pattern }, colors: [string, string] = [c1, c2];
  const start = () => {
    const nm = name.trim() || 'Yeni FK';
    const s = newSave({ lang: getLang(), username: P.username, guest: P.guest, email: P.email,
      club: { name: nm, short: shortOf(nm), country, leagueId: lg.id, gender, colors, emblem, stadiumName: stadium || `${nm} Arena`, slogan } }); s.avatar = av; s.avatarChanges = 0; s.club.logo = logo; s.logoChanges = 0;
    if (fromTeam) { s.settings = old.settings; s.clanCrest = old.clanCrest; } else { const u = JSON.parse(localStorage.getItem('fi-usernames') || '[]'); u.push(norm(P.username)); localStorage.setItem('fi-usernames', JSON.stringify(u)); }
    setSave(s); root('home');
  };
  const Pick = ({ v, set }: { v: string; set: (c: string) => void }) => <div className="row" style={{ flexWrap: 'wrap' }}>{PALETTE.map((c) => <button key={c} onClick={() => set(c)} style={{ width: 30, height: 30, borderRadius: 8, background: c, border: v === c ? '3px solid #fff' : '1px solid #0006' }} />)}</div>;
  return (
    <div className="content">
      {fromTeam && <button className="btn sec sm" onClick={() => root('home')}>‹ {t('club.createLater')}</button>}
      <h2 className="gold center">{t('club.create.title')}</h2>
      <div className="row" style={{ justifyContent: 'center', gap: 20 }}><Emblem club={{ colors, emblem, logo }} size={96} /><Jersey c1={c1} c2={c2} pattern={kp} size={96} /></div>
      <div className="card"><h3>{t('logo.title')}</h3><p className="sm mut">{t('avatar.firstFree')}</p>
        <div className="crestgrid">{TEAM_LOGOS.map(([id, nm]) => <button key={id} className={logo === id ? 'on' : ''} onClick={() => setLogo(id)}><img src={asset(`team-logos/${id}.png`)} alt={nm} /><small>{nm}</small></button>)}</div></div>
      <div className="card"><h3>{t('avatar.title')}</h3><p className="sm mut">{t('avatar.firstFree')}</p>
        <div className="crestgrid">{AVATARS.map(([id, nm]) => <button key={id} className={av === id ? 'on' : ''} onClick={() => setAv(id)}><img src={asset(`avatars/${id}.png`)} alt={nm} /><small>{nm}</small></button>)}</div></div>
      <div className="card">
        <label>{t('club.name')}</label><input value={name} onChange={(e) => setName(e.target.value)} maxLength={28} />
        <p className="sm mut">{t('club.sameNameInfo')}</p>
        <label>{t('club.country')}</label>
        <select value={country} onChange={(e) => setCountry(e.target.value)}>{COUNTRIES.map((c) => <option key={c.cc} value={c.cc}>{countryName(c.cc, getLang())}</option>)}</select>
        <label>{t('club.gender')}</label>
        <div className="seg"><button className={gender === 'M' ? 'on' : ''} onClick={() => setGender('M')}>{t('club.male')}</button><button className={gender === 'F' ? 'on' : ''} onClick={() => setGender('F')}>{t('club.female')}</button></div>
        <label>{t('club.league')}</label><div className="chip">{leagueName(lg, getLang())}</div>
        <label>{t('club.colors')} 1</label><Pick v={c1} set={setC1} /><label>{t('club.colors')} 2</label><Pick v={c2} set={setC2} />
        <label>{t('club.shape')}</label><div className="seg">{[0, 1, 2, 3, 4, 5].map((i) => <button key={i} className={shape === i ? 'on' : ''} onClick={() => setShape(i)}>{i + 1}</button>)}</div>
        <label>{t('club.icon')}</label><div className="seg">{Array.from({ length: 12 }, (_, i) => <button key={i} className={icon === i ? 'on' : ''} onClick={() => setIcon(i)}>{i + 1}</button>)}</div>
        <label>{t('club.pattern')}</label><div className="seg">{[0, 1, 2, 3, 4].map((i) => <button key={i} className={pattern === i ? 'on' : ''} onClick={() => setPattern(i)}>{i + 1}</button>)}</div>
        <label>{t('club.home')}</label><div className="seg">{[0, 1, 2, 3, 4].map((i) => <button key={i} className={kp === i ? 'on' : ''} onClick={() => setKp(i)}>{i + 1}</button>)}</div>
        <label>{t('club.stadium')}</label><input value={stadium} onChange={(e) => setStadium(e.target.value)} maxLength={30} />
        <label>{t('club.slogan')}</label><input value={slogan} onChange={(e) => setSlogan(e.target.value)} maxLength={40} />
      </div>
      <button className="btn full" onClick={start}>{t('club.start')}</button>
      <div style={{ height: 30 }} />
    </div>
  );
}
