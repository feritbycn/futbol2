import { describe, it, expect, beforeEach } from 'vitest';
import { MemoryStore } from '../server/src/store';
import { CloudSave } from '../server/src/cloudsave';
import { checksum } from '@fi/shared';

class FakeLS { m = new Map<string, string>(); quota = Infinity; get length() { return this.m.size; } getItem(k: string) { return this.m.has(k) ? this.m.get(k)! : null; } removeItem(k: string) { this.m.delete(k); } clear() { this.m.clear(); } key(i: number) { return [...this.m.keys()][i] ?? null; }
  setItem(k: string, v: string) { const used = [...this.m.entries()].filter(([x]) => x !== k).reduce((a, [, y]) => a + y.length, 0); if (used + v.length > this.quota) { const e: any = new Error('quota'); e.name = 'QuotaExceededError'; throw e; } this.m.set(k, v); } }
let ls: FakeLS; let SG: typeof import('../web-app/src/game/saveguard');
beforeEach(async () => { ls = new FakeLS(); (globalThis as any).localStorage = ls; SG = await import('../web-app/src/game/saveguard'); SG.wipeAll(); SG.status.ok = true; SG.status.lastError = null; SG.status.failures = 0; });
const J = (n: number) => JSON.stringify({ players: [1, 2, 3], money: n });

describe('1/64 kayıt güvenliği', () => {
  it('yazılır, doğrulanır, geri okunur; yedekler döner ve en fazla 3 tutulur', () => {
    for (let i = 1; i <= 6; i++) expect(SG.write(J(i), { force: true, now: 1000 + i }).ok).toBe(true);
    expect(JSON.parse(SG.read()!.json).money).toBe(6); SG.init(); expect(SG.status.backups.length).toBe(3);
    expect(SG.status.backups.map((b) => b.rev)).toEqual([5, 4, 3]); // 1 en yeni
  });
  it('bozuk JSON / bozuk sağlama toplamı: ana kayıt reddedilir, dönen yedekten kurtarılır, kayıp yok', () => {
    SG.write(J(1), { force: true }); SG.write(J(2), { force: true }); SG.write(J(3), { force: true });
    ls.setItem(SG.MAIN, '{"schema":2,"data":"{bozuk'); const r = SG.read()!; expect(r.from).toBe('backup'); expect(JSON.parse(r.json).money).toBe(2); expect(SG.status.recovered).toBe('backup');
    const env = JSON.parse(ls.getItem(SG.BAK(1))!); env.data = env.data.replace('2', '9'); ls.setItem(SG.MAIN, JSON.stringify(env)); ls.setItem(SG.BAK(1), JSON.stringify(env)); // sağlama toplamı uyuşmaz
    expect(JSON.parse(SG.read()!.json).money).toBe(1);
  });
  it('elektrik kesintisi: ana kayıttan yeni, tam yazılmış geçici kayıt kullanılır; yarım geçici kayıt yok sayılır', () => {
    SG.write(J(1), { force: true }); const env = SG.seal(J(7), 99); ls.setItem(SG.TMP, JSON.stringify(env)); expect(JSON.parse(SG.read()!.json).money).toBe(7);
    ls.setItem(SG.TMP, JSON.stringify(env).slice(0, 40)); expect(JSON.parse(SG.read()!.json).money).toBe(1);
  });
  it('eski düz kayıt (fi-save-v1) migration ile açılır ve zarfa taşınır', () => {
    ls.setItem(SG.LEGACY, J(42)); const r = SG.read()!; expect(r.from).toBe('legacy'); expect(JSON.parse(r.json).money).toBe(42);
    SG.write(r.json, { force: true }); expect(SG.open(ls.getItem(SG.MAIN)).ok).toBe(true); expect(ls.getItem(SG.LEGACY)).not.toBeNull(); // eski kayıt silinmez
  });
  it('depolama dolu: yazım görünür biçimde başarısız olur, önceki iyi kayıt ve yedekler bozulmaz', () => {
    SG.write(J(1), { force: true }); const before = ls.getItem(SG.MAIN)!; ls.quota = before.length + 50; const r = SG.write(J(2) + ' '.repeat(5000), { force: true });
    expect(r.ok).toBe(false); expect(r.error).toBe('quota'); expect(SG.status.ok).toBe(false); expect(SG.status.lastError).toBe('quota'); expect(SG.status.failures).toBe(1);
    expect(ls.getItem(SG.MAIN)).toBe(before); expect(ls.getItem(SG.TMP)).toBeNull(); expect(JSON.parse(SG.read()!.json).money).toBe(1);
    ls.quota = Infinity; expect(SG.write(J(3)).ok).toBe(true); expect(SG.status.ok).toBe(true); // yeniden dene çalışır
  });
  it('bozuk ana kayıt iyi yedeği ezmez (yalnız geçerli kayıt yedeklenir)', () => {
    SG.write(J(1), { force: true }); SG.write(J(2), { force: true }); const b1 = ls.getItem(SG.BAK(1)); ls.setItem(SG.MAIN, 'çöp'); SG.write(J(3), { force: true });
    expect(ls.getItem(SG.BAK(1))).toBe(b1); expect(JSON.parse(SG.read()!.json).money).toBe(3);
  });
  it('dışa/içe aktarma ve yedekten geri yükleme', () => {
    SG.write(J(1), { force: true }); SG.write(J(2), { force: true }); const txt = SG.exportText()!; expect(SG.importText(txt).ok).toBe(true); expect(SG.importText('{çöp').ok).toBe(false);
    expect(JSON.parse(SG.restoreBackup(1)!).money).toBe(1); expect(JSON.parse(SG.read()!.json).money).toBe(1);
  });
  it('iki cihaz çakışması: aynı içerik same, farklı cihaz farklı içerik diverged (sessizce ezilmez)', () => {
    const a = { rev: 5, ts: 1, device: 'dA', sum: 'x' }; expect(SG.compare(a, { ...a }).kind).toBe('same');
    expect(SG.compare(a, { rev: 9, ts: 2, device: 'dB', sum: 'y' }).kind).toBe('diverged'); expect(SG.compare(a, { rev: 9, ts: 2, device: 'dA', sum: 'y' }).kind).toBe('remote_newer');
  });
});

