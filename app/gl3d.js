/* 3D renderer for boxes, built on Three.js (app/vendor/three, works offline).
   World units are mm; y is up. Same API as the old hand-made WebGL renderer:
   new GL3D.View3D(canvas), setGroup, setLines, cam {yaw, pitch, dist, target, fov}, render, ray.
   Realistic look (v1.0.10): real materials per part (painted fronts, oak with grain, quartz,
   metal handles, glass), room reflections (RoomEnvironment), soft sun shadows and ambient
   occlusion in corners and gaps (GTAO), no cartoon outlines. Textures are drawn here in code.
   Loaded as a module (index.html has an import map for "three"); app.js is loaded with "defer". */
import * as THREE from 'three';
import { RoomEnvironment } from './vendor/three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from './vendor/three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from './vendor/three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from './vendor/three/addons/postprocessing/GTAOPass.js';
import { OutputPass } from './vendor/three/addons/postprocessing/OutputPass.js';

function hexRGB(h){ h = h.replace('#',''); return [parseInt(h.slice(0,2),16)/255, parseInt(h.slice(2,4),16)/255, parseInt(h.slice(4,6),16)/255]; }

const FACES = [ // normal, 4 corners as (x,y,z) picks: 0 = min, 1 = max
  [[1,0,0],[[1,0,0],[1,1,0],[1,1,1],[1,0,1]]], [[-1,0,0],[[0,0,1],[0,1,1],[0,1,0],[0,0,0]]],
  [[0,1,0],[[0,1,0],[0,1,1],[1,1,1],[1,1,0]]], [[0,-1,0],[[0,0,0],[1,0,0],[1,0,1],[0,0,1]]],
  [[0,0,1],[[0,0,1],[1,0,1],[1,1,1],[0,1,1]]], [[0,0,-1],[[1,0,0],[0,0,0],[0,1,0],[1,1,0]]]];
const EDGES = [[0,0,0,1,0,0],[0,1,0,1,1,0],[0,0,1,1,0,1],[0,1,1,1,1,1],[0,0,0,0,1,0],[1,0,0,1,1,0],[0,0,1,0,1,1],[1,0,1,1,1,1],[0,0,0,0,0,1],[1,0,0,1,0,1],[0,1,0,0,1,1],[1,1,0,1,1,1]];
/* tone mapping: the Khronos PBR Neutral curve (keeps catalogue colours, softens highlights) but without
   its toe, which darkened deep colours (navy, graphite, green) well below the catalogue swatch */
THREE.ShaderChunk.tonemapping_pars_fragment = THREE.ShaderChunk.tonemapping_pars_fragment.replace('vec3 CustomToneMapping( vec3 color ) { return color; }',
  `vec3 CustomToneMapping( vec3 color ) {
    const float StartCompression = 0.8;
    const float Desaturation = 0.15;
    color *= toneMappingExposure;
    float peak = max( color.r, max( color.g, color.b ) );
    if ( peak < StartCompression ) return color;
    float d = 1. - StartCompression;
    float newPeak = 1. - d * d / ( peak + d - StartCompression );
    color *= newPeak / peak;
    float g = 1. - 1. / ( Desaturation * ( peak - newPeak ) + 1. );
    return mix( color, vec3( newPeak ), g );
  }`);
const LIGHT = {sun:3.1, fill:0.86, hemi:0.35, env:0.15};   // measured: sage, white, ivory, oak, graphite within a few points of the swatch
const SUN = new THREE.Vector3(-0.45, 0.85, 0.55).normalize();   // light from the front-left, above (a window)
/* the two lights of the room: Day = the calibrated light above; Evening = soft warm light from the ceiling, LED strips stand out */
const LOOK = {
  day:     {sun:LIGHT.sun, sunC:0xfffbf6, dir:SUN, fill:LIGHT.fill, hemi:LIGHT.hemi, hemiC:0xffffff, env:LIGHT.env, led:110, ledC:0xffe2b8, win:1.1, winC:0xf4f9ff, ceil:0.72, bg:null},
  evening: {sun:1.35, sunC:0xffdcb4, dir:new THREE.Vector3(-0.18, 1, 0.42).normalize(), fill:0.5, hemi:0.55, hemiC:0xffe6cc, env:0.08, led:330, ledC:0xffd49a, win:0, winC:0x8fb0d8, ceil:0.26, bg:[0.2, 0.2, 0.22]}
};
const COARSE = window.matchMedia && matchMedia('(pointer: coarse)').matches;   // phone / tablet: lighter settings
const NO_SHADOW = new THREE.MeshDepthMaterial(); NO_SHADOW.colorWrite = NO_SHADOW.depthWrite = NO_SHADOW.depthTest = false;   // draws nothing into the shadow map
const tmpC = new THREE.Color();
/* ---------- LED strips and window light, worked out in the shader of every material ----------
   LED strip = a line that lights what is below it (exact sum along the line), down to the worktop under it (low).
   Window = a rectangle of sky light into the room (Lambert's formula for a polygon). Both soft, without shadows. */
