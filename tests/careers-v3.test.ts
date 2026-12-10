import { describe, it, expect } from 'vitest';
import * as G from '../web-app/src/game/state';
import * as T from '../web-app/src/game/teams';
import * as Cr from '../web-app/src/game/careers';
import * as Sp from '../web-app/src/game/support';
import { LIVE } from '../web-app/src/game/live';
import { mkSave } from './simlib';

const two = () => { const s = mkSave('M-TR-1'); s.diamonds = 500; const first = JSON.stringify((s as any).players.map((p: any) => p.id)); const r = T.createTeam(s, { name: 'Yıldız SK', country: 'TR', gender: 'F', colors: ['#a11d33', '#ffffff'], emblem: { shape: 1, icon: 1, pattern: 1 } }); expect(r.ok).toBe(true); return { s, first, id2: (r as any).id as string }; };
describe('62/64 kariyer yuvaları', () => {
  it('ZORUNLU: kariyer değişince eski kayıt silinmez; kimlik/veri aynen geri gelir; hesap alanları ortak kalır', () => {
    const { s, first } = two(); const sl = Cr.slots(s); expect(sl.length).toBe(2); expect(sl.filter((x) => x.active).length).toBe(1); expect(sl.find((x) => x.active)!.name).toBe('Yıldız SK'); const old = sl.find((x) => !x.active)!; expect(old.state).toBe('saved'); expect(old.name).toBe('Sim FK');
    const dia = s.diamonds, user = s.username; expect(Cr.open(s, old.id)).toEqual({ ok: true }); expect(s.club.name).toBe('Sim FK'); expect(JSON.stringify(s.players.map((p) => p.id))).toBe(first); expect(s.diamonds).toBe(dia); expect(s.username).toBe(user);
    expect(Cr.slots(s).length).toBe(2); expect(Cr.slots(s).find((x) => !x.active)!.name).toBe('Yıldız SK'); expect(Cr.open(s, old.id)).toMatchObject({ ok: false }); const back = Cr.slots(s).find((x) => !x.active)!.id; expect(Cr.open(s, back).ok).toBe(true); expect(s.club.name).toBe('Yıldız SK'); expect(Cr.slots(s).find((x) => !x.active)!.name).toBe('Sim FK');
  });
  it('silme iki adım ve onaylı: aktif/canlı maç/yanlış ad reddedilir; arşiv geri alınabilir ve yuvayı tutar; kalıcı silme yeni takım ücretini yeniden alır; dışa aktarma hesap verisi içermez', () => {
    const { s, id2 } = two(); const oldId = Cr.slots(s).find((x) => !x.active)!.id; expect(Cr.archive(s, id2, 'Yıldız SK')).toEqual({ ok: false, err: 'active' }); expect(Cr.archive(s, oldId, 'yanlış')).toEqual({ ok: false, err: 'confirm' }); LIVE.id = 'X'; expect(Cr.archive(s, oldId, 'Sim FK')).toEqual({ ok: false, err: 'live_match' }); LIVE.id = undefined;
    const ex = Cr.exportSlot(s, oldId)!; const j = JSON.parse(ex); expect(j.kind).toBe('career-export'); expect(j.data.players.length).toBeGreaterThan(15); expect(ex).not.toMatch(/email|token|username|diamonds/i);
    expect(Cr.archive(s, oldId, '  sim fk ')).toEqual({ ok: true }); const sl = Cr.slots(s); expect(sl.find((x) => x.id === oldId)!.state).toBe('archived'); expect(sl.length).toBe(2); expect(T.teamsOf(s).length).toBe(1); expect(T.canCreate(s, 'M')).toMatchObject({ ok: false }); expect(Cr.exportSlot(s, oldId)).toBeTruthy();
    expect(Cr.restore(s, oldId)).toEqual({ ok: true }); expect(Cr.slots(s).find((x) => x.id === oldId)!.state).toBe('saved'); expect(Cr.open(s, oldId).ok).toBe(true); expect(s.club.name).toBe('Sim FK'); expect(s.players.length).toBeGreaterThan(15);
    const other = Cr.slots(s).find((x) => !x.active)!.id; expect(Cr.purge(s, other, 'Yıldız SK')).toEqual({ ok: false, err: 'not_archived' }); Cr.archive(s, other, 'Yıldız SK'); expect(Cr.purge(s, other, 'x')).toEqual({ ok: false, err: 'confirm' }); expect((T.ensureTeams(s) as any).feePaid).toBe(true);
    expect(Cr.purge(s, other, 'Yıldız SK')).toEqual({ ok: true }); expect(Cr.slots(s).length).toBe(1); expect(Cr.exportSlot(s, other)).toBeNull(); expect((T.ensureTeams(s) as any).feePaid).toBe(false); expect(T.canCreate(s, 'F')).toMatchObject({ ok: true, fee: T.TEAM_FEE_DIAMONDS });
  });
  it('arşiv/geri alma takım değiştirmede kaybolmaz (manager alanı); aktif takım başka takıma geçince trash saklı kalır', () => {
    const { s } = two(); const old = Cr.slots(s).find((x) => !x.active)!.id; Cr.archive(s, old, 'Sim FK'); expect(Object.keys((s as any).trash)).toEqual([old]); expect(T.MANAGER_KEYS.has('trash')).toBe(true); expect(Cr.slots(s).length).toBe(2);
  });
  it('destek formu istemcide: metin ayıklanır, sürüm/platform eklenir, kayıt dosyası/jeton alanı yok; onaysız ekran görüntüsü gitmez; kısa metin reddedilir', async () => {
    const p = Sp.payload({ cat: 'bug', text: 'Hata oluştu mail a@b.co şifre: abc12345 Bearer qwertyuiop12345', code: 'E_X_1', shot: 'data:image/png;base64,AAAA', consent: true }); expect(p.text).not.toMatch(/a@b\.co|abc12345|qwertyuiop/); expect(p).toMatchObject({ cat: 'bug', code: 'E_X_1', platform: 'web' }); expect(typeof p.ver).toBe('string'); expect(Object.keys(p).sort()).toEqual(['cat', 'code', 'consent', 'platform', 'shot', 'text', 'ver']);
    const s = mkSave('M-TR-1'); expect(await Sp.send(s, { cat: 'bug', text: 'yeterince uzun bir açıklama', shot: 'data:image/png;base64,AAAA' })).toEqual({ ok: false, err: 'consent_required' }); expect(await Sp.send(s, { cat: 'bug', text: 'kısa' })).toEqual({ ok: false, err: 'invalid' });
    const r = await Sp.send(s, { cat: 'feature', text: 'Daha fazla stadyum seçeneği olsun lütfen.' }); expect(r.ok).toBe(false); expect(['no_server', 'offline']).toContain(r.err);
  });
});
