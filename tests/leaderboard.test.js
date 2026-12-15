import test from 'node:test';
import assert from 'node:assert/strict';
import {Ranking,validNickname,betterRun} from '../dist/leaderboard.js';
import {rankingAPI,validProject} from '../dist/leaderboard-api.js';

const game={wave:8,score:10990,kills:100,time:201.3,travelTime:17};
const empty={top:[],self:null,ahead:null};
const local=()=>new Map();
function remote(){
  const calls=[];
  return {id:'test',calls,
    read:async()=>{calls.push('read');return empty;},
    submit:async(nickname,run)=>{
      calls.push({nickname,...run});
      const self={...run,nickname,mine:true,place:1};
      return {top:[self],self,ahead:null};
    }
  };
}

test('unconfigured or privileged keys cannot start a browser client',()=>{
  const url='https://example.supabase.co';
  for(const key of ['', 'sb_secret_no','service_role','token'])assert.equal(rankingAPI(url,key),null);
  for(const uri of ['https://example.supabase.co.invalid','http://example.supabase.co','https://foo@bar.supabase.co'])
    assert.equal(validProject(uri,'sb_publishable_fake'),false);
  assert.equal(validProject(url,'sb_publishable_abc-123'),true);
});

test('Latin and Cyrillic nicknames, stripped spaces and punctuation rules',()=>{
  for(const n of ['Игрок 1','Ёж','Ron_99','Маша-007','Mr.X'])assert.ok(validNickname(n));
  for(const n of ['','А','..','<>','Test@1','12345678901234567','А\nБ'])assert.ok(!validNickname(n));
});

test('rank priority is wave then score, kills never break an exact tie',()=>{
  assert.equal(betterRun({...game,wave:9,score:10100},game),true);
  assert.equal(betterRun({...game,wave:7,score:30000},game),false);
  assert.equal(betterRun({...game,kills:222},game),false);
  assert.equal(betterRun({...game,score:11100},game),true);
});

test('local best includes run time and survives reload without overwriting legacy score',()=>{
  const storage=local().set('record-v5',17000);
  const a=new Ranking(storage,null);
  a.finish(game);
  a.finish({...game,score:10000});
  const b=new Ranking(storage,null);
  assert.equal(b.best.seconds,219);
  assert.equal(b.best.score,game.score);
  assert.equal(storage.get('record-v5'),17000);
  assert.equal(b.dirty,false);
});

test('opt-in is explicit, project-scoped, automatically sends only improvements',async()=>{
  const storage=local(),api=remote(),rank=new Ranking(storage,api);
  await rank.finish(game);
  await rank.refresh('!!');
  assert.equal(api.calls.length,0);
  await rank.refresh();
  assert.deepEqual(api.calls,['read']);
  await rank.refresh(' Заяц ');
  assert.equal(api.calls[1].nickname,'Заяц');
  assert.equal(rank.board.self.place,1);
  await rank.finish({...game,score:game.score-10});
  assert.equal(api.calls[2],'read');
  await rank.finish({...game,wave:9});
  assert.equal(api.calls[3].wave,9);
  assert.equal(new Ranking(storage,{...api,id:'another'}).nickname,'');
});

test('new personal best is retried after a network error, including across reload',async()=>{
  const storage=local(),api=remote(),a=new Ranking(storage,api);
  a.finish(game);
  await a.refresh('Hero');
  a.api={...api,submit:async()=>{throw new Error('offline');}};
  await a.finish({...game,wave:10});
  assert.ok(a.dirty&&a.error);
  const b=new Ranking(storage,api);
  await b.refresh();
  assert.equal(b.board.self.wave,10);
  assert.equal(b.dirty,false);
});

test('a late reply cannot lose a new local record or trigger duplicate signups',async()=>{
  const api=remote(),rank=new Ranking(local(),api);
  const send=api.submit;
  const {promise,resolve}=Promise.withResolvers();
  api.submit=async(...args)=>{await promise;return send(...args);};
  rank.finish(game);
  const first=rank.refresh('Имя');
  await rank.refresh('Дубль');
  rank.finish({...game,wave:10});
  resolve();
  await first;
  assert.deepEqual(api.calls.map(r=>[r.nickname,r.wave]),[['Имя',8],['Имя',10]]);
  assert.equal(rank.dirty,false);
});

test('Supabase reads are anonymous, posting restores the existing session and sends no user id',async()=>{
  let session=null,signIns=0,loads=0;
  const calls=[];
  const fake={
    auth:{
      getSession:async()=>({data:{session}}),
      signInAnonymously:async()=>{signIns++;session={};return {data:{session}};}
    },
    rpc:async(name,args)=>{calls.push([name,args]);return {data:empty};}
  };
  const api=rankingAPI('https://example.supabase.co','sb_publishable_test',async()=>{
    loads++;
    return {createClient:()=>fake};
  });
  await api.read();
  assert.equal(signIns,0);
  const run={wave:game.wave,kills:game.kills,score:game.score,seconds:219};
  await api.submit('Игрок',run);
  await api.submit('Друг',run);
  assert.equal(loads,1);
  assert.equal(signIns,1);
  assert.deepEqual(calls[0],['deadlane_board',{}]);
  assert.deepEqual(calls[1],['deadlane_submit',{p_nickname:'Игрок',p_wave:8,p_score:10990,p_kills:100,p_seconds:219}]);
});
