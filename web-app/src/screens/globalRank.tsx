// 40/64 global sıralamalar: yalnız sunucu verisi (klan ve menajer/takım), kategori/dönem değiştirme, sayfalama, kendi sıram. Altın/gümüş/bronz çerçeve yalnız sportif tablodan.
import { RoleTag } from '../ui/RoleTag';
import React, { useCallback, useEffect, useState } from 'react';
import { getLang } from '../i18n';
import { api } from '../game/online';
import { Page } from './main';
import { FxName } from '../ui/FxName';
import { Emblem, Crest } from '../ui/common';

const L = (tr: string, en: string) => (getLang() === 'tr' ? tr : en);
const fmt = (n: number) => n.toLocaleString('tr-TR');
const left = (ms: number) => { const s = Math.max(0, Math.floor(ms / 1000)); const d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60); return `${d ? d + L(' g ', 'd ') : ''}${h}${L(' sa ', 'h ')}${m}${L(' dk', 'm')}`; };
/** V4.0.7 Aşama 8: sade haftalık sıralama — yalnız iki sekme (Bireysel / Klan), haftalık puan; kategori/dönem/kapsam düğmesi yok. */
export function GlobalRankScreen() {
  const [q, setQ] = useState(''); const [scope, setScope] = useState<'clan' | 'user'>('user'); const [page, setPage] = useState(1); const [d, setD] = useState<any>(null); const [err, setErr] = useState(''); const [wk, setWk] = useState<{ endsAt: number; serverNow: number; at: number } | null>(null); const [tick, setTick] = useState(0);
  useEffect(() => { api('GET', '/api/rank/week').then((r) => { if (r.ok) setWk({ endsAt: (r.data as any).endsAt, serverNow: (r.data as any).serverNow, at: Date.now() }); }); }, []);
  useEffect(() => { const i = setInterval(() => setTick((x) => x + 1), 30_000); return () => clearInterval(i); }, []);
  const load = useCallback(async () => { const r = await api('GET', `/api/rank/global?scope=${scope}&cat=sport&period=wk&filter=global&page=${page}&size=20&q=${encodeURIComponent(q.trim())}`); if (r.ok) { setD(r.data); setErr(''); } else setErr((r.data as any)?.error === 'no_server' ? L('Çevrimiçi hesap gerekli', 'Online account required') : L('Yüklenemedi', 'Failed to load')); }, [scope, page, q]);
  useEffect(() => { load(); }, [load]); void tick;
  const remain = wk ? wk.endsAt - (wk.serverNow + (Date.now() - wk.at)) : null; // sunucu saatine bağlı kalan süre
  return <Page title={L('Sıralamalar', 'Rankings')} back>
    <div className="seg" style={{ marginBottom: 8 }} role="tablist">{(['user', 'clan'] as const).map((s) => <button key={s} role="tab" aria-selected={scope === s} className={scope === s ? 'on' : ''} style={{ minHeight: 44 }} onClick={() => { setScope(s); setPage(1); setD(null); }}>{s === 'clan' ? L('Klan Sıralaması', 'Clan Ranking') : L('Bireysel Sıralama', 'Individual Ranking')}</button>)}</div>
    <div className="sm mut" style={{ marginBottom: 6 }}>{L('Haftalık puan', 'Weekly points')}{remain != null ? <> · {L('kapanışa', 'closes in')} <b>{left(remain)}</b> ({L('Pzt 00:00 İstanbul', 'Mon 00:00 Istanbul')})</> : null}</div>
    <input className="inp" style={{ width: '100%', minHeight: 44, marginBottom: 8 }} value={q} maxLength={40} onChange={(e) => { setQ(e.target.value); setPage(1); }} placeholder={scope === 'clan' ? L('Klan adı veya etiketi ara', 'Search clan name or tag') : L('Takım adı, klan adı veya oyuncu ID (FI-…)', 'Team, clan name or player ID (FI-…)')} aria-label={L('Ara', 'Search')} />
    {err && <div className="card center mut">{err}</div>}
    {d && <>{d.rows.map((r: any) => <div key={r.id} className={`grk-row${d.me.id === r.id ? ' me' : ''}`}><b className="grk-n" style={r.rank <= 3 ? { color: ['#f6c647', '#cfd6e4', '#cd8b4a'][r.rank - 1] } : undefined} title={r.rank <= 3 ? L('Haftanın ilk üçü', 'Top 3 this week') : undefined}>{r.rank}{r.rank <= 3 ? <i className="grk-dot" aria-hidden style={{ display: 'inline-block', width: 6, height: 6, borderRadius: 3, marginLeft: 3, background: ['#f6c647', '#cfd6e4', '#cd8b4a'][r.rank - 1] }} /> : null}</b>
        {scope === 'user' ? <><span className="grk-ic">{r.club ? <Emblem club={r.club} size={28} /> : null}</span><span className="grk-nm"><FxName kind="user" id={r.id}><b>{r.name}</b></FxName>{r.pid && <small className="mut" style={{ fontSize: 10 }}>{r.pid}</small>}<small className="mut">{L('Sv', 'Lv')} {r.lvl ?? 1}{r.clan ? <> · <FxName kind="clan" id={r.clan.id}>{r.clan.name}</FxName></> : null}</small></span></>
          : <><span className="grk-ic"><Crest id={r.crest} size={28} /></span><span className="grk-nm"><FxName kind="clan" id={r.id}><b>{r.name}</b></FxName><small className="mut">{r.tag ? `[${r.tag}] · ` : ''}{L('Sv', 'Lv')} {r.lvl ?? 1} · {r.members ?? 0} {L('üye', 'members')}</small></span></>}
        <b className="gold grk-v">{fmt(r.score)}</b></div>)}
      {d.rows.length === 0 && <div className="card sm mut">{L('Bu hafta henüz puan yok.', 'No points yet this week.')}</div>}
      <div className="card row2" style={{ position: 'sticky', bottom: 70 }}><span style={{ flex: 1 }}><b>{scope === 'clan' ? L('Klanımın sırası', "My clan's rank") : L('Benim sıram', 'My rank')}</b>: {d.me.rank ? <>#{d.me.rank}{d.me.name ? ` • ${d.me.name}` : ''} • {fmt(d.me.score)}{d.me.gap != null && d.me.gap > 0 ? <small className="mut"> ({L('üst sıraya', 'to next')} {fmt(d.me.gap)})</small> : null}</> : scope === 'clan' ? L('klan yok veya listede değil', 'no clan or unranked') : L('listede yok', 'unranked')}</span><button className="btn sm sec" style={{ minHeight: 44 }} disabled={page <= 1} onClick={() => setPage(page - 1)}>‹</button><span className="sm">{page}/{Math.max(1, Math.ceil(d.total / d.size))}</span><button className="btn sm sec" style={{ minHeight: 44 }} disabled={page * d.size >= d.total} onClick={() => setPage(page + 1)}>›</button></div>
      <p className="sm mut">{L('Haftalık puan yalnız sunucuda doğrulanan maç/görev/turnuva olaylarından gelir. Satın alma, yönetici bakiye değişimi ve test ilerlemesi puan vermez. Eşitlikte galibiyet, sonra kayıt sırası.', 'Weekly points come only from server-verified match/task/tournament events. Purchases, admin balance changes and test progress give no points. Ties: wins, then id.')}</p></>}
  </Page>;
}
