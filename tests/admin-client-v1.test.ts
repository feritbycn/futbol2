import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import * as MG from '../web-app/src/game/memguard';
import * as AS from '../web-app/src/game/adminSync';
import { noteEarn, takeEarn } from '../web-app/src/game/earnLog';
import * as C from '../web-app/src/game/club';
import * as Cards from '../web-app/src/game/cards';
import { mkSave } from './simlib';
const rd = (p: string) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

describe('istemci: yönetim köprüsü ve koruma', () => {
  it('bellek koruması: yasal güncelleme geçer; dışarıdan değişen para/elmas/seviye tespit edilip geri alınır', () => {
    const s: any = { money: 1000, diamonds: 5, gold: 2, managerLevel: 3 }; MG.update(s); expect(MG.verify(s)).toBeNull();
    s.money = 9_999_999; s.diamonds = 777; const t = MG.verify(s)!; expect(t.fields.sort()).toEqual(['diamonds', 'money']); expect(t.fix).toEqual({ money: 1000, diamonds: 5 }); expect(MG.takeFlags()).toEqual(['tamper_mem']); expect(MG.takeFlags()).toEqual([]);
    s.money = 1200; MG.update(s); expect(MG.verify(s)).toBeNull(); MG.update(null); expect(MG.verify(s)).toBeNull();
  });
  it('kazanç günlüğü: yalnız pozitif akışlar kategoriye göre toplanır, alındıktan sonra sıfırlanır; club.book kayda geçer', () => {
    takeEarn(); noteEarn('ad', 100); noteEarn('ad', 50); noteEarn('match', -5); noteEarn('Bad Cat!', 7); expect(takeEarn()).toEqual({ ad: 150, BadCat: 7 }); expect(takeEarn()).toEqual({});
    const s: any = mkSave('M-TR-4'); C.book(s, { cat: 'prizes', amt: 4000, key: 'k1' } as any); C.book(s, { cat: 'wages', amt: -900, key: 'k2' } as any); expect(takeEarn()).toEqual({ prizes: 4000 });
  });
  it('yönerge yaması: TL/elmas/altın/seviye ayarı, ekleme, TL sınırı, kart/paket temizliği, klan kilidi; bilinmeyen alan yok sayılır', () => {
    const s: any = mkSave('M-TR-4'); s.money = 5_000_000; s.diamonds = 100; s.gold = 50; Cards.grant(s, 'pass', 'gold', 3); (s as any).packs = { inv: [1] };
    const r = AS.applyPatch(s, { set: { managerLevel: 3, diamonds: 10 }, add: { gold: -20 }, capMoney: 200_000, clear: ['cards', 'packs', 'evil'], clanUnlock: true, set2: { money: 1 } });
    expect(s.managerLevel).toBe(3); expect(s.xp).toBe(0); expect(s.diamonds).toBe(10); expect(s.gold).toBe(30); expect(s.money).toBe(200_000); expect(s.cards).toBeUndefined(); expect(s.packs).toBeUndefined(); expect(s.clanUnlock).toBe(true); expect(r.join()).not.toContain('evil');
    AS.applyPatch(s, { add: { gold: -999 } }); expect(s.gold).toBe(0); AS.applyPatch(s, { clanUnlock: false }); expect(s.clanUnlock).toBe(false);
  });
  it('cihaz kimliği kalıcı ve biçimli; bütünlük taraması köprü yokken boş ve engel yok', () => {
    const a = AS.deviceId(); expect(a).toMatch(/^[A-Za-z0-9_-]{8,64}$/); expect(AS.deviceId()).toBe(a); const sc = AS.scan(); expect(sc.block).toBe(false);
    (globalThis as any).FIGuard = { scan: () => JSON.stringify({ flags: ['root', 'patcher:luckypatcher'], sig: 'abcdef0123456789ff' }) }; const s2 = AS.scan(); expect(s2.block).toBe(true); expect(s2.sig).toBe('abcdef0123456789'); expect(AS.blocked()).toBe(true);
    (globalThis as any).FIGuard = { scan: () => JSON.stringify({ flags: ['root'] }) }; expect(AS.blocked()).toBe(false); delete (globalThis as any).FIGuard;
  });
  it('kaynak bağları: mutate bellek korumasını çağırır, App engelleyici ekran + köprü başlatır, giriş sonrası eşitleme, demo kayıt eşitleyebilir, klan kilidi yönetici açışını sayar', () => {
    const st = rd('web-app/src/game/store.ts'); expect(st).toContain('MG.verify(cur)'); expect(st).toContain('MG.update(s)'); const app = rd('web-app/src/App.tsx'); expect(app).toContain('AS.blocked()'); expect(app).toContain('AS.start()'); expect(rd('web-app/src/game/adminSync.ts')).toContain('ensureAccount'); expect(app).toContain('guardHit');
    expect(rd('web-app/src/game/online.ts')).toContain("import('./adminSync')"); expect(rd('web-app/src/game/online.ts')).toMatch(/flags\|oauth\|me\\\/\(ops\|identities\)/); const cl = rd('web-app/src/screens/clanv2.tsx'); expect(cl).toContain('clanUnlock');
    const j = rd('web-app/android/app/src/main/java/com/futbolimparatorlugu/app/MainActivity.java'); expect(j).toContain('addJavascriptInterface(new IntegrityGuard(this), "FIGuard")'); const g = rd('web-app/android/app/src/main/java/com/futbolimparatorlugu/app/IntegrityGuard.java'); for (const k of ['luckypatcher', 'xposed', 'frida', 'FLAG_DEBUGGABLE', 'GET_SIGNING_CERTIFICATES']) expect(g).toContain(k);
    expect(rd('web-app/android/app/src/main/AndroidManifest.xml')).toContain('<queries>');
  });
});
