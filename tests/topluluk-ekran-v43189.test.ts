import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { MemoryStore } from '../server/src/store';
import { CommunityVote } from '../server/src/communityVote';
const rd = (p: string) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
describe('V4.3.189 topluluk oylaması ekranı', () => {
  it('tek tam genişlik bilgi paneli + ayrı üç sütun ızgara, kısa buton, yeşil/altın vurgu', () => {
    const t = rd('web-app/src/ui/CommunityVote.tsx'), c = rd('web-app/src/styles.css');
    expect(t).toContain('cv-head'); expect(t).toContain('cv-grid'); expect(t.indexOf('cv-head')).toBeLessThan(t.indexOf('cv-grid'));
    expect(t).toContain("L('Oy Ver', 'Vote')"); expect(t).not.toContain('Bu Öneriye Oy Ver'); expect(t).toContain('Oy Verildi'); expect(t).not.toContain('HistTab'); /* V4.3.212: geçmiş oylamalar gösterilmez */ expect(t).toContain("L('Yönetim', 'Admin')");
    expect(c).toMatch(/\.cv-grid\{display:grid;grid-template-columns:repeat\(3,minmax\(0,1fr\)\)/); expect(c).toContain('.cv-opt.mine{border:2px solid #2ecc71'); expect(c).toContain('.cv-hopt.win{border:2px solid #ffd34e'); expect(c.split('V4.3.189')[1]).not.toMatch(/env\(safe-area/);
  });
  it('sunucu: oy sayısı/yüzdesi oy vermeden de gerçek veriyle gelir; öneren takım adı; oy sonrası canVote=false', async () => {
    let t = 1e9; const cv = new CommunityVote(new MemoryStore() as any, () => t); cv.levelOf = async () => 10; cv.notify = async () => {}; cv.announceWinner = async () => {}; cv.teamOf = async (u, f) => (u === 1 ? 'Alfa FK' : f);
    await cv.setCfg({ enabled: true }, 'a'); const ids: string[] = []; const u: any = await cv.submit(1, 'user1', { title: 'Oyuncu önerisi', desc: 'Açıklama metni uzun' }); ids.push(u.sug.id); await cv.moderate(u.sug.id, { state: 'approved' }, 'a'); const y: any = await cv.adminAdd({ title: 'Yönetim önerisi', desc: 'Açıklama' }, 'a'); ids.push(y.sug.id);
    const p: any = await cv.create({ title: 'Oylama', desc: 'açıklama', options: ids, days: 1 }, 'a'); await cv.vote(2, p.poll.id, ids[0]); await cv.vote(3, p.poll.id, ids[0]); await cv.vote(4, p.poll.id, ids[1]);
    const a: any = (await cv.me(9)).active; expect(a.canVote).toBe(true); expect(a.total).toBe(3); const o0 = a.options.find((x: any) => x.id === ids[0]); expect(o0.votes).toBe(2); expect(o0.pct).toBe(66.7); expect(o0.by).toBe('Alfa FK'); expect(a.options.find((x: any) => x.id === ids[1]).by).toBe('Yönetim');
    await cv.vote(9, p.poll.id, ids[1]); const b: any = (await cv.me(9)).active; expect(b.canVote).toBe(false); expect(b.voted).toBe(ids[1]); expect(((await cv.vote(9, p.poll.id, ids[0])) as any).error).toBe('already_voted');
  });
});
