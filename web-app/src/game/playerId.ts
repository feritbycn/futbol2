// Herkese açık oyuncu kimliği (FI-########): sunucu atar, değiştirilemez. Burada yalnız okunur ve önbelleğe alınır.
import { useEffect, useState } from 'react';
import { api, getSess } from './online';
const K = 'fi-pid';
const cached = (): string => { try { const j = JSON.parse(localStorage.getItem(K) || 'null'); return j && j.id === getSess()?.id ? String(j.pid) : ''; } catch { return ''; } };
export async function fetchPlayerId(): Promise<string> {
  const s = getSess(); if (!s) return ''; const c = cached(); if (c) return c;
  const r = await api<any>('GET', '/api/me'); const pid = r.ok ? String(r.data?.playerId || '') : ''; if (pid) { try { localStorage.setItem(K, JSON.stringify({ id: s.id, pid })); } catch { /* dolu */ } } return pid;
}
export function usePlayerId(): string { const [p, setP] = useState(cached()); useEffect(() => { let on = true; void fetchPlayerId().then((x) => { if (on && x) setP(x); }); return () => { on = false; }; }, []); return p; }
export async function copyText(t: string): Promise<boolean> { try { await navigator.clipboard.writeText(t); return true; } catch { try { const a = document.createElement('textarea'); a.value = t; document.body.appendChild(a); a.select(); const ok = document.execCommand('copy'); a.remove(); return ok; } catch { return false; } } }
