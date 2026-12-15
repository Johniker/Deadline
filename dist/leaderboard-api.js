// The only values read by the browser are the project URL and publishable key.
import {projectUrl, publishableKey} from './leaderboard-config.js?v=0.30';

export function validProject(url,key){
  return /^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(url) &&
    /^sb_publishable_[a-zA-Z0-9_-]+$/.test(key);
}

async function loadSDK(){
  if(!window.supabase?.createClient){
    await new Promise((resolve,reject)=>{
      const tag=document.createElement('script');
      tag.src=new URL('./vendor/supabase-2.120.0.js',import.meta.url).href;
      const timer=setTimeout(()=>tag.onerror(),10000);
      tag.onload=()=>{clearTimeout(timer);resolve();};
      tag.onerror=()=>{clearTimeout(timer);tag.remove();reject(new Error('SDK unavailable'));};
      document.head.append(tag);
    });
  }
  return window.supabase;
}

export function rankingAPI(url=projectUrl,key=publishableKey,load=loadSDK){
  if(!validProject(url,key))return null;
  let pending;
  function getClient(){
    if(!pending)pending=load().then(sdk=>sdk.createClient(url,key,{
      auth:{detectSessionInUrl:false,persistSession:true,autoRefreshToken:true},
      global:{fetch:(resource,opts={})=>{
        const controller=new AbortController();
        const timer=setTimeout(()=>controller.abort(),10000);
        const abort=()=>controller.abort();
        if(opts.signal?.aborted)abort();
        opts.signal?.addEventListener('abort',abort,{once:true});
        return fetch(resource,{...opts,signal:controller.signal}).finally(()=>{
          clearTimeout(timer);
          opts.signal?.removeEventListener('abort',abort);
        });
      }}
    })).catch(error=>{pending=null;throw error;});
    return pending;
  }
  async function rpc(client,name,args){
    const {data,error}=await client.rpc(name,args);
    if(error)throw error;
    if(!Array.isArray(data?.top))throw new Error('Invalid leaderboard response');
    return data;
  }
  return {
    id:new URL(url).hostname,
    async read(){
      // Browsing the board never creates a guest account.
      return rpc(await getClient(),'deadlane_board',{});
    },
    async submit(nickname,best){
      const client=await getClient();
      const session=await client.auth.getSession();
      if(session.error)throw session.error;
      if(!session.data.session){
        const {data,error}=await client.auth.signInAnonymously();
        if(error)throw error;
        if(!data.session)throw new Error('Guest sign-in unavailable');
      }
      return rpc(client,'deadlane_submit',{
        p_nickname:nickname,p_wave:best.wave,p_score:best.score,
        p_kills:best.kills,p_seconds:best.seconds
      });
    }
  };
}