const NL = COARSE ? 4 : 8, NW = COARSE ? 2 : 4, V3 = n => Array.from({length:n}, () => new THREE.Vector3()), V4 = n => Array.from({length:n}, () => new THREE.Vector4());
const GK = {gkNL:{value:0}, gkA:{value:V4(NL)}, gkB:{value:V3(NL)}, gkLC:{value:new THREE.Color(0)}, gkNW:{value:0}, gkP:{value:V3(NW)}, gkU:{value:V3(NW)}, gkV:{value:V3(NW)}, gkWC:{value:new THREE.Color(0)}};
const GK_FN = `
uniform int gkNL; uniform vec4 gkA[${NL}]; uniform vec3 gkB[${NL}]; uniform vec3 gkLC;
uniform int gkNW; uniform vec3 gkP[${NW}]; uniform vec3 gkU[${NW}]; uniform vec3 gkV[${NW}]; uniform vec3 gkWC;
vec3 gkEdge(vec3 a, vec3 b){ float c = clamp(dot(a, b), -0.9999, 0.9999); return cross(a, b) * (acos(c) / sqrt(1.0 - c*c)); }
vec3 gkLight(vec3 vp, vec3 vn){
  if (gkNL + gkNW == 0) return vec3(0.0);
  mat3 R = transpose(mat3(viewMatrix)); vec3 p = R * (vp - viewMatrix[3].xyz), n = R * vn, sum = vec3(0.0);
  for (int i = 0; i < ${NL}; i++){ if (i >= gkNL) break;
    vec3 a = gkA[i].xyz - p, b = gkB[i] - p, d = normalize(gkB[i] - gkA[i].xyz);
    float s0 = dot(a, d), s1 = dot(b, d); vec3 w = a - d*s0; float h2 = dot(w, w) + 2500.0, r0 = sqrt(h2 + s0*s0), r1 = sqrt(h2 + s1*s1);
    float E = dot(n, w) * (s1/r1 - s0/r0) / h2 + dot(n, d) * (1.0/r0 - 1.0/r1);
    sum += gkLC * max(E, 0.0) * smoothstep(-5.0, 150.0, w.y) * smoothstep(gkA[i].w - 30.0, gkA[i].w - 2.0, p.y);
  }
  for (int i = 0; i < ${NW}; i++){ if (i >= gkNW) break;
    vec3 c = gkP[i] - p, u = gkU[i], v = gkV[i]; float side = dot(cross(u, v), -c); if (side <= 0.0) continue;
    vec3 q0 = normalize(c - u - v), q1 = normalize(c + u - v), q2 = normalize(c + u + v), q3 = normalize(c - u + v);
    vec3 F = gkEdge(q0, q1) + gkEdge(q1, q2) + gkEdge(q2, q3) + gkEdge(q3, q0);
    sum += gkWC * max(-dot(F, n) * 0.5, 0.0);
  }
  return sum;
}
`;
function roomLight(m){
  m.onBeforeCompile = sh => { Object.assign(sh.uniforms, GK);
    sh.fragmentShader = sh.fragmentShader.replace('void main() {', GK_FN + 'void main() {')
      .replace('#include <lights_fragment_begin>', '#include <lights_fragment_begin>\nirradiance += gkLight(geometryPosition, geometryNormal);'); };
  m.customProgramCacheKey = () => 'gk1';
  return m;
}
/* sRGB colour (hex or [r,g,b] 0..1) -> linear values for vertex colours */
function lin(rgb, k = 1){ tmpC.setRGB(rgb[0]*k, rgb[1]*k, rgb[2]*k, THREE.SRGBColorSpace); return [tmpC.r, tmpC.g, tmpC.b]; }

/* ---------- textures drawn in code (tileable, grey multipliers: the part keeps its catalogue colour) ---------- */
function rand(seed){ return () => (seed = (seed * 16807) % 2147483647) / 2147483647; }
/* tileable value noise: lattice of cx × cy cells over the texture */
function noise2(cx, cy, seed){
  const r = rand(seed), a = new Float32Array(cx * cy); for (let i = 0; i < a.length; i++) a[i] = r();
  return (u, v) => {   // u, v in cells
    u = ((u % cx) + cx) % cx; v = ((v % cy) + cy) % cy;
    const i = Math.floor(u), j = Math.floor(v), f = u - i, g = v - j, s = f*f*(3-2*f), t = g*g*(3-2*g), i1 = (i+1) % cx, j1 = (j+1) % cy;
    return (a[j*cx+i]*(1-s) + a[j*cx+i1]*s)*(1-t) + (a[j1*cx+i]*(1-s) + a[j1*cx+i1]*s)*t;
  };
}
function makeTex(S, fn){
  const d = new Uint8Array(S * S * 4); let sum = 0;
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++){
    const v = Math.max(0, Math.min(1, fn(x, y))), o = (y*S + x)*4; sum += v;
    d[o] = d[o+1] = d[o+2] = Math.round(v * 255); d[o+3] = 255;
  }
  const t = new THREE.DataTexture(d, S, S);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true; t.colorSpace = THREE.NoColorSpace; t.anisotropy = 8; t.needsUpdate = true;
  t.userData.avg = sum / (S * S);
  return t;
}
/* oak: grain runs along u (x of the texture) */
function woodFn(S, seed){
  const warp = noise2(4, 8, seed), broad = noise2(2, 24, seed + 1), fine = noise2(8, 160, seed + 2), pore = noise2(64, 340, seed + 3), fl = noise2(6, 12, seed + 4);
  return (x, y) => {
    const u = x / S, v = y / S, g = v + 0.035 * (warp(u*4, v*8) - .5) + 0.01 * (fl(u*6, v*12) - .5);
    const b = broad(u*2, g*24), f = fine(u*8, g*160), p = pore(u*64, g*340);
    return 0.95 + 0.06*(b - .5) - 0.16*Math.pow(f, 5) - 0.05*Math.pow(p, 3);
  };
}
let TEX = null;
function textures(){
  if (TEX) return TEX;
  const S = COARSE ? 512 : 1024, wood = woodFn(S, 11);
  // floor boards: 6 boards across the tile, one joint per board at a random place, slightly different tones
  const r = rand(7), offs = [], tone = []; for (let i = 0; i < 6; i++){ offs.push(r()); tone.push(0.9 + r()*0.12); }
  const plankWood = woodFn(S, 29), bw = S / 6;
  const planks = (x, y) => {
    const row = Math.floor(y / bw), yy = y - row*bw, jx = ((x / S - offs[row]) % 1 + 1) % 1 * S;
    if (yy < 1.5 || jx < 1.5) return 0.62;                    // joints between boards
    return tone[row] * plankWood((x + offs[row]*S*3) % S, y);
  };
  const mot = noise2(16, 16, 5), mot2 = noise2(64, 64, 6), half = S / 2;
  const tiles = (x, y) => {
    const tx = x % half, ty = y % half;
    if (tx < 2 || ty < 2) return 0.72;                        // grout
    return 0.95 + 0.035*(mot(x/S*16, y/S*16) - .5) + 0.02*(mot2(x/S*64, y/S*64) - .5);
  };
  const st = noise2(24, 24, 9), sr = rand(13), fleck = new Float32Array(S * S);
  for (let i = 0; i < S*S*0.012; i++){ const k = Math.floor(sr() * S * S); fleck[k] = 0.12 + sr()*0.18; }
  const stone = (x, y) => 0.97 + 0.03*(st(x/S*24, y/S*24) - .5) - fleck[y*S + x];
  // painted ash: the open grain shows through the paint, soft (no colour change, only the pores)
  const ashW = woodFn(S, 41), ash = (x, y) => 0.99 + 0.42 * (ashW(x, y) - 0.95);
  const pn = noise2(128, 128, 21);
  const paint = (x, y) => 0.985 + 0.015*(pn(x/S*128, y/S*128) - .5);
  TEX = {
    wood: makeTex(S, wood), planks: makeTex(S, planks), tiles: makeTex(S, tiles), stone: makeTex(S, stone), wall: makeTex(S, paint), ash: makeTex(S, ash),
    // world size (mm) of one texture tile
    size: {ash:700, wood:1100, planks:1200, tiles:1200, stone:700, wall:900}
  };
  return TEX;
}

