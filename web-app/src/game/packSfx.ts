// Paket açılış sesleri: tamamen ÖZGÜN, WebAudio ile sentezlenir (harici/telifli ses dosyası yok). Oyun ses ayarlarına uyar; AudioContext yoksa sessizce atlanır.
import type { TierIdx } from './packFx';
import * as SX from '../ui/sfx';
let ducked: number | null = null;
/** Animasyon boyunca arka plan müziğini kısar; bitince/atlanınca/kapanınca eski düzeye döndürür (çift çağrı güvenli). */
export function duck(on: boolean) { try { if (on) { if (ducked == null) { ducked = SX.getVolumes().music; SX.setVolumes({ music: ducked * 0.25 }); } } else if (ducked != null) { SX.setVolumes({ music: ducked }); ducked = null; } } catch { ducked = null; } }
let ctx: AudioContext | null = null;
const AC = (): AudioContext | null => { try { const C = (globalThis as any).AudioContext || (globalThis as any).webkitAudioContext; if (!C) return null; ctx ||= new C(); if (ctx!.state === 'suspended') void ctx!.resume(); return ctx; } catch { return null; } };
export type Sfx = 'appear' | 'tear' | 'metal' | 'rise' | 'reveal' | 'legend' | 'crowd';
/** Ses düzeyi 0..1 = master × fx; ayar kapalıysa 0. */
export function volumeOf(settings: any): number { if (!settings || settings.sound === false) return 0; const v = settings.vol; const m = typeof v?.master === 'number' ? v.master : 1, f = typeof v?.fx === 'number' ? v.fx : 1; return Math.max(0, Math.min(1, m * f)); }
export const ACTIVE = { open: new Set<AudioScheduledSourceNode>() };
function env(a: AudioContext, g: GainNode, t0: number, att: number, dur: number, peak: number) { g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t0 + att); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur); }
function tone(a: AudioContext, vol: number, f0: number, f1: number, t0: number, dur: number, type: OscillatorType = 'sine', peak = 0.25) { const o = a.createOscillator(), g = a.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t0); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t0 + dur); env(a, g, t0, 0.02, dur, peak * vol); o.connect(g).connect(a.destination); o.start(t0); o.stop(t0 + dur + 0.05); ACTIVE.open.add(o); o.onended = () => ACTIVE.open.delete(o); }
function noise(a: AudioContext, vol: number, t0: number, dur: number, hp: number, peak = 0.3) { const n = Math.floor(a.sampleRate * dur), b = a.createBuffer(1, n, a.sampleRate), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n); const s = a.createBufferSource(); s.buffer = b; const f = a.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = hp; const g = a.createGain(); env(a, g, t0, 0.01, dur, peak * vol); s.connect(f).connect(g).connect(a.destination); s.start(t0); ACTIVE.open.add(s); s.onended = () => ACTIVE.open.delete(s); }
/** kind × tier → özgün ses; tier yükseldikçe daha zengin akor/uzun kuyruk. */
export function play(kind: Sfx, tier: TierIdx, vol: number): boolean {
  if (vol <= 0) return false; const a = AC(); if (!a) return false; const t = a.currentTime + 0.01; const base = [196, 220, 261.6, 293.7, 329.6, 392][tier];
  try {
    if (kind === 'appear') { tone(a, vol, 140, 220, t, 0.4, 'sine', 0.12); tone(a, vol, 1200, 1800, t + 0.1, 0.2, 'triangle', 0.06); }
    else if (kind === 'tear') { noise(a, vol, t, 0.35, 1800, 0.35); noise(a, vol, t + 0.12, 0.25, 3200, 0.2); }
    else if (kind === 'metal') { tone(a, vol, 1800 + tier * 120, 900, t, 0.25, 'triangle', 0.18); tone(a, vol, 2700 + tier * 160, 1400, t, 0.18, 'sine', 0.1); }
    else if (kind === 'rise') { tone(a, vol, base, base * (2 + tier * 0.25), t, 0.5 + tier * 0.15, 'sawtooth', 0.08); tone(a, vol, base / 2, base, t, 0.5 + tier * 0.15, 'sine', 0.15); }
    else if (kind === 'reveal') { const ch = tier >= 3 ? [1, 1.25, 1.5, 2] : tier >= 2 ? [1, 1.25, 1.5] : [1, 1.5]; ch.forEach((r, i) => tone(a, vol, base * r, base * r * 0.98, t + i * 0.04, 0.7 + tier * 0.1, 'triangle', 0.14)); }
    else if (kind === 'legend') { [1, 1.25, 1.5, 2, 2.5].forEach((r, i) => tone(a, vol, base * r, base * r, t + i * 0.12, 1.2, 'triangle', 0.16)); noise(a, vol, t, 1.4, 600, 0.12); }
    else if (kind === 'crowd') { noise(a, vol, t, 1.8, 300, 0.1); }
  } catch { return false; }
  return true;
}
/** Hangi aşamada hangi ses: tier'a göre dizi (tear→metal→rise→reveal→[legend/crowd]). */
export function scheduleFor(tier: TierIdx, stadium: boolean): { at: number; kind: Sfx }[] { const s: { at: number; kind: Sfx }[] = [{ at: 0.02, kind: 'appear' }, { at: 0.15, kind: 'rise' }, { at: 0.34, kind: 'tear' }, { at: 0.5, kind: 'metal' }, { at: 0.84, kind: 'reveal' }]; if (stadium && tier >= 2) s.push({ at: 0.6, kind: 'crowd' }); if (tier === 5) s.push({ at: 0.86, kind: 'legend' }); return s; }
export function stopAll() { for (const n of Array.from(ACTIVE.open)) { try { n.stop(); } catch { /* */ } } ACTIVE.open.clear(); }
