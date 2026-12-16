// 40/64 global sıralamalar: yalnız sunucu verisi (klan ve menajer/takım), kategori/dönem değiştirme, sayfalama, kendi sıram. Altın/gümüş/bronz çerçeve yalnız sportif tablodan.
import { RoleTag } from '../ui/RoleTag';
import React, { useCallback, useEffect, useState } from 'react';
import { getLang } from '../i18n';
import { api } from '../game/online';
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
function MyRank({ d, scope, remain }: { d: any; scope: 'clan' | 'user'; remain: number | null }) {
  const s = useStore((x) => x.save); void remain; const me = d.me || {};
  if (scope === 'clan') return <div className="card" style={{ marginBottom: 6 }}><small className="mut">{L('Klanın', 'Your clan')}</small>{me.rank ? <div className="row" style={{ gap: 10, alignItems: 'center' }}><b style={{ fontSize: 28 }}>#{me.rank}</b><span className="sp"><b>{me.name}</b><small className="mut" style={{ display: 'block' }}>{L('Haftalık puan', 'Weekly points')}: {fmt(me.score)}</small>{GenLine(d, me)}</span></div> : <div className="sm mut">{s?.clan ? L('Klanın bu hafta sıralamaya girmedi.', 'Your clan has not entered the ranking yet.') : L('Henüz bir klana katılmadın.', 'You have not joined a clan yet.')}</div>}</div>;
  return <div className="card" style={{ marginBottom: 6 }}><small className="mut">{L('BU HAFTAKİ SIRAN', 'YOUR RANK THIS WEEK')}</small>{me.rank ? <div className="row" style={{ gap: 10, alignItems: 'center' }}><b style={{ fontSize: 30, color: '#EAC34E' }}>#{me.rank}</b>{s && <Emblem club={s.club} size={34} />}<span className="sp"><b>{s?.club.name || me.name} – Lv.{s?.managerLevel ?? 1}</b><small className="mut" style={{ display: 'block' }}>{L('Haftalık puan', 'Weekly points')}: {fmt(me.score)}{me.gap != null && me.gap > 0 ? ` · ${L('üst sıraya', 'to next')} ${fmt(me.gap)}` : ''}</small>{GenLine(d, me)}</span></div> : <div className="sm mut">{L('Sıralamaya henüz girmedin.', 'You have not entered the ranking yet.')}</div>}</div>;
}
export function GlobalRankScreen() {
  const q = ''; const [scope, setScope] = useState<'clan' | 'user'>('user'); const [page, setPage] = useState(1); const [d, setD] = useState<any>(null); const [err, setErr] = useState(''); const [wk, setWk] = useState<{ endsAt: number; serverNow: number; at: number } | null>(null); const [tick, setTick] = useState(0);
  useEffect(() => { api('GET', '/api/rank/week').then((r) => { if (r.ok) setWk({ endsAt: (r.data as any).endsAt, serverNow: (r.data as any).serverNow, at: Date.now() }); }); }, []);
  useEffect(() => { const i = setInterval(() => setTick((x) => x + 1), 1000); return () => clearInterval(i); }, []);
  const seq = React.useRef(0);
  const load = useCallback(async () => { const my = ++seq.current; setErr(''); const r: any = await Promise.race([api('GET', `/api/rank/global?scope=${scope}&cat=sport&period=wk&filter=global&page=${page}&size=20&q=${encodeURIComponent(q.trim())}`), new Promise((res) => setTimeout(() => res({ ok: false, data: { error: 'timeout' } }), 20000))]); if (my !== seq.current) return; /* eski istek yeni sekmenin listesini ezmesin */ if (r.ok) { setD(r.data); setErr(''); } else setErr((r.data as any)?.error === 'no_server' ? L('Çevrimiçi hesap gerekli', 'Online account required') : L('Yüklenemedi', 'Failed to load')); }, [scope, page, q]);
  useEffect(() => { load(); }, [load]); void tick;
  const remain = wk ? wk.endsAt - (wk.serverNow + (Date.now() - wk.at)) : null; // sunucu saatine bağlı kalan süre
  return <Page title={L('Haftalık Sıralama', 'Weekly Ranking')} back>
    <div className="seg" style={{ marginBottom: 8 }} role="tablist">{(['user', 'clan'] as const).map((s) => <button key={s} role="tab" aria-selected={scope === s} className={scope === s ? 'on' : ''} style={{ minHeight: 44 }} onClick={() => { if (s === scope) return; setScope(s); setPage(1); setD(null); }}>{s === 'clan' ? L('Klanlar', 'Clans') : L('Bireysel', 'Individual')}</button>)}</div>
    <div className="card" role="timer" style={{ padding: '6px 10px', marginBottom: 6 }}><small className="mut" style={{ display: 'block' }}>{L('Sıralamanın yenilenmesine kalan süre', 'Time until the ranking refreshes')}</small><b className="gold" style={{ fontVariantNumeric: 'tabular-nums' }}>{remain != null ? countdownText(remain) : '—'}</b></div>
    <SponsorStrip slot={scope === 'clan' ? 'weeklyRankClan' : 'weeklyRankUser'} compact />
    {d && <MyRank d={d} scope={scope} remain={remain} />}
    {!d && !err && <div className="card center mut">{L('Sıralama yükleniyor…', 'Loading ranking…')}</div>}
    {err && <div className="card center mut">{err} <button className="btn sm" style={{ marginLeft: 8, minHeight: 36 }} onClick={() => void load()}>{L('Tekrar dene', 'Retry')}</button></div>}
    {d && <>{d.rows.map((r: any) => <div key={r.id} className={`grk-row${d.me.id === r.id ? ' me' : ''}${r.rank <= 3 ? ` rkfx rk${r.rank}` : ''}`}><b className="grk-n" style={r.rank <= 3 ? { color: ['#f6c647', '#cfd6e4', '#cd8b4a'][r.rank - 1] } : undefined} title={r.rank <= 3 ? L('Haftanın ilk üçü', 'Top 3 this week') : undefined}>{r.rank}{r.rank <= 3 ? <i className="grk-dot" aria-hidden style={{ display: 'inline-block', width: 6, height: 6, borderRadius: 3, marginLeft: 3, background: ['#f6c647', '#cfd6e4', '#cd8b4a'][r.rank - 1] }} /> : null}</b>
        {r.sim ? <><span className="grk-ic"><img src={`./assets/ai-crests/${r.logo}.webp`} alt="" width={30} height={30} loading="lazy" onError={onIconErr} style={{ objectFit: 'contain' }} /></span><span className="grk-nm"><FxName kind={scope} id={r.id}><b>{r.name}</b></FxName><small className="mut">{scope === 'user' ? `${r.clubName || ''} • ` : <><span className="grk-tag"><FxTag id={r.id} tag={r.tag} /></span> {L('Sv', 'Lv')} {r.lvl ?? 1}{r.members != null ? <> · {r.members} {L('üye', 'members')}</> : null} • </>}{d.aiLabels ? <span title={L('Simülasyon rakibi: gerçek oyuncu değildir', 'Simulation rival: not a real player')}>{scope === 'user' ? L('AI rakip', 'AI rival') : L('AI klanı', 'AI clan')}</span> : (scope === 'user' ? L('Menajer', 'Manager') : L('Klan', 'Clan'))}</small></span></> : scope === 'user' ? <><span className="grk-ic">{r.club ? <Emblem club={r.club} size={28} /> : null}</span><span className="grk-nm"><FxName kind="user" id={r.id}><b>{r.name}</b></FxName>{r.pid && <small className="mut" style={{ fontSize: 10 }}>{r.pid}</small>}<small className="mut">{L('Sv', 'Lv')} {r.lvl ?? 1}{r.clan ? <> · <FxTag id={r.clan.id} tag={r.clan.tag} /> <FxName kind="clan" id={r.clan.id} icon={false}>{r.clan.name}</FxName></> : null}</small></span></>
          : <><span className="grk-ic"><Crest id={r.crest} size={28} /></span><span className="grk-nm"><FxName kind="clan" id={r.id}><b>{r.name}</b></FxName><small className="mut"><span className="grk-tag"><FxTag id={r.id} tag={r.tag} /></span> {L('Sv', 'Lv')} {r.lvl ?? 1} · {r.members ?? 0} {L('üye', 'members')}</small></span></>}
        <b className="gold grk-v">{fmt(r.score)}</b></div>)}
      <p className="sm mut">{L('Sıralamada yapay zekâ klanları ve menajerleri bulunabilir. Klan puanı yalnız tamamlanan klan savaşları ve üyelerin resmî maçlarından gelir. Elmas ödülleri yalnız gerçek oyunculara verilir.', 'AI clans and managers may appear. Clan points come only from completed wars and members’ official matches. Diamond rewards go to real players only.')}</p>
      {d.rows.length === 0 && <div className="card sm mut">{L('Bu hafta henüz puan yok.', 'No points yet this week.')}</div>}
      <div className="card row2" style={{ justifyContent: 'center', gap: 12 }}><button className="btn sm sec" style={{ minHeight: 44 }} disabled={page <= 1} onClick={() => setPage(page - 1)}>‹</button><span className="sm">{page}/{Math.max(1, Math.ceil(d.total / d.size))}</span><button className="btn sm sec" style={{ minHeight: 44 }} disabled={page * d.size >= d.total} onClick={() => setPage(page + 1)}>›</button></div>
      <p className="sm mut">{L('Haftalık puan yalnız sunucuda doğrulanan maç/görev/turnuva olaylarından gelir. Satın alma, yönetici bakiye değişimi ve test ilerlemesi puan vermez. Eşitlikte galibiyet, sonra kayıt sırası.', 'Weekly points come only from server-verified match/task/tournament events. Purchases, admin balance changes and test progress give no points. Ties: wins, then id.')}</p></>}
  </Page>;
}
