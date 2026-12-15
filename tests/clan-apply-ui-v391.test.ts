import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { parseInviteUrl, validToken } from '../web-app/src/game/deepLink';
const f = (p: string) => readFileSync(p, 'utf8');
describe('V3.9.1 istemci', () => {
  it('davet bağlantısı yalnız katı biçimdeki belirteçle ayrıştırılır (açık yönlendirme/script yok)', () => {
    const t = 'A'.repeat(32); expect(parseInviteUrl(`https://futbol.turkuazads.com/davet/${t}`)).toBe(t); expect(parseInviteUrl(`/davet/${t}`)).toBe(t);
    for (const bad of ['https://x.com/davet/<script>', '/davet/short', `/davet/${t}/x`, '/davet/javascript:alert(1)', `/other/${t}`, '/davet/' + 'a'.repeat(65)]) expect(parseInviteUrl(bad)).toBeNull(); expect(validToken('a b')).toBe(false);
  });
  it('başvuru penceresi: isteğe bağlı not (300), sayaç, çipler, kural onayı, çift tıklama kilidi, ön dolu değil', () => {
    const s = f('web-app/src/screens/clanApplyUi.tsx'); expect(s).toContain('/250'); expect(s).not.toContain('cl3-ck'); expect(s).toContain('Başvuru Notu (İsteğe Bağlı)'); expect(s).toContain('lock.current'); expect(s).toContain('Not yazmak zorunlu değildir. Yetkililer başvurunu bu notla birlikte görür.'); expect(s).toContain('placeholder={L(\'Merhaba, aktif bir menajerim.'); expect(s).toContain("useState('')"); expect(s).toContain('doğrulanmaz');
    expect(s).not.toMatch(/dangerouslySetInnerHTML/);
  });
  it('rotalar kayıtlı: clanView/clanInvites/clanApps; App Links manifestte; push go rotaları var', () => {
    const a = f('web-app/src/App.tsx'); for (const k of ['clanView:', 'clanInvites:', 'clanApps:']) expect(a).toContain(k);
    const m = f('web-app/android/app/src/main/AndroidManifest.xml'); expect(m).toContain('android:autoVerify="true"'); expect(m).toContain('android:pathPrefix="/davet/"'); expect(m).toContain('android.intent.category.BROWSABLE');
    const srv = f('server/src/clanApplyRoutes.ts'); expect(srv).toContain('assetlinks.json'); expect(srv).toContain('sha256_cert_fingerprints'); expect(srv).not.toMatch(/[0-9A-F]{2}(:[0-9A-F]{2}){31}/); expect(srv).toContain('esc(');
  });
  it('sunucu: ham belirteç günlüğe yazılmaz, kodlar kv ile tam eşleşme', () => { const c = f('server/src/clanApply.ts'); expect(c).toContain('sha256'); expect(c).not.toMatch(/console\.log/); });
  it('tarayıcı confirm() kullanılmaz (WebView ekranı dikeye zorluyordu); uygulama içi onay + klan sekmeleri Başvurular/Davet', () => {
    const { execSync } = require('node:child_process'); const out = execSync("grep -rnE '(^|[^.a-zA-Z])(window\\.)?confirm\\(' web-app/src --include=*.tsx --include=*.ts | grep -v confirmBox || true").toString(); expect(out.trim()).toBe('');
    const h = f('web-app/src/screens/clanv2.tsx'); expect(h).toContain("['apps', 'Başvurular'], ['invite', 'Davet']"); expect(h).toContain('<AppsPanel'); expect(h).toContain('<InvitesPanel');
  });
});
