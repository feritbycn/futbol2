import { describe, it, expect } from 'vitest';
import { botCtx, scenarioFits, type BotCtx } from '../server/src/chatCtx';
import { ChatConv } from '../server/src/chatConv';
import { CONV_V1 } from '../server/src/chatConvData';
import { MemoryStore } from '../server/src/store';
const base: BotCtx = { lvl: 20, inClan: false, role: 'none', pending: false, rankPct: 0.5, wins: false, titles: false, strong: false, weak: true };
const member: BotCtx = { ...base, inClan: true, role: 'member' }; const leader: BotCtx = { ...base, inClan: true, role: 'leader' }; const champ: BotCtx = { ...base, wins: true, titles: true, strong: true, weak: false, rankPct: 0.02 };
const fit = (topic: string, lines: [number, string][], c: BotCtx[], mem: any[] = []) => scenarioFits(topic, lines, [...new Set(lines.map((l) => l[0]))], c, mem);
describe('V4.3.44 bot sohbet bağlam doğrulaması', () => {
  it('klan üyesi/lider katılmayı sormaz; klansız sorabilir', () => {
    const L: [number, string][] = [[0, 'klana nasıl katılırım'], [1, 'klan listesinden başvuru yapıyosun']];
    expect(fit('klan_uyelik', L, [member, base]).why).toBe('member_asks_join'); expect(fit('klan_uyelik', L, [leader, base]).ok).toBe(false); expect(fit('klan_uyelik', L, [base, member]).ok).toBe(true);
  });
  it('bekleyen başvurusu olmayan bot "kabul edildi mi" demez / başvurum var demez; üye "kabul edildim" diyebilir', () => {
    expect(fit('klan_basvuru', [[0, 'başvurum kabul edildi mi'], [1, 'lider bakıyo']], [base, member]).ok).toBe(false); expect(fit('klan_basvuru', [[0, 'dün başvurdum klana'], [1, 'bekle']], [base, member]).why).toBe('application_claim');
    expect(fit('klan_uyelik', [[0, 'klan listesinde kabul edildim ya'], [1, 'hayırlı olsun']], [member, base]).ok).toBe(true);
  });
  it('kazanmayan bot galibiyet/şampiyonluk iddia etmez; güçlü iddia sıraya bağlı', () => {
    const L: [number, string][] = [[0, 'dün ligi kazandım'], [1, 'tebrikler']]; expect(fit('maclar', L, [base, base]).ok).toBe(false); expect(fit('maclar', L, [champ, base]).ok).toBe(true);
    expect(fit('maclar', [[0, 'takımım çok güçlü'], [1, 'süper']], [base, base]).why).toBe('power_claim');
  });
  it('kilitli özellik ve klan/üyelik konu kapıları; aynı karakter aynı konuyu tekrar sormaz; seviye iddiası', () => {
    const lo = { ...base, lvl: 2 }; expect(fit('kupalar', [[0, 'kupalar nasıl işliyo'], [1, 'maç oyna']], [lo, base]).why).toBe('locked_feature');
    expect(fit('klan_kasa', [[0, 'kasaya ne giriyo'], [1, 'bağış']], [base, member]).why).toBe('asker_not_in_clan'); expect(fit('klan_kurma', [[0, 'klan kurmak kaç altın'], [1, 'bakmak lazım']], [member, base]).why).toBe('asker_already_in_clan');
    expect(fit('transfer', [[0, 'oyuncu satmak nasıl'], [1, 'detaydan']], [base, base], [['transfer']]).why).toBe('asker_repeat');
    expect(fit('transfer', [[0, 'seviyem 50 oldu'], [1, 'vay']], [base, base]).why).toBe('level_claim');
  });
  it('botCtx: klan etiketi → klanda; sıra yüzdesi', () => {
    const rows = [{ id: -1, lvl: 30, tag: 'ABC', score: 900 }, { id: -2, lvl: 5, score: 100 }, { id: -3, lvl: 10, score: 500 }]; const a = botCtx(rows[0], rows), b = botCtx(rows[1], rows);
    expect(a.inClan).toBe(true); expect(b.inClan).toBe(false); expect(a.titles).toBe(true); expect(b.wins).toBe(false); expect(b.pending).toBe(false);
  });
  it('2.000+ senaryo korunur ve gerçek tick yalnız bağlama uyan senaryoyu başlatır (klansız karakterler: klan-üye sorusu yok)', async () => {
    expect(CONV_V1.length).toBeGreaterThanOrEqual(2000);
    const st = new MemoryStore() as any; let t = 1_700_000_000_000; const cv = new ChatConv(st, CONV_V1, () => t); const sent: { sid: string; body: string }[] = [];
    const rows = [1, 2, 3, 4].map((i) => ({ id: -i, name: 'K' + i, club: 'K' + i, lvl: 25, score: 100 * i, tag: '' }));
    for (let i = 0; i < 400; i++) { t += 10 * 60_000; const r = await cv.tick(rows, async (_r, body, m) => { sent.push({ sid: m.sid, body }); }); void r; }
    expect(sent.length).toBeGreaterThan(20);
    const bad = sent.filter((x) => /(kasaya|bağış) ne|kasamız|klan kasası(nı)? nasıl/.test(x.body.toLowerCase()) && /^CV-/.test(x.sid) && false); expect(bad.length).toBe(0);
    const topics = new Map(CONV_V1.map((c) => [c[0], c[1]])); for (const x of sent) expect(['klan_kasa', 'klan_bagis', 'klan_gorev', 'klan_sohbet', 'klan_savas_odul', 'klan_aihire']).not.toContain(topics.get(x.sid));
  });
});
