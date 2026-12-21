/* Door ranges and door colours.
   Springhill (Carlow) collection 2025: ranges, rail widths, materials and colour names from the
   catalogue; colours sampled from the catalogue swatches (screen colours - the real paint/board
   always looks a little different, as the catalogue itself warns).
   Monarc / Iona oak finishes (raw, Whitethorn) have no swatch in the catalogue: approximate. */
(function(){
// kind: frame = constructed door (frame + centre panel), slab = flat door. rail = frame width (mm).
// edge = the inner edge of the frame, as on the Springhill door photos: square (plain shaker), step2 (two square steps, Aylesbury – Denis), step (a flat step / bead), round (one rounded moulding, Anglesea – Denis).
// pal = which colour groups this range comes in (none = any colour).
window.DOOR_RANGES = {
  // one: one-piece door (routed MDF, vinyl wrapped: OS Doors / Uform style) — drawn as one piece in 3D, no joints (Denis).
  // Springhill frame ranges are 'constructed doors' (5 pieces: 2 stiles, 2 rails, panel): joints show.
  shaker:    {name:'Shaker',        sup:'Generic', kind:'frame', one:1, mat:'One-piece door (routed MDF)'},
  slim:      {name:'Slim shaker',   sup:'Generic', kind:'frame', one:1, mat:'One-piece door (routed MDF)'},
  slab:      {name:'Slab',          sup:'Generic', kind:'slab'},
  ashford:   {name:'Ashford',   sup:'Springhill', kind:'frame', rail:102, mat:'Ash, open grain, painted',  pal:['paint','gallagher'], grain:1, edge:'square'},
  aylesbury: {name:'Aylesbury', sup:'Springhill', kind:'frame', rail:90,  mat:'Ash, open grain, painted, two steps inside the frame',  pal:['paint','gallagher'], grain:1, edge:'step2'},
  eglinton:  {name:'Eglinton',  sup:'Springhill', kind:'frame', rail:90,  mat:'Ash, open grain, painted, stepped edge',  pal:['paint','gallagher'], grain:1, edge:'step'},
  lyrath:    {name:'Lyrath',    sup:'Springhill', kind:'frame', rail:35,  mat:'Ash, open grain, painted (micro shaker)', pal:['paint','gallagher'], grain:1, edge:'square'},
  palermo:   {name:'Palermo',   sup:'Springhill', kind:'frame', rail:60,  mat:'Ash, open grain, painted',  pal:['paint','gallagher'], grain:1, edge:'square'},
  anglesea:  {name:'Anglesea',  sup:'Springhill', kind:'frame', rail:80,  mat:'Smooth, painted, one rounded moulding inside the frame', pal:['paint','gallagher'], edge:'round'},
  grafton:   {name:'Grafton',   sup:'Springhill', kind:'frame', rail:80,  mat:'Smooth, painted',           pal:['paint','gallagher'], edge:'square'},
  lincoln:   {name:'Lincoln',   sup:'Springhill', kind:'frame', rail:92,  mat:'Smooth, painted, stepped edge', pal:['paint','gallagher'], edge:'step'},
  casa:      {name:'Casa',      sup:'Springhill', kind:'slab',            mat:'18 mm paper faced MDF, wood grain texture, painted', pal:['paint','gallagher'], grain:1},
  solo:      {name:'Solo',      sup:'Springhill', kind:'slab',            mat:'18 mm paper faced MDF, smooth, painted', pal:['paint','gallagher']},
  monarc:    {name:'Monarc',    sup:'Springhill', kind:'frame', rail:35,  mat:'Solid oak frame, oak veneer panel (micro shaker)', pal:['oak'], grain:1},
  iona:      {name:'Iona',      sup:'Springhill', kind:'slab',            mat:'19 mm oak veneered MDF', pal:['oak'], grain:1},
  havana:    {name:'Havana',    sup:'Springhill', kind:'slab',            mat:'Supermatt board', pal:['havana']},
  icon:      {name:'Icon',      sup:'Springhill', kind:'slab',            mat:'18 mm melamine faced board', pal:['icon']},
  chipboard: {name:'Chipboard doors', sup:'MFC board', kind:'slab',       mat:'18 mm melamine faced chipboard (MFC), edged — Kronospan / Egger from OSB Group', pal:['kronospan','egger']}
};
window.DOOR_GROUPS = {gallagher:'Gallagher colours', paint:'Springhill paint palette', oak:'Springhill oak', havana:'Springhill Havana boards', icon:'Springhill Icon boards', kronospan:'Kronospan MFC', egger:'Egger MFC'};
const C = {};
const add = (g, list) => list.forEach(([k, n, hex]) => C[k] = [n, hex, g]);
add('paint', [
  ['shLatte','Latte','#eee9e7'], ['shDove','Dove','#f7f3e8'], ['shAlabaster','Alabaster','#fdfbe6'], ['shSnow','Snow White','#fbfaf6'],
  ['shPorcelain','Porcelain','#fefcf0'], ['shFawn','Fawn','#e8d6c7'], ['shBarista','Barista','#3d3631'],
  ['shBlueberry','Blueberry','#485c6a'], ['shTrinity','Trinity','#536370'], ['shMidnight','Midnight','#3e4e56'],
  ['shHarvard','Harvard','#43474a'], ['shHudson','Hudson','#758d99'],
  ['shHunter','Hunter','#364135'], ['shYale','Yale','#557071'], ['shIvy','Ivy Glen','#5a6f6c'], ['shWillow','Willow','#909e97'],
  ['shGreenMist','Green Mist','#9ea098'], ['shHazelwood','Hazelwood','#53564d'], ['shSeashell','Seashell','#c9c2b0'],
  ['shPowder','Powder','#d1cbc3'], ['shHaze','Haze','#c4beb9'], ['shMussel','Mussel','#d4d0c5'], ['shCashmere','Cashmere','#d4cbc6'],
  ['shManor','Manor stone','#dfdfdb'], ['shPebble','Pebble','#c8c3bc'], ['shPerse','Perse','#9b9b9b'], ['shStorm','Storm','#61665f'],
  ['shGraphite','Graphite','#555a5d'], ['shNoir','Noir','#161616']
]);
add('oak', [['oakRaw','Oak raw sanded','#d2b48c'], ['oakWhitethorn','Oak Whitethorn','#dcc6a4']]);
add('havana', [
  ['hvWhite','Premium White','#f8fbef'], ['hvLightGrey','Light Grey','#cfccc7'], ['hvAngora','Angora Grey','#dbd3c7'], ['hvCashmere','Cashmere','#cec2b4'],
  ['hvCubanit','Cubanit Grey','#897f75'], ['hvStoneGreen','Stone Green','#526261'], ['hvIndigo','Indigo Blue','#262d39'],
  ['hvGraphite','Graphite','#3c3e42'], ['hvBlack','Black','#141416']
]);
add('icon', [
  ['icArctic','Arctic White','#f7f1e5'], ['icPorcelain','Porcelain','#f9f3e7'], ['icCaret','Caret Beige','#ecddc2'], ['icCashmere','Cashmere','#cfc2b4'],
  ['icLightGrey','Light Grey','#cfccc7'], ['icAlmond','Almond Beige','#ac988c'], ['icPebble','Pebble Grey','#a79d93'], ['icSage','Sage Green','#bfbba0'],
  ['icOnyx','Onyx Grey','#636364'], ['icRusty','Rusty Red','#82534e'], ['icSoftBlack','Soft Black','#353433'], ['icCannon','Cannon Black','#303135'],
  ['icWhiteCasella','White Casella Oak','#dfcdb8'], ['icBleachedCuneo','Bleached Cuneo Oak','#cfad8d'], ['icLightCasella','Light Natural Casella Oak','#ceb08c'],
  ['icHickory','Natural Hickory Oak','#c49c6c'], ['icBardolino','Bardolino Oak','#b1997f'], ['icHalifax','Halifax Oak','#b3926e'],
  ['icBrownCasella','Brown Casella Oak','#85654c'], ['icMarone','Marone Casella Oak','#493b34']
]);
/* MFC (melamine faced chipboard) decors stocked by OSB Group Ireland (osbgroup.ie, Dec 2026):
   Kronospan and Egger boards. Colours sampled from the middle of each board photo on their site
   (screen colours: use a real sample for matching). Used for the "Chipboard doors" range and for
   the carcass. */
window.MFC_DECORS = {
  kronospan: [
  ['kr0190','Black 0190','#191f1d'], ['kr0112','Stone Grey 0112','#c6cccc'], ['kr0162','Graphite 0162','#626262'],
  ['kr0164','Anthracite 0164','#3c3e3d'], ['kr0171','Slate Grey (Dust Grey) 0171','#848283'], ['kr2223','Corymbia Green 2223','#788071'],
  ['kr2440','Light Grey 2440','#d0cfca'], ['kr2460','Churun Blue 2460','#151e2f'], ['kr3025','Light Sonoma Oak 3025','#c5ac94'],
  ['kr5507','Grey Vintage Oak 5507','#9c998f'], ['kr5981','Cashmere 5981','#c8c4b9'], ['kr5982','Mussel 5982','#ded3bf'],
  ['kr5994','Alby Blue 5994','#3c5162'], ['kr7031','Ivory Creme 7031','#fffce9'], ['kr8685','Snow White 8685','#ffffff'],
  ['krD8925','Lissa Oak D8925','#bf956b'], ['krD9277','Westminster Oak D9277','#ab7943'], ['krK002','Grey Craft Oak K002','#ad9d85'],
  ['krK005','Oyster Urban Oak K005','#aea191'], ['krK079','Grey Clubhouse Oak K079','#aca09c'], ['krK085','Light Rockford Hickory K085','#cdbeae'],
  ['krK2737','Cotta Cremona Oak K2737','#b6aa96'], ['krK2738','Torro Cremona Oak K2738','#ad9c7e'], ['krK2739','Cannolo Cremona Oak K2739','#8a7f73'],
  ['krK519','Mouse Grey K519','#9a9b9f'], ['krK687','Dark Forest K687','#242624']
  ],
  egger: [
  ['egGreyBardolino','Grey Bardolino Oak ST10','#b1977c'], ['egHalifax','Natural Halifax Oak ST37','#ae906d'], ['egTobacco','Tobacco Halifax Oak ST37','#866a53'],
  ['egHickory','Natural Hickory ST10','#ad8e66'], ['egKendal','Natural Kendal Oak ST12','#b0a184'], ['egLancaster','Natural Lancaster Oak ST9','#a98561'],
  ['egAlabaster','Alabaster White ST9','#fcf5e2'], ['egPorcelain','Porcelain White ST9','#fbf3e8'], ['egPremium','Premium White ST9','#f8f8f6'],
  ['egPlatinum','Platinum White ST7','#f7f6f2'], ['egCashmere','Cashmere Grey ST9','#d9cbbe'], ['egLightGrey','Light Grey ST9','#d1cec9'],
  ['egDustGrey','Dust Grey ST9','#7c7879'], ['egGraphite','Graphite Grey ST2','#2a2b30'], ['egCupria','Cupria Slate ST76','#322d2c'],
  ['egFir','Fir Green ST19','#1c362b'], ['egBlack','Black U999 ST12','#090910']
  ]
};
add('kronospan', window.MFC_DECORS.kronospan);
add('egger', window.MFC_DECORS.egger);
window.DOOR_COLOURS = C;
})();
