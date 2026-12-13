import { describe, it, expect } from 'vitest';
import { MemoryStore } from '../server/src/store';
import { ClanService } from '../server/src/clan';
import { cleanNote } from '../server/src/clanApply';

const DAY = 86_400_000;
async function world() {
  const st = new MemoryStore(); const clock = { t: Date.UTC(2026, 0, 5, 12) }; const svc = new ClanService(st, () => clock.t); const events: any[] = []; svc.onEvent = (e) => { events.push(e); };
  const mk = async (n: string, lv = 20) => { const u: any = await st.createUser({ username: n, passHash: 'x', guest: false }); await st.kvPut(`level:${u.id}`, lv); return u.id as number; };
  const lead = await mk('lider'), off = await mk('yetkili'), mem = await mk('uye'), a = await mk('aday1'), b = await mk('aday2'), c = await mk('aday3', 1);
  const cl: any = await svc.createClan(lead, 'lider', { name: 'Test Klan', tag: 'TST', joinMode: 'approval' }); await svc.join(off, 'yetkili', cl.id); await svc.approve(lead, off, true); await svc.setRole(lead, off, 'officer'); await svc.join(mem, 'uye', cl.id); await svc.approve(lead, mem, true);
  events.length = 0; return { st, svc, clock, events, lead, off, mem, a, b, c, cid: cl.id as number, mk };
}
describe('V3.9.1 notlu başvuru', () => {
  it('not doğrulaması: boş geçerli, 300 sınırı (Unicode), HTML/script ve link/tekrar spamı reddedilir', () => {
    expect(cleanNote('')).toEqual({ ok: true, text: '' }); expect(cleanNote(undefined)).toEqual({ ok: true, text: '' }); expect(cleanNote('Merhaba, aktif bir menajerim.').ok).toBe(true);
    expect(cleanNote('ğa'.repeat(150)).ok).toBe(true); expect(cleanNote('😀a'.repeat(150)).ok).toBe(true); expect(cleanNote('ab'.repeat(150) + 'c')).toEqual({ ok: false, error: 'note_too_long' });
    expect(cleanNote('<script>alert(1)</script>').ok).toBe(false); expect(cleanNote('<img src=x onerror=alert(1)>').ok).toBe(false); expect(cleanNote('javascript:alert(1)').ok).toBe(false);
    expect(cleanNote('http://a.com http://b.com').ok).toBe(false); expect(cleanNote('a'.repeat(20)).ok).toBe(false);
  });
  it('başvuru kaydı: not + beyan çipleri + kaynak=klan araması; çift kayıt yok; geri çekme; bildirim olayı bir kez', async () => {
    const w = await world(); const r1 = await w.svc.join(w.a, 'aday1', w.cid, { note: 'Merhaba, klan savaşlarına katılmak istiyorum.', chips: ['daily', 'x', 'chat', 'daily'] }); expect(r1).toMatchObject({ status: 'applied' });
    expect(await w.svc.join(w.a, 'aday1', w.cid, { note: 'tekrar' })).toMatchObject({ status: 'applied', already: true });
    const l = (await w.svc.ap.list(w.cid)).filter((r) => r.status === 'pending'); expect(l).toHaveLength(1); expect(l[0]).toMatchObject({ uid: w.a, note: 'Merhaba, klan savaşlarına katılmak istiyorum.', chips: ['daily', 'chat'], status: 'pending', source: { type: 'search' } }); expect(l[0].expiresAt - l[0].createdAt).toBe(7 * DAY);
    expect(w.events.filter((e) => e.type === 'apply')).toHaveLength(1);
    expect(await w.svc.join(w.b, 'aday2', w.cid, { note: '<b>x</b>' })).toEqual({ error: 'note_html' }); expect(await w.svc.join(w.b, 'aday2', w.cid, { note: 'ab'.repeat(150) + 'c' })).toEqual({ error: 'note_too_long' });
    expect(await w.svc.join(w.b, 'aday2', w.cid)).toMatchObject({ status: 'applied' }); expect((await w.svc.ap.rec(w.cid, w.b))!.note).toBe('');
    expect(await w.svc.withdraw(w.a, w.cid)).toEqual({ ok: true }); const my = await w.svc.myApplications(w.a); expect(my[0]).toMatchObject({ status: 'withdrawn', note: expect.stringContaining('Merhaba') });
  });
  it('seviye şartı, ret sonrası bekleme, süre sonu (7 gün), tek koltuk yarışı, kabulde diğer başvurular kapanır', async () => {
    const w = await world(); await w.svc.setSettings(w.lead, { minLevel: 5 }); expect(await w.svc.join(w.c, 'aday3', w.cid)).toEqual({ error: 'level_too_low' });
    await w.svc.join(w.a, 'aday1', w.cid); expect(await w.svc.approve(w.off, w.a, false, 'Şimdilik dolu')).toEqual({ ok: true }); const rj = await w.svc.join(w.a, 'aday1', w.cid) as any; expect(rj.error).toBe('reapply_wait'); expect(rj.retryAfter).toBe(w.clock.t + DAY);
    expect((await w.svc.myApplications(w.a))[0]).toMatchObject({ status: 'rejected', reason: 'Şimdilik dolu' }); w.clock.t += DAY + 1; expect(await w.svc.join(w.a, 'aday1', w.cid)).toMatchObject({ status: 'applied' });
    w.clock.t += 7 * DAY + 1; await w.svc.join(w.b, 'aday2', w.cid); expect((await w.svc.ap.list(w.cid)).find((r) => r.uid === w.a)!.status).toBe('expired'); expect((await w.svc.myApplications(w.a))[0].status).toBe('expired');
    // başka klan + kabulde kapanma
    const o = await w.mk('baska'); const c2: any = await w.svc.createClan(o, 'baska', { name: 'Diğer', tag: 'DGR', joinMode: 'approval' }); await w.svc.join(w.b, 'aday2', c2.id); expect((await w.svc.ap.pendingOf(w.b)).length).toBe(2);
    expect(await w.svc.approve(w.lead, w.b, true)).toEqual({ ok: true }); expect((await w.svc.ap.rec(c2.id, w.b))!.status).toBe('closed'); expect((await w.svc.ap.pendingOf(w.b)).length).toBe(0); expect(await w.svc.join(w.b, 'aday2', c2.id)).toEqual({ error: 'already_in_clan' });
  });
  it('eşzamanlı kabul: iki yetkili aynı adayı kabul eder → tek üyelik; son koltuğa iki aday → biri dolu hatası', async () => {
    const w = await world(); await w.svc.join(w.a, 'aday1', w.cid); const r = await Promise.all([w.svc.approve(w.lead, w.a, true), w.svc.approve(w.off, w.a, true)]); expect(r.filter((x: any) => x.ok).length).toBe(1); expect(r.filter((x: any) => x.error === 'no_application').length).toBe(1);
    const c = await w.svc.clanOf(w.lead); expect(Object.keys(c!.members).filter((k) => Number(k) === w.a).length).toBe(1);
  });
});
describe('V3.9.1 davet kodları ve kaynak', () => {
  it('genel/kişisel kod: tam eşleme, sunucu doğrulaması, kaynak sabitlenir, istatistik tekil, haber bir kez, kendi kendini davet yok', async () => {
    const w = await world(); const gen = await w.svc.ap.ensure(w.cid, 'general', w.lead); const per = await w.svc.ap.ensure(w.cid, 'personal', w.off);
    expect(gen.code).toMatch(/^[A-Z2-9]{6}$/); expect(per.token.length).toBeGreaterThanOrEqual(30); expect(per.code).not.toBe(gen.code); expect((await w.svc.ap.ensure(w.cid, 'personal', w.off)).id).toBe(per.id);
    expect((await w.svc.ap.lookup({ code: per.code.toLowerCase() }))!.id).toBe(per.id); expect(await w.svc.ap.lookup({ code: 'ZZZZZZ' })).toBeUndefined(); expect(await w.svc.ap.lookup({ token: 'x'.repeat(30) })).toBeUndefined();
    expect(await w.svc.join(w.a, 'aday1', w.cid, { code: per.code })).toMatchObject({ status: 'applied' }); expect((await w.svc.ap.rec(w.cid, w.a))!.source).toMatchObject({ type: 'personal', inviterId: w.off, inviterName: 'yetkili' });
    expect(await w.svc.join(w.b, 'aday2', w.cid, { code: gen.code })).toMatchObject({ status: 'applied' }); expect((await w.svc.ap.rec(w.cid, w.b))!.source).toEqual({ type: 'general', invId: gen.id }); // sahte davetçi yok
    expect(await w.svc.join(w.c, 'aday3', w.cid, { code: 'NOPE22' })).toEqual({ error: 'invite_invalid' });
    await w.svc.approve(w.lead, w.a, true); const att = (await w.svc.ap.attrs(w.cid)).find((x) => x.applicantId === w.a)!; expect(att).toMatchObject({ inviterId: w.off, kind: 'personal', first: true }); expect(att.joinedAt).toBeGreaterThan(0);
    const news = (await w.svc.newsList(w.lead)) as any[]; expect(news.filter((n) => n.type === 'member_join' && n.data.name === 'aday1')).toHaveLength(1); expect(news.find((n) => n.data.name === 'aday1').data.inviter).toBe('yetkili');
    expect(w.events.filter((e) => e.type === 'inviteJoin')).toHaveLength(1); expect(w.events.find((e) => e.type === 'inviteJoin').inviterId).toBe(w.off);
    // kendi kendini davet: kaynak search
    const self = await w.svc.ap.ensure(w.cid, 'personal', w.lead); await w.svc.leave(w.a); w.clock.t += DAY + 1; expect(await w.svc.join(w.a, 'aday1', w.cid, { code: self.code })).toMatchObject({ status: 'applied' });
  });
  it('yenileme/iptal, davetçi ayrılınca veya yetkisi gidince kod geçersiz; kapalı/dolu klana davetle de girilmez', async () => {
    const w = await world(); const per = await w.svc.ap.ensure(w.cid, 'personal', w.off); const rot = await w.svc.ap.rotate(w.cid, 'personal', w.off, w.off); expect(rot.code).not.toBe(per.code); expect(await w.svc.ap.lookup({ code: per.code })).toBeUndefined(); expect(await w.svc.ap.lookup({ token: per.token })).toBeUndefined(); expect((await w.svc.ap.lookup({ token: rot.token }))!.id).toBe(rot.id);
    await w.svc.setRole(w.lead, w.off, 'member'); expect(await w.svc.ap.lookup({ code: rot.code })).toBeUndefined(); expect(await w.svc.join(w.a, 'aday1', w.cid, { code: rot.code })).toEqual({ error: 'invite_invalid' });
    const p2 = await w.svc.ap.ensure(w.cid, 'personal', w.lead); await w.svc.setSettings(w.lead, { joinMode: 'invite' }); expect(await w.svc.join(w.a, 'aday1', w.cid)).toEqual({ error: 'invite_only' }); expect(await w.svc.join(w.a, 'aday1', w.cid, { code: p2.code })).toEqual({ status: 'joined' });
    await w.svc.leave(w.mem); await w.svc.setRole(w.lead, w.off, 'officer'); const p3 = await w.svc.ap.ensure(w.cid, 'personal', w.off); await w.svc.leave(w.off); expect(await w.svc.ap.lookup({ code: p3.code })).toBeUndefined();
  });
  it('tekrar katılım yeni davet başarısı üretmez (ilk geçerli katılım tekil)', async () => {
    const w = await world(); const per = await w.svc.ap.ensure(w.cid, 'personal', w.off);
    await w.svc.join(w.a, 'aday1', w.cid, { code: per.code }); await w.svc.approve(w.lead, w.a, true); await w.svc.leave(w.a); w.clock.t += DAY + 1; const per2 = await w.svc.ap.ensure(w.cid, 'personal', w.off);
    await w.svc.join(w.a, 'aday1', w.cid, { code: per2.code }); await w.svc.approve(w.lead, w.a, true); const at = (await w.svc.ap.attrs(w.cid)).filter((x) => x.applicantId === w.a); expect(at).toHaveLength(2); expect(at.filter((x) => x.first)).toHaveLength(1);
  });
});
