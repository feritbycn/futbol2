import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, chmodSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

/** Gerçek PostgreSQL: TEST_DATABASE_URL varsa onu, yoksa yerelde geçici küme başlatır. Hiçbiri yoksa null (testler "ATLANDI" olarak raporlanır; geçti sayılmaz). */
export function findBin(): string | null { for (const v of ['17', '16', '15', '14']) { const d = `/usr/lib/postgresql/${v}/bin`; if (existsSync(join(d, 'initdb'))) return d; } return null; }
export interface PgEnv { url: string; stop: () => void; bin: string | null; port: number }
export function startPg(): PgEnv | null {
  if (process.env.TEST_DATABASE_URL) return { url: process.env.TEST_DATABASE_URL, stop() {}, bin: findBin(), port: 0 };
  const bin = findBin(); if (!bin) return null; const root = process.getuid?.() === 0; const dir = mkdtempSync(join(tmpdir(), 'fipg-')); chmodSync(dir, 0o777); const data = join(dir, 'data'); const port = 54000 + Math.floor(Math.random() * 900);
  const run = (cmd: string[]) => (root ? spawnSync('su', ['postgres', '-s', '/bin/sh', '-c', cmd.map((x) => `'${x}'`).join(' ')], { encoding: 'utf8' }) : spawnSync(cmd[0], cmd.slice(1), { encoding: 'utf8' }));
  const i = run([join(bin, 'initdb'), '-D', data, '-A', 'trust', '-U', 'fi']); if (i.status !== 0) return null;
  const s = run([join(bin, 'pg_ctl'), '-D', data, '-o', `-p ${port} -k ${dir} -c listen_addresses=127.0.0.1 -c fsync=off`, '-l', join(dir, 'log'), '-w', 'start']); if (s.status !== 0) return null;
  const mk = run([join(bin, 'createdb'), '-h', '127.0.0.1', '-p', String(port), '-U', 'fi', 'fitest']); if (mk.status !== 0) { run([join(bin, 'pg_ctl'), '-D', data, '-m', 'immediate', 'stop']); return null; }
  return { url: `postgres://fi@127.0.0.1:${port}/fitest`, bin, port, stop: () => { run([join(bin, 'pg_ctl'), '-D', data, '-m', 'immediate', 'stop']); } };
}
export const restart = (env: PgEnv) => { /* pg_ctl restart yerine test içinde havuz kapatıp açılır */ };
