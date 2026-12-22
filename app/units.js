/* Unit geometry shared by the catalogue drawing, the room plan and the 3D view.
   Local unit coordinates (mm): x along the front, left to right as you face the unit;
   z from the back (0) to the front; y up from the bottom of the carcass.
   Front layouts are indicative (for the look only) - carcass sizes come from units-data.js. */
(function(){
const G = 2.5, DT = 18;
const COLORS = {
  door:    {sage:['Sage','#97a88c'], green:['Gallagher green','#0b3633'], navy:['Navy','#2e3d52'], graphite:['Graphite','#4b4e50'],
            ivory:['Ivory','#e8e1cf'], white:['White','#f1f0ec'], oak:['Oak','#b98a5a']},   // + Springhill colours below
  handle:  {brass:['Copper','#cc9575'], black:['Black','#1c1c1c'], chrome:['Chrome','#c4c8cc']},
  worktop: {quartzW:['White quartz','#ecebe6'], quartzG:['Grey quartz','#8d8f8c'], black:['Black granite','#2a2a2a'], oak:['Oak','#a8743f'], concrete:['Concrete','#b4b1aa']},
  carcass: {cambrian:['Cambrian Oak','#c9a77c'], robson:['Robson Oak','#b38657'], white:['White','#f2f1ed'], grey:['Light grey','#cfcfcb']},
  wall:    {cream:['Warm white','#efe9df'], grey:['Pale grey','#dcdcd8'], green:['Sage wall','#c9d1c2'], pink:['Plaster','#e6d3c6']},
  floor:   {oak:['Light oak','#cdb08a'], walnut:['Walnut','#7b5a3e'], tile:['Grey tile','#b9b8b3'], stone:['Limestone','#ddd4c4']}
};
Object.keys(COLORS.door).forEach(k => COLORS.door[k][2] = 'gallagher');
Object.assign(COLORS.door, window.DOOR_COLOURS || {});
// carcass: every MFC board from OSB Group too (Kronospan first: Grey Vintage Oak 5507 is the Gallagher default)
{ const M = window.MFC_DECORS || {}, cc = {};
  [['kronospan','Kronospan'], ['egger','Egger']].forEach(([g, b]) => (M[g] || []).forEach(([k, n, hex]) => cc[k] = [b + ' ' + n, hex]));
  COLORS.carcass = Object.assign(cc, COLORS.carcass); }
const RANGES = window.DOOR_RANGES || {shaker:{kind:'frame'}, slim:{kind:'frame'}, slab:{kind:'slab'}};
const STEEL = '#b9bcbf', BLACK = '#17191b', GLASS = '#5d6f70';

/* frame (rail) width of a front for the door range.
   Drawers (Denis): a low drawer (the 140 small-rail drawer) is solid, no frame round it;
   every other drawer has the same rail all round, the same on every drawer (not scaled by its height). */
const DRW_SOLID = 170, DRW_RAIL = 60;
function rw(S, h, w, k){
  const R = RANGES[S.style] || RANGES.shaker;
  if (R.kind == 'slab') return 0;
  if (R.rail){
    // catalogue ranges (Denis: "real, like in the catalogue"): the range's own rail on doors, lift doors and drawers;
    // only the low drawer (under 170) stays solid; the rail never eats the whole panel (at least 40 left)
    if (k == 'drw' && h < DRW_SOLID) return 0;
    return Math.max(0, Math.min(R.rail, (h - 40) / 2, (w - 40) / 2));
  }
  if (k == 'drw'){
    if (h < DRW_SOLID) return 0;
    return Math.min(DRW_RAIL, S.style == 'shaker' ? Math.min(72, w*.13) : S.style == 'slim' ? 28 : R.rail);
  }
  if (S.style == 'shaker') return Math.min(72, h*.2, w*.13);
  if (S.style == 'slim') return Math.max(22, Math.min(34, h*.13));
  return Math.min(R.rail, h*.25, w*.2);
}
/* the geometry a unit is built like (Gola units are built like the normal ones, with the Gola channel) */
const kindOf = u => (UNITS[u.t] || {}).as || u.t;

/* drawer unit front layouts, top → bottom, from the Springhill kitchen grids (standard front heights).
   'd' = a door. Gola layouts from the Springhill Gola grid (755 base). */
const DRAWER_SETS = {
  720: [['140+283+283', '1 small + 2 deep'], ['355+355', '2 deep'], ['175+175+355', '2 small + 1 deep'], ['175+175+175+175', '4 small'], ['140+571d', '1 drawer + door']],
  360: [['355', '1 drawer']],
  755: [['340+340', '2 deep'], ['168+168+340', '2 small + 1 deep']]
};
const drawerSets = u => DRAWER_SETS[u.H] || [];
function drawerSet(u){ const L = drawerSets(u); return L.find(o => o[0] == u.dl) || L[0] || null; }
const setItems = key => key.split('+').map(s => ({h:parseFloat(s), k:/d$/.test(s) ? 'door' : 'drw'}));
function drawerSetLabel(o){ return o[1] + ' — ' + setItems(o[0]).map(f => f.h + (f.k == 'door' ? ' door' : '')).join(' / '); }
/* Gola profile colour follows the handle colour */
const GOLA_C = {brass:['Brass','#b39062'], black:['Graphite','#3d4042'], chrome:['Aluminium','#b5b9bc']};
const GOLA_TOP = 40;            // Springhill Gola grid: 715 fronts under the channel of a 755 base unit
/* Gola base (Denis, photos): the gables are notched at the front for the profiles, 27 deep:
   57 high at the top (L profile), 75 high for the middle channel (C profile) */
const GOLA_ND = 27, GOLA_NTOP = 57, GOLA_NMID = 75;
/* the notches of a Gola base unit, [y0, y1] from the floor of the carcass */
function golaNotches(u){
  if ((UNITS[u.t] || {}).gola != 'h') return [];
  return golaFronts(u).filter(f => f.notch).map(f => f.notch);
}
/* split [0, H] at the notches: pieces [y0, y1, notched] */
function golaCuts(H, ns){
  const out = []; let y = 0;
  ns.slice().sort((a, b) => a[0] - b[0]).forEach(([a, b]) => { if (a > y) out.push([y, a, false]); out.push([Math.max(a, y), Math.min(b, H), true]); y = b; });
  if (y < H) out.push([y, H, false]);
  return out;
}
const golaColour = S => (GOLA_C[S.handle] || GOLA_C.chrome)[1];
/* top of the oven in an oven base: under the Gola channel, else at the carcass top */
const RET_GAP = 40;   // blind corner: the return of the L filler stands 40 mm from the door (Denis)
const ovenTop = u => (UNITS[u.t] || {}).gola ? u.H - GOLA_TOP : u.H;
/* oven base (not Gola): the oven sits low, 6 mm above the 110 blind panel (Denis: 5-7 mm) */
const BLIND = 110, BLIND_GAP = 6;
const ovenBot = u => (UNITS[u.t] || {}).gola ? ovenTop(u) - Math.min(585, u.H - G - 100) : BLIND + BLIND_GAP;
/* which door zone a unit belongs to: '' base, 'W' wall (and units on the worktop), 'T' tall */
function zoneOf(u){ const L = (UNITS[u.t] || {}).layer; return L == 'wall' || L == 'counter' ? 'W' : L == 'tall' ? 'T' : ''; }
/* the finish one unit is drawn with: its own door range / colour, else its zone's, else the base units' */
function finishOf(u, S){
  const z = zoneOf(u);
  let style = u.style || (z && S['style' + z]) || S.style, door = u.door || (z && S['door' + z]) || S.door;
  if (!RANGES[style]) style = 'shaker';
  if (!COLORS.door[door]) door = 'sage';
  return Object.assign({}, S, {style, door});
}

/* n fronts across [x0,x1], G between them */
function across(x0, x1, y, h, k, hp, n){
  const fw = (x1 - x0 - G*(n-1)) / n, out = [];
  for (let i=0;i<n;i++){
    // handles on the meeting edges of each pair (4 doors = two pairs)
    const side = n==1 ? 'R' : n % 2 == 0 ? (i % 2 == 0 ? 'R' : 'L') : (i < n/2 ? 'R' : 'L');
    out.push({x:x0 + i*(fw+G), y, w:fw, h, k, hp, side});
  }
  return out;
}
const nDoors = W => W > 600 ? 2 : 1;
/* top box doors (Denis; Springhill 2027 top box units): a low top box has ONE lift-up door (D40 lift-stay)
   across the whole width (lift-up 288 / 360 / 455: door 283 / 355 / 450, 300–1200 wide); a taller one
   has hinged doors: 1 door up to 650 wide, 2 doors above (top box 455 1 door 400–650, 2 doors 800–1200). */
const TB_LIFT_MAX = 455;
const topBoxDoor = u => u.H > TB_LIFT_MAX ? 'hinged' : u.tb == 'hinged' ? 'hinged' : 'lift';
/* L corner units: door on each leg. 900 - 570 - 34 = 296 (Denis's rule for a 900 × 900 corner). */
/* L corner units: the Gallagher Corner Unit Calculator (Denis's own tool, "Gallagher Corner Units.html").
   P = carcass depth (incl. void). Door A runs along the first leg, door B along the second leg.
   No gutter: the door on top runs to the corner (its edge clears the CNC bit radius in the inside corner
   by ca), the other door closes against its face: gf + door thickness + gap.
   Wood gutter: an L of door material (t thick, gw face each way) fixed to the end of the door on top;
   both doors are then the same: leg - P - (gf + t + gw + gc) - e. 900 x 900 x 560 -> two 296 doors.
   Door height = unit height - top gap - bottom gap. */
const CV = {t:18, b:18, e:2, gc:3, gf:1, gt:2, gb:2, bit:16, gw:20};
const CORNER_L = {cornerBase:1, cornerWall:1, cornerLarder:1};
function clearA(){ const gf = Math.max(1, CV.gf), rr = CV.bit/2; return rr > gf ? Math.max(gf, rr - Math.sqrt(rr*rr - (rr - gf)**2)) : gf; }
const rd = x => Math.round(x*10)/10;
/* the offsets of both doors from the carcass face of the other leg */
function cornerOff(u){
  const ov = u.over == 'B', wood = (u.gut || 'wood') == 'wood', cA = clearA(), cBut = CV.gf + CV.t + CV.gc, cW = CV.gf + CV.t + CV.gw + CV.gc;
  return {ov, wood, cA, cBut, cW, A: wood ? cW : ov ? cBut : cA, B: wood ? cW : ov ? cA : cBut};
}
function cornerCalc(u){
  const P = u.D, A = u.W, B = u.W2 || u.W, o = cornerOff(u), {t, e, gc, gf, gt, gb, gw, b} = CV, rr = CV.bit/2;
  const DA = rd(A - P - o.A - e), DB = rd(B - P - o.B - e), Dh = rd(u.H - gt - gb), run = o.ov ? 'B' : 'A', but = o.ov ? 'A' : 'B';
  const vd = (UNITS[u.t] || {}).rvoid || 0, inD = P - vd - b, work = [];
  if (o.wood){
    work.push(`Door A = ${A} − ${P} (depth) − ${gf} − ${t} − ${gw} (wood gutter) − ${gc} (gap) − ${e} = ${DA}`,
      `Door B = ${B} − ${P} − ${gf} − ${t} − ${gw} − ${gc} − ${e} = ${DB}`);
  } else {
    if (rr > gf) work.push(`Inside corner radius R${rr} (${CV.bit} mm bit): at the door line (${gf} mm off the carcass) the radius sticks out ${rd(o.cA)} mm, so door ${run} starts ${rd(o.cA)} mm from the other carcass face instead of ${gf}`);
    const sR = run == 'A' ? A : B, sB = run == 'A' ? B : A, dR = run == 'A' ? DA : DB, dB = run == 'A' ? DB : DA;
    work.push(`Door ${run} = ${sR} − ${P} (depth) − ${rd(o.cA)} (radius clearance) − ${e} = ${dR}`,
      `Door ${but} = ${sB} − ${P} − ${gf} − ${t} (door ${run}) − ${gc} (corner) − ${e} = ${dB}`);
  }
  work.push(`Door height = ${u.H} − ${gt} − ${gb} = ${Dh}`);
  work.push(vd ? `Shelf depth (bottom/top) = ${P} − ${vd} (void) − ${b} (back) = ${inD}; gables stay ${P}` : `Shelf depth (bottom/top) = ${P} − ${b} (back) = ${inD}`);
  work.push(`Shelves sit inside the gables: shelf length A = ${A - b} − ${vd + b} = ${A - b - vd - b}, gables full height ${u.H}`);
  work.push(o.wood ? `Wood gutter: an L of door material (${t} thick, ${gw} face each way) fixed to the end of door ${run}; both doors are the same size with a ${gc} mm gap to the gutter. Ease the gutter's back corner: the R${rr} radius is behind it.`
                   : `Door ${run} runs to the corner (on top); door ${but} closes against its face with the ${gc} mm gap.`);
  const hg = u.hinge || 180;
  work.push(`Hinges: ${hg == 180 ? '180° (crocodile)' : hg + '°'}.`);
  return {DA, DB, Dh, run, wood:o.wood, inD, work};
}
/* corner units have one handle: 'L' = left door (leg B), 'R' = right door (leg A); default the door on top */
const cornerHandle = u => u.hd == 'L' || u.hd == 'R' ? u.hd : (u.over == 'B' ? 'L' : 'R');
/* corner doors open to the hinge angle (110 / 155 / 180), turning on the outer gable: rotation about a vertical axis */
function hingeRot(face, u){
  // pivot just in front of the door face (like a crocodile hinge): at 180° the door lies flat in front of the next door
  const a = (face == 'B' ? (u.W2 || u.W) : u.W) - CV.e, D = u.D + DT + 1, ang = (u.hinge || 180) * Math.PI / 180;
  return face == 'B' ? {px:D, pz:a, a:ang} : {px:a, pz:D, a:-ang};
}
/* the leg width that gives this door (type a door, the unit follows) */
function cornerLeg(u, leg, door){ const o = cornerOff(u); return door + u.D + (leg == 'A' ? o.A : o.B) + CV.e; }
/* tall display: chosen number of doors, or by width */
/* bifold: each door 297–597 wide (Springhill top bi-fold pantry: a pair is 600–1200 wide). Door counts that fit a width: */
const BIFOLD_LEAF = [296, 598];
const leafW = (W, n) => (W - 4 - G * (n - 1)) / n;
const bifoldDoors = W => [2, 3, 4].filter(n => leafW(W, n) >= BIFOLD_LEAF[0] && leafW(W, n) <= BIFOLD_LEAF[1]);
const displayDoors = u => { if (u.t != 'tallDisplay' && kindOf(u) != 'tallDisplay') return u.nd || (u.W <= 600 ? 1 : u.W <= 1000 ? 2 : 4);
  const ok = bifoldDoors(u.W); return ok.includes(u.nd) ? u.nd : ok.includes(4) ? 4 : ok[0] || 2; };

/* Fronts of a unit, as rectangles on its front face(s). face 'A' = the main front,
   face 'B' = the second leg of an L-shaped corner unit (its x runs along local z). */
/* drawer unit: the chosen layout. Bottom front flush, always 5 mm at the top (Denis); what is left over
   is shared equally between the fronts (720: 140+283+283 → 4.5 between, 355+355 → 5, 140+571 door → 4). */
function drawerFronts(u){
  const o = drawerSet(u), W = u.W, out = [];
  if (!o) return out;
  const it = setItems(o[0]), sum = it.reduce((s, f) => s + f.h, 0);
  const gap = it.length > 1 ? Math.max(G, (u.H - 2*G - sum) / (it.length - 1)) : G;
  let y = 0;
  [...it].reverse().forEach(f => { out.push(...across(2, W-2, y, f.h, f.k, f.k == 'door' ? 'top' : 'rail', f.k == 'door' ? nDoors(W) : 1)); y += f.h + gap; });
  return out;
}
/* Gola (handleless): no handles. Base: fronts up to 40 under the top (the channel), a lower drawer
   flush at the bottom with the middle channel above it. Wall: Gola Wall profile under the unit.
   Tall: Gola vertical profile on the opening side. */
function golaFronts(u){
  const {W, H} = u, g = UNITS[u.t].gola, k = kindOf(u), out = [], T = H - GOLA_TOP;
  const put = list => list.forEach(f => out.push(Object.assign(f, {face:'A', hp:'none'})));
  const ch = (x, y, w, h, c0, c1) => out.push({x, y, w, h, k:'gola', hp:'none', face:'A', c0, c1});
  /* the profile in its notch (face coordinates: c = 0 is the carcass front, the notch is c −27..0), 2 mm aluminium */
  const prof = (y0, y1, top) => {
    const n = {x:0, y:y0, w:W, h:y1 - y0, k:'gola', hp:'none', face:'A', c0:-GOLA_ND, c1:-GOLA_ND + 2, notch:[y0, y1]};
    out.push(n);                                                   // back web
    ch(0, y0, W, 2, -GOLA_ND, 0); ch(0, y0, W, 10, -2, 0);         // bottom flange with its front lip
    if (!top){ ch(0, y1 - 2, W, 2, -GOLA_ND, 0); ch(0, y1 - 10, W, 10, -2, 0); }   // C profile: the top flange too
  };
  if (g == 'h'){
    prof(H - GOLA_NTOP, H, true);
    if (k == 'drawer'){
      const o = drawerSet(u), it = o ? setItems(o[0]) : [{h:T, k:'drw'}];
      const lo = it[it.length - 1]; put(across(2, W-2, 0, lo.h, lo.k, 'none', 1));
      let c = T;
      it.slice(0, -1).forEach(f => { put(across(2, W-2, c - f.h, f.h, f.k, 'none', 1)); c -= f.h + G; });
      if (it.length > 1 && c + G - lo.h > 10){ const m = (lo.h + c + G) / 2; prof(m - GOLA_NMID/2, m + GOLA_NMID/2, false); }
    } else if (k == 'ovenBase'){
      out.push(...across(2, W-2, T - 585, 585, 'oven', 'none', 1).map(f => Object.assign(f, {face:'A'})));
      out.push({x:2, y:0, w:W-4, h:110, k:'filler', hp:'none', face:'A', blind:1});
    } else put(across(2, W-2, 0, T, 'door', 'none', nDoors(W)));
  } else if (g == 'w'){
    put(across(2, W-2, G, H - 2*G, 'door', 'none', nDoors(W)));
    ch(0, -20, W, 20, -27, 0);                           // Gola Wall profile (19.6 × 27) under the unit
  } else {
    const fr = doorsOf(u) ? tallDoorFronts(u) : across(2, W-2, 0, H - G, 'door', 'none', 1);
    const R = u.hand == 'R';                            // hinges on the right: the profile is on the left
    fr.forEach(f => { f.w = Math.max(50, f.w - 30); if (R) f.x += 30; });
    put(fr); ch(R ? 0 : W - 32, 0, 32, H, -2, 1);
  }
  return out;
}

/* single doors (one door across the unit): hinge side chosen in the room planner (Denis).
   u.hand 'L' = hinges on the left (handle right, the default), 'R' = hinges on the right. */
const NO_HAND = {blindCorner:1, blindWall:1, amFridge:1, tallDisplay:1};
function singleDoors(u, list){
  if (CORNER_L[u.t] || NO_HAND[kindOf(u)] || NO_HAND[u.t]) return [];
  return list.filter(f => (f.k == 'door' || f.k == 'glass') && !f.fold && !f.gut && f.face == 'A' && f.w >= u.W - ((UNITS[u.t] || {}).gola == 'v' ? 36 : 6));   // Gola tall: the door is 30 narrower (profile)
}
function handed(u, list){
  if (u.hand == 'L' || u.hand == 'R') singleDoors(u, list).forEach(f => { f.side = u.hand == 'R' ? 'L' : 'R'; });
  return list;
}
/* blind corner (base / wall): the sizes across the front, left to right. The unit width is free (Denis):
   the door, the panel next to it and the return stay, the blank panel behind the other run takes up the rest. */
function blindParts(u){
  const d = UNITS[u.t] || UNITS.blindCorner, W = u.W, dw = Math.min(u.W2 ?? d.w2[2], W - 4);
  const pn = Math.max(0, u.pnl ?? d.pnl[2]), fl = Math.max(0, u.fil ?? d.fil[2]);
  const px = Math.max(2, W - 2 - dw - G - pn), blank = Math.max(0, px - G - 2);
  return {door:dw, pnl:pn, fil:fl, blank:Math.round(blank * 10) / 10, minW:Math.ceil(dw + pn + 2*G + 4 + 50)};
}
const hasSingleDoor = u => singleDoors(u, fronts(u)).length > 0;
function fronts(u){ return handed(u, fronts0(u)); }
function fronts0(u){
  const {W, H, D} = u, t = kindOf(u), W2 = u.W2 || W, top = H - 2*G, out = [];   // fronts: bottom flush, 5 mm gap at the top (Denis): 720 → 715, 575 → 570, 900 → 895
  if ((UNITS[u.t] || {}).gola) return golaFronts(u);
  const add = (list, face='A') => list.forEach(f => out.push(Object.assign(f, {face})));
  switch (t){
    case 'base': case 'sink':
      add(across(2, W-2, 0, top, 'door', 'top', nDoors(W))); break;
    case 'drawer': case 'hob':
      add(drawerFronts(u)); break;
    case 'binUnit':                     // one full-height pull-out front
      add(across(2, W-2, 0, top, 'drw', 'rail', 1)); break;
    case 'ovenBase': {
      const ov = Math.min(585, top - 100), ob = ovenBot(u);
      add(across(2, W-2, ob, ov, 'oven', 'none', 1));
      add([{x:2, y:0, w:W-4, h:BLIND, k:'filler', hp:'none', blind:1}]); break; }   // 110 blind panel under the oven (Denis): no handle, not a drawer
    case 'wall': case 'shallowWall':
      add(across(2, W-2, G, top, 'door', 'bottom', nDoors(W))); break;   // wall units: door in the middle, 2.5 top and bottom (Denis)
    case 'topBox':
      if (topBoxDoor(u) == 'lift') add(across(2, W-2, G, top, 'lift', 'lift', 1));            // one D40 lift-up door across the unit
      else add(across(2, W-2, G, top, 'door', 'bottom', W > 650 ? 2 : 1)); break;
    case 'amFridge': {
      // free-standing fridge freezer: freezer door left, fridge door right, steel
      const lw = Math.round((W - 4 - G) * .42);
      add([{x:2, y:0, w:lw, h:H - 2, k:'amdoor', hp:'none', side:'R'}]);
      add([{x:2 + lw + G, y:0, w:W - 4 - lw - G, h:H - 2, k:'amdoor', hp:'none', side:'L'}]); break; }
    case 'tallLarder': case 'tallFridge': if (doorsOf(u)){ add(tallDoorFronts(u)); break; }
    // falls through to the indicative split when no door layout fits
    if (t == 'tallFridge' && ffOf(u) == '1'){ add(across(2, W-2, 0, top, 'door', 'mid', 1)); break; }
    if (t == 'tallFridge'){
      const lo = (top - G)/2;
      add(across(2, W-2, 0, lo, 'door', 'top', 1));
      add(across(2, W-2, lo+G, top-lo-G, 'door', 'bottom', 1)); break; }
    {
      const lo = Math.round((top - G)*.6);
      add(across(2, W-2, 0, lo, 'door', 'top', nDoors(W)));
      add(across(2, W-2, lo+G, top-lo-G, 'door', 'bottom', nDoors(W))); break; }
    case 'tallOven': {
      const o = ovenOf(u);
      if (o){ add(ovenFronts(o, u)); break; }
      add(across(2, W-2, 0, 283, 'drw', 'rail', 1));
      add(across(2, W-2, 283+G, 283, 'drw', 'rail', 1));
      const oy = 2*283 + 2*G + 15;
      add(across(2, W-2, oy, 585, 'oven', 'none', 1));
      const ty = oy + 585 + 12.5;
      if (top - ty > 100) add(across(2, W-2, ty, top - ty, 'door', 'bottom', nDoors(W)));
      break; }
    case 'tallDisplay':
    {
      const n = displayDoors(u), k = u.gl === 0 ? 'door' : 'glass', fr = across(2, W-2, 0, top, k, 'mid', n);
      if (n == 2){
        // a pair folding to one side (Springhill left / right hand section); handle on the folding edge of the second door
        const fw = fr[0].w, R = u.fs == 'R';
        if (R){ fr[1].fold = {hx:W-2, dir:-1, i:0, fw}; fr[1].hp = 'none'; fr[0].fold = {hx:W-2, dir:-1, i:1, fw}; fr[0].side = 'R'; }
        else { fr[0].fold = {hx:2, dir:1, i:0, fw}; fr[0].hp = 'none'; fr[1].fold = {hx:2, dir:1, i:1, fw}; fr[1].side = 'L'; }
      }
      if (n >= 3){
        /* bifold: the doors fold like an accordion. 4 doors: two fold to the left, two to the right;
           3 doors: two fold to the left, one swings to the right. The handle is on the folding edge of the
           second leaf (where it joins the first), to pull the pair open and shut (Denis). */
        const fw = fr[0].w;
        fr[0].fold = {hx:2, dir:1, i:0, fw}; fr[0].hp = 'none';
        fr[1].fold = {hx:2, dir:1, i:1, fw}; fr[1].side = 'L';
        if (n == 4){
          fr[3].fold = {hx:W-2, dir:-1, i:0, fw}; fr[3].hp = 'none';
          fr[2].fold = {hx:W-2, dir:-1, i:1, fw}; fr[2].side = 'R';
        } else fr[2].side = 'L';
      }
      add(fr); break; }
    case 'blindCorner': case 'blindWall': {
      // custom unit (Denis): any width; the door, the 140 panel and the return stay, the blank panel takes the rest (blindParts)
      /* [blind part][panel 140][door] + an L filler: the return (35-40) stands at 90° on the
         panel, about 40 mm from the door (Denis), in the front line of the other run. The first
         unit of that run butts against it, so its door and handle clear the blind door. */
      const dw = Math.min(W2, W - 4), d = UNITS[t] || UNITS.blindCorner, hpos = t == 'blindWall' ? 'bottom' : 'top', y = t == 'blindWall' ? G : 0;   // wall unit: 2.5 top and bottom, as every wall unit (Denis)
      const pn = Math.max(0, u.pnl ?? d.pnl[2]), fl = Math.max(0, u.fil ?? d.fil[2]);
      const px = Math.max(2, W - 2 - dw - G - pn);
      add([{x:2, y, w:Math.max(0, px - G - 2), h:top, k:'blank', hp:'none'}]);
      if (pn > 0) add([{x:px, y, w:pn, h:top, k:'filler', hp:'none'}]);
      if (fl > 0) add([{x:Math.max(px, W - 2 - dw - RET_GAP - DT), y, w:DT, h:top, k:'ret', depth:fl, hp:'none'}]);
      add([{x:W - 2 - dw, y, w:dw, h:top, k:'door', hp:hpos, side:'R'}]); break; }   // hinged on the inner side (next to the panel), handle on the outer end (Denis)
    case 'cornerBase': case 'cornerWall': case 'cornerLarder': {
      // doors from the Corner Unit Calculator: hinged on the outer gables, they meet at the corner
      // one handle only (Denis): on the left door (leg B) or the right door (leg A); that door opens first
      const hp = t == 'cornerBase' ? 'top' : t == 'cornerWall' ? 'bottom' : 'mid', c = cornerCalc(u), y = CV.gb, hd = cornerHandle(u);
      add([{x:W - CV.e - c.DA, y, w:c.DA, h:c.Dh, k:'door', hp:hd == 'R' ? hp : 'none', side:'L'}], 'A');
      add([{x:W2 - CV.e - c.DB, y, w:c.DB, h:c.Dh, k:'door', hp:hd == 'L' ? hp : 'none', side:'L'}], 'B');
      if (c.wood){
        // L of door material on the end of the door on top: a face in its line + a return in the other door's line
        const f = c.run;
        add([{x:D, y, w:CV.t + CV.gw, h:c.Dh, k:'filler', hp:'none', gut:1}], f);
        add([{x:D, y, w:DT, h:c.Dh, k:'ret', depth:CV.gw, hp:'none', gut:1}], f);
      }
      break; }
  }
  return out;
}

/* ---------- tall larder / fridge: door heights from the suppliers' standard sizes ---------- */
/* fridge housing (Denis): standard integrated appliances only: fridge freezer 70/30, 50/50, or a single
   fridge / freezer (one appliance door). Door sets from one supplier's standard sizes (FRIDGE_DOORS,
   tools/export_oven_data.py): freezer door 715 (70/30) or 895 / 900 (50/50), fridge door above it
   past the appliance top, an optional small door on top. */
const FF_SPLIT = {70: .32, 50: .5};
const FF_TYPES = [['70', '70/30'], ['50', '50/50'], ['1', 'Single fridge or freezer']];
const ffOf = u => FF_TYPES.some(([k]) => k == String(u.ff)) ? String(u.ff) : '70';
function ffLine(k){ return FF_SPLIT[k] ? 18 + Math.round(1772 * FF_SPLIT[k]) : null; }   // freezer line, y from the carcass bottom
function doorOptions(u){
  const max = UNITS[u.t].doorSel || 3;
  if (UNITS[u.t].ff) return (window.FRIDGE_DOORS || []).filter(o => o.H == u.H && o.ff == ffOf(u));
  return (window.TALL_DOORS || []).filter(o => o.H == u.H && o.d.length <= max);
}
const doorKey = o => o.d.join('+');
function doorsOf(u){
  const L = doorOptions(u); if (!L.length) return null;
  return L.find(o => doorKey(o) == u.doors) || L[0];
}
function doorLabel(o){
  return o.d.join(' + ') + ' — ' + o.sup + (o.x ? ` (${o.x} more gap at the top)` : '');
}
/* top door down 2.5 (+ what is left over), 2.5 between, bottom door flush */
function tallDoorFronts(u){
  const o = doorsOf(u), n = o.d.length, out = [], pairs = kindOf(u) == 'tallLarder' ? nDoors(u.W) : 1;
  let c = u.H - G - o.x;
  o.d.forEach((h, i) => {
    const hp = n == 1 ? 'mid' : i == 0 ? 'bottom' : 'top';
    out.push(...across(2, u.W - 2, c - h, h, 'door', hp, pairs)); c -= h + G;
  });
  return out;
}

/* ---------- oven housings: the layouts of the Oven tall units section ---------- */
function ovenKind(o){
  const ov = o.ov.k == 'dbl' ? 'Double oven 880' : o.ov.k == 'wd' ? 'Single oven 585 + warming drawer 140' : 'Single oven 585';
  const m = !o.mic ? '' : o.mic.k == 'open' ? ` + built-in micro ${o.mic.h}` : o.mic.k == 'space' ? ` + open niche ${o.mic.h}` : ' + micro behind a door';
  return ov + m;
}
function ovenLabel(o){
  return `${o.id} — top ${o.top.map(f => f[0]).join('+')} · bottom ${o.bot.map(f => f[0]).join('+')}` + (o.fil ? ` · filler ${o.fil.h}` : '') + (o.src == 'new' ? ` · new option (${o.nw})` : '');
}
function ovenOf(u){
  const L = (window.OVEN_UNITS || []).filter(o => o.H == u.H); if (!L.length) return null;
  const id = (window.OVEN_SAME || {})[u.oven] || u.oven;
  return L.find(o => o.id == id) || (u.ovenKind && L.find(o => ovenKind(o) == u.ovenKind)) || L.find(o => o.id == 'Dan_3A') || L[0];
}
/* same layout rules as the Oven tall units drawing: top fronts down from the carcass top
   (2.5 gap), bottom fronts up from the bottom (flush), oven aperture from the bottom mark,
   built-in micro from the top mark, filler between the lower fronts and the oven */
function ovenFronts(o, u){
  const {W, H} = u, out = [];
  const fr = (t, y, h, pos) => {
    const k = (t == 'drw' || t == 'pot') ? 'drw' : (t == 'd40' || t == 'lift') ? 'lift' : 'door';
    const hp = k == 'drw' ? 'rail' : k == 'lift' ? 'lift' : (pos == 'up' ? 'bottom' : 'top');
    out.push(...across(2, W-2, y, h, k, hp, k == 'door' ? nDoors(W) : 1));
  };
  let c = H - G;
  o.top.forEach(([h, t]) => { fr(t, c - h, h, 'up'); c -= h + G; });
  const upBot = c + G;
  c = 0;
  [...o.bot].reverse().forEach(([h, t]) => { fr(t, c, h, 'down'); c += h + G; });
  const loTop = c - G, oB = o.bm, oT = o.bm + o.ov.h;
  out.push({x:2, y:oB, w:W-4, h:o.ov.h, k:'app', sub:o.ov.k == 'dbl' ? 'dbl' : o.ov.k == 'wd' ? 'wd' : 'sgl', hp:'none'});
  if (o.mic && (o.mic.k == 'open' || o.mic.k == 'space')){ const t = H - o.tm; out.push({x:2, y:t - o.mic.h, w:W-4, h:o.mic.h, k:'app', sub:o.mic.k == 'space' ? 'niche' : 'micro', hp:'none'}); }
  if (o.fil){ let t, b; if (o.fil.at == 'below'){ t = oB; b = loTop + G; } else { b = oT; t = upBot - G; } if (t - b > 0) out.push({x:2, y:b, w:W-4, h:t - b, k:'filler', hp:'none'}); }
  return out;
}
/* appliance faces as flat rectangles: a along the face, b up; z0..z1 out of the carcass front */
function appRects(sub, x, y, w, h){
  const r = [], R = (a0, b0, a1, b1, c, z0, z1, tag) => r.push({a0, b0, a1, b1, c, z0, z1, tag:tag || 'front'});
  const oven1 = (b0, hh) => {
    R(x, b0, x+w, b0+hh, '#202224', 0, DT);
    R(x+14, b0+hh-80, x+w-14, b0+hh-8, STEEL, DT, DT+2);
    R(x+40, b0+30, x+w-40, b0+hh-110, GLASS, DT, DT+1);
    R(x+60, b0+hh-125, x+w-60, b0+hh-110, STEEL, DT+1, DT+26, 'handle');
  };
  switch (sub){
    case 'sgl': oven1(y, h); break;
    case 'wd': oven1(y + h - 585, 585); R(x, y, x+w, y+h-585-2, '#202224', 0, DT); R(x+120, y+(h-585)/2-7, x+w-120, y+(h-585)/2+7, STEEL, DT, DT+22, 'handle'); break;
    case 'dbl': {
      R(x, y, x+w, y+h, '#202224', 0, DT); R(x+14, y+h-78, x+w-14, y+h-8, STEEL, DT, DT+2);
      const up = h*.36, u0 = y + h - 86 - up;
      R(x+40, u0+20, x+w-40, u0+up-50, GLASS, DT, DT+1); R(x+60, u0+up-40, x+w-60, u0+up-26, STEEL, DT+1, DT+26, 'handle');
      R(x+10, u0-4, x+w-10, u0-1, '#0c0d0e', DT, DT+1);
      R(x+40, y+30, x+w-40, u0-70, GLASS, DT, DT+1); R(x+60, u0-56, x+w-60, u0-42, STEEL, DT+1, DT+26, 'handle');
      break; }
    case 'micro':
      R(x, y, x+w, y+h, '#3a3d40', 0, DT); R(x+20, y+20, x+w*.66, y+h-20, GLASS, DT, DT+1); R(x+w*.72, y+h-70, x+w-24, y+h-36, '#0a2a22', DT, DT+1); break;
    case 'niche': R(x, y, x+w, y+h, '#2a2622', 0, 2); break;
  }
  return r;
}

/* Boxes of a whole unit in local coordinates: {x0,x1,y0,y1,z0,z1,c} */
function parts(u, S){
  S = finishOf(u, S);
  const def = UNITS[u.t], K = kindOf(u), {W, H, D} = u, W2 = u.W2 || W, out = [];
  const C = {door:COLORS.door[S.door][1], handle:COLORS.handle[S.handle][1], top:COLORS.worktop[S.worktop][1], carc:COLORS.carcass[S.carcass][1]};
  const B = (x0,x1,y0,y1,z0,z1,c,tag) => { const o = {x0:Math.min(x0,x1),x1:Math.max(x0,x1),y0,y1,z0:Math.min(z0,z1),z1:Math.max(z0,z1),c,tag}; out.push(o); return o; };
  const onFloor = def.layer == 'base' || def.layer == 'tall', L = !!def.L;
  const RAILS = !L && (K == 'sink' || K == 'hob' || K == 'ovenBase');
  /* carcass: solid when closed. Open or without fronts it is built the Gallagher way:
     gables full height and full depth, top / bottom / shelves inside the gables,
     18 mm back with the rear void behind it (shelf depth = D - void - 18). */
  // the sink unit has no back and no top, so it is always built for real (closed too): the same inside
  // seen from the back or through the doors (Denis)
  const app = u.t == 'amFridge', cc = app ? '#a9adb0' : C.carc, inside = S.open || S.bare || S.anim || (K == 'sink' && def.layer == 'base');
  const back = C.carc, T = 18,   // 18 mm solid back: the same board as the carcass
    rv = def.rvoid || 0;
  const gn = def.gola == 'h' ? golaNotches(u) : [], gcut = golaCuts(H, gn);
  // a carcass board up the unit, notched at the front for the Gola profiles (pieces of one board: no seams)
  const gable = (x0, x1, k) => !gn.length ? B(x0, x1, 0, H, 0, D, cc, 'carcass') : gcut.forEach(([a, b, n], i) => Object.assign(B(x0, x1, a, b, 0, n ? D - GOLA_ND : D, cc, 'carcass'),
    {tk:k + u.id + x0, ga:1, sq:(i > 0 ? 'y0' : '') + (i < gcut.length - 1 ? 'y1' : '')}));
  if (!inside) { if (gn.length) gable(0, W, 'GC'); else B(0, W, 0, H, 0, D, cc, 'carcass'); if (L) B(0, D, 0, H, D, W2, C.carc, 'carcass'); }
  else if (app){
    const t = 30, bz = 40, inner = '#eef1f2';
    B(0, t, 0, H, 0, D, cc, 'carcass'); B(W - t, W, 0, H, 0, D, cc, 'carcass');
    B(t, W - t, 0, t, 0, D, cc, 'carcass'); B(t, W - t, H - t, H, 0, D, cc, 'carcass');
    B(t, W - t, t, H - t, bz, bz + 9, inner, 'carcass'); B(t, W - t, H*.36, H*.36 + 30, bz, D, cc, 'carcass');
    shelvesOf(u).forEach(y => B(t, W - t, y, y + 6, bz + 9, D - 20, GLASS2, 'carcass'));
  } else if (L){
    /* L corner, as in Denis's Corner Unit Calculator: gables at the two outer ends (full height, full depth),
       a back along each wall set forward by the void, and the bottom, top and shelves each ONE L panel cut
       on the CNC (16 bit: R8 left in the inside corner), from the backs to the front, inside the gables. */
    B(W - T, W, 0, H, 0, D, cc, 'carcass'); B(0, D, 0, H, W2 - T, W2, cc, 'carcass');
    Object.assign(B(rv, W - T, 0, H, rv, rv + T, back, 'carcass'), {ga:1}); Object.assign(B(rv, rv + T, 0, H, rv + T, W2 - T, back, 'carcass'), {ga:1});   // grain top to bottom
    const z0 = rv + T, R = 8;
    const lay = (y0, y1, z1) => {
      // drawn as joined pieces with square, seamless joints and one grain (gl3d: sq, tk, ga): reads as one board
      const k = 'L' + y0, P = (x0, x1, a0, a1, sq) => Object.assign(B(x0, x1, y0, y1, a0, a1, cc, 'carcass'), {sq, tk:k, ga:0});
      P(z0, z1, z0, z1, 'x1z1'); P(z1, W - T, z0, z1, 'x0'); P(z0, z1, z1, W2 - T, 'z0');
      const n = 8;   // the R8 in the inside corner, in fine steps
      for (let i = 0; i < n; i++){ const a = (i + .5) * R/n, d = R - Math.sqrt(R*R - (R - a)*(R - a));
        if (d > .1) P(z1 + i*R/n, z1 + (i + 1)*R/n, z1, z1 + d, 'x0x1z0z1'); } };
    lay(0, T, D); lay(H - T, H, D);
    if (K == 'cornerLarder'){
      const ns = Math.max(1, Math.round(H/380) - 1);
      for (let i = 1; i <= ns; i++){ const y = H*i/(ns+1) - 9; lay(y, y + T, D - 2); }
    } else {
      // corner shelf on pins, the holes in both outer gables (standard gables)
      const p = shelfPlan(u);
      p.sh.forEach(s => lay(s.y, s.y + T, D - 2));
      if (!S.lite) p.holes.forEach(h => dot(h.d/2).forEach(([a, b]) => {
        B(W - T - 0.4, W - T, h.y - b, h.y + b, h.z - a, h.z + a, HOLE, 'hole');
        B(h.z - a, h.z + a, h.y - b, h.y + b, W2 - T - 0.4, W2 - T, HOLE, 'hole'); }));
      if (!S.lite) p.pins.forEach(q => { B(W - T - 12, W - T, q.y - 2.5, q.y + 3.5, q.z - 2.5, q.z + 2.5, PIN, 'pin');
        B(q.z - 2.5, q.z + 2.5, q.y - 2.5, q.y + 3.5, W2 - T - 12, W2 - T, PIN, 'pin'); });
    }
  } else {
    gable(0, T, 'GL'); gable(W - T, W, 'GR');
    // the bifold unit stands on the worktop with no bottom: the worktop is its floor
    // bottom and top are as deep as the shelves (Denis: "if it says 470, draw 470"): from the front
    // back to the solid back; the back runs from the floor to the top behind them, the void behind it
    if (u.t != 'tallDisplay') B(T, W - T, 0, T, rv + T, D, cc, 'carcass');
    if (K == 'sink'){
      // sink (Denis's workshop data): no top and no solid back. A removable back panel 405 high
      // (height − 315) on clips stands on the bottom; above it the open niche for the bowl.
      // Top: a 100 rail flat at the front, a 100 rail upright at the back of the gables.
      Object.assign(B(T, W - T, T, T + H - 315, SINK_BACK - T, SINK_BACK, back, 'carcass'), {ga:1});
    } else {
      if (!RAILS) B(T, W - T, H - T, H, rv + T, gn.length ? D - GOLA_ND : D, cc, 'carcass');   // Gola: the top stops at the profile
      // oven base: no solid back (Denis); every solid back has the grain top to bottom (Denis, ga:1)
      if (K != 'ovenBase') Object.assign(B(T, W - T, 0, H, rv, rv + T, back, 'carcass'), {ga:1});
    }
    // hob, oven base and sink units (Denis, photos 2026-12-17): no top board, one ribbed aluminium bar
    // at the front instead, held by a grey plastic bracket screwed to the inside of each gable
    if (RAILS){
      // the bar is 18 high (like a board) × 25 deep, flush with the gable fronts; a grey plastic end piece
      // at each end goes onto two pins in the gable (Denis)
      const bar = z0 => { const z1 = z0 + BAR_W, e = 6;
        B(T + e, W - T - e, H - BAR_T, H, z0, z1, NICKEL, 'pin');
        for (let r = 1; r < 5; r++){ const z = z0 + r*BAR_W/5; B(T + e, W - T - e, H - BAR_T - 0.3, H - BAR_T, z - 0.6, z + 0.6, '#a9adb0', 'pin'); }   // ribs underneath
        B(T, T + e, H - BAR_T, H, z0, z1, BRACKET, 'clip'); B(W - T - e, W - T, H - BAR_T, H, z0, z1, BRACKET, 'clip');
      };
      if (!def.gola) bar(D - BAR_W);   // one bar, at the front only (Denis); Gola: the channel profile is the front rail
      B(T, W - T, H - 100, H, 0, T, cc, 'carcass');   // at the back: a 100 filler of the carcass board, upright like the back (Denis)
    }
    // shelves (fixed / loose on pins / on clips), the shelf-pin holes in both gables
    const p = shelfPlan(u);
    // standard base / wall unit from 800 wide (two doors): a centre post 18 wide × 60 deep between bottom
    // and top, flush with the front, closes the gap between the doors (Denis); shelves are notched round it
    // wall units (Denis): the post is turned the other way, 60 wide × 18 deep, flush with the front
    const post = (K == 'base' || K == 'wall' || K == 'sink') && W >= 800 ? (K == 'wall' ? [W/2 - 30, W/2 + 30, D - 18] : [W/2 - 9, W/2 + 9, D - 60]) : null;
    if (post) B(post[0], post[1], T, H - (RAILS ? BAR_T : T), post[2], D, cc, 'carcass');   // sink: up to the front bar
    if (p.div){ const v = p.div; B(v.x0, v.x1, v.y0, v.y1, v.z0, v.z1, cc, 'carcass');          // bifold: vertical divider
      if (!S.lite) p.pins.forEach(q => { B(v.x0 - 12, v.x0, q.y - 2.5, q.y + 3.5, q.z - 2.5, q.z + 2.5, PIN, 'pin'); B(v.x1, v.x1 + 12, q.y - 2.5, q.y + 3.5, q.z - 2.5, q.z + 2.5, PIN, 'pin'); });
      if (!S.lite) p.holes.forEach(h => dot(h.d/2).forEach(([a, b]) => { B(v.x0 - 0.4, v.x0, h.y - b, h.y + b, h.z - a, h.z + a, HOLE, 'hole'); B(v.x1, v.x1 + 0.4, h.y - b, h.y + b, h.z - a, h.z + a, HOLE, 'hole'); })); }
    p.sh.forEach(s => {
      if (s.x0 != null) return B(s.x0, s.x1, s.y, s.y + T, s.z0, s.z1, cc, 'carcass');
      if (!post || s.z1 <= post[2]) return B(T, W - T, s.y, s.y + T, s.z0, s.z1, cc, 'carcass');
      B(T, W - T, s.y, s.y + T, s.z0, post[2], cc, 'carcass');
      B(T, post[0], s.y, s.y + T, post[2], s.z1, cc, 'carcass'); B(post[1], W - T, s.y, s.y + T, post[2], s.z1, cc, 'carcass'); });
    // room planner (S.lite): no shelf-pin holes / pins, too small to see there, keeps it quick
    if (!S.lite) p.holes.forEach(h => dot(h.d/2).forEach(([a, b]) => {
      B(T, T + 0.4, h.y - b, h.y + b, h.z - a, h.z + a, HOLE, 'hole');
      B(W - T - 0.4, W - T, h.y - b, h.y + b, h.z - a, h.z + a, HOLE, 'hole'); }));
    if (!S.lite) p.pins.forEach(q => { const c = q.clip ? CLIP : PIN, l = q.clip ? 16 : 12;
      B(T, T + l, q.y - 2.5, q.y + 3.5 + (q.clip ? 1.5 : 0), q.z - (q.clip ? 6 : 2.5), q.z + (q.clip ? 6 : 2.5), c, q.clip ? 'clip' : 'pin');
      B(W - T - l, W - T, q.y - 2.5, q.y + 3.5 + (q.clip ? 1.5 : 0), q.z - (q.clip ? 6 : 2.5), q.z + (q.clip ? 6 : 2.5), c, q.clip ? 'clip' : 'pin'); });
    // blind corner (Denis): the door hangs on a post between the bottom and the top, 60 deep,
    // standing behind the hinge edge of the door (its face where a gable's inner face would be)
    if (K == 'blindCorner' || K == 'blindWall'){ const e = W - 2 - Math.min(W2, W - 4); B(e - 2, e + 16, T, H - T, D - 60, D, cc, 'carcass'); }
    inner(u, S, B, rv + T);
  }
  // legs behind the plinth (Denis 2026-12-17): black adjustable Ø40, 20 from the gables,
  // front pair just behind the plinth, back pair 50 from the back; from 900 wide another pair in the middle.
  // L corners: a pair at each end + a pair at the inner corner.
  if (onFloor && u.elev > 0){
    // leg as in Denis's photo: plastic plate with two screw ears under the bottom, a collar, a dark tube,
    // a threaded end and a toothed foot that turns to set the height
    const leg = (cx, cz) => { const e = -u.elev, LC = '#232426', TB = '#3b3d40', disc = (r, y0, y1, c, n = 8) => circ(r, n).forEach(([a, b]) => B(cx - a, cx + a, y0, y1, cz - b, cz + b, c, 'leg'));
      disc(26, -6, 0, LC); B(cx - 38, cx + 38, -4, 0, cz - 10, cz + 10, LC, 'leg');          // plate + ears
      disc(21, -20, -6, LC);                                                                      // collar
      const th = Math.max(e + 26, Math.min(-30, e + 60));
      disc(15, th, -20, TB);                                                                      // tube
      for (let y = e + 20; y < th; y += 4) disc(13.5, y, y + 2.6, TB, 6);                         // thread
      disc(12.5, e + 20, th, TB, 6);
      disc(22, e, e + 18, LC); for (let i = 0; i < 12; i++){ const a = i*Math.PI/6, x = cx + 23*Math.cos(a), z = cz + 23*Math.sin(a);
        B(x - 2, x + 2, e + 2, e + 16, z - 2, z + 2, LC, 'leg'); } };                             // toothed foot
    // centres: 20 from the gable + half the leg; front behind the plinth (D-78); back pair 20 inside the
    // back edge of the bottom (it is only as deep as the shelf, Denis)
    const s = 40, zf = D - 100, zb = rv + T + 40;
    const pair = (cx) => { leg(cx, zf); leg(cx, zb); };
    if (!L){ pair(s); pair(W - s); if (W >= 900) pair(W / 2); }
    else {
      pair(W - s);                                  // end of leg A
      leg(zf, W2 - s); leg(zb, W2 - s);              // end of leg B (its front faces +x)
      leg(zf, zf); leg(zb, zb);                      // inner corner (front) and the corner at the back
    }
  }
  // finished run (room planner, S.ends): end panels, cornice, pelmet, LED strip
  const E = S.ends || {}, ea = E.a && E.a.k == 'panel' ? PANEL_T : 0, eb = E.b && E.b.k == 'panel' ? PANEL_T : 0;
  if (S.ends) dress(u, E, onFloor ? -u.elev : 0, C, B);
  // plinth (set back 60 from the carcass front)
  if (onFloor && u.elev > 0){
    const p0 = D - 78, p1 = D - 60;
    B(L ? p0 : 0, W, -u.elev, 0, p0, p1, C.door, 'plinth');
    if (L) B(p0, p1, -u.elev, 0, p1, W2, C.door, 'plinth');
  }
  // worktop
  if (def.layer == 'base' && S.wt > 0){
    const wd = D + DT + 20, y = H + S.wt;
    if (K == 'sink'){
      /* inset stainless sink: rim on the worktop, the bowl goes down through a cut-out into the open
         niche (in front of the back rail, behind the front rail); a drainer from 760 wide; tap on the deck */
      const ow = Math.min(W - 100, 860), cx = W/2, x0 = cx - ow/2, x1 = cx + ow/2, z0 = 40, z1 = Math.min(wd - 50, 550);
      const drain = ow >= 760, bx0 = x0 + 30, bx1 = drain ? bx0 + 400 : x1 - 30, bz0 = z0 + 60, bz1 = Math.min(z1 - 30, D - 105), bd = 180;
      // worktop round the cut-out
      B(-ea, bx0, H, y, 0, wd, C.top, 'top'); B(bx1, W + eb, H, y, 0, wd, C.top, 'top');
      B(bx0, bx1, H, y, 0, bz0, C.top, 'top'); B(bx0, bx1, H, y, bz1, wd, C.top, 'top');
      if (L) B(0, wd, H, y, wd, W2, C.top, 'top');
      // rim (1.5 mm) round the opening
      B(x0, bx0, y, y + 1.5, z0, z1, STEEL, 'sink'); B(bx1, x1, y, y + 1.5, z0, z1, STEEL, 'sink');
      B(bx0, bx1, y, y + 1.5, z0, bz0, STEEL, 'sink'); B(bx0, bx1, y, y + 1.5, bz1, z1, STEEL, 'sink');
      // bowl: walls and bottom, the waste in the middle
      const yb = y - bd;
      B(bx0, bx0 + 1, yb, y, bz0, bz1, STEEL, 'sink'); B(bx1 - 1, bx1, yb, y, bz0, bz1, STEEL, 'sink');
      B(bx0, bx1, yb, y, bz0, bz0 + 1, STEEL, 'sink'); B(bx0, bx1, yb, y, bz1 - 1, bz1, STEEL, 'sink');
      B(bx0, bx1, yb - 1, yb, bz0, bz1, STEEL, 'sink');
      const wx = (bx0 + bx1)/2, wz = (bz0 + bz1)/2;
      circ(45, 10).forEach(([a, b]) => B(wx - a, wx + a, yb, yb + 0.6, wz - b, wz + b, '#8d9296', 'sink'));
      circ(20).forEach(([a, b]) => B(wx - a, wx + a, yb + 0.6, yb + 1.2, wz - b, wz + b, '#2a2c2e', 'hob'));
      // drainer: ribs running to the bowl
      if (drain) for (let rx = bx1 + 40; rx < x1 - 35; rx += 42) B(rx, rx + 16, y + 1.5, y + 3, z0 + 70, z1 - 60, STEEL, 'sink');
      // tap on the deck behind the bowl: round body, spout over the bowl, lever
      const tz = z0 + 30;
      circ(16).forEach(([a, b]) => B(wx - a, wx + a, y + 1.5, y + 12, tz - b, tz + b, STEEL, 'tap'));
      circ(13).forEach(([a, b]) => B(wx - a, wx + a, y + 12, y + 300, tz - b, tz + b, STEEL, 'tap'));
      B(wx - 11, wx + 11, y + 278, y + 300, tz, wz, STEEL, 'tap');
      B(wx - 10, wx + 10, y + 245, y + 290, wz - 22, wz, STEEL, 'tap');
      B(wx + 13, wx + 70, y + 180, y + 190, tz - 5, tz + 5, STEEL, 'tap');
    } else {
      if (!L) B(-ea, W + eb, H, y, 0, wd, C.top, 'top');
      else {   // L worktop in one piece, no joint (Denis): pieces with square seamless joints, one texture place
        const P = (x0, x1, z0, z1, sq) => Object.assign(B(x0, x1, H, y, z0, z1, C.top, 'top'), {sq, tk:'wt', ga:0});
        P(0, wd, 0, wd, 'x1z1'); P(wd, W + eb, 0, wd, 'x0'); P(0, wd, wd, W2 + ea, 'z0'); }
    }
    if (K == 'hob' || K == 'ovenBase'){          // an oven base always has a hob on top
      /* induction hob: black glass 590 x 520 with a ground edge, four zones as light rings, touch controls */
      const hw = Math.min(590, W - 60) / 2, cx = W/2, cz = wd/2;
      B(cx - hw, cx + hw, y, y + 5, cz - 260, cz + 260, BLACK, 'hob');
      const ring = (x, z, r) => { circ(r, 16).forEach(([a, b]) => B(x - a, x + a, y + 5, y + 5.2, z - b, z + b, '#767b80', 'hobmark'));
        circ(r - 3, 16).forEach(([a, b]) => B(x - a, x + a, y + 5.2, y + 5.4, z - b, z + b, BLACK, 'hob')); };
      const zx = hw * .48;
      ring(cx - zx, cz - 105, 105); ring(cx - zx, cz + 115, 80); ring(cx + zx, cz - 105, 80); ring(cx + zx, cz + 115, 105);
      for (let i = -3; i <= 3; i++) B(cx + i*26 - 6, cx + i*26 + 6, y + 5, y + 5.3, cz + 228, cz + 236, '#c9cdd0', 'hobmark');   // touch slider
    }
  }
  // fronts
  fronts(u).forEach(f => frontBoxes(f, u, S, C, B));
  return out;
}

/* ---------- the finished kitchen (room planner, for the look): end panels, cornice, pelmet, LED ----------
   Sizes from the Springhill catalogue 2025: gable 18 thick (base 905 × 605 and tall 2440 × 605, so they
   stand on the floor; wall 720 × 325), cornice Georgian 78 × 51, cornice/pelmet Flair 50 × 30 and
   Modern board 19 × 100, pelmet Georgian 48 × 47. Cut to the unit. The profile shapes are drawn near enough. */
const PANEL_T = 18;
const cove = [0,1,2,3,4,5,6].map(i => { const t = i/6*Math.PI/2; return [16 + 42*Math.sin(t), 8 + 32*(1 - Math.cos(t))]; });
const GEO = [[0,4],[8,4],[8,8],[16,8]].concat(cove.slice(1), [[58,45],[64,45],[70,51],[78,51]]);
/* profile: [distance from the unit, how far it stands out from the door face]; th = its thickness behind the door face */
const CORNICE = {
  modern:{name:'Modern board 19 × 100', h:19, th:80, pr:[[0,20],[19,20]]},
  flair:{name:'Flair 50 × 30', h:50, th:18, pr:[[0,2],[6,2],[40,28],[50,28]]},
  georgian:{name:'Georgian 78 × 51', h:78, th:18, pr:GEO}
};
const PELMET = {
  modern:CORNICE.modern, flair:CORNICE.flair,
  georgian:{name:'Georgian 48 × 47', h:48, th:18, pr:GEO.map(([a, b]) => [a*48/78, b*47/51])}
};
function dress(u, E, y0, C, B){
  const def = UNITS[u.t], L = !!def.L, {W, H, D} = u, W2 = u.W2 || W, F = D + DT;
  // one end of the unit: panel 18 thick to the door face, or only the side in the door colour (a neighbour is in the way)
  const end = (e, face) => { if (!e || !e.k) return;
    const t = e.k == 'panel' ? PANEL_T : 1.5, z1 = e.k == 'panel' ? F : D;
    if (face == 'x0') B(-t, 0, y0, H, 0, z1, C.door, 'panel');
    else if (face == 'x1') B(W, W + t, y0, H, 0, z1, C.door, 'panel');
    else B(0, z1, y0, H, W2, W2 + t, C.door, 'panel'); };
  end(E.a, L ? 'z1' : 'x0'); end(E.b, 'x1');
  const out = e => e && e.k ? (e.k == 'panel' ? PANEL_T : 0) : null;       // null: nothing to go round (wall or neighbour)
  const oa = out(E.a), ob = out(E.b);
  /* a moulding round the visible faces: slices of the profile; fl = how much more the top of the slice stands
     out on each side, so slopes and mitred corners come out by themselves */
  const run = (P, up) => { const th = P.th;
    const strip = (x0, x1, z0, z1, sides) => { for (let i = 1; i < P.pr.length; i++){
      const [d0, p0] = P.pr[i-1], [d1, p1] = P.pr[i]; if (d1 - d0 < .01) continue;
      const lo = up ? H + d0 : -d1, hi = up ? H + d1 : -d0, pb = up ? p0 : p1, pt = up ? p1 : p0, on = k => sides.includes(k) ? pb : 0, fl = {};
      const b = B(x0 - on('x0'), x1 + on('x1'), lo, hi, z0 - on('z0'), z1 + on('z1'), C.door, 'mould');
      if (pt != pb){ sides.forEach(k => fl[k] = pt - pb); b.fl = fl; } } };
    const X1 = W + (ob || 0), Z1 = W2 + (oa || 0), X0 = L ? F - th : -(oa || 0);
    strip(X0, X1, F - th, F, ['z1'].concat(ob != null ? ['x1'] : [], !L && oa != null ? ['x0'] : []));
    if (ob != null && E.b.z < F - th) strip(X1 - th, X1, E.b.z, F - th, ['x1']);
    if (L){
      strip(F - th, F, F - th, Z1, ['x1'].concat(oa != null ? ['z1'] : []));
      if (oa != null && E.a.z < F - th) strip(E.a.z, F - th, Z1 - th, Z1, ['z1']);
    } else if (oa != null && E.a.z < F - th) strip(X0, X0 + th, E.a.z, F - th, ['x0']); };
  if (E.co) run(CORNICE[E.co], true);
  if (E.pe) run(PELMET[E.pe], false);
  // LED profile under the unit, near the front
  if (E.led){ const z = D - 60; if (!L) B(12, W - 12, -5, 0, z, z + 14, LED_C, 'led');
    else { B(z, W - 12, -5, 0, z, z + 14, LED_C, 'led'); B(z, z + 14, -5, 0, z + 14, W2 - 12, LED_C, 'led'); } }
}
const LED_C = '#fff0d8';
/* What finishes each unit of the room. o = {ends, cornice, pelmet, led}; R = room {L, W, H}.
   Returns {ends:{unit id: E}, leds:[{a:[x,y,z], b:[x,y,z], low}]}. E.a = left end (L units: end of the second leg),
   E.b = right end: {k:'panel'|'skin'|'', z}: 'panel' = 18 free next to the unit, 'skin' = a lower or shallower
   neighbour in the way, so only the side is shown in the door colour, '' = at a wall or covered;
   z = where a cornice return starts (behind it a neighbour goes just as high). */
function finishRun(U, S, R, o){
  const ends = {}, leds = [], floorStanding = d => d.layer == 'base' || d.layer == 'tall';
  const yr = u => { const d = UNITS[u.t]; return [floorStanding(d) ? 0 : u.elev, u.elev + u.H + (d.layer == 'base' ? S.wt : 0)]; };
  const rect = (u, x0, x1, z0, z1) => { const a = toWorld(u, x0, z0), b = toWorld(u, x1, z1); return {x0:Math.min(a[0], b[0]), x1:Math.max(a[0], b[0]), z0:Math.min(a[1], b[1]), z1:Math.max(a[1], b[1])}; };
  const over = (p, q, e = 1) => p.x0 < q.x1 - e && q.x0 < p.x1 - e && p.z0 < q.z1 - e && q.z0 < p.z1 - e;
  const all = U.map(u => ({u, f:footprint(u), y:yr(u)}));
  all.forEach(({u, f, y}) => {
    const d = UNITS[u.t]; if (d.layer == 'floor' || u.t == 'amFridge') return;
    const L = !!d.L, {W, D} = u, W2 = u.W2 || W, top = u.elev + u.H, others = all.filter(q => q.u != u);
    const side = (rc, at) => {       // at(t) = room point of the slab at depth t from the back
      if (rc.x0 < -1 || rc.z0 < -1 || rc.x1 > R.L + 1 || rc.z1 > R.W + 1) return {k:'', z:0};
      const near = others.filter(q => q.y[0] < top - 1 && q.y[1] > y[0] + 1 && q.f.some(p => over(p, rc)));
      if (!near.length) return {k:'panel', z:0};
      const cov = (t, h) => { const [x, z] = at(t); return near.some(q => h > q.y[0] && h < q.y[1] && q.f.some(p => x > p.x0 && x < p.x1 && z > p.z0 && z < p.z1)); };
      let open = false; for (let i = 0; i < 8 && !open; i++) for (const t of [.15, .5, .93]) if (!cov(t*D, y[0] + (i + .5)/8*(top - y[0]))){ open = true; break; }
      if (!open) return {k:'', z:0};
      let z = 0; for (let t = 5; t < D; t += 5) if (cov(t, top - 3)) z = t + 5;
      return {k:'skin', z:z ? z + DT : 0};
    };
    const T = PANEL_T, E = {a:{k:'', z:0}, b:{k:'', z:0}};
    if (o.ends){
      const m = T - 1, e = .5;      // looked at the far side of the 18, so a neighbour a few mm away counts as covering
      E.a = L ? side(rect(u, 0, D, W2 + e, W2 + T), t => toWorld(u, t, W2 + m)) : side(rect(u, -T, -e, 0, D), t => toWorld(u, -m, t));
      E.b = side(rect(u, W + e, W + T, 0, D), t => toWorld(u, W + m, t));
    }
    const clear = (a, b) => !others.some(q => q.y[0] < b && q.y[1] > a && q.f.some(p => f.some(g => over(p, g))));
    const co = (d.layer == 'wall' || d.layer == 'tall') && CORNICE[o.cornice];
    if (co && top + co.h <= R.H + 1 && clear(top + 1, top + co.h)) E.co = o.cornice;
    if (d.layer == 'wall' && clear(u.elev - 300, u.elev - 1)){
      if (PELMET[o.pelmet]) E.pe = o.pelmet;
      if (o.led){ E.led = 1;
        const base = Math.max(0, ...others.filter(q => q.y[1] < u.elev && q.f.some(p => f.some(g => over(p, g)))).map(q => q.y[1]));
        const seg = (x0, z0, x1, z1) => { const p = toWorld(u, x0, z0), q = toWorld(u, x1, z1); leds.push({a:[p[0], u.elev - 6, p[1]], b:[q[0], u.elev - 6, q[1]], low:base}); };
        const z = D - 53; if (!L) seg(0, z, W, z); else { seg(z, z, W, z); seg(z, z, z, W2); } }
    }
    ends[u.id] = E;
  });
  // strips in one line become one long light
  for (let i = 0; i < leds.length; i++) for (let j = leds.length - 1; j > i; j--){
    const p = leds[i], q = leds[j]; if (Math.abs(p.a[1] - q.a[1]) > 1 || p.low != q.low) continue;
    const ax = Math.abs(p.a[0] - p.b[0]) > Math.abs(p.a[2] - p.b[2]) ? 0 : 2, c = 2 - ax;
    const ay = Math.abs(q.a[0] - q.b[0]) > Math.abs(q.a[2] - q.b[2]) ? 0 : 2; if (ax != ay || Math.abs(p.a[c] - q.a[c]) > 2) continue;
    const v = [p.a[ax], p.b[ax]].sort((s, t) => s - t), w = [q.a[ax], q.b[ax]].sort((s, t) => s - t);
    if (w[0] > v[1] + 40 || v[0] > w[1] + 40) continue;
    p.a = [...p.a]; p.b = [...p.b]; p.a[ax] = Math.min(v[0], w[0]); p.b[ax] = Math.max(v[1], w[1]); leds.splice(j, 1); j = leds.length;
  }
  return {ends, leds};
}

function shade(hex, k){ const c = GL3D_RGB(hex).map(v => Math.round(Math.min(255, v*255*k)).toString(16).padStart(2, '0')); return '#' + c.join(''); }
function GL3D_RGB(h){ h = h.replace('#',''); return [0,2,4].map(i => parseInt(h.slice(i, i+2), 16)/255); }
const GLASS2 = '#cfdcdf', WHITE = '#f4f5f4';
/* a round hole drawn flat on the gable face: a cross and a square (near round) */
const dot = r => [[r, r*.42], [r*.42, r], [r*.72, r*.72]];
/* a finer round shape for bigger circles (hob zones, sink waste, tap): six rectangles with their corners on the circle */
const circ = (r, n = 6) => Array.from({length:n}, (_, i) => (i + .5) * Math.PI / 2 / n).map(a => [r * Math.cos(a), r * Math.sin(a)]);
const HOLE = '#141516', PIN = '#b9bcbf', CLIP = '#efefec', NICKEL = '#c9ccce';   // shelf-pin hole, pin, plastic clip, hinge steel

/* Hinges (look only), Blum CLIP top style: Ø35 cup bored 22.5 in from the door edge, the arm clipped
   onto a mounting plate on the gable, plate screws 32 apart on the 37 line from the front
   (Gallagher gable drilling: plates 114.3 from the door ends). Number by door height, as Blum
   recommends: up to 900 → 2, 1600 → 3, 2000 → 4, more → 5. Drawn only when the carcass is seen
   inside (doors open / no fronts): the plate and arm stay on the gable, the cup goes with the door. */
function hingeYs(f){
  const n = f.h <= 900 ? 2 : f.h <= 1600 ? 3 : f.h <= 2000 ? 4 : 5, a = f.y + 114.3, b = f.y + f.h - 114.3, out = [];
  for (let i = 0; i < n; i++) out.push(a + (b - a) * i / (n - 1));
  return out;
}
function hingeBoxes(f, u, put, box){
  const len = f.face == 'B' ? (u.W2 || u.W) : u.W, T = 18, right = f.side == 'L';     // side = handle side: hinged on the other edge
  const edge = right ? f.x + f.w : f.x, dir = right ? -1 : 1;
  const am = right ? (edge >= len - 20 ? len - T : edge - 16) : (edge <= 20 ? T : edge + 16);  // gable inner face, or the face of a post (blind corner)
  const cx = edge + dir * 22.5, A = (p, q) => [am + dir*p, am + dir*q].sort((s, t) => s - t);
  hingeYs(f).forEach(y => {
    const [p0, p1] = A(0, 9), [r0, r1] = A(9, 21);
    put(p0, p1, y - 24, y + 24, -46, -28, NICKEL, 'hinge');            // mounting plate (cruciform, 2 screws 32 apart)
    put(...A(0, 6), y - 8, y + 8, -56, -18, NICKEL, 'hinge');           // its wings
    put(r0, r1, y - 8.5, y + 8.5, -68, -3, NICKEL, 'hinge');            // hinge arm
    if (!box) return;
    // cup in the door (flange on the back of the door), a near-round Ø35 from three boxes
    [[17.5, 12], [14.5, 14.5], [12, 17.5]].forEach(([w, h]) => box(cx - w, cx + w, y - h, y + h, -1.5, 0, NICKEL, 'hinge'));
    box(...[cx, cx + dir*15].sort((s, t) => s - t), y - 8.5, y + 8.5, -11, -1.5, NICKEL, 'hinge');   // knuckle on the cup, towards the arm
  });
}

/* integrated fridge freezer (70/30 or 50/50, typical model: 1772 × 540 × 545, niche 1780 × 560 × 550, 2026 specs) */
const FRIDGE = {h:1772, w:540, d:545, niche:1780};
function fridgeSplit(u){
  // the freezer door lines up with the lowest furniture door when that lands inside the appliance
  if (ffOf(u) == '1') return null;                                          // single fridge / freezer: one door
  const o = doorsOf(u), lo = o && o.d.length > 1 ? o.d[o.d.length - 1] : 0;
  return lo > 300 && lo < FRIDGE.h - 300 ? lo + G/2 : ffLine(ffOf(u));   // y from the carcass bottom
}
/* things inside a hollow carcass: the integrated fridge, oven bodies (look only) */
function inner(u, S, B, zb){
  const {W, H, D} = u, T = 18;
  if (u.t == 'tallFridge'){
    const x0 = (W - FRIDGE.w)/2, x1 = x0 + FRIDGE.w, y0 = T, y1 = T + FRIDGE.h, z1 = D - 4, z0 = z1 - FRIDGE.d, sp = fridgeSplit(u);
    if (!S.open && !S.anim){
      B(x0, x1, y0, y1, z0, z1, WHITE, 'app');
      if (sp) B(x0, x1, sp - 1, sp + 1, z1, z1 + 1, '#b9bcbf', 'app');
    } else {
      // open appliance: white liner, glass shelves, freezer drawers
      const t = 35;
      B(x0, x0 + t, y0, y1, z0, z1, WHITE, 'app'); B(x1 - t, x1, y0, y1, z0, z1, WHITE, 'app');
      B(x0 + t, x1 - t, y0, y0 + t, z0, z1, WHITE, 'app'); B(x0 + t, x1 - t, y1 - t, y1, z0, z1, WHITE, 'app');
      B(x0 + t, x1 - t, y0 + t, y1 - t, z0, z0 + t, '#e9eeef', 'app');
      if (sp){
        B(x0 + t, x1 - t, sp - 25, sp + 25, z0 + t, z1, WHITE, 'app');
        [.3, .52, .74].forEach(k => { const y = sp + 25 + (y1 - sp - 25)*k; B(x0 + t, x1 - t, y, y + 5, z0 + t, z1 - 40, GLASS2, 'app'); });
        const fh = (sp - 25 - y0 - t) / 3;
        for (let i = 0; i < 3; i++){ const y = y0 + t + i*fh; B(x0 + t + 8, x1 - t - 8, y + 6, y + fh - 6, z0 + t + 20, z1 - 10, '#dfe7ea', 'app'); }
      } else [.14, .3, .46, .62, .78].forEach(k => { const y = y0 + t + (y1 - y0 - 2*t)*k; B(x0 + t, x1 - t, y, y + 5, z0 + t, z1 - 40, GLASS2, 'app'); });   // single: shelves all the way up
    }
  }
  if (u.t == 'tallOven'){
    const o = ovenOf(u); if (!o) return;
    const body = (y, h) => B(T + 10, W - T - 10, y, y + h - 3, D - 560, D - 4, '#2b2d2f', 'app');
    body(o.bm, o.ov.h);
    if (o.mic && o.mic.k != 'space'){ const t = H - o.tm; body(t - (o.mic.h || 380), o.mic.h || 380); }
  }
  if (kindOf(u) == 'ovenBase'){ const ov = Math.min(585, H - G - 100), b = ovenBot(u); B(T + 10, W - T - 10, b, b + ov - 3, D - 560, D - 4, '#2b2d2f', 'app'); }
}

/* shelf heights (from the carcass bottom) shown inside: indicative, oven housings use the workshop marks */
function shelvesOf(u){
  const H = u.H, out = [];
  switch (kindOf(u)){
    case 'tallOven': { const o = ovenOf(u); if (!o) break;
      out.push(o.bm - 18, H - o.tm);
      if (o.mic && o.mic.k != 'behind' && o.mic.h) out.push(H - o.tm - o.mic.h - 18);
      break; }
    case 'ovenBase': out.push(ovenBot(u) - 18); break;
    case 'base': case 'blindCorner': out.push(H/2 - 9); break;
    case 'wall': case 'shallowWall': case 'cornerWall': case 'blindWall': { const n = H >= 700 ? 2 : 1; for (let i = 1; i <= n; i++) out.push(H*i/(n+1) - 9); break; }
    case 'tallDisplay': {        // bifold unit: open 500 full width at the bottom, shelves above
      const n = Math.max(1, Math.round((H - 500 - 18) / 380));
      out.push(500); for (let i = 1; i < n; i++) out.push(500 + 18 + (H - 500 - 36) * i / n - 9); break; }
    case 'tallLarder': { const n = Math.max(1, Math.round(H/380) - 1); for (let i = 1; i <= n; i++) out.push(H*i/(n+1) - 9); break; }
    case 'tallFridge': out.push(18 + FRIDGE.niche); break;       // shelf on top of the fridge niche; the space above stays
    case 'amFridge': out.push(H*.55, H*.75); break;
  }
  return out;
}

/* Shelves and shelf-pin holes, from Denis's own cutting / drilling data (real workshop jobs):
   - shelf depth SD = depth − rear void − 18 (back); a loose shelf sits against the back and is
     shallower: SD − 85 on a deep carcass, SD − 20 on a shallow one (tall larder SD − 65, bifold SD − 68).
   - base unit (+ blind corner, base corner): 1 loose shelf; pin holes Ø5 in groups of 3, 96 apart
     (System 32), group centre 348 up on a 720 gable (keeps its proportion), rows 135 and 420 from the front.
   - wall unit (+ shallow, wall corner): holes at H/3, H/2, 2H/3, rows 53 from the back and 50 from the front;
     2 loose shelves (on H/3 and 2H/3), the wall corner 1 (H/2).
   - sink: bottom 470, no pins: a removable shelf 300 deep on plastic clips (Ø3 holes), 295 up, 115 back
     from the front, and a removable back panel 405 high on clips (no solid back).
   - tall larder: 3 fixed (bottom, top, one in the middle) + 4 loose shelves, holes in groups of 5, 32 apart.
   A loose shelf rests on its pins: shelf bottom = hole centre + 3.5.
   Returns {sh:[{y, z0, z1, k}], holes:[{y, z, d}], pins:[{y, z}]}; z from the back (0) to the front (D). */
/* sink: front face of the removable back panel, from the back (clip holes 130 from the back) */
const SINK_BACK = 130;
const BAR_W = 25, BAR_T = 18, BRACKET = '#cfd1d0';   // aluminium top bar of hob / oven base / sink units: 18 × 25 (Denis)
function shelfPlan(u){
  const {H, D} = u, def = UNITS[u.t] || {}, rv = def.rvoid || 0, T = 18, SD = D - rv - T, zb = rv + T, K = kindOf(u);
  const out = {sh:[], holes:[], pins:[]};
  const deep = D >= 450, rows = deep ? [D - 135, D - 420] : [53, D - 50];
  const loose = (pin, depth) => { out.sh.push({y:pin + 3.5, z0:zb, z1:zb + depth, k:'adj'}); rows.forEach(z => out.pins.push({y:pin, z})); };
  const group = (c, n, sp) => { for (let j = 0; j < n; j++) rows.forEach(z => out.holes.push({y:c + (j - (n - 1)/2) * sp, z, d:5})); };
  // with a centre post (base / wall from 800, Denis) the loose shelf runs forward to the post's back face
  // blind corner wall unit (Denis): the shelves run to the back of the door post, shorter than a standard wall unit's
  // wall unit from 800: the post is 18 deep (turned), so its shelf runs to D − 18 (259 on D 300, a little more than the standard 257)
  const LS = K == 'wall' && u.W >= 800 ? D - 18 - zb : (K == 'base' && u.W >= 800) || K == 'blindWall' ? D - 60 - zb : SD - (SD >= 450 ? 85 : 20);
  // wall unit with a centre post: the front hole row moves back under the shorter shelf, 20 from its edge (Denis)
  if (K == 'blindWall' && !deep) rows[1] = D - 60 - 20;
  switch (K){
    case 'base': case 'blindCorner': case 'cornerBase': {
      const mid = 348 * H / 720; group(mid, 3, 96);
      loose(mid, def.L ? SD : LS); break; }          // corner shelves are the L shape, full arm
    case 'wall': case 'shallowWall': case 'cornerWall': case 'blindWall': {
      [H/3, H/2, 2*H/3].forEach(y => rows.forEach(z => out.holes.push({y, z, d:5})));
      (K == 'cornerWall' ? [H/2] : [H/3, 2*H/3]).forEach(p => loose(p, def.L ? SD : LS)); break; }
    case 'drawer': case 'hob': {
      // 1 drawer + door (Denis): one loose shelf behind the door, like a base unit but a little lower:
      // the group of 3 holes in the middle of the space under the drawer (bottom → top of the door)
      const o = drawerSet(u); if (!o || !/d/.test(o[0])) break;
      const dh = setItems(o[0]).filter(f => f.k == 'door').reduce((a, f) => a + f.h, 0), mid = (T + dh) / 2;
      group(mid, 3, 96); loose(mid, LS); break; }
    case 'sink': {
      const y = 295 * H / 720, z0 = D - 115 - 300;
      out.sh.push({y, z0, z1:z0 + 300, k:'clip'});
      [D - 380, D - 150].forEach(z => { out.holes.push({y:y - 5, z, d:3}); out.pins.push({y:y - 5, z, clip:1}); });
      // the removable back panel: clips at 50 and 355 up, 130 from the back (in front of the panel)
      [50, 355].forEach(h => { const yy = h * H / 720; out.holes.push({y:yy, z:SINK_BACK + 6, d:3}); out.pins.push({y:yy, z:SINK_BACK + 6, clip:1}); });
      break; }
    case 'tallLarder': {
      if (u.t == 'broomLarder'){ out.sh.push({y:H - 2*T - 329, z0:zb, z1:D - 2, k:'fix'}); break; }   // broom larder (Denis): one shelf high at the top only
      // Denis: only 3 full-depth (525) shelves: bottom, top and one fixed high under the top (at the
      // fridge-housing shelf line: 329 clear above it, 1780 on 2145). Below it 5 loose shelves on a
      // multibore row of 11 holes, evenly spaced; the shelves sit on every second hole.
      const m = H - 2*T - 329; out.sh.push({y:m, z0:zb, z1:D - 2, k:'fix'});
      const s = (m - T) / 12;
      for (let i = 1; i <= 11; i++) rows.forEach(z => out.holes.push({y:T + i*s, z, d:5}));
      for (let i = 2; i <= 10; i += 2) loose(T + i*s, SD - 65);
      break; }
    case 'tallDisplay': {
      // as the Springhill top bi-fold pantry (Denis): open base 500 from the worktop to the fixed shelf,
      // above it a vertical divider in the middle and 4 removable shelves, 2 each side (space in thirds);
      // narrow units (under 600) no divider: 2 shelves across
      out.sh.push({y:500, z0:zb, z1:D - 2, k:'fix'});
      const a = 500 + T, b = H - T, dv = u.W >= 600;
      if (dv) out.div = {x0:u.W/2 - 9, x1:u.W/2 + 9, y0:a, y1:b, z0:zb, z1:D - 2};
      [1, 2].forEach(i => { const p = a + (b - a) * i / 3 - 12; group(p, 3, 96);
        rows.forEach(z => out.pins.push({y:p, z}));
        const sh = {y:p + 3.5, z0:zb, z1:zb + SD - 68, k:'adj'};
        if (dv) out.sh.push(Object.assign({x0:T, x1:u.W/2 - 9}, sh), Object.assign({x0:u.W/2 + 9, x1:u.W - T}, sh));
        else out.sh.push(sh); });
      break; }
    default: shelvesOf(u).forEach(y => out.sh.push({y, z0:zb, z1:D - 2, k:'fix'}));
  }
  return out;
}
/* text for the Units page: how many shelves and how deep */
function shelfInfo(u){
  const p = shelfPlan(u), a = p.sh.filter(s => s.k == 'adj'), c = p.sh.find(s => s.k == 'clip'), f = p.sh.filter(s => s.k == 'fix');
  const r = [];
  if (a.length) r.push(`${a.length} loose, ${Math.round(a[0].z1 - a[0].z0)} deep, on shelf pins`);
  if (c) r.push('1 removable, 300 deep, on clips');
  if (f.length) r.push(`${f.length} fixed`);
  return r.join(' · ');
}

/* Fronts opened 90°: doors turn on the hinge (opposite the handle), lift doors turn up,
   drawers pull out with their drawer box. Works in face coordinates (a along, b up, c out). */
function openMap(f, u){
  const {x, y, w, h} = f;
  if (f.k == 'drw'){ const p = Math.min(u.D - 120, 450); return (a0,a1,b0,b1,c0,c1) => [a0,a1,b0,b1,c0+p,c1+p]; }
  if (f.k == 'lift'){ const t = y + h; return (a0,a1,b0,b1,c0,c1) => [a0,a1,t+c0,t+c1,t-b1,t-b0]; }
  if (f.fold){
    // bifold, folded flat: the first leaf turns 90° on the gable, the second folds back against it
    const {hx, dir, i, fw} = f.fold;
    if (i == 0) return dir > 0 ? (a0,a1,b0,b1,c0,c1) => [hx-c1,hx-c0,b0,b1,a0-hx,a1-hx] : (a0,a1,b0,b1,c0,c1) => [hx+c0,hx+c1,b0,b1,hx-a1,hx-a0];
    const s = dir > 0 ? hx + fw + G : hx - fw - G;          // inner edge of leaf 1, at the outer edge of leaf 2
    return dir > 0 ? (a0,a1,b0,b1,c0,c1) => [hx+c0,hx+c1,b0,b1,fw-(a1-s),fw-(a0-s)]
                   : (a0,a1,b0,b1,c0,c1) => [hx-c1,hx-c0,b0,b1,fw-(s-a0),fw-(s-a1)];
  }
  if (f.k == 'door' || f.k == 'glass' || f.k == 'amdoor'){
    // opened 90°: the door's face ends about 2.5 mm inside the gable's outer face, never outside the unit (Denis)
    if (f.side == 'L'){ const hx = x + w - 0.5 - DT; return (a0,a1,b0,b1,c0,c1) => [hx+c0,hx+c1,b0,b1,x+w-a1,x+w-a0]; }
    const hx = x + 0.5 + DT;
    return (a0,a1,b0,b1,c0,c1) => [hx-c1,hx-c0,b0,b1,a0-x,a1-x];
  }
  return null;
}

/* Units page 3D: a front drawn closed that opens with an animation when clicked (Denis). The steps say how,
   in the unit's own coordinates (see gl3d _moverMatrix): the same end positions as openMap / hingeRot. */
function moveSteps(f, u){
  const D = u.D, A = f.face != 'B', R90 = Math.PI / 2, {x, w} = f;
  // turn in the plane of the face (a along it, c out of it) about (pa, pc)
  const ac = (pa, pc, ang) => A ? {ax:'y', p:[pa, 0, D + pc], a:ang} : {ax:'y', p:[D + pc, 0, pa], a:-ang};
  if (UNITS[u.t].L && (f.k == 'door' || f.gut)){ const r = hingeRot(f.face, u); return [{ax:'y', p:[r.px, 0, r.pz], a:r.a}]; }
  if (f.k == 'drw'){ const p = Math.min(D - 120, 450); return [A ? {ax:'t', d:[0, 0, p]} : {ax:'t', d:[p, 0, 0]}]; }
  if (f.k == 'lift'){ const t = f.y + f.h; return [A ? {ax:'x', p:[0, t, D], a:-R90} : {ax:'z', p:[D, t, 0], a:-R90}]; }
  if (f.fold){
    // bifold: the first leaf turns on the gable, the second folds back against it (an accordion)
    const {hx, dir, i, fw} = f.fold;
    if (i == 0) return [ac(hx, 0, dir > 0 ? R90 : -R90)];
    return dir > 0 ? [ac(hx + fw, 0, -2*R90), ac(hx, 0, R90)] : [ac(hx - fw, 0, 2*R90), ac(hx, 0, -R90)];
  }
  if (f.k == 'door' || f.glass || f.k == 'glass' || f.k == 'amdoor'){
    const k = (0.5 + DT) / 2;   // the door's face ends 2.5 inside the gable line at 90° (as openMap)
    return f.side == 'L' ? [ac(x + w - k, k, -R90)] : [ac(x + k, k, R90)];
  }
  return null;
}
function moveId(f, u){
  if (UNITS[u.t].L && (f.k == 'door' || f.gut)) return {id:'h' + f.face};          // corner door + its gutter
  if (f.fold) return {id:'fold' + f.fold.hx + ':' + f.fold.i, grp:'fold' + f.fold.hx}; // the two leaves open together
  // single fridge / freezer: the doors in front of the appliance are joined (one appliance door), they open together
  if (u.t == 'tallFridge' && ffOf(u) == '1' && f.y < 18 + FRIDGE.h - 50) return {id:f.face + ':' + f.x + ':' + f.y, grp:'fridge'};
  return {id:f.face + ':' + f.x + ':' + f.y};
}

function frontBoxes(f, u, S, C, B){
  const D = u.D;
  // ash ranges / wood-texture slabs (catalogue): the open grain shows through the paint (gl3d 'ashPaint')
  if ((RANGES[S.style] || {}).grain){ const B0 = B; B = (...q) => { const o = B0(...q); if (o && o.c == C.door) o.gr = 1; return o; }; }
  // map (a along the face, b height, c out of the face) to a local box
  const put = (a0,a1,b0,b1,c0,c1,col,tag) => f.face=='A' ? B(a0,a1,b0,b1,D+c0,D+c1,col,tag) : B(D+c0,D+c1,b0,b1,a0,a1,col,tag);
  const ms = S.anim && !S.bare ? moveSteps(f, u) : null, mv = ms ? Object.assign(moveId(f, u), {s:ms}) : null;
  const hr = S.open && UNITS[u.t].L && (f.k == 'door' || f.gut) ? hingeRot(f.face, u) : null;
  const om = S.open && !hr ? openMap(f, u) : null;
  const box = mv ? (...q) => { const o = put(...q); if (o) o.mv = mv; return o; }
    : hr ? (...q) => { const o = put(...q); if (o) o.rot = hr; return o; }
    : om ? (a0,a1,b0,b1,c0,c1,col,tag) => { const r = om(a0,a1,b0,b1,c0,c1); return put(r[0],r[1],r[2],r[3],r[4],r[5],col,tag); } : put;
  const {x, y, w, h} = f;
  if ((om || S.bare || mv) && f.k == 'drw'){
    // the drawer box behind the front (pulled out when open)
    const dd = Math.min(D - (UNITS[u.t].rvoid || 0) - 40, 500), bh = Math.max(60, h*.7), c0 = -dd, gc = '#d9d6cf', e = S.bare ? -2 : 0;
    box(x+25, x+37, y+15, y+15+bh, c0, e, gc, 'front'); box(x+w-37, x+w-25, y+15, y+15+bh, c0, e, gc, 'front');
    box(x+37, x+w-37, y+15, y+27, c0, e, gc, 'front'); box(x+37, x+w-37, y+15, y+15+bh, c0, c0+12, gc, 'front');
    if (S.bare) box(x+37, x+w-37, y+15, y+15+bh, e-12, e, gc, 'front');
  }
  if ((S.open || S.bare || S.anim || kindOf(u) == 'sink') && (f.k == 'door' || f.k == 'glass') && !f.fold && u.t != 'amFridge') hingeBoxes(f, u, put, S.bare ? null : box);
  if (S.bare && f.k == 'gola' && f.c1 <= 0){ put(f.x, f.x + f.w, f.y, f.y + f.h, f.c0, f.c1, golaColour(S), 'front'); return; }   // the Gola profiles stay (in the carcass notches)
  if (S.bare) return;                                           // no fronts: only the carcass and what is inside
  if ((om || mv) && u.t == 'tallFridge' && f.k == 'door'){
    // integrated fridge: the appliance door is fixed behind the furniture door and opens with it
    const a0 = (u.W - FRIDGE.w)/2, sp = fridgeSplit(u), top = 18 + FRIDGE.h;
    const b0 = Math.max(y, 18), b1 = Math.min(y + h, top);
    if (b1 - b0 > 100){
      const lo = sp && b0 < sp - 5 && b1 > sp + 5 ? [[b0, sp - 2], [sp + 2, b1]] : [[b0, b1]];
      lo.forEach(([p, q]) => { box(Math.max(x, a0) + 5, Math.min(x + w, a0 + FRIDGE.w) - 5, p + 4, q - 4, -60, -4, WHITE, 'app');
        box(Math.max(x, a0) + 40, Math.min(x + w, a0 + FRIDGE.w) - 40, p + 60, q - 60, -95, -60, '#e9eeef', 'app'); });
    }
  }
  if (f.k == 'amdoor'){
    box(x, x+w, y, y+h, 0, 30, '#b9bdc0', 'front');
    const hx = f.side == 'L' ? x + 40 : x + w - 40;
    box(hx-8, hx+8, y+h*.25, y+h*.85, 30, 70, '#8e9396', 'handle');
    if (f.side == 'R') box(x + w*.25, x + w*.7, y + h*.55, y + h*.72, 30, 32, '#3a3d40', 'front');   // water dispenser
    return;
  }
  if (f.k == 'blank'){ box(x, x+w, y, y+h, 0, DT, C.carc, 'front'); return; }
  if (f.k == 'gola'){ box(x, x+w, y, y+h, f.c0, f.c1, golaColour(S), 'front'); return; }
  // the wood gutter is fixed to the door on top: it turns with it (hr)
  if (f.k == 'filler'){ box(x, x+w, y, y+h, 0, DT, C.door, 'front'); return; }
  if (f.k == 'ret'){ box(x, x+DT, y, y+h, DT, DT + f.depth, C.door, 'front'); return; }   // return of the L filler
  if (f.k == 'app'){ appRects(f.sub, x, y, w, h).forEach(q => box(q.a0, q.a1, q.b0, q.b1, q.z0, q.z1, q.c, q.tag)); return; }
  if (f.k == 'oven'){
    box(x, x+w, y, y+h, 0, DT, '#202224', 'front');
    box(x+14, x+w-14, y+h-80, y+h-8, DT, DT+2, STEEL, 'front');
    box(x+40, x+w-40, y+30, y+h-110, DT, DT+1, GLASS, 'front');
    box(x+60, x+w-60, y+h-125, y+h-110, DT+1, DT+26, STEEL, 'handle');
    return;
  }
  const m = rw(S, h, w, f.k);
  if (m > 0 && f.k != 'glass' && (RANGES[S.style] || {}).one){
    // one-piece door (Denis): one board with the panel routed out — no joints between stiles, rails and panel.
    // Drawn as the back layer + the frame on it, every joint face kept square and one texture place (sq, tk)
    const P = (a0, a1, b0, b1, c0, c1, sq) => { const o = box(a0, a1, b0, b1, c0, c1, C.door, 'front'); if (o) Object.assign(o, {sq, tk:'d' + u.id + f.face + x + ':' + y}); };
    P(x, x+w, y, y+h, 0, DT-7, 'z1');
    P(x, x+m, y, y+h, DT-7, DT, 'z0x1'); P(x+w-m, x+w, y, y+h, DT-7, DT, 'z0x0');
    P(x+m, x+w-m, y, y+m, DT-7, DT, 'z0x0x1'); P(x+m, x+w-m, y+h-m, y+h, DT-7, DT, 'z0x0x1');
  } else if (m > 0 && f.k != 'glass'){
    box(x, x+m, y, y+h, 0, DT, C.door, 'front');
    box(x+w-m, x+w, y, y+h, 0, DT, C.door, 'front');
    box(x+m, x+w-m, y, y+m, 0, DT, C.door, 'front');
    box(x+m, x+w-m, y+h-m, y+h, 0, DT, C.door, 'front');
    box(x+m, x+w-m, y+m, y+h-m, 0, DT-7, C.door, 'front');
    // the inner edge of the frame as on the catalogue photo: moulded (ogee, steps down to the panel) or a flat step
    const E = (RANGES[S.style] || {}).edge;
    const ring = (o, s, z) => { const a0 = x+m+o, a1 = x+w-m-o, b0 = y+m+o, b1 = y+h-m-o; if (a1 - a0 < 2*s + 10 || b1 - b0 < 2*s + 10) return;
      box(a0, a0+s, b0, b1, 0, z, C.door, 'front'); box(a1-s, a1, b0, b1, 0, z, C.door, 'front');
      box(a0+s, a1-s, b0, b0+s, 0, z, C.door, 'front'); box(a0+s, a1-s, b1-s, b1, 0, z, C.door, 'front'); };
    if (E == 'step2'){ ring(0, 7, DT-2.5); ring(7, 6, DT-5); }   // two square steps down to the panel (Aylesbury, Denis), also in the room
    // one rounded moulding (Anglesea, Denis): a quarter round 8 wide from the frame face down to the panel
    else if (E == 'round'){ if (S.lite) ring(0, 8, DT-2.5); else [[0, 3, -0.6], [3, 2.5, -2.2], [5.5, 2.5, -4.6]].forEach(([o, s, dz]) => ring(o, s, DT + dz)); }
    else if (E == 'step') ring(0, 10, DT-3.5);
  } else if (f.k == 'glass'){
    const g = Math.max(m, 50);
    box(x, x+g, y, y+h, 0, DT, C.door, 'front'); box(x+w-g, x+w, y, y+h, 0, DT, C.door, 'front');
    box(x+g, x+w-g, y, y+g, 0, DT, C.door, 'front'); box(x+g, x+w-g, y+h-g, y+h, 0, DT, C.door, 'front');
    box(x+g, x+w-g, y+g, y+h-g, 0, DT-8, GLASS, 'glass');
  } else box(x, x+w, y, y+h, 0, DT, C.door, 'front');
  handleBox(f, m, S, C, box);
}

/* Handle positions follow the Gallagher rule: on shaker fronts always on the frame,
   never on the thin centre panel. Doors: vertical on the stile; drawers: top rail;
   lift doors: bottom rail. Slab fronts: same places, measured from the edge. */
function handleSpot(f, m){
  if (f.hp == 'none') return null;
  const {x, y, w, h} = f, sh = m > 0;
  if (f.hp == 'rail') return {vert:0, cx:x + w/2, cy: sh ? y + h - m/2 : (h > 300 ? y + h - 80 : y + h/2)};
  if (f.hp == 'lift') return {vert:0, cx:x + w/2, cy: sh ? y + m/2 : y + 48};
  const cx = f.side == 'L' ? (sh ? x + m/2 : x + 48) : (sh ? x + w - m/2 : x + w - 48);
  const cy = f.hp == 'top' ? y + h - Math.min(160, h*.3) : f.hp == 'bottom' ? y + Math.min(160, h*.3) : y + h/2;
  return {vert:1, cx, cy};
}
function handleBox(f, m, S, C, box){
  if (S.handleType == 'none') return;
  const s = handleSpot(f, m); if (!s) return;
  if (S.handleType == 'knob'){ box(s.cx-16, s.cx+16, s.cy-16, s.cy+16, DT, DT+28, C.handle, 'handle'); return; }
  const L = Math.min(s.vert ? 220 : 260, (s.vert ? f.h : f.w) * .5), t = 6;
  if (s.vert) box(s.cx-t, s.cx+t, s.cy-L/2, s.cy+L/2, DT+20, DT+30, C.handle, 'handle');
  else box(s.cx-L/2, s.cx+L/2, s.cy-t, s.cy+t, DT+20, DT+30, C.handle, 'handle');
  // standoffs
  const p = s.vert ? [[s.cx, s.cy-L/2+18],[s.cx, s.cy+L/2-18]] : [[s.cx-L/2+18, s.cy],[s.cx+L/2-18, s.cy]];
  p.forEach(([a,b]) => box(a-4, a+4, b-4, b+4, DT, DT+20, C.handle, 'handle'));
}

/* Plan footprint (carcass only) in local coordinates */
function extents(u){ return {ex:u.W, ez: UNITS[u.t].L ? (u.W2 || u.W) : u.D}; }

/* Local (x,z) -> world (x,z). r: 0 back on the back wall (front faces +z), 1 back on
   the right wall, 2 back on the front wall, 3 back on the left wall. */
function toWorld(u, lx, lz){
  const {ex, ez} = extents(u);
  switch (u.r & 3){
    case 0: return [u.x + lx, u.z + lz];
    case 1: return [u.x + ez - lz, u.z + lx];
    case 2: return [u.x + ex - lx, u.z + ez - lz];
    default: return [u.x + lz, u.z + ex - lx];
  }
}
function worldBoxes(u, S){
  const cache = new Map();
  return parts(u, S).map(p => {
    const a = toWorld(u, p.x0, p.z0), b = toWorld(u, p.x1, p.z1);
    const o = {x0:Math.min(a[0],b[0]), x1:Math.max(a[0],b[0]), z0:Math.min(a[1],b[1]), z1:Math.max(a[1],b[1]), y0:p.y0 + u.elev, y1:p.y1 + u.elev, c:p.c, tag:p.tag};
    if (p.rot){ const q = toWorld(u, p.rot.px, p.rot.pz); o.rot = {px:q[0], pz:q[1], a:p.rot.a}; }   // toWorld turns by 90° steps: the angle stays
    if (p.mv) o.mv = mvW(p.mv);
    if (p.gr) o.gr = 1;
    // mouldings: how much further the top of the slice stands out on each side, turned with the unit
    if (p.fl){ o.fl = {}; Object.entries(p.fl).forEach(([k, v]) => { const sg = k[1] == '1' ? 1 : -1, d = dirW(k[0] == 'x' ? sg : 0, k[0] == 'z' ? sg : 0);
      o.fl[Math.abs(d[0]) > .5 ? 'x' + (d[0] > 0 ? 1 : 0) : 'z' + (d[1] > 0 ? 1 : 0)] = v; }); }
    // seamless pieces of one board (sq / tk / ga): the faces turned with the unit
    if (p.tk) o.tk = u.id + ':' + p.tk;
    if (p.sq) o.sq = p.sq.replace(/([xz])([01])/g, (_, a, sd) => { const sg = sd == '1' ? 1 : -1, d = dirW(a == 'x' ? sg : 0, a == 'z' ? sg : 0);
      return Math.abs(d[0]) > .5 ? 'x' + (d[0] > 0 ? 1 : 0) : 'z' + (d[1] > 0 ? 1 : 0); });
    if (p.ga != null) o.ga = p.ga == 1 ? 1 : Math.abs(dirW(p.ga == 0 ? 1 : 0, p.ga == 2 ? 1 : 0)[0]) > .5 ? 0 : 2;
    return o;
  });
  function dirW(x, z){ const o0 = toWorld(u, 0, 0), q = toWorld(u, x, z); return [q[0] - o0[0], q[1] - o0[1]]; }
  // a door / drawer that opens (room planner): its steps in room coordinates, its name with the unit's id
  function mvW(m){
    if (cache.has(m)) return cache.get(m);
    const o0 = toWorld(u, 0, 0), dir = (x, z) => { const q = toWorld(u, x, z); return [q[0] - o0[0], q[1] - o0[1]]; };
    const s = m.s.map(q => {
      if (q.ax == 't'){ const d = dir(q.d[0], q.d[2]); return {ax:'t', d:[d[0], q.d[1], d[1]]}; }
      const pw = toWorld(u, q.p[0], q.p[2]), p = [pw[0], q.p[1] + u.elev, pw[1]];
      if (q.ax == 'y') return {ax:'y', p, a:q.a};
      // level axis (lift door): 'x' turns in the (y, z) plane, 'z' in the (y, x) plane; the turned
      // direction tells which one it is in the room, and the sign
      const h = q.ax == 'x' ? dir(0, 1) : dir(1, 0);
      return Math.abs(h[1]) > 0.5 ? {ax:'x', p, a:q.a * Math.sign(h[1])} : {ax:'z', p, a:q.a * Math.sign(h[0])};
    });
    const r = {id:u.id + '|' + m.id, grp:u.id + '|' + (m.grp || m.id), s}; cache.set(m, r); return r;
  }
}
/* world footprint rectangles of the carcass (2 for L units) */
function footprint(u){
  const def = UNITS[u.t], W2 = u.W2 || u.W, rects = [[0, u.W, 0, u.D]];
  if (def.L) rects.push([0, u.D, u.D, W2]);
  return rects.map(([x0,x1,z0,z1]) => { const a = toWorld(u, x0, z0), b = toWorld(u, x1, z1);
    return {x0:Math.min(a[0],b[0]), x1:Math.max(a[0],b[0]), z0:Math.min(a[1],b[1]), z1:Math.max(a[1],b[1])}; });
}
function bbox(u){
  const f = footprint(u);
  return {x0:Math.min(...f.map(r=>r.x0)), x1:Math.max(...f.map(r=>r.x1)), z0:Math.min(...f.map(r=>r.z0)), z1:Math.max(...f.map(r=>r.z1))};
}

/* ---------- front elevation drawing (SVG) for the catalogue ---------- */
function elevationSVG(u, S){
  S = finishOf(u, S);
  const def = UNITS[u.t], C = {door:COLORS.door[S.door][1], handle:COLORS.handle[S.handle][1], top:COLORS.worktop[S.worktop][1], carc:COLORS.carcass[S.carcass][1]};
  const L = !!def.L, W2 = u.W2 || u.W;
  // for L units draw both legs unfolded side by side: leg B on the left, leg A on the right
  const faceW = L ? (W2 + u.W - 2*u.D) : u.W;
  const plinth = (def.layer == 'base' || def.layer == 'tall') ? u.elev : 0, wt = def.layer == 'base' ? S.wt : 0;
  const H = u.H, totH = H + plinth + wt, pad = 70;
  const FS = fronts(u), lm = L ? 0 : 190;         // room on the left for the chain of front heights
  const vbW = faceW + 2*pad + 150 + lm, vbH = totH + 2*pad + 90;
  const Y = y => pad + wt + H - y;           // y from carcass bottom -> svg
  let s = `<svg viewBox="${-pad - lm} 0 ${vbW} ${vbH}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${def.label} front elevation" font-family="Inter,sans-serif">`;
  s += `<rect x="0" y="${Y(H)}" width="${faceW}" height="${H}" fill="${C.carc}" stroke="#0006" stroke-width="2"/>`;
  if (plinth) s += `<rect x="0" y="${Y(0)}" width="${faceW}" height="${plinth}" fill="${C.door}" opacity=".8" stroke="#0005" stroke-width="2"/>`;
  if (wt) s += `<rect x="-10" y="${Y(H) - wt}" width="${faceW + 20}" height="${wt}" fill="${C.top}" stroke="#0005" stroke-width="2"/>`;
  if (wt && (kindOf(u) == 'hob' || kindOf(u) == 'ovenBase')){ const hw = Math.min(590, u.W - 60); s += `<rect x="${(u.W - hw)/2}" y="${Y(H) - wt - 8}" width="${hw}" height="8" fill="${BLACK}"/>`; }
  FS.forEach(f => {
    // unfold: leg B (seen from the front, its corner is on the right) on the left, leg A on the right
    const x = !L ? f.x : f.face == 'B' ? (W2 - f.x - f.w) : (W2 - u.D + f.x - u.D);
    const side = L && f.face == 'B' ? (f.side == 'L' ? 'R' : 'L') : f.side;   // leg B is drawn mirrored
    s += frontSVG(Object.assign({}, f, {x, side}), S, C, Y);
  });
  if (!L){   // left side: chain of the front heights, lighter than the unit height on the right
    const seen = new Set();
    FS.filter(f => SIZED.has(f.k)).forEach(f => { const k = f.y + '/' + f.h; if (seen.has(k)) return; seen.add(k);
      s += dimVL(-40, Y(f.y + f.h), Y(f.y), mm(f.h) + (f.blind ? ' blind' : '')); });
  }
  if (L){ const cx = W2 - u.D; s += `<path d="M${cx} ${Y(H)}V${Y(0)}" stroke="#c0392b" stroke-width="3" stroke-dasharray="14 10"/><text x="${cx}" y="${Y(H) - wt - 16}" text-anchor="middle" font-size="34" fill="#c0392b">corner</text>`; }
  // dimensions
  const dy = Y(0) + plinth + 50;
  s += dimH(0, faceW, dy, L ? `${W2} + ${u.W} (L)` : `${u.W}`);
  s += dimV(faceW + 60, Y(H), Y(0), `${H}`);
  if (plinth) s += dimV(faceW + 60, Y(0), Y(0) + plinth, `${plinth}`, 1);
  return s + '</svg>';
}
function frontSVG(f, S, C, Y){
  const {x, w, h} = f, y = Y(f.y + f.h);
  if (f.k == 'gola') return `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${golaColour(S)}" stroke="#0007" stroke-width="2"/>`;
  if (f.k == 'blank') return `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${C.carc}" stroke="#0005" stroke-width="2"/>`;
  if (f.k == 'amdoor'){ const hx = f.side == 'L' ? x + 32 : x + w - 48;
    return `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#b9bdc0" stroke="#0007" stroke-width="2"/><rect x="${hx}" y="${y + h*.15}" width="16" height="${h*.6}" rx="8" fill="#8e9396"/>` +
      (f.side == 'R' ? `<rect x="${x + w*.25}" y="${y + h*.28}" width="${w*.45}" height="${h*.17}" fill="#3a3d40"/>` : ''); }
  if (f.k == 'ret') return `<rect x="${x}" y="${y}" width="${DT}" height="${h}" fill="${shade(C.door, .75)}" stroke="#0007" stroke-width="2"/><text x="${x + 9}" y="${y - 8}" text-anchor="middle" font-size="26" fill="#9c6446">↑${f.depth}</text>`;
  if (f.k == 'filler' && f.blind) return `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${C.door}" stroke="#0006" stroke-width="2"/>`;
  if (f.k == 'filler') return `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${C.door}" stroke="#0006" stroke-width="2"/><path d="M${x} ${y}l${w} ${h}M${x} ${y+h}l${w} ${-h}" stroke="#0003" stroke-width="2"/>`;
  if (f.k == 'app') return appRects(f.sub, x, f.y, w, h).map(q => `<rect x="${q.a0}" y="${Y(q.b1)}" width="${q.a1 - q.a0}" height="${q.b1 - q.b0}" ${q.tag == 'handle' ? 'rx="7"' : ''} fill="${q.c}" ${q.z0 == 0 ? 'stroke="#000" stroke-width="2"' : ''}/>`).join('');
  if (f.k == 'oven') return `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#202224" stroke="#000" stroke-width="2"/><rect x="${x+14}" y="${y+8}" width="${w-28}" height="72" fill="${STEEL}"/><rect x="${x+40}" y="${y+110}" width="${w-80}" height="${h-140}" rx="8" fill="${GLASS}"/><rect x="${x+60}" y="${y+112}" width="${w-120}" height="14" rx="7" fill="${STEEL}"/>`;
  let s = `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${C.door}" stroke="#0006" stroke-width="2"/>`;
  const m = rw(S, h, w, f.k);
  if (f.k == 'glass'){ const g = Math.max(m, 50); s += `<rect x="${x+g}" y="${y+g}" width="${w-2*g}" height="${h-2*g}" fill="${GLASS}" opacity=".85"/>`; }
  else {
    // wood grain (ash / oak ranges, wood-look boards): faint lines along the stiles and the panel
    if ((RANGES[S.style] || {}).grain || /Oak|Hickory/.test(COLORS.door[S.door][0])){
      let g = ''; for (let gx = x + 9; gx < x + w - 4; gx += 13 + ((gx * 7) % 11)) g += `M${gx} ${y + 3}V${y + h - 3}`;
      s += `<path d="${g}" stroke="#000" stroke-opacity=".07" stroke-width="2"/>`;
    }
    if (m > 0 && h - 2*m > 8) s += `<rect x="${x+m}" y="${y+m}" width="${w-2*m}" height="${h-2*m}" fill="#000" opacity=".08"/><path d="M${x+m} ${y+h-m}V${y+m}H${x+w-m}" stroke="#000" stroke-opacity=".35" stroke-width="4" fill="none"/><path d="M${x+m} ${y+h-m}H${x+w-m}V${y+m}" stroke="#fff" stroke-opacity=".35" stroke-width="3" fill="none"/>`;
    // the inner edge as in the catalogue: moulded (ogee) = lines stepping in, step = one flat step
    const E = (RANGES[S.style] || {}).edge;
    const line = (o, op) => { const a = x+m+o, b = y+m+o, ww = w-2*m-2*o, hh = h-2*m-2*o; return ww > 20 && hh > 20 ?
      `<path d="M${a} ${b+hh}V${b}H${a+ww}" stroke="#000" stroke-opacity="${op}" stroke-width="2.5" fill="none"/><path d="M${a} ${b+hh}H${a+ww}V${b}" stroke="#fff" stroke-opacity="${op}" stroke-width="2" fill="none"/>` : ''; };
    if (m > 0 && E == 'step2') s += line(7, .35) + line(13, .35);
    if (m > 0 && E == 'step') s += line(10, .35);
    if (m > 0 && E == 'round' && w - 2*m > 40 && h - 2*m > 40){   // one rounded moulding: light on the top / left, shade where it meets the panel
      const a = x+m, b = y+m, ww = w-2*m, hh = h-2*m;
      s += `<rect x="${a+4}" y="${b+4}" width="${ww-8}" height="${hh-8}" fill="none" stroke="#fff" stroke-opacity=".3" stroke-width="5"/>` + line(8, .3); }
  }
  if (S.handleType != 'none'){
    const p = handleSpot(f, m);
    if (p){
      const cx = p.cx, cy = Y(p.cy);
      if (S.handleType == 'knob') s += `<circle cx="${cx}" cy="${cy}" r="15" fill="${C.handle}" stroke="#0004" stroke-width="2"/>`;
      else { const L = Math.min(p.vert ? 220 : 260, (p.vert ? h : w) * .5);
        s += p.vert ? `<rect x="${cx-7}" y="${cy-L/2}" width="14" height="${L}" rx="7" fill="${C.handle}" stroke="#0003" stroke-width="2"/>`
                    : `<rect x="${cx-L/2}" y="${cy-7}" width="${L}" height="14" rx="7" fill="${C.handle}" stroke="#0003" stroke-width="2"/>`; }
    }
  }
  return s;
}
function dimH(x0, x1, y, t){ return `<path d="M${x0} ${y}H${x1}M${x0} ${y-14}V${y+14}M${x1} ${y-14}V${y+14}" stroke="var(--mute)" stroke-width="2"/><text x="${(x0+x1)/2}" y="${y-12}" text-anchor="middle" font-size="40" font-weight="600" fill="var(--ink)">${t}</text>`; }
const SIZED = new Set(['door', 'drw', 'glass', 'lift', 'filler']);
const mm = v => String(Math.round(v * 10) / 10);
function dimVL(x, y0, y1, t){ return `<path d="M${x} ${y0}V${y1}M${x-10} ${y0}H${x+10}M${x-10} ${y1}H${x+10}" stroke="var(--mute)" stroke-width="1.5" opacity=".8"/><text x="${x-12}" y="${(y0+y1)/2+10}" text-anchor="end" font-size="28" fill="var(--mute)">${t}</text>`; }
function dimV(x, y0, y1, t, small){ return `<path d="M${x} ${y0}V${y1}M${x-14} ${y0}H${x+14}M${x-14} ${y1}H${x+14}" stroke="var(--mute)" stroke-width="2"/><text x="${x+16}" y="${(y0+y1)/2+14}" font-size="${small?30:40}" font-weight="${small?400:600}" fill="${small?'var(--mute)':'var(--ink)'}">${t}</text>`; }

window.GU = {finishRun, CORNICE, PELMET, FF_TYPES, topBoxDoor, TB_LIFT_MAX, bifoldDoors, blindParts, hasSingleDoor, G, DT, COLORS, RANGES, GOLA_C, kindOf, drawerSets, drawerSet, drawerSetLabel, zoneOf, finishOf, fronts, parts, worldBoxes, footprint, bbox, extents, toWorld, elevationSVG, ovenOf, ovenKind, ovenLabel, doorOptions, doorsOf, ffOf, cornerHandle, shelfPlan, shelfInfo, hingeYs, doorKey, doorLabel, cornerCalc, cornerLeg, CV, displayDoors};
})();
