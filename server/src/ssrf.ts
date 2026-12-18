// V4.0.4.1: Admin'in girdiği kaynak URL'leri için SSRF korumalı, sınırlı HTTP istemcisi. Keyfi URL proxy'si DEĞİLDİR: yalnız onaylı alan adı + HTTPS + izinli port.
import { lookup as dnsLookup } from 'node:dns';
import { request } from 'node:https';
import { isIP } from 'node:net';

export type UrlErr = 'bad_url' | 'not_https' | 'userinfo' | 'bad_port' | 'host_not_allowed' | 'private_host' | 'bad_scheme';
/** IPv4/IPv6 özel, loopback, link-local, rezerve, metadata aralıkları. */
export function isPrivateIp(ip: string): boolean {
  const v = isIP(ip); if (v === 4) { const [a, b] = ip.split('.').map(Number); return a === 0 || a === 10 || a === 127 || (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 192 && b === 0) || (a === 198 && (b === 18 || b === 19)) || a >= 224; }
  if (v === 6) { const x = ip.toLowerCase(); if (x === '::' || x === '::1') return true; if (x.startsWith('::ffff:')) return isPrivateIp(x.slice(7)); return /^(fc|fd|fe[89ab]|ff|2001:db8|64:ff9b)/.test(x); }
  return true;
}
const hostOk = (h: string, allowed: string[]) => allowed.some((a) => h === a.toLowerCase() || h.endsWith('.' + a.toLowerCase()));
export function validateUrl(raw: string, allowedHosts: string[], ports: number[] = [443]): { ok: true; url: URL } | { ok: false; err: UrlErr } {
  let u: URL; try { u = new URL(String(raw || '')); } catch { return { ok: false, err: 'bad_url' }; }
  if (u.protocol === 'file:' || u.protocol === 'ftp:' || u.protocol === 'gopher:' || u.protocol === 'data:' || u.protocol === 'javascript:') return { ok: false, err: 'bad_scheme' };
  if (u.protocol !== 'https:') return { ok: false, err: 'not_https' }; if (u.username || u.password) return { ok: false, err: 'userinfo' };
  const port = u.port ? Number(u.port) : 443; if (!ports.includes(port)) return { ok: false, err: 'bad_port' };
  const h = u.hostname.toLowerCase().replace(/^\[|\]$/g, ''); if (h === 'localhost' || h.endsWith('.localhost') || h.endsWith('.internal') || h.endsWith('.local') || h === 'metadata.google.internal') return { ok: false, err: 'private_host' };
  if (isIP(h) && isPrivateIp(h)) return { ok: false, err: 'private_host' }; if (isIP(h)) return { ok: false, err: 'host_not_allowed' }; // ham IP ile kaynak tanımlanmaz
  if (!hostOk(h, allowedHosts)) return { ok: false, err: 'host_not_allowed' }; return { ok: true, url: u };
}
export interface Fetched { ok: boolean; status: number; ms: number; body: string; contentType: string; err?: string; truncated?: boolean; retryAfter?: number }
type Lookup = (host: string, cb: (err: Error | null, addr?: string, fam?: number) => void) => void;
/** Bağlantı anında DNS sonucu YENİDEN doğrulanır (DNS rebinding); yönlendirme izlenmez; boyut/süre sınırı vardır. */
export function safeGet(rawUrl: string, o: { allowedHosts: string[]; timeoutMs?: number; maxBytes?: number; headers?: Record<string, string>; lookup?: Lookup; ports?: number[] }): Promise<Fetched> {
  const v = validateUrl(rawUrl, o.allowedHosts, o.ports); const t0 = Date.now(); if (!v.ok) return Promise.resolve({ ok: false, status: 0, ms: 0, body: '', contentType: '', err: v.err });
  const lk: Lookup = o.lookup || ((h, cb) => dnsLookup(h, (e, a, f) => cb(e, a, f)));
  return new Promise((res) => {
    const done = (r: Partial<Fetched>) => res({ ok: false, status: 0, ms: Date.now() - t0, body: '', contentType: '', ...r }); let fin = false; let blocked = false; const once = (r: Partial<Fetched>) => { if (!fin) { fin = true; done(r); } };
    const req = request({ protocol: 'https:', hostname: v.url.hostname, port: 443, path: v.url.pathname + v.url.search, method: 'GET', timeout: o.timeoutMs ?? 8000, headers: { 'user-agent': 'FutbolImparatorlugu-LiveScore/1.0', accept: 'application/json,text/html;q=0.8', ...(o.headers || {}) },
      lookup: ((host: string, opts: any, cb: any) => lk(host, (e, a, f) => { if (e || !a) return cb(e || new Error('dns')); if (isPrivateIp(a)) { blocked = true; return cb(new Error('private_ip')); } const fam = f || (isIP(a) === 6 ? 6 : 4); if (opts && opts.all) return cb(null, [{ address: a, family: fam }]); cb(null, a, fam); })) as any }, (rs) => {
      const st = rs.statusCode || 0; const ra = Number(rs.headers['retry-after']) || undefined; if (st >= 300 && st < 400) { rs.resume(); return once({ status: st, err: 'redirect_blocked', retryAfter: ra }); }
      const max = o.maxBytes ?? 512_000; let n = 0; const chunks: Buffer[] = []; let trunc = false; rs.on('data', (c: Buffer) => { n += c.length; if (n > max) { trunc = true; req.destroy(); return; } chunks.push(c); });
      rs.on('end', () => once({ ok: st >= 200 && st < 300, status: st, body: Buffer.concat(chunks).toString('utf8'), contentType: String(rs.headers['content-type'] || ''), err: st >= 200 && st < 300 ? undefined : `http_${st}`, retryAfter: ra }));
      rs.on('close', () => { if (trunc) once({ status: st, err: 'too_large', truncated: true, body: Buffer.concat(chunks).toString('utf8') }); }); });
    req.on('timeout', () => { req.destroy(); once({ err: 'timeout' }); }); req.on('error', (e) => once({ err: blocked || /private_ip/.test(String(e.message)) || /private_ip/.test(String((e as any).errors?.[0]?.message || '')) ? 'private_host' : 'network' })); req.end();
  });
}
