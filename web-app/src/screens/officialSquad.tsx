import React, { useEffect, useState } from 'react';
import { getLang } from '../i18n';
import { useStore } from '../game/store';
import { Page } from './main';
import { asset } from '../ui/common';

const L = (tr: string, en: string) => (getLang() === 'tr' ? tr : en);
interface P { id: string; name: string; position: string; ovr: number; age: number; portrait?: string; devCost: number | null }
interface C { id: string; name: string; position: string; ovr: number; age: number; cost: number; portrait?: string }
interface Sq { label: string; rp: number; rating: number; devs: number; players: P[]; candidates: C[] }
const ERR: Record<string, [string, string]> = { need_rp: ['Resmi puan yetersiz', 'Not enough official points'], max_level: ['En yüksek seviye', 'Max level'], candidate_gone: ['Aday artık yok', 'Candidate is gone'], not_found: ['Oyuncu bulunamadı', 'Player not found'] };
/** Resmi klan kadrosu (sunucu otoriter): yerel kadrodan, TL/elmas/reklamdan bağımsız rekabetçi kadro ve RP ekonomisi. */
export function OfficialSquad() {
  const notify = useStore((x) => x.notify); const [sq, setSq] = useState<Sq | null>(null); const [st, setSt] = useState<'loading' | 'ok' | 'err' | 'offline'>('loading'); const [pick, setPick] = useState<string | null>(null); const [busy, setBusy] = useState(false);
  const load = async () => { const { api, getSess } = await import('../game/online'); if (!getSess()) return setSt('offline'); const r = await api('GET', '/api/war/squad'); if (r.ok) { setSq(r.data); setSt('ok'); } else setSt('err'); };
  useEffect(() => { void load(); }, []);
  const act = async (path: string, body: any) => { setBusy(true); const { api } = await import('../game/online'); const r = await api('POST', path, body); setBusy(false); if (r.ok) { setSq((o) => ({ ...(o as Sq), ...r.data, candidates: r.data.candidates || (o as Sq).candidates })); setPick(null); notify(L('Tamam', 'Done')); } else { const e = ERR[r.data?.error]; notify(e ? L(e[0], e[1]) : L('İşlem başarısız', 'Failed')); } };
  const Face = ({ id }: { id?: string }) => (id ? <img src={asset(`player-portraits/${id}.webp`)} alt="" width={44} height={44} style={{ borderRadius: 8, objectFit: 'cover' }} /> : <span style={{ width: 44 }} />);
  return <Page title={L('Resmi Klan Kadrosu', 'Official Clan Squad')} back>
    <div className="card"><b>{L('Rekabetçi kadro', 'Competitive squad')}</b><div className="sm mut">{L('Klan maçlarında bu kadro oynar. Yerel kariyer kadrosundan, TL/elmas/reklam/satın almalardan bağımsızdır; yalnız resmi maçlardan kazanılan resmi puanla (RP) gelişir.', 'This squad plays clan matches. It is independent of your local career squad and of TL/diamonds/ads/purchases; it grows only with official points (RP) earned in official matches.')}</div></div>
    {st === 'loading' && <div className="card sm mut">{L('Yükleniyor…', 'Loading…')}</div>}
    {st === 'offline' && <div className="card sm">{L('Resmi kadro için çevrimiçi hesapla giriş yap.', 'Sign in with an online account for the official squad.')}</div>}
    {st === 'err' && <div className="card sm" style={{ color: 'var(--red)' }}>{L('Yüklenemedi', 'Could not load')} <button className="btn sec sm" onClick={load}>{L('Yeniden dene', 'Retry')}</button></div>}
    {sq && <><div className="card row"><div className="sp"><b>RP {sq.rp}</b><div className="sm mut">{L('Takım derecesi', 'Team rating')} {sq.rating} • {L('Gelişim', 'Developments')} {sq.devs}</div></div></div>
      <div className="card"><b>{L('Oyuncular', 'Players')}</b>{sq.players.map((p) => <div key={p.id} className="row" style={{ gap: 8, padding: '6px 0', borderTop: '1px solid #ffffff14', alignItems: 'center' }}><Face id={p.portrait} /><div className="sp sm"><b>{p.name}</b><br /><span className="mut">{p.position} • {p.age} • ID {p.id}</span></div><b>{p.ovr}</b><button className="btn sm" style={{ minHeight: 44 }} disabled={busy || p.devCost == null || sq.rp < (p.devCost || 0)} onClick={() => act('/api/war/squad/develop', { playerId: p.id })}>{p.devCost == null ? 'MAX' : `+1 (${p.devCost} RP)`}</button><button className="btn sec sm" style={{ minHeight: 44 }} onClick={() => setPick(pick === p.id ? null : p.id)}>{L('Değiştir', 'Replace')}</button></div>)}</div>
      {pick && <div className="card"><b>{L('Transfer adayları (haftalık)', 'Transfer candidates (weekly)')}</b><div className="sm mut">{L('Seçili oyuncu yerine alınır.', 'Replaces the selected player.')}</div>{sq.candidates.map((c) => <div key={c.id} className="row" style={{ gap: 8, padding: '6px 0', borderTop: '1px solid #ffffff14', alignItems: 'center' }}><Face id={c.portrait} /><div className="sp sm"><b>{c.name}</b><br /><span className="mut">{c.position} • {c.age}</span></div><b>{c.ovr}</b><button className="btn sm" style={{ minHeight: 44 }} disabled={busy || sq.rp < c.cost} onClick={() => act('/api/war/squad/transfer', { outId: pick, candId: c.id })}>{c.cost} RP</button></div>)}</div>}</>}
  </Page>;
}
