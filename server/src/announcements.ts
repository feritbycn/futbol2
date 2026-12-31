// V4.3.112 — Merkezi duyuru yönetimi. Duyurular sunucuda saklanır; yayın/bitiş SUNUCU saatiyle belirlenir; hedef sayfa izinli iç rotalara karşı doğrulanır;
// metinler temizlenir; her oluşturma/değişiklik/yayın/kapatma denetim kaydına yazılır. Moderatör alımı duyurusu, mevcut alım ayarından (açık/kapalı) OTOMATİK türetilir.
import express from 'express';
import type { Store } from './store';

export const ANN_KINDS = ['mod', 'update', 'tournament', 'event', 'maintenance', 'gift', 'general'] as const;
export type AnnKind = (typeof ANN_KINDS)[number];
export const ANN_ICONS = ['megaphone', 'modshield', 'trophy', 'gift', 'wrench', 'star', 'calendar', 'info', 'ball', 'bell'] as const;
/** Duyurunun açabileceği, oyunda var olan iç sayfalar (dışarı bağlantı yok). */
export const ANN_ROUTES: Record<string, string> = {
  home: 'Ana Sayfa', communityVote: 'Topluluk Oylaması', notifications: 'Bildirimler', modApply: 'Moderatör Başvurusu', feedback: 'Hata ve Öneri', team: 'Takımım', tactics: 'Taktik', league: 'Lig', matches: 'Maçlar', transfer: 'Transfer', training: 'Antrenman',
  market: 'Pazar', gmarket: 'Global Pazar', packs: 'Paketler', store: 'Mağaza', shop: 'Mağaza (altın)', starter: 'Günlük Hediyeler', giftCode: 'Hediye Kodu', seasonPass: 'Sezon Kartı', calendar: 'Takvim', cups: 'Kupalar',
  prizes: 'Ödüller', achievements: 'Başarımlar', goals: 'Hedefler', ranking: 'Sıralamalar', clanDiscover: 'Klan Keşfet', friends: 'Arkadaşlarım', community: 'Topluluk', news: 'Haberler', stadium: 'Stadyum', finance: 'Finans', more: 'Daha Fazla', arena: 'Online Arena', guide: 'Rehber', settings: 'Ayarlar',
};
export interface Ann {
  id: string; kind: AnnKind; title: string; short: string; detail: string; icon: string; image: string; label: string; labelNotif: string; route: string;
  startAt: number; endAt: number; priority: number; home: boolean; notif: boolean; active: boolean; publishedAt: number; rev: number; createdAt: number; updatedAt: number; by: string; auto?: boolean;
}
export interface AnnLog { at: number; by: string; action: string; id: string; title: string; note?: string }
type Err = { error: string };
const clean = (v: any, max: number) => String(v ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').replace(/<[^>]*>/g, '').replace(/[<>]/g, '').replace(/javascript:/gi, '').replace(/[ \t]+/g, ' ').trim().slice(0, max);
const n = (v: any, lo: number, hi: number, d: number) => { const x = Number(v); return Number.isFinite(x) ? Math.min(hi, Math.max(lo, Math.round(x))) : d; };
const IMG_RE = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/;
export const MOD_ANN_ID = 'sys-modrecruit';

export class AnnouncementService {
  audit?: (e: Record<string, any>) => void | Promise<void>;
  /** Moderatör alımı açık mı (mevcut alım ayarlarından). */
  modOpen?: () => Promise<boolean>;
  /** V4.3.204: şu an aktif bir topluluk oylaması var mı. */
  voteOpen?: () => Promise<boolean>;
  private lockP: Promise<unknown> = Promise.resolve();
  constructor(private store: Store, private now: () => number = Date.now) {}
  private lock<T>(f: () => Promise<T>): Promise<T> { const r = this.lockP.then(f, f); this.lockP = r.catch(() => undefined); return r; }
  private au(path: string, by: string, target: string, reason: string, before: any, after: any) { try { void this.audit?.({ method: 'GAME', path, admin: by, target, reason: String(reason || '').slice(0, 300), before, after, status: 200 }); } catch { /* denetim hatası işlemi bozmaz */ } }
  private async all(): Promise<Ann[]> { return ((await this.store.kvGet('ann:list')) as Ann[] | undefined) || []; }
  private async save(l: Ann[]) { await this.store.kvPut('ann:list', l); }
  async logs(): Promise<AnnLog[]> { return (((await this.store.kvGet('ann:log')) as AnnLog[] | undefined) || []).slice().reverse(); }
  private async log(by: string, action: string, a: { id: string; title: string }, note?: string) { const l = ((await this.store.kvGet('ann:log')) as AnnLog[] | undefined) || []; l.push({ at: this.now(), by, action, id: a.id, title: a.title, note }); await this.store.kvPut('ann:log', l.slice(-500)); this.au(`announce.${action}`, by, a.id, note || a.title, null, { title: a.title }); }
  isLive(a: Ann, t = this.now()) { return a.active && a.startAt <= t && (a.endAt === 0 || t < a.endAt); }

  /** Doğrulanmış, temiz kayıt üretir (oluşturma ve düzenleme ortak). */
  private build(p: any, base: Partial<Ann>): Ann | Err {
    const kind = (p.kind ?? base.kind ?? 'general') as AnnKind; if (!ANN_KINDS.includes(kind)) return { error: 'invalid:kind' };
    const title = clean(p.title ?? base.title, 80); if (title.length < 3) return { error: 'invalid:title' };
    const short = clean(p.short ?? base.short, 140); if (!short) return { error: 'invalid:short' };
    const detail = clean(p.detail ?? base.detail ?? '', 800) || short;
    const icon = String(p.icon ?? base.icon ?? 'megaphone'); if (!(ANN_ICONS as readonly string[]).includes(icon)) return { error: 'invalid:icon' };
    let image = p.image !== undefined ? String(p.image || '') : base.image || ''; if (image && (!IMG_RE.test(image) || image.length > 200_000)) return { error: 'invalid:image' };
    const label = clean(p.label ?? base.label ?? 'İncele', 24) || 'İncele'; const labelNotif = clean(p.labelNotif ?? base.labelNotif ?? '', 24) || label;
    const route = String(p.route ?? base.route ?? 'home'); if (!(route in ANN_ROUTES)) return { error: 'invalid:route' };
    const startAt = p.startAt !== undefined ? n(p.startAt, 0, 4_102_444_800_000, 0) : base.startAt ?? 0; const endAt = p.endAt !== undefined ? n(p.endAt, 0, 4_102_444_800_000, 0) : base.endAt ?? 0;
    if (endAt && startAt && endAt <= startAt) return { error: 'invalid:dates' };
    const priority = n(p.priority ?? base.priority, 0, 3, 1);
    const flag = (k: 'home' | 'notif') => (p[k] !== undefined ? p[k] === true || p[k] === 1 || p[k] === '1' : base[k] ?? true);
    return { id: base.id || '', kind, title, short, detail, icon, image, label, labelNotif, route, startAt, endAt, priority, home: flag('home'), notif: flag('notif'), active: base.active ?? false, publishedAt: base.publishedAt ?? 0, rev: base.rev ?? 0, createdAt: base.createdAt ?? 0, updatedAt: base.updatedAt ?? 0, by: base.by ?? '' };
  }
  async create(p: any, by: string): Promise<{ ok: true; ann: Ann } | Err> {
    return this.lock(async () => {
      const t = this.now(); const a = this.build(p || {}, {}); if ('error' in a) return a; const l = await this.all(); if (l.length >= 200) return { error: 'limit' };
      a.id = `a${t.toString(36)}${Math.floor(Math.random() * 1e4).toString(36)}`; a.createdAt = t; a.updatedAt = t; a.by = by; a.active = false; a.rev = 1;
      l.push(a); await this.save(l); await this.log(by, 'create', a); return { ok: true as const, ann: a };
    });
  }
  async update(id: string, p: any, by: string): Promise<{ ok: true; ann: Ann } | Err> {
    return this.lock(async () => {
      const l = await this.all(); const i = l.findIndex((x) => x.id === id); if (i < 0) return { error: 'unknown' }; const a = this.build(p || {}, l[i]); if ('error' in a) return a;
      a.updatedAt = this.now(); a.rev = l[i].rev + 1; l[i] = a; await this.save(l); await this.log(by, 'update', a); return { ok: true as const, ann: a };
    });
  }
  /** Yayınla (active=true; yayın saati yeniden başlar → kullanıcılara yeni duyuru olarak bir kez bildirilir) veya kapat. */
  async setActive(id: string, on: boolean, by: string): Promise<{ ok: true; ann: Ann } | Err> {
    return this.lock(async () => {
      const l = await this.all(); const i = l.findIndex((x) => x.id === id); if (i < 0) return { error: 'unknown' }; const a = l[i]; if (a.active === on) return { ok: true as const, ann: a };
      a.active = on; a.updatedAt = this.now(); if (on) a.publishedAt = Math.max(a.startAt || 0, this.now()); await this.save(l); await this.log(by, on ? 'publish' : 'deactivate', a); return { ok: true as const, ann: a };
    });
  }
  async remove(id: string, by: string): Promise<{ ok: true } | Err> {
    return this.lock(async () => { const l = await this.all(); const a = l.find((x) => x.id === id); if (!a) return { error: 'unknown' }; await this.save(l.filter((x) => x.id !== id)); await this.log(by, 'delete', a); return { ok: true as const }; });
  }
  /** Otomatik moderatör alımı duyurusu (kayıt yok; alım ayarından türetilir). */
  private async modAnn(): Promise<Ann | null> {
    const open = (await this.modOpen?.().catch(() => false)) || false; const st = (await this.store.kvGet('ann:modstate')) as { open: boolean; at: number } | undefined; const t = this.now();
    if (!st || st.open !== open) { await this.store.kvPut('ann:modstate', { open, at: t }); await this.log('sistem', open ? 'auto-activate' : 'auto-deactivate', { id: MOD_ANN_ID, title: 'Moderatör Alımları Başladı!' }); }
    if (!open) return null; const at = ((await this.store.kvGet('ann:modstate')) as { at: number }).at;
    return { id: MOD_ANN_ID, kind: 'mod', title: 'Moderatör Alımları Başladı!', short: 'Başvuru koşullarını incele.', detail: 'Topluluğumuza katılmak için başvuru koşullarını incele.', icon: 'modshield', image: '', label: 'Başvuru Yap', labelNotif: 'Başvuruya Git', route: 'modApply', startAt: at, endAt: 0, priority: 2, home: true, notif: true, active: true, publishedAt: at, rev: 1, createdAt: at, updatedAt: at, by: 'sistem', auto: true };
  }
  /** Oyuncuya görünen aktif duyurular (sunucu saatiyle), öncelik sonra yayın zamanı sırasıyla. */
  async active(): Promise<{ now: number; items: Omit<Ann, 'by'>[] }> {
    const t = this.now(); const l = (await this.all()).filter((a) => this.isLive(a, t)); const m = await this.modAnn(); if (m) l.push(m);
    l.sort((a, b) => b.priority - a.priority || b.publishedAt - a.publishedAt); /* V4.3.204: oylama aktif değilken ana sayfada oylama kartı olmaz; sistemin sonuç duyurusu yalnız bildirimlerde kalır (kayıt silinmez) */
    const vo = l.some((a) => a.route === 'communityVote') ? (await this.voteOpen?.().catch(() => false)) || false : false;
    return { now: t, items: l.map(({ by, ...x }) => (x.route !== 'communityVote' ? x : { ...x, voteOpen: vo, ...(!vo || by === 'sistem' ? { home: false } : {}) })) }; // V4.3.241: istemci, süren oylama yoksa oylama butonunu göstermez
  }
  /** Yönetim: tüm kayıtlar + durum etiketi. */
  async adminList(): Promise<{ now: number; items: (Ann & { state: string })[]; auto: Ann | null; routes: Record<string, string>; icons: readonly string[]; kinds: readonly string[] }> {
    const t = this.now(); const l = (await this.all()).map((a) => ({ ...a, state: !a.active ? 'draft' : a.startAt > t ? 'scheduled' : a.endAt && t >= a.endAt ? 'expired' : 'live' }));
    l.sort((a, b) => b.updatedAt - a.updatedAt); return { now: t, items: l, auto: await this.modAnn(), routes: ANN_ROUTES, icons: ANN_ICONS, kinds: ANN_KINDS };
  }
}
export function registerAnnouncements(app: express.Express, svc: AnnouncementService, auth: express.RequestHandler, admin: express.RequestHandler) {
  app.get('/api/announcements', auth, async (_q, r) => r.json(await svc.active()));
  const by = (q: express.Request) => String((q as any).admin?.name || 'admin'); const send = (r: express.Response, o: any) => r.status(o?.error ? (o.error === 'unknown' ? 404 : o.error === 'limit' ? 409 : 400) : 200).json(o);
  app.get('/admin/announcements', admin, async (_q, r) => r.json(await svc.adminList()));
  app.get('/admin/announcements/log', admin, async (_q, r) => r.json({ items: await svc.logs() }));
  app.post('/admin/announcements', admin, express.json({ limit: '400kb' }), async (q, r) => send(r, await svc.create(q.body, by(q))));
  app.put('/admin/announcements/:id', admin, express.json({ limit: '400kb' }), async (q, r) => send(r, await svc.update(String(q.params.id), q.body, by(q))));
  app.post('/admin/announcements/:id/publish', admin, async (q, r) => send(r, await svc.setActive(String(q.params.id), true, by(q))));
  app.post('/admin/announcements/:id/deactivate', admin, async (q, r) => send(r, await svc.setActive(String(q.params.id), false, by(q))));
  app.delete('/admin/announcements/:id', admin, async (q, r) => send(r, await svc.remove(String(q.params.id), by(q))));
}
