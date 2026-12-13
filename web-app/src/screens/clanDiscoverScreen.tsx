import React from 'react';
import { useStore } from '../game/store';
import { Page } from './main';
import { Discover } from './clanCenter';
import { api, getSess } from '../game/online';
import { useEffect, useState } from 'react';
import { getLang } from '../i18n';

/** Mevcut üyeler de klan keşfet/sıralama/başvurularımı görebilir (katılım için mevcut üyelik kuralları: tek klan). */
export function DiscoverScreen() {
  const [has, setHas] = useState(false); const go = useStore((x) => x.go);
  useEffect(() => { if (getSess()) void api<any>('GET', '/api/clan/me').then((r) => setHas(!!r.data?.clan)); }, []);
  return <Page title={getLang() === 'tr' ? 'Klan keşfet' : 'Discover clans'} back>{getSess() ? <Discover hasClan={has} onJoined={() => go('clan')} /> : <div className="card sm">{getLang() === 'tr' ? 'Klanları görmek için çevrimiçi hesap gerekir.' : 'An online account is required.'}</div>}</Page>;
}
