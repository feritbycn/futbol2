import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import * as S from '@fi/shared';
import * as G from '../web-app/src/game/state';
import * as AR from '../web-app/src/game/arena';
import * as Y from '../web-app/src/game/youthLeague';
import * as A from '../web-app/src/game/academy';
import { waitOrder } from '../web-app/src/ui/WaitArena';
import { featImg } from '../web-app/src/ui/FeatureIntro';
import { NAV_ITEMS } from '../web-app/src/ui/common';
import { ROUTE_MAP } from '../web-app/src/game/routeMap';
import { useStore } from '../web-app/src/game/store';
import { MatchEngine } from '@fi/match-engine';

/** Kullanıcının verdiği özgün dosyaların özetleri: tek bayt bile değişmemeli. */
const SHA: Record<string, string> = {
  '01_online_arena.png': '2e5e60cf11556d25a9ddb79df0b4d37a52a59bc495e6bbb52d77d944d5a9232c',
  '02_atak_arenasi.png': '995a0216d2cb45235f1a3d46f7a0ba986f7d5fc3bc5957fdd6a26f25063d904d',
  '03_taktik_savaslari.png': 'c1dff90de0545d4c9551afe78d095b9108236c8ede27086de55a0e055e8e0355',
  '04_dostluk_maclari.png': '27cb27090660310a5ad08b94f8f6d0cdac8d366be0b41b4334e34a6a15616926',
  '05_taktik_antrenmani.png': '6c58cc745442ab1001f2c781110730f8b7f938b9a761a1adf69eb62c7b772e60',
  '06_altyapi_ligi.png': '51cfaa48e55481b2ffdf3ff71f3bc18b481af6f6d1f6e80515c1c148dc605d4d',
  '07_yetenek_avi.png': '92e376a630df16c02c972029737470045ec1cf259358dd77353b21413883e8db',
  '08_arena_siralamasi.png': '1b07f9d0eb3916918f6b4b4a720da4709ef6471fc70739fe1fdcbb1f97391f9d',
  '09_arena_mac_gecmisi.png': 'e996897eed41b02ae31a471beeddabcaeb4a58b3ea2ca3ecb209b74d5614d173',
};
const mk = () => { const s: any = G.newSave({ lang: 'tr', username: 'AR', guest: true, club: { name: 'Test FK', short: 'TFK', country: 'TR', leagueId: 'M-TR-4', gender: 'M', colors: ['#fff', '#000'], logo: '05' } as any } as any); s.facilities.academy = 5; s.staff.youth = 3; return s as G.Save; };
const src = (p: string) => readFileSync(`web-app/src/${p}`, 'utf8');
describe('V4.3.260 Online Arena — istemci', () => {
  it('logolar: özgün PNG’ler değişmeden, saydam ve doğru menüye bağlı', () => {
    const dir = 'web-app/public/assets/arena'; expect(readdirSync(dir).sort()).toEqual(Object.keys(SHA).sort()); for (const [f, h] of Object.entries(SHA)) { const b = readFileSync(`${dir}/${f}`); expect(createHash('sha256').update(b).digest('hex'), f).toBe(h); expect(b[25], `${f} RGBA`).toBe(6); }
    expect(AR.LOGO).toEqual({ arena: './assets/arena/01_online_arena.png', attack: './assets/arena/02_atak_arenasi.png', battles: './assets/arena/03_taktik_savaslari.png', friendly: './assets/arena/04_dostluk_maclari.png', training: './assets/arena/05_taktik_antrenmani.png', youth: './assets/arena/06_altyapi_ligi.png', talent: './assets/arena/07_yetenek_avi.png', rank: './assets/arena/08_arena_siralamasi.png', history: './assets/arena/09_arena_mac_gecmisi.png' });
    expect(AR.TABS.length).toBe(8); expect(new Set(Object.values(AR.LOGO)).size).toBe(9); expect(NAV_ITEMS.some((x) => x[0] === 'arena')).toBe(true); expect(ROUTE_MAP.arenaMatch.main).toBe('arena'); expect(featImg('arena:talent')).toBe(AR.LOGO.talent); expect(src('ui/common.tsx')).toContain('ARENA_LOGO.arena'); expect(src('styles.css')).toMatch(/\.aro-logo\{object-fit:contain/);
  });
  it('mod adları 16 dilde çeviri sisteminden gelir', () => { const fs = readdirSync('localization').filter((f) => f.endsWith('.json')); expect(fs.length).toBe(16); for (const f of fs) { const d = JSON.parse(readFileSync(`localization/${f}`, 'utf8')); for (const k of ['nav.arena', 'arena.title', 'arena.new', ...AR.TABS.flatMap((t) => [`arena.${t}`, `arena.d.${t}`])]) expect(d[k], `${f} ${k}`).toBeTruthy(); } expect(JSON.parse(readFileSync('localization/tr.json', 'utf8'))['arena.attack']).toBe('Atak Arenası'); });
  it('sunucu maçında sona atlama / hız / duraklatma düğmesi yok', () => { const m = src('screens/arenaMatch.tsx'); expect(m).not.toMatch(/act: 'skip'/); expect(m).toMatch(/\{local && !done && <button className="mb" onClick=\{\(\) => void act\(\{ act: 'pause'/); expect(m).toMatch(/\{local && !done && <button className="mb mb-sp"/); expect(m).toContain('Rakip taktiğini değiştirdi'); expect(m).toContain('Öneriyi Uygula'); expect(m).toContain('Kendi Taktiğim'); });
  it('bildirim/tanıtım yolu doğru sekmeyi açar; geçersiz yol ana ekrana düşer', () => { expect(AR.splitRoute('arena/youth')).toEqual({ screen: 'arena', params: { tab: 'youth' } }); expect(AR.splitRoute('arena/yok')).toEqual({ screen: 'arena' }); expect(AR.splitRoute('clan/wars')).toEqual({ screen: 'clan' }); });
  it('bekleme alanı duruma göre sıralanır', () => { const b = { waitMs: 3e6, net: true, enabled: true, invites: 0, youth: 9, cur: false }; expect(waitOrder(b)[0]).toBe('attack'); expect(waitOrder(b).length).toBe(6); expect(waitOrder({ ...b, waitMs: 60_000 })[0]).toBe('training'); expect(waitOrder({ ...b, invites: 1 })[0]).toBe('friendly'); expect(waitOrder({ ...b, net: false })).toEqual(['training', 'youth', 'talent']); const y = waitOrder({ ...b, youth: 2 }); expect(y.indexOf('talent')).toBeLessThan(y.indexOf('youth')); });
  it('antrenman kopyası ana takımı değiştirmez; karşılaştırma ve rapor gerçek motordan', async () => {
    const s = mk(); useStore.setState({ save: s } as any); const snap = () => { const x = useStore.getState().save as any; return JSON.stringify([x.players.map((p: any) => [p.id, p.fitness, p.injury, p.suspension, p.ovr, p.attrs]), x.tactics, x.lineupIds, x.formationId, x.money, x.round]); }; useStore.getState().mutate(() => undefined); const b = snap(); AR.setLab({ formationId: '4-3-3', lineupIds: AR.autoXI(s, '4-3-3'), tactics: { ...S.DEFAULT_TACTICS, press: 'high' } }); expect(AR.labOf(useStore.getState().save as any).formationId).toBe('4-3-3'); const l = AR.labOf(useStore.getState().save as any); const h = AR.labSetup(s, l); const o = AR.aiTeam('t', AR.setupPw(h), 'M'); const m = new AR.LocalMatch('training', { id: 'l1', seed: 'l1', home: h, away: AR.aiSetup(o, 'M') }, o, 'hard', () => undefined, () => undefined); let t = 1000; for (let i = 0; i < 4000 && !m.done; i++) { t += 500; m.pump(t); } m.pump(t + 1); expect(m.done).toBe(true); const r = AR.report(m.end.res, m.cfg); expect(r.players.length).toBe(11); expect(r.grades.length).toBe(4); expect(r.tips.length).toBeGreaterThan(0); const c = await AR.compare(s, { formationId: s.formationId, lineupIds: s.lineupIds, tactics: s.tactics }, l, { diff: 'medium', char: '' }, 3, () => undefined); expect(c[0].w + c[0].d + c[0].l).toBe(3); { const x = JSON.parse(snap()), y = JSON.parse(b); x.forEach((v: any, i: number) => expect(v, `alan ${i}`).toEqual(y[i])); }
    expect(await m.act({ act: 'skip' })).toEqual({ ok: false, error: 'not_allowed' });
  }, 30_000);
  it('altyapı ligi: ana takım etkilenmez, gelişim günlük ve sezonluk sınırlı, aynı hafta iki kez işlenmez', () => {
    const s = mk(); expect(Y.ensure(s)).toBeUndefined(); A.intake(s); const a = A.aOf(s); while (a.youth.length < 8) { const y = JSON.parse(JSON.stringify(a.youth[0])); y.id = `T${a.youth.length}`; a.youth.push(y); } const main = JSON.stringify([s.players, s.money, s.lineupIds, s.round, s.fixtures]); const y = Y.ensure(s)!; expect(y.teams.length).toBe(7); expect(new Set(y.teams.map((t) => t.name)).size).toBe(7); for (let r = 1; r <= 7; r++) expect(new Set(Y.pairs(r).flat()).size).toBe(8); const all = [1, 2, 3, 4, 5, 6, 7].flatMap((r) => Y.pairs(r).map((p) => [...p].sort().join())); expect(new Set(all).size).toBe(28);
    const o0 = a.youth.map((p) => p.ovr); const play = () => { const q = Y.yOf(s)!; const n = q.no, rd = q.round; const o = Y.teamOf(s, q, Y.pairs(rd)[0][1]); const res = new MatchEngine({ id: `y${n}-${rd}`, seed: `y${n}-${rd}`, home: Y.setup(s, q), away: AR.aiSetup(o, 'M') }).runToEnd(); const d = Y.finish(s, n, rd, res); expect(d).toBeTruthy(); expect(Y.finish(s, n, rd, res)).toBeNull(); return d!; }; const ds = [play(), play(), play(), play()]; expect(ds.map((d) => d.dev)).toEqual([true, true, true, false]); expect(Object.values(Y.yOf(s)!.table).reduce((x, r) => x + r.p, 0)).toBe(32); for (let i = 0; i < 3; i++) play(); expect(Y.yOf(s)!.no).toBe(2); expect(Y.yOf(s)!.past.length).toBe(1);
    for (let k = 0; k < 90; k++) { Y.yOf(s)!.n = 0; play(); } a.youth.forEach((p, i) => { expect(p.ovr - o0[i]).toBeLessThanOrEqual(Y.UP_MAX); expect(p.ovr).toBeLessThanOrEqual(p.potential); }); expect(a.youth.some((p, i) => p.ovr > o0[i])).toBe(true); expect(JSON.stringify([s.players, s.money, s.lineupIds, s.round, s.fixtures])).toBe(main);
  }, 60_000);
});
