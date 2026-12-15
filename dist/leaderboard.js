export const validNickname=name=>typeof name==='string'&&
  /^[A-Za-zА-Яа-яЁё0-9_. -]{2,16}$/u.test(name)&&/[A-Za-zА-Яа-яЁё0-9]/u.test(name);

export function betterRun(run,best){
  return !best||run.wave>best.wave||(run.wave===best.wave&&run.score>best.score);
}

function snapshot(g){
  return {wave:g.wave,score:g.score,kills:g.kills,seconds:Math.max(1,Math.ceil(g.time+g.travelTime))};
}

function isRun(run){
  return run&&[run.wave,run.score,run.kills,run.seconds].every(Number.isSafeInteger)
    &&run.wave>0&&run.score>=0&&run.kills>=0&&run.seconds>0;
}

// A saved best is independent of the legacy, points-only personal record.
// Consent to post and any pending upload belong to one Supabase project.
export class Ranking {
  constructor(storage,api){
    this.storage=storage;
    this.api=api;
    this.profileKey='rank-profile-v1:'+api?.id;
    const profile=api&&storage.get(this.profileKey);
    this.nickname=validNickname(profile?.nickname)?profile.nickname:'';
    const local=storage.get('rank-best-v1');
    this.best=isRun(local)?local:null;
    this.dirty=!!(this.best&&this.nickname&&profile?.dirty);
    this.board=null;
    this.busy=false;
    this.error='';
    this.onChange=()=>{};
  }

  saveProfile(){
    this.storage.set(this.profileKey,{nickname:this.nickname,dirty:this.dirty});
  }

  finish(game){
    const run=snapshot(game);
    if(isRun(run)&&betterRun(run,this.best)){
      this.best=run;
      this.storage.set('rank-best-v1',run);
      if(this.nickname){
        this.dirty=true;
        this.saveProfile();
      }
    }
    this.onChange();
    if(this.nickname)return this.refresh();
  }

  async refresh(name=''){
    if(!this.api||this.busy)return;
    const publishAs=name.trim()||(this.dirty?this.nickname:'');
    if(publishAs&&(!this.best||!validNickname(publishAs)))return;
    this.busy=true;
    this.error='';
    this.onChange();
    const best=this.best;
    try{
      const data=publishAs?await this.api.submit(publishAs,best):await this.api.read();
      this.board=data;
      if(publishAs){
        this.nickname=publishAs;
        // A better run might have ended while the previous result was in flight.
        this.dirty=best!==this.best;
        this.saveProfile();
      }
    }catch(error){
      if(error.status===429)this.error='Слишком много попыток. Попробуй позже.';
      else if(error.code==='23514')this.error='Сервер отклонил результат. Проверь никнейм.';
      else if(error.code==='anonymous_provider_disabled')this.error='Гостевой вход отключён.';
      else if(error.code==='PGRST202')this.error='Таблица ещё не настроена.';
      else this.error=publishAs?'Рекорд остался на устройстве. Повтори отправку.':'Не удалось загрузить рейтинг.';
    }finally{
      this.busy=false;
      this.onChange();
    }
    if(!this.error&&this.dirty&&best!==this.best)return this.refresh();
  }
}
