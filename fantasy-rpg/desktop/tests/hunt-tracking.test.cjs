const test=require('node:test'),a=require('node:assert/strict'),fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path'),A=require('../ui/adventure/engine.js'),T=require('../ui/adventure/tracking.js'),AI=require('../electron/hunt-tracking.cjs'),C=require('../ui/story/combat.js'),{initial,StoryDirector}=require('../electron/story-director.cjs');
function setup(){let s=A.apply({...initial(),era:'fantasy',location:'north-city-01'},{type:'refresh'});const q=s.adventure.quests.find(q=>q.type==='hunt');s=A.apply(s,{type:'accept',questId:q.id});s.location=q.destination;return{s,id:q.id};}
function started(behaviour='watch'){const {s,id}=setup();return{s:T.begin(s,id,{behaviour,focus:'movement'}),id};}
function step(s,id,decision){return A.apply(s,{type:'trackStep',questId:id,decision},{createCombat:C.createCombat});}
test('tracking uses registered ecology without assigning invented species behaviour',()=>{a.ok(T.profile('ant').behaviours.includes('pack'));a.ok(T.profile('noxvern').behaviours.includes('ambush'));a.deepEqual(T.profile('goblin').behaviours,['watch','pack','forage']);const {s,id}=setup();a.throws(()=>T.begin(s,id,{behaviour:'ambush',focus:'movement'}));a.throws(()=>T.begin(s,id,{behaviour:'watch',focus:'movement',reward:99}));});
test('search/observation have real time/fatigue; source choices cannot create loot, damage, XP or healing',()=>{const {s,id}=setup(),before=JSON.stringify(s);let n=T.begin(s,id,T.local(s,id));a.equal(JSON.stringify(s),before);a.equal(n.minutes,s.minutes+5);a.equal(n.player.hp,s.player.hp);a.equal(n.adventure.ground.length,0);a.equal(n.adventure.economy.wallet,s.adventure.economy.wallet);a.equal(n.adventure.quests.find(q=>q.id===id).progress,0);a.equal(T.context(n,id).behaviour,null);n=step(n,id,'observe');a.equal(n.minutes,s.minutes+15);a.equal(n.player.fatigue,(s.player.fatigue||0)+2);a.equal(T.context(n,id).confidence,50);a.equal(n.combat,null);n=step(n,id,'observe');a.throws(()=>step(n,id,'observe'));const battle=step(n,id,'approach');a.equal(battle.combat.mode,'chat');a.equal(battle.combat.distance,1);a.equal(battle.combat.adventureQuestId,id);a.throws(()=>A.apply(n,{type:'hunt',questId:id},{createCombat:C.createCombat}));});
test('withdrawal preserves actual position and inventory; exhausted people can stop but cannot chase',()=>{let {s,id}=started();s.player.fatigue=100;a.throws(()=>step(s,id,'observe'));a.throws(()=>step(s,id,'approach'));const n=step(s,id,'withdraw');a.equal(n.location,s.location);a.equal(n.player.fatigue,100);a.equal(n.player.hp,s.player.hp);a.equal(n.adventure.quests.find(q=>q.id===id).tracking.phase,'withdrawn');a.throws(()=>step(n,id,'approach'));});
test('stale/offsite/expired/missing/fighting/transport/exhausted actions cannot start or spend partial costs',()=>{const {s,id}=started();a.throws(()=>step({...s,minutes:s.minutes+31},id,'observe'));a.throws(()=>step({...s,location:'north-city-01'},id,'approach'));const q=s.adventure.quests.find(q=>q.id===id);a.throws(()=>step({...s,minutes:q.deadline-4},id,'approach'));a.throws(()=>T.begin({...s,combat:C.createCombat([q.species],'chat','test')},id,T.local(s,id)));a.throws(()=>T.begin({...s,transports:{trips:{x:{status:'active',carrierId:'taei',targetId:'x'}}}},id,T.local(s,id)));a.throws(()=>T.begin({...s,player:{...s.player,hp:0}},id,T.local(s,id)));});
test('escaping keeps original battle identity and wounded enemy HP through save/reapproach; victory creates receipt once',()=>{let {s,id}=started();s=step(s,id,'observe');s=step(s,id,'approach');const old=structuredClone(s),battle=structuredClone(s.combat);battle.enemies[0].hp=Math.max(1,battle.enemies[0].hp-7);battle.status='escaped';s=A.observe(old,{...s,combat:battle});s=A.ensure(JSON.parse(JSON.stringify(s)));const hp=battle.enemies[0].hp,bid=battle.id;s=T.begin(s,id,T.local(s,id));s=step(s,id,'observe');s=step(s,id,'approach');a.equal(s.combat.id,bid);a.equal(s.combat.enemies[0].hp,hp);const won={...s,combat:{...s.combat,status:'won',enemies:s.combat.enemies.map(e=>({...e,hp:0}))}};const n=A.observe(s,won);a.equal(n.adventure.quests.find(q=>q.id===id).tracking.phase,'aftermath');a.equal(n.adventure.battleReceipts.length,1);a.equal(A.observe(s,n).adventure.ground.length,n.adventure.ground.length);});
test('actual model proposal is reviewed by TangTang; unsupported ecology repairs/falls back and cancellation preserves original',async()=>{const {s,id}=setup(),snapshot=JSON.stringify(s);let calls=0;const bridge={check:async()=>({ready:true}),generateStructured:async()=>{calls++;return{behaviour:'watch',focus:'distance'};}};const n=await AI.generate(s,bridge,{questId:id,requestId:'tracking-model-test'});a.equal(calls,1);a.equal(n.adventure.quests.find(q=>q.id===id).tracking.source,'ai');a.equal(JSON.stringify(s),snapshot);const bad={check:bridge.check,generateStructured:async()=>({behaviour:'invented',focus:'distance'})};await a.rejects(AI.generate(s,bad,{questId:id,requestId:'tracking-model-bad'}));const fallback=await AI.generate(s,{check:async()=>({ready:false})},{questId:id,requestId:'tracking-offline'});a.equal(fallback.adventure.quests.find(q=>q.id===id).tracking.source,'local');await a.rejects(AI.generate(s,{check:bridge.check,generateStructured:async()=>{throw Object.assign(Error('cancelled'),{name:'AbortError'});}},{questId:id,requestId:'tracking-cancel'}));a.equal(JSON.stringify(s),snapshot);});
test('director tracking retry and slot rollback restore confidence/time/HP with no model reroll on reopening',async()=>{const dir=await fs.mkdtemp(path.join(os.tmpdir(),'tracking66-'));try{const {s,id}=setup();let calls=0;const bridge={check:async()=>({ready:true}),generateStructured:async()=>{calls++;return{behaviour:'watch',focus:'movement'};}};const d=new StoryDirector(path.join(dir,'story.json'),bridge);await d.save(s);await d.saveSlotAction({action:'save',slot:1,revision:s.revision});const req={requestId:'tracking-first-001',revision:s.revision,action:{type:'track',questId:id}};const n=await d.adventureAction(req);const again=await d.adventureAction(req);a.equal(again.minutes,n.minutes);a.equal(calls,1);const reopened=await d.adventureAction({requestId:'tracking-open-0002',revision:n.revision,action:{type:'track',questId:id}});a.equal(reopened.minutes,n.minutes);a.equal(calls,1);await a.rejects(d.adventureAction({...req,requestId:'tracking-stale-0003'}));const observed=await d.adventureAction({requestId:'tracking-observe-004',revision:reopened.revision,action:{type:'trackStep',questId:id,decision:'observe'}});a.equal(T.context(observed,id).confidence,50);a.equal(observed.player.fatigue,2.5);const restored=(await d.saveSlotAction({action:'load',slot:1,revision:observed.revision})).state;a.equal(T.context(restored,id),null);a.equal(restored.minutes,s.minutes);a.equal(restored.player.hp,s.player.hp);}finally{await fs.rm(dir,{recursive:true,force:true});}});

