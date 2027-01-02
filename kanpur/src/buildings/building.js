// Old-city Kanpur buildings: shop bays with real recesses, chajjas, balconies, parapets, tanks, pipes and rebar.
import { rng } from '../core/util.js';
import { L } from '../rendering/materials.js';
import { TYPES } from '../rendering/atlas.js';

const PAINT = ['#e8d3a2', '#dfc08a', '#e9dcc4', '#d9a68a', '#c9d3c0', '#b9cdd6', '#e6c9c0', '#f0e9da', '#cfa35f', '#b8c4b0', '#d6d0c4', '#c98f6a', '#a9bcc4', '#e3b98d', '#d8c9e0', '#9fb9a8'];
const TRIM = ['#f2ead8', '#8a3b2b', '#5d7f78', '#c9b28a', '#efe3c8', '#7a5a40'];
const FH = 3.25, GH = 3.7;
export const heightOf = l => GH + (l.floors - 1) * FH;

function shopType(l, R, w) { // the utensil market sits around Bhusa Toli, leather and grain nearer the chowraha
  const dT = Math.hypot(l.x - 560, l.z - 20), dC = Math.hypot(l.x - 20, l.z + 12), dS = Math.hypot(l.x - 250, l.z - 180);
  if (dT < 190 && R.chance(.62)) return 'utensil'; if (dS < 130 && R.chance(.5)) return 'food'; if (dC < 150 && R.chance(.35)) return R.pick(['food', 'sweets', 'kirana']);
  return R.pick(TYPES);
}

