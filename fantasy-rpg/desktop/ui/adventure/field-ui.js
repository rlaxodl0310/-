(function(r){
'use strict';
function crop(parent,frame,label,cls){if(!frame)return;const box=document.createElement('div'),img=document.createElement('img');box.className=cls;box.style.aspectRatio=frame.w+'/'+frame.h;img.src=frame.src;img.alt=label;img.style.cssText=`width:${frame.imageWidth/frame.w*100}%;height:${frame.imageHeight/frame.h*100}%;left:${-frame.x/frame.w*100}%;top:${-frame.y/frame.h*100}%`;box.append(img);parent.append(box);return box;}
function open(initial,questId,onAction,{onTravel=()=>{},onCombat=()=>{},onRewards=()=>{},onPassage=()=>{},onPreparation=()=>{},onJourney=()=>{}}={}){
let state=initial,busy=false,revision=0,selectedLootId=null;const dialog=document.createElement('dialog');dialog.className='hunt-field';dialog.setAttribute('aria-label','의뢰 현장');document.body.append(dialog);dialog.addEventListener('close',()=>{revision++;dialog.remove();},{once:true});
function draw(feedback=''){
 const v=HuntField.view(state,questId),af=HuntAftermath.view(state,questId);dialog.replaceChildren();if(!v){dialog.close();return;}
 const display=id=>typeof StoryKitData!=='undefined'?StoryKitData.content.displayName(state,id)||StoryKitData.catalog.find(c=>c.id===id)?.name||'동행자':id;
 const scroll=document.createElement('div');scroll.className='hunt-scroll';dialog.append(scroll);
 const n=(tag,text,parent=scroll)=>{const e=document.createElement(tag);e.textContent=text;parent.append(e);return e;};
 const head=n('header','');n('small','FIELD JOURNAL · '+v.label,head);const close=n('button','이야기로 돌아가기',head);close.disabled=busy;close.onclick=()=>dialog.close();n('h2',v.q.title,head);
 const steps=n('ol','',head);steps.className='hunt-steps';v.steps.forEach(([label,done])=>{const li=n('li',(done?'✓ ':'')+label,steps);li.dataset.complete=String(done);});
 const stage=n('section','');stage.className='hunt-landscape';stage.dataset.phase=v.tracking?.phase||v.stage;stage.style.backgroundPosition=(v.biome%2*100)+'% '+(Math.floor(v.biome/2)*100)+'%';const combatStage=v.at&&typeof StoryBattleArt!=='undefined'?StoryBattleArt.battleStage(state.location):null;const art=v.finished&&af?.atIssuer&&typeof ArrivalModel!=='undefined'
 ?ArrivalModel.art(state):v.at?combatStage||GameGeography.locationArtwork(v.place?.id):null;
 if(combatStage)stage.dataset.light=combatStage.light;
 if(art){stage.style.backgroundImage='url("'+art.src+'")';stage.style.backgroundSize=art.size;stage.style.backgroundPosition=art.position;}
 const title=n('div','',stage);title.className='hunt-location';n('strong',v.place?.name||state.location,title);n('span','경과 '+state.minutes+'분 · 기한 '+v.remaining+'분',title);
 if(typeof StoryBattleArt!=='undefined'){
  const layers=n('div','',stage);layers.className='hunt-actors';for(const [i,id]of ['taei',...(state.party||[]).filter(id=>state.present?.includes(id))].slice(0,3).entries())StoryBattleArt.layer(layers,id,'ally',i,'ready',combatStage);
  if(!v.stale&&!v.battle&&v.at&&v.tracking?.phase==='sighted'){for(let i=0;i<(v.encounter?.count||1);i++){const sight=crop(layers,StoryMonsterFrames[v.q.species],v.encounter?.count?'관찰로 확인한 대상':'위치와 수가 미확인인 대상의 대표 원화','hunt-monster');if(sight){sight.style.right=(8+i*15)+'%';sight.dataset.behaviour=v.tracking.behaviour;sight.dataset.range=v.encounter?.distance||3;}}}
  if(v.battle&&v.at){for(const [i,enemy]of v.battle.enemies.entries()){const sprite=crop(layers,StoryMonsterFrames[enemy.kind],CombatRoster.get(enemy.kind)?.name||enemy.kind,'hunt-monster');if(sprite){sprite.style.right=(8+i*13)+'%';sprite.dataset.defeated=String(enemy.hp<=0);}}}
 }
 const clueLayer=n('div','',stage);clueLayer.className='hunt-clues';for(const [i,clue]of v.clues.entries()){const b=n('button','',clueLayer);b.className='hunt-clue';b.dataset.clue=clue.kind;b.style.setProperty('--clue-index',i);b.disabled=busy||!v.actions.some(a=>a.decision==='observe')||(v.tracking.observedClues||[]).includes(clue.id);b.setAttribute('aria-label',clue.label+' · 10분 관찰');b.title=clue.note;const icon=document.createElementNS('http://www.w3.org/2000/svg','svg'),path=document.createElementNS('http://www.w3.org/2000/svg','path');icon.setAttribute('viewBox','0 0 40 40');icon.setAttribute('aria-hidden','true');path.setAttribute('d',({track:'M12 8l5 2-2 9-6-2z M24 20l6 2-2 10-7-2z',residue:'M20 5C18 13 8 18 8 26a12 9 0 0024 0C32 18 22 12 20 5z',disturbed:'M6 29l8-12 5 8 8-16 7 20M9 33h24',scrape:'M9 31L22 7M17 32L30 8',motion:'M6 13q14-8 28 0M8 23q12-7 24 0M13 32q7-5 14 0',range:'M8 7H3v10M32 7h5v10M3 25v9h8M29 34h8v-9M14 20h12'})[clue.kind]);icon.append(path);b.append(icon);n('span',clue.label,b);b.onclick=()=>{const runner=button('단서 관찰',{type:'trackStep',questId,decision:'observe',clueId:clue.id});runner.hidden=true;runner.click();};}
 const drops=n('div','',stage);drops.className='hunt-drops';for(const [i,l]of (af?.pendingHere||[]).slice(0,8).entries()){const b=n('button','',drops);b.className='hunt-drop';b.dataset.lootId=l.id;b.style.setProperty('--loot-index',i);b.disabled=busy||v.playing;b.setAttribute('aria-label',l.name+' 전리품 확인');n('span',l.items.some(i=>i.kind==='essence'&&!i.expired)?'✦':l.items.some(i=>i.kind==='soul-stone')?'◆':'◇',b);n('small',l.name+' 전리품',b);b.onclick=()=>{selectedLootId=l.id;draw();dialog.querySelector('[data-loot-detail]')?.scrollIntoView({block:'nearest'});};}
 const caption=n('p',v.tracking&&v.at&&['trail','sighted'].includes(v.tracking.phase)?(v.tracking.phase==='sighted'?'확인한 움직임을 보고 접근하거나 거리를 벌릴 수 있습니다.':'흔적을 더 살필지, 바로 접근할지, 추적을 멈출지 결정하세요.'):v.stage==='contract'?'의뢰서의 목표와 보수, 기한을 확인하세요.':v.stage==='travel'?'현장에 도착해야 주변을 확인할 수 있습니다.':v.stage==='field'?'지형을 확인하거나 대상을 추적하세요. 전투는 기존 대화창에서 진행됩니다.':v.stage==='loot'?'싸움이 멎었다. 남아 있는 전리품을 직접 확인하고 회수하세요.':v.stage==='return'?'목표 증빙을 확보했습니다. 회수할 전리품과 남은 기한을 확인하고 귀환하세요.':v.stage==='settled'?'증빙 제출과 보수 지급이 장부에 기록되었습니다.':v.stage==='combat'?'대치 중입니다. 대화창에서 행동을 결정하세요.':'계약이 종료되었습니다. 이미 획득한 전리품은 별도로 유지됩니다.',stage);caption.className='hunt-caption';
 const lower=n('section','');lower.className='hunt-details';const stats=n('div','',lower);stats.className='hunt-stats';n('strong','HP '+state.player.hp+'/'+state.player.max,stats);const bar=n('div','',stats);bar.className='hunt-health';bar.style.setProperty('--hp',Math.max(0,Math.min(100,state.player.hp/state.player.max*100))+'%');n('i','',bar);n('span','MP '+state.player.mana+'/'+state.player.maxMana+' · 피로 '+Number(state.player.fatigue?.value??state.player.fatigue??0).toFixed(1),stats);
 const report=n('div','',lower);n('h3',v.label,report);const msg=n('p',feedback,report);msg.setAttribute('role','status');
 if(v.encounter&&v.at&&v.tracking?.phase==='sighted')
  n('p',v.stale?'마지막 관찰 기록 · 현재 위치와 수 미확인':
   '확인 개체 '+(v.encounter.count===null?'수 미확인':v.encounter.count+'마리')+
   ' · 관찰 거리 '+(v.encounter.distance??'미확인')+'칸 · '+(v.encounter.side==='side'?'측면':'정면'),report);
 if(v.tracking&&v.at&&feedback!==v.tracking.lastEvent.text)n('p',v.tracking.lastEvent.text,report);
 n('p','토벌 '+Math.min(v.q.progress,v.q.target)+'/'+v.q.target+' · 목적지 '+(v.destination?.name||v.q.destination)+' · 접수소 '+(v.issuer?.name||v.q.issuerLocation),report);
 if(v.openingHint)n('p','첫 교전 대응 · '+v.openingHint,report);
 if(!v.playing&&(v.battle?.tracking?.openingResult||v.tracking?.openingResult))
  n('p','교전 결과 · '+(v.battle?.tracking?.openingResult||v.tracking.openingResult),report);
 const notes=n('details','',report);n('summary','의뢰서와 현장 기록',notes);n('p',v.q.description||'',notes);if(v.q.fieldNote){n('p','현장 확인 · '+v.q.fieldNote.at+'분 · '+(v.q.fieldNote.terrain||'등록된 세부 지형 없음'),notes);n('small','출몰 보고를 대조한 기록입니다. 적의 정확한 위치·수·약점이 확인된 것은 아닙니다.',notes);}
 if(v.tracking&&v.at){
  const t=v.tracking;
  n('p','관찰 '+t.observations+'/2 · 흔적 파악 '+t.confidence+'/100 · 상대 경계 '+t.attention+'/100',notes);
  n('small',t.source==='ai'?'탱탱 ↔ ChatGPT':'탱탱 · 로컬 판단',notes);
  if(t.lastIntent)n('p','입력: '+t.lastIntent.input+' · '+(t.lastIntent.source==='ai'?'탱탱 ↔ ChatGPT':'탱탱 · 로컬 행동 판단'),notes);
 }
 if(v.researchHint&&!v.playing){
  const hint=n('details','',report);
  n('summary','토벌 준비 · 협회 조사 기록',hint);
  n('p',v.researchHint.site+' · '+v.researchHint.timing,hint);
  n('p',v.researchHint.approach,hint);
  if(v.researchHint.reward!==null)n('p','협회 조사 보수 지급 기록 · '+GameEconomy.format(v.researchHint.reward),hint);
  if(v.researchHint.evidence)n('p','이전 관찰 · '+v.researchHint.evidence,hint);
 }
 const controls=n('div','',dialog);controls.className='hunt-controls';controls.setAttribute('role','group');controls.setAttribute('aria-label','현장 행동');
 function button(label,action,off=false,parent=controls){const b=n('button',label,parent);b.disabled=busy||off;
  if(['direct','approach','observe'].includes(action.decision)||['submit','accept','track'].includes(action.type))b.classList.add('hunt-main-action');
  b.onclick=async()=>{if(busy)return;busy=true;const token=++revision;for(const el of dialog.querySelectorAll('button,input'))el.disabled=true;msg.textContent='행동 결과 확인 중…';try{const next=await onAction(action);if(!next)throw Error('갱신된 게임 상태를 받지 못했습니다.');if(token!==revision||!dialog.isConnected)return;state=next;busy=false;if(action.type==='journeyStart'){dialog.close();onJourney(action.destination);return;}if(state.combat?.status==='playing'){dialog.close();onCombat();return;}draw(['track','trackStep','trackIntent'].includes(action.type)?state.adventure.quests.find(q=>q.id===questId).tracking.lastEvent.text:action.type==='pickup'?'전리품을 회수했습니다. 실제 소지품과 분배 기록에 반영되었습니다.':action.type==='submit'?'증빙을 제출하고 보수·경험치를 정산했습니다.':action.type==='scout'?'5분 동안 주변 지형을 살피고 의뢰서의 보고를 대조했습니다.':'의뢰를 수락했습니다.');if(action.type==='submit')dialog.querySelector('.hunt-settlement')?.scrollIntoView({block:'nearest'});}catch(error){if(token!==revision)return;busy=false;draw(error.message);}};return b;}
 const locked=state.era!=='fantasy'||state.player.hp<=0||v.playing;
 if(v.stage==='contract')button('의뢰 수락',{type:'accept',questId},locked||state.location!==v.q.issuerLocation);
 if(v.at&&!v.playing&&!v.done&&!v.failed&&v.q.status==='accepted'){
  const t=v.tracking,stale=v.stale;
  if(!t||['withdrawn','aftermath'].includes(t.phase)||stale){
   const minutes=HuntTracking.policy.searchMinutes+HuntTracking.policy.approachMinutes;
   button('바로 교전 · '+minutes+'분',{type:'trackStep',questId,decision:'direct'},locked||v.remaining<minutes);
   button(t?.phase==='aftermath'?'남은 목표 계속 추적 ·5분':stale?'오래된 흔적 다시 확인 ·5분':'새 추적 상황 확인 ·5분',{type:'track',questId},locked);
  }else if(['trail','sighted'].includes(t.phase)){
   for(const {decision,label,minutes,effort} of v.actions){
    const control=button(label+' · '+minutes+'분'+(effort?' / 활동 피로+'+effort:''),{type:'trackStep',questId,decision},locked);
    if(decision==='observe')control.dataset.huntObserve='true';
   }
  }
 }
 if(v.q.status==='accepted'&&!v.playing&&!v.done&&!v.failed){
  const prep=n('button','동료·장비 조정',controls);
  prep.disabled=busy||locked;
  prep.onclick=()=>{dialog.close();onPreparation(questId);};
 }
 if(v.at&&!v.playing&&['trail','sighted'].includes(v.tracking?.phase)){const form=n('form','',report);form.className='hunt-intent';const label=n('label','행동을 직접 입력',form),input=n('input','',label);input.maxLength=300;input.placeholder='예: 엄폐물을 따라 옆으로 우회한다';input.disabled=busy||locked;const send=n('button','행동 판단·실행',form);send.type='submit';send.disabled=busy||locked;form.onsubmit=e=>{e.preventDefault();if(!input.value.trim()||busy)return;const action={type:'trackIntent',questId,text:input.value.trim()};const runner=button('처리 중',action);runner.hidden=true;runner.click();};n('small','관찰·접근·우회·철수 중 한 행동만 실행합니다. 질문·복합 지시·모호한 입력은 실행하지 않고 재입력을 안내합니다.',form);}
 if(v.at&&!v.done&&!v.playing&&!v.finished&&v.q.status==='accepted'&&state.location!==v.q.issuerLocation){const back=n('button','귀환 이동 화면 열기',controls);back.disabled=busy||locked;back.onclick=()=>{dialog.close();onTravel(Adventure.travelText(v.q.issuerLocation));};}

 if(af&&af.rows.length&&!v.playing){const stock=n('section','',report);stock.className='hunt-aftermath';n('h3','전리품 확인·회수',stock);n('p','현장 미회수 '+af.pendingHere.length+'건 · 다른 장소에 남음 '+af.pendingElsewhere.length+'건',stock);const list=n('div','',stock);list.className='hunt-loot-list';for(const l of af.rows){const b=n('button',l.name+' · '+(l.claimed?'회수 기록 있음':l.local?'현장에 남음':'다른 장소에 남음'),list);b.disabled=busy;b.dataset.lootEntry=l.id;b.setAttribute('aria-pressed',String(selectedLootId===l.id));b.onclick=()=>{selectedLootId=l.id;draw();};}const l=af.rows.find(l=>l.id===selectedLootId);if(l){const card=n('section','',stock);card.dataset.lootDetail=l.id;card.className='hunt-loot-detail';n('h4',l.name+'의 실제 드롭',card);for(const i of l.items)n('p',i.name+' ×'+i.quantity+(i.kind==='essence'?(l.claimed?(i.received===true?' · 기한 내 회수 기록, 현재 사용/소유 별도':i.received===false?' · 회수 전 소멸되어 제외':' · 회수 상세 시각 미확인'):i.expired?' · 소멸되어 회수 불가':' · 최초 생성 기준 '+i.remaining+'분 남음'):''),card);if(l.claimed)n('p','회수 시각 '+l.claimedAt+'분 · 이 기록은 현재 소지/미사용을 보장하지 않습니다.',card);if(l.joint)n('p','공동 전리품입니다. 회수와 개인 귀속·매각 동의는 별도입니다.',card);for(const i of l.shared)n('p',i.name+' · '+({pending:'공동 보관·분배 대기',assigned:'개인 귀속',expired:'정수 소멸',sold:'매각',"sale-approved":'공동 매각 동의'})[i.status]+(i.owner?' · '+display(i.owner):''),card);if(!l.claimed&&l.local){const claim=n('button','이 전리품 회수',card);claim.disabled=busy||locked;claim.onclick=()=>{const ask=document.createElement('dialog');ask.className='hunt-loot-confirm';n('h3','전리품 회수 확인',ask);for(const i of l.items)n('p',i.name+(i.expired?' · 소멸되어 제외':''),ask);n('p',l.joint?'실제 공동 보관·분배 규칙을 적용합니다.':'실제 소지품으로 회수합니다. 자동 정산하지 않습니다.',ask);const ok=n('button','회수 확정',ask),no=n('button','돌아가기',ask);ok.onclick=()=>{ask.close();const run=button('회수 처리',{type:'pickup',lootId:l.id});run.hidden=true;run.click();};no.onclick=()=>ask.close();ask.addEventListener('close',()=>ask.remove(),{once:true});document.body.append(ask);ask.showModal();};}}}
 if(af&&!v.playing&&(af.rows.length||v.done)){const decision=n('section','',report);decision.className='hunt-aftermath';n('h3',v.finished?'사냥·회수 기록':'계속 사냥할지, 귀환할지',decision);for(const p of af.members)n('p',display(p.id)+' · HP '+(p.hp===null?'미확인':p.hp+'/'+(p.max??'미확인'))+' · MP '+(p.mana===null?'미확인':p.mana+'/'+(p.maxMana??'미확인'))+' · 피로 '+(p.fatigue===null?'미확인':p.fatigue.toFixed(1)),decision);n('p','남은 토벌 '+Math.max(0,af.target-af.progress)+' · 의뢰 기한 '+af.deadline+'분',decision);for(const e of af.held)n('p','소지·공동 보관 정수 · '+e.name+' · '+e.remaining+'분 남음',decision);if(af.pendingHere.some(l=>l.items.some(i=>i.kind==='essence'&&!i.expired)))n('p','현장에 정수가 남아 있습니다. 회수하지 않고 떠나면 소지품에 들어오지 않습니다.',decision);if(af.mayExpire.length)n('p','가장 짧은 예상 귀환 중 소멸하는 보관 정수 '+af.mayExpire.length+'개. 날씨·환승 지연은 별도입니다.',decision);const routes=n('details','',decision);n('summary','귀환 경로·소멸 시간 확인',routes);if(af.atIssuer)n('p','원래 접수소에 있습니다. 도착만으로 정산되지는 않습니다.',routes);else if(!af.routes.length)n('p','현재 연결된 귀환 견적이 없습니다. 교통 거점과 노선 폐쇄를 확인하세요.',routes);for(const r of af.routes){n('p',(r.mode==='scheduled'?'교통편 연결':r.id==='safe'?'위험을 줄이는 보행':'빠른 보행')+' · 예상 '+r.minutes+'분 · '+GameEconomy.format(r.fare),routes);n('small',r.note,routes);n('p','이 경로의 예상 이동 중 소멸할 보관 정수 '+r.expiring.length+'개',routes);if(['fast','safe'].includes(r.id))button('이 경로로 귀환 · '+r.minutes+'분 예상',{type:'journeyStart',destination:v.q.issuerLocation,mode:r.id},locked,routes);const go=n('button','이동 화면에서 귀환 경로 선택',routes);go.disabled=busy||locked;go.onclick=()=>{dialog.close();if(r.mode==='scheduled'){onPassage();}else onTravel(Adventure.travelText(v.q.issuerLocation));};}const pending=af.rows.flatMap(l=>l.shared).filter(i=>i.status==='pending');if(pending.length||af.settlement?.pool){const split=n('button','파티 전리품·보수 분배 확인',decision);split.disabled=busy;split.onclick=()=>{dialog.close();onRewards();};}}
 if(af?.settlement){const receipt=n('section','',report);receipt.className='hunt-settlement';n('small','실제 정산 장부',receipt);n('h3','증빙 제출·정산 완료',receipt);n('p','총 보수 '+GameEconomy.format(af.settlement.reward)+' · 비용 보전 '+GameEconomy.format(af.settlement.reimbursement)+' · 실제 정산 순액 '+GameEconomy.format(af.settlement.net),receipt);n('p','플레이어 귀속 지급액 '+GameEconomy.format(af.settlement.playerMoney)+' · 현재 잔액과는 다릅니다.',receipt);if(af.settlement.pool){n('p',af.settlement.pool.status==='pending'?'공동 보수는 예치·분배 대기 상태입니다.':'공동 보수 분배 장부가 기록되었습니다.',receipt);for(const [id,amount]of Object.entries(af.settlement.pool.shares))n('p',display(id)+' · '+GameEconomy.format(amount),receipt);}n('p','계약 총 경험치 '+af.settlement.totalXP+'XP',receipt);if(af.settlement.xp?.status==='missing-evidence')n('p','수행 근거가 없어 경험치가 지급되지 않았습니다.',receipt);if(af.settlement.xp)for(const [id,xp]of Object.entries(af.settlement.xp.shares))n('p',display(id)+' 실제 지급 '+xp+'XP',receipt);else n('p','개별 경험치 지급 기록을 확인할 수 없습니다. 총량을 개인 지급으로 간주하지 않습니다.',receipt);}

 if(v.done&&!v.finished&&!v.failed&&state.location===v.q.issuerLocation)button('접수소에 증빙 제출·정산',{type:'submit',questId},locked);
 if(!v.playing&&!v.finished&&!v.failed&&v.q.status==='accepted'&&((!v.at&&!v.done)||(v.done&&state.location!==v.q.issuerLocation))){const target=v.done?v.q.issuerLocation:v.q.destination;const b=n('button',v.done?'귀환 이동 화면 열기':'현장 이동 화면 열기',controls);b.disabled=busy||locked;b.onclick=()=>{dialog.close();onTravel(Adventure.travelText(target));};}
 if(v.playing){const b=n('button','대화 전투 이어가기',controls);b.onclick=()=>{dialog.close();onCombat();};}
 if(v.finished&&!af?.settlement)n('p','지급 기록 · '+GameEconomy.format(v.q.receipt.reward)+' / '+v.q.receipt.xp+'XP'+(v.q.sharedMoneyPool?' ·파티 공동 보수는 분배 대기':''),report);
 if(v.loot.length)n('small','전리품을 남기고 귀환할 수도 있습니다. 정수의 소멸 시간은 계속 흐릅니다.',report);
}
draw();dialog.showModal();return dialog;
}
r.HuntFieldUI={open};
})(globalThis);
