// Settings and save data, kept in this browser only.
const KEY = 'kanpur-settings', SAVE = 'kanpur-save', read = k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode: play on without saving */ } };
export const DEF = { quality: '', master: .8, sfx: 1, amb: .8, music: .5, sens: 1, invert: false, fov: 65, fps: false, dyn: true, weather: 'auto', clock: true };
export const settings = { ...DEF, ...read(KEY) };
export const saveSettings = () => write(KEY, settings);
export const loadGame = () => { const s = read(SAVE); return s && s.v === 1 && Number.isFinite(s.x) && Number.isFinite(s.z) ? s : null; };
export const saveGame = s => write(SAVE, { v: 1, ...s });
/** Picks a starting quality from the GPU name; the player can change it at any time. */
export function guessQuality(gl) {
  const e = gl.getExtension('WEBGL_debug_renderer_info'), n = e ? String(gl.getParameter(e.UNMASKED_RENDERER_WEBGL)) : '';
  if (/RTX|RX [67]\d{3}|Apple M[2-9]|Arc A[57]/i.test(n)) return 'high'; if (/GTX|Radeon RX|Apple|Arc|Quadro/i.test(n)) return 'medium'; return 'low';
}
