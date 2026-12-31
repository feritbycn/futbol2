import { Emblem } from './common';
import { teamLogoPath } from '@fi/shared';
// V3.11 premium açılış: sol = global klan sıralaması, sağ = global menajer sıralaması. Panel içeriği DİNAMİKTİR (sunucu verisi/önbellek); isim/puan/sıra arka plan görseline gömülü değildir.
import { CalcPanel } from './CalcArt';
import React, { useEffect, useRef, useState } from 'react';
import { getLang } from '../i18n';
import { asset } from './card';
import { CLAN_CRESTS, AVATARS } from './common';
import { getSess, api } from '../game/online';
import { useStore } from '../game/store';
import * as R from '../game/splashRank';

const L = (tr: string, en: string) => (getLang() === 'tr' ? tr : en);
const crestId = (id?: string) => { const k = (id || '').replace(/^c/i, ''); return CLAN_CRESTS.some(([x]) => x === k) ? k : ''; };
const avatarId = (id?: string) => (id && (AVATARS.some(([x]) => x === id) || /^L:[A-Za-z0-9_-]{1,40}$/.test(id)) ? id : '');

/* ---------- küçük SVG parçaları (ağır görsel yok; hepsi vektör) ---------- */
const LAUREL = [0, 1, 2, 3, 4, 5, 6].map((i) => { const a = (18 + i * 24) * Math.PI / 180, deg = 18 + i * 24; return { x: 32 - 23 * Math.sin(a), y: 33 + 23 * Math.cos(a), r: 90 + deg + 18 }; });
const Laurel = () => <svg className="sp3-laurel" viewBox="0 0 64 64" aria-hidden>{LAUREL.map((l, i) => <g key={i} fill="currentColor"><ellipse cx={l.x} cy={l.y} rx="3.6" ry="8.4" transform={`rotate(${l.r} ${l.x} ${l.y})`} /><ellipse cx={64 - l.x} cy={l.y} rx="3.6" ry="8.4" transform={`rotate(${-l.r} ${64 - l.x} ${l.y})`} /></g>)}</svg>;
const Swords = () => <svg className="sp3-swords" viewBox="0 0 20 20" aria-hidden><path d="M3 3 L12 12 M17 3 L8 12 M5 15 L8 12 M15 15 L12 12 M3 17 L6 14 M17 17 L14 14" stroke="currentColor" strokeWidth="2" strokeLinecap="round" fill="none" /></svg>;
const Shield = () => <svg viewBox="0 0 40 46" className="sp3-shield" aria-hidden><defs><linearGradient id="shd" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#3b4f86" /><stop offset="1" stopColor="#141c3a" /></linearGradient></defs><path d="M20 2 L37 8 V24 C37 34 29 41 20 44 C11 41 3 34 3 24 V8 Z" fill="url(#shd)" stroke="#c9a24a" strokeWidth="2" /><path d="M20 12 l2.6 6 6.4.6-4.9 4.3 1.5 6.3-5.6-3.4-5.6 3.4 1.5-6.3-4.9-4.3 6.4-.6z" fill="#e8c76a" /></svg>;
const Person = () => <svg viewBox="0 0 40 40" className="sp3-shield" aria-hidden><circle cx="20" cy="20" r="18" fill="#1b1f45" stroke="#a78bfa" strokeWidth="2" /><circle cx="20" cy="15" r="6" fill="#c4b5fd" /><path d="M7 33 C9 25 15 23 20 23 C25 23 31 25 33 33 C29 37 25 38 20 38 C15 38 11 37 7 33Z" fill="#c4b5fd" /></svg>;
const HeadClan = () => <svg viewBox="0 0 64 64" className="sp3-hicon" aria-hidden><defs><linearGradient id="hc" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#35508f" /><stop offset="1" stopColor="#0f1a3d" /></linearGradient></defs><path d="M32 4 L56 12 V34 C56 47 45 57 32 61 C19 57 8 47 8 34 V12 Z" fill="url(#hc)" stroke="#e8c76a" strokeWidth="3" /><g fill="#f4d37a"><circle cx="32" cy="24" r="6" /><circle cx="21" cy="28" r="4.5" /><circle cx="43" cy="28" r="4.5" /><path d="M20 44 C20 36 26 33 32 33 C38 33 44 36 44 44 Z" /></g></svg>;
const HeadCup = () => <svg viewBox="0 0 64 64" className="sp3-hicon" aria-hidden><defs><linearGradient id="hcp" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#fff0a8" /><stop offset=".5" stopColor="#f4b400" /><stop offset="1" stopColor="#a96300" /></linearGradient></defs><path d="M18 8 H46 V26 C46 36 40 42 32 42 C24 42 18 36 18 26 Z" fill="url(#hcp)" stroke="#7a4a00" strokeWidth="2" /><path d="M18 12 H8 C8 24 12 30 20 31 M46 12 H56 C56 24 52 30 44 31" fill="none" stroke="#e0a100" strokeWidth="3.5" /><rect x="28" y="42" width="8" height="8" fill="#c98500" /><rect x="20" y="50" width="24" height="7" rx="2" fill="url(#hcp)" stroke="#7a4a00" strokeWidth="1.5" /><path d="M32 14 l2.4 5.2 5.6.6-4.2 3.7 1.2 5.5-5-2.9-5 2.9 1.2-5.5-4.2-3.7 5.6-.6z" fill="#fff6c8" /></svg>;

