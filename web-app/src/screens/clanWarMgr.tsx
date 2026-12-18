// Klan savaş yönetimi (yalnız 'war' yetkisi olanlar görür): otomatik/manuel mod, otomatik ayarlar, manuel ekip kurma (dokunarak veya sürükle-bırak).
import React, { useEffect, useRef, useState } from 'react';
import { Select } from '../ui/Select';
import { getLang } from '../i18n';
import { api } from '../game/online';

const L = (tr: string, en: string) => (getLang() === 'tr' ? tr : en);
type Draft = { id?: string; name: string; size: 5 | 10; roster: number[]; queued?: boolean };
const ERR: Record<string, string> = { locked: 'Rakip araması sürerken ekip değiştirilemez. Önce aramayı iptal et.', bad_roster: 'Kadro geçersiz: oyuncu sayısı ekip boyutuna eşit olmalı.', player_busy: 'Bir oyuncu başka bir savaşta veya aramada.', forbidden: 'Bu işlem için savaş yetkin yok.', daily_limit: 'Günlük savaş sınırına ulaşıldı.', war_active: 'Klanın aynı anda yapabileceği savaş sayısına ulaşıldı.', not_found: 'Ekip bulunamadı; önce kaydet.', too_many: 'En fazla 8 ekip kaydedilebilir.' };
const msgOf = (e?: string) => (e && ERR[e]) || e || 'İşlem yapılamadı.';
const HOURS = Array.from({ length: 24 }, (_, i) => i);

