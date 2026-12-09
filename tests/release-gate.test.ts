import { describe, it, expect } from 'vitest';
import { execFileSync, spawnSync } from 'node:child_process';
import { readFileSync, existsSync } from 'node:fs';
// @ts-ignore
import { decide } from '../tools/release-check.mjs';

describe('2/64 sürüm ve dağıtım', () => {
  it('release modunda anahtar yoksa yayın engellenir; anahtar varsa geçer; test modu anahtarsız TEST olarak işaretlenir', () => {
    expect(decide({ mode: 'release', hasKey: false, prevCode: 1000, newCode: 1010 }).ok).toBe(false);
    expect(decide({ mode: 'release', hasKey: false, prevCode: 0, newCode: 1010 }).errors.join()).toMatch(/Release anahtarı/);
    expect(decide({ mode: 'release', hasKey: true, prevCode: 1000, newCode: 1010 }).ok).toBe(true);
    const t = decide({ mode: 'test', hasKey: false, prevCode: 0, newCode: 1010 }); expect(t.ok).toBe(true); expect(t.label).toMatch(/TEST/);
  });
  it('sürüm kodu önceki yayından yüksek olmalı (monoton)', () => {
    expect(decide({ mode: 'test', hasKey: false, prevCode: 1010, newCode: 1010 }).ok).toBe(false);
    expect(decide({ mode: 'test', hasKey: false, prevCode: 1010, newCode: 1005 }).ok).toBe(false);
    expect(decide({ mode: 'test', hasKey: false, prevCode: 1010, newCode: 1011 }).ok).toBe(true);
    expect(decide({ mode: 'test', hasKey: false, prevCode: 0, newCode: 0 }).ok).toBe(false);
  });
  it('CLI: release + anahtar yok → çıkış kodu 1 (CI job başarısız olur)', () => {
    const r = spawnSync('node', ['tools/release-check.mjs'], { env: { ...process.env, MODE: 'release', HAS_KEY: '0', NEW_CODE: '1100', PREV_CODE: '1000' }, encoding: 'utf8' });
    expect(r.status).toBe(1); expect(r.stderr).toMatch(/Release anahtarı/);
    const ok = spawnSync('node', ['tools/release-check.mjs'], { env: { ...process.env, MODE: 'test', HAS_KEY: '0', NEW_CODE: '1100', PREV_CODE: '1000' }, encoding: 'utf8' }); expect(ok.status).toBe(0);
  });
  it('android.yml: sabit sürüm yok, run_number tabanlı kod, rastgele anahtar üretilmiyor, TEST etiketi ve SHA doğrulaması var; build.gradle sürümü özellikten okur', () => {
    const y = readFileSync('.github/workflows/android.yml', 'utf8'); const g = readFileSync('web-app/android/app/build.gradle', 'utf8');
    expect(y).toMatch(/NEW_CODE=\$\(\(1000 \+ GITHUB_RUN_NUMBER\)\)/); expect(y).not.toMatch(/openssl rand/); expect(y).not.toMatch(/genkeypair/); expect(y).toMatch(/release-check\.mjs/); expect(y).toMatch(/sha256sum/); expect(y).toMatch(/\$GITHUB_SHA/); expect(y).toMatch(/-TEST/);
    expect(g).not.toMatch(/versionCode 1\s*$/m); expect(g).toMatch(/project\.hasProperty\('versionCode'\)/); expect(g).toMatch(/applicationId "com\.futbolimparatorlugu\.app"/);
    expect(existsSync('web-app/android/test-signing.keystore')).toBe(true);
  });
});