/* ---------- animasyon kıvılcımları: her biri kendi süre/gecikmesiyle (aynı ritimde değil) ---------- */
const SPARK: Record<string, [number, number, number, number][]> = { // [x%, y%, süre sn, gecikme sn]
  gold: [[8, 30, 3.1, 0], [24, 70, 4.3, 1.1], [47, 22, 3.7, 2.2], [66, 66, 4.9, .6], [82, 28, 3.3, 1.8], [93, 62, 4.1, 2.7]],
  silver: [[12, 40, 4.6, .3], [38, 24, 5.4, 1.7], [61, 68, 4.9, 2.6], [88, 34, 5.8, 1]],
  bronze: [[10, 78, 3.4, .2], [30, 82, 4.2, 1.4], [52, 80, 3.6, 2.3], [74, 84, 4.6, .8], [90, 76, 3.9, 1.9]],
};
const Sparks = ({ tier }: { tier: string }) => { const a = SPARK[tier]; if (!a) return null; return <>{a.map(([x, y, d, dl], i) => <i key={i} className="sp3-sp" style={{ left: `${x}%`, top: `${y}%`, animationDuration: `${d}s`, animationDelay: `${dl}s` }} />)}</>; };

function Logo({ kind, id, name, sim }: { kind: 'clan' | 'user'; id: string; name: string; sim?: string }) {
  const [bad, setBad] = React.useState(false), [tries, setTries] = React.useState(0); /* V4.3.159: hosting aynı anda çok görsel isteğini reddedebilir → 2 kez gecikmeli yeniden dene */ const fail = () => { if (tries < 2) window.setTimeout(() => setTries((x) => x + 1), 700 * (tries + 1)); else setBad(true); }; // dosya yoksa bozuk resim yerine baş harf / kalkan göster
  const ok = (id !== '' || !!sim) && !bad; const src0 = sim ? `./assets/ai-crests/${sim}.webp` : ok ? (kind === 'clan' ? asset(`clan-crests/${id}.png`) : id.startsWith('L:') ? asset(teamLogoPath(id.slice(2))) : asset(`avatars/${id}.png`)) : '';
  const src = tries && src0 ? `${src0}${src0.includes('?') ? '&' : '?'}r=${tries}` : src0;
  return <span className={`sp3-lg ${kind}`}>{ok ? <><img className="sp3-lgglow" src={src} alt="" aria-hidden loading="eager" decoding="async" /><img className="sp3-lgimg" src={src} alt="" loading="eager" decoding="async" onError={fail} /></> : kind === 'clan' ? <Shield /> : <span className="sp3-ini" aria-hidden>{(name || '?').trim().charAt(0).toUpperCase()}</span>}</span>;
}
function Delta({ d }: { d: number | null }) { const v = R.deltaView(d); if (!v) return null; return <span className={`sp3-d ${v.dir}`}>{v.dir === 'up' ? '▲' : v.dir === 'down' ? '▼' : ''}{v.text}</span>; }

