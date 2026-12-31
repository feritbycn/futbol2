// V4.3.260 — Yeni Özellikler ve Güncellemeler: kurucu tanımlar, güncel sürümü açan kullanıcı tanıtımı hesap + sürüm başına bir kez görür.
// Yayın saati SUNUCU saatidir. Hedef ekran yalnız oyunda var olan ekranlardan seçilir; kapalı/yayınlanmamış özellik veya eski uygulama sürümü için hiçbir şey dönmez.
import express from 'express';
import type { Store } from './store';
import { ANN_ROUTES } from './announcements';

export const ARENA_ROUTES: Record<string, string> = { arena: 'Online Arena (ana ekran)', 'arena/attack': 'Atak Arenası', 'arena/battles': 'Taktik Savaşları', 'arena/friendly': 'Dostluk Maçları', 'arena/training': 'Taktik Antrenmanı', 'arena/youth': 'Altyapı Ligi', 'arena/talent': 'Yetenek Avı', 'arena/rank': 'Arena Sıralaması', 'arena/history': 'Arena Maç Geçmişi' };
export const FEAT_ROUTES: Record<string, string> = { ...ARENA_ROUTES, ...Object.fromEntries(Object.entries(ANN_ROUTES).filter(([k]) => k !== 'arena')) };
export interface Feature { id: string; name: string; desc: string; nameEn: string; descEn: string; /** 'arena:<mod>' = oyundaki logo, ya da yüklenen görsel */ image: string; minVer: string; publishAt: number; route: string; btn: string; btnEn: string; on: boolean; tagDays: number; rev: number; at: number; by: string }
const IMG = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/; const VER = /^V?(\d{1,2})\.(\d{1,3})\.(\d{1,4})$/; export const FEAT_LOGOS = ['arena', 'attack', 'battles', 'friendly', 'training', 'youth', 'talent', 'rank', 'history'];
export const verNum = (v: string): number => { const m = VER.exec(String(v || '').trim()); return m ? Number(m[1]) * 1e8 + Number(m[2]) * 1e4 + Number(m[3]) : 0; };
const clean = (v: any, n: number) => String(v ?? '').replace(/[\u0000-\u001f\u007f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
const SEED: Feature = { id: 'f-arena', name: 'Atak Arenası', desc: 'Rakip menajerlere karşı canlı taktiklerle mücadele et ve arena liglerinde yüksel.', nameEn: 'Attack Arena', descEn: 'Take on rival managers with live tactics and climb the arena leagues.', image: 'arena:attack', minVer: 'V4.3.260', publishAt: 0, route: 'arena/attack', btn: 'Şimdi Oyna', btnEn: 'Play now', on: true, tagDays: 14, rev: 1, at: 0, by: 'sistem' };
type Err = { error: string };
export class Features {
  audit?: (e: any) => void; /** hedef ekran şu an oyunculara açık mı */ open?: (route: string) => Promise<boolean>;
  constructor(private store: Store, private now: () => number = Date.now) {}
  async all(): Promise<Feature[]> { const l = (await this.store.kvGet('feat:list')) as Feature[] | undefined; if (l) return l; const s = [{ ...SEED, publishAt: this.now(), at: this.now() }]; await this.store.kvPutIfAbsent('feat:list', s); return ((await this.store.kvGet('feat:list')) as Feature[]) || s; }
  async save(p: any, by: string): Promise<{ ok: true; id: string } | Err> {
    const l = await this.all(); const i = p?.id ? l.findIndex((x) => x.id === p.id) : -1; if (p?.id && i < 0) return { error: 'not_found' }; if (i < 0 && l.length >= 60) return { error: 'too_many' }; const b = l[i];
    const f: Feature = { id: b?.id || `f${this.now().toString(36)}`, name: clean(p.name ?? b?.name, 60), desc: clean(p.desc ?? b?.desc, 240), nameEn: clean(p.nameEn ?? b?.nameEn, 60), descEn: clean(p.descEn ?? b?.descEn, 240), image: String(p.image ?? b?.image ?? ''), minVer: clean(p.minVer ?? b?.minVer, 14), publishAt: Math.round(Number(p.publishAt ?? b?.publishAt)), route: String(p.route ?? b?.route ?? ''), btn: clean(p.btn ?? b?.btn, 24), btnEn: clean(p.btnEn ?? b?.btnEn, 24), on: p.on === undefined ? b?.on ?? false : p.on === true, tagDays: Math.round(Number(p.tagDays ?? b?.tagDays ?? 14)), rev: (b?.rev || 0) + 1, at: this.now(), by };
    if (f.name.length < 3) return { error: 'invalid:name' }; if (f.desc.length < 5) return { error: 'invalid:desc' }; if (f.btn.length < 2) return { error: 'invalid:btn' }; if (!verNum(f.minVer)) return { error: 'invalid:minVer' }; if (!Number.isFinite(f.publishAt) || f.publishAt < 0) return { error: 'invalid:publishAt' }; if (!Object.prototype.hasOwnProperty.call(FEAT_ROUTES, f.route)) return { error: 'invalid:route' }; if (!Number.isInteger(f.tagDays) || f.tagDays < 0 || f.tagDays > 90) return { error: 'invalid:tagDays' };
    if (f.image && !(f.image.startsWith('arena:') && FEAT_LOGOS.includes(f.image.slice(6))) && !(IMG.test(f.image) && f.image.length <= 300_000)) return { error: 'invalid:image' };
    const n = [...l]; if (i < 0) n.unshift(f); else n[i] = f; await this.store.kvPut('feat:list', n); this.audit?.({ method: 'POST', path: '/admin/features', admin: by, target: f.id, before: b ? { ...b, image: b.image.slice(0, 20) } : null, after: { ...f, image: f.image.slice(0, 20) }, status: 200 }); return { ok: true, id: f.id };
  }
  async remove(id: string, by: string): Promise<{ ok: true } | Err> { const l = await this.all(); if (!l.some((x) => x.id === id)) return { error: 'not_found' }; await this.store.kvPut('feat:list', l.filter((x) => x.id !== id)); this.audit?.({ method: 'DELETE', path: '/admin/features', admin: by, target: id, status: 200 }); return { ok: true }; }
  /** Oyuncuya: gösterilmemiş en yeni tanıtım + "YENİ" etiketi alacak ekranlar. */
  async forUser(uid: number, ver: string): Promise<{ intro: any | null; tags: string[] }> {
    const v = verNum(ver); if (!v) return { intro: null, tags: [] }; const t = this.now(); const seen = ((await this.store.kvGet(`feat:seen:${uid}`)) as Record<string, string> | undefined) || {}; const live: Feature[] = []; for (const f of await this.all()) if (f.on && f.publishAt <= t && verNum(f.minVer) <= v && (this.open ? await this.open(f.route) : true)) live.push(f);
    const tags = live.filter((f) => t - f.publishAt < f.tagDays * 86_400_000).map((f) => f.route); const n = live.filter((f) => !(`${f.id}:${f.minVer}` in seen)).sort((a, b) => b.publishAt - a.publishAt)[0]; return { intro: n ? { id: n.id, minVer: n.minVer, name: n.name, desc: n.desc, nameEn: n.nameEn || n.name, descEn: n.descEn || n.desc, image: n.image, route: n.route, btn: n.btn, btnEn: n.btnEn || n.btn } : null, tags: [...new Set(tags)] };
  }
  async seen(uid: number, id: string, ver: string) { const f = (await this.all()).find((x) => x.id === id); if (!f) return { error: 'not_found' }; await this.store.kvUpdate<Record<string, string>>(`feat:seen:${uid}`, (c) => Object.fromEntries([...Object.entries(c || {}), [`${f.id}:${f.minVer}`, `${String(ver).slice(0, 14)}@${this.now()}`]].slice(-80))); return { ok: true as const }; }
}
export function registerFeatures(app: express.Express, f: Features, auth: express.RequestHandler, admin: express.RequestHandler) {
  const uid = (q: any) => q.user.id as number, by = (q: any) => String(q.admin?.name || 'admin'); const out = (r: express.Response, o: any) => r.status(o.error ? (o.error === 'not_found' ? 404 : 400) : 200).json(o);
  app.get('/api/features', auth, async (q, r) => { r.setHeader('Cache-Control', 'no-store'); r.json(await f.forUser(uid(q), String(q.query.v || ''))); });
  app.post('/api/features/seen', auth, async (q, r) => out(r, await f.seen(uid(q), String(q.body?.id || '').slice(0, 40), String(q.body?.v || ''))));
  app.get('/admin/features', admin, async (_q, r) => r.json({ items: await f.all(), routes: FEAT_ROUTES, logos: FEAT_LOGOS, now: Date.now() }));
  app.post('/admin/features', admin, express.json({ limit: '500kb' }), async (q, r) => out(r, await f.save(q.body, by(q))));
  app.delete('/admin/features/:id', admin, async (q, r) => out(r, await f.remove(String(q.params.id), by(q))));
}