/* ---------- materials ---------- */
const WOOD = new Set(['#b98a5a', '#a8743f', '#c9a77c', '#b38657', '#cdb08a', '#7b5a3e']);
let woodReady = false;
function isWood(c){
  if (!woodReady && window.GU){        // oak / wood-effect door colours from the door data
    woodReady = true;
    Object.values(GU.COLORS.door).forEach(d => { if (/\b(oak|hickory|walnut|ash|timber)\b/i.test(d[0]) || d[2] == 'oak') WOOD.add(d[1].toLowerCase()); });
    ['carcass', 'worktop', 'floor'].forEach(g => Object.values(GU.COLORS[g]).forEach(d => { if (/\b(oak|hickory|walnut)\b/i.test(d[0])) WOOD.add(d[1].toLowerCase()); }));
  }
  return WOOD.has(c);
}
const METAL = new Set(['#b9bcbf', '#a9adb0', '#b9bdc0', '#8e9396', '#c4c8cc', '#cc9575']);
let metalReady = false;
function isMetal(c){
  if (!metalReady && window.GU && GU.GOLA_C){ metalReady = true; Object.values(GU.GOLA_C).forEach(g => g && g[1] && METAL.add(String(g[1]).toLowerCase())); }
  return METAL.has(c);
}
/* which material a box gets: by its tag and colour */
function kindOf(b, shell, name){
  const c = (b.c || '').toLowerCase(), t = b.tag || '';
  if (t == 'led' || t == 'sky') return t;
  if (shell) return name == 'ceil' ? 'ceiling' : /floor/.test(name) ? (isWood(c) ? 'planks' : 'tiles') : 'wall';
  if (c == '#5d6f70') return t == 'glass' ? 'glass' : 'darkGlass';
  if (c == '#cfdcdf' || c == '#dfe7ea') return 'glass';
  if (c == '#17191b' || c == '#202224') return 'blackGlass';
  if (t == 'hole') return 'hole';
  if (t == 'hob' || t == 'leg') return 'matteBlack';
  if (t == 'pin' || t == 'hinge') return 'steel';
  if (t == 'sink' || t == 'tap') return 'brushed';
  if (t == 'handle' || isMetal(c)) return c == '#1c1c1c' ? 'blackMetal' : c == '#6e7377' ? 'darkMetal' : 'metal';
  if (t == 'app') return c == '#2b2d2f' ? 'darkMetal' : 'enamel';
  if (t == 'top') return isWood(c) ? 'woodTop' : c == '#b4b1aa' ? 'concrete' : 'stone';
  if (isWood(c)) return t == 'carcass' ? 'woodCarc' : 'wood';
  if (b.gr && (t == 'front' || t == 'panel' || t == 'mould')) return 'ashPaint';
  if (t == 'carcass') return 'melamine';
  return 'paint';
}
let MATS = null;
function materials(){
  if (MATS) return MATS;
  const T = textures(), P = o => { ['clearcoat','clearcoatRoughness'].forEach(k => delete o[k]); return roomLight(new THREE.MeshStandardMaterial(Object.assign({vertexColors:true, metalness:0}, o))); };   // Standard: fast on every PC and phone
  MATS = {
    paint:      P({roughness:0.5, clearcoat:0.25, clearcoatRoughness:0.45, map:T.wall}),          // satin painted fronts
    ashPaint:   P({roughness:0.5, map:T.ash}),                                              // painted ash (Springhill ash ranges, Casa)
    wood:       P({roughness:0.55, clearcoat:0.2, clearcoatRoughness:0.5, map:T.wood}),
    woodCarc:   P({roughness:0.6, map:T.wood}),
    woodTop:    P({roughness:0.42, clearcoat:0.35, clearcoatRoughness:0.35, map:T.wood}),
    melamine:   P({roughness:0.55, map:T.wall}),
    stone:      P({roughness:0.18, clearcoat:0.6, clearcoatRoughness:0.12, map:T.stone}),     // quartz / granite
    concrete:   P({roughness:0.85, map:T.stone}),
    metal:      P({metalness:1, roughness:0.22}),
    blackMetal: P({metalness:0.6, roughness:0.42}),
    darkMetal:  P({metalness:0.7, roughness:0.38}),
    matteBlack: P({roughness:0.6}),
    hole:       P({roughness:0.95}),                       // shelf-pin holes: flat dark dots
    steel:      P({metalness:0.35, roughness:0.38}),       // hinges, shelf pins: nickel-plated steel, light
    brushed:    P({metalness:0.45, roughness:0.32}),       // stainless sink and tap: light, brushed
    blackGlass: P({roughness:0.06, clearcoat:1, clearcoatRoughness:0.03}),
    enamel:     P({roughness:0.28, clearcoat:0.5, clearcoatRoughness:0.2}),
    glass:      P({roughness:0.04, transparent:true, opacity:0.28, depthWrite:false, clearcoat:1, clearcoatRoughness:0.02}),
    darkGlass:  P({roughness:0.05, transparent:true, opacity:0.82, clearcoat:1, clearcoatRoughness:0.02}),
    planks:     P({roughness:0.5, clearcoat:0.3, clearcoatRoughness:0.35, map:T.planks}),
    tiles:      P({roughness:0.35, clearcoat:0.2, clearcoatRoughness:0.3, map:T.tiles}),
    wall:       P({roughness:0.92, map:T.wall}),
    ceiling:    P({roughness:0.95, emissive:0xf6f3ec, emissiveIntensity:0.5}),
    led:        new THREE.MeshBasicMaterial({vertexColors:true, toneMapped:false}),
    sky:        new THREE.MeshBasicMaterial({vertexColors:true, toneMapped:false})
  };
  // world size of the texture on each material
  MATS.scale = {ashPaint:T.size.ash, paint:T.size.wall, wood:T.size.wood, woodCarc:T.size.wood, woodTop:T.size.wood, melamine:T.size.wall, stone:T.size.stone, concrete:T.size.stone,
                planks:T.size.planks, tiles:T.size.tiles, wall:T.size.wall};
  return MATS;
}
/* Every board gets rounded edges (about 2 mm, like the doors in the Corner Unit Calculator).
   Template of a box with rounded edges: each corner says which side of the box it is on (sel),
   whether it is moved in by the radius (ins), and its normal. Edge strips blend the normals of
   their two faces, so they shade like a round edge. */
