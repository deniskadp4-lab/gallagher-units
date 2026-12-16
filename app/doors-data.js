/* Door ranges and door colours.
   Springhill (Carlow) collection 2025: ranges, rail widths, materials and colour names from the
   catalogue; colours sampled from the catalogue swatches (screen colours - the real paint/board
   always looks a little different, as the catalogue itself warns).
   Monarc / Iona oak finishes (raw, Whitethorn) have no swatch in the catalogue: approximate. */
(function(){
// kind: frame = constructed door (frame + centre panel), slab = flat door. rail = frame width (mm).
// pal = which colour groups this range comes in (none = any colour).
window.DOOR_RANGES = {
  shaker:    {name:'Shaker',        sup:'Generic', kind:'frame'},
  slim:      {name:'Slim shaker',   sup:'Generic', kind:'frame'},
  slab:      {name:'Slab',          sup:'Generic', kind:'slab'},
  ashford:   {name:'Ashford',   sup:'Springhill', kind:'frame', rail:102, mat:'Ash, open grain, painted',  pal:['paint','gallagher'], grain:1},
  aylesbury: {name:'Aylesbury', sup:'Springhill', kind:'frame', rail:90,  mat:'Ash, open grain, painted',  pal:['paint','gallagher'], grain:1},
  eglinton:  {name:'Eglinton',  sup:'Springhill', kind:'frame', rail:90,  mat:'Ash, open grain, painted',  pal:['paint','gallagher'], grain:1},
  lyrath:    {name:'Lyrath',    sup:'Springhill', kind:'frame', rail:35,  mat:'Ash, open grain, painted (micro shaker)', pal:['paint','gallagher'], grain:1},
  palermo:   {name:'Palermo',   sup:'Springhill', kind:'frame', rail:60,  mat:'Ash, open grain, painted',  pal:['paint','gallagher'], grain:1},
  anglesea:  {name:'Anglesea',  sup:'Springhill', kind:'frame', rail:80,  mat:'Smooth, painted',           pal:['paint','gallagher']},
  grafton:   {name:'Grafton',   sup:'Springhill', kind:'frame', rail:80,  mat:'Smooth, painted',           pal:['paint','gallagher']},
  lincoln:   {name:'Lincoln',   sup:'Springhill', kind:'frame', rail:92,  mat:'Smooth, painted',           pal:['paint','gallagher']},
  casa:      {name:'Casa',      sup:'Springhill', kind:'slab',            mat:'18 mm paper faced MDF, painted', pal:['paint','gallagher']},
  solo:      {name:'Solo',      sup:'Springhill', kind:'slab',            mat:'18 mm paper faced MDF, smooth, painted', pal:['paint','gallagher']},
  monarc:    {name:'Monarc',    sup:'Springhill', kind:'frame', rail:35,  mat:'Solid oak frame, oak veneer panel (micro shaker)', pal:['oak'], grain:1},
  iona:      {name:'Iona',      sup:'Springhill', kind:'slab',            mat:'19 mm oak veneered MDF', pal:['oak'], grain:1},
  havana:    {name:'Havana',    sup:'Springhill', kind:'slab',            mat:'Supermatt board', pal:['havana']},
  icon:      {name:'Icon',      sup:'Springhill', kind:'slab',            mat:'18 mm melamine faced board', pal:['icon']}
};
window.DOOR_GROUPS = {gallagher:'Gallagher colours', paint:'Springhill paint palette', oak:'Springhill oak', havana:'Springhill Havana boards', icon:'Springhill Icon boards'};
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
window.DOOR_COLOURS = C;
})();
