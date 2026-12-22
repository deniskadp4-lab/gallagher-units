(function(){
'use strict';
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt = v => Number.isInteger(v) ? String(v) : String(Math.round(v*10)/10);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const KEY = 'gkUnits1';

/* ---------- state ---------- */
const DEF = {
  tab:'units',
  S:{style:'shaker', door:'sage', handleType:'bar', handle:'brass', worktop:'quartzW', carcass:'kr5507', wall:'cream', floor:'oak', wt:40, plinth:150, wallAuto:true, wallTop:2295},
  room:{L:4000, W:3000, H:2400},
  cat:{t:'base', sz:{}},
  units:null, sel:null, vm:'both', seq:1
};
let st = JSON.parse(JSON.stringify(DEF));
try { const s = JSON.parse(localStorage.getItem(KEY) || 'null'); if (s) st = Object.assign(st, s, {S:Object.assign({}, DEF.S, s.S), room:Object.assign({}, DEF.room, s.room)}); } catch(e){}
let saveT = 0;
/* undo / redo in the room planner: kitchens (as text) before each change, see record() */
const hist = {on:false, undo:[], redo:[], last:'', key:'', tag:null, lastTag:null, at:0, mark:null};
const save = () => { record(); clearTimeout(saveT); saveT = setTimeout(() => { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch(e){} }, 250); };
const S = () => st.S;
/* "Photo": a high-quality picture of the 3D view, shown big with a Save button */
function takePhoto(view, name){
  if (!view){ toast('3D is not available here'); return; }
  toast('Making the photo…', 4000);
  setTimeout(() => {
    let url = null; try { url = view.photo(); } catch(err){ console.error(err); }
    if (!url){ toast('Sorry, the photo did not work on this device'); return; }
    let box = $('photoBox');
    if (!box){ box = document.createElement('div'); box.id = 'photoBox'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', 'Photo'); document.body.appendChild(box);
      box.addEventListener('click', e => { if (e.target == box || e.target.id == 'photoClose') box.hidden = true; });
      document.addEventListener('keydown', e => { if (e.key == 'Escape' && !box.hidden) box.hidden = true; }); }
    const d = new Date(), file = `Gallagher ${name} ${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}.jpg`;
    box.innerHTML = `<div class="pbody"><img src="${url}" alt="Photo of the 3D view"><div class="pbar">
      <a class="btn" href="${url}" download="${esc(file)}">Save image</a><button class="btn ghost" id="photoClose" type="button">Close</button></div></div>`;
    box.hidden = false; toast('Photo ready', 1500);
  }, 60);
}
function toast(t, ms){ const el = $('toast'); el.textContent = t; el.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.remove('on'), ms || 2200); }

/* sizes of a type in the catalogue (what "Add" uses) */
function catSize(t){
  const d = UNITS[t], s = st.cat.sz[t] || {};
  const o = {t, W: s.W ?? d.w[2], H: s.H ?? d.h[2], D: s.D ?? d.d[2], W2: d.w2 ? (s.W2 ?? d.w2[2]) : undefined};
  if (d.fil) o.fil = s.fil ?? d.fil[2];
  if (d.pnl) o.pnl = s.pnl ?? d.pnl[2];
  if (d.oven){ o.oven = s.oven; o.ovenKind = s.ovenKind; }
  if (d.doorSel) o.doors = s.doors;
  if (d.ff) o.ff = s.ff ?? '70';
  if (d.dl) o.dl = s.dl;
  if (d.L){ o.gut = s.gut ?? 'wood'; o.over = s.over ?? 'A'; o.hinge = s.hinge ?? 180; o.dir = s.dir ?? 'unit'; o.hd = s.hd; o.DA = s.DA; o.DB = s.DB; }
  if (d.nd){ o.nd = s.nd; o.gl = s.gl ?? d.gl[2]; if (s.fs) o.fs = s.fs; }
  if (t == 'topBox' && s.tb) o.tb = s.tb;
  return fixSize(o);
}
/* keep sizes inside the rules: fixed heights only from the list, fixed depth, widths in range */
function fixSize(u){
  const d = UNITS[u.t];
  if (!(d.L && u.dir == 'door')){ u.W = clamp(u.W, d.w[0], d.w[1]); if (d.w2 && u.W2 != null) u.W2 = clamp(u.W2, d.w2[0], d.w2[1]); }
  if (d.hFixed && !d.hStd.includes(u.H)) u.H = d.h[2];
  if (d.nd && d.nd[0] == d.nd[1]) u.nd = d.nd[0];
  if (d.dFixed) u.D = d.d[2];
  if (d.L){ u.gut ??= 'wood'; u.over ??= 'A'; u.hinge ??= 180; u.dir ??= 'unit';
    // Corner Unit Calculator, "Start from door size": the doors stay, the unit follows (not clamped: a warning shows instead)
    if (u.dir == 'door' && u.DA != null && u.DB != null){ const r1 = x => Math.round(x*10)/10; u.W = r1(GU.cornerLeg(u, 'A', u.DA)); u.W2 = r1(GU.cornerLeg(u, 'B', u.DB)); }
  }
  return u;
}
/* the line the wall units finish on: the top of the tall units (same height as in Oven tall units) */
function wallLine(){
  if (!S().wallAuto) return S().wallTop;
  const t = units().filter(u => UNITS[u.t].ovenH).map(u => S().plinth + u.H);
  return t.length ? Math.max(...t) : S().plinth + UNITS.tallLarder.h[2];
}
function elevOf(u){
  const d = UNITS[u.t];
  if (d.layer == 'counter') return S().plinth + 720 + S().wt;     // stands on the worktop of a 720 base unit
  if (d.layer == 'floor') return 0;                                 // free-standing appliance on its own feet
  if (d.layer != 'wall') return S().plinth;
  if (u.ey != null) return u.ey;
  return Math.min(wallLine(), st.room.H) - u.H;
}
function prep(u){ u.elev = elevOf(u); return u; }
/* vertical range a unit takes, with plinth and worktop */
function yRange(u){ const d = UNITS[u.t]; prep(u);
  return (d.layer == 'wall' || d.layer == 'counter' || d.layer == 'floor') ? [u.elev, u.elev + u.H] :[0, u.elev + u.H + (d.layer == 'base' ? S().wt : 0)]; }

/* ---------- tabs ---------- */
function setTab(t){
  st.tab = t; save();
  document.querySelectorAll('nav button').forEach(b => b.setAttribute('aria-pressed', b.dataset.tab == t));
  document.querySelectorAll('main > section').forEach(s => s.classList.toggle('on', s.id == t));
  if (t == 'room'){ ensureView(); redrawRoom(true); }
  if (t == 'orders') renderOrders();
  orderTag();
}
document.querySelectorAll('nav button').forEach(b => b.onclick = () => setTab(b.dataset.tab));

/* ---------- finish controls (shared) ---------- */
/* door range <select>: grouped by supplier; first = "same as ..." when given */
function rangeSelect(attr, v, same){
  const by = {}; Object.entries(GU.RANGES).forEach(([k, r]) => (by[r.sup] = by[r.sup] || []).push([k, r]));
  return `<select ${attr}>${same ? `<option value="" ${!v ? 'selected' : ''}>${esc(same)}</option>` : ''}` +
    Object.entries(by).map(([sup, list]) => `<optgroup label="${esc(sup)}">` + list.map(([k, r]) =>
      `<option value="${k}" ${k == v ? 'selected' : ''}>${esc(r.name)}${r.rail ? ' — ' + r.rail + ' rail' : r.kind == 'slab' && r.sup != 'Generic' ? ' — slab' : ''}</option>`).join('') + '</optgroup>').join('') + '</select>';
}
/* door colours allowed for a range (all for the generic ones) */
function coloursFor(style){
  const R = GU.RANGES[style] || {}, all = Object.entries(GU.COLORS.door);
  return R.pal ? all.filter(([, c]) => R.pal.includes(c[2])) : all;
}
/* colour swatches, grouped; data-sw = setting to change (or "u:<field>" for one unit) */
function swatches(key, v, style, same){
  const groups = {}; coloursFor(style).forEach(([k, c]) => (groups[c[2]] = groups[c[2]] || []).push([k, c]));
  return `<div class="sws">${same ? `<button type="button" class="sw same" data-sw="${key}" data-v="" aria-pressed="${!v}" title="${esc(same)}">=</button>` : ''}` +
    Object.entries(groups).map(([g, list]) => `<span class="swg">${esc((window.DOOR_GROUPS || {})[g] || g)}</span>` +
      list.map(([k, c]) => `<button type="button" class="sw" data-sw="${key}" data-v="${k}" aria-pressed="${k == v}" title="${esc(c[0])}" style="background:${c[1]}"></button>`).join('')).join('') + '</div>';
}
const ZONES = [['', 'Base units'], ['W', 'Wall units (and units on the worktop)'], ['T', 'Tall units']];
function doorsHTML(){
  const s = S(), C = GU.COLORS.door;
  return ZONES.map(([z, name]) => {
    const st_ = s['style' + z] || '', dv = s['door' + z] || '', eff = st_ || s.style, effDoor = dv || s.door, R = GU.RANGES[eff] || {};
    return `<div class="zone"><b>${name}</b>
      ${rangeSelect(`data-fin="style${z}"`, z ? st_ : s.style, z ? 'Same door as base units' : '')}
      ${swatches('door' + z, z ? dv : s.door, eff, z ? 'Same colour as base units' : '')}
      <p class="hint" style="margin:3px 0 0">${esc(R.name || '')}${R.sup && R.sup != 'Generic' ? ' (' + esc(R.sup) + ')' : ''}${R.mat ? ' · ' + esc(R.mat) : ''} · <b>${esc((C[effDoor] || C.sage)[0])}</b>${z && !dv ? ' (as base)' : ''}</p></div>`;
  }).join('');
}
/* the finished kitchen (3D of the room only): end panels, cornice, pelmet, LED. Kept in the plan only when it is
   not the usual setting, so plans saved before are not "changed". Day / evening is only a view (st.light). */
const LOOK0 = {ends:true, cornice:'', pelmet:'', led:true};
const lookOf = s => { const o = {}; Object.keys(LOOK0).forEach(k => o[k] = s[k] === undefined ? LOOK0[k] : s[k]); return o; };
function lookHTML(){
  const o = lookOf(S()), opt = (L, v) => L.map(([k, n]) => `<option value="${k}" ${k == v ? 'selected' : ''}>${esc(n)}</option>`).join('');
  const prof = P => [['', 'None']].concat(Object.entries(P).map(([k, p]) => [k, p.name]));
  return `<div class="row">
    <div><label class="f" for="lkEnds">End panels</label><select id="lkEnds" data-look="ends">${opt([['1', '18 mm, door colour'], ['', 'None']], o.ends ? '1' : '')}</select></div>
    <div><label class="f" for="lkLed">Lights under wall units</label><select id="lkLed" data-look="led">${opt([['1', 'LED strip'], ['', 'None']], o.led ? '1' : '')}</select></div>
    <div><label class="f" for="lkCo">Cornice</label><select id="lkCo" data-look="cornice">${opt(prof(GU.CORNICE), o.cornice)}</select></div>
    <div><label class="f" for="lkPe">Pelmet</label><select id="lkPe" data-look="pelmet">${opt(prof(GU.PELMET), o.pelmet)}</select></div>
    <div><label class="f" for="lkLight">Room light</label><select id="lkLight" data-look="light">${opt([['day', 'Day'], ['evening', 'Evening']], st.light || 'day')}</select></div></div>
    <p class="hint" id="lookNote"></p>`;
}
function setLook(k, v){
  if (k == 'light'){ st.light = v; save(); }
  else { const val = k == 'ends' || k == 'led' ? !!v : v; if (val === LOOK0[k]) delete S()[k]; else S()[k] = val; save(); }
  drawLook(); redrawRoom(true);
}
function drawLook(){
  $('finishLook').innerHTML = lookHTML(); lookNote();
  const ev = st.light == 'evening'; $('lightBtn').setAttribute('aria-pressed', ev); $('lightBtn').textContent = ev ? 'Day light' : 'Evening light';
}
/* how many panels, and what does not fit */
function lookNote(){
  const el = $('lookNote'); if (!el) return; const o = lookOf(S()), F = lastRun, U = units(); let t = 'For the look of the 3D only: not in the printed plan. ';
  if (F && o.ends){ const L = Object.values(F.ends).flatMap(e => [e.a.k, e.b.k]), n = L.filter(k => k == 'panel').length, m = L.filter(k => k == 'skin').length;
    t += `${n} end panel${n == 1 ? '' : 's'} (18 mm each, outside the unit size).`;
    if (m) t += ` ${m} side${m == 1 ? '' : 's'} next to a lower or shallower unit only in the door colour: leave 18 mm there if you fit a panel.`; }
  if (F && o.cornice && U.some(u => /wall|tall/.test(UNITS[u.t].layer)) && !Object.values(F.ends).some(e => e.co)) t += ` The cornice needs ${GU.CORNICE[o.cornice].h} mm free above the units: there is not enough height.`;
  el.textContent = t;
}
document.addEventListener('change', e => { const k = e.target.dataset && e.target.dataset.look; if (k) setLook(k, e.target.value); });
function finishHTML(){
  const C = GU.COLORS, s = S();
  const sel = (id, obj, v) => `<select data-fin="${id}">` + Object.entries(obj).map(([k,[n]]) => `<option value="${k}" ${k==v?'selected':''}>${esc(n)}</option>`).join('') + '</select>';
  return `${doorsHTML()}<div class="row">
    <div><label class="f">Handle</label><select data-fin="handleType">${[['bar','Bar'],['knob','Knob'],['none','None']].map(([k,n])=>`<option value="${k}" ${k==s.handleType?'selected':''}>${n}</option>`).join('')}</select></div>
    <div><label class="f">Handle colour</label>${sel('handle', C.handle, s.handle)}</div>
    <div><label class="f">Worktop</label>${sel('worktop', C.worktop, s.worktop)}</div>
    <div><label class="f">Carcass</label>${sel('carcass', C.carcass, s.carcass)}</div>
    <div><label class="f">Walls</label>${sel('wall', C.wall, s.wall)}</div>
    <div><label class="f">Floor</label>${sel('floor', C.floor, s.floor)}</div></div>`;
}
/* keep a door colour that the chosen range comes in; otherwise its first colour */
function fitColour(styleKey, doorKey){
  const s = S(), style = s[styleKey] || s.style, ok = coloursFor(style).map(([k]) => k);
  if (s[doorKey] && !ok.includes(s[doorKey])) s[doorKey] = ok[0];
  if (!s[doorKey] && doorKey != 'door' && !ok.includes(s.door)) s[doorKey] = ok[0];   // "same as base" not possible
}
document.addEventListener('change', e => {
  const k = e.target.dataset && e.target.dataset.fin; if (!k) return;
  S()[k] = e.target.value;
  if (/^style/.test(k)){ const z = k.slice(5); fitColour(k, 'door' + z); if (!z) ['W', 'T'].forEach(z2 => { if (!S()['style' + z2]) fitColour('style' + z2, 'door' + z2); }); }
  save(); refreshFinish();
});
document.addEventListener('click', e => {
  const b = e.target.closest && e.target.closest('[data-sw]'); if (!b) return;
  const k = b.dataset.sw, v = b.dataset.v;
  if (k.startsWith('u:')){ const L = picked().map(byId); if (!L.length) return; const f = k.slice(2); L.forEach(u => { if (v) u[f] = v; else delete u[f]; }); save(); redrawRoom(true); return; }
  S()[k] = v; save(); refreshFinish();
});
function refreshFinish(){
  if ($('finishRoom')) $('finishRoom').innerHTML = finishHTML();
  drawLook();
  renderCat(); redrawRoom(true);
}

/* ---------- units catalogue ---------- */
function renderTypes(){
  let h = '', g = '';
  Object.entries(UNITS).forEach(([k, d]) => {
    if (d.group != g){ g = d.group; h += `<h4>${esc(g)}</h4>`; }
    h += `<button data-t="${k}" aria-pressed="${k == st.cat.t}">${esc(d.label)}</button>`;
  });
  $('typeList').innerHTML = h;
  $('typeList').querySelectorAll('button').forEach(b => b.onclick = () => { st.cat.t = b.dataset.t; save(); renderTypes(); renderCat(); });
}
function sizeControls(t, sz, scope){
  const d = UNITS[t];
  const chips = (field, list, v) => list.map(x => `<button class="chip" data-${scope}="${field}" data-v="${x}" aria-pressed="${x == v}">${x}</button>`).join('');
  const quickW = (d.wq || [300,400,450,500,600,800,900,1000]).filter(x => x >= d.w[0] && x <= d.w[1]);
  const hLabel = d.ovenH ? 'Height — as in Oven tall units (+ legs)' : d.hFixed ? 'Height' : d.layer == 'floor' ? 'Height — typical models' : 'Height — standard heights';
  let h = `<label class="f">${hLabel}</label><div class="chips">${chips('H', d.hStd, sz.H)}</div>`;
  if (t == 'topBox'){ const tb = GU.topBoxDoor(sz), canLift = sz.H <= GU.TB_LIFT_MAX;
    h += `<label class="f">Door</label><div class="chips"><button class="chip" data-${scope}="tb" data-v="lift" aria-pressed="${tb == 'lift'}" ${canLift ? '' : 'disabled'}>Lift-up (D40)</button><button class="chip" data-${scope}="tb" data-v="hinged" aria-pressed="${tb == 'hinged'}">Hinged</button></div>
      <p class="hint">${tb == 'lift' ? `One lift-up door (D40) ${sz.H - 5} × ${sz.W - 4}, across the whole unit. Allow 140 above the unit to open it.` : `${sz.W > 650 ? 2 : 1} hinged door${sz.W > 650 ? 's' : ''}, ${sz.H - 5} high.`}${canLift ? '' : ' Lift-up only up to ' + GU.TB_LIFT_MAX + ' high.'}</p>`;
    const gap = scope == 'sel' ? liftGap(sz) : null;
    if (gap != null && gap < LIFT_CLEAR) h += `<p class="warn">Only ${fmt(Math.max(0, gap))} free above this unit: the lift-up door needs ${LIFT_CLEAR} to open. Put the unit lower, or choose Hinged.</p>`; }
  if (d.hFixed && d.dFixed) h += `<p class="hint">Depth ${d.d[2]} mm (fixed).</p>`;
  else h += `<div class="row">${d.hFixed ? `<div><label class="f">Depth</label><p class="hint" style="margin:6px 0 0">${d.dFixed ? d.d[2] + ' mm (fixed)' : ''}</p></div>` :
      `<div><label class="f" for="${scope}H">Other height (${d.h[0]}–${d.h[1]})</label><input type="number" id="${scope}H" data-${scope}="H" min="${d.h[0]}" max="${d.h[1]}" step="1" value="${sz.H}"></div>`}
    ${d.dFixed ? '' : `<div><label class="f" for="${scope}D">Depth (${d.d[0]}–${d.d[1]})</label><input type="number" id="${scope}D" data-${scope}="D" min="${d.d[0]}" max="${d.d[1]}" step="1" value="${sz.D}"></div>`}</div>
    ${d.dFixed ? '' : `<div class="chips" style="margin-top:5px"><span class="hint" style="margin:0 4px 0 0">Standard depth:</span>${chips('D', [d.d[2]], sz.D)}</div>`}`;
  const doorMode = d.L && sz.dir == 'door';
  if (d.L) h += `<label class="f">Start from</label><div class="chips">${[['unit','Unit size'],['door','Door size']].map(([x, l]) => `<button class="chip" data-${scope}="dir" data-v="${x}" aria-pressed="${sz.dir == x}">${l}</button>`).join('')}</div>`;
  if (doorMode) { /* in door mode the unit widths follow the doors */ }
  else if (d.w[0] == d.w[1]) h += `<p class="hint">Width ${d.w[0]} mm (fixed).</p>`;
  else h += `
    <label class="f" for="${scope}W">Width (${d.w[0]}–${d.w[1]})</label><input type="number" id="${scope}W" data-${scope}="W" min="${d.w[0]}" max="${d.w[1]}" step="1" value="${sz.W}">
    <div class="chips" style="margin-top:5px">${chips('W', quickW, sz.W)}</div>`;
  if (d.w2 && !doorMode) h += `<label class="f" for="${scope}W2">${esc(d.w2Label)} (${d.w2[0]}–${d.w2[1]})</label><input type="number" id="${scope}W2" data-${scope}="W2" min="${d.w2[0]}" max="${d.w2[1]}" step="1" value="${sz.W2}">`;
  if (d.L){
    // Gallagher Corner Unit Calculator: door sizes from the legs, the gutter and the door on top; type a door and the unit follows
    const c = GU.cornerCalc(sz), opt = (field, list, v) => list.map(([x, l]) => `<button class="chip" data-${scope}="${field}" data-v="${x}" aria-pressed="${x == v}">${l}</button>`).join('');
    const out = sz.W < d.w[0] || sz.W > d.w[1] || sz.W2 < d.w2[0] || sz.W2 > d.w2[1];
    if (doorMode) h += `<div class="row"><div><label class="f" for="${scope}dA">Door A width</label><input type="number" id="${scope}dA" data-${scope}="dA" step="0.5" value="${c.DA}"></div>
      <div><label class="f" for="${scope}dB">Door B width</label><input type="number" id="${scope}dB" data-${scope}="dB" step="0.5" value="${c.DB}"></div></div>
      <p class="hint">Door height ${c.Dh} (unit height − 2 top − 2 bottom). <b>Unit A × B = ${sz.W} × ${sz.W2}</b> — it follows the doors.</p>
      ${out ? `<p class="warn">Unit ${sz.W} × ${sz.W2} is outside the usual ${d.w[0]}–${d.w[1]}.</p>` : ''}`;
    else h += `<p class="hint"><b>Doors ${c.DA} + ${c.DB} × ${c.Dh}</b> — they follow the unit size.</p>`;
    h += `
      <label class="f">Gutter</label><div class="chips">${opt('gut', [['none','No gutter'],['wood','Wood (door material)']], sz.gut)}</div>
      <label class="f">Which door is on top</label><div class="chips">${opt('over', [['A','Door A on top'],['B','Door B on top']], sz.over)}</div>
      <label class="f">Handle (one only — that door opens first)</label><div class="chips">${opt('hd', [['L','Left door'],['R','Right door']], GU.cornerHandle(sz))}</div>
      <label class="f">Hinges (opening angle)</label><div class="chips">${opt('hinge', [[110,'110° standard'],[155,'155°'],[180,'180° (crocodile)']], sz.hinge)}</div>`;
  }
  if (d.nd){
    const n = GU.displayDoors(sz);
    const okN = t == 'tallDisplay' ? GU.bifoldDoors(sz.W) : [1,2,3,4];
    h += `<label class="f">Doors</label><div class="chips">${chips('nd', [1,2,3,4].filter(x => x >= d.nd[0] && x <= d.nd[1] && okN.includes(x)), n)}</div>
      ${t == 'tallDisplay' ? `<p class="hint">Each door 297–597 wide (catalogue): 2 doors 600–1200, 3 doors 900–1200, 4 doors 1200.</p>` : ''}
      ${t == 'tallDisplay' && n == 2 ? `<label class="f">The pair folds to</label><div class="chips"><button class="chip" data-${scope}="fs" data-v="L" aria-pressed="${sz.fs != 'R'}">Left</button><button class="chip" data-${scope}="fs" data-v="R" aria-pressed="${sz.fs == 'R'}">Right</button></div>` : ''}
      <label class="f">Glass</label><div class="chips"><button class="chip" data-${scope}="gl" data-v="1" aria-pressed="${sz.gl !== 0}">Glass doors</button><button class="chip" data-${scope}="gl" data-v="0" aria-pressed="${sz.gl === 0}">Plain doors</button></div>
      <p class="hint">${n} door${n > 1 ? 's' : ''}, ${Math.round((sz.W - 4 - GU.G*(n - 1))/n)} mm each.</p>`;
  }
  if (d.pnl) h += `<label class="f" for="${scope}pnl">Panel next to the door (${d.pnl[0]}–${d.pnl[1]})</label><input type="number" id="${scope}pnl" data-${scope}="pnl" min="${d.pnl[0]}" max="${d.pnl[1]}" step="1" value="${sz.pnl}">`;
  if (d.fil) h += `<label class="f" for="${scope}fil">Return filler at 90° (${d.fil[0]}–${d.fil[1]}, usually 35–40)</label><input type="number" id="${scope}fil" data-${scope}="fil" min="${d.fil[0]}" max="${d.fil[1]}" step="1" value="${sz.fil}">
    ${d.pnl ? `<p class="hint">L filler: panel ${sz.pnl} in the front + return ${sz.fil} at 90°, about 40 mm from the door. The first unit of the other run butts against the return, so the doors and handles clear each other.</p>` : ''}`;
  if (d.blind){ const b = GU.blindParts(sz);
    h += `<p class="hint"><b>Blank panel ${b.blank} + panel ${b.pnl} + door ${b.door}</b> (+ 2.5 gaps, 2 at the ends) = unit ${sz.W}. Custom unit: change the width and the door, panel and return stay — the blank panel (carcass board, behind the other run) gets bigger or smaller.</p>`;
    if (sz.W < b.minW) h += `<p class="warn">Too narrow for door ${b.door} + panel ${b.pnl}: make the unit at least ${b.minW}, or the door smaller.</p>`; }
  if (d.oven){
    const L = (window.OVEN_UNITS || []).filter(o => o.H == sz.H), cur = GU.ovenOf(sz);
    if (cur){
      const kinds = [...new Set(L.map(GU.ovenKind))], ck = GU.ovenKind(cur);
      h += `<label class="f" for="${scope}ovk">Oven — from Oven tall units (${sz.H})</label><select id="${scope}ovk" data-${scope}="ovenKind">${kinds.map(k => `<option ${k == ck ? 'selected' : ''}>${esc(k)}</option>`).join('')}</select>
        <label class="f" for="${scope}ovu">Unit layout</label><select id="${scope}ovu" data-${scope}="oven">${L.filter(o => GU.ovenKind(o) == ck).map(o => `<option value="${esc(o.id)}" ${o.id == cur.id ? 'selected' : ''}>${esc(GU.ovenLabel(o))}</option>`).join('')}</select>`;
    }
  }
  if (d.dl){
    const L = GU.drawerSets(sz), cur = GU.drawerSet(sz);
    if (cur) h += `<label class="f">Fronts, top → bottom (Springhill standard sizes)</label><div class="chips">` +
      L.map(o => `<button class="chip" data-${scope}="dl" data-v="${o[0]}" aria-pressed="${o == cur}">${esc(GU.drawerSetLabel(o))}</button>`).join('') + '</div>';
  }
  if (d.ff) h += `<label class="f">Integrated fridge (standard)</label><div class="chips">${GU.FF_TYPES.map(([v, n]) => `<button class="chip" data-${scope}="ff" data-v="${v}" aria-pressed="${GU.ffOf(sz) == v}">${n}</button>`).join('')}</div>`;
  if (d.doorSel){
    const L = GU.doorOptions(sz), cur = GU.doorsOf(sz);
    if (!cur && d.ff) h += `<p class="warn">No standard door set (OS Doors, Uform, Springhill) for this fridge at ${sz.H}. Choose another height.</p>`;
    if (cur && d.ff && GU.ffOf(sz) == '1' && cur.d.length > 1) h += `<p class="hint">Single fridge / freezer: the doors in front of the appliance are joined and open together (one appliance door).</p>`;
    if (cur) h += `<label class="f" for="${scope}drs">Door heights, top → bottom (standard door sizes)</label><select id="${scope}drs" data-${scope}="doors">${L.map(o => `<option value="${GU.doorKey(o)}" ${o == cur ? 'selected' : ''}>${esc(GU.doorLabel(o))}</option>`).join('')}</select>`;
  }
  if (!d.hStd.includes(sz.H)) h += `<p class="warn">${sz.H} is not one of the standard heights.</p>`;
  return h;
}
function bindSize(root, scope, get, set){
  root.querySelectorAll(`[data-${scope}]`).forEach(el => {
    const f = el.dataset[scope];
    if (f == 'oven'){ el.onchange = () => { const o = OVEN_UNITS.find(x => x.id == el.value); set('oven', el.value); set('ovenKind', GU.ovenKind(o)); }; return; }
    if (f == 'doors'){ el.onchange = () => set('doors', el.value); return; }
    if (f == 'dl'){ el.onclick = () => set('dl', el.dataset.v); return; }
    if (f == 'ovenKind'){ el.onchange = () => { const g = get(), o = OVEN_UNITS.find(x => x.H == g.H && GU.ovenKind(x) == el.value); set('ovenKind', el.value); if (o) set('oven', o.id); }; return; }
    if (f == 'dA' || f == 'dB'){ el.onchange = () => { const v = Math.round((+el.value || 0) * 2) / 2; if (v > 50) set(f == 'dA' ? 'DA' : 'DB', v); }; return; }
    if (f == 'dir'){ el.onclick = () => { const g = get(), v = el.dataset.v; if (v == g.dir) return;
      if (v == 'door'){ const c = GU.cornerCalc(g); set('DA', c.DA); set('DB', c.DB); } set('dir', v); }; return; }
    if (f == 'ff' || f == 'fs' || f == 'tb'){ el.onclick = () => set(f, el.dataset.v); return; }
    if (f == 'gut' || f == 'over' || f == 'hd'){ el.onclick = () => set(f, el.dataset.v); return; }
    if (f == 'hinge'){ el.onclick = () => set(f, +el.dataset.v); return; }
    const apply = v => { const d = UNITS[get().t], r = f == 'W2' ? d.w2 : d[f] || d[f.toLowerCase()]; v = Math.round(clamp(v === '' || isNaN(+v) ? r[2] : +v, r[0], r[1])); set(f, v); };
    if (el.tagName == 'BUTTON') el.onclick = () => apply(el.dataset.v);
    else el.onchange = () => apply(el.value);
  });
}
function renderCat(){
  const t = st.cat.t, d = UNITS[t], sz = catSize(t);
  const u = prep(Object.assign({t, r:0, x:0, z:0}, sz));
  const shelf = sz.D - d.rvoid - 18;
  $('catMain').innerHTML = `<h2>${esc(d.label)}</h2>
   <div style="display:flex;flex-direction:column;gap:14px">
    <div class="card"><h3>Size</h3>${sizeControls(t, sz, 'cat')}
      <div class="btns" style="margin-top:12px"><button class="btn" id="catAdd">+ Add to room</button></div></div>
    <div class="card"><h3>Carcass</h3><table class="info">
      <tr><td>Width</td><td>${sz.W}${d.w2 && d.L ? ' + ' + sz.W2 : ''} mm</td></tr>
      ${d.blind ? (b => `<tr><td>Door</td><td>${b.door} mm</td></tr><tr><td>Panel next to the door</td><td>${b.pnl} mm</td></tr><tr><td>Blank panel</td><td>${b.blank} mm (carcass board)</td></tr>`)(GU.blindParts(sz)) : ''}
      <tr><td>Height</td><td>${sz.H} mm</td></tr><tr><td>Depth</td><td>${sz.D} mm</td></tr>
      ${['sink','hob','ovenBase'].includes(GU.kindOf(sz)) && !d.L ? `<tr><td>Top front</td><td>${d.gola ? 'Gola profile' : 'aluminium bar'}</td></tr>` : ''}
      ${d.layer == 'floor' ? '' : GU.kindOf(sz) == 'sink' ? `<tr><td>Back</td><td>no solid back: removable panel ${sz.H - 315} high, on clips</td></tr>` : GU.kindOf(sz) == 'ovenBase' ? `<tr><td>Back</td><td>no solid back</td></tr>` : `<tr><td>Solid back</td><td>18 mm, same board as carcass</td></tr>`}
      <tr><td>Rear void</td><td>${d.rvoid} mm</td></tr><tr><td>Shelf depth</td><td>${shelf} mm</td></tr>
      ${GU.shelfInfo(u) ? `<tr><td>Shelves</td><td>${esc(GU.shelfInfo(u))}</td></tr>` : ''}
      ${d.L ? `<tr><td>Bottom, top, shelves</td><td>one L panel each, cut on the CNC (16 bit, R8 in the inside corner)</td></tr>` : ''}
      ${d.layer == 'base' || d.layer == 'tall' ? `<tr><td>On legs / plinth</td><td>${S().plinth} mm</td></tr>` : ''}
      ${d.layer == 'floor' ? `<tr><td>Stands on</td><td>the floor, own feet (no plinth)</td></tr>` : ''}
      ${d.layer == 'counter' ? `<tr><td>Stands on</td><td>the worktop (no plinth)</td></tr>` : ''}
      ${d.dl && GU.drawerSet(sz) ? `<tr><td>Fronts</td><td>${esc(GU.drawerSetLabel(GU.drawerSet(sz)))}</td></tr>` : ''}
      ${d.fil ? `<tr><td>Filler next to the door</td><td>${sz.fil} mm</td></tr>` : ''}
      ${d.L ? (c => `<tr><td>Door A</td><td>${c.DA} × ${c.Dh} mm</td></tr><tr><td>Door B</td><td>${c.DB} × ${c.Dh} mm</td></tr>`)(GU.cornerCalc(sz)) : ''}</table>
      ${d.L ? `<details class="hint" open><summary>Working (Corner Unit Calculator)</summary>${GU.cornerCalc(sz).work.map(w => `<div>${esc(w)}</div>`).join('')}</details>` : ''}
      <p class="hint">Sizes: ${esc(UNIT_SOURCE)}. Front layout in the drawing is for the look only.</p>
      ${d.note ? `<p class="hint">${esc(d.note)}</p>` : ''}</div>
    <div class="card"><h3>Finish</h3>${finishHTML()}</div>
   </div>
   <div class="draw"><div class="chips" id="catView">${[['draw','Drawing'],['3d','3D']]
      .map(([k, l]) => `<button class="chip" data-cv="${k}" aria-pressed="${catMode() == k}">${l}</button>`).join('')}${catMode() == '3d' ? `<button class="chip" id="catOpenAll" type="button" title="Open or close every door and drawer"${st.cat.bare ? ' disabled' : ''}>Open / close all</button><button class="chip" id="catBare" type="button" aria-pressed="${!!st.cat.bare}" title="Take the doors and drawer fronts off">No doors</button><button class="btn small" id="catPhoto" type="button" title="High-quality picture you can save">Photo</button>` : ''}</div>
     ${catMode() == '3d' ? `<p class="hint" style="margin:0">${st.cat.bare ? 'Doors off' : 'Click a door or drawer to open or close it'} · drag to turn the unit · wheel or pinch to zoom</p>` : ''}
     <div id="catDraw" style="width:100%">${catMode() == 'draw' ? GU.elevationSVG(u, S()) : ''}</div></div>`;
  bindSize($('catMain'), 'cat', () => catSize(t),(f, v) => { st.cat.sz[t] = Object.assign(catSize(t), {[f]:v}); save(); renderCat(); });
  $('catAdd').onclick = () => { addUnit(t); setTab('room'); };
  document.querySelectorAll('#catView .chip[data-cv]').forEach(b => b.onclick = () => { st.cat.view = b.dataset.cv; save(); renderCat(); });
  if ($('catBare')) $('catBare').onclick = () => { st.cat.bare = !st.cat.bare; save(); renderCat(); };
  if ($('catOpenAll')) $('catOpenAll').onclick = () => { if (!catView) return; const g = catView.moverGroups(), open = !g.some(k => catView.isOpen(k));
    g.forEach(k => { catView.openGroup(k, open); catOpen[k] = open; }); };
  if (catMode() == '3d') cat3D(u);
  if ($('catPhoto')) $('catPhoto').onclick = () => takePhoto(catView, UNITS[t].label);
}

/* ---------- units: one unit in 3D. Click a door / drawer: it opens (animated), click again: it shuts (Denis).
   "No doors" takes the fronts off. Old saved modes: fronts / open → 3D, bare → 3D + no doors. ---------- */
let catView = null, catCv = null, catKey = '', catOpen = {};
function catMode(){
  const v = st.cat.view || 'draw';
  if (v == 'bare'){ st.cat.view = '3d'; st.cat.bare = true; }
  else if (v == 'fronts' || v == 'open'){ st.cat.view = '3d'; }
  return st.cat.view == '3d' ? '3d' : 'draw';
}
function cat3D(u){
  if (!catCv){
    catCv = document.createElement('canvas');
    try { catView = new GL3D.View3D(catCv); catView.setHQ(); } catch(err){ console.error(err); catView = null; }
    if (catView) bindCat3D();
  }
  if (!catView){ $('catDraw').innerHTML = '<p class="hint">3D is not available on this computer (WebGL is off).</p>'; return; }
  $('catDraw').appendChild(catCv);
  const s = Object.assign({}, S(), {open:false, anim: !st.cat.bare, bare: !!st.cat.bare});
  const d = UNITS[u.t], L = !!d.L, ex = u.W, ez = L ? u.W2 : d.layer == 'counter' ? 570 : u.D;
  // wall units hang on the wall (top on the wall-units line, as in the room planner), not on the floor
  // a unit on the worktop (bifold) stands on a worktop over base units, as in a kitchen (Denis: look only)
  const counter = d.layer == 'counter';
  const lift = d.layer == 'wall' ? Math.max(0, wallLine() - u.H) : counter ? 720 + S().wt : 0;
  const lm = new Map(), liftMv = m => { if (!lm.has(m)) lm.set(m, Object.assign({}, m, {s:m.s.map(q => q.p ? Object.assign({}, q, {p:[q.p[0], q.p[1] + lift, q.p[2]]}) : q)})); return lm.get(m); };
  const b = GU.parts(u, s).map(q => lift ? Object.assign(q, {y0:q.y0 + lift, y1:q.y1 + lift}, q.mv ? {mv:liftMv(q.mv)} : {}) : q);
  if (counter){ const n = Math.max(1, Math.ceil(u.W / 600)), w = u.W / n, s2 = Object.assign({}, s, {anim:false, bare:false, lite:true});
    let wt = null;   // one worktop over all of them, no joint
    for (let i = 0; i < n; i++) GU.parts({t:'base', W:w, H:720, D:570, r:0, x:0, z:0, elev:S().plinth}, s2).forEach(q => {
      if (q.tag == 'top' && q.y0 >= 719){ wt = wt || Object.assign({}, q, {x0:0, x1:u.W}); return; }
      b.push(Object.assign(q, {x0:q.x0 + i*w, x1:q.x1 + i*w})); });
    if (wt) b.push(wt); }
  const y0 = Math.min(0, ...b.map(q => q.y0));
  const pad = 400;
  catView.setGroup('floor', [{x0:-pad, x1:ex + pad, y0:y0 - 20, y1:y0, z0:-pad, z1:ez + pad + 600, c:'#e4ddd0'}], e => e[1] > y0);
  catView.setGroup('wall', [{x0:-pad, x1:ex + pad, y0:y0, y1:Math.max(...b.map(q => q.y1)) + 200, z0:-20, z1:0, c:'#efe9df'}], e => e[2] > 0);
  if (L) catView.setGroup('wall2', [{x0:-20, x1:0, y0:y0, y1:Math.max(...b.map(q => q.y1)) + 200, z0:-20, z1:ez + pad, c:'#efe9df'}], e => e[0] > 0);
  else catView.setGroup('wall2', []);
  catView.setGroup('unit', b);
  // the same unit, only bigger / another colour: the doors that were open stay open
  const key0 = [u.t, u.W, u.W2, u.H, u.D].join();
  if (catOpen._k != key0) catOpen = {_k:key0};
  catView.moverGroups().forEach(k => { if (catOpen[k]) catView.openGroup(k, true, true); });
  catView.setLines('edges', b.filter(q => !counter || q.y0 >= lift - 1).filter(q => /front|top|carcass|plinth|app/.test(q.tag)), null, true);
  // keep the camera when only the mode changes; frame the unit when it is another unit or size
  const key = [u.t, u.W, u.W2, u.H, u.D, lift].join();
  if (key != catKey){
    catKey = key; const big = lift ? Math.max(ex, ez, u.H) + (counter ? 0 : 400) : Math.max(ex, ez, u.H - y0), asp = catCv.clientWidth && catCv.clientHeight ? catCv.clientWidth / catCv.clientHeight : 1.4, far = clamp(1.25 / asp, 1, 2.2);
    // from the front right: most single doors hang on the left, so they open out of the way
    Object.assign(catView.cam, {yaw:L ? 0.78 : 0.45, pitch:0.28, dist:(big * 1.55 + 500) * far, target:[ex/2, lift ? lift + u.H/2 : (u.H + y0)/2, ez/2 + (L || lift ? 0 : 150)]});   // wall / bifold: the middle of the unit (Denis)
  }
  requestAnimationFrame(() => catView.render());
}
function bindCat3D(){
  let drag = null, pinch = null; const pts = new Map();
  const gap = () => { const [a, b] = [...pts.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
  let tap = null;
  catCv.addEventListener('pointerdown', e => { pts.set(e.pointerId, {x:e.clientX, y:e.clientY});
    if (pts.size == 2){ drag = null; tap = null; pinch = {d:gap(), dist:catView.cam.dist}; return; }
    tap = {x:e.clientX, y:e.clientY};
    drag = {x:e.clientX, y:e.clientY, yaw:catView.cam.yaw, pitch:catView.cam.pitch}; catCv.setPointerCapture(e.pointerId); });
  // a click (no turning) on a door or drawer opens it, or shuts it
  catCv.addEventListener('pointerup', e => {
    const t = tap; tap = null;
    if (!t || Math.hypot(e.clientX - t.x, e.clientY - t.y) > 6) return;
    const g = catView.moverAt(e.clientX, e.clientY); if (!g) return;
    const open = !catView.isOpen(g); catView.openGroup(g, open); catOpen[g] = open; });
  catCv.addEventListener('pointermove', e => { if (catView.moverAt && !drag) catCv.style.cursor = catView.moverAt(e.clientX, e.clientY) ? 'pointer' : 'grab'; });
  const lift = e => { pts.delete(e.pointerId); if (pts.size < 2) pinch = null; };
  catCv.addEventListener('pointerup', lift); catCv.addEventListener('pointercancel', lift);
  catCv.addEventListener('pointermove', e => {
    if (pts.has(e.pointerId)) pts.set(e.pointerId, {x:e.clientX, y:e.clientY});
    // two fingers: pinch to zoom
    if (pinch && pts.size == 2){ catView.cam.dist = clamp(pinch.dist * pinch.d / Math.max(20, gap()), 600, 20000); catView.render(); return; }
    if (!drag) return;
    catView.cam.yaw = drag.yaw - (e.clientX - drag.x) * .008;
    catView.cam.pitch = clamp(drag.pitch + (e.clientY - drag.y) * .006, -0.2, 1.5); catView.render(); });
  catCv.addEventListener('pointerup', () => drag = null);
  catCv.addEventListener('wheel', e => { e.preventDefault(); catView.cam.dist = clamp(catView.cam.dist * (e.deltaY > 0 ? 1.1 : 0.9), 600, 20000); catView.render(); }, {passive:false});
  window.addEventListener('resize', () => { if (catCv.isConnected) catView.render(); });
}

/* ---------- room: units ---------- */
const units = () => st.units || (st.units = []);
/* fixed depths (570) also for units already in the room (tall units were adjustable before v1.0.28) */
units().forEach(u => { if (UNITS[u.t]) fixSaved(u); });
/* a unit saved before a rule changed follows the rule now (start-up, an opened plan, a printed plan) */
function fixSaved(u){
  fixSize(u);
  if (u.t == 'tallDisplay' && !GU.bifoldDoors(u.W).includes(u.nd)) u.nd = GU.displayDoors(u);   // bifold: only door counts that fit
  return u;
}
const byId = id => units().find(u => u.id == id);
function addUnit(t, opt){
  const sz = catSize(t), d = UNITS[t];
  const u = Object.assign({id:st.seq++, t, r:0, x:0, z:0}, sz, opt || {});
  if (!opt) findSpot(prep(u));
  units().push(prep(u)); st.sel = u.id; save(); redrawRoom(true);
  toast(`${d.label} ${u.W} added`);
  return u;
}
const bboxOf = u => GU.bbox(prep(u));
function collides(u){
  return units().some(o => o != u && overlapY(o, u) &&
    GU.footprint(o).some(p => GU.footprint(u).some(q => p.x0 < q.x1 - 1 && q.x0 < p.x1 - 1 && p.z0 < q.z1 - 1 && q.z0 < p.z1 - 1)));
}
/* first free place along the back wall, then the left and the right wall, else the middle.
   For every rotation u.x / u.z is the corner of the unit's plan box nearest the back-left. */
function findSpot(u){
  const R = st.room, step = 10;
  // a unit that stands on the worktop looks for a free place above a base unit first
  if (UNITS[u.t].layer == 'counter'){
    const r0 = u.r, x0 = u.x, z0 = u.z;
    for (const o of units()){
      if (UNITS[o.t].layer != 'base' || UNITS[o.t].L) continue;
      const ob = bboxOf(o); u.r = o.r;
      const b = bboxOf(u), ex = b.x1 - b.x0, ez = b.z1 - b.z0, along = o.r % 2 == 0;
      if ((along ? ex : ez) > (along ? ob.x1 - ob.x0 : ob.z1 - ob.z0) + 1) continue;
      moveTo(u, o.r == 1 ? ob.x1 - ex : ob.x0, o.r == 2 ? ob.z1 - ez : ob.z0, false);
      if (!collides(u)) return;
    }
    u.r = r0; u.x = x0; u.z = z0;
  }
  for (const r of [0, 3, 1]){
    u.r = r; const b = bboxOf(u), ex = b.x1 - b.x0, ez = b.z1 - b.z0;
    const run = r == 0 ? R.L - ex : R.W - ez;
    for (let a = 0; a <= run; a += step){
      if (r == 0){ u.x = a; u.z = 0; } else { u.x = r == 3 ? 0 : R.L - ex; u.z = a; }
      if (!collides(u)) return;
    }
  }
  u.r = 0; const b = bboxOf(u);
  u.x = Math.round(R.L/2 - (b.x1 - b.x0)/2); u.z = Math.round(R.W/2 - (b.z1 - b.z0)/2);
}
function overlapY(a, b){ const A = yRange(a), B = yRange(b); return A[0] < B[1] - 1 && B[0] < A[1] - 1; }
/* free height above a lift-up (D40) top box in the room: up to the ceiling or a unit above it (catalogue: 140 to open) */
const LIFT_CLEAR = 140;
function liftGap(u){
  if (u.t != 'topBox' || GU.topBoxDoor(u) != 'lift') return null;
  const top = yRange(u)[1], F = GU.footprint(u); let lim = st.room.H;
  units().forEach(o => { if (o.id == u.id) return; const y = yRange(o)[0]; if (y < top - 1 || y >= lim) return;
    if (GU.footprint(o).some(p => F.some(q => p.x0 < q.x1 - 1 && q.x0 < p.x1 - 1 && p.z0 < q.z1 - 1 && q.z0 < p.z1 - 1))) lim = y; });
  return lim - top;
}
function clashes(){
  const out = new Set(), U = units();
  for (let i=0;i<U.length;i++) for (let j=i+1;j<U.length;j++){
    const a = U[i], b = U[j]; if (!overlapY(a, b)) continue;
    const hit = GU.footprint(a).some(p => GU.footprint(b).some(q => p.x0 < q.x1 - 1 && q.x0 < p.x1 - 1 && p.z0 < q.z1 - 1 && q.z0 < p.z1 - 1));
    if (hit){ out.add(a.id); out.add(b.id); }
  }
  U.forEach(u => { const b = bboxOf(u); if (b.x0 < -1 || b.z0 < -1 || b.x1 > st.room.L + 1 || b.z1 > st.room.W + 1 || yRange(u)[1] > st.room.H + 1) out.add(u.id); });
  return out;
}
/* move a unit so its bbox starts at (bx, bz); snap to walls and to its neighbours */
function moveTo(u, bx, bz, autoRot){
  const R = st.room, T = 80;
  const place = () => { const b = bboxOf(u); u.x += bx - b.x0; u.z += bz - b.z0; };
  place();
  if (autoRot && !UNITS[u.t].L){
    const b = bboxOf(u), cx = (b.x0 + b.x1)/2, cz = (b.z0 + b.z1)/2;
    const ds = [[cz,0],[R.L - cx,1],[R.W - cz,2],[cx,3]].sort((a,b) => a[0] - b[0]);
    if (ds[0][0] < u.D + 250 && u.r != ds[0][1]){
      u.r = ds[0][1]; const n = bboxOf(u); bx = cx - (n.x1 - n.x0)/2; bz = cz - (n.z1 - n.z0)/2; place();
    }
  }
  let b = bboxOf(u), dx = 0, dz = 0;
  if (Math.abs(b.x0) < T) dx = -b.x0; else if (Math.abs(R.L - b.x1) < T) dx = R.L - b.x1;
  if (Math.abs(b.z0) < T) dz = -b.z0; else if (Math.abs(R.W - b.z1) < T) dz = R.W - b.z1;
  units().forEach(o => {
    if (o == u || !overlapY(o, u)) return; const ob = bboxOf(o);
    if (b.z0 < ob.z1 && b.z1 > ob.z0){
      if (Math.abs(b.x0 - ob.x1) < T) dx = ob.x1 - b.x0; else if (Math.abs(b.x1 - ob.x0) < T) dx = ob.x0 - b.x1;
    }
    if (b.x0 < ob.x1 && b.x1 > ob.x0){
      if (Math.abs(b.z0 - ob.z1) < T) dz = ob.z1 - b.z0; else if (Math.abs(b.z1 - ob.z0) < T) dz = ob.z0 - b.z1;
    }
  });
  u.x = Math.round(u.x + dx); u.z = Math.round(u.z + dz);
  // never leave the room
  b = bboxOf(u);
  if (b.x1 - b.x0 <= R.L){ if (b.x0 < 0) u.x -= b.x0; else if (b.x1 > R.L) u.x -= b.x1 - R.L; }
  if (b.z1 - b.z0 <= R.W){ if (b.z0 < 0) u.z -= b.z0; else if (b.z1 > R.W) u.z -= b.z1 - R.W; }
}
function rotate(u){
  const b = bboxOf(u), cx = (b.x0 + b.x1)/2, cz = (b.z0 + b.z1)/2;
  u.r = (u.r + 1) & 3; const n = bboxOf(u);
  moveTo(u, cx - (n.x1 - n.x0)/2, cz - (n.z1 - n.z0)/2, false);
}
function removeSel(){ const P = picked(); if (!P.length) return; st.units = units().filter(u => !P.includes(u.id)); st.sel = null; unpickAll(); save(); redrawRoom(true); }

/* ---------- room: side panels ---------- */
/* Palette for touch screens: tap a unit to pick it (its sizes show below), then drag it
   with a finger or the mouse onto the plan or the 3D view. Sizes are the same as in Units. */
function renderPalette(){
  let h = '', g = '';
  Object.entries(UNITS).forEach(([k, d]) => {
    if (d.group != g){ g = d.group; h += `<h4>${esc(g)}</h4>`; }
    const s = catSize(k);
    h += `<button data-add="${k}" aria-pressed="${st.pal == k}"><b>${esc(d.label.replace(/ unit$/,'').replace(/ \(on worktop\)/,''))}</b><span>${s.W}${s.W2 ? '/' + s.W2 : ''} × ${s.H}</span></button>`;
  });
  $('palette').innerHTML = h;
  $('palette').querySelectorAll('button').forEach(bindPaletteTile);
  renderPalSize();
}
function renderPalSize(){
  const t = st.pal, box = $('palSize');
  if (!t || !UNITS[t]){ box.innerHTML = '<p class="hint" style="margin:0">Tap a unit above to set its size, then drag it onto the plan or the 3D view.</p>'; return; }
  box.innerHTML = `<b>${esc(UNITS[t].label)}</b>${sizeControls(t, catSize(t), 'pal')}
    <div class="btns" style="margin-top:10px"><button class="btn small" id="palAdd" type="button">+ Put in the room</button></div>
    <p class="hint">Or drag the tile onto the plan / 3D${narrow() ? ' (drag it to the right, out of this panel)' : ''}.</p>`;
  bindSize(box, 'pal', () => catSize(t), (f, v) => { st.cat.sz[t] = Object.assign(catSize(t), {[f]:v}); save(); renderPalette(); renderCat(); });
  $('palAdd').onclick = () => { if (narrow()) closeDrawer(); addUnit(t); };
}
let palDrag = null;
function bindPaletteTile(b){
  b.addEventListener('pointerdown', e => {
    if (e.button > 0) return;
    document.querySelectorAll('.dragGhost').forEach(g => g.remove());
    palDrag = {t:b.dataset.add, x:e.clientX, y:e.clientY, id:e.pointerId, on:false, u:null, ghost:null};
    try { b.releasePointerCapture(e.pointerId); } catch(_){}   // let the finger move over the plan / 3D
  });
}
// the drag itself is followed on the whole window, so it keeps going whatever is under the finger
window.addEventListener('pointermove', e => {
    const p = palDrag; if (!p || p.id != e.pointerId) return; const t = p.t;
    if (!p.on){
      if (Math.hypot(e.clientX - p.x, e.clientY - p.y) < 10) return;
      p.on = true; closeMenu(); if (narrow()) closeDrawer();      // the room shows under the finger
      p.ghost = document.createElement('div'); p.ghost.className = 'dragGhost'; p.ghost.textContent = UNITS[t].label;
      document.body.appendChild(p.ghost);
    }
    p.ghost.style.left = e.clientX + 'px'; p.ghost.style.top = e.clientY + 'px';
    const spot = dropSpot(e);
    p.ghost.classList.toggle('over', !!spot);
    if (!spot){ if (p.u){ st.units = units().filter(o => o != p.u); p.u = null; redrawRoom(true, true); } return; }
    if (!p.u){ p.u = prep(Object.assign({id:st.seq++, t, r:0, x:0, z:0}, catSize(t))); units().push(p.u); st.sel = p.u.id; }
    const bb = bboxOf(p.u);
    moveTo(p.u, Math.round(spot[0] - (bb.x1 - bb.x0)/2), Math.round(spot[1] - (bb.z1 - bb.z0)/2), true);
    dragRedraw();
});
{
  const end = e => {
    const p = palDrag; if (!p || p.id != e.pointerId) return; palDrag = null; const t = p.t;
    if (p.ghost) p.ghost.remove();
    if (!p.on){ st.pal = st.pal == t ? null : t; save(); renderPalette();             // a tap picks the unit
      if (st.pal && narrow()) $('palSize').scrollIntoView({behavior:'smooth', block:'center'}); return; }
    if (p.u){ st.sel = p.u.id; st.pal = t; save(); redrawRoom(true); toast(`${UNITS[t].label} ${p.u.W} added`); }
    else redrawRoom(true);
  };
  window.addEventListener('pointerup', end);
  window.addEventListener('pointercancel', e => { const p = palDrag; if (!p || p.id != e.pointerId) return;
    if (p.u) st.units = units().filter(o => o != p.u); if (p.ghost) p.ghost.remove(); palDrag = null; redrawRoom(true); });
}
/* where a dragged tile is: room point (x, z) under the finger on the plan or in 3D, or null */
function dropSpot(e){
  const el = document.elementFromPoint(e.clientX, e.clientY); if (!el) return null;
  const svg = $('planSvg');
  if (svg && svg.contains(el)){ const p = svgPt(svg, e); return inRoom(p.x, p.y); }
  if (view && el == $('cv')){
    const d = palDrag && UNITS[palDrag.t], y = d && d.layer == 'wall' ? 1500 : 0;
    const p = GL3D.hitPlaneY(view.ray(e.clientX, e.clientY), y); return p ? inRoom(p[0], p[2]) : null;
  }
  return null;
}
const inRoom = (x, z) => (x > -300 && z > -300 && x < st.room.L + 300 && z < st.room.W + 300) ? [x, z] : null;
/* ---------- phones / tablets: the side panel of the room planner slides out ---------- */
const narrow = () => matchMedia('(max-width:1000px)').matches;
function openDrawer(){ document.body.classList.add('drawer'); closeMenu(); }
function closeDrawer(){ document.body.classList.remove('drawer'); }
$('drawerBtn').onclick = () => document.body.classList.contains('drawer') ? closeDrawer() : openDrawer();
$('drawerX').onclick = closeDrawer;
$('drawerBg').onclick = closeDrawer;

/* ---------- unit menu: double-click / double-tap a unit in the plan or in 3D and its menu opens next to it
   (like the kitchen planners: quick actions on top, then the unit's options in tabs) ---------- */
const menu = {open:false, x:0, y:0, step:10};
function openMenu(cx, cy){ menu.open = true; menu.x = cx; menu.y = cy; renderSel(); }
/* Ctrl + click (Cmd on a Mac): pick more units together (Denis). st.multi holds them; with two or
   more picked, the menu changes the door range / colour of all of them, and dragging one moves them all. */
const picked = () => { const m = (st.multi || []).filter(id => byId(id)); return m.length > 1 ? m : (st.sel != null && byId(st.sel) ? [st.sel] : []); };
const isPicked = id => picked().includes(id);
function ctrlPick(u, cx, cy){
  let m = (st.multi || []).filter(id => byId(id));
  if (!m.length && st.sel != null && byId(st.sel)) m = [st.sel];
  if (m.includes(u.id)) m = m.filter(id => id != u.id); else m.push(u.id);
  st.multi = m; st.sel = m.length ? m[m.length - 1] : null; lastTap = null;
  save(); redrawRoom();
  if (m.length > 1) openMenu(cx, cy); else if (!m.length) closeMenu(); else renderSel();
}
const unpickAll = () => { st.multi = []; };
/* moving one of the picked units moves the others by the same amount */
function moveGroup(u, grp, fn){
  const b0 = bboxOf(u); fn(); if (!grp || !grp.length) return;
  const b1 = bboxOf(u), dx = b1.x0 - b0.x0, dz = b1.z0 - b0.z0; grp.forEach(o => { o.x += dx; o.z += dz; });
}
/* a tap / click on a unit only picks it; a double tap / double-click opens its menu (Denis) */
let lastTap = null;
function tapUnit(cx, cy){
  if ((st.multi || []).length > 1){ unpickAll(); redrawRoom(); }   // a plain click on a picked unit: only that one
  const now = performance.now(), d = lastTap;
  if (d && d.id == st.sel && now - d.t < 450 && Math.hypot(cx - d.x, cy - d.y) < 30){ lastTap = null; openMenu(cx, cy); return true; }
  lastTap = {t:now, x:cx, y:cy, id:st.sel};
  if (menu.open) renderSel();
  return false;
}
function closeMenu(){ menu.open = false; $('umenu').hidden = true; }
/* screen point of a unit: its middle in the plan, else the middle of the views */
function unitScreenPt(u){
  const svg = $('planSvg'), V = $('views').getBoundingClientRect();
  if (svg && st.vm != 'only3d' && svg.getBoundingClientRect().width > 0){
    const b = bboxOf(u), p = svg.createSVGPoint(); p.x = (b.x0 + b.x1)/2; p.y = (b.z0 + b.z1)/2;
    const q = p.matrixTransform(svg.getScreenCTM()); return [q.x, q.y];
  }
  return [V.left + V.width/2, V.top + 80];
}
function placeMenu(){
  const m = $('umenu'), V = $('views').getBoundingClientRect();
  m.style.maxHeight = Math.max(200, V.height - 16) + 'px';
  const w = m.offsetWidth, h = m.offsetHeight;
  if (st.menuPos){   // dragged somewhere by hand: it stays there (kept inside the views)
    const t = clamp(st.menuPos.t, 0, Math.max(0, V.height - 160));
    m.style.left = clamp(st.menuPos.l, 0, Math.max(0, V.width - w)) + 'px'; m.style.top = t + 'px'; m.style.maxHeight = Math.max(150, V.height - t - 8) + 'px'; return;
  }
  let l = menu.x - V.left + 28; if (l + w > V.width - 8) l = menu.x - V.left - w - 28;
  l = clamp(l, 8, Math.max(8, V.width - w - 8));
  const t = clamp(menu.y - V.top - 70, 8, Math.max(8, V.height - h - 8));
  m.style.left = l + 'px'; m.style.top = t + 'px';
}
const MENU_TABS = [['size','Size & fronts'], ['door','Door'], ['pos','Position']];
function renderSel(){
  const u = byId(st.sel), box = $('umenu');
  if (!u || !menu.open){ box.hidden = true; return; }
  if (picked().length > 1){ renderMulti(box, picked().map(byId)); return; }
  const d = UNITS[u.t], b = bboxOf(u), tab = MENU_TABS.some(x => x[0] == st.menuTab) ? st.menuTab : 'size';
  const body = box.querySelector('.um-body'), keep = body ? body.scrollTop : 0;
  let inner = '';
  if (tab == 'size') inner = sizeControls(u.t, u, 'sel') +
    (u.t == 'amFridge' ? `<div class="btns" style="margin-top:10px"><button class="btn small" id="selTop" type="button">+ Top box above</button></div>` : '');
  else if (tab == 'door') inner = selDoorHTML(u);
  else {
    const arrow = (dx, dz, t, l) => `<button type="button" data-nudge="${dx},${dz}" aria-label="${l}">${t}</button>`;
    inner = `<div class="row"><div><label class="f" for="selX">From left wall</label><input type="number" id="selX" step="1" value="${Math.round(b.x0)}"></div>
      <div><label class="f" for="selZ">From back wall</label><input type="number" id="selZ" step="1" value="${Math.round(b.z0)}"></div></div>
      <label class="f">Move by</label><div class="chips">${[10, 50, 100].map(s => `<button class="chip" data-step="${s}" aria-pressed="${menu.step == s}">${s} mm</button>`).join('')}</div>
      <div class="pad">${arrow(0,-1,'↑','Move to the back wall')}${arrow(-1,0,'←','Move left')}${arrow(1,0,'→','Move right')}${arrow(0,1,'↓','Move away from the back wall')}</div>
      ${d.layer == 'wall' ? `<label class="f" for="selY">Bottom of unit from floor</label><input type="number" id="selY" min="0" max="3000" step="10" value="${u.elev}">
        ${u.ey != null ? `<p class="hint">Moved by hand. <button class="btn ghost small" id="selLine" type="button">Back to the top line</button></p>` : `<p class="hint">Top on the wall-units line (${u.elev + u.H}).</p>`}` : ''}
      <p class="hint">Or drag the unit in the plan or in 3D. It snaps to the walls and the units next to it.</p>`;
  }
  box.innerHTML = `<div class="um-head" title="Drag to move the menu · double-click here to put it back next to the unit"><i class="um-grip" aria-hidden="true">⠿</i><div><b>${esc(d.label)}</b><span>${u.W}${u.W2 ? '/' + u.W2 : ''} × ${u.H} × ${u.D}${d.layer == 'floor' ? '' : GU.kindOf(u) == 'sink' ? ' · removable back' : GU.kindOf(u) == 'ovenBase' ? '' : ' · 18 solid back'}</span></div>
      <button type="button" class="um-x" id="umClose" aria-label="Close the menu">×</button></div>
    <div class="um-acts"><button type="button" id="selRot"><i>⟳</i>Rotate</button><button type="button" id="selDup"><i>⧉</i>Copy</button>
      <button type="button" id="selDel" class="del"><i>✕</i>Delete</button></div>
    <div class="um-tabs" role="tablist">${MENU_TABS.map(([k, l]) => `<button type="button" role="tab" data-mtab="${k}" aria-selected="${k == tab}">${l}</button>`).join('')}</div>
    <div class="um-body">${inner}</div>`;
  box.hidden = false;
  box.querySelector('.um-body').scrollTop = keep;
  bindSize(box, 'sel', () => u, (f, v) => {
    const b0 = bboxOf(u); u[f] = v; fixSize(u); moveTo(u, b0.x0, b0.z0, false); save(); redrawRoom(true);
  });
  const us = box.querySelector('[data-ufin]');
  if (us) us.onchange = e => { if (e.target.value) u.style = e.target.value; else delete u.style;
    const ok = coloursFor(GU.finishOf(Object.assign({}, u, {door:null}), S()).style).map(([k]) => k);
    if (u.door && !ok.includes(u.door)) u.door = ok[0];
    if (!u.door && !ok.includes(GU.finishOf(u, S()).door)) u.door = ok[0];
    save(); redrawRoom(true); };
  box.querySelectorAll('[data-mtab]').forEach(el => el.onclick = () => { st.menuTab = el.dataset.mtab; save(); box.querySelector('.um-body').scrollTop = 0; renderSel(); });
  box.querySelectorAll('[data-step]').forEach(el => el.onclick = () => { menu.step = +el.dataset.step; renderSel(); });
  box.querySelectorAll('[data-nudge]').forEach(el => el.onclick = () => { const [dx, dz] = el.dataset.nudge.split(',').map(Number);
    u.x += dx * menu.step; u.z += dz * menu.step; save(); redrawRoom(true); });
  if ($('selY')) $('selY').onchange = e => { u.ey = Math.round(+e.target.value || 0); save(); redrawRoom(true); };
  if ($('selTop')) $('selTop').onclick = () => topBoxOver(u);
  if ($('selLine')) $('selLine').onclick = () => { delete u.ey; save(); redrawRoom(true); };
  if ($('selX')) $('selX').onchange = e => { const b0 = bboxOf(u); u.x += (+e.target.value || 0) - b0.x0; save(); redrawRoom(true); };
  if ($('selZ')) $('selZ').onchange = e => { const b0 = bboxOf(u); u.z += (+e.target.value || 0) - b0.z0; save(); redrawRoom(true); };
  $('umClose').onclick = closeMenu;
  dragMenu(box);
  $('selRot').onclick = () => { rotate(u); save(); redrawRoom(true); };
  $('selDup').onclick = () => { const b0 = bboxOf(u); const c = Object.assign({}, u, {id:st.seq++}); units().push(c); moveTo(c, b0.x1, b0.z0, false); st.sel = c.id; save(); redrawRoom(true); toast('Copy added next to it'); };
  $('selDel').onclick = () => { const n = d.label; removeSel(); toast(n + ' deleted · Undo brings it back'); };
  placeMenu();
}
window.addEventListener('resize', () => { if (menu.open && !$('umenu').hidden) placeMenu(); });
/* menu for several picked units (Ctrl + click): door range and colour for all of them, delete all */
function renderMulti(box, L){
  const fin = GU.finishOf(L[0], S()), same = f => L.every(u => (u[f] || '') == (L[0][f] || '')) ? (L[0][f] || '') : '';
  const names = {}; L.forEach(u => { const n = UNITS[u.t].label; names[n] = (names[n] || 0) + 1; });
  box.innerHTML = `<div class="um-head" title="Drag to move the menu · double-click here to put it back next to the unit"><i class="um-grip" aria-hidden="true">⠿</i><div><b>${L.length} units picked</b><span>${esc(Object.entries(names).map(([n, k]) => k > 1 ? k + ' × ' + n : n).join(', '))}</span></div>
      <button type="button" class="um-x" id="umClose" aria-label="Close the menu">×</button></div>
    <div class="um-acts"><button type="button" id="mulOne"><i>◌</i>Unpick</button><button type="button" id="selDel" class="del"><i>✕</i>Delete all</button></div>
    <div class="um-body"><div class="zone" style="margin-top:4px"><b>Door of these ${L.length} units</b>
      ${rangeSelect('data-ufin="style"', same('style'), 'As their zone (base / wall / tall)')}
      ${swatches('u:door', same('door'), fin.style, 'As their zone (base / wall / tall)')}
      <p class="hint" style="margin:3px 0 0">Changes all of them at once. Ctrl + click a unit to add it or take it out. Drag one of them: they all move.</p></div></div>`;
  box.hidden = false;
  const us = box.querySelector('[data-ufin]');
  if (us) us.onchange = e => { L.forEach(u => { if (e.target.value) u.style = e.target.value; else delete u.style;
      const ok = coloursFor(GU.finishOf(Object.assign({}, u, {door:null}), S()).style).map(([k]) => k);
      if (u.door && !ok.includes(u.door)) u.door = ok[0];
      if (!u.door && !ok.includes(GU.finishOf(u, S()).door)) u.door = ok[0]; });
    save(); redrawRoom(true); };
  $('umClose').onclick = closeMenu;
  $('mulOne').onclick = () => { unpickAll(); closeMenu(); save(); redrawRoom(); };
  $('selDel').onclick = () => { const n = L.length; removeSel(); toast(n + ' units deleted'); };
  dragMenu(box); placeMenu();
}
/* drag the menu by its top bar to anywhere over the views, so it does not hide the units */
function dragMenu(box){
  const head = box.querySelector('.um-head'); if (!head) return;
  head.onpointerdown = e => {
    if (e.target.closest('button') || getComputedStyle(box).position == 'fixed') return;   // phones: bottom sheet
    const V = $('views').getBoundingClientRect(), r = box.getBoundingClientRect(), ox = e.clientX - r.left, oy = e.clientY - r.top;
    try { head.setPointerCapture(e.pointerId); } catch(_){}
    head.classList.add('dragging'); e.preventDefault();
    head.onpointermove = ev => {
      const l = clamp(ev.clientX - V.left - ox, 0, Math.max(0, V.width - r.width)), t = clamp(ev.clientY - V.top - oy, 0, Math.max(0, V.height - 160));
      box.style.left = l + 'px'; box.style.top = t + 'px'; box.style.maxHeight = Math.max(150, V.height - t - 8) + 'px'; st.menuPos = {l, t};   // shorter lower down: it stays inside
    };
    head.onpointerup = head.onpointercancel = () => { head.onpointermove = null; head.classList.remove('dragging'); save(); };
  };
  head.ondblclick = e => { if (e.target.closest('button')) return; delete st.menuPos; save(); placeMenu(); };
}
/* this unit's own door range / colour (empty = as its zone: base, wall or tall units) */
function selDoorHTML(u){
  const zone = ({'':'base', W:'wall', T:'tall'})[GU.zoneOf(u)], fin = GU.finishOf(u, S()), C = GU.COLORS.door;
  return `<div class="zone" style="margin-top:10px"><b>Door of this unit</b>
    ${rangeSelect('data-ufin="style"', u.style || '', `As the ${zone} units`)}
    ${swatches('u:door', u.door || '', fin.style, `As the ${zone} units`)}
    <p class="hint" style="margin:3px 0 0">${esc(GU.RANGES[fin.style].name)} · <b>${esc(C[fin.door][0])}</b>${u.door || u.style ? '' : ` (as the ${zone} units)`}</p></div>` + handHTML(u);
}
/* single door: which side the hinges are on (Denis) */
function handHTML(u){
  if (!GU.hasSingleDoor(u)) return '';
  const h = u.hand == 'R' ? 'R' : 'L';
  return `<label class="f">Door opening</label><div class="chips">${[['L', 'Left hand (hinges left)'], ['R', 'Right hand (hinges right)']].map(([k, l]) =>
    `<button type="button" class="chip" data-sw="u:hand" data-v="${k}" aria-pressed="${h == k}">${l}</button>`).join('')}</div>`;
}
function renderList(bad){
  const U = units();
  $('uList').innerHTML = U.length ? U.map(u => `<button data-id="${u.id}" aria-pressed="${isPicked(u.id)}" class="${bad.has(u.id) ? 'bad' : ''}"><span>${esc(UNITS[u.t].label)}</span><span>${u.W}${u.W2 ? '/' + u.W2 : ''} × ${u.H}</span></button>`).join('')
    : '<p class="hint" style="margin:0">No units yet.</p>';
  if (U.length) $('uList').insertAdjacentHTML('beforeend', '<p class="hint">Double-click (double tap) a unit in the plan or in 3D: its menu opens. Drag the menu by its top bar to move it.</p>');
  $('uList').querySelectorAll('button').forEach(b => b.onclick = e => { if (e.ctrlKey || e.metaKey){ const r = b.getBoundingClientRect(); ctrlPick(byId(+b.dataset.id), r.right, r.top); return; } unpickAll(); st.sel = +b.dataset.id; save(); redrawRoom(); if (narrow()) closeDrawer(); const p = unitScreenPt(byId(st.sel)); openMenu(p[0], p[1]); });
  if (bad.size) $('uList').insertAdjacentHTML('beforeend', `<p class="warn">Red: units that overlap or do not fit in the room (walls or ceiling).</p>`);
  const low = U.filter(u => { const g = liftGap(u); return g != null && g < LIFT_CLEAR; });
  if (low.length) $('uList').insertAdjacentHTML('beforeend', `<p class="warn">${low.length == 1 ? 'A top box' : low.length + ' top boxes'} with a lift-up door (D40): only ${fmt(Math.max(0, Math.min(...low.map(liftGap))))} free above, the door needs ${LIFT_CLEAR} to open.</p>`);
}
function bindRoomInputs(){
  renderOpenings();
  const map = [['rL', () => st.room, 'L'], ['rW', () => st.room, 'W'], ['rH', () => st.room, 'H'], ['sPl', S, 'plinth'], ['sWt', S, 'wt'], ['sWy', S, 'wallTop']];
  map.forEach(([id, o, k]) => { const el = $(id); el.value = o()[k];
    el.onchange = () => { const v = Math.round(clamp(+el.value || 0, +el.min, +el.max)); el.value = v; o()[k] = v; save(); renderCat(); redrawRoom(true); fitCam(false); }; });
  $('sWa').checked = S().wallAuto;
  $('sWa').onchange = () => { S().wallAuto = $('sWa').checked; if (!S().wallAuto) S().wallTop = $('sWy').value = wallLine(); save(); redrawRoom(true); };
  $('finishRoom').innerHTML = finishHTML(); drawLook();
  $('lightBtn').onclick = () => setLook('light', st.light == 'evening' ? 'day' : 'evening');
  document.querySelectorAll('#viewMode .chip').forEach(b => b.onclick = () => { st.vm = b.dataset.vm; save(); applyVM(); });
  $('exBtn').onclick = () => { if ((units().length || openings().length) && !confirm('Replace the room with the example kitchen?\n\nAll units, windows and doors in the room will be removed.')) return; hist.mark = st.order || {id:null, snap:null}; example(); };
  $('clrBtn').onclick = () => { if (units().length && confirm('Remove all units from the room?')){ hist.mark = st.order || {id:null, snap:null}; st.units = []; st.sel = null; save(); redrawRoom(true); markClean(null); } };
  $('camFront').onclick = () => { Object.assign(view.cam, {yaw:0, pitch:0.08}); fitCam(true); };
  $('camPersp').onclick = () => { Object.assign(view.cam, {yaw:-0.55, pitch:0.42}); fitCam(true); };
  $('openBtn').onclick = toggleOpen;
  $('photoBtn').onclick = () => { ensureView(); takePhoto(view, 'kitchen'); };
  S().open = false;   // doors start shut (they open with an animation now)
  $('openBtn').setAttribute('aria-pressed', false); $('openBtn').textContent = 'Open doors';
  $('camTop').onclick =() => { Object.assign(view.cam, {yaw:0, pitch:1.5}); fitCam(true); };
}
/* "Open doors" (key O): every door and drawer in the room opens (or shuts) with the animation */
let roomOpen = {}, doorT = null;
function toggleOpen(){
  S().open = !S().open; $('openBtn').setAttribute('aria-pressed', S().open);
  $('openBtn').textContent = S().open ? 'Close doors' : 'Open doors';
  if (S().open && st.vm == 'onlyplan'){ st.vm = 'both'; applyVM(); }
  save();
  if (view){ roomOpen = {}; view.moverGroups().forEach(k => { roomOpen[k] = S().open; view.openGroup(k, S().open); }); }
}
/* one door / drawer in the room: open it, or shut it */
function toggleDoor(g){ const open = !view.isOpen(g); view.openGroup(g, open); roomOpen[g] = open; }
/* a top box over an American fridge: same width, its back on the same wall, top on the wall-units line */
function topBoxOver(u){
  const d = UNITS.topBox, room = Math.min(wallLine(), st.room.H) - u.H - 50;        // 50 mm air above the fridge
  const H = [...d.hStd].reverse().find(h => h <= room) || d.h[0];
  const c = {id:st.seq++, t:'topBox', W:clamp(u.W, d.w[0], d.w[1]), H, D:d.d[1], r:u.r, x:0, z:0};
  const p = GU.toWorld(u, (u.W - c.W)/2, 0), q = GU.toWorld(c, 0, 0);
  c.x = p[0] - q[0]; c.z = p[1] - q[1];     // same rotation: one shared point lines the two up
  units().push(prep(c)); st.sel = c.id; save(); redrawRoom(true);
  toast(`Top box ${c.W} × ${c.H} added over the fridge`);
}
function applyVM(){
  $('views').className = 'views' + (st.vm == 'both' ? '' : ' ' + st.vm);
  document.querySelectorAll('#viewMode .chip').forEach(b => b.setAttribute('aria-pressed', b.dataset.vm == st.vm));
  dirty = true; if (menu.open) closeMenu();
}

/* ---------- windows and doors in the room walls (only to see the room) ---------- */
const WALLS = {B:['Back wall', 'x'], F:['Front wall', 'x'], L:['Left wall', 'z'], R:['Right wall', 'z']};
const openings = () => st.room.open || (st.room.open = []);
const wallLen = w => WALLS[w][1] == 'x' ? st.room.L : st.room.W;
/* a box on wall w: a0..a1 along the wall (from the left wall / the back wall), y0..y1 up,
   c0..c1 from the room face of the wall (+ into the wall, − into the room) */
function onWall(w, a0, a1, y0, y1, c0, c1, c, tag){
  const R = st.room, b = {y0, y1, c, tag};
  if (w == 'B') Object.assign(b, {x0:a0, x1:a1, z0:-c1, z1:-c0});
  else if (w == 'F') Object.assign(b, {x0:a0, x1:a1, z0:R.W + c0, z1:R.W + c1});
  else if (w == 'L') Object.assign(b, {x0:-c1, x1:-c0, z0:a0, z1:a1});
  else Object.assign(b, {x0:R.L + c0, x1:R.L + c1, z0:a0, z1:a1});
  return b;
}
function openSpan(o){ const len = wallLen(o.wall), w = Math.min(o.w, len), x0 = clamp(o.x, 0, len - w), y0 = o.k == 'door' ? 0 : clamp(o.y, 0, st.room.H - 100);
  return {x0, x1:x0 + w, y0, y1:Math.min(st.room.H, y0 + o.h)}; }
function wallBoxes(w, c){
  const R = st.room, t = 100, len = wallLen(w), out = [];
  const O = openings().filter(o => o.wall == w).map(openSpan).sort((p, q) => p.x0 - q.x0);
  let a = -t;
  O.forEach(o => {
    if (o.x1 <= a) return;
    const x0 = Math.max(a, o.x0);
    if (x0 > a) out.push(onWall(w, a, x0, 0, R.H, 0, t, c));
    if (o.y0 > 0) out.push(onWall(w, x0, o.x1, 0, o.y0, 0, t, c));
    if (o.y1 < R.H) out.push(onWall(w, x0, o.x1, o.y1, R.H, 0, t, c));
    a = o.x1;
  });
  out.push(onWall(w, a, len + t, 0, R.H, 0, t, c));
  return out;
}
/* door hinge side as seen standing in the room facing the wall: on the front and left walls the
   measuring direction runs right to left */
const hingeHi = o => (o.hinge == 'R') !== (o.wall == 'F' || o.wall == 'L');
const FRAME = '#f3f1ec', GLASS_W = '#cfdcdf', LEVER = '#c4c8cc';
function openingParts(w, ev){
  const out = [], P = (...a) => out.push(onWall(w, ...a));
  openings().filter(o => o.wall == w).forEach(o => {
    const {x0, x1, y0, y1} = openSpan(o), f = 60;
    if (o.k == 'window'){
      P(x0, x0 + f, y0, y1, 20, 90, FRAME, 'carcass'); P(x1 - f, x1, y0, y1, 20, 90, FRAME, 'carcass');
      P(x0 + f, x1 - f, y1 - f, y1, 20, 90, FRAME, 'carcass'); P(x0 + f, x1 - f, y0, y0 + f, 20, 90, FRAME, 'carcass');
      const n = Math.max(1, Math.round((x1 - x0) / 700)), pw = (x1 - x0) / n;
      for (let i = 1; i < n; i++){ const m = x0 + i * pw; P(m - 30, m + 30, y0 + f, y1 - f, 20, 90, FRAME, 'carcass'); }
      P(x0 + f, x1 - f, y0 + f, y1 - f, 52, 58, GLASS_W, 'glass');
      P(x0, x1, y0, y1, 97, 99, ev ? '#26364d' : '#e8f1f7', 'sky');               // what is outside
      P(x0 - 40, x1 + 40, y0 - 25, y0, -30, 20, FRAME, 'carcass');            // window board inside
    } else {
      const ar = 70, hl = hingeHi(o);
      P(x0 - ar, x0, 0, y1 + ar, -15, 0, FRAME, 'carcass'); P(x1, x1 + ar, 0, y1 + ar, -15, 0, FRAME, 'carcass');   // architrave
      P(x0, x1, y1, y1 + ar, -15, 0, FRAME, 'carcass');
      P(x0, x0 + 30, 0, y1, 0, 100, FRAME, 'carcass'); P(x1 - 30, x1, 0, y1, 0, 100, FRAME, 'carcass'); P(x0, x1, y1 - 30, y1, 0, 100, FRAME, 'carcass');   // lining
      P(x0 + 32, x1 - 32, 8, y1 - 32, 10, 50, FRAME, 'front');                  // door leaf (shut)
      const hx = hl ? x0 + 32 + 70 : x1 - 32 - 70;
      P(hx - 25, hx + 25, 990, 1040, -5, 10, LEVER, 'handle'); P(hl ? hx : hx - 110, hl ? hx + 110 : hx, 1005, 1025, -45, -5, LEVER, 'handle');
    }
  });
  return out;
}
/* plan: windows as glass in the wall, doors with their swing */
function planOpenings(){
  const R = st.room; let h = '';
  const pt = (w, a, d) => w == 'B' ? [a, d] : w == 'F' ? [a, R.W - d] : w == 'L' ? [d, a] : [R.L - d, a];   // d: into the room
  openings().forEach(o => {
    const w = o.wall, {x0, x1} = openSpan(o), b = onWall(w, x0, x1, 0, 1, 0, 100);
    h += `<rect x="${b.x0}" y="${b.z0}" width="${b.x1 - b.x0}" height="${b.z1 - b.z0}" fill="${o.k == 'window' ? '#dfe7ea' : '#fff'}" stroke="#2e3d52" stroke-width="5"/>`;
    if (o.k == 'window'){ const g = onWall(w, x0, x1, 0, 1, 50, 50); h += `<path d="M${g.x0} ${g.z0}L${g.x1} ${g.z1}" stroke="#2e3d52" stroke-width="5"/>`; }
    else {
      const hn = hingeHi(o) ? x1 : x0, dir = hingeHi(o) ? -1 : 1, r = x1 - x0, A = [];
      for (let i = 0; i <= 16; i++){ const th = i / 16 * Math.PI / 2; A.push(pt(w, hn + dir * r * Math.cos(th), r * Math.sin(th))); }
      const H0 = pt(w, hn, 0);
      h += `<path d="M${H0[0]} ${H0[1]}L${A[16][0]} ${A[16][1]}" stroke="#2e3d52" stroke-width="8"/>`;
      h += `<path d="M${A.map(p => p.join(' ')).join('L')}" fill="none" stroke="#2e3d52" stroke-width="4" stroke-dasharray="30 20"/>`;
    }
  });
  return h;
}
function renderOpenings(){
  const box = $('openList'); if (!box) return;
  const O = openings(), num = (i, k, l, v, min, max) => `<div><label class="f" for="op${i}${k}">${l}</label><input type="number" id="op${i}${k}" data-o="${i}" data-k="${k}" min="${min}" max="${max}" step="10" value="${Math.round(v)}"></div>`;
  box.innerHTML = O.length ? O.map((o, i) => {
    const n = O.slice(0, i + 1).filter(q => q.k == o.k).length;
    return `<div class="zone" style="margin-top:8px"><div style="display:flex;align-items:center;gap:8px"><b style="flex:1">${o.k == 'window' ? 'Window' : 'Door'} ${n}</b><button type="button" class="btn ghost small" data-odel="${i}">Remove</button></div>
      <div class="row"><div><label class="f" for="op${i}wall">Wall</label><select id="op${i}wall" data-o="${i}" data-k="wall">${Object.entries(WALLS).map(([k, [l]]) => `<option value="${k}"${o.wall == k ? ' selected' : ''}>${l}</option>`).join('')}</select></div>
        ${num(i, 'x', WALLS[o.wall][1] == 'x' ? 'From left wall' : 'From back wall', o.x, 0, 20000)}</div>
      <div class="row3">${num(i, 'w', 'Width', o.w, 300, 5000)}${num(i, 'h', 'Height', o.h, 300, 3000)}${o.k == 'window' ? num(i, 'y', 'From floor', o.y, 0, 3000) : ''}</div>
      ${o.k == 'door' ? `<div class="chips" style="margin-top:6px">${[['L', 'Hinges left'], ['R', 'Hinges right']].map(([k, l]) => `<button type="button" class="chip" data-o="${i}" data-k="hinge" data-v="${k}" aria-pressed="${(o.hinge || 'L') == k}">${l}</button>`).join('')}</div>` : ''}</div>`;
  }).join('') : '<p class="hint" style="margin:0">No windows or doors yet.</p>';
  const done = () => { save(); renderOpenings(); redrawRoom(true); };
  box.querySelectorAll('[data-o]').forEach(el => {
    const o = O[+el.dataset.o], k = el.dataset.k;
    if (el.tagName == 'BUTTON') el.onclick = () => { o[k] = el.dataset.v; done(); };
    else el.onchange = () => { if (k == 'wall') o.wall = el.value; else o[k] = Math.round(clamp(+el.value || 0, +el.min, +el.max)); done(); };
  });
  box.querySelectorAll('[data-odel]').forEach(b => b.onclick = () => { O.splice(+b.dataset.odel, 1); done(); });
}
function addOpening(k){
  const o = k == 'window' ? {k, wall:'B', w:1200, h:1100, y:1000} : {k, wall:'F', w:826, h:2040, y:0, hinge:'L'};
  o.x = k == 'window' ? Math.round((wallLen(o.wall) - o.w) / 2) : 300;
  openings().push(o); save(); renderOpenings(); redrawRoom(true);
}
$('addWin').onclick = () => addOpening('window');
$('addDoor').onclick = () => addOpening('door');

/* ---------- plan view (SVG, from above) ---------- */
function renderPlan(bad){
  const R = st.room, pad = 380, C = GU.COLORS, s = S();
  let h = `<svg viewBox="${planBox().join(' ')}" xmlns="http://www.w3.org/2000/svg" font-family="Inter,sans-serif" id="planSvg">`;
  h += `<rect x="-100" y="-100" width="${R.L + 200}" height="${R.W + 200}" fill="#4a4a46"/><rect x="0" y="0" width="${R.L}" height="${R.W}" fill="#fff"/><rect x="0" y="0" width="${R.L}" height="${R.W}" fill="${C.floor[s.floor][1]}" opacity=".3"/>`;
  for (let x = 500; x < R.L; x += 500) h += `<path d="M${x} 0V${R.W}" stroke="#0000000f" stroke-width="3"/>`;
  for (let z = 500; z < R.W; z += 500) h += `<path d="M0 ${z}H${R.L}" stroke="#0000000f" stroke-width="3"/>`;
  h += planOpenings();
  // units that hang on the wall or stand on the worktop: dashed outline, drawn over the base units
  const up = u => UNITS[u.t].layer == 'wall' || UNITS[u.t].layer == 'counter';
  const order = [...units()].sort((a, b) => up(a) - up(b));
  order.forEach(u => {
    const d = UNITS[u.t], wall = up(u), sel = isPicked(u.id), red = bad.has(u.id);
    const fill = wall ? '#2e3d52' : d.layer == 'floor' ? '#c9ccce' : (d.layer == 'tall' ? '#cfd5cc' : '#e7e2d6');
    const stroke = red ? '#c0392b' : sel ? '#cc9575' : (wall ? '#2e3d52' : '#1b241f');
    h += `<g data-id="${u.id}" style="cursor:move">`;
    GU.footprint(u).forEach(p => h += `<rect x="${p.x0}" y="${p.z0}" width="${p.x1-p.x0}" height="${p.z1-p.z0}" fill="${fill}" fill-opacity="${wall ? 0 : 1}" stroke="${stroke}" stroke-width="${sel ? 14 : 6}" ${wall ? 'stroke-dasharray="40 24"' : ''}/>`);
    // front edge
    const a = GU.toWorld(u, 0, u.D), b2 = GU.toWorld(u, u.W, u.D);
    if (!d.L) h += `<path d="M${a[0]} ${a[1]}L${b2[0]} ${b2[1]}" stroke="${stroke}" stroke-width="${sel ? 22 : 14}"/>`;
    const short = {base:'B',drawer:'DR',hob:'HOB',sink:'SINK',ovenBase:'OV',cornerBase:'CNR',binUnit:'BIN',blindCorner:'BLIND',blindWall:'W-BLIND',wall:'W',cornerWall:'W-CNR',cornerLarder:'L-CNR',broomLarder:'BROOM',shallowWall:'W-SH',topBox:'TOP',tallLarder:'LARDER',tallFridge:'FRIDGE',tallOven:'OVEN',tallDisplay:'BIFOLD',amFridge:'AM FRIDGE',
      golaBase:'G-B',golaDrawer:'G-DR',golaSink:'G-SINK',golaOvenBase:'G-OV',golaWall:'G-W',golaTall:'G-LARDER'}[u.t] || 'UNIT';
    const size = u.W + (u.W2 ? '/' + u.W2 : '');
    /* label in two lines, turned along the unit. Wall units (and units on the worktop): in the
       strip by the wall; base units: in the strip in front of the wall units, so they never overlap. */
    const base = d.layer == 'base', back = wall ? u.D/2 : base ? Math.max(u.D/2, (300 + u.D)/2) : u.D/2;
    const band = wall ? u.D : base ? Math.min(u.D, u.D - 300 + 40) : u.D;
    let lx, lz, run;
    if (d.L){ lx = wall ? u.D/2 : (u.D + u.W)/2; lz = back; run = wall ? u.D : u.W - u.D; }
    else { lx = u.W/2; lz = back; run = u.W; }
    const [px, pz] = GU.toWorld(u, lx, lz), rot = (!d.L && u.r % 2) ? -90 : 0;
    const chars = Math.max(short.length, size.length);
    const fs = Math.max(34, Math.min(100, run*0.9/(chars*0.62), band*0.85/2.2));
    h += `<text transform="translate(${px} ${pz}) rotate(${rot})" text-anchor="middle" font-size="${fs}" font-weight="600" fill="${wall ? '#2e3d52' : '#1b241f'}" pointer-events="none"><tspan x="0" y="${-fs*0.15}">${short}</tspan><tspan x="0" y="${fs*0.95}">${size}</tspan></text></g>`;
  });
  // dimensions of the room
  h += `<path d="M0 ${-200}H${R.L}M0 -240V-160M${R.L} -240V-160" stroke="#5f6b64" stroke-width="6"/><text x="${R.L/2}" y="-230" text-anchor="middle" font-size="110" fill="#1b241f">${R.L}</text>`;
  h += `<path d="M-200 0V${R.W}M-240 0H-160M-240 ${R.W}H-160" stroke="#5f6b64" stroke-width="6"/><text transform="translate(-230 ${R.W/2}) rotate(-90)" text-anchor="middle" font-size="110" fill="#1b241f">${R.W}</text>`;
  h += `<text x="${R.L/2}" y="${R.W + 230}" text-anchor="middle" font-size="80" fill="#5f6b64">back wall at the top · dashed = wall units</text>`;
  // selected: distances to the walls along its run
  const u = byId(st.sel);
  if (u){ const b = bboxOf(u);
    if (b.x0 > 5) h += `<path d="M0 ${(b.z0+b.z1)/2}H${b.x0}" stroke="#9c6446" stroke-width="5" stroke-dasharray="20 14"/><text x="${b.x0/2}" y="${(b.z0+b.z1)/2 - 20}" text-anchor="middle" font-size="80" fill="#9c6446">${Math.round(b.x0)}</text>`;
    if (R.L - b.x1 > 5) h += `<path d="M${b.x1} ${(b.z0+b.z1)/2}H${R.L}" stroke="#9c6446" stroke-width="5" stroke-dasharray="20 14"/><text x="${(b.x1+R.L)/2}" y="${(b.z0+b.z1)/2 - 20}" text-anchor="middle" font-size="80" fill="#9c6446">${Math.round(R.L - b.x1)}</text>`;
  }
  $('plan').innerHTML = h + '</svg>' + `<button type="button" class="btn ghost small planFit" id="planFit" ${pz.k == 1 ? 'hidden' : ''}>Fit room</button>`;
}
// plan drag
let pd = null;
/* plan zoom: k = 1 shows the whole room; two fingers (or the wheel) zoom, a finger on empty space pans */
const pz = {k:1, cx:null, cy:null};
function planBox(){
  const R = st.room, pad = 380, W = R.L + 2*pad, H = R.W + 2*pad;
  if (pz.k <= 1.001){ pz.k = 1; pz.cx = pz.cy = null; return [-pad, -pad, W, H]; }
  const w = W / pz.k, h = H / pz.k;
  pz.cx = clamp(pz.cx ?? R.L/2, -pad + w/2, R.L + pad - w/2); pz.cy = clamp(pz.cy ?? R.W/2, -pad + h/2, R.W + pad - h/2);
  return [pz.cx - w/2, pz.cy - h/2, w, h];
}
function applyPlanBox(){ const svg = $('planSvg'); if (svg) svg.setAttribute('viewBox', planBox().join(' ')); $('planFit').hidden = pz.k == 1; }
/* zoom about a screen point, keeping the room point under it in place */
function zoomPlanAt(k, sx, sy){
  const svg = $('planSvg'); if (!svg) return;
  const a = svgPt(svg, {clientX:sx, clientY:sy});
  if (pz.cx == null){ pz.cx = st.room.L/2; pz.cy = st.room.W/2; }
  pz.k = clamp(k, 1, 10); applyPlanBox();
  if (pz.k > 1){ const b = svgPt(svg, {clientX:sx, clientY:sy}); pz.cx += a.x - b.x; pz.cy += a.y - b.y; applyPlanBox(); }
}
const ppts = new Map(); let ppinch = null, ppan = null;
$('plan').addEventListener('pointerdown', e => {
  ppts.set(e.pointerId, {x:e.clientX, y:e.clientY});
  if (ppts.size == 2){
    // second finger: stop moving the unit, pinch instead
    if (pd){ if (pd.moved) save(); pd = null; redrawRoom(true); }
    ppan = null; const [a, b] = [...ppts.values()];
    ppinch = {d:Math.hypot(a.x - b.x, a.y - b.y), k:pz.k};
  }
}, true);
$('plan').addEventListener('pointermove', e => {
  if (!ppts.has(e.pointerId)) return; ppts.set(e.pointerId, {x:e.clientX, y:e.clientY});
  if (ppinch && ppts.size == 2){
    e.stopImmediatePropagation(); const [a, b] = [...ppts.values()];
    zoomPlanAt(ppinch.k * Math.hypot(a.x - b.x, a.y - b.y) / Math.max(20, ppinch.d), (a.x + b.x)/2, (a.y + b.y)/2);
  }
}, true);
const plift = e => { ppts.delete(e.pointerId); if (ppts.size < 2) ppinch = null; };
$('plan').addEventListener('pointerup', plift, true); $('plan').addEventListener('pointercancel', plift, true);
$('plan').addEventListener('pointerdown', e => {
  const g = e.target.closest('g[data-id]'), svg = $('planSvg'); if (!svg || ppinch) return;
  if (e.target.closest('#planFit')) return;
  if (!g){ ppan = {sx:e.clientX, sy:e.clientY, x:e.clientX, y:e.clientY, moved:false}; try { $('plan').setPointerCapture(e.pointerId); } catch(_){} return; }
  if (e.ctrlKey || e.metaKey){ ctrlPick(byId(+g.dataset.id), e.clientX, e.clientY); return; }
  const u = byId(+g.dataset.id), inGrp = picked().length > 1 && isPicked(u.id), again = st.sel == u.id || inGrp;
  if (!inGrp) unpickAll();
  st.sel = u.id;
  const p = svgPt(svg, e), b = bboxOf(u);
  pd = {u, grp: inGrp ? picked().filter(id => id != u.id).map(byId) : [], ox:p.x - b.x0, oz:p.y - b.z0, sx:e.clientX, sy:e.clientY, moved:false}; try { $('plan').setPointerCapture(e.pointerId); } catch(_){}
  if (!again){ closeMenu(); redrawRoom(); }
});
$('plan').addEventListener('pointermove', e => {
  if (ppinch) return;
  if (ppan){
    if (!ppan.moved && Math.hypot(e.clientX - ppan.sx, e.clientY - ppan.sy) < 6) return; ppan.moved = true;
    if (pz.k > 1){ const svg = $('planSvg'), r = svg.getBoundingClientRect(), vb = planBox(), s = Math.max(vb[2] / r.width, vb[3] / r.height);
      pz.cx -= (e.clientX - ppan.x) * s; pz.cy -= (e.clientY - ppan.y) * s; applyPlanBox(); }
    ppan.x = e.clientX; ppan.y = e.clientY; return;
  }
  if (!pd) return;
  // a small wobble of the finger is still a tap: the unit only moves after 6 px
  if (!pd.moved){ if (Math.hypot(e.clientX - pd.sx, e.clientY - pd.sy) < 6) return; pd.moved = true; closeMenu(); }
  const p = svgPt($('planSvg'), e);
  moveGroup(pd.u, pd.grp, () => moveTo(pd.u, Math.round(p.x - pd.ox), Math.round(p.y - pd.oz), true)); dragRedraw();
});
$('plan').addEventListener('pointerup', e => {
  if (ppan){ const tap = !ppan.moved; ppan = null; if (tap && st.sel != null){ st.sel = null; unpickAll(); closeMenu(); redrawRoom(); } return; }   // a tap on empty space
  if (!pd) return; const tap = !pd.moved; pd = null;
  if (tap) tapUnit(e.clientX, e.clientY); else { save(); redrawRoom(true); } });
$('plan').addEventListener('pointercancel', () => { ppan = null; if (pd){ pd = null; save(); redrawRoom(true); } });
$('plan').addEventListener('click', e => { if (e.target.closest('#planFit')){ pz.k = 1; applyPlanBox(); } });
$('plan').addEventListener('wheel', e => { e.preventDefault(); zoomPlanAt(pz.k * Math.exp(-e.deltaY * 0.0015), e.clientX, e.clientY); }, {passive:false});
function svgPt(svg, e){ const pt = svg.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY; return pt.matrixTransform(svg.getScreenCTM().inverse()); }

/* ---------- 3D ---------- */
/* evening: round lamps in the ceiling, about every 1.2 m (for the look) */
function downlights(){
  const R = st.room, at = len => { const n = Math.max(1, Math.round((len - 1900) / 1200) + 1); return Array.from({length:n}, (_, i) => n == 1 ? len/2 : 950 + (len - 1900) * i / (n - 1)); };
  return at(R.L).flatMap(x => at(R.W).flatMap(z => [[48, 20], [20, 48], [36, 36]].map(([a, b]) => ({x0:x - a, x1:x + a, z0:z - b, z1:z + b, y0:R.H - 3, y1:R.H, c:'#fff3dc', tag:'led'}))));
}
let view = null, dirty = true, meshKey = '', lastRun = null;
function ensureView(){
  if (view) return;
  try { view = new GL3D.View3D($('cv')); }
  catch(err){ console.error(err); $('cv').parentElement.innerHTML = '<p class="hint" style="padding:20px">3D is not available on this computer (WebGL is off). The plan still works.</p>'; return; }
  fitCam(true); bind3D();
  (function loop(){ if (dirty && view && $('room').classList.contains('on')){ dirty = false; view.render(); } requestAnimationFrame(loop); })();
}
function fitCam(reset){
  if (!view) return; const R = st.room;
  view.cam.target = [R.L/2, 900, R.W/2];
  if (reset){
    // a tall narrow screen (phone upright) needs the camera further back to see the whole room
    const cv = $('cv'), asp = cv.clientWidth && cv.clientHeight ? cv.clientWidth / cv.clientHeight : 1.6;
    view.cam.dist = (Math.max(R.L, R.W) * 1.55 + 1500) * clamp(1.25 / asp, 1, 2.2);
  }
  dirty = true;
}
function build3D(){
  if (!view) return;
  const R = st.room, s = S(), C = GU.COLORS, wc = C.wall[s.wall][1], fc = C.floor[s.floor][1], t = 100;
  view.setGroup('floor', [{x0:-t, x1:R.L + t, y0:-30, y1:0, z0:-t, z1:R.W + t, c:fc}], e => e[1] > 0);
  const lk = lookOf(s), ev = st.light == 'evening', fin = {ends:lk.ends, cornice:lk.cornice, pelmet:lk.pelmet, led:lk.led};
  units().forEach(prep); lastRun = GU.finishRun(units(), s, R, fin); lookNote();
  view.setGroup('ceil', [{x0:-t, x1:R.L + t, y0:R.H, y1:R.H + 30, z0:-t, z1:R.W + t, c:'#f4f2ec'}].concat(ev ? downlights() : []), e => e[1] < R.H);
  // light: LED strips, windows (daylight comes from the side with the windows)
  const wins = openings().filter(o => o.k == 'window').map(o => { const {x0, x1, y0, y1} = openSpan(o), w = o.wall, m = (x0 + x1)/2, h = (x1 - x0)/2, y = (y0 + y1)/2;
    const p = w == 'B' ? [m, y, 0] : w == 'F' ? [m, y, R.W] : w == 'L' ? [0, y, m] : [R.L, y, m], u = {B:[h,0,0], F:[-h,0,0], L:[0,0,-h], R:[0,0,h]}[w];
    return {p, u, v:[0, (y1 - y0)/2, 0], w, s:h*(y1 - y0)}; }).sort((a, b) => b.s - a.s);
  const side = k => wins.filter(w => w.w == k).reduce((a, w) => a + w.s, 0);
  view.setLook({mode:ev ? 'evening' : 'day', leds:[...lastRun.leds].sort((a, b) => Math.hypot(b.a[0]-b.b[0], b.a[2]-b.b[2]) - Math.hypot(a.a[0]-a.b[0], a.a[2]-a.b[2])), wins, mirror:side('R') > side('L')});
  // walls with the windows and doors cut out; frames, glass and door leaves hide with their wall
  const face = {B: e => e[2] > 0, F: e => e[2] < R.W, L: e => e[0] > 0, R: e => e[0] < R.L};
  Object.keys(WALLS).forEach(w => { view.setGroup('w' + w, wallBoxes(w, wc), face[w]); view.setGroup('o' + w, openingParts(w, ev), face[w], true); });
  // doors and drawers drawn shut, each one can open with an animation (click it, or "Open doors").
  // Every unit is its own 3D group, built again only when it changed (moving one unit stays smooth).
  const s3 = Object.assign({}, s, {open:false, anim:true, lite:true}), sk = JSON.stringify(s3), built = view._built || (view._built = {}), seen = new Set();
  units().forEach(u => { prep(u); const name = 'u' + u.id, E = lastRun.ends[u.id], key = JSON.stringify(u) + sk + JSON.stringify(E || 0); seen.add(name);
    if (built[name] === key) return; built[name] = key;
    view.setGroup(name, GU.worldBoxes(u, E ? Object.assign({}, s3, {ends:E}) : s3));
    new Set(Object.values(view.movers).filter(r => r.g == name).map(r => r.grp)).forEach(k => { if (roomOpen[k]) view.openGroup(k, true, true); }); });
  Object.keys(built).forEach(n => { if (!seen.has(n)){ view.removeGroup(n); delete built[n]; } });
  buildSel();
}
function buildSel(){
  if (!view) return; const bad = clashes(), L = [];
  picked().map(byId).forEach(u => { const y = yRange(u); GU.footprint(u).forEach(p => L.push({x0:p.x0, x1:p.x1, z0:p.z0, z1:p.z1, y0:y[0], y1:y[1]})); });
  view.setLines('sel', L, '#cc9575');
  const B = []; units().forEach(o => { if (bad.has(o.id) && o.id != st.sel){ const y = yRange(o); GU.footprint(o).forEach(p => B.push({x0:p.x0, x1:p.x1, z0:p.z0, z1:p.z1, y0:y[0], y1:y[1]})); } });
  view.setLines('bad', B, '#c0392b');
  dirty = true;
}
/* the unit under the mouse in 3D (box around the whole unit, doors included) */
function pick3D(e){
  const ray = view.ray(e.clientX, e.clientY); let best = null;
  units().forEach(u => { const y = yRange(u);
    const bs = GU.worldBoxes(u, Object.assign({}, S(), {open:false})), b = {x0:Math.min(...bs.map(q=>q.x0)), x1:Math.max(...bs.map(q=>q.x1)), z0:Math.min(...bs.map(q=>q.z0)), z1:Math.max(...bs.map(q=>q.z1)), y0:y[0], y1:y[1]};
    const t = GL3D.hitBox(ray, b); if (t != null && (!best || t < best.t)) best = {u, t, p:[ray.o[0]+t*ray.d[0], ray.o[1]+t*ray.d[1], ray.o[2]+t*ray.d[2]]};
  });
  return best;
}
function bind3D(){
  const cv = $('cv'); let drag = null;
  // touch: two fingers = pinch to zoom and move together to pan
  const pts = new Map(); let pinch = null;
  const two = () => { const [a, b] = [...pts.values()]; return {d:Math.hypot(a.x - b.x, a.y - b.y), x:(a.x + b.x)/2, y:(a.y + b.y)/2}; };
  cv.addEventListener('pointerdown', e => { pts.set(e.pointerId, {x:e.clientX, y:e.clientY});
    if (pts.size == 2){ if (drag && drag.k == 'unit'){ save(); redrawRoom(true); } drag = null; pinch = Object.assign(two(), {dist:view.cam.dist}); } }, true);
  cv.addEventListener('pointermove', e => {
    if (!pts.has(e.pointerId)) return; pts.set(e.pointerId, {x:e.clientX, y:e.clientY});
    if (pinch && pts.size == 2){
      e.stopImmediatePropagation(); const n = two(), c = view.cam;
      c.dist = clamp(pinch.dist * pinch.d / Math.max(20, n.d), 800, 40000);
      const k = c.dist / 900, dx = n.x - pinch.x, dy = n.y - pinch.y, sy = Math.sin(c.yaw), cy = Math.cos(c.yaw);
      c.target[0] -= dx * cy * k; c.target[2] -= -dx * sy * k; c.target[1] = clamp(c.target[1] + dy * k, 0, st.room.H);
      pinch.x = n.x; pinch.y = n.y; dirty = true;
    }
  }, true);
  const lift = e => { pts.delete(e.pointerId); if (pts.size < 2) pinch = null; };
  cv.addEventListener('pointerup', lift, true); cv.addEventListener('pointercancel', lift, true);
  cv.addEventListener('contextmenu', e => e.preventDefault());
  cv.addEventListener('pointerdown', e => {
    if (pinch) return;
    cv.setPointerCapture(e.pointerId);
    const pan = e.button == 2 || e.shiftKey;
    const hit = !pan && pick3D(e);
    if (hit && (e.ctrlKey || e.metaKey)){ ctrlPick(hit.u, e.clientX, e.clientY); return; }
    if (hit){
      const inGrp = picked().length > 1 && isPicked(hit.u.id), again = st.sel == hit.u.id || inGrp;
      if (!inGrp) unpickAll();
      st.sel = hit.u.id; const b = bboxOf(hit.u);
      drag = {k:'unit', u:hit.u, grp: inGrp ? picked().filter(id => id != hit.u.id).map(byId) : [], y:hit.p[1], ox:hit.p[0] - b.x0, oz:hit.p[2] - b.z0, sx:e.clientX, sy:e.clientY}; cv.style.cursor = 'grabbing';
      if (!again){ closeMenu(); redrawRoom(); }
    } else drag = {k: pan ? 'pan' : 'orbit', x:e.clientX, y:e.clientY, sx:e.clientX, sy:e.clientY};
  });
  cv.addEventListener('pointermove', e => {
    if (!drag || pinch) return;
    if (!drag.moved){ if (Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) < 6) return; drag.moved = true; if (drag.k == 'unit') closeMenu(); }
    if (drag.k == 'unit'){
      const p = GL3D.hitPlaneY(view.ray(e.clientX, e.clientY), drag.y); if (!p) return;
      moveGroup(drag.u, drag.grp, () => moveTo(drag.u, Math.round(p[0] - drag.ox), Math.round(p[2] - drag.oz), true)); dragRedraw(); return;
    }
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.x = e.clientX; drag.y = e.clientY;
    const c = view.cam;
    if (drag.k == 'orbit'){ c.yaw -= dx * .008; c.pitch = clamp(c.pitch + dy * .008, -0.2, 1.53); }
    else { const k = c.dist / 900, sy = Math.sin(c.yaw), cy = Math.cos(c.yaw);
      c.target[0] -= (dx * cy) * k; c.target[2] -= (-dx * sy) * k; c.target[1] = clamp(c.target[1] + dy * k, 0, st.room.H); }
    dirty = true;
  });
  const up = e => {
    const d = drag; drag = null; cv.style.cursor = '';
    if (!d) return;
    const tap = !d.moved && e.type == 'pointerup';
    // a click on a door / drawer opens or shuts it; a double-click opens the unit's menu instead
    // (the door waits a moment to see if a second click comes)
    const g = tap && view.moverAt(e.clientX, e.clientY);
    if (d.k == 'unit'){
      if (tap){ clearTimeout(doorT); doorT = null;
        if (!tapUnit(e.clientX, e.clientY) && g) doorT = setTimeout(() => { doorT = null; toggleDoor(g); }, 280); }
      else { save(); redrawRoom(true); } }
    else if (tap && g) toggleDoor(g);                                // an open door sticking out of the unit
    else if (tap && d.k == 'orbit' && st.sel != null){ st.sel = null; unpickAll(); closeMenu(); redrawRoom(); }   // a tap on empty space
  };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  cv.addEventListener('wheel', e => { e.preventDefault(); view.cam.dist = clamp(view.cam.dist * Math.exp(e.deltaY * 0.0012), 800, 40000); dirty = true; }, {passive:false});
  window.addEventListener('resize', () => dirty = true);
}
document.addEventListener('keydown', e => {
  if (st.tab != 'room' || /INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return;
  if (e.ctrlKey || e.metaKey){
    if (!$('modal').hidden) return;
    if (e.code == 'KeyZ'){ e.preventDefault(); undoStep(e.shiftKey); } else if (e.code == 'KeyY'){ e.preventDefault(); undoStep(true); }
    return; }                                                       // Ctrl + R etc. belong to the browser
  if (e.code == 'KeyO'){ toggleOpen(); return; }
  if (e.key == 'Escape'){ if (menu.open) closeMenu(); closeDrawer(); if ((st.multi || []).length){ unpickAll(); redrawRoom(); } return; }
  if (picked().length > 1){ if (e.key == 'Delete' || e.key == 'Backspace'){ e.preventDefault(); const n = picked().length; removeSel(); toast(n + ' units deleted'); } return; }
  const u = byId(st.sel); if (!u) return;
  if (e.code == 'KeyR'){ rotate(u); save(); redrawRoom(true); }
  if (e.key == 'Delete' || e.key == 'Backspace'){ e.preventDefault(); removeSel(); toast(UNITS[u.t].label + ' deleted · Undo brings it back'); return; }
  const step = e.shiftKey ? 100 : 10, mv = {ArrowLeft:[-step,0], ArrowRight:[step,0], ArrowUp:[0,-step], ArrowDown:[0,step]}[e.key];
  if (mv){ e.preventDefault(); u.x += mv[0]; u.z += mv[1]; hist.tag = 'nudge' + u.id; save(); redrawRoom(true); }
});

/* ---------- redraw ---------- */
/* while a unit is dragged: draw at most once a frame */
let dragRaf = 0;
function dragRedraw(){ if (!dragRaf) dragRaf = requestAnimationFrame(() => { dragRaf = 0; redrawRoom(true, true); }); }
function redrawRoom(geom, fast){
  if (dragRaf){ cancelAnimationFrame(dragRaf); dragRaf = 0; }
  if (!$('room').classList.contains('on')) return;
  const bad = clashes();
  renderPlan(bad);
  if (!fast){ renderSel(); renderList(bad); renderPalette(); orderTag();
    $('sWy').disabled = S().wallAuto; if (S().wallAuto) $('sWy').value = wallLine(); }
  else { const u = byId(st.sel), b = u && bboxOf(u); if (b && $('selX')){ $('selX').value = Math.round(b.x0); $('selZ').value = Math.round(b.z0); } }
  if (geom) build3D(); else buildSel();
}

/* ---------- example kitchen ---------- */
function example(){
  st.room = {L:4000, W:3000, H:2400}; bindRoomInputs();
  st.units = []; st.seq = 1;
  const A = (t, W, x, z, r, extra) => { const d = UNITS[t]; const u = Object.assign({id:st.seq++, t, W, H:d.h[2], D:d.d[2], W2:d.w2 ? d.w2[2] : undefined, x, z, r}, extra || {}); st.units.push(prep(u)); return u; };
  A('tallFridge', 600, 0, 0, 0); A('tallOven', 600, 600, 0, 0);
  A('drawer', 500, 1200, 0, 0); A('hob', 600, 1700, 0, 0); A('base', 800, 2300, 0, 0);
  A('cornerBase', 900, 4000 - 900, 0, 1, {W2:900});
  A('sink', 800, 4000 - 570, 900, 1); A('base', 600, 4000 - 570, 1700, 1); A('drawer', 400, 4000 - 570, 2300, 1);
  A('wall', 500, 1200, 0, 0); A('wall', 600, 1700, 0, 0); A('wall', 600, 2300, 0, 0); A('wall', 500, 2900, 0, 0);
  A('cornerWall', 600, 4000 - 600, 0, 1, {W2:600});
  A('wall', 600, 4000 - 300, 1600, 1);
  st.sel = null; save(); fitCam(true); redrawRoom(true); markClean(null);
  toast('Example kitchen loaded');
}

/* ---------- orders: a whole kitchen saved for a customer, kept in this browser ---------- */
const OKEY = 'gkOrders1';
function loadOrders(){ try { const a = JSON.parse(localStorage.getItem(OKEY) || '[]'); return Array.isArray(a) ? a : []; } catch(e){ return []; } }
function storeOrders(a){ try { localStorage.setItem(OKEY, JSON.stringify(a)); return true; } catch(e){ toast('Could not save: the browser storage is full'); return false; } }
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`; };
const newId = () => 'o' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
/* what an order keeps: room (with windows and doors), units, doors and finishes */
function kitchenData(){ return JSON.parse(JSON.stringify({room:st.room, units:units(), seq:st.seq, S:Object.assign({}, st.S, {open:false})})); }   // open doors are only a view
const kitchenSnap = () => JSON.stringify(kitchenData());
function markClean(id){ st.order = {id:id || null, snap:kitchenSnap()}; save(); orderTag(); }
/* ---------- undo / redo (room planner): every change of the kitchen keeps the kitchen before it ---------- */
const histKey = k => k.replace(/,"elev":-?[\d.]+/g, '');              // worked out from the room, not a change
/* called by save(): remembers the kitchen as it was before this change. Arrow-key steps in a row count as one. */
function record(){
  if (!hist.on) return;
  const k = kitchenSnap(), key = histKey(k), tag = hist.tag, now = Date.now(); hist.tag = null;
  if (key == hist.key){ hist.last = k; return; }
  if (!(tag && tag == hist.lastTag && now - hist.at < 1200)){ hist.undo.push({k:hist.last, order:hist.mark}); if (hist.undo.length > 60) hist.undo.shift(); }
  Object.assign(hist, {last:k, key, lastTag:tag, at:now, mark:null, redo:[]}); undoButtons();
}
function histReset(){ const k = kitchenSnap(); Object.assign(hist, {on:true, undo:[], redo:[], last:k, key:histKey(k), tag:null, lastTag:null, mark:null}); undoButtons(); }
function undoButtons(){ $('undoBtn').disabled = !hist.undo.length; $('redoBtn').disabled = !hist.redo.length; }
function undoStep(redo){
  const from = redo ? hist.redo : hist.undo, to = redo ? hist.undo : hist.redo, e = from.pop(); if (!e) return;
  to.push({k:hist.last, order:e.order ? st.order || {id:null, snap:null} : null});
  const k = JSON.parse(e.k), open = !!S().open;
  hist.on = false;
  st.room = k.room; st.units = k.units; st.seq = k.seq; st.S = k.S;
  if (e.order) st.order = e.order;                       // back over "Clear room" / "Example kitchen": the plan that was open
  if (!byId(st.sel)) st.sel = null;
  st.multi = (st.multi || []).filter(id => byId(id));
  bindRoomInputs(); S().open = open; $('openBtn').setAttribute('aria-pressed', open); $('openBtn').textContent = open ? 'Close doors' : 'Open doors';
  refreshFinish();
  const now = kitchenSnap(); Object.assign(hist, {on:true, last:now, key:histKey(now), lastTag:null, mark:null});
  save(); undoButtons(); toast(redo ? 'Put back' : 'Undone', 1200);
}
$('undoBtn').onclick = () => undoStep(false);
$('redoBtn').onclick = () => undoStep(true);
function isDirty(){ const o = st.order; return !o || o.snap == null ? units().length > 0 : o.snap != kitchenSnap(); }
function curOrder(){ const id = st.order && st.order.id; return id ? loadOrders().find(o => o.id == id) || null : null; }
function orderTag(){
  const el = $('ordTag'); if (!el) return;
  const o = curOrder(), d = isDirty();
  el.textContent = o ? `${o.name}${o.job ? ' · ' + o.job : ''}${d ? ' · not saved' : ''}` : (d ? 'Not saved' : '');
  el.title = el.textContent; el.classList.toggle('dirty', d);
}
function modal(html, bind){ const m = $('modal'); m.innerHTML = `<div class="mbody">${html}</div>`; m.hidden = false; bind(m); const f = m.querySelector('input,textarea,button'); if (f) f.focus(); }
function closeModal(){ $('modal').hidden = true; $('modal').innerHTML = ''; }
$('modal').addEventListener('click', e => { if (e.target.id == 'modal') closeModal(); });
document.addEventListener('keydown', e => { if (e.key == 'Escape' && !$('modal').hidden) closeModal(); });
/* Save order: customer name (required), job number, date (today), notes */
function saveOrderDialog(){
  const o = curOrder() || {}, v = k => esc(o[k] || '');
  modal(`<h3 id="modalTitle">${o.id ? 'Save plan' : 'Save as a new plan'}</h3>
    <p class="hint" style="margin-top:0">Saves the whole kitchen: room size, windows and doors, all units, doors and finishes.</p>
    <label class="f" for="oName">Customer name *</label><input type="text" id="oName" value="${v('name')}" autocomplete="off">
    <div class="row"><div><label class="f" for="oJob">Job number</label><input type="text" id="oJob" value="${v('job')}" autocomplete="off"></div>
      <div><label class="f" for="oDate">Date</label><input type="date" id="oDate" value="${esc(o.date || today())}"></div></div>
    <label class="f" for="oNotes">Notes</label><textarea id="oNotes">${v('notes')}</textarea>
    <p class="warn" id="oErr" hidden>Please type the customer name.</p>
    <div class="btns"><button type="button" class="btn ghost" id="oCancel">Cancel</button>
      ${o.id ? `<button type="button" class="btn ghost" id="oNew">Save as new plan</button>` : ''}
      <button type="button" class="btn" id="oSave">${o.id ? 'Save changes' : 'Save plan'}</button></div>`, m => {
    const go = asNew => {
      const name = m.querySelector('#oName').value.trim();
      if (!name){ m.querySelector('#oErr').hidden = false; m.querySelector('#oName').focus(); return; }
      const all = loadOrders(), now = new Date().toISOString(), keep = !asNew && o.id && all.find(x => x.id == o.id);
      const rec = Object.assign(keep || {id:newId(), created:now}, {name, job:m.querySelector('#oJob').value.trim(), date:m.querySelector('#oDate').value || today(),
        notes:m.querySelector('#oNotes').value.trim(), saved:now, data:kitchenData()});
      if (!keep) all.push(rec);
      if (!storeOrders(all)) return;
      markClean(rec.id); closeModal(); renderOrders(); toast(`Plan saved: ${name}`);
    };
    m.querySelector('#oCancel').onclick = closeModal;
    m.querySelector('#oSave').onclick = () => go(false);
    if (m.querySelector('#oNew')) m.querySelector('#oNew').onclick = () => go(true);
    m.querySelectorAll('input[type=text]').forEach(i => i.addEventListener('keydown', e => { if (e.key == 'Enter') go(false); }));
  });
}
$('saveOrderBtn').onclick = saveOrderDialog;
$('openPlanBtn').onclick = () => setTab('orders');
/* open an order: its kitchen goes into the Room planner */
function openOrder(id){
  const o = loadOrders().find(x => x.id == id); if (!o) return;
  if (st.order && st.order.id == id && !isDirty()){ setTab('room'); return; }
  if (isDirty() && !confirm('The room has changes that are not saved.\n\nOpen this plan anyway? The changes will be lost.')) return;
  const k = JSON.parse(JSON.stringify(o.data || {}));
  const sizes = u => [u.W, u.W2, u.H, u.D].join(); let fixed = 0;
  st.room = Object.assign({}, DEF.room, k.room);
  st.units = (k.units || []).filter(u => UNITS[u.t]).map(u => { const a = sizes(u); fixSaved(u); if (sizes(u) != a) fixed++; return u; });
  st.units.forEach(prep);
  st.seq = Math.max(k.seq || 1, ...st.units.map(u => u.id + 1)); st.S = Object.assign({}, DEF.S, k.S);
  st.sel = null; st.multi = []; closeMenu();
  bindRoomInputs(); refreshFinish(); renderCat(); markClean(o.id);
  setTab('room'); fitCam(true); redrawRoom(true);
  toast(`Opened: ${o.name}` + (fixed ? `. ${fixed} unit${fixed > 1 ? 's' : ''} changed to the standard size, check the gaps` : ''), fixed ? 7000 : 0);
  histReset();                                           // undo does not go back into the plan that was open before
}
function duplicateOrder(id){
  const all = loadOrders(), o = all.find(x => x.id == id); if (!o) return;
  const now = new Date().toISOString(), c = Object.assign(JSON.parse(JSON.stringify(o)), {id:newId(), name:o.name + ' (copy)', created:now, saved:now});
  all.push(c); if (storeOrders(all)){ renderOrders(); toast('Plan copied'); }
}
function deleteOrder(id){
  const all = loadOrders(), o = all.find(x => x.id == id); if (!o) return;
  if (!confirm(`Delete the plan "${o.name}"${o.job ? ' (' + o.job + ')' : ''}?\n\nThis cannot be undone. (Export it first if you want to keep a copy.)`)) return;
  if (storeOrders(all.filter(x => x.id != id))){ if (st.order && st.order.id == id){ st.order.id = null; save(); } renderOrders(); orderTag(); toast('Plan deleted'); }
}
const fileName = o => `Gallagher plan ${[o.job, o.name].filter(Boolean).join(' ')}`.replace(/[\\/:*?"<>|]+/g, ' ').trim() + '.json';
function exportOrder(id){
  const o = loadOrders().find(x => x.id == id); if (!o) return;
  saveFile(fileName(o), {gallagherPlan:1, plan:o}); toast('Plan file saved (look in Downloads)');
}
function saveFile(name, data){
  const blob = new Blob([JSON.stringify(data, null, 1)], {type:'application/json'});
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}
/* every saved plan in one file */
$('ordBackup').onclick = () => {
  const all = loadOrders(); if (!all.length){ toast('No saved plans yet'); return; }
  saveFile(`Gallagher plans backup ${today()}.json`, {gallagherPlans:1, saved:new Date().toISOString(), plans:all});
  toast(`${all.length} plan${all.length > 1 ? 's' : ''} saved in one file (look in Downloads)`, 4000);
};
$('ordImport').onclick = () => $('ordFile').click();
$('ordFile').onchange = e => {
  const f = e.target.files && e.target.files[0]; e.target.value = ''; if (!f) return;
  const r = new FileReader();
  r.onload = () => {
    let L = [], backup = false;
    try { const j = JSON.parse(r.result) || {}; backup = !!j.gallagherPlans; L = backup ? j.plans : [j.gallagherPlan ? j.plan : j.gallagherOrder ? j.order : null]; } catch(err){}
    L = (Array.isArray(L) ? L : []).filter(o => o && o.data && Array.isArray(o.data.units));
    if (!L.length){ toast(backup ? 'There are no plans in this file' : 'This file is not a Gallagher plan'); return; }
    const all = loadOrders(), now = new Date().toISOString(); let n = 0, here = 0;
    L.forEach(o => {
      const same = all.find(x => x.id == o.id);
      if (backup && same && same.saved == o.saved){ here++; return; }          // a backup never doubles or overwrites a plan
      all.push(Object.assign(o, {id:same || !/^[\w-]+$/.test(o.id || '') ? newId() : o.id, imported:now, name:(o.name || 'Imported plan') + (backup && same ? ' (from backup)' : '')})); n++;
    });
    if (n && !storeOrders(all)) return;
    renderOrders();
    toast(!backup ? `Imported: ${L[0].name}` : `${n} plan${n == 1 ? '' : 's'} brought back` + (here ? `, ${here} already here` : ''), 4000);
  };
  r.readAsText(f);
};
const niceDate = s => { if (!s) return ''; const d = new Date(s.length == 10 ? s + 'T12:00' : s); return isNaN(d) ? s : d.toLocaleDateString('en-IE', {day:'numeric', month:'short', year:'numeric'}); };
function renderOrders(){
  const box = $('ordList'); if (!box) return;
  const q = ($('ordSearch').value || '').trim().toLowerCase(), cur = st.order && st.order.id;
  const L = loadOrders().filter(o => !q || (o.name || '').toLowerCase().includes(q) || (o.job || '').toLowerCase().includes(q))
    .sort((a, b) => (b.saved || b.created || '').localeCompare(a.saved || a.created || ''));
  const n = loadOrders().length;
  box.innerHTML = L.length ? L.map(o => `<div class="orow${o.id == cur ? ' cur' : ''}"><div class="oinfo"><b>${esc(o.name)}</b>${o.job ? ` · Job ${esc(o.job)}` : ''}${o.id == cur ? ' · <span style="color:var(--cu2)">open in the Room planner</span>' : ''}
      <div>Date ${esc(niceDate(o.date))} · ${(o.data && o.data.units || []).length} units · saved ${esc(niceDate(o.saved))}${o.notes ? ' · ' + esc(o.notes.slice(0, 80)) + (o.notes.length > 80 ? '…' : '') : ''}</div></div>
      <div class="btns"><button type="button" class="btn small" data-oact="open" data-id="${o.id}">Open plan</button>
        <button type="button" class="btn ghost small" data-oact="print" data-id="${o.id}">Print / PDF</button>
        <button type="button" class="btn ghost small" data-oact="dup" data-id="${o.id}">Duplicate</button>
        <button type="button" class="btn ghost small" data-oact="exp" data-id="${o.id}">Export</button>
        <button type="button" class="btn danger small" data-oact="del" data-id="${o.id}">Delete</button></div></div>`).join('')
    : `<p class="hint">${n ? 'No plan matches the search.' : 'No saved plans yet. In the Room planner press "Save plan".'}</p>`;
  box.querySelectorAll('[data-oact]').forEach(b => b.onclick = () => ({open:openOrder, print:printOrder, dup:duplicateOrder, exp:exportOrder, del:deleteOrder})[b.dataset.oact](b.dataset.id));
}
$('ordSearch').oninput = renderOrders;
/* Print / PDF: customer, job, date, notes, finishes and all units with their sizes */
function unitDetails(u){
  const d = UNITS[u.t], out = [], T = f => { try { const v = f(); if (v) out.push(v); } catch(e){} };
  T(() => d.dl && GU.drawerSet(u) && GU.drawerSetLabel(GU.drawerSet(u)));
  T(() => d.ff && 'Fridge: ' + (GU.FF_TYPES.find(([k]) => k == GU.ffOf(u)) || [])[1]);
  T(() => { const o = !d.oven && GU.doorsOf(u); return o && o.d ? 'Doors ' + o.d.join(' + ') : ''; });
  T(() => d.oven && GU.ovenOf(u) && 'Oven: ' + GU.ovenLabel(GU.ovenOf(u)));
  T(() => u.t == 'topBox' && (GU.topBoxDoor(u) == 'lift' ? 'Lift-up door (D40)' : GU.fronts(u).length + ' hinged door' + (GU.fronts(u).length > 1 ? 's' : '')));
  T(() => u.t == 'tallDisplay' && (n => `${n} ${u.gl === 0 ? 'plain' : 'glass'} doors, ` + (n == 2 ? `the pair folds to the ${u.fs == 'R' ? 'right' : 'left'}` : n == 3 ? 'two fold to the left, one opens to the right' : 'two fold to each side'))(GU.displayDoors(u)));
  T(() => d.blind && (b => `Door ${b.door}, panel ${b.pnl}, blank panel ${b.blank}, return ${b.fil}`)(GU.blindParts(u)));
  T(() => d.L && (c => `Doors ${c.DA} + ${c.DB} × ${c.Dh}`)(GU.cornerCalc(u)));
  T(() => GU.hasSingleDoor(u) && (u.hand == 'R' ? 'Right hand (hinges right)' : 'Left hand (hinges left)'));
  T(() => (u.style || u.door) && (f => `Own door: ${GU.RANGES[f.style].name} · ${GU.COLORS.door[f.door][0]}`)(GU.finishOf(u, S())));
  return out.join(' · ');
}
function finishRows(s){
  const C = GU.COLORS, R = GU.RANGES, nm = (o, k) => (o[k] || [k])[0];
  const zone = (z, label) => { const st_ = s['style' + z] || s.style, dv = s['door' + z] || s.door;
    return `<tr><td>${label}</td><td>${esc((R[st_] || {}).name || st_)}${(R[st_] || {}).sup && R[st_].sup != 'Generic' ? ' (' + esc(R[st_].sup) + ')' : ''} · ${esc(nm(C.door, dv))}</td></tr>`; };
  return zone('', 'Base units') + zone('W', 'Wall units') + zone('T', 'Tall units') +
    `<tr><td>Handle</td><td>${esc(({bar:'Bar', knob:'Knob', none:'None'})[s.handleType] || s.handleType)} · ${esc(nm(C.handle, s.handle))}</td></tr>
    <tr><td>Worktop</td><td>${esc(nm(C.worktop, s.worktop))}, ${s.wt} mm</td></tr>
    <tr><td>Carcass</td><td>${esc(nm(C.carcass, s.carcass))}</td></tr>
    <tr><td>Legs / plinth</td><td>${s.plinth} mm</td></tr>
    <tr><td>Walls · floor</td><td>${esc(nm(C.wall, s.wall))} · ${esc(nm(C.floor, s.floor))}</td></tr>`;
}
function printOrder(id){
  const o = id ? loadOrders().find(x => x.id == id) : null; if (id && !o) return;
  const k = o ? o.data : kitchenData(), s = Object.assign({}, DEF.S, k.S), R = k.room || DEF.room;
  const U = (k.units || []).filter(u => UNITS[u.t]).map(u => fixSaved(JSON.parse(JSON.stringify(u))));
  const layerOrder = {base:0, tall:1, wall:2, counter:3, floor:4};
  U.sort((a, b) => (layerOrder[UNITS[a.t].layer] ?? 9) - (layerOrder[UNITS[b.t].layer] ?? 9) || (a.id - b.id));
  const opens = (R.open || []).map(w => `${w.k == 'window' ? 'Window' : 'Door'} ${w.w} × ${w.h} on the ${WALLS[w.wall][0].toLowerCase()}, ${w.x} from the ${WALLS[w.wall][1] == 'x' ? 'left' : 'back'} wall${w.k == 'window' ? ', ' + w.y + ' from the floor' : ''}`);
  $('printSheet').innerHTML = `<div class="ph"><div><h1>${esc(o ? o.name : 'Kitchen (not saved)')}</h1><div>Gallagher Kitchens · kitchen plan</div></div><img src="../assets/gallagher-logo-copper.png" alt=""></div>
    <table class="meta"><tr><td>Customer</td><td><b>${esc(o ? o.name : '')}</b></td></tr><tr><td>Job number</td><td>${esc(o && o.job || '')}</td></tr>
      <tr><td>Date</td><td>${esc(niceDate(o ? o.date : today()))}</td></tr>${o && o.notes ? `<tr><td>Notes</td><td>${esc(o.notes).replace(/\n/g, '<br>')}</td></tr>` : ''}
      <tr><td>Room</td><td>${R.L} × ${R.W}, height ${R.H} mm${opens.length ? '<br>' + opens.map(esc).join('<br>') : ''}</td></tr></table>
    <h2>Finishes</h2><table class="meta">${finishRows(s)}</table>
    <h2>Units (${U.length})</h2><table><tr><th>#</th><th>Unit</th><th>Width</th><th>Height</th><th>Depth</th><th>Details</th></tr>
      ${U.map((u, i) => `<tr><td>${i + 1}</td><td>${esc(UNITS[u.t].label)}</td><td>${u.W}${u.W2 && UNITS[u.t].L ? ' / ' + u.W2 : ''}</td><td>${u.H}</td><td>${u.D}</td><td>${esc(unitDetails(u))}</td></tr>`).join('')}</table>
    <p style="font-size:9pt;color:#555;margin-top:14px">All sizes in mm. Printed ${esc(niceDate(new Date().toISOString()))}.</p>`;
  const img = $('printSheet').querySelector('img');
  const go = () => setTimeout(() => window.print(), 50);
  if (img && !img.complete){ img.onload = img.onerror = go; } else go();
}


/* ---------- start ---------- */
// sizes saved before a rule changed follow the rule now
// (units of a type this version does not know are left out instead of breaking the page)
if (st.units){ st.units = st.units.filter(u => UNITS[u.t]); st.units.forEach(fixSize); }
if (!UNITS[st.cat.t]) st.cat.t = 'base';
if (st.pal && !UNITS[st.pal]) st.pal = null;
// carcass default is now Kronospan Grey Vintage Oak 5507 SN (Denis, 2026-12-17: the board Gallagher works with): move older saved settings over once
if (!S().cv4 || !GU.COLORS.carcass[S().carcass]){ S().carcass = 'kr5507'; S().cv3 = S().cv4 = true; save(); }
Object.keys(st.cat.sz).forEach(t => { if (!UNITS[t]) delete st.cat.sz[t]; });
renderTypes(); renderCat(); bindRoomInputs(); applyVM();
if (st.units == null){ st.units = []; setTab(st.tab); example(); }
setTab(st.tab);
histReset();

/* ---------- installed app: offline + automatic updates (sw.js) ---------- */
if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)){
  const started = Date.now(), sw = navigator.serviceWorker;
  let had = !!sw.controller, reloaded = false;
  sw.register('sw.js').then(reg => { reg.update(); setInterval(() => reg.update(), 60*60*1000); }).catch(err => console.error(err));
  sw.addEventListener('message', e => {
    const v = e.data && e.data.version; if (!v) return;
    const old = localStorage.getItem('gkVer');
    if (old && old != v) toast(`Updated to ${v}`, 5000);
    localStorage.setItem('gkVer', v);
    document.querySelector('.brand, header img')?.setAttribute('title', `Gallagher Kitchen Planner ${v}`);
  });
  const askVersion = () => sw.ready.then(r => (sw.controller || r.active)?.postMessage('version'));
  askVersion();
  sw.addEventListener('controllerchange', () => {
    // a new version took over: at start-up open it straight away, later on keep working and use it next time
    if (had && !reloaded && Date.now() - started < 15000){ reloaded = true; location.reload(); return; }
    if (had) toast('A new version is downloaded. It opens the next time you start the app.', 6000);
    had = true; askVersion();
  });
}
})();
