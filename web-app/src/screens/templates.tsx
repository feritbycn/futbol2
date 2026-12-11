import React, { useEffect, useState } from 'react';
import { getLang } from '../i18n';
import { useStore } from '../game/store';
import * as G from '../game/state';
import * as T from '../game/templates';
import { Page } from './main';
import { Select } from '../ui/Select';

const L = (tr: string, en: string) => (getLang() === 'tr' ? tr : en);
const WARN: Record<string, [string, string]> = { missing: ['kadroda yok (satıldı/silindi)', 'not in squad (sold/removed)'], injured: ['sakat', 'injured'], suspended: ['cezalı', 'suspended'], tired: ['yorgun', 'tired'], loaned: ['kiralık verildi', 'loaned out'], formation_locked: ['diziliş kilitli', 'formation locked'] };
const ERR: Record<string, [string, string]> = { name: ['Ad gerekli', 'Name required'], limit: [`En fazla ${T.MAX_TEMPLATES} şablon`, `At most ${T.MAX_TEMPLATES} templates`], lineup_size: ['İlk 11 eksik', 'XI incomplete'], lineup_unknown: ['İlk 11 geçersiz oyuncu içeriyor', 'XI has invalid players'], not_enough_players: ['Yeterli uygun oyuncu yok', 'Not enough available players'], formation_locked: ['Diziliş kilitli', 'Formation locked'], duplicate: ['Bu numara başka oyuncuda', 'Number already used'], range: ['Numara 1–99 olmalı', 'Number must be 1–99'], unknown: ['Bulunamadı', 'Not found'] };
const VEN: Record<string, [string, string]> = { any: ['Genel', 'Any'], home: ['İç saha', 'Home'], away: ['Deplasman', 'Away'] };

