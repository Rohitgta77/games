// World constants. 1 unit = 1 metre. +x = east, +z = south, y = up.
export const ORIGIN = { lat: 26.45712, lon: 80.34966 }; // Ghanta Ghar reference point from the brief
const M_LAT = 110780, M_LON = 99660;                     // metres per degree at 26.457 N
export const toXZ = (lat, lon) => [(lon - ORIGIN.lon) * M_LON, -(lat - ORIGIN.lat) * M_LAT];
export const toLatLon = (x, z) => [ORIGIN.lat - z / M_LAT, ORIGIN.lon + x / M_LON];

// Playable rectangle: 1.32 x 1.12 km = 1.48 sq km.
export const BOUNDS = { x0: -560, x1: 760, z0: -560, z1: 560 };
// Ground field (signed distance texture) covers a larger square so the edges look finished.
export const FIELD = { x0: -720, z0: -820, size: 1640, res: 2048, range: 8 };
export const CHUNK = 80;

// Google Maps pin for the temple: 26.4571272, 80.3555579 (matches Plus Code F944+V63).
// OSM draws this street about 8 m south-west of where Street View shows it, so the temple is moved the same way to keep it
// on the correct (south-west) kerb, facing north-east.
export const TEMPLE = { x: toXZ(26.4571272, 80.3555579)[0] - 6, z: toXZ(26.4571272, 80.3555579)[1] + 6.2 };
// Ghanta Ghar stands on the wedge between Halsey Road and Birhana Road (pin 26.4578431, 80.350036).
export const TOWER = { x: 37.5, z: -80 };
// The roundabout island is Nehru Park: OSM way 1387653580 "Ghantaghar Chowraha".
export const ISLAND = { x: 20, z: -12, r: 10.5 };

/* Landmark proportions, estimated by eye from Street View (June 2025 / July 2022). Edit here to fine-tune. */
export const LANDMARKS = {
  ghantaGhar: { width: 4.4, height: 30.6, clock: 1.7, wall: '#f1eee6', trim: '#cf7580', dome: '#f4f2ec' },
  temple: { width: 5.6, depth: 6.4, body: '#f0cdb6', slab: '#d9573f', gold: '#e0a92e' },
};

// Hand-placed footprints around the chowraha, drawn from the Street View panorama and aerial view.
const arc = (cx, cz, r, a0, a1, n) => Array.from({ length: n + 1 }, (_, i) => { const a = a0 + (a1 - a0) * i / n; return [cx + Math.cos(a) * r, cz + Math.sin(a) * r]; });
export const HEROES = [
  { name: 'curved', floors: 4, pts: [[-78, -29], ...arc(-26, -56, 27, Math.PI / 2, 0, 8), [1.5, -92], [-12, -92], [-12, -58], [-28, -42], [-78, -42]], style: { sty: 1, wall: '#c2a27c', wl: 7, trim: '#a98a66', win: 1, sign: 'sp_jsr' } },
  { name: 'wedge', floors: 1, pts: [[27.6, -64], [33.5, -64], [36, -69.5], [50, -88.5], [50, -94], [27.6, -94]], style: { sty: 1, wall: '#e9e4d6', wl: 7, trim: '#b9485a' } },
  { name: 'jali', floors: 2, pts: [[46, -58], [57, -50], [75, -61], [64, -76], [52, -72]], style: { sty: 2, wall: '#dcc49a', wl: 7, trim: '#a8573c', noShop: true } },
];
export const ROAD = { // half width, pavement width, priority
  primary: { hw: 5, pave: 2.6, p: 5 }, secondary: { hw: 5, pave: 2.4, p: 4 }, tertiary: { hw: 4, pave: 1.9, p: 3 },
  primary_link: { hw: 3.5, pave: 1, p: 3 }, tertiary_link: { hw: 3.2, pave: 0, p: 3 }, junction: { hw: 3, pave: 0, p: 3 },
  residential: { hw: 2.35, pave: 0.5, p: 2 }, unclassified: { hw: 2.35, pave: 0.5, p: 2 }, living_street: { hw: 2, pave: 0.4, p: 1 },
  service: { hw: 2.1, pave: 0.4, p: 1 }, footway: { hw: 1.1, pave: 0.2, p: 0 }, path: { hw: 1, pave: 0.2, p: 0 }, steps: { hw: 1.1, pave: 0, p: 0 },
};

export const QUALITY = {
  low:    { dpr: 0.7, tex: 512,  atlas: 2048, near: 130, far: 620, shadow: 1024, shadowR: 55,  shadowEvery: 3, peds: 34, cars: 16, aniso: 2, msaa: 0, ao: 0, ssr: 0, shafts: 0, dof: 0, lights: 2 },
  medium: { dpr: 0.9, tex: 512,  atlas: 4096, near: 180, far: 760, shadow: 2048, shadowR: 75,  shadowEvery: 2, peds: 60, cars: 24, aniso: 4, msaa: 0, ao: 1, ssr: 0, shafts: 1, dof: 0, lights: 4 },
  high:   { dpr: 1,   tex: 1024, atlas: 4096, near: 260, far: 900, shadow: 2048, shadowR: 95,  shadowEvery: 1, peds: 95, cars: 36, aniso: 8, msaa: 4, ao: 1, ssr: 1, shafts: 1, dof: 1, lights: 6 },
  ultra:  { dpr: 1.5, tex: 1024, atlas: 4096, near: 340, far: 1000, shadow: 4096, shadowR: 120, shadowEvery: 1, peds: 130, cars: 46, aniso: 16, msaa: 4, ao: 1, ssr: 1, shafts: 1, dof: 1, lights: 8 },
};
