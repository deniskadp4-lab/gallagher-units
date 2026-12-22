/* Standard unit sizes: [min, max, default] in mm, hStd = the heights to pick from,
   rvoid = rear void behind the back. Shelf depth = depth - rear void - 18 mm board.
   Sources:
   - Widths, wall / display sizes, rear voids: Gallagher's own standard ranges.
   - Top box (Denis, 2026-12-17): door in the middle, 2.5 top + 2.5 bottom, so carcass = standard door + 5
     (door heights 215-650 of OS Doors / Uform / Springhill, data/door_sizes.json).
   - Base units (Denis, 2026-12-16): height 720 only (drawer unit 360 or 720), depth fixed 570.
   - Tall larder / fridge / oven (Denis, 2026-12-16): carcass heights from the Oven tall units
     section - 1965, 2145, 2150, 2155 (+ legs).
   - Wall units (Denis, 2026-12-16): heights 575, 720, 900 only.
   - Tall display stands on the worktop (no plinth). Blind corner: filler next to the door (default 40).
   - Tall larder / fridge door heights: standard door heights of one supplier (data/door_sizes.json),
     combinations made by tools/export_oven_data.py (TALL_DOORS in oven-data.js). doorSel = max doors.
   - Oven base: 600 wide only, always with a hob on top (Denis). Tall fridge housing and tall oven housing: 600 wide only.
   - Blind corner: L filler = panel next to the door (default 140) + return at 90 deg (35-40) that the next run butts against.
   - Bifold unit (key tallDisplay): on the worktop, no bottom, lower 500 open, fixed shelf, divider + 4 removable shelves, void 17; 3-4 doors fold (4: two each way).
   - Depth and shelves (Denis, 2026-12-16): depth 570 everywhere, shelves 470 everywhere
     (570 - 470 - 18 solid back = 82 void); bin unit shelf 520 (void 32). Oven base keeps its own
     void so the appliance fits. ALL tall units: shelf 525 (sink 470) (void 27) (Denis, 2026-12-17).
   - L corners (base / wall / larder): door formulas from the Gallagher Corner Unit Calculator (Denis's own
     tool) in units.js (cornerCalc), with the carcass depth 570 (wall 300, void 20). Tall display: up to 1800 wide, 1-4 doors, glass or plain.
   hFixed: only the listed heights; dFixed: depth cannot be changed. */
const TALL_H = [1965, 2145, 2150, 2155];
const WALL_HS = [575, 720, 900], WALL_H = [575, 900, 720];
const BASE = {group:'Base units', layer:'base', d:[570,570,570], dFixed:true, h:[720,720,720], hStd:[720], hFixed:true};
const GOLA = {group:'Gola units', layer:'base', d:[570,570,570], dFixed:true, h:[755,755,755], hStd:[755], hFixed:true, gola:'h',
  note:'Gola (handleless): Springhill Gola grid, base 755 high, fronts 715 under the Gola channel. No handles. Profile colour follows the handle colour (Copper = Brass, Black = Graphite, Chrome = Aluminium).'};