test('projected approach exhaustion rejects before writing a combat or spending time',async()=>{const dir=await fs.mkdtemp(path.join(os.tmpdir(),'tracking66-limit-'));try{let {s,id}=started();s=step(s,id,'observe');s.player.fatigue=97.9;const d=new StoryDirector(path.join(dir,'story.json'),{});await d.save(s);const before=await d.read();await a.rejects(d.adventureAction({requestId:'tracking-exhaustion-1',revision:before.revision,action:{type:'trackStep',questId:id,decision:'approach'}}),/탈진/);const after=await d.read();a.equal(after.minutes,before.minutes);a.equal(after.player.fatigue,before.player.fatigue);a.equal(after.combat,null);}finally{await fs.rm(dir,{recursive:true,force:true});}});

test('shared enemy withdrawal uses health and terrain and keeps the same encounter without awarding kills',()=>{
 const Geo=require('../ui/map/geography.js');
 const exit=Geo.records.find(p=>p.huntTerrain?.coveredRoute).id;
 for(const kind of ['ant','slime']){
  const combat=C.createCombat([kind],'chat','same shared rules');
  combat.tracking={behaviour:'watch'};
  const wounded=structuredClone(combat);
  wounded.round=1;
  wounded.distance=3;
  wounded.enemies[0].hp=Math.ceil(wounded.enemies[0].max*0.2);
  a.equal(T.enemyWithdrawal(combat,structuredClone(wounded),'no-covered-route'),null);
  a.match(T.enemyWithdrawal(combat,wounded,exit),/물러날 길/);
  const close={...structuredClone(wounded),round:2,distance:2};
  a.match(T.enemyWithdrawal(wounded,close,exit),/이탈을 막았다/);
  a.equal(close.status,'playing');
  const far={...structuredClone(wounded),round:2};
  a.match(T.enemyWithdrawal(wounded,far,exit),/이탈했다/);
  a.equal(far.status,'withdrawn');
  a.deepEqual(far.enemies,wounded.enemies);
 }

 let {s,id}=started();
 s=step(step(s,id,'observe'),id,'approach');
 const old=s;
 const damaged=structuredClone(s.combat);
 damaged.round+=1;
 damaged.enemies[0].hp=1;
 damaged.tracking.behaviour='mobile';
 damaged.distance=3;
 T.enemyWithdrawal(old.combat,damaged,s.location);
 const retreated={...structuredClone(damaged),round:damaged.round+1};
 T.enemyWithdrawal(damaged,retreated,s.location);
 s=A.observe(old,{...s,combat:retreated,scene:'exploration'});
 let q=s.adventure.quests.find(q=>q.id===id);
 a.equal(q.progress,0);
 a.equal(q.tracking.survivor.enemies[0].hp,1);
 a(!s.adventure.battleReceipts.includes(retreated.id));
 s=T.begin(s,id,{behaviour:'watch',focus:'terrain'});
 s=step(step(s,id,'observe'),id,'approach');
 a.equal(s.combat.id,retreated.id);
 a.equal(s.combat.enemies[0].hp,1);
 a.equal(s.combat.rngState,retreated.rngState);
});

