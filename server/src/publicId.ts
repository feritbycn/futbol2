// Herkese açık oyuncu kimliği: FI-######## (8 hane). Değiştirilemez; takım adı/logo/klan/cihaz değişse de aynı kalır.
// Benzersizlik: ters dizin anahtarı `pidx:<kod>` kvPutIfAbsent ile alınır (kv birincil anahtarı = veritabanı kısıtı); `pid:<uid>` yalnız bir kez yazılır.
// Bu kimlik şifre, oturum anahtarı ya da yetkilendirme aracı DEĞİLDİR.
import type { Store } from './store';
export const PID_RE = /^FI-\d{8}$/;
export const normPid = (s: unknown): string | null => { const t = String(s ?? '').trim().toUpperCase().replace(/\s+/g, ''); const m = /^FI-?(\d{8})$/.exec(t); return m ? `FI-${m[1]}` : null; };
export class PublicIds {
  constructor(private store: Store, private rnd: () => number = Math.random) {}
  private gen() { return String(Math.floor(this.rnd() * 90_000_000) + 10_000_000); }
  async of(uid: number): Promise<string | undefined> { return (await this.store.kvGet(`pid:${uid}`)) as string | undefined; }
  async byCode(code: string): Promise<number | undefined> { const c = normPid(code); if (!c) return undefined; const v = (await this.store.kvGet(`pidx:${c}`)) as number | undefined; return typeof v === 'number' ? v : undefined; }
  /** Varsa mevcut kimliği döndürür, yoksa benzersiz bir tane atar (yarış durumunda tek kazanan). `preferDigits` kayıtta giriş adıyla uyum içindir. */
  async ensure(uid: number, preferDigits?: string): Promise<string> {
    const have = await this.of(uid); if (have) return have;
    for (let i = 0; i < 40; i++) {
      const d = i === 0 && preferDigits && /^\d{8}$/.test(preferDigits) ? preferDigits : this.gen(); const code = `FI-${d}`;
      if (!(await this.store.kvPutIfAbsent(`pidx:${code}`, uid))) continue;
      if (await this.store.kvPutIfAbsent(`pid:${uid}`, code)) return code;
      await this.store.kvDel(`pidx:${code}`); return (await this.of(uid)) as string; // başka bir eşzamanlı istek kazandı
    }
    throw new Error('pid_exhausted');
  }
  /** Mevcut tüm hesaplara kimlik ver (tekrarlanabilir, mevcut kimlikleri değiştirmez). */
  async backfill(): Promise<{ total: number; created: number }> { let n = 0; const us = await this.store.listUsers(); for (const u of us) if (!(await this.of(u.id))) { await this.ensure(u.id); n++; } return { total: us.length, created: n }; }
}
