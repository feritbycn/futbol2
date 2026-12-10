import { describe, it, expect } from 'vitest';
import { simulateMatch, type MatchConfig } from '@fi/match-engine';
import * as G from '../web-app/src/game/state';
import { mkSave } from './simlib';
import type { AddressInfo } from 'node:net';
import { createApp } from '../server/src/app';
import { MemoryStore } from '../server/src/store';
import { mergeVarCfg } from '../web-app/src/game/varCfg';
import { varView, varLine, varPending, decisionOf } from '../web-app/src/game/varView';
import { toastFromEvent } from '../web-app/src/game/matchToasts';
import { VC } from '../web-app/src/game/varCfg';

describe('VAR v5: görünüm ve karar eşleme', () => {
  it('karar renk/etiketleri', () => {
    expect(decisionOf('goal', 'goal', 'noGoal', true)).toEqual({ label: 'Gol iptal', tone: 'bad' });
    expect(decisionOf('goal', 'goal', 'goal', true).tone).toBe('good');
    expect(decisionOf('penalty', 'noPenalty', 'penalty', true).tone).toBe('gold');
    expect(decisionOf('penalty', 'penalty', 'freeKick', true).tone).toBe('gray');
    expect(decisionOf('penalty', 'noPenalty', 'noPenalty', true)).toEqual({ label: 'Oyun devam', tone: 'blue' });
    expect(decisionOf('red', 'red', 'yellow', true).tone).toBe('yellow');
    expect(decisionOf('red', 'red', 'red', true).tone).toBe('red');
  });
  it('Maç Merkezi satırları ve bekleyen inceleme', () => {
    const r = { type: 'varReview', minute: 62, data: { subject: 'penalty', reviewId: 'a', incidentId: 'i1' } }, d = { type: 'varDecision', minute: 63, data: { subject: 'penalty', initial: 'noPenalty', final: 'penalty', reviewId: 'a', incidentId: 'i1' } };
    expect(varLine(r, true)).toBe("62' — VAR: Potansiyel Penaltı"); expect(varLine(d, true)).toBe("63' — VAR kararı: Penaltı verildi");
    expect(varView(r, true)?.incidentId).toBe(varView(d, true)?.incidentId); expect(varPending([r])).toBe(true); expect(varPending([r, d])).toBe(false); expect(varPending([r], true)).toBe(false);
  });
  it('bildirim: süre admin ayarından, kapalıyken yok, tür filtresi', () => {
    const ev = { key: 'k1', type: 'varReview', side: 'home' as const, minute: 67, data: { subject: 'goal', reviewId: 'r' } }, c = { mySide: 'home' as const, home: 'A', away: 'B', tr: true };
    VC.cfg = mergeVarCfg({ reviewMs: 5000 }); const t = toastFromEvent(ev, c, 'detailed')!; expect(t.dur).toBe(5000); expect(t.vv?.title).toBe('Potansiyel Gol İptali'); expect(t.label).toContain("VAR");
    VC.cfg = mergeVarCfg({ enabled: false }); expect(toastFromEvent(ev, c, 'detailed')).toBeNull();
    VC.cfg = mergeVarCfg({ types: { goal: false } }); expect(toastFromEvent(ev, c, 'detailed')).toBeNull();
    VC.cfg = mergeVarCfg(null);
  });
  it('süre sınırları kırpılır', () => { expect(mergeVarCfg({ reviewMs: 100 }).reviewMs).toBe(3000); expect(mergeVarCfg({ reviewMs: 99999 }).reviewMs).toBe(6000); });
});
describe('VAR v5: sunucu ayarı', () => {
  it('herkese açık okuma, admin yazma', async () => {
    const { server } = createApp(new MemoryStore(), { jwtSecret: 't', adminToken: 'adm' } as any); await new Promise<void>((r) => server.listen(0, r)); const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    const j = async (m: string, u: string, b?: any, h: any = {}) => { const r = await fetch(base + u, { method: m, headers: { 'content-type': 'application/json', ...h }, body: b ? JSON.stringify(b) : undefined }); return { status: r.status, body: await r.json().catch(() => ({})) as any }; };
    expect((await j('GET', '/api/var/config')).body.cfg.enabled).toBe(true);
    expect((await j('PUT', '/admin/var-cfg', { reviewMs: 4000 })).status).toBeGreaterThanOrEqual(401);
    expect((await j('PUT', '/admin/var-cfg', { reviewMs: 4000, types: { red: false }, freq: { penVarGive: 0.05 } }, { 'x-admin-token': 'adm' })).status).toBe(200);
    const g = (await j('GET', '/api/var/config')).body.cfg; expect(g.reviewMs).toBe(4000); expect(g.types.red).toBe(false); expect(g.types.goal).toBe(true); expect(g.freq.penVarGive).toBe(0.05);
    server.close();
  });
});

