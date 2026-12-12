// Resolution is a display-quality choice, independent of the shadow/effect budget.
export const GRAPHICS_QUALITIES=Object.freeze(['sharp','balanced','economy']);
const positive=(value,fallback)=>Number.isFinite(Number(value))&&Number(value)>0?Number(value):fallback;
export function renderProfile({width=1,height=1,devicePixelRatio=1,coarsePointer=false,quality='sharp',maxTextureSize=16384}={}){
  const w=Math.max(1,Math.floor(positive(width,1))),h=Math.max(1,Math.floor(positive(height,1))),dpr=positive(devicePixelRatio,1),limit=positive(maxTextureSize,16384),mobile=!!coarsePointer||w<800;
  const preset=GRAPHICS_QUALITIES.includes(quality)?quality:'sharp';
  const cap=preset==='sharp'?(mobile?3:2):preset==='balanced'?2:1.5;
  const budget=preset==='sharp'?(mobile?4e6:8e6):preset==='balanced'?(mobile?2e6:5e6):(mobile?1e6:2.5e6);
  const ratio=Math.min(dpr,cap,Math.sqrt(budget/(w*h)),limit/w,limit/h);
  return{quality:preset,mobile,width:w,height:h,pixelRatio:ratio,bufferWidth:Math.max(1,Math.floor(w*ratio)),bufferHeight:Math.max(1,Math.floor(h*ratio)),direct:mobile||preset==='economy',anisotropy:preset==='sharp'?8:preset==='balanced'?4:2,pixelBudget:budget};
}
