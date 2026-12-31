// 40/64 global sıralamalar: yalnız sunucu verisi (klan ve menajer/takım), kategori/dönem değiştirme, sayfalama, kendi sıram. Altın/gümüş/bronz çerçeve yalnız sportif tablodan.
import { Flag } from '../ui/Flag';
import { setSubPage } from '../game/friendsLive';
import { ClanSearchBar } from './clanCenter';
import { RoleTag } from '../ui/RoleTag';
import { CalcPanel } from '../ui/CalcArt';
import React, { useCallback, useEffect, useState } from 'react';
import { getLang, t } from '../i18n';
import { Rank as ArenaRank } from './arena';
import { NeedNet } from './arenaUi';
import { api, getSess } from '../game/online';
import { Page } from './main';
import { useStore } from '../game/store';
import { SponsorStrip } from '../ui/SponsorStrip';
import { FxName, FxTag } from '../ui/FxName';
import { Emblem, Crest } from '../ui/common';
import { onIconErr } from '../ui/balIcons';

const L = (tr: string, en: string) => (getLang() === 'tr' ? tr : en);
const fmt = (n: number) => n.toLocaleString('tr-TR');
const pad = (n: number) => String(n).padStart(2, '0');
/** V4.0.8 Aşama 53: kalan süre biçimi — >1 gün: GG:SS:DD, <1 gün: SS:DD, <1 saat: DD:SS. */
export function countdownText(ms: number): string { const s = Math.max(0, Math.floor(ms / 1000)); const d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60), sc = s % 60; if (d >= 1) return `${pad(d)} ${L('Gün', 'Days')} : ${pad(h)} ${L('Saat', 'Hours')} : ${pad(m)} ${L('Dakika', 'Min')}`; if (h >= 1) return `${pad(h)} ${L('Saat', 'Hours')} : ${pad(m)} ${L('Dakika', 'Min')}`; return `${pad(m)} ${L('Dakika', 'Min')} : ${pad(sc)} ${L('Saniye', 'Sec')}`; }
/** V4.0.7 Aşama 8: sade haftalık sıralama — yalnız iki sekme (Bireysel / Klan), haftalık puan; kategori/dönem/kapsam düğmesi yok. */
/** Aşama 63: ödül sırası GERÇEK oyuncular arasındadır; genel rekabet görünümü simülasyon rakipleri de içerir. */
const GenLine = (d: any, me: any) => (d.aiCount > 0 && d.aiLabels && me.rank ? <small className="sm" style={{ display: 'block', marginTop: 2 }}><span className="mut">{L('Gerçek oyuncular arasındaki sıran', 'Rank among real players')}:</span> <b style={{ color: '#EAC34E' }}>{me.rank}</b><br /><span className="mut">{L('Genel rekabet görünümündeki sıran', 'Rank in the general competition view')}:</span> <b>{me.generalRank ?? '—'}</b></small> : null);
function MyRank({ d, scope, remain, lw }: { d: any; scope: 'clan' | 'user'; remain: number | null; lw?: any }) {
  /* V4.3.168: tek ince yatay panel (≈65–80dp): solda arma/ad/güncel sıra+puan, sağda geçen hafta, altta küçük kalan süre. Hesaplama döneminde süre gösterilmez. */
  const s = useStore((x) => x.save); const me = d.me || {}; const calc = !!d.calculating; const isClan = scope === 'clan';
  const nm = isClan ? me.name : (s?.club.name || me.name); const has = !!me.rank;
  const lastTxt = lw?.me?.rank ? <b>#{lw.me.rank} · {fmt(lw.me.score)} {L('puan', 'pts')}</b> : <b className="mut">—</b>;
  return <div className="rkp" aria-label={L('Performansım', 'My performance')}>
    <div className="rkp-l">{isClan ? (has ? <Crest id={me.crest || s?.clan?.crest} size={34} /> : null) : s ? <Emblem club={s.club} size={34} /> : null}<span className="sp"><b>{nm || (isClan ? (s?.clan ? L('Klanım', 'My clan') : L('Klana katılmadın', 'No clan')) : '—')}</b><small>{has && !calc ? `${L('Bu hafta', 'This week')}: #${me.rank} · ${fmt(me.score)} ${L('puan', 'pts')}` : calc ? L('Puanlar hesaplanıyor', 'Calculating') : L('Henüz sıralamada değilsin', 'Not ranked yet')}</small></span></div>
    <div className="rkp-r"><small>{L('Geçen hafta', 'Last week')}</small>{lastTxt}{!calc && remain != null && <span className="rkp-t">{countdownText(remain)}</span>}</div></div>;
}
const MED = ['#f6c647', '#cfd6e4', '#cd8b4a'];
/** Sütun yerleşimi: her sayfa/blok 30 sıra; sol sütun 1–15, sağ sütun 16–30. Satır içeriği değişmez. */
export const COL = 15;
export const blocks = <T,>(rows: T[]): T[][] => Array.from({ length: Math.ceil(rows.length / (COL * 2)) }, (_, i) => rows.slice(i * COL * 2, (i + 1) * COL * 2));
export const colRows = (g: unknown[]) => ({ '--gr': Math.min(COL, g.length) }) as React.CSSProperties;
const PEND = () => ` ${L('Biten haftanın sonuçları, puan hesaplaması tamamlanınca burada görünecek.', 'Results of the week that just ended appear here once points are calculated.')}`;
function LastWeekClans({ lw, scope = 'clan' }: { lw: any; scope?: 'clan' | 'user' }) {
  if (!lw) return <div className="card center mut">{L('Yükleniyor…', 'Loading…')}</div>;
  if (!lw.rows.length) return <div className="card sm mut">{L('Geçen hafta için kesinleşmiş sıralama yok.', 'No final ranking for last week.')}{lw.pending ? PEND() : ''}</div>;
  return <><div className="rkp" aria-label={L('Geçen hafta sonuçları', 'Last week results')}><div className="rkp-l"><span className="sp"><b>{L('Geçen hafta (kesinleşti)', 'Last week (final)')}</b><small>{lw.me?.rank ? `${L('Sıran', 'Your rank')}: #${lw.me.rank} · ${fmt(lw.me.score)} ${L('puan', 'pts')}` : L('Geçen hafta sıralamada değildin', 'Not ranked last week')}</small></span></div><div className="rkp-r"><small>{L('Kesinleşme', 'Finalized')}</small><b>{lw.closedAt ? new Date(lw.closedAt).toLocaleString('tr-TR') : ''}</b></div></div>
    {blocks<any>(lw.rows).map((g, gi) => <div className="grk-list" key={gi} style={colRows(g)}>{g.map((r: any) => <div key={r.id} className={`grk-row${lw.me?.id === r.id ? ' me' : ''}${r.rank <= 3 ? ` rkfx rk${r.rank}` : ''}`}><b className="grk-n" style={r.rank <= 3 ? { color: MED[r.rank - 1] } : undefined}>{r.rank}</b>
      <span className="grk-ic">{scope === 'user' ? <span className="grk-av">{String(r.name || '?').slice(0, 1).toUpperCase()}</span> : String(r.crest || '').startsWith('ai:') ? <img src={`./assets/ai-crests/${String(r.crest).slice(3)}.webp`} alt="" width={28} height={28} loading="lazy" style={{ objectFit: 'contain' }} /> : <Crest id={r.crest} size={28} />}</span>
      <span className="grk-nm"><b>{r.name}{scope === 'user' && <> <Flag uid={r.id} w={16} /></>}</b><small className="mut">{r.tag ? `[${r.tag}]` : ''}{r.rank <= 3 ? ` ${['Geçen haftanın 1.’si', 'Geçen haftanın 2.’si', 'Geçen haftanın 3.’sü'][r.rank - 1]}` : ''}</small></span><b className="gold grk-v">{fmt(r.score)}</b></div>)}</div>)}
    {lw.pending && <p className="sm gold">{PEND().trim()}</p>}
    <p className="sm mut">{L('Bu sonuçlar sunucuda arşivlenmiştir; yeni haftanın puanlarından etkilenmez.', 'These results are archived server-side and unaffected by the new week.')}</p></>;
}
export function GlobalRankScreen() {
  const q = ''; const pr: any = useStore((x) => x.params); const [scope, setScope] = useState<'clan' | 'user'>(pr?.scope === 'clan' ? 'clan' : 'user'); const [ar, setAr] = useState(pr?.scope === 'arena'); const [page, setPage] = useState(1); const [d, setD] = useState<any>(null); const [err, setErr] = useState(''); const [wk, setWk] = useState<{ endsAt: number; serverNow: number; at: number } | null>(null); const [tick, setTick] = useState(0); const [sub, setSub] = useState<'cur' | 'last'>('cur'); const [lw, setLw] = useState<any>(null);
  useEffect(() => { api('GET', '/api/rank/week').then((r) => { if (r.ok) setWk({ endsAt: (r.data as any).endsAt, serverNow: (r.data as any).serverNow, at: Date.now() }); }); }, []);
  useEffect(() => { const i = setInterval(() => setTick((x) => x + 1), 1000); return () => clearInterval(i); }, []);
  const seq = React.useRef(0);
  const load = useCallback(async () => { const my = ++seq.current; setErr(''); const r: any = await Promise.race([api('GET', `/api/rank/global?scope=${scope}&cat=sport&period=wk&filter=global&page=${page}&size=${COL * 2}&q=${encodeURIComponent(q.trim())}`), new Promise((res) => setTimeout(() => res({ ok: false, data: { error: 'timeout' } }), 20000))]); if (my !== seq.current) return; /* eski istek yeni sekmenin listesini ezmesin */ if (r.ok) { setD(r.data); setErr(''); } else setErr((r.data as any)?.error === 'no_server' ? L('Çevrimiçi hesap gerekli', 'Online account required') : L('Yüklenemedi', 'Failed to load')); }, [scope, page, q]);
  useEffect(() => { load(); }, [load]); void tick;
  const calcOn = !!d?.calculating;
  useEffect(() => { setLw(null); }, [scope]); useEffect(() => { setSubPage('globalRank', ar ? 'arena' : scope); }, [ar, scope]);
  useEffect(() => { let off = false; void api('GET', `/api/rank/lastweek?scope=${scope}`).then((r: any) => { if (!off && r.ok) setLw(r.data); }); return () => { off = true; }; }, [scope, calcOn]);
  /* hesaplama sürerken dakikada bir yoklanır; bitince iki sekme de kendiliğinden yenilenir */ useEffect(() => { if (!calcOn) return; const i = setInterval(() => void load(), 60_000); return () => clearInterval(i); }, [calcOn, load]);
  const remain = wk ? wk.endsAt - (wk.serverNow + (Date.now() - wk.at)) : null; // sunucu saatine bağlı kalan süre
  const subTabs = ar ? undefined : <div className="seg grk-sub" role="tablist" aria-label={L('Sıralama dönemi', 'Ranking period')}>{([['cur', L('Bu Hafta', 'This week')], ['last', L('Geçen Hafta', 'Last week')]] as const).map(([k, lb]) => <button key={k} role="tab" aria-selected={sub === k} className={sub === k ? 'on' : ''} onClick={() => setSub(k)}>{lb}</button>)}</div>;
  return <Page title={L('Haftalık Sıralama', 'Weekly Ranking')} back right={subTabs}>
    <div className="seg" style={{ marginBottom: 5 }} role="tablist">{(['user', 'clan'] as const).map((s) => <button key={s} role="tab" aria-selected={!ar && scope === s} className={!ar && scope === s ? 'on' : ''} style={{ minHeight: 34, fontSize: 13 }} onClick={() => { setAr(false); if (s === scope) return; setScope(s); setPage(1); setD(null); }}>{s === 'clan' ? L('Klanlar', 'Clans') : L('Bireysel', 'Individual')}</button>)}<button role="tab" aria-selected={ar} className={ar ? 'on' : ''} style={{ minHeight: 34, fontSize: 13 }} onClick={() => setAr(true)}>{t('arena.title')}</button></div>
    {ar ? <div className="aro span2" data-testid="rank-arena">{getSess() ? <ArenaRank /> : <NeedNet />}</div> : <>
    {scope === 'clan' && <ClanSearchBar />}
    <div className="grk-all">{sub === 'last' ? <LastWeekClans lw={lw} scope={scope} /> : <>
    <SponsorStrip slot={scope === 'clan' ? 'weeklyRankClan' : 'weeklyRankUser'} compact />
    {d && <MyRank d={d} scope={scope} remain={remain} lw={lw} />}
    {!d && !err && <div className="card center mut">{L('Sıralama yükleniyor…', 'Loading ranking…')}</div>}
    {err && <div className="card center mut">{err} <button className="btn sm" style={{ marginLeft: 8, minHeight: 36 }} onClick={() => void load()}>{L('Tekrar dene', 'Retry')}</button></div>}
    {d?.calculating && <CalcPanel scope={scope} />}
    {d && !d.calculating && <>{blocks<any>(d.rows).map((g, gi) => <div className="grk-list" key={gi} style={colRows(g)}>{g.map((r: any) => <div key={r.id} className={`grk-row${d.me.id === r.id ? ' me' : ''}${r.rank <= 3 ? ` rkfx rk${r.rank}` : ''}`}><b className="grk-n" style={r.rank <= 3 ? { color: ['#f6c647', '#cfd6e4', '#cd8b4a'][r.rank - 1] } : undefined} title={r.rank <= 3 ? L('Haftanın ilk üçü', 'Top 3 this week') : undefined}>{r.rank}{r.rank <= 3 ? <i className="grk-dot" aria-hidden style={{ display: 'inline-block', width: 6, height: 6, borderRadius: 3, marginLeft: 3, background: ['#f6c647', '#cfd6e4', '#cd8b4a'][r.rank - 1] }} /> : null}</b>
        {r.sim ? <><span className="grk-ic"><img src={`./assets/ai-crests/${r.logo}.webp`} alt="" width={30} height={30} loading="lazy" onError={onIconErr} style={{ objectFit: 'contain' }} /></span><span className="grk-nm"><span className="nmf"><FxName kind={scope} id={r.id}><b>{r.name}</b></FxName>{scope === 'user' && <Flag uid={r.id} w={16} />}</span><small className="mut">{scope === 'user' ? `${r.clubName || ''} • ` : <><span className="grk-tag"><FxTag id={r.id} tag={r.tag} /></span> {L('Sv', 'Lv')} {r.lvl ?? 1} • </>}{d.aiLabels ? <span title={L('Simülasyon rakibi: gerçek oyuncu değildir', 'Simulation rival: not a real player')}>{scope === 'user' ? L('AI rakip', 'AI rival') : L('AI klanı', 'AI clan')}</span> : (scope === 'user' ? L('Menajer', 'Manager') : L('Klan', 'Clan'))}</small></span></> : scope === 'user' ? <><span className="grk-ic">{r.club ? <Emblem club={r.club} size={28} /> : null}</span><span className="grk-nm"><span className="nmf"><FxName kind="user" id={r.id}><b>{r.name}</b></FxName><Flag uid={r.id} w={16} /></span>{r.pid && <small className="mut" style={{ fontSize: 10 }}>{r.pid}</small>}<small className="mut">{L('Sv', 'Lv')} {r.lvl ?? 1}{r.clan ? <> · <FxTag id={r.clan.id} tag={r.clan.tag} /> <FxName kind="clan" id={r.clan.id} icon={false}>{r.clan.name}</FxName></> : null}</small></span></>
          : <><span className="grk-ic"><Crest id={r.crest} size={28} /></span><span className="grk-nm"><FxName kind="clan" id={r.id}><b>{r.name}</b></FxName><small className="mut"><span className="grk-tag"><FxTag id={r.id} tag={r.tag} /></span> {L('Sv', 'Lv')} {r.lvl ?? 1}</small></span></>}
        <b className="gold grk-v">{fmt(r.score)}</b></div>)}</div>)}
      <p className="sm mut">{L('Sıralamada yapay zekâ klanları ve menajerleri bulunabilir. Klan puanı yalnız tamamlanan klan savaşları ve üyelerin resmî maçlarından gelir. Elmas ödülleri yalnız gerçek oyunculara verilir.', 'AI clans and managers may appear. Clan points come only from completed wars and members’ official matches. Diamond rewards go to real players only.')}</p>
      {d.rows.length === 0 && <div className="card sm mut">{L('Bu hafta henüz puan yok.', 'No points yet this week.')}</div>}
      <div className="card row2" style={{ justifyContent: 'center', gap: 12 }}><button className="btn sm sec" style={{ minHeight: 44 }} disabled={page <= 1} onClick={() => setPage(page - 1)}>‹</button><span className="sm">{page}/{Math.max(1, Math.ceil(d.total / d.size))}</span><button className="btn sm sec" style={{ minHeight: 44 }} disabled={page * d.size >= d.total} onClick={() => setPage(page + 1)}>›</button></div>
      <p className="sm mut">{L('Haftalık puan yalnız sunucuda doğrulanan maç/görev/turnuva olaylarından gelir. Satın alma, yönetici bakiye değişimi ve test ilerlemesi puan vermez. Eşitlikte galibiyet, sonra kayıt sırası.', 'Weekly points come only from server-verified match/task/tournament events. Purchases, admin balance changes and test progress give no points. Ties: wins, then id.')}</p></>}
    </>}</div></>}
  </Page>;
}
