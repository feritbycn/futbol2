import React, { useEffect, useState } from 'react';
import { COUNTRIES, buildWorld, countryName, leagueName, shortOf, Gender } from '@fi/shared';
import { t, LANGS, detectLanguage, setLang, getLang } from '../i18n';
import { useStore } from '../game/store';
import { newSave, world } from '../game/state';
import { Emblem, Jersey, Modal, asset, AVATARS, TEAM_LOGOS } from '../ui/common';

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
  const go = useStore((s) => s.go), [sel, setSel] = useState(detectLanguage()); const [open, setOpen] = useState(false);
  useEffect(() => { setLang(sel); }, [sel]); const cur = LANGS.find((l) => l.code === sel);
  return (
    <div className="content" style={{ paddingTop: 30 }}>
      <img className="logo" src={asset('branding/logo-512.webp')} alt="" />
      <h2 className="center gold">{t('lang.choose')}</h2>
      <p className="center mut sm">{t('lang.auto')}: {LANGS.find((l) => l.code === detectLanguage())?.name}</p>
      <div className="dd"><button className="dd-b" onClick={() => setOpen(!open)} aria-expanded={open}><span>{cur?.name}</span><i>{open ? '▴' : '▾'}</i></button>
        {open && <div className="dd-l">{LANGS.map((l) => <button key={l.code} className={sel === l.code ? 'on' : ''} onClick={() => { setSel(l.code); setOpen(false); }}>{l.name}{sel === l.code && ' ✓'}</button>)}</div>}</div>
      <button className="btn full" style={{ marginTop: 16 }} onClick={() => go('auth')}>{t('lang.continue')}</button>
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
    sv.rt = true; sv.avatar = '01'; sv.avatarChanges = 0; sv.pendingClub = true; taken.push(norm(name)); localStorage.setItem('fi-usernames', JSON.stringify(taken)); setSave(sv); root('home');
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
  const [stadium, setStadium] = useState(''), [slogan, setSlogan] = useState(''), [tag, setTag] = useState(''), [logo, setLogo] = useState('01');
  const lg = world().leagues.filter((l) => l.country === country && l.gender === gender).sort((a, b) => b.tier - a.tier)[0];
  const emblem = { shape, icon, pattern }, colors: [string, string] = [c1, c2];
  const start = () => {
    const nm = name.trim() || 'Yeni FK';
    const s = newSave({ lang: getLang(), username: P.username, guest: P.guest, email: P.email,
      club: { name: nm, short: (tag.length >= 2 ? tag : shortOf(nm)).toUpperCase().slice(0, 4), country, leagueId: lg.id, gender, colors, emblem, stadiumName: stadium || `${nm} Arena`, slogan } }); s.rt = true; s.club.logo = logo || undefined; s.logoChanges = 0;
    if (fromTeam) { s.settings = old.settings; s.clanCrest = old.clanCrest; } else { const u = JSON.parse(localStorage.getItem('fi-usernames') || '[]'); u.push(norm(P.username)); localStorage.setItem('fi-usernames', JSON.stringify(u)); }
    setSave(s); root('home');
  };
  const Pick = ({ v, set }: { v: string; set: (c: string) => void }) => <div className="row" style={{ flexWrap: 'wrap' }}>{PALETTE.map((c) => <button key={c} onClick={() => { set(c); setLogo(''); }} style={{ width: 30, height: 30, borderRadius: 8, background: c, border: v === c ? '3px solid #fff' : '1px solid #0006' }} />)}</div>;
  return (
    <div className="content">
      {fromTeam && <button className="btn sec sm" onClick={() => root('home')}>‹ {t('club.createLater')}</button>}
      <h2 className="gold center">{t('club.create.title')}</h2>
      <div className="row" style={{ justifyContent: 'center', gap: 20 }}><Emblem club={{ colors, emblem, logo: logo || undefined }} size={96} /><Jersey c1={c1} c2={c2} pattern={kp} size={96} /></div>
      <div className="card"><h3>{t('logo.title')}</h3>
        <div className="crestgrid"><button className={logo === '' ? 'on' : ''} onClick={() => setLogo('')} aria-label={t('club.design')}><Emblem club={{ colors, emblem }} size={52} /></button>{TEAM_LOGOS.map(([id, nm]) => <button key={id} className={logo === id ? 'on' : ''} onClick={() => setLogo(id)} aria-label={nm}><img src={asset(`team-logos/${id}.png`)} alt={nm} /></button>)}</div></div>
      <div className="card">
        <label>{t('club.name')}</label><input value={name} onChange={(e) => setName(e.target.value)} maxLength={28} />
        <label>{t('club.tag')}</label><input value={tag} onChange={(e) => setTag(e.target.value.toUpperCase().replace(/[^\p{L}\p{N}]/gu, '').slice(0, 3))} placeholder={shortOf(name.trim() || 'Yeni FK').slice(0, 3)} maxLength={3} style={{ textTransform: 'uppercase', letterSpacing: 3, width: 110 }} />
        <p className="sm mut">{t('club.tagInfo')}</p>
        <label>{t('club.country')}</label><CountryPicker value={country} onChange={setCountry} />
        <label>{t('club.gender')}</label>
        <div className="seg"><button className={gender === 'M' ? 'on' : ''} onClick={() => setGender('M')}>{t('club.male')}</button><button className={gender === 'F' ? 'on' : ''} onClick={() => setGender('F')}>{t('club.female')}</button></div>
        <label>{t('club.league')}</label><div className="chip">{leagueName(lg, getLang())}</div>
      </div>
      <div className="card"><h3>{t('club.design')}</h3><p className="sm mut">{t('club.designInfo')}</p>
        <label>{t('club.colors')} 1</label><Pick v={c1} set={setC1} /><label>{t('club.colors')} 2</label><Pick v={c2} set={setC2} />
        <label>{t('club.shape')}</label><div className="optrow">{[0, 1, 2, 3, 4, 5].map((i) => <button key={i} className={`opt ${shape === i ? 'on' : ''}`} onClick={() => { setShape(i); setLogo(''); }}><Emblem club={{ colors, emblem: { shape: i, icon, pattern } }} size={46} /></button>)}</div>
        <label>{t('club.icon')}</label><div className="optrow">{Array.from({ length: 12 }, (_, i) => <button key={i} className={`opt ${icon === i ? 'on' : ''}`} onClick={() => { setIcon(i); setLogo(''); }}><Emblem club={{ colors, emblem: { shape, icon: i, pattern } }} size={46} /></button>)}</div>
        <label>{t('club.pattern')}</label><div className="optrow">{[0, 1, 2, 3, 4].map((i) => <button key={i} className={`opt ${pattern === i ? 'on' : ''}`} onClick={() => { setPattern(i); setLogo(''); }}><Emblem club={{ colors, emblem: { shape, icon, pattern: i } }} size={46} /></button>)}</div>
        <label>{t('club.home')}</label><div className="optrow">{[0, 1, 2, 3, 4].map((i) => <button key={i} className={`opt ${kp === i ? 'on' : ''}`} onClick={() => setKp(i)}><Jersey c1={c1} c2={c2} pattern={i} size={50} /></button>)}</div>
      </div>
      <div className="card">
        <label>{t('club.stadium')}</label><input value={stadium} onChange={(e) => setStadium(e.target.value)} maxLength={30} />
        <label>{t('club.slogan')}</label><input value={slogan} onChange={(e) => setSlogan(e.target.value)} maxLength={40} />
      </div>
      <button className="btn full" onClick={start}>{t('club.start')}</button>
      <div style={{ height: 30 }} />
    </div>
  );
}
