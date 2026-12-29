import { hintGain } from '../game/earnLog';
// V4.0.6 Aşama 4 — Ayarlar > Hediye Kodu Kullan. Sunucu otoritesi: ödül sunucuda "hak" olarak yazılır, burada uygulanır ve claim edilir (idempotent).
import { useEffect, useRef, useState } from 'react';
import * as G from '../game/state';
import * as Packs from '../game/packs';
import { api } from '../game/online';
import { getLang } from '../i18n';
import { useStore } from '../game/store';
import { Page } from './main';
import { GiftList } from '../ui/GiftPopup';

const L = (tr: string, en: string) => (getLang() === 'tr' ? tr : en);
interface Rw { type: string; amount?: number; pack?: string }
interface Ent { id: string; title: string; code: string; at: number; rewards: Rw[]; claimed: boolean }
const ERR: Record<string, [string, string]> = {
  invalid_code: ['Kod geçersiz.', 'Invalid code.'], expired: ['Bu kodun süresi dolmuş.', 'This code has expired.'], not_started: ['Bu kod henüz başlamadı.', 'This code has not started yet.'], limit_full: ['Bu kodun kullanım limiti dolmuş.', 'This code has reached its limit.'],
  already_used: ['Bu kodu zaten kullandın.', 'You already used this code.'], not_eligible: ['Bu kod hesabın için geçerli değil.', 'This code is not available for your account.'], guest_blocked: ['Hediye kodu için hesap girişi gerekir.', 'Sign in to use gift codes.'], rate_limited: ['Çok fazla hatalı deneme. Biraz bekle.', 'Too many wrong attempts. Wait a bit.'],
};
export const rwText = (r: Rw) => r.type === 'gold' ? `${r.amount} ${L('Altın', 'Gold')}` : r.type === 'diamonds' ? `${r.amount} ${L('Elmas', 'Diamonds')}` : r.type === 'money' ? `${(r.amount || 0).toLocaleString('tr-TR')} Altın` : r.type === 'xp' ? `${r.amount} ${L('Menajer EXP', 'Manager XP')}` : `${r.amount ?? 1}× ${r.pack} ${L('paket', 'pack')}`;
/** Ödülü yerel kayda uygular (para istemcide tutulur); yalnızca sunucu hakkından gelir. */
export function applyRewards(s: G.Save, rs: Rw[], eid: string) {
  const m0 = s.money, d0 = s.diamonds;
  for (const r of rs) { const n = r.amount ?? 1; if (r.type === 'gold') Packs.addGold(s, n); else if (r.type === 'diamonds') s.diamonds += n; else if (r.type === 'money') s.money += n; else if (r.type === 'xp') G.addXp(s, n); else if (r.type === 'pack') for (let i = 0; i < n; i++) Packs.grantPack(s, r.pack as any, `promo:${eid}`); }
  hintGain('gift', s.money - m0, s.diamonds - d0);
}
export function GiftCodeScreen() {
  const s = useStore((x) => x.save as G.Save), mut = useStore((x) => x.mutate), notify = useStore((x) => x.notify);
  const [code, setCode] = useState(''); const [busy, setBusy] = useState(false); const [err, setErr] = useState(''); const [hist, setHist] = useState<Ent[] | null>(null); const [won, setWon] = useState<Ent | null>(null); const op = useRef('');
  const apply = async (e: Ent) => { const c = await api<any>('POST', '/api/promo/claim', { id: e.id }); if (c.ok && !c.data.replay) mut((x: G.Save) => { applyRewards(x, e.rewards, e.id); }); return c.ok; };
  const load = async () => { const r = await api<any>('GET', '/api/promo/history?v=2'); if (!r.ok) { setHist([]); return; } const l: Ent[] = r.data.items || []; for (const e of l.filter((x) => !x.claimed)) await apply(e); setHist((await api<any>('GET', '/api/promo/history?v=2')).data?.items || l); };
  useEffect(() => { if (!s.guest) void load(); else setHist([]); }, []);
  const use = async () => {
    if (busy) return; const c = code.trim(); if (c.length < 4) return setErr(L('Kodu yaz.', 'Enter a code.')); setBusy(true); setErr(''); if (!op.current) op.current = 'op-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
    const r = await api<any>('POST', '/api/promo/redeem', { code: c, opId: op.current });
    if (!r.ok) { setBusy(false); const k = r.data?.error as string; if (r.status && r.status >= 500 || !k) return setErr(L('Sunucuya ulaşılamadı. İnternetini kontrol et; ödül çevrimdışı verilmez.', 'Server unreachable. Rewards are never granted offline.')); op.current = ''; return setErr((ERR[k] || ERR.invalid_code)[getLang() === 'tr' ? 0 : 1]); }
    const e: Ent = r.data.ent; op.current = ''; await apply(e); setWon(e); setCode(''); setBusy(false); notify(L('Hediye kodu kullanıldı!', 'Gift code redeemed!')); void load();
  };
  return <Page title={L('Hediyeler', 'Gifts')} back>
    {s.guest && <div className="card muted">{L('Hediye kodu kullanmak için hesabınla giriş yapmalısın (misafir hesaplar kullanamaz).', 'Sign in to use gift codes (guest accounts cannot).')}</div>}
    <div className="card"><div className="row" style={{ gap: 8 }}><input aria-label={L('Hediye kodu', 'Gift code')} value={code} maxLength={24} autoCapitalize="characters" autoComplete="off" placeholder={L('KODU YAZ', 'ENTER CODE')} onChange={(e) => setCode(e.target.value.toUpperCase())} onKeyDown={(e) => e.key === 'Enter' && void use()} style={{ flex: 1, minHeight: 44, letterSpacing: 2, textAlign: 'center' }} disabled={s.guest} /><button className="btn" style={{ minHeight: 44 }} disabled={busy || s.guest || code.trim().length < 4} title={s.guest ? L('Misafir hesap kullanamaz', 'Guests cannot') : code.trim().length < 4 ? L('Önce kodu yaz', 'Enter a code first') : ''} onClick={() => void use()}>{busy ? '…' : L('Kullan', 'Redeem')}</button></div>
      {err && <p role="alert" style={{ color: '#ef4444', margin: '8px 0 0' }}>{err}</p>}<p className="muted" style={{ fontSize: 12, margin: '8px 0 0' }}>{L('Kodlar büyük/küçük harfe duyarlı değildir. Ödüller sunucu tarafından doğrulanır.', 'Codes are case-insensitive. Rewards are verified by the server.')}</p></div>
    {won && <div className="card gc-won" role="status"><b>🎁 {won.title}</b><div className="gc-rw">{won.rewards.map((r, i) => <span key={i} className="gc-chip" style={{ animationDelay: `${i * 160}ms` }}>{rwText(r)}</span>)}</div><button className="btn sec" onClick={() => setWon(null)}>{L('Tamam', 'OK')}</button></div>}
    <GiftList />
    <div className="card"><b>{L('Kullanım geçmişi', 'History')}</b>{hist === null && <p className="muted">…</p>}{hist && !hist.length && <p className="muted">{L('Henüz hediye kodu kullanmadın.', 'No codes used yet.')}</p>}{hist?.map((e) => <div key={e.id} className="gc-h"><div><b>{e.title}</b><small className="muted"> · {e.code} · {new Date(e.at).toLocaleString(getLang() === 'tr' ? 'tr-TR' : 'en-GB')}</small></div><div>{e.rewards.map(rwText).join(' • ')}{!e.claimed && <small> ({L('uygulanıyor', 'applying')})</small>}</div></div>)}</div>
  </Page>;
}
