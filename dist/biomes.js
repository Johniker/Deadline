export const BIOMES=Object.freeze([
 {id:'city',name:'Город',sky:0x19364f,horizon:0x71899a,ground:0x384950,road:0xa7becb,paint:0xc8c9b3,fog:.0048,sun:0xffd5aa,hemi:0xbadfff,rim:0x7dbaff,exposure:1.12},
 {id:'desert',name:'Пустыня',sky:0x659bc2,horizon:0xf2d1a0,ground:0xc79d62,road:0xdfbc8f,paint:0xf5dfb1,fog:.0028,sun:0xffdfad,hemi:0xc5e7ff,rim:0xffcb88,exposure:1.05},
 {id:'snow',name:'Снежный перевал',sky:0x6485ad,horizon:0xd9e8ef,ground:0xd2e1e5,road:0x829eaf,paint:0xf8d47d,fog:.0035,sun:0xe9f3ff,hemi:0xcde6ff,rim:0xb5dcff,exposure:1.02},
 {id:'jungle',name:'Джунгли',sky:0x315e6c,horizon:0x95b5a2,ground:0x456349,road:0x969a81,paint:0xdcd6ad,fog:.0043,sun:0xffe6b2,hemi:0xd5ecd8,rim:0x81bda7,exposure:1.10}
]);
export const biomeForWave=wave=>BIOMES[Math.floor((Math.max(1,wave)-1)/3)%BIOMES.length];