/** Şablonlar (kaydet/uygula/sil, uyarılar, otomatik rotasyon) ve benzersiz forma numaraları. */
export function TemplatesScreen() {
  const s = useStore((x) => x.save as G.Save), mut = useStore((x) => x.mutate), notify = useStore((x) => x.notify); const [name, setName] = useState(''), [venue, setVenue] = useState<T.Venue>('any'), [edit, setEdit] = useState<Record<string, string>>({});
  const ts = T.tOf(s); const err = (e?: string) => L(...(ERR[e || 'unknown'] || ['Hata', 'Error'])); const nums = T.numbers(s);
  const missing = Object.keys(nums).length < s.players.length; useEffect(() => { if (missing) mut((x: G.Save) => { T.ensureNumbers(x); }); }, [missing]);
  return <Page title={L('Şablonlar', 'Templates')} back>
    <div className="card"><b>{L('Şablon kaydet', 'Save template')}</b><div className="sm mut">{L('Mevcut diziliş, taktik, roller ve ilk 11 kaydedilir. Aktif canlı maç değişmez; değişiklik sonraki maça geçer.', 'Saves your formation, tactics, roles and XI. A live match is not changed; changes apply to the next match.')}</div>
      <div className="row2" style={{ gap: 6, marginTop: 6 }}><input className="inp" style={{ flex: 1, minHeight: 44 }} maxLength={24} placeholder={L('Ad (ör. Ana 11)', 'Name (e.g. Main XI)')} value={name} onChange={(e) => setName(e.target.value)} aria-label={L('Şablon adı', 'Template name')} /><Select value={venue} onChange={(e) => setVenue(e.target.value as T.Venue)} style={{ minHeight: 44 }}>{(['any', 'home', 'away'] as const).map((v) => <option key={v} value={v}>{L(...VEN[v])}</option>)}</Select>
        <button className="btn sm" onClick={() => { const r = mut((x: G.Save) => T.save(x, name, venue)); if (r.ok) { setName(''); notify(L('Şablon kaydedildi', 'Template saved')); } else notify(err(r.err)); }}>{L('Şablon kaydet', 'Save template')}</button></div></div>
    {ts.list.length === 0 && <div className="card sm mut">{L('Henüz şablon yok.', 'No templates yet.')}</div>}
    {ts.list.map((t) => { const w = T.check(s, t); return <div key={t.id} className="card" style={{ borderColor: ts.active === t.id ? 'var(--gold,#e8b923)' : undefined }}>
      <div className="row" style={{ gap: 8 }}><b>{t.name}</b><span className="chip">{L(...VEN[t.venue])}</span><span className="sp" />{ts.active === t.id ? <span className="chip">{L('Aktif', 'Active')}</span> : null}</div>
      <div className="sm">{t.formationId} • {t.tactics.mentality}</div>
      {w.length > 0 && <div className="sm" role="alert" style={{ color: 'var(--red,#e5484d)' }}>{L('Uyarı', 'Warning')}: {w.map((x) => `${x.kind === 'missing' ? L('Oyuncu', 'Player') : x.name} — ${L(...WARN[x.kind])}`).join('; ')}</div>}
      <div className="grid2" style={{ marginTop: 6 }}><button className="btn sm" onClick={() => { const r = mut((x: G.Save) => T.apply(x, t.id)); notify(r.ok ? (r.replaced.length ? L(`Uygulandı; ${r.replaced.length} oyuncu değiştirildi`, `Applied; ${r.replaced.length} replaced`) : L('Uygulandı', 'Applied')) : err(r.err)); }}>{L('Uygula', 'Apply')}</button><button className="btn sec sm" onClick={() => mut((x: G.Save) => T.remove(x, t.id))}>{L('Sil', 'Delete')}</button></div></div>; })}
    <div className="card"><b>{L('Rotasyon ve otomasyon', 'Rotation and automation')}</b>
      <label className="row sm" style={{ gap: 8, marginTop: 6 }}><input type="checkbox" checked={ts.autoRotate} onChange={(e) => mut((x: G.Save) => T.setAuto(x, { autoRotate: e.target.checked }))} /><span>{L(`Otomatik rotasyon: yorgun (<${T.TIRED}) oyuncu yerine dinç yedek`, `Auto rotation: swap tired (<${T.TIRED}) starters for fresh bench`)}</span></label>
      <label className="row sm" style={{ gap: 8, marginTop: 4 }}><input type="checkbox" checked={ts.autoVenue} onChange={(e) => mut((x: G.Save) => T.setAuto(x, { autoVenue: e.target.checked }))} /><span>{L('İç saha/deplasman şablonunu maçtan önce otomatik uygula', 'Auto-apply the home/away template before the match')}</span></label></div>
    <div className="card"><b>{L('Forma numarası', 'Shirt numbers')}</b><div className="sm mut">{L('Benzersiz 1–99. Ayrılan oyuncunun numarası serbest kalır.', 'Unique 1–99. A departed player frees their number.')}</div>
      {[...s.players].sort((a, b) => (nums[a.id] ?? 999) - (nums[b.id] ?? 999)).map((p) => <div key={p.id} className="row sm" style={{ marginTop: 4, gap: 6 }}><span style={{ width: 34, fontWeight: 700 }}>{nums[p.id] ?? '—'}</span><span className="sp">{p.name} • {p.position}</span>
        <input className="inp" inputMode="numeric" style={{ width: 56, minHeight: 36 }} aria-label={`${p.name} ${L('numara', 'number')}`} value={edit[p.id] ?? ''} placeholder={L('Yeni', 'New')} onChange={(e) => setEdit({ ...edit, [p.id]: e.target.value.replace(/\D/g, '').slice(0, 2) })} />
        <button className="btn sec sm" onClick={() => { const r = mut((x: G.Save) => T.setNumber(x, p.id, Number(edit[p.id]))); if (r.ok) setEdit({ ...edit, [p.id]: '' }); else notify(err(r.err)); }}>{L('Düzenle', 'Edit')}</button></div>)}</div>
  </Page>;
}
