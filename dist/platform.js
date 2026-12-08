export const storage={
  get(key,fallback=null){try{const v=localStorage.getItem('deadlane:'+key);return v===null?fallback:JSON.parse(v);}catch{return fallback;}},
  set(key,value){try{localStorage.setItem('deadlane:'+key,JSON.stringify(value));}catch{}}
};
export function watchVisibility(onHide){document.addEventListener('visibilitychange',()=>{if(document.hidden)onHide();});window.addEventListener('blur',onHide);}
