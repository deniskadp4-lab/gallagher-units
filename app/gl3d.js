/* 3D renderer for boxes, built on Three.js (app/vendor/three, works offline).
   World units are mm; y is up. Same API as the old hand-made WebGL renderer:
   new GL3D.View3D(canvas), setGroup, setLines, cam {yaw, pitch, dist, target, fov}, render, ray.
   Loaded as a module; app.js is loaded with "defer" so it runs after this file. */
import * as THREE from './vendor/three/three.module.js';

function hexRGB(h){ h = h.replace('#',''); return [parseInt(h.slice(0,2),16)/255, parseInt(h.slice(2,4),16)/255, parseInt(h.slice(4,6),16)/255]; }

const FACES = [ // normal, 4 corners as (x,y,z) picks: 0 = min, 1 = max
  [[1,0,0],[[1,0,0],[1,1,0],[1,1,1],[1,0,1]]], [[-1,0,0],[[0,0,1],[0,1,1],[0,1,0],[0,0,0]]],
  [[0,1,0],[[0,1,0],[0,1,1],[1,1,1],[1,1,0]]], [[0,-1,0],[[0,0,0],[1,0,0],[1,0,1],[0,0,1]]],
  [[0,0,1],[[0,0,1],[1,0,1],[1,1,1],[0,1,1]]], [[0,0,-1],[[1,0,0],[0,0,0],[0,1,0],[1,1,0]]]];
const EDGES = [[0,0,0,1,0,0],[0,1,0,1,1,0],[0,0,1,1,0,1],[0,1,1,1,1,1],[0,0,0,0,1,0],[1,0,0,1,1,0],[0,0,1,0,1,1],[1,0,1,1,1,1],[0,0,0,0,0,1],[1,0,0,1,0,1],[0,1,0,0,1,1],[1,1,0,1,1,1]];
const SUN = new THREE.Vector3(-0.45, 0.85, 0.55).normalize();   // light from the front-left, above
const tmpC = new THREE.Color();
/* sRGB colour (hex or [r,g,b] 0..1) -> linear values for vertex colours */
function lin(rgb, k = 1){ tmpC.setRGB(rgb[0]*k, rgb[1]*k, rgb[2]*k, THREE.SRGBColorSpace); return [tmpC.r, tmpC.g, tmpC.b]; }

