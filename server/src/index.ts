import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createApp } from './app';
import { clanJobs, Scheduler } from './jobs';
import { MemoryStore, PgStore, Store } from './store';

const secret = process.env.JWT_SECRET || '';
if (!secret && process.env.NODE_ENV === 'production') { console.error('JWT_SECRET zorunlu (production)'); process.exit(1); }
let store: Store = new MemoryStore();
if (process.env.DATABASE_URL) {
  const pgs = new PgStore(process.env.DATABASE_URL);
  await pgs.init(readFileSync(fileURLToPath(new URL('../sql/schema.sql', import.meta.url)), 'utf8'));
  store = pgs; console.log('PostgreSQL bağlı');
} else console.warn('DATABASE_URL yok → bellek içi depo (yeniden başlatınca veriler silinir; sadece geliştirme).');
const { server, clans, war, tourney } = createApp(store, { jwtSecret: secret || 'dev-secret-change-me', adminToken: process.env.ADMIN_TOKEN || '' });
const sched = clanJobs(new Scheduler(store), clans, store, war, tourney); setInterval(() => sched.runDue(Date.now()).catch((e) => console.error('job', e)), 30_000); // VPS'te kalıcı iş zamanlayıcı
const port = Number(process.env.PORT || 3000);
server.listen(port, () => console.log(`Sunucu :${port}`));