function Row({ tier, rank, kind, logo, tag, name, score, delta, sim, labels, ct }: { ct?: number; labels?: boolean; tier: ReturnType<typeof R.tierOf>; rank: number; kind: 'clan' | 'user'; logo: string; tag: string; name: string; score: number; delta: number | null; sim?: string | null }) {
  const t = R.tagText(tag); const top = tier !== 'plain';
  return <li className={`sp3-row ${tier}`} data-rank={rank} data-tier={tier}>
    {top && <span className="sp3-ring" aria-hidden />}<span className="sp3-in">
      {top && <span className="sp3-aura" aria-hidden />}
      {top && <span className="sp3-shine" aria-hidden />}
      <Sparks tier={tier} />
      <span className="sp3-rk">{top && <Laurel />}<b>{rank}</b></span>
      <Logo kind={kind} id={logo} name={name} sim={sim || undefined} />
      <span className="sp3-tx"><span className="sp3-nm">{t && <em className={`sp3-tag${ct ? ` ctg ctg-${ct}` : ''}`}>{ct ? <span className="ctg-t">{t}</span> : t}</em>}<span className="sp3-nmt">{name}</span>{sim != null && labels && <i className="sp3-sim" title={L('Simülasyon katılımcısı', 'Simulated participant')}>{L('SİM', 'SIM')}</i>}</span>
        <span className="sp3-sc"><Swords /><b>{R.fmtScore(score)}</b><Delta d={delta} /></span></span>
    </span></li>;
}

function Panel({ side, children, head, sub, icon, foot }: { side: 'l' | 'r'; children: React.ReactNode; head: string; sub: string; icon: React.ReactNode; foot: React.ReactNode }) {
  return <section className={`sp3-panel ${side}`} aria-label={head}><div className="sp3-fr"><div className="sp3-head">{icon}<h2>{head}</h2><p>{sub}</p></div><ol className={`sp3-list${Array.isArray(children) && (children as any[]).length > 5 ? ' many' : ''}`}>{children}</ol>{foot}</div></section>;
}

function WeekLeft({ endsAt, at }: { endsAt?: number; at: number }) {
  const [now, setNow] = useState(() => Date.now()); const off = useRef(Date.now() - at); useEffect(() => { const i = setInterval(() => setNow(Date.now()), 30_000); return () => clearInterval(i); }, []);
  const c = R.countdown(endsAt, now - (Math.abs(off.current) < 3600_000 ? 0 : off.current)); if (!c) return null;
  return <div className="sp3-wk" aria-live="off">{L('Haftalık sıralama yenilenmesine', 'Weekly ranking resets in')}: <b>{c.d} {L('gün', 'd')} {c.h} {L('saat', 'h')} {c.m} {L('dk', 'm')}</b></div>;
}

/** V4.3.261: Online Arena bölümü — ilk 3, takım logosu, puan, lig, kendi sıram ve sıfırlamaya kalan süre. */
function ArenaPanel({ a, at }: { a: R.SplashArena; at: number }) {
  const [now, setNow] = useState(() => Date.now()); const off = useRef(Date.now() - at); useEffect(() => { const i = setInterval(() => setNow(Date.now()), 30_000); return () => clearInterval(i); }, []); const c = R.countdown(a.endAt, now - (Math.abs(off.current) < 3600_000 ? 0 : off.current)); const lg = (x: { lgTr: string; lgEn: string }) => L(x.lgTr, x.lgEn);
  return <section className="sp3-panel a" aria-label={L('ONLINE ARENA SIRALAMASI', 'ONLINE ARENA RANKING')}><div className="sp3-fr"><div className="sp3-head"><img className="sp3-hicon" src="./assets/arena/01_online_arena.png" alt="" /><h2>{L('ONLINE ARENA SIRALAMASI', 'ONLINE ARENA RANKING')}</h2></div>
    <ol className="sp3-list">{a.rows.length ? a.rows.map((r) => <li key={r.uid || r.rank} className={`sp3-row ${R.tierOf(r.rank)}`} data-rank={r.rank}><span className="sp3-ring" aria-hidden /><span className="sp3-in"><span className="sp3-aura" aria-hidden /><span className="sp3-shine" aria-hidden /><span className="sp3-rk"><Laurel /><b>{r.rank}</b></span><span className="sp3-aem">{r.cr ? <Emblem club={r.cr} size={24} /> : r.logo ? <img src={`./assets/ai-crests/${r.logo}.webp`} alt="" width={24} height={24} /> : <span className="sp3-ini" aria-hidden>{(r.name || '?').trim().charAt(0).toUpperCase()}</span>}</span><span className="sp3-tx"><span className="sp3-nm"><span className="sp3-nmt">{r.name}</span></span><span className="sp3-sc"><b>{R.fmtScore(r.pts)}</b> {L('puan', 'pts')}<em className={`sp3-alg l-${r.league}`}>{lg(r)}</em></span></span></span></li>) : <li className="sp3-empty">{L('Bu hafta ilk dereceli maçı sen oyna!', 'Play the first ranked match of the week!')}</li>}</ol>
    <div className="sp3-ame">{a.me ? <><span>{L('Senin Sıran', 'Your Rank')}: <b>{a.me.rank ? `#${a.me.rank} · ${R.fmtScore(a.me.pts)} ${L('puan', 'pts')}` : L('henüz yok', 'none yet')}</b></span><em className={`sp3-alg l-${a.me.league}`}>{lg(a.me)}</em></> : <span>{L('Arenaya girmek için oturum aç', 'Sign in to enter the arena')}</span>}</div>{c && <div className="sp3-awk">{L('Sıfırlanmaya', 'Resets in')}: <b>{c.d} {L('gün', 'd')} {c.h} {L('saat', 'h')} {c.m} {L('dk', 'm')}</b></div>}
  </div></section>;
}

