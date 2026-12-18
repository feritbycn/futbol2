import { describe, it, expect } from 'vitest';
import { MemoryStore } from '../server/src/store';
import { AnnouncementService, ANN_ROUTES, MOD_ANN_ID } from '../server/src/announcements';
import { permFor } from '../server/src/adminAuth';
const mk = () => { let t = 1_800_000_000_000; const st = new MemoryStore(); const s = new AnnouncementService(st as any, () => t); let open = false; s.modOpen = async () => open; return { s, adv: (ms: number) => { t += ms; }, setOpen: (v: boolean) => { open = v; }, now: () => t }; };
const base = { kind: 'event', title: 'Hafta sonu turnuvası', short: 'Katıl ve kazan.', detail: 'Ayrıntılar burada.', icon: 'trophy', route: 'cups', label: 'Katıl', priority: 2 };
describe('V4.3.112 duyuru yönetimi (sunucu)', () => {
  it('oluştur → taslak görünmez → yayınla → görünür → kapat → kalkar', async () => {
    const { s } = mk(); const c: any = await s.create(base, 'ali'); expect(c.ok).toBe(true);
    expect((await s.active()).items).toHaveLength(0);
    await s.setActive(c.ann.id, true, 'ali'); const a = await s.active(); expect(a.items.map((x) => x.id)).toEqual([c.ann.id]); expect((a.items[0] as any).by).toBeUndefined();
    await s.setActive(c.ann.id, false, 'ali'); expect((await s.active()).items).toHaveLength(0);
  });
  it('zamanlama: başlangıç gelmeden görünmez, bitişte kalkar; sunucu saati kullanılır', async () => {
    const { s, adv, now } = mk(); const c: any = await s.create({ ...base, startAt: now() + 60_000, endAt: now() + 120_000 }, 'ali'); await s.setActive(c.ann.id, true, 'ali');
    expect((await s.active()).items).toHaveLength(0); adv(61_000); expect((await s.active()).items).toHaveLength(1); adv(60_000); expect((await s.active()).items).toHaveLength(0);
    expect((await s.adminList()).items[0].state).toBe('expired');
  });
  it('süresiz yayın (endAt=0) ve öncelik sıralaması', async () => {
    const { s, adv } = mk(); const lo: any = await s.create({ ...base, title: 'Düşük öncelik', priority: 0 }, 'a'); const hi: any = await s.create({ ...base, title: 'Yüksek öncelik', priority: 3 }, 'a');
    await s.setActive(lo.ann.id, true, 'a'); adv(1000); await s.setActive(hi.ann.id, true, 'a'); adv(10 * 365 * 86_400_000);
    expect((await s.active()).items.map((x) => x.title)).toEqual(['Yüksek öncelik', 'Düşük öncelik']);
  });
  it('doğrulama: izinsiz rota, dış bağlantı, kötü ikon/tarih/görsel reddedilir; HTML temizlenir', async () => {
    const { s } = mk();
    expect(await s.create({ ...base, route: 'https://kotu.example' }, 'a')).toMatchObject({ error: 'invalid:route' });
    expect(await s.create({ ...base, route: 'admin' }, 'a')).toMatchObject({ error: 'invalid:route' });
    expect(await s.create({ ...base, icon: 'x' }, 'a')).toMatchObject({ error: 'invalid:icon' });
    expect(await s.create({ ...base, startAt: 2000, endAt: 1000 }, 'a')).toMatchObject({ error: 'invalid:dates' });
    expect(await s.create({ ...base, image: 'data:text/html;base64,AAAA' }, 'a')).toMatchObject({ error: 'invalid:image' });
    expect(await s.create({ ...base, title: 'ab' }, 'a')).toMatchObject({ error: 'invalid:title' });
    const c: any = await s.create({ ...base, title: 'Merhaba <script>alert(1)</script> dünya', short: '<b>kalın</b> javascript:x' }, 'a'); expect(c.ann.title).not.toMatch(/[<>]/); expect(c.ann.short).not.toMatch(/[<>]|javascript:/i);
    expect(Object.keys(ANN_ROUTES)).toContain('modApply');
  });
  it('düzenleme sürümü artırır; yeniden yayın yeni yayın zamanı verir (bildirim bir kez/yeni yayın)', async () => {
    const { s, adv } = mk(); const c: any = await s.create(base, 'a'); await s.setActive(c.ann.id, true, 'a'); const p1 = (await s.active()).items[0].publishedAt;
    adv(5000); await s.update(c.ann.id, { short: 'Güncel kısa metin' }, 'a'); expect((await s.active()).items[0].publishedAt).toBe(p1); expect((await s.active()).items[0].short).toBe('Güncel kısa metin');
    adv(5000); await s.setActive(c.ann.id, false, 'a'); adv(5000); await s.setActive(c.ann.id, true, 'a'); expect((await s.active()).items[0].publishedAt).toBeGreaterThan(p1);
  });
  it('moderatör alımı otomatik: açılınca duyuru gelir, kapanınca kalkar; kayıt tutulur', async () => {
    const { s, setOpen } = mk(); expect((await s.active()).items).toHaveLength(0);
    setOpen(true); const a = (await s.active()).items[0]; expect(a).toMatchObject({ id: MOD_ANN_ID, title: 'Moderatör Alımları Başladı!', short: 'Başvuru koşullarını incele.', label: 'Başvuru Yap', labelNotif: 'Başvuruya Git', route: 'modApply', icon: 'modshield', home: true, notif: true });
    setOpen(false); expect((await s.active()).items).toHaveLength(0);
    const log = (await s.logs()).map((x) => x.action); expect(log).toContain('auto-activate'); expect(log).toContain('auto-deactivate');
  });
  it('günlük: oluşturma/düzenleme/yayın/kapatma/silme kaydedilir', async () => {
    const { s } = mk(); const c: any = await s.create(base, 'ali'); await s.update(c.ann.id, { short: 'Yeni' }, 'ali'); await s.setActive(c.ann.id, true, 'ali'); await s.setActive(c.ann.id, false, 'ali'); await s.remove(c.ann.id, 'ali');
    expect((await s.logs()).map((x) => x.action).reverse()).toEqual(['create', 'update', 'publish', 'deactivate', 'delete']);
  });
  it('yetki: yönetim rotaları config.write ister (okuma config.read)', () => {
    expect(permFor('POST', '/admin/announcements')).toBe('config.write'); expect(permFor('PUT', '/admin/announcements/x')).toBe('config.write'); expect(permFor('GET', '/admin/announcements')).toBe('config.read');
    expect(permFor('POST', '/admin/announcements/x/publish')).toBe('config.write'); expect(permFor('DELETE', '/admin/announcements/x')).toBe('config.write');
  });
});
