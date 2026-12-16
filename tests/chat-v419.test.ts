import { describe, it, expect } from 'vitest';
import { MemoryStore } from '../server/src/store';
import { ChatGate } from '../server/src/chatGate';
import { SystemMod } from '../server/src/chatSys';
import { SocialService } from '../server/src/social';
import { readFileSync } from 'node:fs';
const f = (p: string) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
describe('Aşama 89 SİSTEM MODERATÖRÜ', () => {
  it('15 dk dilim: aynı dilimde tek mesaj, yeni dilimde sıradaki; kapalıyken yok', async () => {
    const s = new MemoryStore(); let t = 1_000_000_000_000; const g = new ChatGate(s, () => t); const m = new SystemMod(s, g, () => t);
    expect(await m.tickGlobal()).toBe(true); expect(await m.tickGlobal()).toBe(false);
    t += 900_000; expect(await m.tickGlobal()).toBe(true);
    const l = (await s.kvList('gchat:m:')).map((x: any) => x.value); expect(l.length).toBe(2); expect(l[0].sys).toBe(true); expect(l[0].uid).toBe(0); expect(l[0].name).toBe('SİSTEM MODERATÖRÜ'); expect(l[0].body).not.toBe(l[1].body);
    const m2 = new SystemMod(s, g, () => t); t += 900_000; await Promise.all([m.tickGlobal(), m2.tickGlobal()]); expect((await s.kvList('gchat:m:')).length).toBe(3);
    const r = await m.setCfg({ enabled: false, reason: 'test' }, 'a'); expect(r.ok).toBe(true); t += 900_000; expect(await m.tickGlobal()).toBe(false);
  });
  it('admin doğrulama ve sendNow', async () => {
    const s = new MemoryStore(); const g = new ChatGate(s, () => 1); const m = new SystemMod(s, g, () => 1);
    expect((await m.setCfg({ everySec: 5, reason: 'xx' }, 'a')).ok).toBe(false); expect((await m.setCfg({ everySec: 600 }, 'a')).ok).toBe(false);
    expect((await m.sendNow('a')).ok).toBe(true); expect((await s.kvList('gchat:m:')).length).toBe(1);
  });
  it('rapor: sunucudan orijinal, tekrar yok, sistem/kendi mesajı yok', async () => {
    const s = new MemoryStore(); const sv: any = new SocialService(s, {} as any, () => 5000); sv.report = async (_u: number, p: any) => ({ ok: true, id: 1, ticket: 'SK-000001', p });
    const msgs = [{ id: 1, ts: 1, uid: 7, name: 'Kötü FC', body: 'orijinal' }, { id: 2, ts: 2, uid: 0, name: 'S', body: 'x', sys: true }, { id: 3, ts: 3, uid: 9, name: 'Ben', body: 'y' }];
    const lk = { global: async () => msgs, clan: async () => null };
    const a: any = await sv.reportChat(9, { channel: 'global', msgId: 1, category: 'abuse', note: 'sahte metin' }, lk); expect(a.ok).toBe(true); expect(a.p.snap.msg.body).toBe('orijinal');
    expect((await sv.reportChat(9, { channel: 'global', msgId: 1, category: 'abuse' }, lk) as any).error).toBe('duplicate');
    expect((await sv.reportChat(9, { channel: 'global', msgId: 2, category: 'abuse' }, lk) as any).error).toBe('not_reportable');
    expect((await sv.reportChat(9, { channel: 'global', msgId: 3, category: 'abuse' }, lk) as any).error).toBe('self');
    expect((await sv.reportChat(9, { channel: 'global', msgId: 1, category: 'zzz' }, lk) as any).error).toBe('bad_category');
  });
  it('istemci: tam sayfa sohbet, Loglar yok, rapor modalı', () => {
    expect(f('web-app/src/App.tsx')).toContain('chat: ChatScreen'); expect(f('web-app/src/screens/chat.tsx')).toContain('Sohbet'); expect(f('web-app/src/ui/MsgReport.tsx')).toContain('/api/chat/report');
  });
});
describe('Aşama 89 ek: arşiv, yapay zekâ klan sohbeti ayarı, kanal kapalı', () => {
  it('global mesaj chatarc arşivine yazılır; clanSim varsayılan kapalı ve ayarlanabilir; global kanal kapalıyken sistem mesajı yok', async () => {
    const { GlobalChat } = await import('../server/src/chatSafety');
    const s = new MemoryStore(); const gc = new GlobalChat(s, () => 100000); const r: any = await gc.post(5, 'Takım', 'merhaba dünya'); expect(r.ok).toBe(true);
    const ar: any = await s.kvGet(`chatarc:g${r.id}`); expect(ar.body).toBe('merhaba dünya'); expect(ar.uid).toBe(5);
    const g = new ChatGate(s, () => 1); expect((await g.cfg()).ai.clanSim).toBe(false); expect((await g.setCfg({ ai: { clanSim: true }, reason: 'test' }, 'a') as any).ok).toBe(true); expect((await g.cfg()).ai.clanSim).toBe(true);
    await g.setCfg({ channels: { global: false }, reason: 'test' }, 'a'); const m = new SystemMod(s, g, () => 900_000_000_000); expect(await m.tickGlobal()).toBe(false);
  });
});
