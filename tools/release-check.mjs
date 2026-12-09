// Yayın kapısı: release anahtarı yoksa yayın ENGELLENİR (rastgele anahtarla release çıkmaz); sürüm kodu önceki yayından büyük olmalı.
// Kullanım (CI): node tools/release-check.mjs   (env: MODE=test|release, HAS_KEY=1|0, PREV_CODE, NEW_CODE)
export function decide({ mode, hasKey, prevCode, newCode }) {
  const errors = [];
  if (!Number.isInteger(newCode) || newCode < 1) errors.push('Sürüm kodu geçersiz');
  if (Number.isInteger(prevCode) && prevCode > 0 && newCode <= prevCode) errors.push(`Sürüm kodu (${newCode}) önceki yayından (${prevCode}) büyük olmalı`);
  if (mode === 'release' && !hasKey) errors.push('Release anahtarı (ANDROID_KEYSTORE_BASE64/ANDROID_KEYSTORE_PASSWORD/ANDROID_KEY_ALIAS/ANDROID_KEY_PASSWORD) yok: imzalı yayın üretilmez');
  return { ok: errors.length === 0, errors, label: mode === 'release' ? 'RELEASE (imzalı yayın)' : 'TEST (yayın anahtarı DEĞİL; Play Store için kullanılmaz)' };
}
const isMain = process.argv[1] && import.meta.url.endsWith(process.argv[1].split('/').pop());
if (isMain) {
  const r = decide({ mode: process.env.MODE === 'release' ? 'release' : 'test', hasKey: process.env.HAS_KEY === '1', prevCode: parseInt(process.env.PREV_CODE || '0', 10), newCode: parseInt(process.env.NEW_CODE || '0', 10) });
  console.log(r.label); for (const e of r.errors) console.error('HATA: ' + e); process.exit(r.ok ? 0 : 1);
}
