import express from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { ClanFacilities } from './clanFacilities';
import { ClanStaff } from './clanStaff';
import { ClanSponsors } from './clanSponsors';
import { ClanMuseum } from './clanMuseum';
export function registerClanFacilities(app: express.Express, f: ClanFacilities, auth: express.RequestHandler, staff?: ClanStaff, spons?: ClanSponsors, museum?: ClanMuseum) {
  const R = express.Router(); const lim = rateLimit({ windowMs: 60_000, limit: 60, standardHeaders: true, legacyHeaders: false }); const uid = (req: express.Request) => (req as any).user.id as number;
  const send = (res: express.Response, r: any) => (r && r.error ? res.status(r.error === 'forbidden' ? 403 : r.error === 'no_clan' ? 404 : 400).json(r) : res.json(r));
  R.get('/clan/facilities', auth, lim, async (req, res) => send(res, await f.view(uid(req))));
  R.post('/clan/facilities/act', auth, lim, async (req, res) => { const b = z.object({ fac: z.string().max(20) }).safeParse(req.body); if (!b.success) return res.status(400).json({ error: 'invalid' }); send(res, await f.act(uid(req), b.data.fac)); });
  if (staff) { R.get('/clan/staff', auth, lim, async (req, res) => send(res, await staff.view(uid(req)))); R.post('/clan/staff/hire', auth, lim, async (req, res) => { const b = z.object({ role: z.string().max(20), id: z.string().max(40) }).safeParse(req.body); if (!b.success) return res.status(400).json({ error: 'invalid' }); send(res, await staff.hire(uid(req), b.data.role, b.data.id)); });
    R.post('/clan/staff/release', auth, lim, async (req, res) => { const b = z.object({ role: z.string().max(20) }).safeParse(req.body); if (!b.success) return res.status(400).json({ error: 'invalid' }); send(res, await staff.release(uid(req), b.data.role)); }); }
  if (spons) { R.get('/clan/sponsors', auth, lim, async (req, res) => send(res, await spons.view(uid(req)))); R.post('/clan/sponsors/sign', auth, lim, async (req, res) => { const b = z.object({ id: z.string().max(40) }).safeParse(req.body); if (!b.success) return res.status(400).json({ error: 'invalid' }); send(res, await spons.sign(uid(req), b.data.id)); });
    R.post('/clan/sponsors/cancel', auth, lim, async (req, res) => { const b = z.object({ slot: z.string().max(20) }).safeParse(req.body); if (!b.success) return res.status(400).json({ error: 'invalid' }); send(res, await spons.cancel(uid(req), b.data.slot)); }); }
  if (museum) R.get('/clan/museum', auth, lim, async (req, res) => send(res, await museum.view(uid(req))));
  app.use('/api', R);
}
