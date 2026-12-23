import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import * as S from '@fi/shared';
import { MemoryStore } from '../server/src/store';
import { ClanService } from '../server/src/clan';
import { WarService } from '../server/src/war';
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { useStore } from '../web-app/src/game/store';
import { warCfgOk, warTps, WarLive } from '../web-app/src/screens/warLive';
const rd = (f: string) => readFileSync(f, 'utf8');
const T0 = Date.UTC(2026, 0, 5) - S.TZ_OFFSET_MS + 3_600_000;
async function clan(st: MemoryStore, svc: ClanService, pre: string, n: number) {
  const us: number[] = []; for (let i = 0; i < n; i++) us.push(((await st.createUser({ username: `${pre}${i}`, passHash: 'x', guest: false })) as any).id);
  const c: any = await svc.createClan(us[0], `${pre}0`, { name: `Klan ${pre}`, tag: pre.toUpperCase().slice(0, 4), joinMode: 'open' }); for (let i = 1; i < n; i++) await svc.join(us[i], `${pre}${i}`, c.id); return { id: c.id as number, us };
}
describe('V4.3.105 klan savaşı canlı ekranda oynar', () => {
  it('sunucu manuel maçta kadro+seed gönderir; istemci aynı motorla aynı skoru üretir; bozuk/uyumsuz yapılandırma reddedilir', async () => {
    const st = new MemoryStore(); const t = { v: T0 }; const svc = new ClanService(st, () => t.v); const war = new WarService(svc, st, () => t.v);
    const A = await clan(st, svc, 'ab', 10), B = await clan(st, svc, 'ba', 10); await war.findWars(A.us[0]); await war.findWars(B.us[0]); const made = await war.matchmake(); const w0: any = await war.getWar(made[0]);
    const u = w0.pairs![0][0]; const s1: any = await war.startMatch(u, w0.id); expect(s1.ok).toBe(true); const rp = s1.replay; expect(rp.res.cfg?.home?.lineup?.length).toBeGreaterThan(0); expect(rp.res.cfg.seed).toBe(`${w0.id}:0`);
    expect(warCfgOk(JSON.parse(JSON.stringify(rp.res.cfg)), rp.res.score)).toBe(true); // JSON gidiş-dönüşünden sonra da aynı skor
    expect(warCfgOk(rp.res.cfg, [rp.res.score[0] + 1, rp.res.score[1]])).toBe(false); expect(warCfgOk(null)).toBe(false); expect(warCfgOk({ home: { lineup: [] }, away: { lineup: [] } })).toBe(false);
    const rr: any = await war.replayOf(u, w0.id, 0); expect(rr.res.cfg).toBeTruthy(); // "Canlı İzle" de aynı kaydı kullanır
    expect(warTps('normal')).toBeGreaterThan(0);
    Object.assign((useStore as any).getInitialState(), { params: { cfg: rp.res.cfg, side: 'home' } }); /* SSR başlangıç durumunu okur */ const html = renderToString(createElement(WarLive)); expect(html).toContain('data-testid="war-live"'); expect(html).toContain('İstatistikler'); expect(html).toContain('Topa sahip olma'); expect(html).toContain('big lv-sc'); expect(html).toContain('Olay Akışı'); // normal canlı ekran düzeniyle açılır
  });
  it('istemci: Maçını Oyna / Canlı İzle canlı ekrana gider, biten maç eski tekrar ekranında; ekran kayıtlı; lig canlı servisine dokunmaz', () => {
    const c = rd('web-app/src/screens/clanWars.tsx'); expect(c).toContain("go('warLive'"); expect(c).toContain('WL.warCfgOk'); expect(c).toContain("matchState(myM, now) !== 'done'"); expect(c).toContain("go('replay', { key })"); expect(c).toContain('liveOpened'); expect(c).toContain("m && liveOpened ? L('Maç başladı.'");
    expect(rd('web-app/src/App.tsx')).toContain('warLive: WarLive');
    const w = rd('web-app/src/screens/warLive.tsx'); expect(w).not.toContain('matchservice'); expect(w).not.toMatch(/mutate\(|persist\(|finishMyMatch/); expect(w).toContain('İstatistikler'); expect(w).toContain('Olay Akışı'); expect(w).toContain('startRenderLoop');
    expect(rd('server/src/war.ts')).toContain('elle ve otomatik maçlarda sıkıştırılmış saklanır');
  });
});
