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
export const bossForWave=wave=>BOSSES[(Math.max(1,wave)-1)%BOSSES.length];
