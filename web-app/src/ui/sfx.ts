import { VC } from '../game/varCfg';
// Maç ses efektleri: hakem düdüğü ve tribün sesi WebAudio ile sentezlenir (dosya gerekmez).
let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let enabled = true;
/** Bağımsız ses anahtarları (ayarlar): hakem düdüğü, gol sesleri, tribün, maç bildirim sesleri. */
export interface SndFlags { whistle: boolean; goal: boolean; crowd: boolean; notif: boolean }
let flags: SndFlags = { whistle: true, goal: true, crowd: true, notif: true };
export const setSndFlags = (f?: Partial<SndFlags> | null) => { flags = { whistle: f?.whistle !== false, goal: f?.goal !== false, crowd: f?.crowd !== false, notif: f?.notif !== false }; };
export const getSndFlags = () => flags;
export const setSfxEnabled = (v: boolean) => { enabled = v; };
function ac(): AudioContext | null {
  try {
    if (!ctx) { const C = (window as any).AudioContext || (window as any).webkitAudioContext; if (!C) return null; ctx = new C(); master = ctx!.createGain(); master.gain.value = held ? 0 : 0.8; master.connect(ctx!.destination); }
    if (ctx!.state === 'suspended') void ctx!.resume();
    return ctx;
  } catch { return null; }
}
/** Kullanıcı dokunuşunda çağır: Android WebView ses kilidini açar. */
export function unlockSfx() { ac(); }

/** Bilyeli hakem düdüğü: ~3 kHz taşıyıcı + hızlı titreşim (trill) + nefes gürültüsü. */
function blast(at: number, dur: number, vol = 0.5, pitch = 1) {
  if (!flags.whistle) return; const c = ac(); if (!c || !master) return; vol *= vols.fx;
  const t0 = c.currentTime + at;
  const o = c.createOscillator(), o2 = c.createOscillator(), g = c.createGain();
  o.type = 'sine'; o2.type = 'sine';
  const f = 3050 * pitch;
  o.frequency.setValueAtTime(f * 0.96, t0); o.frequency.linearRampToValueAtTime(f, t0 + 0.05); o.frequency.setValueAtTime(f, t0 + dur - 0.05); o.frequency.linearRampToValueAtTime(f * 0.97, t0 + dur);
  o2.frequency.value = f * 1.52;
  // trill: genlik ve frekans modülasyonu
  const lfo = c.createOscillator(), lg = c.createGain(), fg = c.createGain();
  lfo.frequency.value = 32; lg.gain.value = 0.35; fg.gain.value = 55;
  lfo.connect(lg); lg.connect(g.gain); lfo.connect(fg); fg.connect(o.frequency);
  g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(vol, t0 + 0.025); g.gain.setValueAtTime(vol, t0 + dur - 0.06); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  const g2 = c.createGain(); g2.gain.value = 0.25; o2.connect(g2); g2.connect(g);
  const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 1200;
  o.connect(g); g.connect(hp); hp.connect(master);
  // nefes
  const n = noise(c, dur), ng = c.createGain(), bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 3600; bp.Q.value = 1.2;
  ng.gain.setValueAtTime(0.0001, t0); ng.gain.linearRampToValueAtTime(vol * 0.18, t0 + 0.03); ng.gain.linearRampToValueAtTime(0.0001, t0 + dur);
  n.connect(bp); bp.connect(ng); ng.connect(master); n.start(t0); n.stop(t0 + dur);
  o.start(t0); o2.start(t0); lfo.start(t0); o.stop(t0 + dur + 0.02); o2.stop(t0 + dur + 0.02); lfo.stop(t0 + dur + 0.02);
}
function noise(c: AudioContext, dur: number) {
  const len = Math.max(1, Math.floor(c.sampleRate * dur)), b = c.createBuffer(1, len, c.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  const s = c.createBufferSource(); s.buffer = b; return s;
}
/** Tribün: filtrelenmiş gürültü, yükselip sönen "ooo/yaaa" sesi. */
/** 36: ayrı ses seviyeleri (genel/tribün/efekt/müzik), doluluk ve olay bağlamı, arka planda sessiz. Tüm sesler cihazda WebAudio ile SENTEZLENİR: harici kayıt, lisanslı yayın sesi ya da telifli müzik kopyalanmaz. */
export const SOUND_CREDITS = [{ id: 'whistle', kind: 'sentez', note: 'Sinüs taşıyıcı + trill + nefes gürültüsü (özgün)' }, { id: 'crowd', kind: 'sentez', note: 'Bant geçiren gürültü zarfı (özgün)' }, { id: 'chant', kind: 'sentez', note: 'Ritmik gürültü vuruşları, derbi tezahüratı (özgün, söz yok)' }, { id: 'boo', kind: 'sentez', note: 'Alçak bant gürültü, deplasman ıslığı (özgün)' }, { id: 'cupMusic', kind: 'sentez', note: 'Dört notalık özgün jingle (telif yok)' }];
export interface Vols { master: number; crowd: number; fx: number; music: number }
let vols: Vols = { master: 0.8, crowd: 1, fx: 1, music: 0.7 }; let occ = 0.7;
let held = false; /** V4.3.97: şampiyonluk videosu sürerken oyun sesleri (WebAudio) geçici susturulur; bitince eski seviyeye döner. */
export const holdSfx = (v: boolean) => { held = v; if (master) master.gain.value = bg || held ? 0 : vols.master; };
export const setVolumes = (v: Partial<Vols>) => { vols = { ...vols, ...v }; if (master) master.gain.value = bg || held ? 0 : vols.master; };
export const getVolumes = (): Vols => ({ ...vols });
export const setOccupancy = (o: number) => { occ = Math.max(0, Math.min(1, o)); };
let bg = false; if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => { bg = document.visibilityState === 'hidden'; if (master) master.gain.value = bg || held ? 0 : vols.master; });
const occK = () => 0.5 + 0.8 * occ;
let crowdOn = true; export const setCrowdEnabled = (v: boolean) => { crowdOn = v; };
function crowd(dur: number, vol = 0.35, peak = 0.25) {
  if (!crowdOn || !flags.crowd) return; vol = vol * vols.crowd * occK();
  const c = ac(); if (!c || !master) return; const t0 = c.currentTime;
  const n = noise(c, dur), bp = c.createBiquadFilter(), g = c.createGain();
  bp.type = 'bandpass'; bp.frequency.setValueAtTime(500, t0); bp.frequency.linearRampToValueAtTime(900, t0 + dur * peak); bp.frequency.linearRampToValueAtTime(600, t0 + dur); bp.Q.value = 0.7;
  g.gain.setValueAtTime(0.0001, t0); g.gain.linearRampToValueAtTime(vol, t0 + dur * peak); g.gain.linearRampToValueAtTime(0.0001, t0 + dur);
  n.connect(bp); bp.connect(g); g.connect(master); n.start(t0); n.stop(t0 + dur);
}