test('opening consumes approach direction, performed scouting and survivor memory',()=>{
 const Battle=require('../ui/realtime/engine.js');
 const {s,id}=started();
 const q=s.adventure.quests.find(q=>q.id===id);
 const observed=step(step(s,id,'observe'),id,'observe');
 const front=step(observed,id,'approach');
 const side=structuredClone(observed);
 const t=side.adventure.quests.find(q=>q.id===id).tracking;
 t.flanked=true;
 side.party=['ally-a','ally-b'];
 side.present=[...side.party];
 side.npcExpeditionProfiles={'ally-a':{hp:10,fatigue:0},'ally-b':{hp:0,fatigue:0}};
 side.companions={agreements:side.party.map(actorId=>({actorId,questId:id,cycle:t.cycle,status:'used',location:side.location}))};
 const flank=step(side,id,'approach');
 a.equal(front.combat.distance,1);
 a.equal(flank.combat.distance,2);
 a.equal(flank.combat.tracking.opening.side,'side');
 a.deepEqual(flank.combat.tracking.opening.allies,['ally-a']);
 const firstStrike=C.resolveCombat(flank.combat,flank.player,'attack');
 a.match(firstStrike.combat.tracking.openingResult,/정찰한 동료/);
 a.equal(firstStrike.combat.distance,1);
 a.equal(firstStrike.resolution.incoming,0);
 a.equal(T.openingScout(firstStrike.combat),null);
 const battle=new Battle({monsters:[q.species],allies:[{id:'ally-a',name:'동료'}]});
 battle.applyOpening(flank.combat.tracking.opening);
 a.equal(battle.units.find(u=>u.team==='enemy').y,battle.units[0].y-2);
 a.equal(battle.units.find(u=>u.id==='ally-a').x,battle.units[0].x+1);
 const withdrawn={...flank.combat,status:'withdrawn'};
 const retreated=T.observe(flank,{...flank,combat:withdrawn});
 const replay=T.begin(retreated,id,{behaviour:'watch',focus:'terrain'});
 const again=step(replay,id,'observe');
 const retracked=again.adventure.quests.find(q=>q.id===id).tracking;
 retracked.flanked=true;
 const resumed=step(again,id,'approach');
 a.equal(resumed.combat.id,flank.combat.id);
 a.equal(resumed.combat.tracking.opening.attention,retracked.attention+15);
});

test('direct and researched routes differ, and reading the first cue prevents one enemy response',()=>{
 const {s,id}=started();
 const direct=step(s,id,'direct');
 const observed=step(s,id,'observe');
 const prepared=step(observed,id,'approach');
 a.equal(prepared.minutes-direct.minutes,T.policy.observeMinutes);
 a.equal(direct.combat.distance,1);
 a.equal(direct.combat.tracking.opening.informed,false);
 a.equal(prepared.combat.tracking.opening.informed,true);
 a.equal(T.openingCue(prepared.combat).response,'defend');
 const attack=C.resolveCombat(direct.combat,direct.player,'observe');
 a.ok(attack.resolution.formulaEvents.length>0);
 const defended=C.resolveCombat(direct.combat,direct.player,'defend');
 a.equal(defended.resolution.incoming,0);
 a.equal(defended.resolution.formulaEvents.length,0);
 a.match(defended.combat.tracking.openingResult,/첫 압박/);
 a.equal(T.openingCue(defended.combat),null);
 const next=C.resolveCombat(defended.combat,defended.player,'observe');
 a.ok(next.resolution.formulaEvents.length>0);
 const fresh=setup();
 a.equal(step(fresh.s,fresh.id,'direct').minutes-fresh.s.minutes,T.policy.searchMinutes+T.policy.approachMinutes);
});
