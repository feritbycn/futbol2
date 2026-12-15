// V4.0.5 — "Gerçek Maç" ekranı: bildirime dokununca açılır (kullanıcının oyun maçını BAŞLATMAZ). Veri sunucu önbelleğinden gelir.
import { useEffect } from 'react';
import { getLang } from '../i18n';
import { useStore } from '../game/store';
import { useLive, refreshLive } from '../game/liveBubble';
import { Page } from './main';
import { LiveDetail } from '../ui/LiveBubble';

export function LiveScoreScreen() {
  const tr = getLang() === 'tr'; const live = useLive(); const go = useStore((x) => x.go); useEffect(() => { void refreshLive(); }, []);
  return <Page title={tr ? 'Gerçek Maç' : 'Real Match'} back><div className="card" style={{ maxWidth: 520 }}>
    {live.visible && live.match ? <LiveDetail m={live.match} /> : <p className="sm mut">{tr ? 'Şu an gösterilecek canlı maç yok.' : 'No live match to show right now.'}</p>}
    <button className="btn sec sm" style={{ marginTop: 8 }} onClick={() => go('favTeam')}>{tr ? 'Tuttuğum Takım ayarları' : 'My Team settings'}</button></div></Page>;
}
