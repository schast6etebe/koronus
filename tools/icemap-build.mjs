const M=await import('/home/claude/src/koronus/strategy/map.mjs');const H=await import('/home/claude/src/koronus/strategy/hexgrid.mjs');const fs=await import('node:fs');
const terrain=JSON.parse(fs.readFileSync('/home/claude/icemap/terrain.json','utf8')).terrain;
let m=M.blankMap({name:'Ледяной мир',width:1280,height:853,cols:40});m.terrain=terrain;const g=m.grid,n=H.hexCount(g);
const at=(x,y)=>H.hexAt(g,x,y);const walk=i=>terrain[i]!=='o'&&terrain[i]!=='x';
const near=(x,y)=>{let h=at(x,y);if(walk(h))return h;let best=-1,bd=1e9;for(let i=0;i<n;i++)if(walk(i)){const d=H.distance(g,i,h);if(d<bd){bd=d;best=i;}}return best;};
// Именные места (точки интереса и возможные склепы): [название, x, y, тип точки, регион]
const PLACES=[['Цитадель Ледяных Сердец',470,145,'ruins','Цитадель Ледяных Сердец'],['Полярный макро-реактор «Аулори-Терм»',185,310,'promethium','Аулори-Терм'],
 ['Кладбище «Белых Штормов»',930,175,'wreck','Кладбище Белых Штормов'],['Станция «Аквила-Глетчер»',1150,245,'echo','Аквила-Глетчер'],
 ['Дыхание Омниссии',1060,450,'echo','Дыхание Омниссии'],['Бездонный Ледниковый Разлом',520,560,'echo','Бездонный Ледниковый Разлом'],
 ['Замёрзшие Био-Кракены',980,660,'lair','Замёрзшие Био-Кракены'],['Великое замёрзшее озеро',655,365,'ruins','Великое замёрзшее озеро']];
const seeds=[],names=[];for(const p of PLACES){const h=near(p[1],p[2]);seeds.push(h);names.push(p[4]);}
// остальные регионы: самые далёкие от уже выбранных столиц, всего 22
const NAMES=['Северная гряда','Западные льды','Белая пустошь','Морозный перешеек','Восточный шельф','Южные торосы','Ледяные клыки','Серебряная равнина','Мыс Бурь','Хрустальные холмы','Северо-западный шельф','Южный берег','Восточная гряда','Полынья'];
while(seeds.length<22){let best=-1,bd=-1;for(let i=0;i<n;i++){if(!walk(i)||terrain[i]==='k')continue;const d=Math.min(...seeds.map(s=>H.distance(g,i,s)));if(d>bd){bd=d;best=i;}}if(bd<4)break;seeds.push(best);names.push(NAMES[seeds.length-PLACES.length-1]||`Регион ${seeds.length}`);}
m=M.growRegions(m,seeds,names);
// разлом и озеро — свои регионы целиком
const arr=M.decodeRegionMap(m.regionMap,n),RIFT=names.indexOf('Бездонный Ледниковый Разлом'),LAKE=names.indexOf('Великое замёрзшее озеро');
for(let i=0;i<n;i++){const c=H.center(g,i);if(!walk(i)){arr[i]=-1;continue;}if(terrain[i]==='k')arr[i]=RIFT;else if(((c.x-655)/225)**2+((c.y-365)/132)**2<=1&&walk(i))arr[i]=LAKE;else if(arr[i]===RIFT||arr[i]===LAKE){/* чужое в разломе/озере — к ближайшему соседу */const nb=H.neighbors(g,i).find(q=>arr[q]>=0&&arr[q]!==RIFT&&arr[q]!==LAKE);if(nb!=null)arr[i]=arr[nb];}}
m={...m,regionMap:M.encodeRegionMap(arr)};m=M.fixCapitals(m);
const DIRS=[['Восточный','Восточная','Восточные'],['Юго-восточный','Юго-восточная','Юго-восточные'],['Южный','Южная','Южные'],['Юго-западный','Юго-западная','Юго-западные'],['Западный','Западная','Западные'],['Северо-западный','Северо-западная','Северо-западные'],['Северный','Северная','Северные'],['Северо-восточный','Северо-восточная','Северо-восточные']];
const NOUNS=[['шельф',0],['гряда',1],['льды',2],['пустошь',1],['торосы',2],['перешеек',0],['равнина',1],['клыки',2],['мыс',0],['холмы',2],['берег',0],['полынья',1],['хребет',0],['наст',0]];const used=new Set();let ni=0;
m.regions.forEach((r,k)=>{if(k<PLACES.length){r.notes='Точка интереса и возможное место склепа.';return;}
  const c=H.center(g,r.capital),ang=Math.atan2(c.y-420,c.x-640),di=((Math.round(ang/(Math.PI/4))%8)+8)%8;
  let nm;do{const [w,gd]=NOUNS[ni++%NOUNS.length];nm=`${DIRS[di][gd]} ${w}`;}while(used.has(nm));used.add(nm);r.name=nm;});
m.pois=PLACES.map(p=>({hex:near(p[1],p[2]),type:p[3],name:p[0],notes:'Возможное место склепа.'}));
const text=M.exportMap(m,{image:''});fs.writeFileSync('/home/claude/icemap/ice-world.json',text);
const back=M.importMap(text);console.log('регионов',back.regions.length,'точек',back.pois.length,'гексов в регионах',M.decodeRegionMap(back.regionMap,n).filter(x=>x>=0).length);
fs.writeFileSync('/home/claude/icemap/regions.json',JSON.stringify({arr:M.decodeRegionMap(back.regionMap,n),names:back.regions.map(r=>r.name),caps:back.regions.map(r=>r.capital),pois:back.pois.map(p=>[p.hex,p.name])}));
