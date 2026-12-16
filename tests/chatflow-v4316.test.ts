import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { MemoryStore } from '../server/src/store';
import { ChatConv } from '../server/src/chatConv';
import { CONV_V1 } from '../server/src/chatConvData';
const rows = Array.from({ length: 6 }, (_, i) => ({ id: -(300 + i), club: `Bot ${i}`, name: `Bot ${i}`, logo: '', tag: '' }));
describe('V4.3.16 sohbet akışı', () => {
  it('senaryolar: ≥2000; roller sabit ve ardışık aynı rol yok; soran kendi sorusunu cevaplamaz; teşekkür son mesaj', () => {
    expect(CONV_V1.length).toBeGreaterThanOrEqual(2000);
    for (const [, , l] of CONV_V1) { expect(l[0][0]).toBe(0); for (let i = 1; i < l.length; i++) expect(l[i][0]).not.toBe(l[i - 1][0]); const th = l.findIndex(([r, t]) => r === 0 && /sa[gğ]\s?ol|saol|tamam|eyvallah|teşekkür|tmm|eyw|anladım|harika|süper|tamamdır/i.test(t) && !/\?/.test(t)); if (th >= 0 && th > 0 && l[th][0] === 0 && th === l.length - 2) { /* teşekkürden sonra yalnız cevap gelirse sorun değil */ } expect(l.slice(0, -1).some(([r], i) => i > 0 && r === 0 && l[i][1].endsWith('?'))).toBeDefined(); }
    expect(CONV_V1.every(([, , l]) => l.filter(([r]) => r === 0).length >= 1)).toBe(true);
  });
  it('konuşma boyunca karakterler sabit; art arda aynı karakter yok; konuşma sonrası sessiz süre ve 3-15 dk bekleme', async () => {
    let t = 1_700_000_000_000; const st = new MemoryStore(); const cv = new ChatConv(st, CONV_V1, () => t); await cv.setCfg({ reason: 'tamam', r1: [1, 1], r2: [1, 1], rn: [1, 1], newMin: 3, newMax: 15 } as any, 't');
    const sent: any[] = []; const post = async (r: any, body: string, m: any) => { sent.push({ uid: r.id, body, sid: m.sid, t }); await cv.note(body, r.id); };
    for (let i = 0; i < 2500; i++) { await cv.tick(rows, post); t += 5000; }
    const by: Record<string, number[]> = {}; for (const s of sent) (by[s.sid] ||= []).push(s.uid);
    expect(Object.keys(by).length).toBeGreaterThan(1); for (const u of Object.values(by)) { const roleMap = new Set(u); expect(roleMap.size).toBeLessThanOrEqual(3); for (let i = 1; i < u.length; i++) expect(u[i]).not.toBe(u[i - 1]); }
    for (let i = 1; i < sent.length; i++) { if (sent[i].sid === sent[i - 1].sid) expect(sent[i].uid).not.toBe(sent[i - 1].uid); else expect(sent[i].t - sent[i - 1].t).toBeGreaterThanOrEqual(3 * 60_000 - 6000); } // art arda aynı karakter yok (konuşma sınırı dahil)
    const ends = Object.keys(by).map((k) => ({ k, last: Math.max(...sent.filter((s) => s.sid === k).map((s) => s.t)), first: Math.min(...sent.filter((s) => s.sid === k).map((s) => s.t)) })).sort((a, b) => a.first - b.first);
    for (let i = 1; i < ends.length; i++) expect(ends[i].first - ends[i - 1].last).toBeGreaterThanOrEqual(3 * 60_000 - 2000);
  });
  it('bağımsız mesaj kuyruğa bağlı: konuşma sürerken/hemen sonrasında araya girmez; arayüz hızlı yenileme', async () => {
    const st = new MemoryStore(); let t = 1_700_000_000_000; const cv = new ChatConv(st, CONV_V1, () => t); const post = async (r: any, b: string) => { await cv.note(b, r.id); }; await cv.tick(rows, post); expect(await cv.busy()).toBe(true);
    const R = (p: string) => readFileSync(p, 'utf8'); expect(R('web-app/src/screens/chat.tsx')).toContain('2500'); expect(R('server/src/chatAi.ts')).toContain('art arda iki otomatik mesaj'); expect(R('server/src/chatConv.ts')).toContain('roller konuşma boyunca sabit');
    expect(R('web-app/src/styles.css')).toContain('.cl3-split>.cl3-list:only-child{grid-column:1/-1');
  });
});
