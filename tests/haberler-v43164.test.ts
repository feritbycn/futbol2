import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { MemoryStore } from '../server/src/store';
import { ClanService } from '../server/src/clan';
const rd = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
async function mk() {
  const st = new MemoryStore(); const clock = { t: Date.UTC(2026, 0, 7, 9) }; const svc = new ClanService(st, () => clock.t); const ids: number[] = [];
  for (let i = 0; i < 3; i++) ids.push(((await st.createUser({ username: `hb${i}`, passHash: 'x', guest: false })) as any).id);
  const c: any = await svc.createClan(ids[0], 'hb0', { name: 'Haber', tag: 'HBR', joinMode: 'open' }); await svc.join(ids[1], 'hb1', c.id); return { st, svc, clock, ids, cid: c.id as number };
}
describe('V4.3.164 Klan Haberleri ve Duyurular (sunucu)', () => {
  it('duyuru yetkisi sunucuda: üye yayınlayamaz/düzenleyemez/silemez/sabitleyemez; yetkili yapar; yalnız tek sabit duyuru', async () => {
    const { svc, clock, ids } = await mk();
    expect(await svc.annPost(ids[1], 'Başlık', 'Merhaba')).toMatchObject({ error: 'forbidden' });
    const a: any = await svc.annPost(ids[0], 'Maç günü', 'Cuma 21:00 savaş var'); expect(a.ok).toBe(true); clock.t += 5000; const b: any = await svc.annPost(ids[0], '', 'İkinci duyuru'); expect(b.ok).toBe(true);
    expect(await svc.annEdit(ids[1], a.id, 'x', 'y')).toMatchObject({ error: 'forbidden' }); expect(await svc.annDelete(ids[1], a.id)).toMatchObject({ error: 'forbidden' }); expect(await svc.annPin(ids[1], a.id, true)).toMatchObject({ error: 'forbidden' });
    await svc.annPin(ids[0], a.id, true); await svc.annPin(ids[0], b.id, true); let v: any = await svc.annView(ids[1]); expect(v.canManage).toBe(false); expect(v.items.filter((x: any) => x.pinned).length).toBe(1); expect(v.items[0].id).toBe(b.id);
    expect((await svc.annEdit(ids[0], a.id, 'Yeni', 'Güncel metin') as any).ok).toBe(true); v = await svc.annView(ids[0]); expect(v.items.find((x: any) => x.id === a.id)).toMatchObject({ title: 'Yeni', text: 'Güncel metin' }); expect(v.items.find((x: any) => x.id === a.id).editedAt).toBeTruthy();
    expect((await svc.annDelete(ids[0], b.id) as any).ok).toBe(true); expect((await svc.annView(ids[0]) as any).items.length).toBe(1);
  });
  it('içerik denetimi: boş metin, özel ayrıntı (reklam/tutar) reddedilir; duyurular haber akışına KARIŞMAZ; haber akışı yeniden eskiye ve güncel kulüp adıyla', async () => {
    const { svc, clock, ids, cid, st } = await mk();
    expect(await svc.annPost(ids[0], '', '   ')).toMatchObject({ error: 'empty' }); expect(await svc.annPost(ids[0], '', 'Reklam izleyin')).toMatchObject({ error: 'private_detail' });
    await svc.annPost(ids[0], 'Duyuru', 'Normal duyuru'); const n0: any[] = (await svc.newsList(ids[0])) as any; expect(n0.some((x) => x.type === 'announcement')).toBe(false);
    clock.t += 1000; await svc.news(cid, 'member_join', { uid: ids[1], name: 'eskiAd' }); clock.t += 1000; await svc.news(cid, 'member_leave', { uid: ids[1] });
    const u: any = await st.byId(ids[1]); void u; const n: any[] = (await svc.newsList(ids[0])) as any; expect(n[0].type).toBe('member_leave'); expect(n[0].ts).toBeGreaterThan(n[1].ts); expect(n[1].data.memberName).toBeTruthy();
  });
  it('eski duyuru kayıtları korunur (salt okunur) ve eski announce ucu yeni depoya yazar', async () => {
    const { svc, st, cid, ids } = await mk(); await st.kvPut(`clannews:${cid}`, [{ id: 1, ts: 5, type: 'announcement', data: { text: 'Eski duyuru', by: 'hb0' } }]);
    const v: any = await svc.annView(ids[0]); expect(v.items.some((x: any) => x.legacy && x.text === 'Eski duyuru')).toBe(true); expect(await svc.announce(ids[0], 'Yeni kısa')).toMatchObject({ ok: true }); expect(((await svc.annView(ids[0])) as any).items.length).toBe(2);
  });
  it('arayüz ve olay verisi: haber türleri gerçek alanlardan, ikonlar, Klan duyuruları paneli, + Duyuru yayınla; savaş haberi puan/altın ve plan zamanı taşır', () => {
    const c = rd('web-app/src/screens/clanCenter.tsx'); for (const x of ['Klan duyuruları', '+ Duyuru yayınla', 'Sabit duyuru', 'Detay', 'Tekrar dene', '01_savas_tamamlandi', '03_savas_planlandi', '02_yeni_uye_katildi', '04_klan_bagisi', '07_sabit_duyuru', '06_duyuru']) expect(c).toContain(x);
    const w = rd('server/src/war.ts'); expect(w).toMatch(/war_result', \{[^}]*gold: paid\[side\]\.g, pts: paid\[side\]\.p/); expect(w).toMatch(/war_scheduled', \{[^}]*startAt: w\.startAt/);
  });
});