/** Street frontage. The frame must already sit on the front plane: b = 0 is the wall, -b is the street. */
function facade(g, R, w, n, st, l, shops, glow) {
  const h = w / 2, { wall, wl, trim, sty } = st, top = GH + (n - 1) * FH; let bays = Math.max(1, Math.round(w / 3.1)); const bw = w / bays;
  if (shops) {
    g.box(-h, 0, -.12, h, .22, 0, '#8f8a80', L.concrete, { skip: 'bk', ao: .8 });
    for (let i = 0; i <= bays; i++) { const x = -h + i * bw, e = i === 0 ? .0 : .14, f = i === bays ? .0 : .14; g.box(x - e - (i === bays ? .2 : 0), .22, 0, x + f + (i ? 0 : .2), 2.85, .3, wall, wl, { skip: 'tb', ao0: .75, ao1: 1 }); }
    g.box(-h, 2.85, 0, h, GH, .3, wall, wl, { skip: 'tlr', under: 1 });
    const t0 = shopType(l, R), one = bays > 1 && R.chance(.5), idx = R.int(0, 6);
    for (let i = 0; i < bays; i++) {
      const a0 = -h + i * bw + .14, a1 = a0 + bw - .28, t = one ? t0 : i ? shopType(l, R) : t0, open = R.chance(st.p >= 2 ? .72 : .5);
      if (open) { // recessed interior with stock, counter and tube light
        const D = 2.3, c = '#c8bda0'; g.quad([[a1, .22, D], [a0, .22, D], [a0, 2.85, D], [a1, 2.85, D]], c, L.plaster, { ao: .5 });
        g.front(a0, a1, .3, 2.75, D - .03, `goods_${t}${R.int(0, 1)}`, { e: .5, ao: .6 });
        g.quad([[a0, .22, D], [a0, .22, 0], [a0, 2.85, 0], [a0, 2.85, D]], c, L.plaster, { ao: .6, e: .03 }); g.quad([[a1, .22, 0], [a1, .22, D], [a1, 2.85, D], [a1, 2.85, 0]], c, L.plaster, { ao: .6, e: .03 });
        g.pic([[a0 + .02, .5, D], [a0 + .02, .5, .3], [a0 + .02, 2.5, .3], [a0 + .02, 2.5, D]], `goods_${t}0`, { e: .35, ao: .6 });
        g.quad([[a1, .23, 0], [a0, .23, 0], [a0, .23, D], [a1, .23, D]], '#b5aa98', L.marble, { ao: .55 }); g.quad([[a0, 2.84, 0], [a1, 2.84, 0], [a1, 2.84, D], [a0, 2.84, D]], '#ddd', L.plaster, { ao: .5, e: .06 });
        const k = R.range(.2, .5); g.box(a0 + .05, .22, .35, a0 + (a1 - a0) * (.5 + k * .5), 1.05, .85, R.pick(['#7a5436', '#8d8f92', '#a9743c']), R.chance(.5) ? L.wood : L.flat, { skip: 'b', ao: .8 }); g.front(a0 + .1, a0 + (a1 - a0) * (.5 + k * .5) - .05, .3, .98, .34, `goods_${t}1`, { ao: .7, e: .25 });
        g.box((a0 + a1) / 2 - .6, 2.72, 1, (a0 + a1) / 2 + .6, 2.77, 1.06, '#f4f8ff', L.flat, { e: 1 });
        if (glow) { const X = (a0 + a1) / 2; glow.push([g.fx + g.ux * X + g.uz * 1.2, g.fz + g.uz * X - g.ux * 1.2]); }
        if (R.chance(.35)) g.box(a0, .22, -.5, a0 + (a1 - a0) * R.range(.4, .9), R.range(.5, .8), -.05, '#8a6a44', L.wood, { skip: 'b' });
      } else { g.box(a0, .22, .12, a1, 2.85, .14, R.pick(['#8b9aa3', '#5d7f8f', '#8f7a5a', '#6f7f6a', '#a3a5a5', '#7c4a3a']), L.shutter, { skip: 'tbklr', ao: .85 }); if (R.chance(.3)) g.front(a0 + .4, a0 + 1.3, 1, 1.6, .1, 'ad' + R.int(0, 7), { ao: .8 }); }
    }
    // boards: one wide board or one per bay
    const B = (a0, a1, t, i) => { g.box(a0, 2.95, -.2, a1, 2.95 + (a1 - a0 > 5 ? .95 : .78), 0, '#3b3b3b', L.flat, { skip: 'k', under: 1 }); g.front(a0 + .03, a1 - .03, 2.98, 2.92 + (a1 - a0 > 5 ? .95 : .78), -.21, st.sign && a0 < 1 ? st.sign : `sign_${t}${i}`, { e: R.chance(.6) ? .55 : .12 }); };
    if (one) { const m = Math.min(w - .2, 6.5) / 2; B(-m, m, t0, idx); } else for (let i = 0; i < bays; i++) B(-h + i * bw + .08, -h + (i + 1) * bw - .08, i ? R.pick(TYPES) : t0, R.int(0, 6));
    if (R.chance(.42)) { const a0 = -h + .1, a1 = -h + bw * R.int(1, bays) - .1, o = R.range(1.1, 1.9), y = R.range(2.35, 2.6), tn = R.chance(.35); if (tn) { g.quad([[a1, y, -o], [a0, y, -o], [a0, 2.9, -.02], [a1, 2.9, -.02]], '#9aa0a0', L.tin); g.quad([[a0, y - .01, -o], [a1, y - .01, -o], [a1, 2.89, -.02], [a0, 2.89, -.02]], '#777', L.tin, { ao: .5 }); } else { const nm = R.chance(.3) ? 'tarp' : 'awn' + R.int(0, 2); g.pic([[a1, y, -o], [a0, y, -o], [a0, 2.9, -.02], [a1, 2.9, -.02]], nm, { ao: .95 }); g.pic([[a1, y - .25, -o], [a0, y - .25, -o], [a0, y, -o], [a1, y, -o]], nm); } for (const a of [a0 + .05, a1 - .05]) g.tube([[a, 0, -o + .03], [a, y, -o + .03]], .025, '#777', L.metal, 4); }
  } else { g.quad([[h, 0, 0], [-h, 0, 0], [-h, GH, 0], [h, GH, 0]], wall, wl, { ao0: .7 }); const d = R.range(-h + .6, h - 1.6); g.front(d, d + 1.05, .1, 2.25, -.03, 'door' + R.int(0, 2)); g.box(d - .1, 2.3, -.35, d + 1.2, 2.4, 0, trim, L.plaster, { skip: 'k', under: 1 }); for (let x = -h + .5; x < h - 1; x += 2.4) if (Math.abs(x - d) > 1.3) g.front(x, x + .95, 1, 2.2, -.03, 'win' + st.win, { gloss: 1, e: R.chance(.45) ? .7 : 0 }); }
  if (n > 1) g.quad([[h, GH, 0], [-h, GH, 0], [-h, top, 0], [h, top, 0]], wall, wl, { v0: GH });
  const nw = Math.max(1, Math.round(w / (sty === 2 ? 2.1 : 2.7))), ww = w / nw, bal = R.chance(.55), full = R.chance(.5), bd = R.range(.75, 1.15), rl = 'rail' + R.int(0, 2), solid = R.chance(.3);
  for (let f = 1; f < n; f++) {
    const y = GH + (f - 1) * FH, hasB = bal && (f < n - 1 || R.chance(.8)), b0 = full ? -h : -h + ww * R.int(0, nw - 1), b1 = full ? h : b0 + ww;
    if (hasB) {
      g.box(b0, y - .14, -bd, b1, y, 0, trim, L.concrete, { skip: 'k', under: 1 });
      if (solid) { g.box(b0, y, -bd, b1, y + .85, -bd + .1, wall, wl, { skip: 'b' }); g.box(b0, y + .85, -bd - .04, b1, y + .93, -bd + .14, trim, L.plaster); } else { g.front(b0, b1, y, y + .95, -bd + .03, subU(g, rl, (b1 - b0) / 3.8)); }
      for (const a of [b0, b1]) if (solid) g.box(a - (a > 0 ? .1 : 0), y, -bd, a + (a > 0 ? 0 : .1), y + .9, 0, wall, wl, { skip: 'bk' }); else g.pic([[a, y, 0], [a, y, -bd], [a, y + .95, -bd], [a, y + .95, 0]], subU(g, rl, bd / 3.8));
      if (R.chance(.3)) g.front(b0 + .2, Math.min(b1 - .2, b0 + 3.2), y + .75, y + 1.75, -bd + .12, 'wash' + R.int(0, 2), { sway: 90, swayAll: 1 });
      for (let a = b0 + .5; a < b1 - .4; a += 2.2) g.box(a, y - .42, -bd * .7, a + .12, y - .14, 0, trim, L.concrete, { skip: 'tk' });
    } else if (sty !== 3) g.box(-h, y - .1, -.1, h, y + .06, 0, trim, L.plaster, { skip: 'k', under: 1 });
    for (let i = 0; i < nw; i++) {
      const c = -h + (i + .5) * ww, inB = hasB && c > b0 && c < b1, lit = R.chance(.42) ? R.range(.5, 1) : 0;
      if (sty === 3) { const q = ww * .42; g.front(c - q, c + q, y + .5, y + FH - .35, -.02, 'glass' + st.gl, { gloss: 1, e: lit * .7 }); g.box(c - q - .05, y + .4, -.09, c + q + .05, y + .5, 0, trim, L.flat, { skip: 'k' }); continue; }
      if (inB && i % 2 === 0) { g.front(c - .5, c + .5, y, y + 2.2, -.03, 'door' + st.dr); g.box(c - .58, y + 2.2, -.1, c + .58, y + 2.3, 0, trim, L.plaster, { skip: 'k' }); continue; }
      const q = sty === 2 ? .55 : Math.min(.72, ww * .32), y0 = y + (sty === 2 ? .45 : .85), y1 = y0 + (sty === 2 ? 1.95 : 1.35);
      for (const s of [-1, 1]) g.box(c + s * q - (s < 0 ? .1 : 0), y0, -.07, c + s * q + (s < 0 ? 0 : .1), y1, 0, trim, L.plaster, { skip: 'kb' });
      g.front(c - q, c + q, y0, y1, -.025, sty === 2 ? 'winOld' + (st.dr % 2) : 'win' + st.win, { gloss: 1, e: lit }); g.box(c - q - .12, y0 - .09, -.15, c + q + .12, y0, 0, trim, L.plaster, { skip: 'k' });
      if (sty === 2) { g.box(c - q - .16, y1, -.16, c + q + .16, y1 + .1, 0, trim, L.plaster, { skip: 'k' }); } else { const e = R.range(.35, .55); g.quad([[c + q + .15, y1 + .05, -e], [c - q - .15, y1 + .05, -e], [c - q - .15, y1 + .2, 0], [c + q + .15, y1 + .2, 0]], trim, L.concrete); g.quad([[c - q - .15, y1 + .03, -e], [c + q + .15, y1 + .03, -e], [c + q + .15, y1 + .1, 0], [c - q - .15, y1 + .1, 0]], trim, L.concrete, { ao: .5 }); }
      if (R.chance(.14)) { g.box(c + q * .2, y0 - .72, -.45, c + q * .2 + .8, y0 - .14, -.1, '#d8d8d2', L.flat); g.box(c + q * .2 + .1, y0 - .66, -.46, c + q * .2 + .56, y0 - .2, -.45, '#55595c', L.flat, { skip: 'klrtb' }); }
    }
  }
  if (sty === 2 && n > 1) { for (let i = 0; i <= nw; i++) { const x = Math.min(h - .16, Math.max(-h + .16, -h + i * ww)); g.box(x - .15, GH, -.12, x + .15, top, 0, trim, L.plaster, { skip: 'kb' }); } g.box(-h, top - .28, -.3, h, top, 0, trim, L.stone, { skip: 'k', under: 1 }); g.box(-h, top - .42, -.18, h, top - .28, 0, trim, L.stone, { skip: 'k' }); }
  for (let i = R.int(0, 2); i > 0; i--) { const x = R.pick([-h + .12, h - .12, R.range(-h, h)]); g.tube([[x, .2, -.09], [x, top, -.09]], .05, R.pick(['#8a8a84', '#5c6a70', '#b9b4a6']), L.flat, 5); }
  if (R.chance(.25) && n > 2) { const a = R.range(-h, h - 2.6); g.box(a - .05, top - 2.4, -.14, a + 2.65, top - .85, -.08, '#444', L.flat); g.front(a, a + 2.6, top - 2.35, top - .9, -.15, 'ad' + R.int(0, 7), { e: .25 }); }
  if (R.chance(.18)) { const s = R.range(-h + .5, h - .5), y = GH + R.range(.3, 1.2); if (n > 1) { g.box(s - .04, y, -1.25, s + .04, y + 1.8, -.15, '#333', L.flat); const v = 'ad' + R.int(0, 7); g.pic([[s - .05, y + .05, -.2], [s - .05, y + .05, -1.2], [s - .05, y + 1.75, -1.2], [s - .05, y + 1.75, -.2]], v, { e: .5 }); g.pic([[s + .05, y + .05, -1.2], [s + .05, y + .05, -.2], [s + .05, y + 1.75, -.2], [s + .05, y + 1.75, -1.2]], v, { e: .5 }); } }
}
/** Repeats a railing by clipping its uv range (regions cannot wrap inside an atlas). */
function subU(g, name, k) { const r = g.R[name]; return [r[0], r[1], r[0] + (r[2] - r[0]) * Math.min(1, Math.max(.15, k)), r[3]]; }

