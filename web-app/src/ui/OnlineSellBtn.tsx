import { isListed } from '../game/gmSync';
import React, { useEffect, useState } from 'react';
import { getLang } from '../i18n';
import { useStore } from '../game/store';
import * as M from '../game/gm';
import type { Player } from '@fi/shared';
import { api, getSess } from '../game/online';
import { Icon } from './common';

const L = (tr: string, en: string) => (getLang() === 'tr' ? tr : en);
/** Futbolcu kartındaki "Online Pazara Koy" butonu. Pazar ekranındaki İlan ver sekmesini bu oyuncu için açar.
 *  Pazar yönetimce kapalıysa, hesap çevrimdışıysa veya oyuncu uygun değilse buton pasif ve nedeni yazılıdır. */
export function OnlineSellBtn({ p, onClose }: { p: Player; onClose: () => void }) {
  const s = useStore((x) => x.save)!, go = useStore((x) => x.go); const [open, setOpen] = useState<boolean | null>(null);
  const online = !!getSess();
  useEffect(() => { let on = true; if (!online) return; void api('GET', '/api/flags').then((r) => { if (on) setOpen(r.ok ? !!(r.data as any)?.globalMarket : false); }); return () => { on = false; }; }, [online]);
  const c = M.canList(s, p); const listed = isListed(s, p.id); const why = listed ? L('Zaten ilanda', 'Already listed') : !online ? L('Online hesap gerekir', 'Online account needed') : open === false ? L('Yönetimce kapalı', 'Closed by admin') : !c.ok ? (c.err === 'career_bound' ? L('Kariyere bağlı', 'Career-bound') : c.err === 'loaned' ? L('Kirada', 'On loan') : c.err === 'review' ? L('İncelemede', 'Under review') : c.err === 'in_match' ? L('Maçta', 'In match') : c.err === 'in_xi' ? L('İlk 11\'de: önce kadrodan çıkar', 'In starting XI: remove first') : L('Şu an uygun değil', 'Not available now')) : '';
  const dis = !!why || open === null;
  return <button className="btn sec" disabled={dis} title={why} onClick={() => { onClose(); go('gmarket', { tab: 'sell', pid: p.id }); }}><Icon name="coin" size={16} /> {L('Online Pazara Koy', 'List on Online Market')}{why ? ` · ${why}` : ''}</button>;
}
