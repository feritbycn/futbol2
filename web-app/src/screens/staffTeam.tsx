// V4.0.6 — Ayarlar > Yönetim Ekibi. Herkese: halka açık yetkili listesi. Kurucuya: Yetki Yönetimi, İşlem Geçmişi (+ sonraki aşamalarda Ceza/Onay/Performans).
import { useEffect, useState } from 'react';
import { getLang } from '../i18n';
import { api } from '../game/online';
import { useStaff, refreshMe } from '../game/staffRoles';
import { Page } from './main';
import { Modal } from '../ui/common';
import { RoleTag } from '../ui/RoleTag';
import { raise } from '../game/alerts';

const ROLES: [string, string, string][] = [['manager', 'Yönetici', 'Manager'], ['admin', 'Admin', 'Admin'], ['mod', 'Moderatör', 'Moderator'], ['support', 'Destek', 'Support']];
type Tab = 'team' | 'roles' | 'hist';
export function StaffTeamScreen() {
  const tr = getLang() === 'tr'; const me = useStaff((s) => s.me); const [tab, setTab] = useState<Tab>('team'); const [team, setTeam] = useState<any[] | null>(null); const [err, setErr] = useState('');
  const load = async () => { const r = await api('GET', '/api/roles/team'); if (r.ok) { setTeam(r.data.team); setErr(''); } else setErr(r.status === 401 ? (tr ? 'Bu özellik için çevrimiçi hesap gerekir.' : 'An online account is required.') : (tr ? 'Liste alınamadı.' : 'Could not load.')); };
  useEffect(() => { void refreshMe(); void load(); const i = setInterval(() => { if (!document.hidden) { void refreshMe(); void load(); } }, 30_000); return () => clearInterval(i); }, []);
  useEffect(() => { if (!me?.founder && tab !== 'team') setTab('team'); }, [me?.founder, tab]);
  return <Page title={tr ? 'Yönetim Ekibi' : 'Staff Team'} back><div className="stf">
    {me?.role && <div className="card sm"><RoleTag tag={me.label ? { label: me.label, color: '#e8b923' } : null} /> {tr ? 'Rolün' : 'Your role'}: <b>{me.label}</b> · {tr ? 'yetki' : 'perms'}: {me.perms.length}</div>}
    {me?.founder && <div className="stf-tabs" role="tablist">{([['team', 'Ekip', 'Team'], ['roles', 'Yetki Yönetimi', 'Roles'], ['hist', 'İşlem Geçmişi', 'History']] as const).map(([k, a, b]) => <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{tr ? a : b}</button>)}</div>}
    {tab === 'team' && (err ? <div className="card sm mut">{err} <button className="btn sm sec" onClick={load}>{tr ? 'Tekrar dene' : 'Retry'}</button></div> : team === null ? <div className="card sm mut">{tr ? 'Yükleniyor…' : 'Loading…'}</div> : team.length === 0 ? <div className="card sm mut">{tr ? 'Henüz görevli yok.' : 'No staff yet.'}</div> : <div className="stf-grid">{team.map((m) => <div key={m.id} className="stf-c"><RoleTag tag={m} /><div className="sp"><b>{m.username}</b>{m.duty && <div className="sm mut">{m.duty}</div>}</div></div>)}</div>)}
    {tab === 'roles' && me?.founder && <Roles />}
    {tab === 'hist' && me?.founder && <Hist />}
  </div></Page>;
}
function Roles() {
  const tr = getLang() === 'tr'; const [q, setQ] = useState(''); const [found, setFound] = useState<any[]>([]); const [members, setMembers] = useState<any[]>([]); const [sel, setSel] = useState<{ u: any; act: 'assign' | 'remove' | 'suspend' | 'resume' } | null>(null);
  const load = async () => { const r = await api('GET', '/api/roles/members'); if (r.ok) setMembers(r.data.members); }; useEffect(() => { void load(); }, []);
  const search = async () => { const r = await api('GET', `/api/roles/search?q=${encodeURIComponent(q)}`); setFound(r.ok ? r.data.users : []); };
  const row = (u: any) => <div key={u.id} className="stf-c"><RoleTag tag={u.role ? { label: u.role.toUpperCase(), color: '#9db3de' } : null} /><div className="sp"><b>{u.username}</b> <small className="mut">#{u.id}</small>{u.since ? <div className="sm mut">{new Date(u.since).toLocaleDateString()} · {u.by || ''}{u.status === 'suspended' ? (tr ? ' · askıda' : ' · suspended') : ''}</div> : null}
    {u.fixed ? <div className="sm mut">{tr ? 'Kurucu (sabit hesap)' : 'Founder (fixed)'}</div> : <div className="stf-act"><button className="btn sm" onClick={() => setSel({ u, act: 'assign' })}>{u.role ? (tr ? 'Rolü değiştir' : 'Change') : (tr ? 'Rol ata' : 'Assign')}</button>{u.role && <><button className="btn sm sec" onClick={() => setSel({ u, act: u.status === 'suspended' ? 'resume' : 'suspend' })}>{u.status === 'suspended' ? (tr ? 'Etkinleştir' : 'Resume') : (tr ? 'Askıya al' : 'Suspend')}</button><button className="btn sm danger" onClick={() => setSel({ u, act: 'remove' })}>{tr ? 'Kaldır' : 'Remove'}</button></>}</div>}</div></div>;
  return <><div className="card"><div className="row" style={{ gap: 6 }}><input className="sp" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && search()} placeholder={tr ? 'Kullanıcı adı veya ID ara' : 'Search name or ID'} aria-label="search" style={{ minHeight: 40 }} /><button className="btn sm" onClick={search}>{tr ? 'Ara' : 'Search'}</button></div>
    {found.length > 0 && <div className="stf-grid" style={{ marginTop: 8 }}>{found.map(row)}</div>}</div>
    <div className="card"><b>{tr ? 'Mevcut görevliler' : 'Current staff'} ({members.length})</b><div className="stf-grid" style={{ marginTop: 6 }}>{members.map(row)}</div></div>
    {sel && <RoleModal sel={sel} onClose={() => setSel(null)} onDone={() => { setSel(null); void load(); void search(); }} />}</>;
}
function RoleModal({ sel, onClose, onDone }: { sel: { u: any; act: string }; onClose: () => void; onDone: () => void }) {
  const tr = getLang() === 'tr'; const [role, setRole] = useState(sel.u.role && sel.u.role !== 'founder' ? sel.u.role : 'mod'); const [reason, setReason] = useState(''); const [duty, setDuty] = useState(sel.u.duty || ''); const [busy, setBusy] = useState(false); const [msg, setMsg] = useState('');
  const go = async () => { if (reason.trim().length < 3) return setMsg(tr ? 'Gerekçe en az 3 karakter olmalı.' : 'Reason needed.'); setBusy(true); const body: any = { userId: sel.u.id, reason: reason.trim(), confirm: true };
    const r = sel.act === 'assign' ? await api('POST', '/api/roles/assign', { ...body, role, duty: duty || undefined }) : sel.act === 'remove' ? await api('POST', '/api/roles/remove', body) : await api('POST', '/api/roles/suspend', { ...body, on: sel.act === 'suspend' }); setBusy(false);
    if (r.ok) { raise({ key: `role:${Date.now()}`, sev: 'info' as any, cat: 'system' as any, title: tr ? 'İşlem tamamlandı' : 'Done', msg: tr ? `${sel.u.username}: işlem kaydedildi.` : `${sel.u.username}: saved.` }); onDone(); } else setMsg(`${tr ? 'Hata' : 'Error'}: ${r.data?.error || r.status}`); };
  return <Modal onClose={onClose}><h3 style={{ marginTop: 0 }}>{sel.u.username} — {sel.act === 'assign' ? (tr ? 'Rol ata/değiştir' : 'Assign role') : sel.act === 'remove' ? (tr ? 'Yetkiyi kaldır' : 'Remove') : sel.act === 'suspend' ? (tr ? 'Geçici askıya al' : 'Suspend') : (tr ? 'Yeniden etkinleştir' : 'Resume')}</h3>
    {sel.act === 'assign' && <><div className="seg">{ROLES.map(([k, a, b]) => <button key={k} className={role === k ? 'on' : ''} onClick={() => setRole(k)}>{tr ? a : b}</button>)}</div><input value={duty} maxLength={60} onChange={(e) => setDuty(e.target.value)} placeholder={tr ? 'Görev tanımı (isteğe bağlı)' : 'Duty (optional)'} style={{ minHeight: 40, width: '100%', marginTop: 8 }} /></>}
    <input value={reason} maxLength={300} onChange={(e) => setReason(e.target.value)} placeholder={tr ? 'Gerekçe (zorunlu)' : 'Reason (required)'} aria-label="reason" style={{ minHeight: 40, width: '100%', marginTop: 8 }} />
    {msg && <p className="sm" style={{ color: 'var(--red)' }}>{msg}</p>}
    <div className="row" style={{ gap: 8, marginTop: 10 }}><button className="btn sec sp" onClick={onClose}>{tr ? 'Vazgeç' : 'Cancel'}</button><button className="btn sp" disabled={busy} onClick={go}>{busy ? '…' : (tr ? 'Onayla' : 'Confirm')}</button></div></Modal>;
}
function Hist() {
  const tr = getLang() === 'tr'; const [h, setH] = useState<any[] | null>(null); useEffect(() => { void api('GET', '/api/roles/history').then((r) => setH(r.ok ? r.data.history : [])); }, []);
  const A: Record<string, string> = { assign: 'Atama', change: 'Değişiklik', suspend: 'Askıya alma', resume: 'Etkinleştirme', remove: 'Kaldırma', edit: 'Düzenleme', expire: 'Süre doldu' };
  return <div className="card">{h === null ? <span className="sm mut">…</span> : h.length === 0 ? <span className="sm mut">{tr ? 'Kayıt yok.' : 'No records.'}</span> : h.map((x) => <div key={x.n} className="sm" style={{ padding: '4px 0', borderBottom: '1px solid #ffffff14' }}><b>{tr ? A[x.action] : x.action}</b> #{x.uid} · {new Date(x.at).toLocaleString()} · {x.byName}<br /><span className="mut">{x.before?.role || '—'} → {x.after?.role || '—'} · {x.reason}</span></div>)}</div>;
}