export function WarMgr({ d, notify, onDone, TLogo }: { d: any; notify: (s: string) => void; onDone: () => void; TLogo: React.ComponentType<{ cr: any; size?: number }> }) {
  const mem: any[] = d.members || []; const byId = new Map<number, any>(mem.map((m) => [m.userId, m])); const ratings: Record<number, number> = d.ratings || {}; const extra: Record<number, any> = d.extra || {};
  const [drafts, setDrafts] = useState<Draft[]>(() => (d.drafts || []).map((x: any) => ({ ...x })));
  const [dirty, setDirty] = useState(false); const [busy, setBusy] = useState(false); const [sel, setSel] = useState<{ t: number | -1; u: number } | null>(null); const synced = useRef(JSON.stringify(d.drafts || []));
  useEffect(() => { const j = JSON.stringify(d.drafts || []); if (!dirty && j !== synced.current) { synced.current = j; setDrafts((d.drafts || []).map((x: any) => ({ ...x }))); } }, [d.drafts, dirty]);
  const a = d.auto || {}; const [cfg, setCfg] = useState({ size: a.size ?? 0, maxTeams: a.maxTeams ?? 2, perDay: a.perDay ?? 10, waitMin: a.waitMin ?? 15, from: a.from ?? 0, to: a.to ?? 0 }); const g = a.global || { maxTeams: 2, perDay: 10, minWait: 5 };
  const call = async (p: Promise<any>, ok: string) => { if (busy) return; setBusy(true); try { const r = await p; notify(r.ok ? ok : msgOf(r.data?.error)); if (r.ok) setDirty(false); return r.ok; } finally { setBusy(false); onDone(); } };
  const used = new Set(drafts.flatMap((x) => x.roster)); const power = (ids: number[]) => (ids.length ? Math.round((ids.reduce((s, u) => s + (ratings[u] || 0), 0) / ids.length) * 10) / 10 : 0);
  const mut = (f: (x: Draft[]) => Draft[]) => { setDrafts((x) => f(x.map((y) => ({ ...y, roster: [...y.roster] })))); setDirty(true); };
  const lockedT = (i: number) => !!drafts[i]?.queued;
  const place = (u: number, to: number) => mut((x) => { const t = x[to]; if (!t || t.queued || t.roster.includes(u) || t.roster.length >= t.size) return x; x.forEach((y) => { if (!y.queued) y.roster = y.roster.filter((z) => z !== u); }); t.roster.push(u); return x; });
  const tapPool = (u: number) => setSel((s) => (s && s.u === u ? null : { t: -1, u }));
  const tapMember = (t: number, u: number) => { if (lockedT(t)) return; if (!sel) return setSel({ t, u }); if (sel.u === u) return setSel(null);
    if (sel.t === -1) { mut((x) => { x[t].roster = x[t].roster.map((z) => (z === u ? sel.u : z)); x.forEach((y, i) => { if (i !== t && !y.queued) y.roster = y.roster.filter((z) => z !== sel.u); }); return x; }); return setSel(null); }
    if (lockedT(sel.t)) return setSel(null);
    mut((x) => { const A = x[sel.t].roster, B = x[t].roster; const ia = A.indexOf(sel.u), ib = B.indexOf(u); if (ia < 0 || ib < 0) return x; A[ia] = u; B[ib] = sel.u; return x; }); setSel(null); };
  const tapSlot = (t: number) => { if (!sel || lockedT(t)) return; if (sel.t === -1) place(sel.u, t); else { const u = sel.u, from = sel.t; mut((x) => { if (x[t].roster.length >= x[t].size || x[t].roster.includes(u)) return x; x[from].roster = x[from].roster.filter((z) => z !== u); x[t].roster.push(u); return x; }); } setSel(null); };
  const remove = (t: number, u: number) => lockedT(t) || mut((x) => { x[t].roster = x[t].roster.filter((z) => z !== u); return x; });
  const move = (t: number, i: number, dlt: number) => lockedT(t) || mut((x) => { const r = x[t].roster; const j = i + dlt; if (j < 0 || j >= r.length) return x; [r[i], r[j]] = [r[j], r[i]]; return x; });
  const addTeam = () => mut((x) => (x.length >= 8 ? x : [...x, { name: `Ekip ${x.length + 1}`, size: 5, roster: [] }]));
  const delTeam = (t: number) => lockedT(t) || mut((x) => x.filter((_, i) => i !== t));
  const save = () => call(api('PUT', '/api/war/teams', { teams: drafts.map((x) => ({ id: x.id, name: x.name, size: x.size, roster: x.roster })) }), L('Ekipler kaydedildi.', 'Teams saved.'));
  const send = async (t: number) => { const x = drafts[t]; if (dirty) { notify(L('Önce ekipleri kaydet.', 'Save the teams first.')); return; } await call(api('POST', '/api/war/queue', { size: x.size, roster: x.roster, teamId: x.id }), L('Rakip aranıyor; oyunu kapatsan da arama sürer. Kadro kilitlendi.', 'Searching. Roster locked.')); };
  const cancel = (t: number) => { const q = (d.queues || []).find((z: any) => z.tid === drafts[t].id); if (q) void call(api('POST', '/api/war/cancel', { id: q.id }), L('Arama iptal edildi; kadroyu düzenleyebilirsin.', 'Search cancelled.')); };
  const free = (m: any) => (extra[m.userId]?.avail ?? 'free') === 'free';
  const pool = mem.filter((m) => m.userId > 0 && !m.ai).sort((p, q) => Number(used.has(p.userId)) - Number(used.has(q.userId)) || (ratings[q.userId] || 0) - (ratings[p.userId] || 0));
  const auto = !!a.on;
  return <div className="cw-card cw-mgr">
    <div className="cw-mode"><div className="sp"><b>{L('Savaş yönetim modu', 'War management mode')}</b><br /><small className="mut">{auto ? L('Otomatik Savaş Yönetimi: sistem uygun üyelerden ekip kurar ve rakip arar.', 'Automatic: the system builds teams and finds opponents.') : L('Manuel Savaş Yönetimi: savaşları yetkililer başlatır; sistem kendiliğinden savaş açmaz.', 'Manual: officers start wars.')}</small></div>
      <button role="switch" aria-checked={auto} aria-label={L('Otomatik savaş başlat', 'Start wars automatically')} className={`cw-sw${auto ? ' on' : ''}`} disabled={busy || a.adminOff} onClick={() => call(api('PUT', '/api/war/auto', { on: !auto }), !auto ? L('Otomatik savaş açıldı.', 'Automatic wars on.') : L('Otomatik savaş kapandı. Süren savaşlar normal sonuçlanır.', 'Automatic wars off. Running wars finish normally.'))}><i /></button></div>
    <div className="row" style={{ gap: 6, marginTop: 6 }}><span className={`cw-pill${auto ? ' on' : ''}`}>{auto ? L('Otomatik Savaş Yönetimi', 'Automatic') : L('Manuel Savaş Yönetimi', 'Manual')}</span>{a.adminOff && <small className="mut">{L('Yönetim bu klan için otomatik savaşı kapattı.', 'Disabled by admin.')}</small>}</div>
    {auto && <div className="cw-set">
      <label><span>{L('Savaş türü', 'Type')}</span><Select value={cfg.size} onChange={(e) => setCfg({ ...cfg, size: Number(e.target.value) })}><option value={5}>5v5</option><option value={10}>10v10</option><option value={0}>{L('Üye sayısına göre otomatik', 'By member count')}</option></Select></label>
      <label><span>{L('Aynı anda en çok ekip', 'Max teams at once')} (≤{g.maxTeams})</span><input type="number" min={1} max={g.maxTeams} value={cfg.maxTeams} onChange={(e) => setCfg({ ...cfg, maxTeams: Number(e.target.value) })} /></label>
      <label><span>{L('Günlük en çok savaş', 'Max wars per day')} (≤{g.perDay})</span><input type="number" min={1} max={g.perDay} value={cfg.perDay} onChange={(e) => setCfg({ ...cfg, perDay: Number(e.target.value) })} /></label>
      <label><span>{L('Savaşlar arası bekleme (dk)', 'Wait between wars (min)')} (≥{g.minWait})</span><input type="number" min={g.minWait} max={720} value={cfg.waitMin} onChange={(e) => setCfg({ ...cfg, waitMin: Number(e.target.value) })} /></label>
      <label><span>{L('Çalışma saatleri (başlangıç – bitiş)', 'Active hours')}</span><span className="row" style={{ gap: 6 }}><Select value={cfg.from} onChange={(e) => setCfg({ ...cfg, from: Number(e.target.value) })}>{HOURS.map((h) => <option key={h} value={h}>{String(h).padStart(2, '0')}:00</option>)}</Select><Select value={cfg.to} onChange={(e) => setCfg({ ...cfg, to: Number(e.target.value) })}>{HOURS.map((h) => <option key={h} value={h}>{String(h).padStart(2, '0')}:00</option>)}</Select></span><small className="mut">{L('Başlangıç ve bitiş aynıysa 7/24 çalışır.', 'Same start and end = all day.')}</small></label>
      <button className="btn sm" disabled={busy} onClick={() => call(api('PUT', '/api/war/auto', cfg), L('Otomatik savaş ayarları kaydedildi.', 'Saved.'))}>{L('Ayarları kaydet', 'Save settings')}</button>
      <p className="sm mut">{L('Üyeler dengeli rotasyonla seçilir, savaşa katılmak istemeyenler seçilmez, eksik kadroyla savaş başlatılmaz. Limitler yönetimin belirlediği genel sınırları aşamaz.', 'Members are rotated fairly; opted-out members are skipped; incomplete teams never start.')}</p>
    </div>}
    {!auto && <div className="cw-teams">
      <div className="row" style={{ alignItems: 'center', gap: 8 }}><b className="sp">{L('Savaş ekipleri', 'War teams')}</b><button className="btn sec sm" onClick={addTeam} disabled={drafts.length >= 8}>+ {L('Ekip ekle', 'Add team')}</button><button className="btn sm" onClick={save} disabled={busy || !dirty}>{L('Kaydet', 'Save')}</button></div>
      <p className="sm mut">{L('Oyuncuya dokun, sonra ekibin boş yerine ya da değiştirmek istediğin oyuncuya dokun. Bilgisayarda sürükleyip bırakabilirsin. Rakip araması başlayınca kadro kilitlenir.', 'Tap a player, then a slot or another player. Drag and drop works on desktop. Roster locks while searching.')}</p>
      {drafts.length === 0 && <p className="sm mut">{L('Henüz ekip yok. “Ekip ekle” ile başla.', 'No teams yet.')}</p>}
      {drafts.map((t, i) => <div key={t.id || `n${i}`} className={`cw-team${t.queued ? ' lock' : ''}`} onDragOver={(e) => e.preventDefault()} onDrop={(e) => { const u = Number(e.dataTransfer.getData('text/plain')); if (u) place(u, i); }}>
        <div className="row" style={{ gap: 6, alignItems: 'center' }}><input className="cw-tn" value={t.name} maxLength={24} disabled={!!t.queued} onChange={(e) => mut((x) => { x[i].name = e.target.value; return x; })} aria-label={L('Ekip adı', 'Team name')} />
          <Select value={t.size} disabled={!!t.queued} onChange={(e) => mut((x) => { x[i].size = Number(e.target.value) as 5 | 10; x[i].roster = x[i].roster.slice(0, x[i].size); return x; })}><option value={5}>5v5</option><option value={10}>10v10</option></Select>
          <span className="cw-pw"><b>{power(t.roster)}</b><small className="mut">{L('Güç', 'Power')} · {t.roster.length}/{t.size}</small></span><button className="btn sec sm" disabled={!!t.queued} onClick={() => delTeam(i)} aria-label={L('Ekibi sil', 'Delete')}>✕</button></div>
        <div className="cw-slots">{t.roster.map((u, k) => { const m = byId.get(u); const on = sel && sel.t === i && sel.u === u; return <div key={u} className={`cw-slot${on ? ' on' : ''}`}><button className="cw-slot-b" disabled={!!t.queued} onClick={() => tapMember(i, u)}><TLogo cr={m?.cr} size={24} /><span className="cw-nm">{m?.name || u}</span><b>{ratings[u] ?? '—'}</b></button>{!t.queued && <span className="cw-ord"><button aria-label={L('Yukarı', 'Up')} onClick={() => move(i, k, -1)}>▲</button><button aria-label={L('Aşağı', 'Down')} onClick={() => move(i, k, 1)}>▼</button><button aria-label={L('Çıkar', 'Remove')} onClick={() => remove(i, u)}>✕</button></span>}</div>; })}
          {!t.queued && t.roster.length < t.size && <button className={`cw-slot cw-empty${sel ? ' hot' : ''}`} onClick={() => tapSlot(i)}>+ {L('Oyuncu ekle', 'Add player')}</button>}</div>
        <div className="row" style={{ gap: 6, marginTop: 6 }}>{t.queued ? <><span className="cw-pill on">{L('Rakip aranıyor · kadro kilitli', 'Searching · locked')}</span><button className="btn sec sm" disabled={busy} onClick={() => cancel(i)}>{L('Aramayı iptal et', 'Cancel search')}</button></> : <button className="btn sm" disabled={busy || dirty || !t.id || t.roster.length !== t.size} onClick={() => send(i)}>{L('Savaşa gönder', 'Send to war')}</button>}{!t.queued && t.roster.length !== t.size && <small className="mut">{L('Kadro tamamlanmalı', 'Roster incomplete')}</small>}{!t.queued && dirty && <small className="mut">{L('Kaydedilmemiş değişiklik var', 'Unsaved changes')}</small>}</div></div>)}
      <b style={{ marginTop: 8, display: 'block' }}>{L('Oyuncular', 'Players')}</b>
      <div className="cw-cards">{pool.map((m) => { const x = extra[m.userId] || {}; const on = !!sel && sel.t === -1 && sel.u === m.userId; return <button key={m.userId} draggable className={`cw-pc${on ? ' on' : ''}${used.has(m.userId) ? ' used' : ''}`} onDragStart={(e) => e.dataTransfer.setData('text/plain', String(m.userId))} onClick={() => tapPool(m.userId)} aria-pressed={on}>
        <TLogo cr={m.cr} size={32} /><span className="sp"><b className="cw-nm">{m.name}</b><small className="mut">{L('Güç', 'Power')} {ratings[m.userId] ?? '—'} · {L('Menajer sv.', 'Mgr lv.')} {x.level ?? 1} · {L('Bu hafta', 'Week')}: {x.part ?? 0} {L('savaş', 'wars')}</small></span>
        <i className={`cw-av ${free(m) && !used.has(m.userId) ? 'ok' : 'no'}`}>{x.avail === 'busy' ? L('Savaşta', 'Busy') : x.avail === 'off' ? L('İstemiyor', 'Opted out') : used.has(m.userId) ? L('Ekipte', 'In team') : L('Uygun', 'Free')}</i></button>; })}</div>
    </div>}
  </div>;
}
