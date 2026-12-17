export const BIOMES=Object.freeze([
 {id:'city',name:'Город',sky:0x050b1b,horizon:0x21364c,ground:0x17242e,road:0x9daec2,paint:0xbdc9cc,fog:.0046,sun:0xb8cbea,hemi:0x90a8c5,rim:0x64b5df,exposure:1.04,keyLight:2.0,fillLight:.74,rimLight:1.7,environmentLight:.29},
 {id:'desert',name:'Пустыня',sky:0x3c8fb5,horizon:0xf0cd91,ground:0xd0a367,road:0xb3ada2,paint:0xf5dfb1,fog:.0026,sun:0xffe1ad,hemi:0xb2d9ed,rim:0xf4af7d,exposure:1.00,keyLight:3.15,fillLight:.94,rimLight:1.3,environmentLight:.44},
 {id:'snow',name:'Снежный перевал',sky:0x535f93,horizon:0xc2cbe6,ground:0xbfc6df,road:0x9eabbf,paint:0xf8d47d,fog:.0031,sun:0xdfdbff,hemi:0xadb9ef,rim:0xb7a6ee,exposure:.98,keyLight:3.15,fillLight:.94,rimLight:1.3,environmentLight:.44},
 {id:'jungle',name:'Джунгли',sky:0x265e70,horizon:0xa3c7ac,ground:0x4b7946,road:0x9cae9f,paint:0xdcd6ad,fog:.0035,sun:0xffe5a5,hemi:0xb9ded6,rim:0x6fc8b2,exposure:1.04,keyLight:3.15,fillLight:.94,rimLight:1.3,environmentLight:.44},
 {id:'forest',name:'Тёмный лес',sky:0x0d0e26,horizon:0x504979,ground:0x162e39,road:0x928faf,paint:0xffe6b2,fog:.0051,sun:0xc9d2fa,hemi:0xaba7db,rim:0x7dbad5,exposure:1.07,keyLight:2.22,fillLight:.78,rimLight:2.1,environmentLight:.32}
]);
export const biomeForWave=wave=>BIOMES[Math.floor((Math.max(1,wave)-1)/3)%BIOMES.length];