describe('1/64 bulut kayıt (sunucu)', () => {
  const env = (data: string, rev = 1, device = 'dA') => ({ schema: 2, rev, ts: 1, device, sum: checksum(data), data });
  it('ilk yazım, güncel baseRev ile güncelleme, bayat baseRev çakışma verir ve veri ezilmez; zorla yazma önceki sürümü saklar ve geri alınır', async () => {
    const svc = new CloudSave(new MemoryStore(), () => 1234); const a = await svc.put(7, 'main', env('{"a":1}'), 0, false); expect(a.ok).toBe(true); expect(a.meta.rev).toBe(1);
    const b = await svc.put(7, 'main', env('{"a":2}', 2, 'dB'), 1, false); expect(b.meta.rev).toBe(2);
    const c = await svc.put(7, 'main', env('{"a":3}', 2, 'dA'), 1, false); expect(c.error).toBe('conflict'); expect(c.remote.rev).toBe(2); expect(JSON.parse((await svc.get(7))!.data).a).toBe(2);
    const d = await svc.put(7, 'main', env('{"a":3}', 3, 'dA'), 1, true); expect(d.ok).toBe(true); expect(JSON.parse((await svc.get(7))!.data).a).toBe(3);
    expect((await svc.restorePrev(7)).ok).toBe(true); expect(JSON.parse((await svc.get(7))!.data).a).toBe(2);
  });
  it('bozuk sağlama toplamı/JSON reddedilir; kullanıcılar birbirinin kaydını görmez; eşzamanlı yazımda tek kazanan', async () => {
    const svc = new CloudSave(new MemoryStore()); expect((await svc.put(1, 'main', { ...env('{"a":1}'), sum: 'bad' }, 0, false)).error).toBe('checksum'); expect((await svc.put(1, 'main', env('{çöp'), 0, false)).error).toBe('bad_json');
    await svc.put(1, 'main', env('{"u":1}'), 0, false); expect(await svc.get(2)).toBeNull();
    const rs = await Promise.all([svc.put(3, 'main', env('{"x":1}', 1, 'dA'), 0, false), svc.put(3, 'main', env('{"x":2}', 1, 'dB'), 0, false)]); expect(rs.filter((r) => r.ok).length).toBe(1); expect(rs.filter((r) => r.error === 'conflict').length).toBe(1);
  });
});
