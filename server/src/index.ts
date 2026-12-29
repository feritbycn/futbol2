import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createApp } from './app';
import { clanJobs, Scheduler } from './jobs';
import { pumpWarNotices } from './push';
import { MemoryStore, PgStore, Store } from './store';
import { bootPlan } from './boot';
import { playVerifierFromEnv, integrityFromEnv } from './playVerifier';

process.on('unhandledRejection', (e: any) => console.error('[unhandledRejection]', e?.message || e)); process.on('uncaughtException', (e: any) => { console.error('[uncaughtException]', e?.message || e); setTimeout(() => process.exit(1), 100); }); // beklenmeyen hata: günlükle, süreç yeniden başlatılsın (docker restart)
const secret = process.env.JWT_SECRET || '';
const plan = bootPlan(process.env);
if (plan.mode === 'fail') { console.error('BAŞLATILMADI (fail-closed): ' + plan.reason); process.exit(1); }
let store: Store = new MemoryStore();
if (plan.mode === 'pg') {
  try { const pgs = new PgStore(process.env.DATABASE_URL!); const dir = fileURLToPath(new URL('../sql/migrations/', import.meta.url)); const files = readdirSync(dir).filter((f) => /^\d+_.*\.sql$/.test(f)).map((f) => ({ version: parseInt(f, 10), name: f, sql: readFileSync(dir + f, 'utf8') })); const m = await pgs.migrate(files); console.log('Migration:', m.applied.length ? 'uygulandı ' + m.applied.join(',') : 'güncel', '(sürüm', m.current + ')'); store = pgs; console.log('PostgreSQL bağlı'); }
  catch (e: any) { console.error('BAŞLATILMADI (fail-closed): veritabanı bağlantısı/şema başarısız: ' + (e?.message || e)); process.exit(1); } // üretimde sessizce bellek moduna DÜŞMEZ
} else console.warn(plan.warn);
const { server, td, talerts, lf, lm, clans, war, tourney, contrib, push, events, recoverLives } = createApp(store, { admin2fa: true, adPlan: { endsAt: Date.parse('2027-01-25T02:04:00+03:00'), extraH: 24, before: 'off' }, /* V4.3.244: AdMob askısı; Reklam Yönetimi sayfasından değiştirilir */ jwtSecret: secret || 'dev-secret-change-me', adminToken: process.env.ADMIN_TOKEN || '', adminLegacy: process.env.ADMIN_LEGACY !== 'off', playVerifier: playVerifierFromEnv(process.env), integrity: integrityFromEnv(process.env), /* servis hesabı yoksa undefined → satın alma KAPALI */ founderIds: (process.env.FOUNDER_USER_IDS || '').split(',').map((x) => Number(x.trim())).filter((x) => x > 0) });
const sched = clanJobs(new Scheduler(store), clans, store, war, tourney, contrib); sched.add({ name: 'event-dispatch', periodKey: (n) => String(Math.floor(n / 30_000)), run: async () => { await events.dispatchPending(); } }); sched.add({ name: 'push-war-notices', periodKey: (n) => String(Math.floor(n / 30_000)), run: async (n) => { await pumpWarNotices(push, war, n); } }); sched.add({ name: 'live-football', periodKey: (n) => String(Math.floor(n / 15_000)), run: async () => { for (const sr of await lf.sources()) await lm.refreshSource(sr.id).catch(() => undefined); } }); sched.add({ name: 'transfer-window-alerts', periodKey: (n) => String(Math.floor(n / 30_000)), run: async () => { await talerts.run(); } }); sched.add({ name: 'transfer-deals-sweep', periodKey: (n) => String(Math.floor(n / 30_000)), run: async () => { await td.sweep(); } }); setInterval(() => sched.runDue(Date.now()).catch((e) => console.error('job', e)), 30_000); // VPS'te kalıcı iş zamanlayıcı
await recoverLives().then((ids) => ids.length && console.log('Kurtarılan canlı maç:', ids.join(','))).catch((e) => console.error('recover', e)); setInterval(() => recoverLives().catch(() => undefined), 5000); // lease dolan maçları üstlen
const port = Number(process.env.PORT || 3000);
server.listen(port, () => console.log(`Sunucu :${port}`));
