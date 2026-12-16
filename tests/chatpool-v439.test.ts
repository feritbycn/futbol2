import { describe, it, expect } from 'vitest';
import { MemoryStore } from '../server/src/store';
import { ChatPool, normText, similar } from '../server/src/chatPool';
import { POOL_V2 } from '../server/src/chatPoolData';
import { T } from '../server/src/chatAi';

const rows = POOL_V2.map(([id, category, topic, tg, type, tpl, text]) => ({ id, category, topic, tg, type, tpl, text }));
const ctx = { top: 'A FK', a: 'A FK', b: 'B FK', clan: 'K', me: 'A FK', rank: 3 };
const mk = async (now = { t: 1_800_000_000_000 }) => { const st = new MemoryStore() as any; const p = new ChatPool(st, T.map((f, i) => ({ id: `OLD-${String(i + 1).padStart(2, '0')}`, render: (c: any) => f(c) })), () => now.t); await p.ensureLegacy(); return { st, p, now }; };
describe('V4.3.9 otomatik sohbet havuzu', () => {
  it('2000 mesaj içe aktarılır; ikinci içe aktarma kopya üretmez; eski şablonlar korunur', async () => {
    const { p, st } = await mk(); const a = await p.importRows(rows); expect(a.added + a.dupText).toBe(2000); expect(a.added).toBeGreaterThan(1980); expect(a.invalid).toBe(0); const b = await p.importRows(rows); expect(b).toMatchObject({ added: 0, existing: a.added, dupText: a.dupText });
    const all = await p.all(); expect(all.filter((m) => m.src === 'new').length).toBe(a.added); expect(all.filter((m) => m.src === 'old').length).toBe(T.length); await p.ensureLegacy(); expect((await p.all()).length).toBe(a.added + T.length); expect(new Set(all.map((m) => m.id)).size).toBe(all.length);
    expect(await st.kvGet('chat:sys:cfg')).toBeUndefined(); // sistem moderatörü ayarına dokunulmaz
  });
  it('aynı ID farklı satır olarak, aynı normalize metin farklı ID ile eklenmez', async () => {
    const { p } = await mk(); const r = await p.importRows([{ id: 'X1', category: 'c', topic: 't', tg: 'c:1', type: 'soru', tpl: 's', text: 'Klan savaşı kaç dakika sürüyor' }, { id: 'X1', category: 'c', topic: 't', tg: 'c:1', type: 'soru', tpl: 's', text: 'başka bir metin burada' }, { id: 'X2', category: 'c', topic: 't', tg: 'c:2', type: 'soru', tpl: 's', text: 'klan savasi kac dakika suruyor?' }]);
    expect(r).toMatchObject({ added: 1, existing: 1, dupText: 1 });
  });
  it('yazım/noktalama farkı ve yakın anlam benzerlik olarak yakalanır', () => { expect(normText('Altın nerden GELİYOR?!')).toBe(normText('altin nerden geliyor')); expect(similar(normText('klan savaşında kadro nasıl seçilir'), normText('klan savasinda kadro nasil secilir?'), 75)).toBe(true); expect(similar(normText('transfer pazarı kapalı mı'), normText('stadyum geliştirme maliyeti'), 75)).toBe(false); });
  it('seçim: aynı metin/konu tekrar edilmez, ardışık kategori ve şablon engellenir, kullanım kaydedilir', async () => {
    const { p, now } = await mk(); await p.importRows(rows); const got: any[] = [];
    for (let i = 0; i < 60; i++) { now.t += 12 * 60_000; const r = await p.next(ctx); if (r) got.push(r); }
    expect(got.length).toBeGreaterThan(50); expect(new Set(got.map((g) => g.id)).size).toBe(got.length); expect(new Set(got.map((g) => normText(g.text))).size).toBe(got.length);
    const all = await p.all(); const byId = new Map(all.map((m) => [m.id, m])); const tgs = got.map((g) => byId.get(g.id)!.tg); expect(new Set(tgs).size).toBe(tgs.length);
    for (let i = 1; i < got.length; i++) if (got[i].category !== 'eski' && got[i - 1].category !== 'eski') expect(got[i].category).not.toBe(got[i - 1].category);
    for (let i = 12; i < got.length; i++) { const w = new Set(got.slice(i - 12, i).map((g) => byId.get(g.id)!.tpl)); expect(w.has(byId.get(got[i].id)!.tpl)).toBe(false); }
    const st = (await (p as any).store.kvGet('cpool:stats')); expect(st.sent).toBe(got.length); expect(all.reduce((a, m) => a + m.uses, 0)).toBe(got.length);
  });
  it('oran: yeni/eski dağılımı admin ayarını izler (%100 yeni, %0 yeni)', async () => {
    const a = await mk(); await a.p.importRows(rows); await a.p.setCfg({ reason: 'test', cfg: { newPct: 100, topicDays: 0, tplWindow: 0 } }, 't'); let n = 0; for (let i = 0; i < 20; i++) { a.now.t += 60_000; const r = await a.p.next(ctx); if (r?.src === 'new') n++; } expect(n).toBeGreaterThan(18);
    const b = await mk(); await b.p.importRows(rows); await b.p.setCfg({ reason: 'test', cfg: { newPct: 0, topicDays: 0, tplWindow: 0 } }, 't'); const first = await b.p.next(ctx); expect(first?.src).toBe('old');
    expect(await b.p.setCfg({ reason: 'x', cfg: { newPct: 101 } }, 't')).toMatchObject({ ok: false }); expect(await b.p.setCfg({ cfg: { newPct: 50 } }, 't')).toMatchObject({ ok: false, err: 'reason_required' });
  });
  it('kapalı kategori ve devre dışı mesaj seçilmez; uygun mesaj kalmazsa null (ertele)', async () => {
    const { p, now } = await mk(); await p.importRows([{ id: 'Z1', category: 'k1', topic: 't', tg: 'k1:1', type: 'soru', tpl: 'a', text: 'tek mesaj örneği burada' }]); await p.setCfg({ reason: 'test', cfg: { newPct: 100, offCats: ['eski'] } }, 't');
    await p.editMsg('Z1', { enabled: false }, 't'); expect(await p.next(ctx)).toBeNull(); await p.editMsg('Z1', { enabled: true }, 't'); expect((await p.next(ctx))?.id).toBe('Z1'); now.t += 1000; expect(await p.next(ctx)).toBeNull();
    now.t += 61 * 86_400_000; await p.setCfg({ reason: 'test', cfg: { offCats: ['k1', 'eski'] } }, 't'); expect(await p.next(ctx)).toBeNull();
  });
  it('eşzamanlı çalışma: aynı mesajı iki işçi birlikte alamaz', async () => {
    const { p } = await mk(); await p.importRows([{ id: 'Q1', category: 'k', topic: 't', tg: 'k:1', type: 'soru', tpl: 'a', text: 'çok özel tek mesaj deneme' }]); await p.setCfg({ reason: 'test', cfg: { newPct: 100, offCats: ['eski'], tplWindow: 0, topicDays: 0 } }, 't');
    const rs = await Promise.all([p.next(ctx), p.next(ctx), p.next(ctx)]); expect(rs.filter(Boolean).length).toBe(1);
  });
  it('önizleme hiçbir kayıt değiştirmez; metin düzenleme yinelenen metni reddeder', async () => {
    const { p } = await mk(); await p.importRows(rows); const before = JSON.stringify((await p.all()).map((m) => [m.id, m.uses, m.lastAt])); expect(await p.next(ctx, false)).toBeTruthy(); expect(JSON.stringify((await p.all()).map((m) => [m.id, m.uses, m.lastAt]))).toBe(before);
    const a = (await p.all()).filter((m) => m.src === 'new'); expect(await p.editMsg(a[0].id, { text: a[1].text }, 't')).toMatchObject({ ok: false, err: 'duplicate' }); expect(await p.editMsg(a[0].id, { text: '<b>x</b> yeni düzenlenmiş metin' }, 't')).toMatchObject({ ok: true }); expect((await p.all()).find((m) => m.id === a[0].id)!.text).not.toContain('<');
  });
});