export function SplashRank() {
  const [st, setSt] = useState<R.SplashState>(() => R.initialState()); const [tried, setTried] = useState(false); const [alt, setAlt] = useState(0);
  const [lay, setLay] = useState(() => R.layoutFor(innerWidth, innerHeight)); const root = useRef<HTMLDivElement>(null);
  const save = useStore((s) => s.save); const q = save?.settings?.quality; const fx = q === 'low' ? 'low' : q === 'medium' ? 'normal' : 'high';
  useEffect(() => { // sıralamayı arka planda al; açılışı BEKLETMEZ
    let dead = false; void R.fetchFresh().then((d) => { if (dead) return; setTried(true); if (d) setSt({ data: d, stale: false, staleAt: null }); });
    return () => { dead = true; };
  }, []);
  useEffect(() => { // profil resmi sunucuda yoksa/farklıysa bir kez senkronla (yalnız oturum açıksa; sıralama puanını etkilemez)
    const s = getSess(); const av = save?.club?.logo ? `L:${save.club.logo}` : undefined; const srv = st.data?.me?.user.avatar; if (!s || !av || srv === undefined || srv === av || st.stale) return;
    void api('POST', '/api/me/avatar', { avatar: av });
  }, [st.data, st.stale, save?.club?.logo]);
  useEffect(() => { const f = () => setLay(R.layoutFor(innerWidth, innerHeight)); addEventListener('resize', f); return () => removeEventListener('resize', f); }, []);
  useEffect(() => { // arka plana geçince animasyonları durdur; dönünce sürdür
    const f = () => root.current?.classList.toggle('paused', document.hidden); document.addEventListener('visibilitychange', f); return () => document.removeEventListener('visibilitychange', f);
  }, []);
  useEffect(() => { if (lay !== 'alt') return; const t = setInterval(() => setAlt((x) => 1 - x), 1800); return () => clearInterval(t); }, [lay]);

  const d = st.data; const sess = getSess(); const me = d?.me;
  const staleTxt = st.stale ? R.staleLabel(st.staleAt, getLang()) : '';
  const empty = (tried || !!d) && (!d || d.clans.length === 0);
  const clanFoot = me?.clan ? <div className="sp3-me"><Logo kind="clan" id={crestId(me.clan.crest)} name={me.clan.name} /><span className="sp3-met"><span>{L('Senin Klanın', 'Your Clan')}: <b>{R.tagText(me.clan.tag)} {me.clan.name}</b></span><span className="sp3-mer">{me.clan.rank ? <><b>#{me.clan.rank}</b>{me.clan.score != null && <> · {me.clan.score} {L('puan', 'pts')}</>}</> : d?.calc ? L('Puanlar hesaplanıyor', 'Calculating points') : L('Sıralamada henüz yok', 'Not ranked yet')}<Delta d={me.clan.delta} /></span></span></div>
    : <div className="sp3-me plain"><span className="sp3-met"><span>{L('Henüz bir klana katılmadın', "You haven't joined a clan yet")}</span></span></div>;
  const userFoot = me ? <div className="sp3-me u">{save?.club ? <span className="sp3-ownem"><Emblem club={save.club} size={26} /></span> : <Logo kind="user" id={avatarId(me.user.avatar)} name={me.user.name || '?'} />}<span className="sp3-met"><span>{L('Senin Sıralaman', 'Your Rank')}: <b>{save?.club?.name || me.user.name || ''}</b></span><span className="sp3-mer">{me.user.rank ? <><b>#{me.user.rank}</b>{me.user.score != null && <> · {me.user.score} {L('puan', 'pts')}</>}<Delta d={me.user.delta} /></> : d?.calc ? L('Puanlar hesaplanıyor', 'Calculating points') : L('Sıralamada henüz yoksun', 'Not ranked yet')}</span></span></div>
    : <div className="sp3-me u plain"><span className="sp3-met"><span>{sess ? L('Sıralama bilgin alınamadı', 'Your rank is unavailable') : L('Sıralamaya girmek için çevrimiçi giriş yap', 'Sign in online to enter the rankings')}</span></span></div>;
  const emptyMsg = <li className="sp3-empty">{tried && !d ? L('Sıralama verisi alınamadı. İnternet bağlantısı gelince burada görünecek.', 'Rankings could not be loaded. They will appear once you are online.') : L('Henüz sıralama kaydı yok.', 'No ranking records yet.')}</li>;
  return <div ref={root} className={`sp3-rank fx-${fx} lay-${lay} alt-${alt}${d?.arena ? ' duo' : ''}`} data-lay={lay} data-fx={fx}>
    <Panel side="l" head={L('KLAN SIRALAMASI', 'CLAN RANKING')} sub={L('HAFTALIK EN GÜÇLÜ KLANLAR', 'WEEKLY STRONGEST CLANS')} icon={<HeadClan />} foot={<>{staleTxt && <div className="sp3-stale">{staleTxt}</div>}{!d?.calc && d?.weekEndsAt && <WeekLeft endsAt={d.weekEndsAt} at={d.at} />}{clanFoot}</>}>
      {d?.calc ? <li className="sp3-calc"><CalcPanel scope="clan" /></li> : d && d.clans.length > 0 ? d.clans.map((c) => <Row ct={c.rank <= 3 ? c.rank : undefined} labels={!!d?.aiLabels} key={c.id || c.rank} tier={R.tierOf(c.rank)} rank={c.rank} kind="clan" logo={crestId(c.crest)} tag={c.tag} name={c.name} score={c.score} delta={c.delta} sim={c.sim ? (c.logo || '') : null} />) : empty || tried ? emptyMsg : <li className="sp3-empty sp3-skel">{L('Sıralama yükleniyor…', 'Loading rankings…')}</li>}
    </Panel>
    <Panel side="r" head={L('BİREYSEL SIRALAMA', 'INDIVIDUAL RANKING')} sub={L('HAFTANIN EN İYİ MENAJERLERİ', "THIS WEEK'S BEST MANAGERS")} icon={<HeadCup />} foot={<>{staleTxt && <div className="sp3-stale">{staleTxt}</div>}{userFoot}</>}>
      {d?.calc ? <li className="sp3-calc"><CalcPanel scope="user" /></li> : d && d.users.length > 0 ? (d.arena ? d.users.slice(0, 5) : d.users).map((u) => <Row ct={u.clanId ? d.clans.find((c) => c.id === u.clanId && c.rank <= 3)?.rank : undefined} labels={!!d?.aiLabels} key={u.id || u.rank} tier={R.tierOf(u.rank)} rank={u.rank} kind="user" logo={avatarId(u.avatar)} tag={u.tag} name={u.name} score={u.score} delta={u.delta} sim={u.sim ? (u.logo || '') : null} />) : empty || tried ? emptyMsg : <li className="sp3-empty sp3-skel">{L('Sıralama yükleniyor…', 'Loading rankings…')}</li>}
    </Panel>
    {d?.arena && <ArenaPanel a={d.arena} at={d.at} />}
  </div>;
}

/** Orta bölüm altı: ipucu döngüsü (yalnız metin; açılış bitince bileşen kalkar ve zamanlayıcı temizlenir). */
export function SplashTips() {
  const tips = getLang() === 'tr' ? R.TIPS_TR : R.TIPS_EN; const [i, setI] = useState(0);
  useEffect(() => { const t = setInterval(() => setI((x) => (x + 1) % tips.length), 2300); return () => clearInterval(t); }, [tips.length]);
  return <div className="sp3-tip" aria-live="off"><span key={i}>{tips[i]}</span></div>;
}
