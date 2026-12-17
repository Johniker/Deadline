export const BOSSES=Object.freeze([
  {id:'butcher',name:'МЯСНИК',model:'butcher',height:5.7,voice:0,color:'#e6ab61',walk:'Walk',attack:'Attack',stride:.8},
  {id:'plague',name:'ЧУМНОЙ',model:'bloater',height:5.6,voice:1,color:'#a5ce87',walk:'Walk',attack:'Attack',stride:.7},
  {id:'warden',name:'КОМЕНДАНТ',model:'cop',height:6,voice:2,color:'#8bb2d0',walk:'Walk',attack:'Attack',stride:.85},
  {id:'stalker',name:'ЛОВЧИЙ',model:'runner',height:5.9,voice:3,color:'#c9ab7f',walk:'Run',attack:'Attack',stride:.85},
  {id:'devourer',name:'ПОЖИРАТЕЛЬ',model:'chef',height:6.2,voice:4,color:'#e9c4a0',walk:'Walk',attack:'Attack',stride:.9},
  {id:'brute',name:'ГРОМИЛА',model:'brute',height:6.4,voice:5,color:'#b0bd8f',walk:'Walk',attack:'Attack',stride:.9},
  {id:'chain',name:'ЦЕПНОЙ',model:'overalls',height:6.1,voice:6,color:'#e9ad71',walk:'Run',attack:'Attack',stride:.95},
  {id:'patriarch',name:'ПАТРИАРХ',model:'rotten-suit',height:6.7,voice:7,color:'#b8a2c6',walk:'Walk',attack:'Attack',stride:.8}
]);

// One complete circuit. The voice bank is independent from the number of models.
const roster=[
  // City · painted iron, sealed respirators, pressure lines
  ['smog','СМОГ',0xf3a029,'Фильтры давно прогорели. Сквозь броню всё ещё пробивается жар подземных печей.'],
  ['siren','СИРЕНА',0xd93f32,'В красном панцире спасателя пульсирует аварийный маяк. На его зов стекается орда.'],
  ['lockdown','БЛОКАДА',0x568fc2,'Последний страж блокпоста. Щиты на плечах иссечены следами сотен прорывов.'],
  // Desert · black jackals, lapis, gold
  ['dune','БАРХАН',0x1bc8bd,'Песчаный шакал носит золотую маску разбитого каравана. Его следы засыпает ветер.'],
  ['mirage','МИРАЖ',0xcd4150,'Из-под алого убора смотрят глаза хранителя гробниц. В пыли за ним движутся его двойники.'],
  ['eclipse','ЗАТМЕНИЕ',0x3093de,'Вожак шакалов несёт за спиной солнечный диск. Золото на нём темнеет перед бурей.'],
  // Pass · ivory, fur and glacier shards
  ['rime','ИНЕЙ',0x6edaef,'Хозяин ледника. За костяной маской горит такой же холодный свет, как в трещинах льда.'],
  ['avalanche','ЛАВИНА',0x9888ff,'Изогнутые рога срывают снег со скал. Каждый тяжёлый шаг отзывается гулом в ущелье.'],
  ['whiteout','БУРАН',0x38afff,'Корона ветвится над перевалом. Лёд на плечах растёт с каждой новой метелью.'],
  // Jungle · bark, broad leaves and poisonous flowers
  ['briar','ТЕРНОВНИК',0xa2de42,'Первым из чащи выходит страж в маске из живой коры. Его клыки обвиты молодыми побегами.'],
  ['orchid','ОРХИДЕЯ',0xff5285,'Ядовитые цветы раскрываются на плечах. Их яркие лепестки видны даже в густом тумане.'],
  ['canopy','ПРАКОРЕНЬ',0xff8826,'Древний великан носит на спине целую рощу. За его короной скрыто сердце джунглей.'],
  // Dark forest · indigo wood, silver masks and luminous spores
  ['dusk','СУМРАК',0x50f1cd,'Из синего тумана проступает серебряная маска. С каждым шагом гаснут огни у дороги.'],
  ['nightshade','ПАСЛЁН',0xc7a3ff,'Бледные цветы на плечах раскрываются в темноте. За ними тянется шлейф светящихся спор.'],
  ['elder','ЛЕШИЙ',0xffb345,'Под кроной старейшего дерева горят янтарные глаза. Его корни проросли под всей трассой.']
];

export const GUARDIANS=Object.freeze(roster.map(([id,name,color,description],i)=>Object.freeze({
  id,model:id,name,color,description,biome:['city','desert','snow','jungle','forest'][Math.floor(i/3)],
  tier:i%3,height:[5.6,6,6.45][i%3],voice:[0,1,2,3,4,5,6,7,0,3,2,5,7,1,6][i],
  walk:[3,6,9,12].includes(i)?'Run':'Walk',attack:'Attack',stride:[.84,.77,.71][i%3]
})));
export const rosterForStyle=style=>style==='guardians'?GUARDIANS:BOSSES;
export function bossForWave(wave,style='classic'){
  const group=rosterForStyle(style);
  return group[(Math.max(1,wave)-1)%group.length];
}