class View3D {
  constructor(canvas){
    this.cv = canvas;
    let r;
    try { r = new THREE.WebGLRenderer({canvas, antialias:true}); }
    catch(err){ throw new Error('WebGL is not available'); }
    this.r = r;
    r.toneMapping = THREE.NeutralToneMapping;   // keeps door colours true, softens highlights
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap;
    const sc = this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(45, 1, 50, 200000);
    sc.add(new THREE.HemisphereLight(0xffffff, 0xb5a892, 1.35));
    const sun = this.sun = new THREE.DirectionalLight(0xfff6ea, 1.55);
    sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 3; sun.shadow.radius = 3;
    sc.add(sun, sun.target);
    const fill = new THREE.DirectionalLight(0xe8eef8, 0.35); fill.position.set(0.6, 0.3, -0.4); sc.add(fill);
    this.solid = new THREE.MeshStandardMaterial({vertexColors:true, roughness:0.82, metalness:0, polygonOffset:true, polygonOffsetFactor:1, polygonOffsetUnits:2});
    this.groups = {};
    this.cam = {yaw:-0.55, pitch:0.42, dist:7000, target:[2000, 900, 1500], fov:0.8};
    this.bg = [0.95, 0.94, 0.92];
    View3D.all.push(this);   // for testing in the browser console
  }
  _put(name, obj){
    const old = this.groups[name];
    if (old){ this.scene.remove(old.obj); old.obj.geometry.dispose(); if (old.obj.material != this.solid) old.obj.material.dispose(); }
    this.scene.add(obj);
    return this.groups[name] = {obj};
  }
  /* boxes: {x0,x1,y0,y1,z0,z1,c} ; visible: function(eye) -> bool (room shell: floor and walls) */
  setGroup(name, boxes, visible){
    const n = boxes.length * 36, P = new Float32Array(n*3), N = new Float32Array(n*3), C = new Float32Array(n*3); let o = 0;
    boxes.forEach(b => {
      const col = lin(b.rgb || hexRGB(b.c)), X = [b.x0,b.x1], Y = [b.y0,b.y1], Z = [b.z0,b.z1];
      FACES.forEach(([nn, q]) => { [0,1,2,0,2,3].forEach(i => { const k = q[i];
        P[o] = X[k[0]]; P[o+1] = Y[k[1]]; P[o+2] = Z[k[2]]; N.set(nn, o); C.set(col, o); o += 3; }); });
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('color', new THREE.BufferAttribute(C, 3));
    g.computeBoundingBox(); g.computeBoundingSphere();
    const m = new THREE.Mesh(g, this.solid);
    m.receiveShadow = true; m.castShadow = !visible;   // units cast shadows; floor and walls only receive them
    const gr = this._put(name, m); gr.visible = visible; gr.shell = !!visible; gr.n = n;
  }
  /* outline boxes as lines. color null: each box gets a darker shade of its own colour; depth: hidden behind solids */
  setLines(name, boxes, color, depth){
    const P = [], C = [], one = color ? lin(hexRGB(color)) : null;
    boxes.forEach(b => { const X = [b.x0,b.x1], Y = [b.y0,b.y1], Z = [b.z0,b.z1], col = one || lin(hexRGB(b.c), .55);
      EDGES.forEach(e => { P.push(X[e[0]], Y[e[1]], Z[e[2]], X[e[3]], Y[e[4]], Z[e[5]]); C.push(...col, ...col); }); });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
    const l = new THREE.LineSegments(g, new THREE.LineBasicMaterial({vertexColors:true, toneMapped:false, depthTest:!!depth, depthWrite:!!depth}));
    l.renderOrder = depth ? 1 : 2;
    const gr = this._put(name, l); gr.visible = null; gr.n = P.length / 3;
  }
  eye(){ const c = this.cam, cp = Math.cos(c.pitch);
    return [c.target[0] + c.dist*cp*Math.sin(c.yaw), c.target[1] + c.dist*Math.sin(c.pitch), c.target[2] + c.dist*cp*Math.cos(c.yaw)]; }
  /* size the canvas and point the camera */
  _sync(){
    const cv = this.cv, r = this.r, dpr = Math.min(2, window.devicePixelRatio || 1), w = cv.clientWidth, h = cv.clientHeight;
    if (r.getPixelRatio() != dpr) r.setPixelRatio(dpr);
    const s = r.getSize(new THREE.Vector2());
    if (s.x != w || s.y != h) r.setSize(w, h, false);
    const cam = this.camera, e = this.eye();
    cam.fov = this.cam.fov * 180 / Math.PI; cam.aspect = w / Math.max(1, h); cam.updateProjectionMatrix();
    cam.position.set(e[0], e[1], e[2]); cam.up.set(0, 1, 0); cam.lookAt(...this.cam.target); cam.updateMatrixWorld();
    return e;
  }
  matrix(){ this._sync(); return new THREE.Matrix4().multiplyMatrices(this.camera.projectionMatrix, this.camera.matrixWorldInverse).toArray(); }
  render(){
    const e = this._sync(), box = new THREE.Box3();
    Object.values(this.groups).forEach(g => {
      g.obj.visible = !!g.n && !(g.visible && !g.visible(e));
      if (g.obj.visible && g.obj.isMesh) box.union(g.obj.geometry.boundingBox);
    });
    // fit the sun's shadow box around everything that is shown
    if (!box.isEmpty()){
      const c = box.getCenter(new THREE.Vector3()), R = Math.max(500, box.getSize(new THREE.Vector3()).length() / 2), sh = this.sun.shadow.camera;
      this.sun.target.position.copy(c); this.sun.position.copy(c).addScaledVector(SUN, R * 2);
      sh.left = sh.bottom = -R; sh.right = sh.top = R; sh.near = R * 0.5; sh.far = R * 3.5; sh.updateProjectionMatrix();
      this.sun.target.updateMatrixWorld(); this.sun.updateMatrixWorld();
    }
    this.scene.background = new THREE.Color().setRGB(...this.bg, THREE.SRGBColorSpace);
    this.r.render(this.scene, this.camera);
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
