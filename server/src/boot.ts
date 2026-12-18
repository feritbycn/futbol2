/** Açılış planı: üretimde veritabanı yoksa FAIL-CLOSED (sunucu başlamaz). Bellek modu yalnız geliştirme/test ve açıkça istenirse. */
export type BootPlan = { mode: 'pg' | 'memory'; warn?: string } | { mode: 'fail'; reason: string };
export function bootPlan(env: Record<string, string | undefined>): BootPlan {
  const prod = env.NODE_ENV === 'production';
  if (prod && !env.JWT_SECRET) return { mode: 'fail', reason: 'JWT_SECRET zorunlu (production)' };
  if (prod && !env.ADMIN_TOKEN) return { mode: 'fail', reason: 'ADMIN_TOKEN zorunlu (production)' };
  if (prod && /^(dev-secret-change-me|change-me|secret|changeme|test|password)$/i.test(env.JWT_SECRET || '')) return { mode: 'fail', reason: 'JWT_SECRET bilinen varsayılan/zayıf değer (production)' };
  if (prod && /^(admin|change-me|changeme|test|password|bootstrap-token)$/i.test(env.ADMIN_TOKEN || '')) return { mode: 'fail', reason: 'ADMIN_TOKEN bilinen varsayılan/zayıf değer (production)' };
  if (env.DATABASE_URL) return { mode: 'pg' };
  if (prod) return { mode: 'fail', reason: 'DATABASE_URL zorunlu (production): veritabanı yokken sunucu başlamaz (fail-closed)' };
  if (env.ALLOW_MEMORY_STORE === '1' || env.NODE_ENV === 'test' || env.NODE_ENV === 'development' || !env.NODE_ENV) return { mode: 'memory', warn: 'BELLEK MODU (yalnız geliştirme/test): yeniden başlatınca tüm veriler silinir' };
  return { mode: 'fail', reason: 'Bilinmeyen NODE_ENV ve veritabanı yok' };
}
/** Basit kayan pencere sınırlayıcı (socket olayları için). */
export class Bucket { private hits: number[] = []; constructor(private max: number, private windowMs: number) {} allow(now = Date.now()): boolean { this.hits = this.hits.filter((t) => now - t < this.windowMs); if (this.hits.length >= this.max) return false; this.hits.push(now); return true; } }
