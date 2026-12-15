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
const CAT: Record<string, [string, string]> = { sport: ['Sportif', 'Sporting'], power: ['Güç', 'Power'], prestige: ['Prestij', 'Prestige'], fans: ['Taraftar', 'Fans'], cup: ['Kupa', 'Cups'], stadiumCap: ['Stadyum kapasitesi', 'Stadium capacity'], stadiumValue: ['Stadyum değeri', 'Stadium value'], stadiumLevel: ['Stadyum seviyesi', 'Stadium level'], economy: ['Ekonomi', 'Economy'], streak: ['Seri', 'Streak'], manager: ['Menajer', 'Manager'], predict: ['Tahmin', 'Predict'], support: ['Destekçi', 'Supporter'] };
const PER: [string, string, string][] = [['wk', 'Hafta', 'Week'], ['mo', 'Ay', 'Month'], ['se', 'Sezon', 'Season'], ['all', 'Tümü', 'All']];
export function GlobalRankScreen() {
  const [scope, setScope] = useState<'clan' | 'user'>('user'); const [cat, setCat] = useState('sport'); const [per, setPer] = useState('wk'); const [page, setPage] = useState(1); const [d, setD] = useState<any>(null); const [meta, setMeta] = useState<any>(null); const [err, setErr] = useState('');
  useEffect(() => { api('GET', '/api/rank/categories').then((r) => r.ok && setMeta(r.data)); }, []);
  const load = useCallback(async () => { const r = await api('GET', `/api/rank/global?scope=${scope}&cat=${cat}&period=${per}&page=${page}&size=20`); if (r.ok) { setD(r.data); setErr(''); } else setErr((r.data as any)?.error === 'no_server' ? L('Çevrimiçi hesap gerekli', 'Online account required') : L('Yüklenemedi', 'Could not load')); }, [scope, cat, per, page]);
  useEffect(() => { load(); }, [load]);
  const cats: string[] = meta ? meta[scope] : [scope === 'clan' ? 'sport' : 'sport']; const periodic = meta ? meta.periodic[scope].includes(cat) : cat === 'sport';
  const pick = (s: 'clan' | 'user') => { setScope(s); setCat('sport'); setPage(1); };
  return <Page title={L('Global sıralamalar', 'Global rankings')} back>
    <div className="seg" style={{ marginBottom: 8 }}>{(['clan', 'user'] as const).map((s) => <button key={s} className={scope === s ? 'on' : ''} style={{ minHeight: 44 }} onClick={() => pick(s)}>{s === 'clan' ? L('Klan Sıralaması', 'Clan Ranking') : L('Bireysel Sıralama', 'Individual Ranking')}</button>)}</div>
    <div className="seg scroll" style={{ marginBottom: 8 }}>{cats.map((c) => <button key={c} className={cat === c ? 'on' : ''} style={{ minHeight: 44 }} onClick={() => { setCat(c); setPage(1); }}>{CAT[c]?.[getLang() === 'tr' ? 0 : 1] || c}</button>)}</div>
    {periodic && <div className="seg" style={{ marginBottom: 8 }}>{PER.map(([k, tr, en]) => <button key={k} className={per === k ? 'on' : ''} style={{ minHeight: 44 }} onClick={() => { setPer(k); setPage(1); }}>{L(tr, en)}</button>)}</div>}
    {err && <div className="card center mut">{err}</div>}
    {d && <>{d.rows.map((r: any) => <div key={r.id} className={`grk-row${d.me.id === r.id ? ' me' : ''}`}><b className="grk-n">{r.rank}</b>
        {scope === 'user' ? <><span className="grk-ic">{r.club ? <Emblem club={r.club} size={28} /> : null}</span><span className="grk-nm"><RoleTag uid={r.id} /><FxName kind="user" id={r.id}><b>{r.name}</b></FxName><small className="mut">{L('Sv', 'Lv')} {r.lvl ?? 1}{r.clan ? <> · <FxName kind="clan" id={r.clan.id}>{r.clan.name}</FxName></> : null}</small></span></>
          : <><span className="grk-ic"><Crest id={r.crest} size={28} /></span><span className="grk-nm"><FxName kind="clan" id={r.id}><b>{r.name}</b></FxName><small className="mut">{r.tag ? `[${r.tag}] · ` : ''}{L('Sv', 'Lv')} {r.lvl ?? 1} · {r.members ?? 0} {L('üye', 'members')}</small></span></>}
        <b className="gold grk-v">{fmt(r.score)}</b></div>)}
      {d.rows.length === 0 && <div className="card sm mut">{L('Bu kategoride henüz sunucu kaydı yok.', 'No server records in this category yet.')}</div>}
      <div className="card row2" style={{ position: 'sticky', bottom: 70 }}><span style={{ flex: 1 }}><b>{scope === 'clan' ? L('Klanımın sırası', "My clan's rank") : L('Benim sıram', 'My rank')}</b>: {d.me.rank ? `#${d.me.rank} • ${fmt(d.me.score)}` : L('listede yok', 'unranked')}</span><button className="btn sm sec" style={{ minHeight: 44 }} disabled={page <= 1} onClick={() => setPage(page - 1)}>‹</button><span className="sm">{page}/{Math.max(1, Math.ceil(d.total / d.size))}</span><button className="btn sm sec" style={{ minHeight: 44 }} disabled={page * d.size >= d.total} onClick={() => setPage(page + 1)}>›</button></div>
      <p className="sm mut">{L('Sıralama yalnız sunucu olaylarından güncellenir. Bot ve yerel doğrulanmamış veri yoktur. Eşitlikte ikincil ölçüt, sonra kayıt sırası.', 'Rankings update only from server events. No bots or unverified local data. Ties: secondary metric, then id.')}</p></>}
  </Page>;
}
