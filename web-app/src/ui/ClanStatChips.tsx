// V4.3.11: klan başarı oranı + son 7 günlük üye aktifliği göstergeleri (sunucu kayıtlarından gelen `stat`).
import React, { useEffect, useState } from 'react';
import { getLang } from '../i18n';
const L = (tr: string, en: string) => (getLang() === 'tr' ? tr : en);
export type Stat = { sim: boolean; success: { all: { played: number; wins: number; pct: number | null }; week: { played: number; wins: number; pct: number | null } }; activity: { pct: number; active: number; total: number; hours: number; level: { key: string; label: string; color: string }; simulated: boolean; real: { active: number; total: number }; sim: { active: number; total: number } }; wars: number; wins: number };
const LV: Record<string, [string, string]> = { veryActive: ['Çok Aktif', 'Very active'], active: ['Aktif', 'Active'], mid: ['Orta', 'Medium'], low: ['Düşük', 'Low'] };
export const lvLabel = (k: string) => L(...(LV[k] || LV.low));
const span = (h: number) => (h % 24 === 0 ? L(`${h / 24} günlük`, `${h / 24}-day`) : L(`${h} saatlik`, `${h}-hour`));
/** Başarı oranı: galibiyet / tamamlanan savaş x 100; savaş yoksa "Henüz savaş yok". */
export const successTxt = (w?: { played: number; pct: number | null }) => (!w || w.pct === null ? L('Henüz savaş yok', 'No wars yet') : `%${w.pct}`);
export function ActBar({ a, label = true }: { a: Stat['activity']; label?: boolean }) {
  const [tip, setTip] = useState(false); useEffect(() => { if (!tip) return; const c = () => setTip(false); const k = setTimeout(() => document.addEventListener('click', c), 0); const t = setTimeout(c, 5000); return () => { clearTimeout(k); clearTimeout(t); document.removeEventListener('click', c); }; }, [tip]);
  return <span className="cs-act"><button type="button" className="cs-actb" onClick={(e) => { e.stopPropagation(); setTip((v) => !v); }} aria-expanded={tip} aria-label={`${L('Üye aktifliği', 'Member activity')} %${a.pct}`}><b style={{ color: a.level.color }}>%{a.pct}</b>{label && <small style={{ color: a.level.color }}>{lvLabel(a.level.key)}</small>}<span className="cs-bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={a.pct}><i style={{ width: `${Math.max(2, a.pct)}%`, background: a.level.color }} /></span></button>
    {tip && <span className="cs-tip" role="status">{L(`Son ${span(a.hours)} üye aktifliği`, `Last ${span(a.hours)} member activity`)}: {a.active}/{a.total} {L('üye', 'members')}{a.simulated ? ` · ${L('simülasyon', 'simulated')}` : ''}<br /><small>{L('Maç, antrenman, klan savaşı, klan görevi veya bağış yapan üyeler sayılır.', 'Counts members who played, trained, fought a war, did a clan task or donated.')}</small></span>}</span>;
}
/** Keşfet satırı için tek satırlık özet. */
export function StatLine({ s }: { s?: Stat }) {
  if (!s) return null; return <span className="cs-line"><span title={L('Klan başarı oranı', 'Clan success rate')}>🏆 {successTxt(s.success.all)}</span><ActBar a={s.activity} label={false} /></span>;
}
/** İnceleme / genel bakış / yönetim için modern ve kompakt kart. */
export function StatCard({ s, rank, members, cap, trophies, sim }: { s?: Stat; rank?: number; members?: number; cap?: number; trophies?: number; sim?: boolean }) {
  if (!s) return null; const a = s.activity; const full = members !== undefined && cap ? members >= cap : false; const fill = members !== undefined && cap ? Math.min(100, Math.round((members / cap) * 100)) : 0;
  return <div className="cs-card">
    <div className="cs-t"><div className="cs-c"><small>{L('Klan başarı oranı', 'Clan success rate')}</small><b className="cs-v ok">{successTxt(s.success.all)}</b><small className="mut">{s.success.all.played ? L(`${s.success.all.wins} galibiyet / ${s.success.all.played} savaş`, `${s.success.all.wins} wins / ${s.success.all.played} wars`) : ''}{s.success.all.played ? ' · ' : ''}{L('Hafta', 'Week')}: {successTxt(s.success.week)}</small></div>
      <div className="cs-c"><small>{L('Üye aktifliği', 'Member activity')}</small><ActBar a={a} /><small className="mut">{L(`Son ${span(a.hours)}`, `Last ${span(a.hours)}`)} · {a.active}/{a.total} {L('üye', 'members')}{a.simulated ? ` · ${L('simülasyon', 'simulated')}` : ''}</small></div>
      {rank !== undefined && <div className="cs-c"><small>{L('Haftalık sıralama', 'Weekly rank')}</small><b className="cs-v gold">#{rank}</b></div>}
      {members !== undefined && cap ? <div className="cs-c"><small>{L('Üye kapasitesi', 'Capacity')}</small><b className="cs-v">{members}/{cap}{full ? ` · ${L('Dolu', 'Full')}` : ''}</b><span className="cs-bar cap"><i style={{ width: `${fill}%` }} /></span></div> : null}</div>
    <div className="cs-f"><span>{L('Toplam savaş', 'Total wars')}: <b>{s.wars}</b></span><span>{L('Galibiyet', 'Wins')}: <b>{s.wins}</b></span>{trophies !== undefined && <span>{L('Kupa', 'Trophies')}: <b>{trophies}</b></span>}{sim && <span className="mut">{L('Simülasyon klanı', 'Simulation clan')}</span>}</div></div>;
}