const RB = (() => {
  const T = [], V = (sel, ins, n) => ({sel, ins, n});
  const nrm = (a, s) => { const n = [0,0,0]; n[a] = s ? 1 : -1; return n; };
  for (let a = 0; a < 3; a++) for (let s = 0; s < 2; s++){            // 6 faces
    const b = (a+1)%3, d = (a+2)%3, q = [[0,0],[1,0],[1,1],[0,1]].map(([sb, sd]) => { const sel = [], ins = []; sel[a] = s; ins[a] = 0; sel[b] = sb; ins[b] = 1; sel[d] = sd; ins[d] = 1; return V(sel, ins, nrm(a, s)); });
    T.push([q[0], q[1], q[2]], [q[0], q[2], q[3]]);
  }
  for (let e = 0; e < 3; e++){                                          // 12 edges
    const a = (e+1)%3, b = (e+2)%3;
    for (let sa = 0; sa < 2; sa++) for (let sb = 0; sb < 2; sb++){
      const P = (end, onA) => { const sel = [], ins = []; sel[e] = end; ins[e] = 1; sel[a] = sa; sel[b] = sb; ins[a] = onA ? 0 : 1; ins[b] = onA ? 1 : 0; return V(sel, ins, onA ? nrm(a, sa) : nrm(b, sb)); };
      const q = [P(0,1), P(1,1), P(1,0), P(0,0)]; T.push([q[0], q[1], q[2]], [q[0], q[2], q[3]]);
    }
  }
  for (let s0 = 0; s0 < 2; s0++) for (let s1 = 0; s1 < 2; s1++) for (let s2 = 0; s2 < 2; s2++){   // 8 corners
    const sel = [s0, s1, s2]; T.push([0,1,2].map(a => { const ins = [1,1,1]; ins[a] = 0; return V(sel, ins, nrm(a, sel[a])); }));
  }
  // turn every triangle to face outwards (checked on a test box)
  const pos = v => [0,1,2].map(k => v.sel[k] ? 1 - v.ins[k]*.2 : v.ins[k]*.2);
  T.forEach(t => { const [p, q, r] = t.map(pos), u = [q[0]-p[0], q[1]-p[1], q[2]-p[2]], w = [r[0]-p[0], r[1]-p[1], r[2]-p[2]];
    const g = [u[1]*w[2]-u[2]*w[1], u[2]*w[0]-u[0]*w[2], u[0]*w[1]-u[1]*w[0]], n = [0,1,2].map(k => t[0].n[k] + t[1].n[k] + t[2].n[k]);
    if (g[0]*n[0] + g[1]*n[1] + g[2]*n[2] < 0) t.reverse(); });
  return T.flat();
})();
const FLAT = (() => { const T = []; FACES.forEach(([nn, f]) => [0,1,2,0,2,3].forEach(i => T.push({sel:f[i], ins:[0,0,0], n:nn}))); return T; })();

