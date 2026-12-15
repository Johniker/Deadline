// Optional integration test. Install @electric-sql/pglite in an isolated test directory
// or set PGLITE_MODULE to its JS entry point. Never connects to a hosted database.
import { readFileSync } from 'node:fs';
import { strict as assert } from 'node:assert';
import { test } from 'node:test';
const { PGlite } = await import(process.env.PGLITE_MODULE || '@electric-sql/pglite');
const migration=readFileSync(new URL('../supabase/leaderboard.sql',import.meta.url),'utf8');

test('database roles, privacy, ranking, replay, rename, top 50 and ties',async t=>{
  const db=new PGlite();
  t.after(()=>db.close());
  // Stub the two Supabase roles and the identity supplied by Supabase Auth.
  await db.exec(`create role anon;
    create role authenticated;
    create schema auth;
    create table auth.users(id uuid primary key);
    insert into auth.users select md5(i::text)::uuid from generate_series(1,60) i;
    create function auth.uid() returns uuid language sql stable as $$
      select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid
    $$;`);
  const query=async (q,args=[])=> (await db.query(q,args)).rows[0];
  const player=async i=>query("select set_config('request.jwt.claim.sub',md5($1),false)",[String(i)]);
  const board=async()=> (await query('select public.deadlane_board() as data')).data;
  const submit=async(name,wave=2,score=1100,kills=5,seconds=40)=>
    (await query('select public.deadlane_submit($1,$2,$3,$4,$5) as data',[name,wave,score,kills,seconds])).data;

  await db.exec(migration);
  await db.exec('set role anon');
  assert.deepEqual(await board(),{self:null,ahead:null,top:[]});
  await assert.rejects(submit('Hero'),{code:'42501'});
  await assert.rejects(query('select * from deadlane_private.bests'),{code:'42501'});
  await db.exec('set role authenticated');
  await assert.rejects(submit('Hero'),{code:'42501'});
  await player(1);
  await assert.rejects(query('delete from deadlane_private.bests'),{code:'42501'});
  for(const name of ['!','__','<html>','WayTooLongForANickname','A\nB'])
    await assert.rejects(submit(name),{code:'23514'});
  await assert.rejects(submit('Hero',77,120000),{code:'23514'});
  await assert.rejects(submit('Hero',2,990),{code:'23514'});
  const first=(await submit(' Тест Ёж ')).self;
  assert.equal(first.nickname,'Тест Ёж');
  assert.equal(first.place,1);
  assert.deepEqual((await submit('Тест Ёж',1,2200,30,90)).self,first);
  await player(2);
  assert.equal((await submit('Beta')).self.place,2);
  const improved=await submit('Beta',2,1150,5);
  assert.equal(improved.self.place,1);
  assert.equal(improved.top.length,2);
  assert.equal(improved.top[1].mine,false);
  assert.ok(!JSON.stringify(improved).includes('player_id'));
  await player(1);
  const rename=await submit('Alpha',1,0,0,5);
  assert.equal(rename.self.score,1100);
  assert.equal(rename.self.nickname,'Alpha');
  assert.equal(rename.ahead.nickname,'Beta');
  await db.exec('reset role');
  await db.exec(migration);
  await db.exec("insert into deadlane_private.bests (player_id,nickname,wave,score,kills,seconds) select md5(i::text)::uuid, 'Hero'||i,3,2000+i*5,0,100 from generate_series(3,60) i");
  await db.exec('set role authenticated');
  const outside=await board();
  assert.equal(outside.top.length,50);
  assert.equal(outside.self.place,60);
  assert.equal(outside.ahead.place,59);
  assert.equal(outside.top[0].nickname,'Hero60');
  await db.exec("reset role; set role anon; reset request.jwt.claim.sub;");
  const guest=await board();
  assert.equal(guest.self,null);
  assert.equal(guest.ahead,null);
  assert.ok(guest.top.every(row=>!row.mine));
});
