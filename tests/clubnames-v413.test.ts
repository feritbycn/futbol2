import { describe, it, expect } from 'vitest';
import { MemoryStore } from '../server/src/store';
import { ClubNames, keyOf } from '../server/src/clubNames';
const mk = async () => { const s = new MemoryStore(); const c = new ClubNames(s, () => 1000); return { s, c }; };
describe('Aşama 86: benzersiz takım adı', () => {
  it('büyük/küçük harf, boşluk ve Türkçe farkları aynı sayılır', () => {
    expect(keyOf('Anadolu FK')).toBe(keyOf('  ANADOLU   fk ')); expect(keyOf('IŞIK SK')).toBe(keyOf('ışık sk'));
  });
  it('ikinci hesap alamaz; eş zamanlı taleplerde yalnız biri alır; kendi adı kendine müsait', async () => {
    const { c } = await mk(); expect((await c.claim(1, 'Anadolu FK')).ok).toBe(true);
    const r = await c.claim(2, ' anadolu  fk '); expect(r).toMatchObject({ ok: false, err: 'taken' });
    const [a, b] = await Promise.all([c.claim(3, 'Yarış Spor'), c.claim(4, 'YARIŞ SPOR')]); expect([a.ok, b.ok].filter(Boolean).length).toBe(1);
    expect((await c.check(1, 'ANADOLU FK')).state).toBe('ok');
    const t = await c.check(2, 'Anadolu FK'); expect(t.state).toBe('taken'); if (t.state === 'taken') { expect(t.suggestions.length).toBeGreaterThan(0); for (const x of t.suggestions) expect((await c.check(2, x, false)).state).toBe('ok'); }
  });
  it('kurallar: uzunluk, görünmez karakter, yetkili taklidi, yasaklı kelime; isim değişince eskisi serbest kalır', async () => {
    const { c } = await mk();
    expect((await c.check(1, 'ab')).state).toBe('invalid'); expect((await c.check(1, 'A'.repeat(25))).state).toBe('invalid');
    expect((await c.check(1, 'Ata\u200bspor')).state).toBe('invalid'); expect((await c.check(1, 'Admin FK')).state).toBe('invalid');
    await c.claim(1, 'Eski Ad'); await c.claim(1, 'Yeni Ad'); expect((await c.claim(2, 'Eski Ad')).ok).toBe(true);
    expect((await c.history(1)).length).toBe(2);
  });
  it('mevcut çakışmalar zorla değiştirilmez (adopt: ilk sahibi alır, diğeri listelenir)', async () => {
    const { c } = await mk(); expect(await c.adopt(1, 'Aynı Ad')).toBe('owned'); expect(await c.adopt(2, 'aynı ad')).toBe('dup'); expect((await c.dups()).length).toBe(1);
  });
});
