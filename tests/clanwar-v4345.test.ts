import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { matchState } from '../web-app/src/screens/clanWars';
import { TPL } from '../server/src/push';
const read = (f: string) => readFileSync(new URL(f, import.meta.url), 'utf8');
describe('V4.3.45 klan savaşı', () => {
  it('arayüz: mod paneli yok; sekmeler, Savaş Ara, durum etiketleri', () => {
    const c = read('../web-app/src/screens/clanWars.tsx');
    for (const t of ['Savaş Başlat', 'Aktif Savaşlar', 'Savaş Geçmişi', 'İstatistikler', 'Savaş Ara', 'Maçını Oyna', 'Bekliyor', 'Canlı', 'Otomatik Oynanıyor', 'Tamamlandı']) expect(c).toContain(t);
    expect(c).not.toMatch(/WarMgr|Manuel Savaş Yönetimi|Otomatik Savaş Yönetimi|Hızlı savaş|\/api\/war\/queue/);
  });
  it('maç durumu sunucu saatine göre türer', () => {
    expect(matchState(undefined, 1000)).toBe('wait'); expect(matchState({ at: 1000 }, 2000)).toBe('live'); expect(matchState({ at: 1000, auto: true }, 2000)).toBe('auto'); expect(matchState({ at: 1000, auto: true }, 1000 + 130_000)).toBe('done');
  });
  it('bildirim metinleri birebir', () => {
    expect(TPL.clanPair.tr[1]).toBe('Klan savaşı başladı! Rakibin belirlendi. Klanına katkı sağlamak için maçını oyna.');
    expect(TPL.clanWarRemind.tr[1]).toBe('Klan savaşının bitmesine 30 dakika kaldı. Maçını oynamayı unutma!');
    expect(TPL.clanWarAuto.tr[1]).toBe('Klana ait maçın otomatik olarak başlatılıyor. İstersen canlı maça katılabilirsin.');
    expect(TPL.clanMatchDone.tr[1]).toBe('Klan savaşı maçın tamamlandı. Sonucunu inceleyebilirsin.');
    expect(TPL.clanWarDone.tr[1]).toBe('Klan savaşının sonucu belli oldu. Klanının performansını incele!');
  });
});

import * as S from '@fi/shared';
import { MemoryStore } from '../server/src/store';
import { ClanService } from '../server/src/clan';
import { WarService } from '../server/src/war';
const T0 = Date.UTC(2026, 0, 5) - S.TZ_OFFSET_MS + 3_600_000; const MIN = 60_000;
async function clan(st: MemoryStore, svc: ClanService, pre: string, n: number) {
  const us: number[] = []; for (let i = 0; i < n; i++) us.push(((await st.createUser({ username: `${pre}${i}`, passHash: 'x', guest: false })) as any).id);
  const c: any = await svc.createClan(us[0], `${pre}0`, { name: `Klan ${pre}`, tag: pre.toUpperCase().slice(0, 4), joinMode: 'open' }); for (let i = 1; i < n; i++) await svc.join(us[i], `${pre}${i}`, c.id); return { id: c.id as number, us };
}
describe('V4.3.45 klan savaşı sunucu senaryoları', () => {
  it('Savaş Ara: 12 üye → 2 ekip, 2 üye bekler; aynı üye iki ekipte yok; yetkisiz reddedilir; ekip sayısı sabit 2 ile sınırlı değil', async () => {
    const st = new MemoryStore(); const t = { v: T0 }; const svc = new ClanService(st, () => t.v); const war = new WarService(svc, st, () => t.v); const A = await clan(st, svc, 'aa', 17); await svc.setCfg({ war: { perDay: 10 } }, 't');
    expect(await war.findWars(A.us[3])).toMatchObject({ error: 'forbidden' });
    const r: any = await war.findWars(A.us[0]); expect(r.ok).toBe(true); expect(r.teams.length).toBe(3); expect(r.waiting).toBe(2);
    const v: any = await war.me(A.us[0]); const all = v.queues.flatMap((q: any) => q.roster); expect(all.length).toBe(15); expect(new Set(all).size).toBe(15); for (const q of v.queues) expect(q.size).toBe(5);
    expect(v.find.eligible).toBe(2); expect(v.find.teams).toBe(0); expect(await war.findWars(A.us[0])).toMatchObject({ error: 'not_enough_free' });
  });
  it('iki klan: ekipler eş zamanlı eşleşir; manuel maç rakibi beklemeden oynanır; tekrar oynanamaz; replay kaydı; 15 dk kala otomatik; sonuç tek kez', async () => {
    const st = new MemoryStore(); const t = { v: T0 }; const svc = new ClanService(st, () => t.v); const war = new WarService(svc, st, () => t.v); const A = await clan(st, svc, 'ab', 10), B = await clan(st, svc, 'ba', 10);
    expect((await war.findWars(A.us[0]) as any).teams.length).toBe(2); expect((await war.findWars(B.us[0]) as any).teams.length).toBe(2);
    const made = await war.matchmake(); expect(made.length).toBe(2); const ws = await Promise.all(made.map((id) => war.getWar(id))); expect(new Set(ws.flatMap((w) => [...w!.rosterA, ...w!.rosterB])).size).toBe(20);
    const w0 = ws[0]!; const u = w0.pairs![0][0]; const s1: any = await war.startMatch(u, w0.id); expect(s1.ok).toBe(true); expect(s1.waiting).toBeUndefined(); expect(s1.match.at).toBe(t.v);
    expect(await war.startMatch(u, w0.id)).toMatchObject({ error: 'already_played' }); const rp: any = await war.replayOf(u, w0.id, 0); expect(rp.ok).toBe(true); expect(rp.res.events.length).toBeGreaterThan(0);
    // diğer üyelerin maçları başlamadı
    expect((await war.getWar(w0.id))!.matches.length).toBe(1);
    const end = w0.endAt!; t.v = end - 29 * MIN; const notes: string[] = []; war.onRemind = async (w, uids) => { notes.push('30:' + uids.length); }; war.onAuto = async (w, uids) => { notes.push('auto:' + uids.length); };
    await war.advance(); expect(notes.some((x) => x.startsWith('30:'))).toBe(true); expect((await war.getWar(w0.id))!.matches.length).toBe(1);
    t.v = end - 14 * MIN; await war.advance(); const after = (await war.getWar(w0.id))!; expect(after.matches.length).toBe(5); expect(after.matches.filter((m) => m.auto).length).toBe(4); expect(notes.filter((x) => x.startsWith('auto:')).length).toBe(2);
    await war.advance(); expect(notes.filter((x) => x.startsWith('auto:')).length).toBe(2); expect(new Set(after.matches.map((m) => m.idx)).size).toBe(5);
    t.v = end + 1; await war.advance(); const fin = (await war.getWar(w0.id))!; expect(fin.status).toBe('done'); const paid1 = JSON.stringify(fin.paid); await war.advance(); expect(JSON.stringify((await war.getWar(w0.id))!.paid)).toBe(paid1); // ödül ikinci kez oluşmaz
    expect(fin.matches.length).toBe(5);
  });
});
