// V4.3.245 — ACİL DURUM: telefon ve kurtarma kodları birlikte kaybolduysa yalnız VPS'e kabuk (SSH) erişimi olan kişi çalıştırabilir. Web'den erişilemez, girişi ATLATMAZ:
// 2FA kaydını, oturumları ve tanınan cihazları siler; sonraki girişte parola + yeni QR kurulumu zorunludur. Kullanım:
//   docker compose exec server npx tsx src/admin2faReset.ts EVET
import { PgStore, type Store } from './store';
export async function reset2fa(store: Store): Promise<number> { let n = 0; for (const p of ['adm2fa:', 'adm2fail:', 'admsess:', 'admdev:', 'admtick:']) for (const x of await store.kvList(p)) { await store.kvDel(x.key); n++; } await store.kvUpdate<any[]>('admsec:log', (l) => [{ at: Date.now(), ev: '2fa.reset_shell', name: 'sunucu kabuğu', ip: '', dev: '', ok: true }, ...(l || [])].slice(0, 300)); return n; }
if (/admin2faReset/.test(process.argv[1] || '')) {
  if (process.argv[2] !== 'EVET') { console.log('Yönetim paneli 2FA kaydını sıfırlamak için: npx tsx src/admin2faReset.ts EVET'); process.exit(1); }
  if (!process.env.DATABASE_URL) { console.error('DATABASE_URL yok'); process.exit(1); }
  reset2fa(new PgStore(process.env.DATABASE_URL)).then((n) => { console.log(`Sıfırlandı (${n} kayıt). Sonraki girişte yeni QR kurulumu istenecek.`); process.exit(0); }, (e) => { console.error(String(e?.message || e)); process.exit(1); });
}