class View3D {
  constructor(canvas){
    this.cv = canvas;
    let r;
    try { r = new THREE.WebGLRenderer({canvas, antialias:true, powerPreference:'high-performance'}); }
    catch(err){ throw new Error('WebGL is not available'); }
    this.r = r;
    r.toneMapping = THREE.CustomToneMapping;    // Neutral without the toe (above): door colours true to the catalogue
    r.toneMappingExposure = 1;
    r.shadowMap.enabled = true; r.shadowMap.type = COARSE ? THREE.PCFShadowMap : THREE.VSMShadowMap;   // soft shadows (soft shade under wall units)
    r.shadowMap.autoUpdate = false; this.shadowDirty = true;   // shadows are worked out when the units change, not on every frame
    const sc = this.scene = new THREE.Scene();
    this.lines = new THREE.Scene();               // selection outlines, drawn on top after the picture
    this.camera = new THREE.PerspectiveCamera(45, 1, 50, 200000);
    // soft room light for reflections and fill (a neutral studio room)
    const pm = new THREE.PMREMGenerator(r);
    sc.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; pm.dispose();
    // lights tuned (Denis: more realistic colours) so a front facing you shows the catalogue colour:
    // near-white light (the old warm light turned every colour yellow and dark)
    sc.environmentIntensity = LIGHT.env;
    const hemi = new THREE.HemisphereLight(0xffffff, 0xdedad4, LIGHT.hemi); sc.add(hemi);
    const sun = this.sun = new THREE.DirectionalLight(0xfffbf6, LIGHT.sun);
    sun.castShadow = true; const ms = COARSE ? 1024 : 2048; sun.shadow.mapSize.set(ms, ms);
    sun.shadow.bias = -0.0005; sun.shadow.normalBias = 2.5; sun.shadow.radius = COARSE ? 3 : 14; sun.shadow.blurSamples = 10;
    sc.add(sun, sun.target);
    const fill = new THREE.DirectionalLight(0xffffff, LIGHT.fill); fill.position.set(0.7, 0.45, 0.55); sc.add(fill); this._L = {hemi, fill};   // soft light from the right: sides are not black
    this.mats = materials();
    this.groups = {};
    this.movers = {}; this._static = {};   // doors / drawers that open with an animation (Units page)
    this.cam = {yaw:-0.55, pitch:0.42, dist:7000, target:[2000, 900, 1500], fov:0.8};
    this.bg = this.dayBg = [0.95, 0.94, 0.92];
    // ambient occlusion (soft dark in corners and gaps): computers only, drawn once the picture stops moving
    this.aoOn = !COARSE; this.comp = null;
    View3D.all.push(this);   // for testing in the browser console
  }
  /* finer picture for a view that shows one unit (the Units page): sharper (more pixels, also on
     ordinary screens), bigger shadow map, ambient occlusion also on phones (switched off again if slow) */
  setHQ(){
    this.hq = true; this.aoOn = true; this._w = 0;
    const s = COARSE ? 2048 : 4096, sh = this.sun.shadow; sh.mapSize.set(s, s); sh.radius = COARSE ? 4 : 10;
    if (sh.map){ sh.map.dispose(); sh.map = null; } this.shadowDirty = true; this._shadowOnce = false;
  }
  /* light of the room (room planner). o = {mode:'day'|'evening', leds:[{a, b, low}], wins:[{p, u, v}] (centre and half sides,
     u × v into the room), mirror: the daylight comes from the right} */
  setLook(o){ this.look = o; this.shadowDirty = true; this._look = null; }
  _applyLook(){
    const o = this.look, K = LOOK[o && o.mode] || LOOK.day, L = o ? o.leds.slice(0, NL) : [], W = o && K.win ? o.wins.slice(0, NW) : [];
    // the lamps under the wall units and the windows (shared by the materials: set before every picture)
    GK.gkNL.value = L.length; L.forEach((s, i) => { GK.gkA.value[i].set(...s.a, s.low); GK.gkB.value[i].set(...s.b); });
    GK.gkLC.value.set(K.ledC).multiplyScalar(K.led);
    GK.gkNW.value = W.length; W.forEach((w, i) => { GK.gkP.value[i].set(...w.p); GK.gkU.value[i].set(...w.u); GK.gkV.value[i].set(...w.v); });
    GK.gkWC.value.set(K.winC).multiplyScalar(K.win);
    this.mats.ceiling.emissiveIntensity = K.ceil;
    if (this._look == K) return; this._look = K;
    const m = o && o.mirror ? -1 : 1;
    this.sunDir = new THREE.Vector3(K.dir.x * m, K.dir.y, K.dir.z);
    this.sun.intensity = K.sun; this.sun.color.set(K.sunC);
    this._L.fill.intensity = K.fill; this._L.fill.position.set(0.7 * m, 0.45, 0.55); this._L.hemi.intensity = K.hemi; this._L.hemi.color.set(K.hemiC);
    this.scene.environmentIntensity = K.env; this.bg = K.bg || this.dayBg;
  }
  _put(name, obj, sceneOf){
    const old = this.groups[name];
    if (old){ old.scene.remove(old.obj); old.obj.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.isLineSegments) o.material.dispose(); }); }
    sceneOf.add(obj);
    if (sceneOf == this.scene) this.shadowDirty = true;
    return this.groups[name] = {obj, scene:sceneOf};
  }
  removeGroup(name){
    const old = this.groups[name]; if (!old) return;
    old.scene.remove(old.obj); old.obj.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.isLineSegments) o.material.dispose(); });
    if (old.scene == this.scene) this.shadowDirty = true;
    delete this.groups[name]; delete this._static[name];
    Object.keys(this.movers).forEach(id => { if (this.movers[id].g == name) delete this.movers[id]; });
  }
  /* boxes: {x0,x1,y0,y1,z0,z1,c,tag} ; visible: function(eye) -> bool (room shell: floor and walls) */
  /* solid: parts drawn like the units (window frames, a room door) but hidden with their wall (visible) */
  setGroup(name, boxes, visible, solid){
    const M = this.mats, shell = !!visible && !solid, stat = [], mv = {};
    // parts with .mv (a door, a drawer) go into their own sub-group that can be turned / pulled out
    boxes.forEach(b => { if (b.mv && !shell) (mv[b.mv.id] = mv[b.mv.id] || []).push(b); else stat.push(b); });
    const grp = new THREE.Group(); let total = 0;
    const build = (boxes, into) => { const by = {};
    // slices of a moulding keep sharp edges (key with '|'), so they read as one profile
    boxes.forEach(b => { const k = kindOf(b, shell, name) + (b.tag == 'mould' ? '|' : ''); (by[k] = by[k] || []).push(b); });
    Object.entries(by).forEach(([kk, list]) => { const k = kk.replace('|', '');
      const mat = M[k], sz = M.scale[k] || 1000, avg = mat.map ? mat.map.userData.avg : 1, grain = k == 'wood' || k == 'woodCarc' || k == 'woodTop' || k == 'ashPaint';
      const round = !shell && !mat.transparent && k != 'hole' && k == kk, tpl = round ? RB : FLAT;
      const n = list.length * tpl.length, P = new Float32Array(n*3), N = new Float32Array(n*3), C = new Float32Array(n*3), U = new Float32Array(n*2); let o = 0, q = 0;
      list.forEach(b => {
        const col = b.rgb ? lin(b.rgb, 1) : lin(hexRGB(b.c)), lo = [b.x0, b.y0, b.z0], hi = [b.x1, b.y1, b.z1];
        for (let i = 0; i < 3; i++) col[i] /= avg;                       // the texture darkens a little: keep the catalogue colour on average
        const dims = [b.x1 - b.x0, b.y1 - b.y0, b.z1 - b.z0], c = round ? Math.min(2, Math.min(...dims) / 3) : 0;
        // b.sq: faces kept square where pieces of one board join ('x0z1' …), so the joint does not show
        const cl = [0,1,2].map(k => b.sq && b.sq.includes('xyz'[k] + '0') ? 0 : c), ch = [0,1,2].map(k => b.sq && b.sq.includes('xyz'[k] + '1') ? 0 : c);
        // a different piece of the texture for every board, the same every time it is drawn
        const r = b.rot ? {px:b.rot.px, pz:b.rot.pz, c:Math.cos(b.rot.a), s:Math.sin(b.rot.a)} : null;
        // pieces of one board (b.tk) share the texture place, and b.ga fixes the grain axis
        const hs = b.tk ? [...String(b.tk)].reduce((a, ch) => a*31 + ch.charCodeAt(0), 7) : b.x0*12.9898 + b.y0*78.233 + b.z0*37.719;
        const h = Math.abs(Math.sin(hs) * 43758.5453), du = h % 1, dv = (h * 7.13) % 1;
        tpl.forEach(v => {
          const nn = v.n, ax = nn[0] ? [2, 1] : nn[1] ? [0, 2] : [0, 1];   // the two axes of this face
          // grain along the longer side of the face (stiles up, rails across, tops along)
          const uv = b.ga != null && ax.includes(b.ga) ? (ax[0] == b.ga ? ax : [ax[1], ax[0]]) : grain && dims[ax[1]] > dims[ax[0]] ? [ax[1], ax[0]] : ax;
          for (let k = 0; k < 3; k++) P[o+k] = v.sel[k] ? hi[k] - v.ins[k]*ch[k] : lo[k] + v.ins[k]*cl[k];
          let nt = null;
          if (b.fl){   // a slice of a moulding: its top stands out more (or less) than its bottom
            const kx = b.fl['x' + v.sel[0]] || 0, kz = b.fl['z' + v.sel[2]] || 0;
            if (v.sel[1]){ P[o] += v.sel[0] ? kx : -kx; P[o+2] += v.sel[2] ? kz : -kz; }
            const kn = nn[0] ? kx : nn[2] ? kz : 0; if (kn){ const l = Math.hypot(dims[1], kn); nt = [nn[0]*dims[1]/l, -kn/l, nn[2]*dims[1]/l]; }
          }
          U[q++] = P[o+uv[0]] / sz + (shell ? 0 : du); U[q++] = P[o+uv[1]] / sz + (shell ? 0 : dv);
          if (r){   // a door opened to its hinge angle: turn about the vertical hinge axis
            const dx = P[o] - r.px, dz = P[o+2] - r.pz;
            P[o] = r.px + dx*r.c - dz*r.s; P[o+2] = r.pz + dx*r.s + dz*r.c;
            N[o] = nn[0]*r.c - nn[2]*r.s; N[o+1] = nn[1]; N[o+2] = nn[0]*r.s + nn[2]*r.c;
          } else N.set(nt || nn, o);
          C.set(col, o); o += 3;
        });
      });
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3));
      g.setAttribute('color', new THREE.BufferAttribute(C, 3)); g.setAttribute('uv', new THREE.BufferAttribute(U, 2));
      g.computeBoundingBox(); g.computeBoundingSphere();
      const m = new THREE.Mesh(g, mat);
      m.receiveShadow = true; m.castShadow = !shell && k != 'glass' && k != 'led';     // units cast shadows; floor and walls only receive them
      // the room itself (walls, floor, window frames) never throws a shadow: soft (VSM) shadows would draw it too, so a
      // wall put half of the kitchen in the dark, or not, depending on which walls were hidden for the camera
      if (visible) m.customDepthMaterial = NO_SHADOW;
      if (mat.transparent) m.renderOrder = 1;
      into.add(m); total += n;
    }); };
    build(stat, grp);
    Object.keys(this.movers).forEach(id => { if (this.movers[id].g == name) delete this.movers[id]; });
    this._static[name] = visible ? [] : stat;
    Object.entries(mv).forEach(([id, list]) => {
      const sub = new THREE.Group(); sub.matrixAutoUpdate = false; build(list, sub); grp.add(sub);
      const m = list[0].mv, r = this.movers[id] = {g:name, obj:sub, s:m.s, grp:m.grp || id, t:0, goal:0, boxes:list};
      this._moverMatrix(r);
    });
    const gr = this._put(name, grp, this.scene); gr.visible = visible; gr.shell = shell; gr.n = total;
  }
  /* a door / drawer at its place for r.t (0 closed … 1 open), eased. Steps, applied in order:
     {ax:'y', p, a} turn about a vertical axis through p (x' = x cos − z sin), {ax:'x'|'z', p, a} about a
     level axis (lift doors), {ax:'t', d} slide (drawers). */
  _moverMatrix(r){
    const e = r.t * r.t * (3 - 2 * r.t), M = new THREE.Matrix4(), S = new THREE.Matrix4(), R = new THREE.Matrix4(), T = new THREE.Matrix4();
    r.s.forEach(q => {
      if (q.ax == 't') S.makeTranslation(q.d[0] * e, q.d[1] * e, q.d[2] * e);
      else {
        const a = q.a * e;
        if (q.ax == 'y') R.makeRotationY(-a); else if (q.ax == 'x') R.makeRotationX(a); else R.makeRotationZ(-a);
        S.makeTranslation(q.p[0], q.p[1], q.p[2]).multiply(R).multiply(T.makeTranslation(-q.p[0], -q.p[1], -q.p[2]));
      }
      M.premultiply(S);
    });
    r.obj.matrix.copy(M); r.obj.matrixWorldNeedsUpdate = true; r.inv = M.clone().invert();
  }
  /* the door / drawer under a point of the canvas (its group name), or null */
  moverAt(cx, cy){
    const ray = this.ray(cx, cy); let best = null, bt = Infinity;
    Object.values(this.movers).forEach(r => {
      const o = new THREE.Vector3(...ray.o).applyMatrix4(r.inv), d = new THREE.Vector3(...ray.d).transformDirection(r.inv), rr = {o:[o.x, o.y, o.z], d:[d.x, d.y, d.z]};
      r.boxes.forEach(b => { const t = hitBox(rr, b); if (t != null && t < bt){ bt = t; best = r.grp; } });
    });
    if (best == null) return null;
    let st = Infinity; Object.values(this._static).forEach(L => L.forEach(b => { const t = hitBox(ray, b); if (t != null && t < st) st = t; }));
    return st < bt - 1 ? null : best;      // something fixed (a gable, the worktop) is in front of it
  }
  openGroup(grp, open, instant){
    Object.values(this.movers).forEach(r => { if (r.grp != grp) return; r.goal = open ? 1 : 0;
      if (instant){ r.t = r.goal; this._moverMatrix(r); this.shadowDirty = true; } });
    this.render();
  }
  isOpen(grp){ return Object.values(this.movers).some(r => r.grp == grp && r.goal == 1); }
  moverGroups(){ return [...new Set(Object.values(this.movers).map(r => r.grp))]; }
  /* outline boxes as lines. Colour given (selection, clash): drawn on top of the picture.
     Colour null (the old dark outline of every part): not drawn any more - it made the picture look like a cartoon. */
  setLines(name, boxes, color, depth){
    if (!color) boxes = [];
    const P = [], col = color ? lin(hexRGB(color)) : [0,0,0], C = [];
    boxes.forEach(b => { const X = [b.x0,b.x1], Y = [b.y0,b.y1], Z = [b.z0,b.z1];
      EDGES.forEach(e => { P.push(X[e[0]], Y[e[1]], Z[e[2]], X[e[3]], Y[e[4]], Z[e[5]]); C.push(...col, ...col); }); });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
    const l = new THREE.LineSegments(g, new THREE.LineBasicMaterial({vertexColors:true, toneMapped:false, depthTest:false, depthWrite:false}));
    const gr = this._put(name, l, this.lines); gr.visible = null; gr.n = P.length / 3;
  }
  /* the camera glides to where the app puts it (like the Corner Unit Calculator) */
  _step(dt){
    // doors / drawers on their way open or shut (about 0.6 s)
    let mm = false;
    Object.values(this.movers).forEach(r => { if (r.t == r.goal) return; const k = dt / 0.6;
      r.t = r.goal > r.t ? Math.min(r.goal, r.t + k) : Math.max(r.goal, r.t - k); this._moverMatrix(r); mm = true; });
    if (mm) this.shadowDirty = true;
    this._mvMoving = mm;
    const c = this.cam, d = this._cur;
    if (!d){ this._cur = {yaw:c.yaw, pitch:c.pitch, dist:c.dist, target:[...c.target], fov:c.fov}; return mm; }
    const k = 1 - Math.pow(1e-5, dt); let moving = false;
    const go = (a, b, eps) => { if (Math.abs(b - a) <= eps) return b; moving = true; return a + (b - a) * k; };
    d.yaw = go(d.yaw, c.yaw, 1e-4); d.pitch = go(d.pitch, c.pitch, 1e-4); d.dist = go(d.dist, c.dist, Math.max(0.5, c.dist * 1e-4)); d.fov = c.fov;
    for (let i = 0; i < 3; i++) d.target[i] = go(d.target[i], c.target[i], 0.5);
    return moving || mm;
  }
  eye(){ const c = this._cur || this.cam, cp = Math.cos(c.pitch);
    return [c.target[0] + c.dist*cp*Math.sin(c.yaw), c.target[1] + c.dist*Math.sin(c.pitch), c.target[2] + c.dist*cp*Math.cos(c.yaw)]; }
  /* size the canvas and point the camera */
  _sync(){
    const cv = this.cv, r = this.r, dpr = this._pr || (this.hq ? Math.min(2, Math.max(COARSE ? 1 : 1.75, window.devicePixelRatio || 1)) : Math.min(COARSE ? 1.25 : 1.5, window.devicePixelRatio || 1)), w = Math.max(1, cv.clientWidth), h = Math.max(1, cv.clientHeight);
    if (this._w != w || this._h != h || this._d != dpr){
      this._w = w; this._h = h; this._d = dpr;
      r.setPixelRatio(dpr); r.setSize(w, h, false);
      if (this.comp){ this.comp.setPixelRatio(dpr); this.comp.setSize(w, h); }
    }
    const cam = this.camera, e = this.eye();
    cam.fov = (this._cur || this.cam).fov * 180 / Math.PI; cam.aspect = w / h;
    // near / far follow the distance: sharper depth for the ambient occlusion
    const cd = (this._cur || this.cam).dist; cam.near = Math.max(20, cd / 200); cam.far = cd * 8 + 20000; cam.updateProjectionMatrix();
    cam.position.set(e[0], e[1], e[2]); cam.up.set(0, 1, 0); cam.lookAt(...(this._cur || this.cam).target); cam.updateMatrixWorld();
    return e;
  }
  matrix(){ this._sync(); return new THREE.Matrix4().multiplyMatrices(this.camera.projectionMatrix, this.camera.matrixWorldInverse).toArray(); }
  /* Fast picture on every call (turning, dragging). When nothing has moved for a moment,
     one finished picture: shadows brought up to date and, on computers, ambient occlusion. */
  render(){
    if (this._anim) return;                       // already drawing frames: the next one picks this up
    this._anim = true; this._last = performance.now();
    if (!this._tick) this._tick = now => {
      const dt = Math.min(0.1, Math.max(0, (now - this._last) / 1000)); this._last = now;
      const moving = this._step(dt);
      try { this._draw(false); } catch(err){ console.error(err); }
      if (moving){ requestAnimationFrame(this._tick); return; }
      this._anim = false;
      clearTimeout(this._t);
      this._t = setTimeout(() => { if (!this._anim && this.cv.isConnected && this.cv.clientWidth) try { this._draw(true); } catch(err){ console.error(err); this.aoOn = false; } }, 250);
    };
    requestAnimationFrame(this._tick);
  }
  /* "Photo": one picture in high quality, made only when asked (never slows the normal 3D):
     up to ~3000 px wide, big sharp shadow map, ambient occlusion with many samples. Returns a JPEG data URL. */
  photo(maxW = COARSE ? 2000 : 3200){
    const r = this.r, w = Math.max(1, this.cv.clientWidth), h = Math.max(1, this.cv.clientHeight);
    const lim = r.capabilities.maxRenderbufferSize || 4096, ratio = Math.max(1, Math.min(3, maxW / w, lim / Math.max(w, h)));
    this._cur = null; this._step(0);                         // the camera where it was put, no gliding
    const sh = this.sun.shadow, oldMap = sh.mapSize.x, big = COARSE ? 2048 : 4096;
    let url = null, comp = null;
    try { comp = this._ao(); } catch(err){ console.warn('3D photo: no ambient occlusion', err); }
    try {
      this._pr = ratio; this._w = 0;
      if (comp){ this.ao.updateGtaoMaterial({samples:32}); this.ao.updatePdMaterial({samples:16}); }
      if (sh.map){ sh.map.dispose(); sh.map = null; } sh.mapSize.set(big, big); this.shadowDirty = true; this._shadowOnce = false;
      const e = this._sync(); Object.values(this.groups).forEach(g => { g.obj.visible = !!g.n && !(g.visible && !g.visible(e)); });
      this.lines.visible = false;
      this._draw(false);                                      // shadows
      if (comp){ comp.render(); } else r.render(this.scene, this.camera);
      url = this.cv.toDataURL('image/jpeg', 0.92);
    } finally {
      this.lines.visible = true; this._pr = 0;
      if (sh.map){ sh.map.dispose(); sh.map = null; } sh.mapSize.set(oldMap, oldMap); this.shadowDirty = true; this._shadowOnce = false;
      if (comp){ this.ao.updateGtaoMaterial({samples:12}); this.ao.updatePdMaterial({samples:12}); }
      this._w = 0; this.render();
    }
    return url;
  }
  _ao(){
    if (!this.comp){
      const rt = new THREE.WebGLRenderTarget(1, 1, {type:THREE.HalfFloatType, samples:4});
      const comp = this.comp = new EffectComposer(this.r, rt);
      comp.addPass(new RenderPass(this.scene, this.camera));
      const ao = this.ao = new GTAOPass(this.scene, this.camera, 1, 1);
      ao.updateGtaoMaterial({radius:260, distanceExponent:1.4, thickness:120, scale:1.15, samples:12, distanceFallOff:1});
      ao.updatePdMaterial({lumaPhi:10, depthPhi:2, normalPhi:3, radius:6, rings:2, samples:12});
      ao.blendIntensity = 0.9;
      comp.addPass(ao); comp.addPass(new OutputPass());
      this._w = 0;   // size it in _sync
    }
    return this.comp;
  }
  _draw(fine){
    if (fine && this.aoOn) this._ao();
    this._applyLook();
    const e = this._sync();
    Object.values(this.groups).forEach(g => { g.obj.visible = !!g.n && !(g.visible && !g.visible(e)); });
    // shadows: worked out again only when the units changed (and the first time)
    if (this.shadowDirty && (fine || !this._shadowOnce)){
      const box = new THREE.Box3();
      Object.values(this.groups).forEach(g => { if (g.scene == this.scene && g.n) g.obj.traverse(m => { if (m.isMesh) box.union(m.geometry.boundingBox); }); });
      if (!box.isEmpty()){
        // room for doors that swing out of the box
        const c = box.getCenter(new THREE.Vector3()), R = Math.max(500, box.getSize(new THREE.Vector3()).length() / 2) * (Object.keys(this.movers).length ? 1.4 : 1), sh = this.sun.shadow.camera;
        this.sun.target.position.copy(c); this.sun.position.copy(c).addScaledVector(this.sunDir, R * 2);
        sh.left = sh.bottom = -R; sh.right = sh.top = R; sh.near = R * 0.5; sh.far = R * 3.5; sh.updateProjectionMatrix();
        this.sun.target.updateMatrixWorld(); this.sun.updateMatrixWorld();
      }
      this.r.shadowMap.needsUpdate = true; this.shadowDirty = false; this._shadowOnce = true;
    }
    if (this._mvMoving) this.r.shadowMap.needsUpdate = true;   // a door moving: its shadow goes with it
    this.scene.background = this._bg || (this._bg = new THREE.Color());
    this._bg.setRGB(...this.bg, THREE.SRGBColorSpace);
    if (fine && this.aoOn && this.comp){
      const t0 = performance.now();
      this.comp.render();
      // a slow graphics card: no ambient occlusion on this computer from now on
      // (the first one also builds the shaders: not counted)
      this._aoN = (this._aoN || 0) + 1;
      if (this._aoN > 1){ this.r.getContext().finish(); if (performance.now() - t0 > 250){ this.aoOn = false; console.warn('3D: ambient occlusion off (slow graphics)'); } }
      if (false){ this.aoOn = false; console.warn('3D: ambient occlusion off (slow graphics)'); }
    } else this.r.render(this.scene, this.camera);
    if (this.lines.children.some(l => l.visible && l.geometry.attributes.position.count)){
      this.r.autoClear = false; this.r.render(this.lines, this.camera); this.r.autoClear = true;
    }
  }
  /* ray through a point of the canvas (client coords) */
  ray(cx, cy){
    this._sync();
    const r = this.cv.getBoundingClientRect(), x = (cx - r.left)/r.width*2 - 1, y = 1 - (cy - r.top)/r.height*2;
    const a = new THREE.Vector3(x, y, -1).unproject(this.camera), b = new THREE.Vector3(x, y, 1).unproject(this.camera), d = b.sub(a).normalize();
    return {o:[a.x, a.y, a.z], d:[d.x, d.y, d.z]};
  }
}
View3D.all = [];
/* ray / box: distance or null */
function hitBox(ray, b){
  let t0 = -Infinity, t1 = Infinity;
  for (const [i, lo, hi] of [[0,b.x0,b.x1],[1,b.y0,b.y1],[2,b.z0,b.z1]]){
    const o = ray.o[i], d = ray.d[i];
    if (Math.abs(d) < 1e-9){ if (o < lo || o > hi) return null; continue; }
    let a = (lo - o)/d, c = (hi - o)/d; if (a > c) [a, c] = [c, a];
    t0 = Math.max(t0, a); t1 = Math.min(t1, c); if (t0 > t1) return null;
  }
  return t1 < 0 ? null : Math.max(t0, 0);
}
function hitPlaneY(ray, y){ if (Math.abs(ray.d[1]) < 1e-9) return null; const t = (y - ray.o[1]) / ray.d[1]; return t < 0 ? null : [ray.o[0] + t*ray.d[0], y, ray.o[2] + t*ray.d[2]]; }

window.GL3D = {View3D, hitBox, hitPlaneY, hexRGB, THREE};