function roof(g, R, w, d, top, st, big) { // frame at lot centre
  const h = w / 2, e = d / 2, p = R.range(.6, 1.05), t = .14, open = R.chance(.25); g.quad([[-h, top, e], [h, top, e], [h, top, -e], [-h, top, -e]], '#a59a8a', L.concrete);
  if (open) { const r = 'rail' + R.int(0, 2), u = a => subU(g, r, a / 3.8); g.front(-h, h, top, top + p, -e + .03, u(w)); g.pic([[-h, top, e], [-h, top, -e], [-h, top + p, -e], [-h, top + p, e]], u(d)); g.pic([[h, top, -e], [h, top, e], [h, top + p, e], [h, top + p, -e]], u(d)); } else { g.box(-h, top, -e, h, top + p, -e + t, st.wall, st.wl, { skip: 'b' }); g.box(-h, top, e - t, h, top + p, e, st.wall, st.wl, { skip: 'b' }); g.box(-h, top, -e + t, -h + t, top + p, e - t, st.wall, st.wl, { skip: 'bfk' }); g.box(h - t, top, -e + t, h, top + p, e - t, st.wall, st.wl, { skip: 'bfk' }); g.box(-h - .05, top + p, -e - .05, h + .05, top + p + .07, -e + t + .05, st.trim, L.concrete); }
  if (big && w > 4 && d > 6) { const a = R.chance(.5) ? -h + .2 : h - 2.6, b = R.range(0, e - 3); g.box(a, top, b, a + 2.4, top + 2.4, b + 2.7, st.wall, st.wl, { skip: 'b' }); g.box(a - .2, top + 2.4, b - .25, a + 2.6, top + 2.54, b + 2.9, '#b8ad9c', L.concrete, { under: 1 }); g.front(a + .7, a + 1.6, top, top + 2, b - .02, 'door' + st.dr);
    const x = R.range(-h + 1, h - 1), z = R.range(-e + 1.2, 0), s = R.chance(.72) ? '#17181a' : '#e8e6df', y = top + (R.chance(.5) ? .6 : 2.56), X = y > top + 1 ? a + 1.2 : x, Z = y > top + 1 ? b + 1.3 : z; if (y < top + 1) g.box(x - .6, top, z - .6, x + .6, y, z + .6, '#9a5a44', L.brick, { skip: 'b' }); g.lathe(X, Z, [[.55, y], [.6, y + .1], [.57, y + .35], [.6, y + .45], [.57, y + .7], [.6, y + .8], [.5, y + 1.05], [.2, y + 1.15], [.2, y + 1.22], [0, y + 1.22]], 10, s, L.flat); }
  if (R.chance(.3)) for (const a of [-h + .25, h - .25]) for (const b of [-e + .25, e - .25]) for (let k = 0; k < 3; k++) { const q = a + (k - 1) * .09; g.tube([[q, top, b], [q + R.range(-.06, .06), top + p + R.range(.5, 1.1), b + R.range(-.06, .06)]], .014, '#6b3a22', L.flat, 3); }
  if (R.chance(.22)) { const x = R.range(-h + .8, h - .8); g.tube([[x, top, -e + .8], [x, top + 1.1, -e + .8]], .03, '#888', L.metal, 4); g.lathe(x, -e + .8, [[0, top + 1.05], [.3, top + 1.12], [.42, top + 1.28]], 9, '#c9cdd0', L.flat); }
  if (R.chance(.16)) g.pic([[-h + .5, top + 1, 0], [h - .5, top + 1, .3], [h - .5, top + 1.9, .3], [-h + .5, top + 1.9, 0]], 'wash' + R.int(0, 2), { sway: 110, swayAll: 1 });
}
/** Details for a side or back wall that faces open ground. */
function openWall(g, R, w, n, st, top) {
  const h = w / 2, nw = Math.max(1, Math.round(w / 3.4)), ww = w / nw, ad = R.chance(.3) && w > 6; for (let f = 1; f <= n; f++) { const y = GH + (f - 1) * FH; if (f < n || R.chance(.5)) g.box(-h, y - .12, -.05, h, y + .05, 0, '#a89f90', L.concrete, { skip: 'k', under: 1 }); }
  for (let f = 0; f < n; f++) for (let i = 0; i < nw; i++) { if (R.chance(.34) || (ad && f === 0)) continue; const c = -h + (i + .5) * ww, y = (f ? GH + (f - 1) * FH : .25) + 1, q = R.chance(.25) ? .3 : .5, t = q < .4 ? .6 : 1.25, y0 = y + 1.25 - t; g.front(c - q, c + q, y0, y0 + t, -.03, 'win' + st.win, { gloss: 1, e: R.chance(.4) ? .75 : 0 }); g.box(c - q - .1, y0 - .07, -.1, c + q + .1, y0, 0, st.trim, L.plaster, { skip: 'k' }); g.box(c - q - .14, y0 + t, -.42, c + q + .14, y0 + t + .07, 0, '#b5ab9b', L.concrete, { skip: 'k', under: 1 }); if (R.chance(.12)) { g.box(c - .4, y0 - .75, -.45, c + .4, y0 - .15, -.1, '#d8d8d2', L.flat); g.front(c - .3, c + .18, y0 - .7, y0 - .2, -.46, 'glass1'); } }
  if (ad) g.front(-Math.min(h - .3, 2.9), Math.min(h - .3, 2.9), .9, 2.9, -.03, 'wallad'); const x = R.range(-h + .3, h - .3); g.tube([[x, .2, -.08], [x, top, -.08]], .055, R.pick(['#8a8a84', '#5c6a70', '#c2bdb0']), L.flat, 5); if (R.chance(.5) && n > 1) g.tube([[x, GH + .8, -.08], [Math.min(h, x + 1.6), GH + 1.15, -.08]], .04, '#8a8a84', L.flat, 4);
}
function style(R, l) {
  const k = R(), sty = k < .62 ? 1 : k < .84 ? 2 : 3, bare = R.chance(.13);
  return { sty, p: l.p, wall: bare ? '#d9b8a8' : sty === 3 ? R.pick(['#c9cdd0', '#b86a4a', '#d9d2c4', '#8d9aa5']) : R.pick(PAINT), wl: bare ? L.brick : sty === 3 ? L.plaster : R.chance(.22) ? L.worn : R.chance(.1) ? L.peel : L.plaster, trim: R.pick(TRIM), win: R.int(0, 5), dr: R.int(0, 2), gl: R.int(0, 1) };
}
export function buildLot(g, l, field, glow) {
  const R = rng(l.seed), st = Object.assign(style(R, l), l.style), n = l.floors, top = heightOf(l);
  if (l.poly) { // mapped OSM footprint: every edge is a wall, road-facing edges become frontages
    const P = l.poly, N = P.length;
    for (let i = 0; i < N; i++) {
      const A = P[i], B = P[(i + 1) % N], w = Math.hypot(B[0] - A[0], B[1] - A[1]); if (w < .3) continue; const mx = (A[0] + B[0]) / 2, mz = (A[1] + B[1]) / 2; let ux = (B[0] - A[0]) / w, uz = (B[1] - A[1]) / w;
      // polygon is counter-clockwise in xz, so the outside is (uz,-ux), which is -b in this frame
      g.frame(mx, mz, ux, uz); const near = field.pave(mx + uz * 2, mz - ux * 2) < 1.2; if (w > 3 && (near || i % 2 === 0)) facade(g, R, w, n, st, l, near && w > 3.4 && !st.noShop, glow); else g.quad([[w / 2, 0, 0], [-w / 2, 0, 0], [-w / 2, top, 0], [w / 2, top, 0]], st.wall, st.wl, { ao0: .75 });
      g.box(-w / 2, top, 0, w / 2, top + .8, .15, st.wall, st.wl, { skip: 'b' });
    }
    g.frame(0, 0, 1, 0); g.poly(P, top, '#a59a8a', L.concrete); let c = l.conv; if (l.rad > 6) { g.frame(l.x, l.z, 1, 0); g.box(-1.3, top, -1.4, 1.3, top + 2.4, 1.4, st.wall, st.wl, { skip: 'b' }); g.lathe(0, 0, [[.55, top + 2.4], [.6, top + 2.9], [.57, top + 3.2], [.5, top + 3.5], [0, top + 3.6]], 10, '#17181a'); } return;
  }
  const { w, d, ux, uz } = l, h = w / 2, e = d / 2;
  if (!l.front) { g.frame(l.x, l.z, ux, uz); g.box(-h, 0, -e, h, top, e, st.wall, st.wl, { skip: 'tb', ao0: .7 }); for (let f = 0; f < n; f++) for (let a = -h + .8; a < h - 1; a += 2.8) { if (R.chance(.7)) g.front(a, a + .95, GH * (f > 0) + Math.max(0, f - 1) * FH + 1, GH * (f > 0) + Math.max(0, f - 1) * FH + 2.25, -e - .03, 'win' + st.win, { gloss: 1, e: R.chance(.4) ? .8 : 0 }); if (R.chance(.5)) g.pic([[a, GH * (f > 0) + Math.max(0, f - 1) * FH + 1, e + .03], [a + .95, GH * (f > 0) + Math.max(0, f - 1) * FH + 1, e + .03], [a + .95, GH * (f > 0) + Math.max(0, f - 1) * FH + 2.25, e + .03], [a, GH * (f > 0) + Math.max(0, f - 1) * FH + 2.25, e + .03]], 'win' + st.win, { gloss: 1, e: R.chance(.4) ? .8 : 0 }); } roof(g, R, w, d, top, st, R.chance(.6)); return; }
  g.frame(l.x + uz * e, l.z - ux * e, ux, uz); facade(g, R, w, n, st, l, l.p >= 3 || R.chance(l.p === 2 ? .62 : .32), glow);
  g.frame(l.x, l.z, ux, uz); const sl = R.chance(.35) ? L.brick : st.wl, sc = sl === L.brick ? '#d8c0b0' : st.wall; // blind party walls
  g.quad([[-h, 0, -e], [-h, 0, e], [-h, top, e], [-h, top, -e]], sc, sl, { ao0: .6 }); g.quad([[h, 0, e], [h, 0, -e], [h, top, -e], [h, top, e]], sc, sl, { ao0: .6 }); g.quad([[-h, 0, e], [h, 0, e], [h, top, e], [-h, top, e]], sc, sl, { ao0: .6 });
  const V = l.see || []; if (V[0]) { g.frame(l.x - ux * h, l.z - uz * h, uz, -ux); openWall(g, R, d, n, st, top); } if (V[1]) { g.frame(l.x + ux * h, l.z + uz * h, -uz, ux); openWall(g, R, d, n, st, top); } if (V[2]) { g.frame(l.x - uz * e, l.z + ux * e, -ux, -uz); openWall(g, R, w, n, st, top); }
  g.frame(l.x, l.z, ux, uz);
  roof(g, R, w, d, top, st, true);
}
/** Far level of detail: walls plus roof, with windows painted by the shader. */
export function buildFar(g, l) {
  const R = rng(l.seed), st = Object.assign(style(R, l), l.style), top = heightOf(l) + .8, P = l.conv, N = P.length, o = { ao0: .7 }, pos = polyArea2(P) > 0; g.frame(0, 0, 1, 0);
  for (let i = 0; i < N; i++) { const A = P[i], B = P[(i + 1) % N], [p, q] = pos ? [B, A] : [A, B]; g.quad([[p[0], 0, p[1]], [q[0], 0, q[1]], [q[0], top, q[1]], [p[0], top, p[1]]], st.wall, L.far, o); } g.poly(P, top, '#8f8678', L.concrete);
}
const polyArea2 = p => { let a = 0; for (let i = 0, j = p.length - 1; i < p.length; j = i++) a += p[j][0] * p[i][1] - p[i][0] * p[j][1]; return a; };
