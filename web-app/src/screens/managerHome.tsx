import React from 'react';
import { getLang } from '../i18n';
import { useStore } from '../game/store';
import { Page } from './main';
import { Avatar, Bar } from '../ui/common';
import { countryName, xpForNextLevel } from '@fi/shared';
import { GuideCard } from './guide';
import { managerTitle, badgesOf, teamCount } from '../game/manager';

const L = (tr: string, en: string) => (getLang() === 'tr' ? tr : en);
/** Takımsız menajer ana sayfası (08_menajer_giris). */
export function ManagerHome() {
  const s = useStore((x) => x.save)!, go = useStore((x) => x.go); const lang = getLang(); const cc = (s as any).country || s.club.country; const bs = badgesOf(s);
  const tiles: [string, string, string][] = [['news', L('Haberler', 'News'), 'news'], ['clan', L('Klanlar', 'Clans'), 'clan'], ['ranking', L('Sıralama', 'Ranking'), 'ranking'], ['settings', L('Ayarlar', 'Settings'), 'settings']];
  return <Page title={L('Menajer', 'Manager')} nav>
    <div className="card row" style={{ gap: 10 }}>{s.avatar && <Avatar id={s.avatar} size={64} />}<div className="sp"><b>{s.club?.name || L('Menajer', 'Manager')}</b><div className="sm mut">{countryName(cc, lang)} • {managerTitle(s.managerLevel, lang)}</div><div className="sm">{L('Seviye', 'Level')} {s.managerLevel} • XP {s.xp}/{xpForNextLevel(s.managerLevel)}</div><Bar v={s.xp} max={xpForNextLevel(s.managerLevel)} kind="y" /><div className="sm mut">{L('Hesap tarihi', 'Joined')}: {new Date(s.createdAt).toLocaleDateString(lang === 'tr' ? 'tr-TR' : 'en-GB')}</div></div><button className="btn sm sec" style={{ minHeight: 44 }} onClick={() => go('profile')}>{L('Profil', 'Profile')}</button></div>
    <div className="card"><b>{L('Takımlarım', 'My teams')} <span className="gold">{teamCount(s)}</span></b><div className="sm mut">{L('Henüz takımın yok.', 'You have no team yet.')}</div>
      <div className="sm" style={{ marginTop: 6 }}><b>{L('Kendi imparatorluğunu kur', 'Build your own empire')}</b><br />{L('Takımını istediğin zaman oluştur; o zamana kadar haber, klan ve sıralamayı keşfedebilirsin.', 'Create your team any time; until then explore news, clans and rankings.')}</div>
      <button className="btn full" style={{ marginTop: 8, minHeight: 48 }} onClick={() => go('team')}>{L('Takımını oluştur', 'Create your team')}</button></div>
    <GuideCard />
    <div className="card"><b>{L('Keşfet', 'Explore')}</b><div className="grid2" style={{ marginTop: 6 }}>{tiles.map(([k, n]) => <button key={k} className="btn sec" style={{ minHeight: 48 }} onClick={() => go(k)}>{n}</button>)}</div></div>
    <div className="card"><b>{L('Rozetler', 'Badges')} ({bs.length})</b><div className="sm mut">{bs.length ? bs.join(', ') : L('Henüz rozet yok; başarımlar takım kurup oynadıkça açılır.', 'No badges yet; achievements unlock as you play with a team.')}</div></div>
  </Page>;
}
/** Takım gerektiren bir menü açıldığında açıklama + CTA. */
export function NeedTeam() {
  const go = useStore((x) => x.go);
  return <Page title={L('Takım gerekli', 'Team required')} back><div className="card center"><b>{L('Bu bölüm için bir takım gerekir', 'This area needs a team')}</b><p className="sm mut">{L('Maç, kadro, transfer, antrenman ve stadyum gibi bölümler takımınla çalışır. Takımını kurduğunda hepsi açılır; profil, haber, klan ve sıralama zaten açık.', 'Matches, squad, transfers, training and stadium work with your team. Create it and they all unlock; profile, news, clans and ranking are already open.')}</p><button className="btn full" style={{ minHeight: 48 }} onClick={() => go('team')}>{L('Takımını oluştur', 'Create your team')}</button><button className="btn sec full" style={{ marginTop: 6, minHeight: 44 }} onClick={() => go('home')}>{L('Menajer ana sayfası', 'Manager home')}</button></div></Page>;
}
