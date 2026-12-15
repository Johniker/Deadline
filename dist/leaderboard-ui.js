import {Ranking,validNickname} from './leaderboard.js?v=0.30';
import {rankingAPI} from './leaderboard-api.js?v=0.31';
import {storage} from './platform.js?v=0.29';

const $=id=>document.getElementById(id);
const number=n=>n.toLocaleString('ru-RU');
const summary=run=>'Волна '+number(run.wave)+' · '+number(run.score)+' очк.';

function playerRow(player){
  const row=document.createElement('tr');
  if(player.mine)row.className='is-me';
  const values=[player.place||'—',player.nickname,player.wave,number(player.kills),number(player.score)];
  for(const value of values){
    const cell=document.createElement('td');
    cell.textContent=value;
    row.append(cell);
  }
  return row;
}

export function mountRanking(ranking=new Ranking(storage,rankingAPI())){
  const dialog=$('ranking'),input=$('rank-name'),form=$('rank-form');
  let editing=false,afterPrompt=null;
  function paint(){
    const {board,api,busy,error,nickname,best,dirty}=ranking;
    const me=board?.self;
    const place=me&&!dirty?'МЕСТО № '+number(me.place):'ЛИЧНЫЙ РЕКОРД';
    $('result-ranking-label').textContent=dirty&&busy?'ОБНОВЛЯЕМ…':me&&!dirty?'МОЁ МЕСТО · № '+number(me.place):'РЕЙТИНГ';
    if(!dialog.open)return;
    const prompt=!!afterPrompt;
    $('rank-kicker').textContent=prompt?'ОНЛАЙН-РЕЙТИНГ':'ЛУЧШИЕ ЗАБЕГИ';
    $('rank-title').textContent=prompt?'ВВЕДИ НИК':'РЕЙТИНГ';
    $('rank-skip').hidden=!prompt;
    $('rank-skip').disabled=prompt&&busy;
    $('rank-close').hidden=prompt;
    input.readOnly=busy&&prompt;
    $('rank-place').textContent=me?place+' · '+me.nickname:place;
    const record=dirty?best:me||best;
    $('rank-best').textContent=record?summary(record):'Заверши первый забег';
    const joined=!!(nickname&&me);
    $('rank-edit').hidden=!api||!best||!joined||editing;
    form.hidden=!api||!best||(joined&&!editing);
    $('rank-submit').textContent=prompt?(busy?'ОТПРАВЛЯЕМ…':'ЗАПИСАТЬ РЕКОРД'):joined?'СОХРАНИТЬ':'В РЕЙТИНГ';
    $('rank-submit').disabled=busy;
    if(prompt){
      $('rank-status').textContent=error;
      return;
    }
    $('rank-refresh').disabled=busy;
    $('rank-refresh').hidden=!api;
    $('rank-refresh').textContent=dirty?'Отправить ещё раз':'Обновить';
    $('rank-scope').textContent=api?'ТОП 50':'НА ЭТОМ УСТРОЙСТВЕ';
    const rows=board?.top||(!api&&best?[{...best,nickname:'Ты',mine:true}]:[]);
    $('rank-list').replaceChildren(...rows.map(playerRow));
    $('rank-empty').hidden=rows.length>0;
    $('rank-empty').textContent=busy?'Загружаем результаты…':error?'Таблица недоступна':
      !api?'Здесь появится твой лучший результат.':'Пока нет результатов. Займи первое место!';
    const ahead=board?.ahead;
    const hint=ahead&&me&&!dirty
      ?ahead.wave>me.wave?'На месте выше — волна '+ahead.wave+'.':'До следующего места нужно ещё '+number(ahead.score-me.score+5)+' очк.'
      :'Выше тот, кто дошёл дальше. При равной волне решают очки.';
    $('rank-status').textContent=error||(busy?'Обновляем рейтинг…':api?hint:'Общий рейтинг пока не подключён.');
  }

  function open(complete=null){
    afterPrompt=complete;
    dialog.classList.toggle('first-score',!!complete);
    ranking.error='';
    editing=false;
    input.value=ranking.nickname;
    input.setCustomValidity('');
    dialog.showModal();
    $('rank-scroll').scrollTop=0;
    paint();
    if(complete)input.focus();
    else ranking.refresh();
  }
  $('open-ranking').onclick=()=>open();
  $('result-ranking').onclick=()=>open();
  $('rank-skip').onclick=()=>dialog.close();
  dialog.oncancel=e=>{if(afterPrompt&&ranking.busy)e.preventDefault();};
  dialog.onclose=()=>{
    const complete=afterPrompt;
    afterPrompt=null;
    complete?.();
  };
  $('rank-close').onclick=()=>dialog.close();
  $('rank-refresh').onclick=()=>ranking.refresh();
  $('rank-edit').onclick=()=>{editing=true;paint();input.focus();};
  input.oninput=()=>input.setCustomValidity('');
  form.onsubmit=async e=>{
    e.preventDefault();
    if(ranking.busy)return;
    const name=input.value.trim();
    if(!validNickname(name)){
      input.setCustomValidity('Введи от 2 до 16 символов. Подойдут русские и латинские буквы, цифры, пробел, точка, дефис и подчёркивание.');
      input.reportValidity();
      return;
    }
    await ranking.refresh(name);
    if(!ranking.error&&ranking.nickname){
      editing=false;
      if(afterPrompt)dialog.close();
      else paint();
    }
  };
  window.addEventListener('online',()=>{if(ranking.dirty)ranking.refresh();});
  ranking.onChange=paint;
  return {
    finish(game,complete){
      ranking.finish(game);
      if(ranking.api&&ranking.best&&!ranking.nickname)open(complete);
      else complete();
    },
    get isOpen(){return dialog.open;}
  };
}
