import { describe, it, expect } from 'vitest';
import { MemoryStore } from '../server/src/store';
import { ClanService } from '../server/src/clan';
import { ClanContrib } from '../server/src/clanContrib';
import { GlobalRank } from '../server/src/globalRank';

const T0 = Date.UTC(2026, 0, 5, 12); const DAY = 86_400_000;
async function world(nClans = 7) {
  const st = new MemoryStore(); const clock = { t: T0 }; const clans = new ClanService(st, () => clock.t); const contrib = new ClanContrib(st, clans, () => clock.t); contrib.attach();
  const g = new GlobalRank(st, clans, contrib, { seats: async () => 5 }, () => clock.t, 0); g.previewFill = false; // gerçek sıralama davranışı; önizleme ayrı testte
  const users: number[] = [], cids: number[] = [];
  for (let i = 0; i < nClans; i++) { const id = (await st.createUser({ username: `Menajer${i}`, passHash: 'x', guest: false }) as any).id as number; users.push(id); const c: any = await clans.createClan(id, `Menajer${i}`, { name: `Klan Numara ${i}`, tag: `K${i}X`, joinMode: 'open', crest: 'c01' }); cids.push(c.id); }
  const win = async (i: number, n: number) => { for (let k = 0; k < n; k++) await clans.recordWin(users[i], `w${i}-${k}-${clock.t}`); if (n > 0) { const wk = (await import('@fi/shared')).weekKey(clock.t); const cid = cids[i]; const pw: any = (await st.kvGet(`warwk:${cid}:${wk}`)) || { pts: 0 }; const pa: any = (await st.kvGet(`warall:${cid}`)) || { pts: 0 }; await st.kvPut(`warwk:${cid}:${wk}`, { ...pw, pts: pw.pts + n, played: 1 }); await st.kvPut(`warall:${cid}`, { ...pa, pts: pa.pts + n, played: 1 }); } /* V4.3.27: sıralama yalnız klanın kendi savaş puanından */ };
  return { st, clock, clans, g, users, cids, win };
}
describe('V3.11 açılış sıralaması (herkese açık)', () => {
  it('ilk 5 klan + ilk 5 menajer doğru sırada; TAG/logo/kullanıcı adı; 6. ve sonrası dışarıda', async () => {
    const w = await world(); for (let i = 0; i < 7; i++) await w.win(i, i + 1);
    const s = await w.g.splash(null); expect(s.clans.length).toBeLessThanOrEqual(10); expect(s.users.length).toBeLessThanOrEqual(10);
    expect(s.clans.slice(0, 5).map((c) => c.name)).toEqual(['Klan Numara 6', 'Klan Numara 5', 'Klan Numara 4', 'Klan Numara 3', 'Klan Numara 2']);
    expect(s.clans[0]).toMatchObject({ rank: 1, tag: 'K6X', crest: 'c01' }); expect(s.clans[0].score).toBeGreaterThan(s.clans[1].score);
    expect(s.users.slice(0, 5).map((u) => u.name)).toEqual(['Menajer6', 'Menajer5', 'Menajer4', 'Menajer3', 'Menajer2']); expect(s.users[0].tag).toBe('K6X'); expect(s.me).toBeNull();
  });
  it('önceki veri yoksa delta null; ertesi gün karşılaştırma gerçek önceki sıradan hesaplanır (puan değişimi ile karışmaz)', async () => {
    const w = await world(3); await w.win(0, 5); await w.win(1, 3); await w.win(2, 1);
    const a = await w.g.splash(null); expect(a.clans.every((c) => c.delta === null)).toBe(true); expect(a.users.every((u) => u.delta === null)).toBe(true);
    w.clock.t += DAY + 1; await w.win(1, 10); // klan1 puanı artar, sıra 2→1
    const b = await w.g.splash(null); const k1 = b.clans.find((c) => c.name === 'Klan Numara 1')!; const k0 = b.clans.find((c) => c.name === 'Klan Numara 0')!; const k2 = b.clans.find((c) => c.name === 'Klan Numara 2')!;
    expect(k1.rank).toBe(1); expect(k1.delta).toBe(1); expect(k0.rank).toBe(2); expect(k0.delta).toBe(-1); expect(k2.rank).toBe(3); expect(k2.delta).toBe(0);
  });
  it('sıralama değişince yeni sahip birinci olur (efekt sıraya bağlıdır); klanı olmayan menajerde tag boş; misafir listede yok', async () => {
    const w = await world(2); await w.win(0, 4); await w.win(1, 2); expect((await w.g.splash(null)).clans[0].name).toBe('Klan Numara 0');
    await w.win(1, 10); expect((await w.g.splash(null)).clans[0].name).toBe('Klan Numara 1');
    const g2 = (await w.st.createUser({ username: 'Misafir1', passHash: 'x', guest: true }) as any).id; await w.st.kvPut(`level:${g2}`, 5); expect((await w.g.splash(null)).users.some((u) => u.id === g2)).toBe(false);
  });
  it('kendi sıram: klanı ve menajer sırası; klansız kullanıcıda me.clan null; sıralamada olmayan kullanıcıda rank null', async () => {
    const w = await world(7); for (let i = 0; i < 7; i++) await w.win(i, i + 1);
    const s = await w.g.splash(w.users[0]); expect(s.me!.clan).toMatchObject({ name: 'Klan Numara 0', tag: 'K0X', rank: 7 }); expect(s.me!.user.rank).toBe(7);
    const lone = (await w.st.createUser({ username: 'Yalniz', passHash: 'x', guest: false }) as any).id as number; const t = await w.g.splash(lone); expect(t.me!.clan).toBeNull(); expect(t.me!.user.rank).toBeNull(); expect(t.me!.user.name).toBe('Yalniz');
  });
  it('profil resmi kv ile gelir; boş sunucuda sahte sıralama üretilmez', async () => {
    const w = await world(1); await w.win(0, 2); await w.st.kvPut(`avatar:${w.users[0]}`, '07'); expect((await w.g.splash(null)).users[0].avatar).toBe('07');
    const e = await world(0); const s = await e.g.splash(null); expect(s.clans).toEqual([]); expect(s.users).toEqual([]);
  });
  it('Aşama 77: sıfır puanlılar listeyi doldurmaz (önizleme doldurma kaldırıldı)', async () => {
    const w = await world(4); await w.win(1, 3);
    const s = await w.g.splash(null); expect(s.clans.map((c) => c.name)).toEqual(['Klan Numara 1']); expect(s.clans[0].score).toBeGreaterThan(0); expect(s.users[0].name).toBe('Menajer1'); expect(s.users.every((u) => u.score > 0)).toBe(true);
  });
});
