import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { MemoryStore } from '../server/src/store';
import { CommunityVote } from '../server/src/communityVote';
const rd = (p: string) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const mk = () => { let t = 1_000_000_000; const cv = new CommunityVote(new MemoryStore() as any, () => t); const teams: Record<number, string> = { 1: 'Alfa FK', 2: 'Beta SK' }; cv.levelOf = async () => 10; cv.notify = async () => {}; cv.announceWinner = async () => {}; cv.teamOf = async (u, f) => teams[u] || f;
  const gold: any[] = []; const wins: any[] = []; cv.grantGold = async (u, g, ti, by) => { gold.push([u, g, by]); return `B${gold.length}`; }; cv.notifyWin = async (u, k, p) => { wins.push([u, k, p]); }; return { cv, teams, gold, wins, adv: (ms: number) => { t += ms; } }; };
const seed = async (cv: CommunityVote) => { await cv.setCfg({ enabled: true }, 'a'); const ids: string[] = []; const defs: [number, string][] = [[1, 'Yeni stadyum'], [2, 'Daha çok taktik'], [2, 'Büyük kupa']]; for (const [u, n] of defs) { const r: any = await cv.submit(u, `user${u}`, { title: n, desc: n + ' için açıklama metni' }); ids.push(r.sug.id); await cv.moderate(r.sug.id, { state: 'approved' }, 'a'); } return ids; };
describe('V4.3.186 gelişmiş topluluk yönetimi', () => {
  it('düzenlenmiş başlık yayınlanır, orijinal değişmez; "Öneren" takım adı; takım adı değişse de sahiplik değişmez', async () => {
    const { cv, teams, adv } = mk(); const ids = await seed(cv);
    const p: any = await cv.create({ title: 'Oylama', desc: 'açıklama', options: ids, days: 1, edits: { [ids[0]]: { title: 'Stadyum yenileme', desc: 'Düzenlenmiş açıklama' } } }, 'a'); expect(p.ok).toBe(true);
    const a: any = (await cv.me(1)).active; const o = a.options.find((x: any) => x.id === ids[0]); expect(o.title).toBe('Stadyum yenileme'); expect(o.by).toBe('Alfa FK');
    const orig = (await cv.adminSugs()).find((x: any) => x.id === ids[0])!; expect(orig.title).toBe('Yeni stadyum');
    teams[1] = 'Yeni Ad FK'; expect(((await cv.me(2)).active.options.find((x: any) => x.id === ids[0]) as any).by).toBe('Yeni Ad FK'); expect(orig.uid).toBe(1); adv(1);
    expect(((await cv.create({ title: 'Kötü', desc: 'xx xx', options: ids, edits: { [ids[0]]: { title: 'a', desc: 'b' } } }, 'a')) as any).error).toBe('poll_active');
  });
  it('birleştirilen önerinin tüm sahipleri kayıtlı; ödül yalnız kayıtlı sahiplere, tekrar verilmez, kayıt kalıcı', async () => {
    const { cv, gold, wins, adv } = mk(); const ids = await seed(cv); expect(((await cv.moderate(ids[2], { state: 'merged', mergedInto: ids[1] }, 'a')) as any).ok).toBe(true);
    const p: any = await cv.create({ title: 'Oylama', desc: 'açıklama', options: [ids[0], ids[1]], days: 1 }, 'a'); await cv.vote(1, p.poll.id, ids[1]); adv(86_400_001); await cv.settle();
    const ap: any = (await cv.adminPolls())[0]; expect(ap.winner).toBe(ids[1]); expect(ap.owners.map((o: any) => o.uid)).toEqual([2]);
    const adminSugs = await cv.adminSugs(); expect(adminSugs.find((x: any) => x.id === ids[1])!.owners.length).toBe(1);
    expect(((await cv.award(p.poll.id, { grants: [{ uid: 1, gold: 100 }], reason: 'neden', confirm: true }, 'adm')) as any).error).toBe('invalid:owner');
    expect(((await cv.award(p.poll.id, { grants: [{ uid: 2, gold: 0 }], reason: 'neden', confirm: true }, 'adm')) as any).error).toBe('invalid:gold');
    expect(((await cv.award(p.poll.id, { grants: [{ uid: 2, gold: 5000 }], reason: 'neden' }, 'adm')) as any).error).toBe('confirm_required');
    const ok: any = await cv.award(p.poll.id, { grants: [{ uid: 2, gold: 5000 }], reason: 'Harika öneri', confirm: true }, 'adm'); expect(ok.ok).toBe(true); expect(gold).toEqual([[2, 5000, 'adm']]); expect(wins.length).toBe(1);
    expect(((await cv.award(p.poll.id, { grants: [{ uid: 2, gold: 5000 }], reason: 'Harika öneri', confirm: true }, 'adm')) as any).error).toBe('already_rewarded'); expect(gold.length).toBe(1);
    const log: any[] = await cv.rewardLog(); expect(log[0]).toMatchObject({ uid: 2, gold: 5000, by: 'adm', pollId: p.poll.id, sugId: ids[1], votes: 1, pct: 100 }); expect(log[0].originalTitle).toBe('Daha çok taktik');
    expect(((await cv.adminPolls())[0] as any).owners[0].rewarded).toBe(true);
  });
  it('birleştirilmiş önerinin sahipleri arasından seçili kişilere ödül', async () => {
    const { cv, gold, adv } = mk(); const ids = await seed(cv); await cv.moderate(ids[0], { state: 'merged', mergedInto: ids[1] }, 'a');
    const p: any = await cv.create({ title: 'Oylama', desc: 'açıklama', options: [ids[1], ids[2]], days: 1 }, 'a'); await cv.vote(1, p.poll.id, ids[1]); adv(86_400_001); await cv.settle();
    const ap: any = (await cv.adminPolls())[0]; expect(ap.owners.map((o: any) => o.uid).sort()).toEqual([1, 2]);
    expect(((await cv.award(p.poll.id, { grants: [{ uid: 1, gold: 300 }, { uid: 2, gold: 700 }], reason: 'iki sahip', confirm: true }, 'adm')) as any).ok).toBe(true); expect(gold.length).toBe(2);
  });
  it('katkı sıralaması, kullanıcı geçmişi, işlem günlüğü; kazanma ≠ oyuna eklenme', async () => {
    const { cv, adv } = mk(); const ids = await seed(cv); const p: any = await cv.create({ title: 'Oylama', desc: 'açıklama', options: [ids[0], ids[1]], days: 1 }, 'a'); await cv.vote(1, p.poll.id, ids[0]); adv(86_400_001); await cv.settle();
    let r: any[] = await cv.rank('all'); const a = r.find((x) => x.uid === 1)!; expect(a.won).toBe(1); expect(a.shipped).toBe(0); expect(a.submitted).toBe(1);
    expect(((await cv.moderate(ids[0], { state: 'shipped' }, 'a')) as any).ok).toBe(true); r = await cv.rank('all'); expect(r[0].uid).toBe(1); expect(r[0].shipped).toBe(1);
    expect((await cv.rank('week')).find((x) => x.uid === 1)!.shipped).toBe(1); adv(40 * 86_400_000); expect((await cv.rank('month')).find((x) => x.uid === 1)).toBeUndefined();
    const h: any = await cv.userHistory(1); expect(h.sugs.length).toBe(1); expect(h.polls[0].won).toBe(true); const lg: any[] = await cv.actionLog(); expect(lg.some((x) => x.action === 'cvote.create')).toBe(true);
  });
  it('yönetimin kendi eklediği öneriyle oylama başlatılır; sahibi yoktur, ödül/sıralamaya girmez', async () => {
    const { cv, adv } = mk(); await cv.setCfg({ enabled: true }, 'a'); const ids: string[] = [];
    for (const n of ['Yönetim önerisi bir', 'Yönetim önerisi iki']) { const r: any = await cv.adminAdd({ title: n, desc: n + ' açıklaması' }, 'adm'); expect(r.ok).toBe(true); ids.push(r.sug.id); }
    expect(((await cv.adminAdd({ title: 'ab', desc: 'xx' }, 'adm')) as any).error).toBe('invalid:title');
    const p: any = await cv.create({ title: 'Yönetim oylaması', desc: 'açıklama', options: ids, days: 1 }, 'adm'); expect(p.ok).toBe(true); expect(((await cv.vote(1, p.poll.id, ids[0])) as any).ok).toBe(true);
    expect(((await cv.me(1)).active.options[0] as any).by).toBe('Yönetim'); adv(86_400_001); await cv.settle();
    const ap: any = (await cv.adminPolls())[0]; expect(ap.winner).toBe(ids[0]); expect(ap.owners).toEqual([]);
    expect(((await cv.award(p.poll.id, { grants: [{ uid: 0, gold: 100 }], reason: 'deneme', confirm: true }, 'adm')) as any).error).toBe('invalid:owner'); expect(await cv.rank('all')).toEqual([]);
  });
  it('aktif oylama pasife alınır (gizli, oy alınmaz, süre durur) ve yeniden aktif edilir', async () => {
    const { cv, adv } = mk(); const ids = await seed(cv); const p: any = await cv.create({ title: 'Oylama', desc: 'açıklama', options: [ids[0], ids[1]], days: 1 }, 'a'); expect(((await cv.vote(1, p.poll.id, ids[0])) as any).ok).toBe(true);
    expect(((await cv.pause(p.poll.id, 'x', 'adm')) as any).error).toBe('reason_required'); expect(((await cv.pause(p.poll.id, 'Hata düzeltmesi', 'adm')) as any).ok).toBe(true);
    expect(((await cv.me(2)) as any).active).toBeNull(); expect(((await cv.vote(2, p.poll.id, ids[1])) as any).error).toBe('not_active');
    expect(((await cv.create({ title: 'Yeni', desc: 'açıklama', options: ids.slice(0, 2), days: 1 }, 'a')) as any).error).toBe('poll_active');
    const before = (await cv.adminPolls())[0].endAt; adv(3_600_000); await cv.settle(); expect((await cv.adminPolls())[0].state).toBe('paused');
    const r: any = await cv.resume(p.poll.id, 'adm'); expect(r.ok).toBe(true); expect(r.endAt).toBe(before + 3_600_000); const a: any = (await cv.me(2)).active; expect(a.total).toBe(1); expect(((await cv.vote(2, p.poll.id, ids[1])) as any).ok).toBe(true);
    expect(((await cv.resume(p.poll.id, 'adm')) as any).error).toBe('not_paused');
  });
  it('yönetim arayüzü: 7 sekme, düzenleme ekranı, ödül ve sıralama', () => {
    const c = rd('admin-panel/console.html'); for (const k of ['Gelen Öneriler', 'Aktif Oylama', 'Geçmiş Oylamalar', 'Ödül Yönetimi', 'Katkı Sıralaması', 'İşlem Geçmişi', 'Ayarlar', 'Seçilenleri Düzenle ve Oylamaya Sun', 'Altın Ödülü Ver', 'Ödül Verildi', 'En çok önerisi oyuna eklenen kullanıcılar', 'Haftalık', 'Aylık', 'Tüm zamanlar', 'Önizleme', 'Toplam öneri', 'Onaylanan', 'Oyuna eklenen', 'Bekleyen ödül', 'Oyuncu, takım veya öneri ara', 'Birleştir', 'Reddet', 'Onayla', 'İncele', 'Yeni Öneri Ekle', 'Pasife Al', 'Yeniden Aktif Et', 'const dlg=']) expect(c).toContain(k);
    expect(rd('web-app/src/ui/CommunityVote.tsx')).toContain('Öneren'); const a = rd('server/src/app.ts'); for (const k of ['/admin/cvote/rank', '/admin/cvote/user/:uid', '/admin/cvote/poll/:id/award', '/admin/cvote/log', 'cvoteWin']) expect(a + rd('server/src/push.ts')).toContain(k);
  });
});
