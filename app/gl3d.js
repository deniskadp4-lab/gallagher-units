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
const SUN = new THREE.Vector3(-0.45, 0.85, 0.55).normalize();   // light from the front-left, above (a window)
const COARSE = window.matchMedia && matchMedia('(pointer: coarse)').matches;   // phone / tablet: lighter settings
const tmpC = new THREE.Color();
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
  const pn = noise2(128, 128, 21);
  const paint = (x, y) => 0.985 + 0.015*(pn(x/S*128, y/S*128) - .5);
  TEX = {
    wood: makeTex(S, wood), planks: makeTex(S, planks), tiles: makeTex(S, tiles), stone: makeTex(S, stone), wall: makeTex(S, paint),
    // world size (mm) of one texture tile
    size: {wood:1100, planks:1200, tiles:1200, stone:700, wall:900}
  };
  return TEX;
}

/* ---------- materials ---------- */
const WOOD = new Set(['#b98a5a', '#a8743f', '#c9a77c', '#b38657', '#cdb08a', '#7b5a3e']);
let woodReady = false;
function isWood(c){
  if (!woodReady && window.GU){        // oak / wood-effect door colours from the door data
    woodReady = true;
    Object.values(GU.COLORS.door).forEach(d => { if (/oak|hickory|walnut|ash|timber/i.test(d[0]) || d[2] == 'oak') WOOD.add(d[1].toLowerCase()); });
    ['carcass', 'worktop', 'floor'].forEach(g => Object.values(GU.COLORS[g]).forEach(d => { if (/oak|walnut/i.test(d[0])) WOOD.add(d[1].toLowerCase()); }));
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
  if (shell) return /floor/.test(name) ? (isWood(c) ? 'planks' : 'tiles') : 'wall';
  if (c == '#5d6f70') return t == 'glass' ? 'glass' : 'darkGlass';
  if (c == '#cfdcdf' || c == '#dfe7ea') return 'glass';
  if (c == '#17191b' || c == '#202224') return 'blackGlass';
  if (t == 'hob') return 'matteBlack';
  if (t == 'handle' || t == 'tap' || t == 'sink' || isMetal(c)) return c == '#1c1c1c' ? 'blackMetal' : c == '#6e7377' ? 'darkMetal' : 'metal';
  if (t == 'app') return c == '#2b2d2f' ? 'darkMetal' : 'enamel';
  if (t == 'top') return isWood(c) ? 'woodTop' : c == '#b4b1aa' ? 'concrete' : 'stone';
  if (isWood(c)) return t == 'carcass' ? 'woodCarc' : 'wood';
  if (t == 'carcass') return 'melamine';
  return 'paint';
}
let MATS = null;
function materials(){
  if (MATS) return MATS;
  const T = textures(), P = o => { ['clearcoat','clearcoatRoughness'].forEach(k => delete o[k]); return new THREE.MeshStandardMaterial(Object.assign({vertexColors:true, metalness:0}, o)); };   // Standard: fast on every PC and phone
  MATS = {
    paint:      P({roughness:0.5, clearcoat:0.25, clearcoatRoughness:0.45, map:T.wall}),          // satin painted fronts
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
    blackGlass: P({roughness:0.06, clearcoat:1, clearcoatRoughness:0.03}),
    enamel:     P({roughness:0.28, clearcoat:0.5, clearcoatRoughness:0.2}),
    glass:      P({roughness:0.04, transparent:true, opacity:0.28, depthWrite:false, clearcoat:1, clearcoatRoughness:0.02}),
    darkGlass:  P({roughness:0.05, transparent:true, opacity:0.82, clearcoat:1, clearcoatRoughness:0.02}),
    planks:     P({roughness:0.5, clearcoat:0.3, clearcoatRoughness:0.35, map:T.planks}),
    tiles:      P({roughness:0.35, clearcoat:0.2, clearcoatRoughness:0.3, map:T.tiles}),
    wall:       P({roughness:0.92, map:T.wall})
  };
  // world size of the texture on each material
  MATS.scale = {paint:T.size.wall, wood:T.size.wood, woodCarc:T.size.wood, woodTop:T.size.wood, melamine:T.size.wall, stone:T.size.stone, concrete:T.size.stone,
                planks:T.size.planks, tiles:T.size.tiles, wall:T.size.wall};
  // soft shade along the edges of every board (like a real eased edge): shaker frames and panels read again
  ['paint','wood','woodCarc','woodTop','melamine','stone','concrete','metal','blackMetal','darkMetal','matteBlack','blackGlass','enamel'].forEach(k => edgeShade(MATS[k]));
  return MATS;
}
/* fe = position on the face (mm from its corner) and the face size; darken the last 1-2 mm to the edge.
   Far away (several mm per pixel) the shade fades out, so the room view does not get outlines. */
function edgeShade(m){
  m.onBeforeCompile = sh => {
    sh.vertexShader = 'attribute vec4 fe;\nvarying vec4 vFe;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvFe = fe;');
    sh.fragmentShader = 'varying vec4 vFe;\n' + sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
      float ed = min(min(vFe.x, vFe.z - vFe.x), min(vFe.y, vFe.w - vFe.y));
      float px = max(fwidth(vFe.x), fwidth(vFe.y));
      float em = 1.0 - smoothstep(0.0, max(1.8, px * 1.2), ed);
      diffuseColor.rgb *= 1.0 - 0.38 * em * clamp(2.5 / max(px, 0.001), 0.0, 1.0);`);
  };
  m.customProgramCacheKey = () => 'edge';
}

class View3D {
  constructor(canvas){
    this.cv = canvas;
    let r;
    try { r = new THREE.WebGLRenderer({canvas, antialias:true, powerPreference:'high-performance'}); }
    catch(err){ throw new Error('WebGL is not available'); }
    this.r = r;
    r.toneMapping = THREE.NeutralToneMapping;   // keeps door colours true to the catalogue, softens highlights
    r.toneMappingExposure = 1.02;
    r.shadowMap.enabled = true; r.shadowMap.type = COARSE ? THREE.PCFShadowMap : THREE.VSMShadowMap;   // soft shadows (soft shade under wall units)
    r.shadowMap.autoUpdate = false; this.shadowDirty = true;   // shadows are worked out when the units change, not on every frame
    const sc = this.scene = new THREE.Scene();
    this.lines = new THREE.Scene();               // selection outlines, drawn on top after the picture
    this.camera = new THREE.PerspectiveCamera(45, 1, 50, 200000);
    // soft room light for reflections and fill (a neutral studio room)
    const pm = new THREE.PMREMGenerator(r);
    sc.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; pm.dispose();
    sc.environmentIntensity = 0.2;
    sc.add(new THREE.HemisphereLight(0xfffaf2, 0xa89a86, 0.15));
    const sun = this.sun = new THREE.DirectionalLight(0xfff1e0, 1.6);
    sun.castShadow = true; const ms = COARSE ? 1024 : 2048; sun.shadow.mapSize.set(ms, ms);
    sun.shadow.bias = -0.0005; sun.shadow.normalBias = 2.5; sun.shadow.radius = COARSE ? 3 : 14; sun.shadow.blurSamples = 10;
    sc.add(sun, sun.target);
    const fill = new THREE.DirectionalLight(0xf4f1ec, 0.45); fill.position.set(0.7, 0.45, 0.55); sc.add(fill);   // soft light from the right: sides are not black
    this.mats = materials();
    this.groups = {};
    this.cam = {yaw:-0.55, pitch:0.42, dist:7000, target:[2000, 900, 1500], fov:0.8};
    this.bg = [0.95, 0.94, 0.92];
    // ambient occlusion (soft dark in corners and gaps): computers only, drawn once the picture stops moving
    this.aoOn = !COARSE; this.comp = null;
    View3D.all.push(this);   // for testing in the browser console
  }
  _put(name, obj, sceneOf){
    const old = this.groups[name];
    if (old){ old.scene.remove(old.obj); old.obj.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.isLineSegments) o.material.dispose(); }); }
    sceneOf.add(obj);
    if (sceneOf == this.scene) this.shadowDirty = true;
    return this.groups[name] = {obj, scene:sceneOf};
  }
  /* boxes: {x0,x1,y0,y1,z0,z1,c,tag} ; visible: function(eye) -> bool (room shell: floor and walls) */
  setGroup(name, boxes, visible){
    const M = this.mats, by = {}, shell = !!visible;
    boxes.forEach(b => (by[kindOf(b, shell, name)] = by[kindOf(b, shell, name)] || []).push(b));
    const grp = new THREE.Group(); let total = 0;
    Object.entries(by).forEach(([k, list]) => {
      const mat = M[k], sz = M.scale[k] || 1000, avg = mat.map ? mat.map.userData.avg : 1, grain = k == 'wood' || k == 'woodCarc' || k == 'woodTop';
      const n = list.length * 36, P = new Float32Array(n*3), N = new Float32Array(n*3), C = new Float32Array(n*3), U = new Float32Array(n*2), F = new Float32Array(n*4); let o = 0, q = 0, r4 = 0;
      list.forEach(b => {
        const col = b.rgb ? lin(b.rgb, 1) : lin(hexRGB(b.c)), X = [b.x0,b.x1], Y = [b.y0,b.y1], Z = [b.z0,b.z1];
        for (let i = 0; i < 3; i++) col[i] /= avg;                       // the texture darkens a little: keep the catalogue colour on average
        const dims = [b.x1 - b.x0, b.y1 - b.y0, b.z1 - b.z0];
        // a different piece of the texture for every board, the same every time it is drawn
        const h = Math.abs(Math.sin(b.x0*12.9898 + b.y0*78.233 + b.z0*37.719) * 43758.5453), du = h % 1, dv = (h * 7.13) % 1;
        FACES.forEach(([nn, f]) => {
          const ax = nn[0] ? [2, 1] : nn[1] ? [0, 2] : [0, 1];            // the two axes of this face
          // grain along the longer side of the face (stiles up, rails across, tops along)
          const uv = grain && dims[ax[1]] > dims[ax[0]] ? [ax[1], ax[0]] : ax;
          [0,1,2,0,2,3].forEach(i => { const k3 = f[i], p = [X[k3[0]], Y[k3[1]], Z[k3[2]]];
            P[o] = p[0]; P[o+1] = p[1]; P[o+2] = p[2]; N.set(nn, o); C.set(col, o); o += 3;
            F[r4++] = k3[ax[0]] * dims[ax[0]]; F[r4++] = k3[ax[1]] * dims[ax[1]]; F[r4++] = dims[ax[0]]; F[r4++] = dims[ax[1]];
            U[q++] = p[uv[0]] / sz + (shell ? 0 : du); U[q++] = p[uv[1]] / sz + (shell ? 0 : dv); });
        });
      });
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3));
      g.setAttribute('color', new THREE.BufferAttribute(C, 3)); g.setAttribute('uv', new THREE.BufferAttribute(U, 2)); g.setAttribute('fe', new THREE.BufferAttribute(F, 4));
      g.computeBoundingBox(); g.computeBoundingSphere();
      const m = new THREE.Mesh(g, mat);
      m.receiveShadow = true; m.castShadow = !shell && k != 'glass';     // units cast shadows; floor and walls only receive them
      if (mat.transparent) m.renderOrder = 1;
      grp.add(m); total += n;
    });
    const gr = this._put(name, grp, this.scene); gr.visible = visible; gr.shell = shell; gr.n = total;
  }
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
  eye(){ const c = this.cam, cp = Math.cos(c.pitch);
    return [c.target[0] + c.dist*cp*Math.sin(c.yaw), c.target[1] + c.dist*Math.sin(c.pitch), c.target[2] + c.dist*cp*Math.cos(c.yaw)]; }
  /* size the canvas and point the camera */
  _sync(){
    const cv = this.cv, r = this.r, dpr = Math.min(COARSE ? 1.25 : 1.5, window.devicePixelRatio || 1), w = Math.max(1, cv.clientWidth), h = Math.max(1, cv.clientHeight);
    if (this._w != w || this._h != h || this._d != dpr){
      this._w = w; this._h = h; this._d = dpr;
      r.setPixelRatio(dpr); r.setSize(w, h, false);
      if (this.comp){ this.comp.setPixelRatio(dpr); this.comp.setSize(w, h); }
    }
    const cam = this.camera, e = this.eye();
    cam.fov = this.cam.fov * 180 / Math.PI; cam.aspect = w / h;
    // near / far follow the distance: sharper depth for the ambient occlusion
    cam.near = Math.max(20, this.cam.dist / 200); cam.far = this.cam.dist * 8 + 20000; cam.updateProjectionMatrix();
    cam.position.set(e[0], e[1], e[2]); cam.up.set(0, 1, 0); cam.lookAt(...this.cam.target); cam.updateMatrixWorld();
    return e;
  }
  matrix(){ this._sync(); return new THREE.Matrix4().multiplyMatrices(this.camera.projectionMatrix, this.camera.matrixWorldInverse).toArray(); }
  /* Fast picture on every call (turning, dragging). When nothing has moved for a moment,
     one finished picture: shadows brought up to date and, on computers, ambient occlusion. */
  render(){
    try { this._draw(false); }
    catch(err){ console.error(err); }
    clearTimeout(this._t);
    this._t = setTimeout(() => { if (this.cv.isConnected && this.cv.clientWidth) try { this._draw(true); } catch(err){ console.error(err); this.aoOn = false; } }, 250);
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
    const e = this._sync();
    Object.values(this.groups).forEach(g => { g.obj.visible = !!g.n && !(g.visible && !g.visible(e)); });
    // shadows: worked out again only when the units changed (and the first time)
    if (this.shadowDirty && (fine || !this._shadowOnce)){
      const box = new THREE.Box3();
      Object.values(this.groups).forEach(g => { if (g.scene == this.scene && g.n) g.obj.children.forEach(m => box.union(m.geometry.boundingBox)); });
      if (!box.isEmpty()){
        const c = box.getCenter(new THREE.Vector3()), R = Math.max(500, box.getSize(new THREE.Vector3()).length() / 2), sh = this.sun.shadow.camera;
        this.sun.target.position.copy(c); this.sun.position.copy(c).addScaledVector(SUN, R * 2);
        sh.left = sh.bottom = -R; sh.right = sh.top = R; sh.near = R * 0.5; sh.far = R * 3.5; sh.updateProjectionMatrix();
        this.sun.target.updateMatrixWorld(); this.sun.updateMatrixWorld();
      }
      this.r.shadowMap.needsUpdate = true; this.shadowDirty = false; this._shadowOnce = true;
    }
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
