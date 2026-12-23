import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { MemoryStore } from '../server/src/store';
import { CommunityVote } from '../server/src/communityVote';
const rd = (p: string) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const mk = () => { let t = 1_000_000; const st = new MemoryStore(); const cv = new CommunityVote(st, () => t); const lv: Record<number, number> = { 1: 10, 2: 10, 3: 2 }; cv.levelOf = async (u) => lv[u] ?? 1; const log: any[] = []; cv.notify = async (u, k, tpl) => { log.push([u, k, tpl]); }; const ann: any[] = []; cv.announceWinner = async (a) => { ann.push(a); }; return { cv, adv: (ms: number) => { t += ms; }, log, ann }; };
describe('V4.3.180 topluluk oylaması', () => {
  it('öneri → onay → oylama → tek oy → süre bitince kazanan + haber + bildirim', async () => {
    const { cv, adv, log, ann } = mk(); await cv.setCfg({ enabled: true }, 'a'); const ids: string[] = [];
    for (const n of ['Yeni stadyum', 'Daha fazla taktik', 'Yeni kupa']) { const r: any = await cv.submit(1, 'u1', { title: n, desc: n + ' için açıklama metni' }); expect(r.ok).toBe(true); ids.push(r.sug.id); expect((await cv.publicList(2)).items.length).toBe(ids.length - 1); await cv.moderate(r.sug.id, { state: 'approved' }, 'a'); }
    expect((await cv.publicList(2)).items.length).toBe(3);
    const p: any = await cv.create({ title: 'Haftanın oylaması', desc: 'Seçimini yap', options: ids }, 'a'); expect(p.ok).toBe(true); expect(p.poll.endAt - p.poll.startAt).toBe(7 * 86_400_000);
    expect(((await cv.create({ title: 'ikinci', desc: 'xx xx', options: ids }, 'a')) as any).error).toBe('poll_active');
    expect(((await cv.vote(3, p.poll.id, ids[0])) as any).error).toBe('level_low');
    expect(((await cv.vote(1, p.poll.id, ids[0])) as any).ok).toBe(true); expect(((await cv.vote(1, p.poll.id, ids[1])) as any).error).toBe('already_voted'); expect(((await cv.vote(2, p.poll.id, ids[0])) as any).ok).toBe(true);
    const me3: any = await cv.me(3); expect(me3.active.canVote).toBe(false); expect(me3.active.options[0].votes).toBe(2); /* V4.3.189: oy sayıları oy vermeden de görünür */ const me1: any = await cv.me(1); expect(me1.active.voted).toBe(ids[0]); expect(me1.active.options[0].votes).toBe(2);
    expect(log.filter((x) => x[1].startsWith('cvs:')).length).toBe(1);
    adv(7 * 86_400_000 + 1); await cv.settle(); const h: any = (await cv.me(1)).history[0]; expect(h.winner).toBe(ids[0]); expect(ann.length).toBe(1); expect(((await cv.vote(2, p.poll.id, ids[1])) as any).error).toBe('not_active');
    expect((await cv.adminSugs('won')).length).toBe(1);
  });
  it('eşitlik kazanan vermez, yeniden oylama; iptal gerekçeli arşivlenir; kapalıyken öneri yok', async () => {
    const { cv, adv } = mk(); expect(((await cv.submit(1, 'u', { title: 'abcd', desc: 'xxxxxxxxxxxx' })) as any).error).toBe('closed'); await cv.setCfg({ enabled: true }, 'a'); const ids: string[] = [];
    for (const n of ['Birinci öneri', 'İkinci öneri']) { const r: any = await cv.submit(1, 'u', { title: n, desc: n + ' açıklaması var' }); ids.push(r.sug.id); await cv.moderate(r.sug.id, { state: 'approved' }, 'a'); }
    const p: any = await cv.create({ title: 'Eşit oylama', desc: 'xx xx', options: ids, days: 1 }, 'a'); await cv.vote(1, p.poll.id, ids[0]); await cv.vote(2, p.poll.id, ids[1]); adv(86_400_001); await cv.settle();
    const h: any = (await cv.me(1)).history[0]; expect(h.tie).toBe(true); expect(h.winner).toBeNull(); const rr: any = await cv.rerun(p.poll.id, 'a'); expect(rr.ok).toBe(true);
    adv(1000); expect(((await cv.cancel(rr.poll.id, 'x', 'a')) as any).error).toBe('reason_required'); expect(((await cv.cancel(rr.poll.id, 'Teknik sorun nedeniyle', 'a')) as any).ok).toBe(true); const hh: any = (await cv.me(1)).history[0]; expect(hh.state).toBe('cancelled'); expect(hh.cancelReason).toContain('Teknik');
  });
  it('istemci ve yönetim bağlantıları', () => {
    const h = rd('web-app/src/ui/HomeAnnounce.tsx'); expect(h).toContain('CommunityVoteHome'); const f = rd('web-app/src/screens/feedback.tsx'); for (const k of ['Hata Bildir', 'Öneriler', 'Topluluk Oylaması']) expect(f).toContain(k); expect(f).not.toContain('Geçmiş Oylamalar');
    const c = rd('web-app/src/ui/CommunityVote.tsx'); for (const k of ['Oy Kullan', 'Sonuçları Gör', 'Topluluk Oylaması Başladı!', 'Oyunun geleceğine sen karar ver!']) expect(c).toContain(k);
    expect(rd('admin-panel/console.html')).toContain("V['c:cvote']"); expect(rd('server/src/app.ts')).toContain('/api/cvote/vote');
  });
});
