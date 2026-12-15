import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { SL_CRESTS, isTeamLogoId, teamLogoPath, slCrest, slCrestByRef } from '../shared/src/slCrests';
import { teamVisual } from '../server/src/liveFootball';
import { LF_SEED } from '../server/src/liveSeed';
import { MemoryStore } from '../server/src/store';
import { ProfileCfg } from '../server/src/profileCfg';
const dir = new URL('../web-app/public/assets/super-lig-crests/', import.meta.url);
describe('Aşama 3: 18 temsili Süper Lig arması', () => {
  it('katalog: 18 benzersiz assetId, 18 geçerli 512×512 RGBA PNG, pakette mevcut, klasörde fazlalık yok', () => {
    expect(SL_CRESTS.length).toBe(18); expect(new Set(SL_CRESTS.map((c) => c.id)).size).toBe(18); expect(new Set(SL_CRESTS.map((c) => c.file)).size).toBe(18);
    for (const c of SL_CRESTS) { const u = new URL(c.file, dir); expect(existsSync(u)).toBe(true); const b = readFileSync(u); expect(b.subarray(1, 4).toString()).toBe('PNG'); expect(b.readUInt32BE(16)).toBe(512); expect(b.readUInt32BE(20)).toBe(512); expect(b[25]).toBe(6); expect(b.length).toBeGreaterThan(5000); expect(c.id).toMatch(/^sl_[a-z0-9_]+$/); }
    expect(readdirSync(dir).length).toBe(18);
  });
  it('resmî isim yok: arayüz adı/kısaltma tohumla aynı; ref yalnız eşleştirme; eski 01–20 logolar korunur; çözücü iki türü de çözer', () => {
    const seed = new Map(LF_SEED.map((r) => [r[0], [r[1], r[2]]])); for (const c of SL_CRESTS) expect(seed.get(c.ref)).toEqual([c.name, c.short]);
    for (let i = 1; i <= 20; i++) { const id = String(i).padStart(2, '0'); expect(isTeamLogoId(id)).toBe(true); expect(teamLogoPath(id)).toBe(`team-logos/${id}.png`); }
    expect(teamLogoPath('sl_fenerbahce')).toBe('super-lig-crests/fenerbahce.png'); expect(slCrest('sl_yok')).toBeUndefined();
    for (const bad of ['../x', 'sl_yok', 'http://x/a.png', '21', 'l1']) expect(isTeamLogoId(bad)).toBe(false);
  });
  it('favori takım/canlı maç: onaylı takım sabit asset kimliği alır; yüklenmiş arma/onaysız takım değişmez', () => {
    const v = teamVisual({ realName: 'Galatasaray', nameApproved: true }); expect(v.crest).toBe('asset:sl_galatasaray'); expect(v.primaryColor).toBe('#A90420');
    expect(teamVisual({ realName: 'Galatasaray', nameApproved: false, crest: 'x-1-1' }).crest).toBe('/api/lf/crest/x-1-1'); expect(teamVisual({ realName: 'Bilinmeyen FK', nameApproved: true }).crest).toBeNull();
    expect(teamVisual({ realName: 'Fenerbahçe', nameApproved: true, primaryColor: '#111111' }).primaryColor).toBe('#111111'); expect(slCrestByRef('beşiktaş')?.id).toBe('sl_besiktas');
  });
  it('sunucu allowlist: geçerli arma kabul, geçersiz reddedilir; aynı arma tekrar seçilince ücret/değişiklik yok; ilk seçim ücretsiz', async () => {
    const st: any = new MemoryStore(); const pc = new ProfileCfg(st, () => 1_000); const u = await st.createUser('slu' + Date.now() % 1e6, 'x'.repeat(10)).catch(() => null);
    const uid = (u as any)?.id ?? 1; let v = (await pc.prices()).version;
    const ok: any = await pc.change(uid, { kind: 'teamLogo', to: 'sl_goztepe', from: '', opId: 'op-a-1', priceVersion: v, first: true }); expect(ok.ok).toBe(true); expect(ok.price).toBe(0);
    expect(((await pc.change(uid, { kind: 'teamLogo', to: 'sl_yok', from: '01', opId: 'op-a-2', priceVersion: v })) as any).err).toBe('bad_logo');
    expect(((await pc.change(uid, { kind: 'teamLogo', to: 'sl_goztepe', from: 'sl_goztepe', opId: 'op-a-3', priceVersion: v })) as any).err).toBe('same_value');
    const paid: any = await pc.change(uid, { kind: 'teamLogo', to: 'sl_amedspor', from: 'sl_goztepe', opId: 'op-a-4', priceVersion: v }); expect(paid.ok).toBe(true); expect(paid.price).toBeGreaterThan(0);
  });
});
