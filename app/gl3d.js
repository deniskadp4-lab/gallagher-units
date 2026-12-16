/* Small WebGL renderer for boxes: no libraries, works offline.
   World units are mm; y is up. */
(function(){
const VS = `attribute vec3 p;attribute vec3 n;attribute vec3 c;uniform mat4 VP;varying vec3 vc;varying vec3 vn;varying float vy;
void main(){vc=c;vn=n;vy=p.y;gl_Position=VP*vec4(p,1.0);}`;
const FS = `precision mediump float;varying vec3 vc;varying vec3 vn;varying float vy;uniform float uFlat;
void main(){
 if(uFlat>0.5){gl_FragColor=vec4(vc,1.0);return;}
 vec3 n=normalize(vn);
 float l=0.50+0.42*max(dot(n,normalize(vec3(-0.45,0.85,0.55))),0.0)+0.16*max(dot(n,normalize(vec3(0.6,0.3,-0.4))),0.0)+0.08*n.y;
 float ao=mix(0.80,1.0,clamp(vy/350.0,0.0,1.0));
 if(n.y>0.9&&vy<1.0)ao=1.0;
 gl_FragColor=vec4(vc*l*ao,1.0);}`;

function hexRGB(h){ h = h.replace('#',''); return [parseInt(h.slice(0,2),16)/255, parseInt(h.slice(2,4),16)/255, parseInt(h.slice(4,6),16)/255]; }
function persp(f, a, n, fr){ const t = 1/Math.tan(f/2); return [t/a,0,0,0, 0,t,0,0, 0,0,(fr+n)/(n-fr),-1, 0,0,2*fr*n/(n-fr),0]; }
function sub(a,b){return[a[0]-b[0],a[1]-b[1],a[2]-b[2]]} function cross(a,b){return[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]}
function norm(a){const l=Math.hypot(a[0],a[1],a[2])||1;return[a[0]/l,a[1]/l,a[2]/l]} function dot(a,b){return a[0]*b[0]+a[1]*b[1]+a[2]*b[2]}
function lookAt(e, t, u){ const z = norm(sub(e,t)), x = norm(cross(u,z)), y = cross(z,x);
  return [x[0],y[0],z[0],0, x[1],y[1],z[1],0, x[2],y[2],z[2],0, -dot(x,e),-dot(y,e),-dot(z,e),1]; }
function mul(a,b){ const o = new Array(16); for (let i=0;i<4;i++) for (let j=0;j<4;j++){ let s=0; for (let k=0;k<4;k++) s += a[k*4+j]*b[i*4+k]; o[i*4+j]=s; } return o; }
function inv(m){ const o=new Array(16),[a00,a01,a02,a03,a10,a11,a12,a13,a20,a21,a22,a23,a30,a31,a32,a33]=m;
  const b00=a00*a11-a01*a10,b01=a00*a12-a02*a10,b02=a00*a13-a03*a10,b03=a01*a12-a02*a11,b04=a01*a13-a03*a11,b05=a02*a13-a03*a12,
        b06=a20*a31-a21*a30,b07=a20*a32-a22*a30,b08=a20*a33-a23*a30,b09=a21*a32-a22*a31,b10=a21*a33-a23*a31,b11=a22*a33-a23*a32;
  const d=1/(b00*b11-b01*b10+b02*b09+b03*b08-b04*b07+b05*b06);
  o[0]=(a11*b11-a12*b10+a13*b09)*d;o[1]=(a02*b10-a01*b11-a03*b09)*d;o[2]=(a31*b05-a32*b04+a33*b03)*d;o[3]=(a22*b04-a21*b05-a23*b03)*d;
  o[4]=(a12*b08-a10*b11-a13*b07)*d;o[5]=(a00*b11-a02*b08+a03*b07)*d;o[6]=(a32*b02-a30*b05-a33*b01)*d;o[7]=(a20*b05-a22*b02+a23*b01)*d;
  o[8]=(a10*b10-a11*b08+a13*b06)*d;o[9]=(a01*b08-a00*b10-a03*b06)*d;o[10]=(a30*b04-a31*b02+a33*b00)*d;o[11]=(a21*b02-a20*b04-a23*b00)*d;
  o[12]=(a11*b07-a10*b09-a12*b06)*d;o[13]=(a00*b09-a01*b07+a02*b06)*d;o[14]=(a31*b01-a30*b03-a32*b00)*d;o[15]=(a20*b03-a21*b01+a22*b00)*d; return o; }
function xf(m,v){ const x=v[0],y=v[1],z=v[2],w=m[3]*x+m[7]*y+m[11]*z+m[15]; return [(m[0]*x+m[4]*y+m[8]*z+m[12])/w,(m[1]*x+m[5]*y+m[9]*z+m[13])/w,(m[2]*x+m[6]*y+m[10]*z+m[14])/w]; }

const FACES = [ // normal, 4 corners as (x,y,z) picks: 0 = min, 1 = max
  [[1,0,0],[[1,0,0],[1,1,0],[1,1,1],[1,0,1]]], [[-1,0,0],[[0,0,1],[0,1,1],[0,1,0],[0,0,0]]],
  [[0,1,0],[[0,1,0],[0,1,1],[1,1,1],[1,1,0]]], [[0,-1,0],[[0,0,0],[1,0,0],[1,0,1],[0,0,1]]],
  [[0,0,1],[[0,0,1],[1,0,1],[1,1,1],[0,1,1]]], [[0,0,-1],[[1,0,0],[0,0,0],[0,1,0],[1,1,0]]]];

class View3D {
  constructor(canvas){
    this.cv = canvas;
    const gl = this.gl = canvas.getContext('webgl', {antialias:true, preserveDrawingBuffer:true});
    if (!gl) throw new Error('WebGL is not available');
    const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)); return o; };
    const pr = this.pr = gl.createProgram(); gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(pr);
    this.loc = {p:gl.getAttribLocation(pr,'p'), n:gl.getAttribLocation(pr,'n'), c:gl.getAttribLocation(pr,'c'), VP:gl.getUniformLocation(pr,'VP'), flat:gl.getUniformLocation(pr,'uFlat')};
    this.groups = {};
    this.cam = {yaw:-0.55, pitch:0.42, dist:7000, target:[2000, 900, 1500], fov:0.8};
    this.bg = [0.95, 0.94, 0.92];
  }
  /* boxes: {x0,x1,y0,y1,z0,z1,c} ; visible: function(eye) -> bool */
  setGroup(name, boxes, visible){
    const gl = this.gl, a = new Float32Array(boxes.length * 36 * 9); let o = 0;
    boxes.forEach(b => {
      const col = b.rgb || hexRGB(b.c), X = [b.x0,b.x1], Y = [b.y0,b.y1], Z = [b.z0,b.z1];
      FACES.forEach(([n, q]) => { [0,1,2,0,2,3].forEach(i => { const k = q[i]; a[o++]=X[k[0]]; a[o++]=Y[k[1]]; a[o++]=Z[k[2]]; a[o++]=n[0]; a[o++]=n[1]; a[o++]=n[2]; a[o++]=col[0]; a[o++]=col[1]; a[o++]=col[2]; }); });
    });
    const g = this.groups[name] || (this.groups[name] = {buf:gl.createBuffer()});
    gl.bindBuffer(gl.ARRAY_BUFFER, g.buf); gl.bufferData(gl.ARRAY_BUFFER, a, gl.STATIC_DRAW);
    g.n = boxes.length * 36; g.mode = gl.TRIANGLES; g.visible = visible; g.flat = 0;
  }
  /* outline boxes as lines */
  /* color null: each box gets a darker shade of its own colour; depth: hidden behind solids */
  setLines(name, boxes, color, depth){
    const gl = this.gl, v = [];
    boxes.forEach(b => { const P = (i,j,k) => [[b.x0,b.x1][i],[b.y0,b.y1][j],[b.z0,b.z1][k]];
      const col = color ? hexRGB(color) : hexRGB(b.c).map(x => x * .55);
      [[0,0,0,1,0,0],[0,1,0,1,1,0],[0,0,1,1,0,1],[0,1,1,1,1,1],[0,0,0,0,1,0],[1,0,0,1,1,0],[0,0,1,0,1,1],[1,0,1,1,1,1],[0,0,0,0,0,1],[1,0,0,1,0,1],[0,1,0,0,1,1],[1,1,0,1,1,1]]
        .forEach(e => { v.push(...P(e[0],e[1],e[2]),0,1,0,...col, ...P(e[3],e[4],e[5]),0,1,0,...col); }); });
    const g = this.groups[name] || (this.groups[name] = {buf:gl.createBuffer()});
    gl.bindBuffer(gl.ARRAY_BUFFER, g.buf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v), gl.STATIC_DRAW);
    g.n = v.length / 9; g.mode = gl.LINES; g.flat = 1; g.depth = !!depth; g.visible = null;
  }
  eye(){ const c = this.cam, cp = Math.cos(c.pitch);
    return [c.target[0] + c.dist*cp*Math.sin(c.yaw), c.target[1] + c.dist*Math.sin(c.pitch), c.target[2] + c.dist*cp*Math.cos(c.yaw)]; }
  matrix(){
    const cv = this.cv, w = cv.width, h = cv.height;
    return mul(persp(this.cam.fov, w/Math.max(1,h), 50, 200000), lookAt(this.eye(), this.cam.target, [0,1,0]));
  }
  render(){
    const gl = this.gl, cv = this.cv, dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = Math.round(cv.clientWidth * dpr), H = Math.round(cv.clientHeight * dpr);
    if (cv.width != W || cv.height != H){ cv.width = W; cv.height = H; }
    gl.viewport(0, 0, W, H); gl.clearColor(...this.bg, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    gl.useProgram(this.pr); this.VP = this.matrix(); gl.uniformMatrix4fv(this.loc.VP, false, this.VP);
    const e = this.eye();
    Object.values(this.groups).forEach(g => {
      if (!g.n || (g.visible && !g.visible(e))) return;
      gl.bindBuffer(gl.ARRAY_BUFFER, g.buf);
      [['p',0],['n',3],['c',6]].forEach(([k,off]) => { gl.enableVertexAttribArray(this.loc[k]); gl.vertexAttribPointer(this.loc[k], 3, gl.FLOAT, false, 36, off*4); });
      gl.uniform1f(this.loc.flat, g.flat);
      const over = g.flat && !g.depth;
      if (over) gl.disable(gl.DEPTH_TEST);
      // push solid faces back a little so edge lines drawn on them stay visible
      if (!g.flat){ gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1, 2); }
      gl.drawArrays(g.mode, 0, g.n);
      if (!g.flat) gl.disable(gl.POLYGON_OFFSET_FILL);
      if (over) gl.enable(gl.DEPTH_TEST);
    });
  }
  /* ray through a point of the canvas (client coords) */
  ray(cx, cy){
    const r = this.cv.getBoundingClientRect(), x = (cx - r.left)/r.width*2 - 1, y = 1 - (cy - r.top)/r.height*2;
    const iv = inv(this.matrix()), a = xf(iv, [x,y,-1]), b = xf(iv, [x,y,1]);
    return {o:a, d:norm(sub(b,a))};
  }
}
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

window.GL3D = {View3D, hitBox, hitPlaneY, hexRGB};
})();
