import { describe, it, expect } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { AddressInfo } from 'node:net';
import { GenderPick } from '../web-app/src/screens/onboarding';
import { createApp } from '../server/src/app';
import { MemoryStore } from '../server/src/store';

describe('futbol kategorisi seçimi', () => {
  it('başlangıçta (null) iki kart da seçili değil; seçilince yalnız seçilen kart on + onay işareti; radio grubu erişilebilir', () => {
    const h0 = renderToStaticMarkup(createElement(GenderPick, { value: null, onChange: () => {}, tr: true, invalid: false }));
    expect(h0).toContain('role="radiogroup"'); expect((h0.match(/type="radio"/g) || []).length).toBe(2); expect(h0).not.toContain('checked'); expect(h0).not.toContain(' on"'); expect(h0).not.toContain('✓'); expect(h0).toContain('Erkek futbol takımı oluştur.'); expect(h0).toContain('Kadın futbol takımı oluştur.');
    const h1 = renderToStaticMarkup(createElement(GenderPick, { value: 'F', onChange: () => {}, tr: true, invalid: false }));
    expect((h1.match(/checked/g) || []).length).toBe(1); expect(h1).toContain('gcat gcat-F on'); expect(h1).not.toContain('gcat gcat-M on'); expect((h1.match(/✓/g) || []).length).toBe(1);
  });
  it('takım oluşturma API: boş/eksik/geçersiz kategori reddedilir, M ve F kabul edilir', async () => {
    const { server } = createApp(new MemoryStore(), { jwtSecret: 't', adminToken: 'adm' }); await new Promise<void>((r) => server.listen(0, r)); const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    const post = (p: string, b: any, h: any = {}) => fetch(base + p, { method: 'POST', headers: { 'content-type': 'application/json', ...h }, body: JSON.stringify(b) });
    const tok = (await (await post('/api/register', { username: 'Gender_1', password: 'secret1' })).json()).token as string; const H = { authorization: `Bearer ${tok}` };
    const club = { name: 'Kategori FK', short: 'KAT', country: 'TR', colors: ['#aa0000', '#ffffff'], emblem: { shape: 0, icon: 0, pattern: 0 } };
    for (const g of [undefined, '', null, 'X', 'male']) expect((await post('/api/club', { ...club, gender: g }, H)).status).toBe(400);
    expect((await post('/api/club', { ...club, gender: 'F' }, H)).status).toBe(200); server.close();
  });
});