/* top box carcass heights: standard door heights 215-650 (OS Doors, Uform, Springhill) + 5 (2.5 top and bottom) */
// door heights 215–650 of OS Doors / Uform / Springhill (Springhill from the 2027 catalogue: 632 dropped, 310 / 448 / 640 added)
const TOPBOX_H = [...new Set([215,283,310,355,415,448,450,490,495,500,535,570,571,640,645,650].map(h => h + 5))].sort((a, b) => a - b);
window.UNITS = {
  base:        Object.assign({}, BASE, {label:'Base unit',              w:[150,1000,600], rvoid:82}),
  drawer:      Object.assign({}, BASE, {label:'Drawer unit',            w:[150,1000,600], h:[360,720,720], hStd:[360,720], rvoid:82, dl:true,
                note:'Front layouts: Springhill kitchen grid standard sizes. A 360 drawer unit takes one 355 drawer.'}),
  hob:         Object.assign({}, BASE, {label:'Hob unit',               w:[150,1000,600], rvoid:82, dl:true,
                note:'Hob unit = drawer unit sizes, with the hob shown on the worktop.'}),
  sink:        Object.assign({}, BASE, {label:'Sink unit',              w:[300,1000,600], rvoid:82, note:'Sink unit: bottom shelf 470. No solid back: a removable back panel 405 high (height − 315) and a removable shelf 300 deep, both on plastic clips; open niche above for the bowl, an aluminium bar at the top front instead of a top board.'}),
  binUnit:     Object.assign({}, BASE, {label:'Bin unit',               w:[150,1000,600], rvoid:32,
                note:'Pull-out bin: shelf 520 (570 − 520 − 18 solid back = 32 void).'}),
  ovenBase:    Object.assign({}, BASE, {label:'Oven base',              w:[600,600,600], rvoid:12}),
  cornerBase:  Object.assign({}, BASE, {label:'Base corner unit (L)',   w:[850,1300,900], w2:[850,1300,900], w2Label:'Second width', rvoid:82, L:true, note:'Sizes from the Gallagher Corner Unit Calculator: 180° (crocodile) hinges, gutter between the doors (none, or door material fixed to the door on top).'}),
  blindCorner: Object.assign({}, BASE, {label:'Blind corner base unit', w:[600,1500,1000], w2:[300,700,495], w2Label:'Door width', rvoid:82, blind:true, fil:[0,150,40], pnl:[0,300,140]}),
  wall:        {label:'Wall unit',              group:'Wall units', layer:'wall', w:[150,1000,600], d:[180,400,300], h:WALL_H, hStd:WALL_HS, hFixed:true, rvoid:5},
  cornerWall:  {label:'Wall corner unit (L)',   group:'Wall units', layer:'wall', w:[600,900,600], w2:[600,900,600], w2Label:'Second width', d:[200,400,300], h:WALL_H, hStd:WALL_HS, hFixed:true, rvoid:20, L:true, note:'Sizes from the Gallagher Corner Unit Calculator: 180° (crocodile) hinges, gutter between the doors (none, or door material fixed to the door on top).'},
  blindWall:   {label:'Blind corner wall unit', group:'Wall units', layer:'wall', w:[500,1200,800], w2:[300,600,495], w2Label:'Door width', d:[180,400,300], h:WALL_H, hStd:WALL_HS, hFixed:true, rvoid:5, blind:true, fil:[0,150,40], pnl:[0,300,140],
                note:'As the blind corner base unit: the door hangs on a post (18 × 60) between the bottom and the top, so the shelves are shorter than on a standard wall unit: they run to the post.'},
  shallowWall: {label:'Shallow wall unit',      group:'Wall units', layer:'wall', w:[300,1000,450], d:[120,250,180], h:WALL_H, hStd:WALL_HS, hFixed:true, rvoid:5},
  topBox:      {label:'Top box',                group:'Wall units', layer:'wall', w:[300,1200,600], wq:[300,400,450,500,600,800,900,1000,1200], d:[250,600,300], h:[220,655,360],   hStd:TOPBOX_H, hFixed:true, rvoid:5, note:'Top box heights = standard door heights (OS Doors, Uform, Springhill) + 5: door in the middle, 2.5 top and bottom. Up to 455 high: one lift-up door (D40) across the whole width (Springhill lift-up 288 / 360 / 455, 300–1200 wide) or hinged doors; taller: hinged doors, 1 door up to 650 wide, 2 doors above.'},
  tallLarder:  {label:'Tall larder multibore',  group:'Tall units', layer:'tall', w:[300,1000,600], d:[570,570,570], dFixed:true, h:[1965,2155,2145], hStd:TALL_H, hFixed:true, rvoid:27, ovenH:true, doorSel:3},
  broomLarder: {label:'Broom larder',           group:'Tall units', layer:'tall', as:'tallLarder', w:[300,1000,600], d:[570,570,570], dFixed:true, h:[1965,2155,2145], hStd:TALL_H, hFixed:true, rvoid:27, ovenH:true, doorSel:3,
                note:'Tall larder for brooms: only one fixed shelf high at the top (as on the tall larder), the rest open. Door heights as the tall larder.'},
  tallFridge:  {label:'Tall fridge housing',    group:'Tall units', layer:'tall', w:[600,600,600], d:[570,570,570], dFixed:true, h:[1965,2155,2145], hStd:TALL_H, hFixed:true, rvoid:27, ovenH:true, doorSel:2, ff:true},
  tallOven:    {label:'Tall oven housing',      group:'Tall units', layer:'tall', w:[600,600,600], d:[570,570,570], dFixed:true, h:[1965,2155,2145], hStd:TALL_H, hFixed:true, rvoid:27, ovenH:true, oven:true,
                note:'Exact oven / micro / drawer layouts for the workshop are in the Oven tall units section.'},
  cornerLarder:{label:'Larder corner unit (L)', group:'Tall units', layer:'tall', w:[850,1300,900], w2:[850,1300,900], w2Label:'Second width', d:[570,570,570], dFixed:true, h:[1965,2155,2150], hStd:TALL_H, hFixed:true, rvoid:27, ovenH:true, L:true,
                note:'Sizes from the Gallagher Corner Unit Calculator: larder corner 570 deep, shelves 525, 180° (crocodile) hinges, gutter between the doors (none, or door material fixed to the door on top).'},
  tallDisplay: {label:'Bifold unit (on worktop)', group:'Tall units', layer:'counter', w:[600,1200,1200], wq:[600,800,900,1000,1200], d:[300,600,400], h:[1220,1220,1220], hStd:[1220], hFixed:true, rvoid:17, nd:[2,4,4], gl:[0,1,0],
                note:'Adjustable (Springhill top bi-fold pantry, Denis): 1220 high (doors 1215), width 600–1200, depth 300–600 (standard 400). 2, 3 or 4 doors: each door 297–597 wide as in the catalogue (600–1200 for a pair), so 2 doors 600–1200, 3 doors 900–1200, 4 doors 1200. Stands on the worktop, no bottom: open 500 mm from the worktop to the fixed shelf, full width. Above it a vertical divider and 4 removable shelves (2 each side). Service void 17 behind the back. 3 or 4 doors fold like an accordion (bifold).'},
  /* Gola (handleless) units: Springhill Gola grids - base units 755 high with 715 fronts under the
     Gola channel, drawers 340 + 340 or 168 + 168 + 340; wall units standard with the Gola Wall profile
     under them; tall units with the Gola vertical profile. Built like the normal unit named in 'as'. */
  golaBase:    Object.assign({}, GOLA, {label:'Gola base unit',         as:'base',     w:[150,1000,600], rvoid:82}),
  golaDrawer:  Object.assign({}, GOLA, {label:'Gola drawer unit',       as:'drawer',   w:[150,1000,600], rvoid:82, dl:true}),
  golaSink:    Object.assign({}, GOLA, {label:'Gola sink unit',         as:'sink',     w:[300,1000,600], rvoid:82, note:'Sink unit: bottom shelf 470. No solid back: a removable back panel 440 high (height − 315) and a removable shelf 300 deep, both on plastic clips; open niche above for the bowl, the Gola profile at the top front instead of a top board.'}),
  golaOvenBase:Object.assign({}, GOLA, {label:'Gola oven base',         as:'ovenBase', w:[600,600,600],  rvoid:12, note:GOLA.note + ' Oven under the channel, 110 filler below it.'}),
  golaWall:    {label:'Gola wall unit',  group:GOLA.group, layer:'wall', as:'wall', gola:'w', w:[150,1000,600], d:[180,400,300], h:WALL_H, hStd:WALL_HS, hFixed:true, rvoid:5,
                note:'Wall unit with the Gola Wall profile (19.6 × 27) under it, no handles. Profile colour follows the handle colour (Copper = Brass, Black = Graphite, Chrome = Aluminium).'},
  golaTall:    {label:'Gola tall larder', group:GOLA.group, layer:'tall', as:'tallLarder', gola:'v', w:[300,600,600], d:[570,570,570], dFixed:true, h:[1965,2155,2145], hStd:TALL_H, hFixed:true, rvoid:27, ovenH:true, doorSel:3,
                note:'Tall larder with the Gola vertical profile on the opening side, no handles. Door heights as the tall larder.'},
  /* free-standing appliance, not a Gallagher unit: typical American fridge freezer
     (retail specs 2026: about 912 wide, 1780-1830 high, 700-735 deep). Stands on the floor, no plinth. */
  amFridge:    {label:'American fridge',        group:'Appliances', layer:'floor', w:[830,1000,912], d:[600,800,720], h:[1700,1950,1790], hStd:[1780,1790,1830], rvoid:0,
                note:'Free-standing appliance (typical size). Check the real model. Leave about 50 mm above it and 25 mm each side for air.'}
};
window.UNIT_SOURCE = 'Gallagher standard sizes and rules, standard door heights (OS Doors, Uform, Springhill), Oven tall units heights';