/** Maç olayına uygun düdük/ses çalar. */
export function playEvent(type: string, via?: 'notif') {
  if (!enabled) return; if (typeof document !== 'undefined' && document.hidden) return; /* arka planda düdük/tribün kendiliğinden çalmaz */
  if (via === 'notif' && !flags.notif) return;
  if ((type === 'goal' || type === 'penaltyScored') && !flags.goal) return;
  switch (type) {
    case 'kickoff': blast(0, 0.55); break;                                        // başlama düdüğü
    case 'halftime': blast(0, 0.32); blast(0.5, 0.32); crowd(2.2, 0.12); break;    // devre arası: iki kısa
    case 'fulltime': blast(0, 0.45); blast(0.6, 0.45); blast(1.2, 0.9); crowd(3, 0.3); break; // maç sonu: üçlü
    case 'goal': blast(0.5, 0.5); crowd(3.2, 0.45); break;                        // gol: tribün + santra düdüğü
    case 'penaltyScored': blast(0.5, 0.5); crowd(3.2, 0.45); break;
    case 'penaltyAwarded': blast(0, 0.9); crowd(1.6, 0.2); break;                 // penaltı: uzun düdük
    case 'penaltySaved': case 'penaltyMissed': crowd(1.8, 0.3, 0.15); blast(0.3, 0.3); break;
    case 'yellow': blast(0, 0.32, 0.55); blast(0.42, 0.18, 0.4); break;           // sarı: faul düdüğü
    case 'secondYellow': case 'red': blast(0, 0.35, 0.6); blast(0.45, 0.8, 0.6, 1.05); crowd(1.8, 0.2); break; // kırmızı: sert + uzun
    case 'foul': case 'handball': blast(0, 0.28, 0.5); break;
    case 'varReview': if (!VC.cfg.sound) break; blast(0, 0.2, 0.5); crowd(1.2, 0.1); break;
    case 'goalDisallowed': crowd(1.8, 0.28, 0.1); blast(0, 0.4); break;
    case 'penaltyCancelled': case 'penaltyRetake': blast(0, 0.3); break;
    case 'offside': blast(0, 0.22, 0.45); blast(0.3, 0.22, 0.45); break;          // ofsayt: çift kısa
    case 'injury': blast(0, 0.25, 0.5); blast(0.35, 0.25, 0.5); blast(0.7, 0.25, 0.5); break; // sakatlık: üç kısa
    case 'derbyChant': for (let i = 0; i < 6; i++) crowd(0.35, 0.28, 0.5), void 0; break;
    case 'awayBoo': crowd(2.4, 0.3, 0.2); break;
    case 'cupMusic': jingle(); break;
    case 'post': case 'bigChance': crowd(1.1, 0.18, 0.4); break;
    default: break;
  }
}

/** Özgün dört notalık kupa jingle'ı (müzik seviyesi ayrı). */
function jingle() { const c = ac(); if (!c || !master || vols.music <= 0) return; const t0 = c.currentTime; [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => { const o = c.createOscillator(), g = c.createGain(); o.type = 'triangle'; o.frequency.value = f; const a = t0 + i * 0.22; g.gain.setValueAtTime(0.0001, a); g.gain.exponentialRampToValueAtTime(0.25 * vols.music, a + 0.03); g.gain.exponentialRampToValueAtTime(0.0001, a + 0.4); o.connect(g); g.connect(master!); o.start(a); o.stop(a + 0.45); }); }
/** Maç bağlamından ek olay: derbi → tezahürat, deplasmanda rakip lehine → ıslık, kupa → müzik. */
export function playContext(ctx: { derby?: boolean; away?: boolean; cup?: boolean; occupancy?: number }, ev: 'kickoff' | 'goalAgainst' | 'fulltime') { if (!enabled) return; if (ctx.occupancy != null) setOccupancy(ctx.occupancy); if (ev === 'kickoff') { if (ctx.derby) playEvent('derbyChant'); if (ctx.cup) playEvent('cupMusic'); } if (ev === 'goalAgainst' && ctx.away) playEvent('awayBoo'); }
