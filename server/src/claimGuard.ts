// V4.3.248 — Ödül alma isteklerinde istemcinin eklediği miktar/adet alanları YOK SAYILIR (ödülü her zaman sunucu kaydı belirler); böyle bir istek sessizce güvenlik kaydına yazılır.
// Gerçek uygulama bu alanları hiç göndermez. Oyuncunun gerçek hakkı kaybolmaz: istek normal işlenir ve kayıttaki ödül verilir.
import type express from 'express';
import type { SecIn } from './adminOps';
const PATHS = /^\/api\/(gifts\/claim|promo\/claim|feedback\/claim\/|rankings\/rewards\/|starter\/|shop\/grants\/claim|adpack\/|disc\/ad\/)/;
const KEYS = ['amount', 'qty', 'count', 'quantity', 'packs', 'reward', 'rewards', 'gold', 'diamonds', 'money', 'xp', 'price', 'gift', 'ovr', 'gen'];
const txt = (v: unknown): string | number => (typeof v === 'number' || typeof v === 'string' ? v : JSON.stringify(v)).toString().slice(0, 60);
const real = (d: any): string => { const l = d?.gift?.rewards || d?.rewards || (d?.item ? [{ type: 'Altın', amount: d.item.gold }, { type: 'Elmas', amount: d.item.diamonds }, { type: d.item.pack, amount: 1 }] : null) || (typeof d?.diamonds === 'number' ? [{ type: 'Elmas', amount: d.diamonds }] : null); return Array.isArray(l) ? l.filter((r: any) => r?.type && (r.amount ?? 1) > 0).map((r: any) => `${r.amount ?? 1} ${r.pack ? `${r.pack} paket` : ({ money: 'Altın', diamonds: 'Elmas', xp: 'EXP', pack: 'paket', player: 'futbolcu', product: 'ürün' } as any)[r.type] || r.type}`).join(', ').slice(0, 80) : 'kayıttaki ödül'; };
export function claimGuard(sec: (e: SecIn) => unknown): express.RequestHandler {
  return (q, res, next) => {
    if (q.method !== 'POST' || !q.body || typeof q.body !== 'object' || !PATHS.test(q.path)) return next(); const hit = KEYS.filter((k) => q.body[k] !== undefined && q.body[k] !== null); if (!hit.length) return next(); const claimed = hit.map((k) => txt(q.body[k])).join(' / ').slice(0, 80); for (const k of hit) delete q.body[k];
    const send = res.json.bind(res); (res as any).json = (d: any) => { const uid = (q as any).user?.id; if (uid) { const id = String(q.body?.id || q.path.split('/').pop() || '').slice(0, 60); void sec({ uid, kind: 'reward_tamper', op: 'Ödül alma', product: q.path.replace('/api/', '').slice(0, 40), server: res.statusCode < 400 ? real(d) : 'ödül yok', client: claimed, tx: id || undefined, dk: `${id}:${claimed}`, src: 'Ödül isteği', reason: 'İstekte ödül miktarı/adedi değiştirilmeye çalışılmış; sunucudaki ödül uygulandı', risk: 'high', result: 'blocked' }); } return send(d); }; next();
  };
}