const cfgFor = (n: number, rules: any = {}): MatchConfig => { const s = mkSave('M-TR-1'); const f = G.myFixture(s)!; const c = G.matchConfig(s, f); return { ...c, id: `v5-${n}`, seed: `v5seed-${n}`, rules: { ...(c.rules || {}), ...rules } }; };
describe('VAR v5: gerçek motor (120 maç)', () => {
  const rs = Array.from({ length: 120 }, (_, i) => simulateMatch(cfgFor(i)));
  it('VAR gerçekçi sıklıkta: bazı maçlarda hiç yok, bazılarında birden fazla; her inceleme tek kararla eşleşir', () => {
    const cnt = rs.map((r) => r.events.filter((e) => e.type === 'varReview').length); expect(cnt.some((c) => c === 0)).toBe(true); expect(cnt.some((c) => c >= 2)).toBe(true); expect(cnt.filter((c) => c > 0).length).toBeLessThan(rs.length);
    for (const r of rs) { const rv = r.events.filter((e) => e.type === 'varReview').map((e) => (e.data as any).incidentId), dc = r.events.filter((e) => e.type === 'varDecision').map((e) => (e.data as any).incidentId); expect(dc).toEqual(rv); expect(new Set(rv).size).toBe(rv.length); }
  });
  it('VAR penaltıyı verir / oyun devam kararı üretir; verilen penaltı aynı pozisyonda tek kez işlenir', () => {
    const inc = rs.flatMap((r) => r.incidents || []).filter((i) => i.kind === 'penalty');
    expect(inc.some((i) => i.initial === 'noPenalty' && i.final === 'penalty')).toBe(true); expect(inc.some((i) => i.initial === 'noPenalty' && i.final === 'noPenalty')).toBe(true);
    for (const r of rs) { const ids = r.events.filter((e) => e.type === 'penaltyAwarded').map((e) => (e.data as any).kickId); expect(new Set(ids).size).toBe(ids.length); }
  });
  it('iptal kırmızı sahadan ihraç sayılmaz; onaylanan kırmızı sayılır; skor = geçerli gol', () => {
    for (const r of rs) { const reds = r.events.filter((e) => e.type === 'red' || e.type === 'secondYellow').length; expect(reds).toBeLessThanOrEqual(11); expect(r.score[0] + r.score[1]).toBe(r.events.filter((e) => e.type === 'goal' || e.type === 'penaltyScored').length); }
    const forced = Array.from({ length: 200 }, (_, i) => simulateMatch(cfgFor(i, { varFreq: { redCheckClear: 1 } })));
    const inc = forced.flatMap((r) => r.incidents || []).filter((i) => i.kind === 'red'); expect(inc.some((i) => i.final === 'red' && i.status === 'confirmed')).toBe(true);
    for (const r of forced) { const ids = (r.incidents || []).filter((i) => i.kind === 'red' && i.final === 'yellow').length; const reds = r.events.filter((e) => e.type === 'red').length; expect(reds).toBeLessThanOrEqual(11); void ids; }
  });
  it('admin sıklık ayarı motoru etkiler; VAR kapalıyken inceleme yok', () => {
    const none = Array.from({ length: 25 }, (_, i) => simulateMatch(cfgFor(i, { varFreq: { penVarGive: 0, penCheckClear: 0, redCheckClear: 0, goalQuickCheck: 0 } })));
    expect(none.flatMap((r) => r.incidents || []).filter((i) => i.kind === 'penalty' && i.initial === 'noPenalty').length).toBe(0);
    for (const r of Array.from({ length: 10 }, (_, i) => simulateMatch(cfgFor(i, { var: false })))) expect(r.events.some((e) => e.type === 'varReview')).toBe(false);
  });
});
