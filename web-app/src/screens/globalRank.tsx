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
const CAT: Record<string, [string, string]> = { sport: ['Genel puan', 'Overall'], power: ['Takım gücü', 'Team power'], prestige: ['Prestij', 'Prestige'], fans: ['Taraftar', 'Fans'], cup: ['Kupa', 'Cups'], stadiumCap: ['Stadyum kapasitesi', 'Stadium capacity'], stadiumValue: ['Stadyum değeri', 'Stadium value'], stadiumLevel: ['Stadyum seviyesi', 'Stadium level'], economy: ['Kasa', 'Treasury'], streak: ['Seri', 'Streak'], manager: ['Menajer seviyesi', 'Manager level'], xp: ['EXP', 'EXP'], wins: ['Galibiyet', 'Wins'], level: ['Seviye', 'Level'], predict: ['Tahmin', 'Predict'], support: ['Destekçi', 'Supporter'] };
const PER: [string, string, string][] = [['wk', 'Hafta', 'Week'], ['mo', 'Ay', 'Month'], ['se', 'Sezon', 'Season'], ['all', 'Tümü', 'All']];
export function GlobalRankScreen() { const [q, setQ] = useState('');
  const [scope, setScope] = useState<'clan' | 'user'>('user'); type FS = { cat: string; per: string; flt: string; page: number }; const [fs, setFs] = useState<Record<'clan' | 'user', FS>>({ user: { cat: '', per: 'wk', flt: 'global', page: 1 }, clan: { cat: '', per: 'wk', flt: 'global', page: 1 } }); // her sekme kendi filtrelerini korur
  const { cat: cat0, per, flt, page } = fs[scope]; const upd = (p: Partial<FS>) => setFs((o) => ({ ...o, [scope]: { ...o[scope], ...p } })); const setCat = (c: string) => upd({ cat: c, page: 1 }); const setPer = (p: string) => upd({ per: p, page: 1 }); const setPage = (n: number) => upd({ page: n }); const [d, setD] = useState<any>(null); const [meta, setMeta] = useState<any>(null); const [err, setErr] = useState('');
  useEffect(() => { api('GET', '/api/rank/categories').then((r) => r.ok && setMeta(r.data)); }, []);
  const cat = cat0 || meta?.defaultCat?.[scope] || 'sport';
  const load = useCallback(async () => { const r = await api('GET', `/api/rank/global?scope=${scope}&cat=${cat}&period=${per}&filter=${scope === 'user' ? flt : 'global'}&page=${page}&size=${meta?.pageSize || 20}&q=${encodeURIComponent(q.trim())}`); if (r.ok) { setD(r.data); setErr(''); } else setErr((r.data as any)?.error === 'no_server' ? L('Çevrimiçi hesap gerekli', 'Online account required') : L('Yüklenemedi', 'Could not load')); }, [scope, cat, per, page, q, flt, meta]);
  useEffect(() => { load(); }, [load]);
  const cats: string[] = meta ? meta[scope] : [scope === 'clan' ? 'sport' : 'sport']; const periodic = meta ? meta.periodic[scope].includes(cat) : cat === 'sport';
  const pick = (s: 'clan' | 'user') => setScope(s);
  return <Page title={L('Global sıralamalar', 'Global rankings')} back>
    <div className="seg" style={{ marginBottom: 8 }}>{(['clan', 'user'] as const).map((s) => <button key={s} className={scope === s ? 'on' : ''} style={{ minHeight: 44 }} onClick={() => pick(s)}>{s === 'clan' ? L('Klan Sıralaması', 'Clan Ranking') : L('Bireysel Sıralama', 'Individual Ranking')}</button>)}</div>
    <div className="seg scroll" style={{ marginBottom: 8 }}>{cats.map((c) => <button key={c} className={cat === c ? 'on' : ''} style={{ minHeight: 44 }} onClick={() => { setCat(c); setPage(1); }}>{CAT[c]?.[getLang() === 'tr' ? 0 : 1] || c}</button>)}</div>
    {periodic && <div className="seg" style={{ marginBottom: 8 }}>{PER.map(([k, tr, en]) => <button key={k} className={per === k ? 'on' : ''} style={{ minHeight: 44 }} onClick={() => { setPer(k); setPage(1); }}>{L(tr, en)}</button>)}</div>}
    {scope === 'user' && <div className="seg" style={{ marginBottom: 8 }} role="group" aria-label={L('Kapsam', 'Scope')}>{(['global', 'country', 'friends'] as const).map((k) => <button key={k} className={flt === k ? 'on' : ''} style={{ minHeight: 40 }} onClick={() => upd({ flt: k, page: 1 })}>{k === 'global' ? L('Global', 'Global') : k === 'country' ? L('Ülkem', 'My country') : L('Arkadaşlar', 'Friends')}</button>)}</div>}
    <input className="inp" style={{ width: '100%', minHeight: 44, marginBottom: 8 }} value={q} maxLength={40} onChange={(e) => { setQ(e.target.value); setPage(1); }} placeholder={scope === 'clan' ? L('Klan adı veya etiketi ara', 'Search clan name or tag') : L('Takım adı, klan adı veya oyuncu ID (FI-…)', 'Team, clan name or player ID (FI-…)')} aria-label={L('Ara', 'Search')} />
    {err && <div className="card center mut">{err}</div>}
    {d && <>{d.rows.map((r: any) => <div key={r.id} className={`grk-row${d.me.id === r.id ? ' me' : ''}`}><b className="grk-n">{r.rank}</b>
        {scope === 'user' ? <><span className="grk-ic">{r.club ? <Emblem club={r.club} size={28} /> : null}</span><span className="grk-nm"><RoleTag uid={r.id} /><FxName kind="user" id={r.id}><b>{r.name}</b></FxName>{r.pid && <small className="mut" style={{ fontSize: 10 }}>{r.pid}</small>}<small className="mut">{L('Sv', 'Lv')} {r.lvl ?? 1}{r.clan ? <> · <FxName kind="clan" id={r.clan.id}>{r.clan.name}</FxName></> : null}</small></span></>
          : <><span className="grk-ic"><Crest id={r.crest} size={28} /></span><span className="grk-nm"><FxName kind="clan" id={r.id}><b>{r.name}</b></FxName><small className="mut">{r.tag ? `[${r.tag}] · ` : ''}{L('Sv', 'Lv')} {r.lvl ?? 1} · {r.members ?? 0} {L('üye', 'members')}</small></span></>}
        <b className="gold grk-v">{fmt(r.score)}</b></div>)}
      {d.rows.length === 0 && <div className="card sm mut">{L('Bu kategoride henüz sunucu kaydı yok.', 'No server records in this category yet.')}</div>}
      <div className="card row2" style={{ position: 'sticky', bottom: 70 }}><span style={{ flex: 1 }}><b>{scope === 'clan' ? L('Klanımın sırası', "My clan's rank") : L('Benim sıram', 'My rank')}</b>: {d.me.rank ? <>#{d.me.rank}{d.me.name ? ` • ${d.me.name}` : ''} • {fmt(d.me.score)}{d.me.gap != null && d.me.gap > 0 ? <small className="mut"> ({L('üst sıraya', 'to next')} {fmt(d.me.gap)})</small> : null}</> : scope === 'clan' ? L('klan yok veya listede değil', 'no clan or unranked') : L('listede yok', 'unranked')}</span><button className="btn sm sec" style={{ minHeight: 44 }} disabled={page <= 1} onClick={() => setPage(page - 1)}>‹</button><span className="sm">{page}/{Math.max(1, Math.ceil(d.total / d.size))}</span><button className="btn sm sec" style={{ minHeight: 44 }} disabled={page * d.size >= d.total} onClick={() => setPage(page + 1)}>›</button></div>
      <p className="sm mut">{L('Sıralama yalnız sunucu olaylarından güncellenir. Bot ve yerel doğrulanmamış veri yoktur. Eşitlikte ikincil ölçüt, sonra kayıt sırası.', 'Rankings update only from server events. No bots or unverified local data. Ties: secondary metric, then id.')}</p></>}
  </Page>;
}
