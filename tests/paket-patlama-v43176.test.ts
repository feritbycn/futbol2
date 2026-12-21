import { describe, it, expect } from 'vitest';
import { readFileSync, statSync } from 'node:fs';
const rd = (p: string) => readFileSync(new URL('../' + p, import.meta.url), 'utf-8');
describe('V4.3.176 paket açılışı: Şişip Patlama + yeni paket görselleri', () => {
  it('8 parçalı patlama: ph3 parçalar, ph<3 şişen paket', () => { const t = rd('web-app/src/screens/packOpen.tsx'); expect(t).toMatch(/SHARDS = SHARD_PTS\.map/); expect(t).toMatch(/ph < 3 && <div className=\{`pkc-pack/); expect(t).toMatch(/ph >= 3 && ph < 4 && <div className="pkc-pack pkc-shards"/); });
  it('CSS: şişme + parça saçılma animasyonu, süre paket planına bağlı', () => { const c = rd('web-app/src/styles.css'); expect(c).toMatch(/@keyframes pkcInflate/); expect(c).toMatch(/@keyframes pkcShard/); expect(c).toMatch(/calc\(var\(--fxd\)\*\.16\)/); });
  it('yeni Altın/Bronz/Premium/Kaleci görselleri yerinde ve küçük', () => { for (const n of ['gold', 'bronze', 'premium', 'gk']) { const s = statSync(new URL(`../web-app/public/assets/packs/${n}.webp`, import.meta.url)).size; expect(s).toBeGreaterThan(10000); expect(s).toBeLessThan(40000); } });
});
import { it as it3, expect as ex3 } from 'vitest';
it3('V4.3.177: AdMob doğrulama testi (imzalı, alanları eksik) 200 alır; imza hatası 400 kalır', () => { const r = readFileSync(new URL('../server/src/clanRoutes.ts', import.meta.url), 'utf-8'); ex3(r).toMatch(/v\.reason === 'missing_fields' \? 200 : 400/); });
