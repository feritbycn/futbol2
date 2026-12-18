import React, { useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import * as CV from '../game/champVideo';
import { holdSfx } from './sfx';

/** V4.3.97 — Tam ekran yatay şampiyonluk videosu. Video ekranı tam kaplar (cover, uzatma yok; fazlalık kırpılır, ŞAMPİYON satırı korunur); kulüp adı videonun GERÇEK görüntü dikdörtgenine göre
 *  "ŞAMPİYON" yazısının altına konur; denetimler güvenli alana saygılıdır. Dikey tutulan telefonda ekran kilidi denenir, olmazsa sahne 90° döndürülür. */
const FONT = '"Inter Variable","Inter",system-ui,sans-serif';
let mctx: CanvasRenderingContext2D | null = null;
function textW(t: string, px: number): number { try { mctx ||= document.createElement('canvas').getContext('2d'); if (!mctx) return t.length * px * 0.6; mctx.font = `900 ${px}px ${FONT}`; return mctx.measureText(t).width + t.length * px * 0.07; } catch { return t.length * px * 0.6; } }
/** Verilen genişliğe sığan en büyük yazı boyutu (uzun adlar küçülür, taşmaz/kırpılmaz). */
export function fitFont(text: string, base: number, maxW: number, floor = 8): number { if (!text) return base; const w = textW(text, base); if (w <= maxW) return base; return Math.max(floor, Math.floor(base * (maxW / w) * 100) / 100); }
/** V4.3.100 — Ekranı tam kaplayan (cover) yerleşim: siyah şerit yok. Fazlalık kırpılırken "ŞAMPİYON" satırı (cx,cy, video oranı) ekranda korunur:
 *  dikey kırpmada satır ekranın ~%88'inde, yatay kırpmada ortada tutulur. Dönen {x,y,w,h} videonun (kırpılan kısımlar dahil) tam dikdörtgenidir. */
export function coverRect(cw: number, ch: number, vw: number, vh: number, cx = 0.5, cy = 0.9) { const sc = Math.max(cw / vw, ch / vh); const w = vw * sc, h = vh * sc; const ox = Math.min(Math.max(cx * w - cw / 2, 0), Math.max(0, w - cw)); const oy = Math.min(Math.max(cy * h - ch * 0.88, 0), Math.max(0, h - ch)); return { x: -ox, y: -oy, w, h }; }
/** Videonun kapsayıcı içindeki gerçek görüntü dikdörtgeni (contain). */
export function videoRect(cw: number, ch: number, vw: number, vh: number) { const sc = Math.min(cw / vw, ch / vh); const w = vw * sc, h = vh * sc; return { x: (cw - w) / 2, y: (ch - h) / 2, w, h }; }

export function ChampionVideoHost() {
  useSyncExternalStore(CV.subscribe, CV.version); const req = CV.current();
  return req ? <Player key={`${req.mode}:${req.key || 'test'}:${CV.version()}`} req={req} /> : null;
}

function Player({ req }: { req: CV.CVReq }) {
  const cfg = CV.CV_CFG[req.gender]; const vref = useRef<HTMLVideoElement>(null); const stage = useRef<HTMLDivElement>(null); const done = useRef(false);
  const [size, setSize] = useState({ w: 0, h: 0 }); const [meta, setMeta] = useState({ w: 1280, h: 720 }); const [muted, setMuted] = useState(false); const [ready, setReady] = useState(false); const [showName, setShowName] = useState(false);
  const [rot, setRot] = useState(() => typeof window !== 'undefined' && window.innerHeight > window.innerWidth);
  const end = useCallback((why: 'ended' | 'skipped' | 'error') => { if (done.current) return; done.current = true; const v = vref.current; if (v) { try { v.pause(); v.removeAttribute('src'); v.load(); } catch { /* */ } } CV.finish(why); }, []);
  // ses ve ekran durumu: oyun sesleri susturulur, kaydırma kilitlenir, yatay kilit denenir; çıkışta hepsi geri alınır
  useEffect(() => {
    const ms: any = (navigator as any).mediaSession; const msOff = () => { try { if (ms) { for (const a of ['nexttrack', 'previoustrack', 'seekforward', 'seekbackward', 'seekto', 'pause', 'play', 'stop']) { try { ms.setActionHandler(a, null); } catch { /* */ } } ms.metadata = null; } } catch { /* */ } }; msOff(); const mt = setInterval(msOff, 1000);
    holdSfx(true); const b = document.body, oldOv = b.style.overflow; b.style.overflow = 'hidden'; let locked = false;
    try { const o: any = (screen as any).orientation; if (o?.lock) void o.lock('landscape').then(() => { locked = true; }).catch(() => undefined); } catch { /* */ }
    const onR = () => setRot(window.innerHeight > window.innerWidth); window.addEventListener('resize', onR); window.addEventListener('orientationchange', onR);
    return () => { clearInterval(mt); holdSfx(false); b.style.overflow = oldOv; window.removeEventListener('resize', onR); window.removeEventListener('orientationchange', onR); try { const o: any = (screen as any).orientation; if (locked && o?.unlock) o.unlock(); } catch { /* */ } };
  }, []);
  useLayoutEffect(() => { const el = stage.current; if (!el) return; const f = () => setSize({ w: el.clientWidth, h: el.clientHeight }); f(); const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(f) : null; ro?.observe(el); window.addEventListener('resize', f); return () => { ro?.disconnect(); window.removeEventListener('resize', f); }; }, [rot]);
  // sesli otomatik başlatma; tarayıcı sesliyi engellerse "oynat" düğmesi GÖSTERİLMEZ: video sessiz başlar (hoparlör düğmesiyle açılır)
  useEffect(() => { const v = vref.current; if (!v) return; v.muted = false; v.volume = 1; const p = v.play(); if (p && typeof (p as any).catch === 'function') (p as Promise<void>).catch(() => { v.muted = true; setMuted(true); const q = v.play(); if (q && typeof (q as any).catch === 'function') (q as Promise<void>).catch(() => end('error')); }); }, [end]);
  useEffect(() => { const v = vref.current; if (v) v.muted = muted; }, [muted]);
  // kulüp adı: yazı ile eşzamanlı belirir
  useEffect(() => { let raf = 0; const tick = () => { const v = vref.current; if (v) { const on = v.currentTime >= cfg.at + CV.NAME_DELAY; /* yazı geldikten sonra, kısa bir beklemeyle */ setShowName((p) => (p === on ? p : on)); } raf = requestAnimationFrame(tick); }; raf = requestAnimationFrame(tick); return () => cancelAnimationFrame(raf); }, [cfg.at]);
  const rect = coverRect(size.w || 1, size.h || 1, meta.w, meta.h, cfg.cx, cfg.cy); const name = String(req.club || '').toLocaleUpperCase('tr'); const base = rect.h * cfg.h; const fs = fitFont(name, base, Math.min(rect.w * cfg.maxW, (size.w || rect.w) * 0.9));
  const cw = typeof window !== 'undefined' ? window.innerWidth : 0, ch = typeof window !== 'undefined' ? window.innerHeight : 0;
  const sa = (side: 'top' | 'right' | 'bottom' | 'left') => `max(8px, env(safe-area-inset-${side}, 0px))`;
  // dikey tutulduğunda sahne 90° döner: çerçevenin üstü = cihazın sağı, sağı = altı, altı = solu, solu = üstü
  const pad = rot ? { paddingTop: sa('right'), paddingRight: sa('bottom'), paddingBottom: sa('left'), paddingLeft: sa('top') } : { paddingTop: sa('top'), paddingRight: sa('right'), paddingBottom: sa('bottom'), paddingLeft: sa('left') };
  const frame: React.CSSProperties = rot ? { position: 'fixed', top: 0, left: ch ? 0 : 0, width: ch, height: cw, transform: `translateX(${cw}px) rotate(90deg)`, transformOrigin: 'top left' } : { position: 'fixed', inset: 0 };
  const ctl = Math.max(26, Math.min(40, (rot ? cw : ch) * 0.085));
  const fast = <svg width={ctl * 0.5} height={ctl * 0.5} viewBox="0 0 24 24" aria-hidden="true"><path d="M3 5v14l8.5-7L3 5zm9 0v14l8.5-7L12 5z" fill="currentColor" /></svg>;
  const spk = muted ? <svg width={ctl * 0.55} height={ctl * 0.55} viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9H4z" fill="currentColor" /><path d="M16 9l5 6m0-6l-5 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg> : <svg width={ctl * 0.55} height={ctl * 0.55} viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9H4z" fill="currentColor" /><path d="M16 8.5a5 5 0 010 7M18.5 6a8.5 8.5 0 010 12" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>;
  const css = `.cv-video::-webkit-media-controls,.cv-video::-webkit-media-controls-panel,.cv-video::-webkit-media-controls-overlay-play-button,.cv-video::-webkit-media-controls-start-playback-button,.cv-video::-webkit-media-controls-enclosure{display:none!important;-webkit-appearance:none}.cv-name{background:linear-gradient(100deg,#9a6a08 0%,#e9b93a 22%,#fff6c8 40%,#f3c94a 58%,#b07a0c 78%,#e9b93a 100%);background-size:260% 100%;-webkit-background-clip:text;background-clip:text;color:transparent;-webkit-text-fill-color:transparent;filter:drop-shadow(0 .06em 0 #5a3d00) drop-shadow(0 0 .35em rgba(255,200,60,.65));animation:cvNameIn .95s cubic-bezier(.2,.9,.25,1) both,cvNameShine 2.4s ease-out .35s both}@keyframes cvNameIn{0%{opacity:0;transform:translate(-50%,-50%) scale(.55);letter-spacing:.5em;filter:blur(7px) drop-shadow(0 0 .5em rgba(255,200,60,.9))}55%{opacity:1}100%{opacity:1;transform:translate(-50%,-50%) scale(1);letter-spacing:.06em}}@keyframes cvNameShine{0%{background-position:100% 0}100%{background-position:0% 0}}@media (prefers-reduced-motion:reduce){.cv-name{animation:cvFade .4s both}@keyframes cvFade{from{opacity:0}to{opacity:1}}}`;
  return <div className="cv-root" role="dialog" aria-modal="true" aria-label="Şampiyonluk kutlaması" data-testid="champ-video" data-gender={req.gender} data-mode={req.mode} style={{ position: 'fixed', inset: 0, zIndex: 100000, background: '#000', overflow: 'hidden', touchAction: 'none' }}><style>{css}</style>
    <div ref={stage} className="cv-stage" style={{ ...frame, ...pad, boxSizing: 'border-box', background: '#000', overflow: 'hidden' }}>
      <video ref={vref} className="cv-video" src={CV.cvSrc(req.gender)} playsInline preload="auto" poster="data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7" disablePictureInPicture disableRemotePlayback controls={false} controlsList="nodownload noplaybackrate nofullscreen noremoteplayback" onLoadedMetadata={(e) => { const v = e.currentTarget; if (v.videoWidth) setMeta({ w: v.videoWidth, h: v.videoHeight }); }} onPlaying={() => setReady(true)} onEnded={() => end('ended')} onError={() => end('error')} style={{ position: 'absolute', left: rect.x, top: rect.y, width: rect.w, height: rect.h, objectFit: 'fill', background: '#000', pointerEvents: 'none', opacity: ready ? 1 : 0, transition: 'opacity .25s' }} />
      {showName && name && <div key={name} className="cv-name" data-testid="champ-club" style={{ position: 'absolute', left: rect.x + rect.w * cfg.cx, top: rect.y + rect.h * cfg.cy, transform: 'translate(-50%,-50%)', fontSize: fs, lineHeight: 1, maxWidth: Math.min(rect.w * cfg.maxW, (size.w || rect.w) * 0.9), whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', textAlign: 'center', fontFamily: FONT, fontWeight: 900, letterSpacing: '.06em', padding: '0 .12em', pointerEvents: 'none' }}>{name}</div>}
      <div className="cv-bar" style={{ position: 'absolute', top: pad.paddingTop as any, right: pad.paddingRight as any, display: 'flex', alignItems: 'center', gap: Math.round(ctl * 0.25), zIndex: 3 }}>
        <button type="button" className="cv-mute" aria-label={muted ? 'Sesi aç' : 'Sesi kapat'} aria-pressed={muted} onClick={() => setMuted((m) => !m)} style={{ width: ctl, height: ctl, borderRadius: ctl, display: 'grid', placeItems: 'center', background: 'rgba(8,14,32,.55)', border: '1px solid rgba(212,175,55,.55)', color: '#fff', padding: 0, cursor: 'pointer' }}>{spk}</button>
        <button type="button" className="cv-skip" onClick={() => end('skipped')} style={{ height: ctl, padding: `0 ${Math.round(ctl * 0.4)}px`, borderRadius: ctl, display: 'inline-flex', alignItems: 'center', gap: Math.round(ctl * 0.18), background: 'rgba(8,14,32,.55)', border: '1px solid rgba(212,175,55,.55)', color: '#fff', fontSize: Math.max(11, Math.round(ctl * 0.38)), fontWeight: 700, whiteSpace: 'nowrap', cursor: 'pointer', fontFamily: FONT }}>{fast}Kutlamayı Atla</button>
      </div>
    </div>
  </div>;
}
