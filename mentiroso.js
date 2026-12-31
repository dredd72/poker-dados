// Un cubilete común: el motor compartido aporta dados, tiradas, audio y celebración.
const storageKey="pokerDadosMentiroso",letters="MENTIROSO";
const controlLabels={human:"Humano",easy:"CPU · Prudente",normal:"CPU · Equilibrado",hard:"CPU · Farolero"};
const figureNames={A:"As",K:"K",Q:"Q",J:"J","9":"Rojo","8":"Negro"};
const handTypes=["Sin pareja","Pareja","Doble pareja","Trío","Full","Póker","Repóker"];
const $=id=>document.getElementById(id);
const esc=s=>String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const bot=p=>p&&p.control!=="human";
const faceValue=f=>6-faces.indexOf(f);
function compareKeys(a,b){for(let i=0;i<Math.max(a.length,b.length);i++){if((a[i]||0)!==(b[i]||0))return (a[i]||0)-(b[i]||0);}return 0;}
function handInfo(dice){
 const groups=faces.map(f=>({f,n:dice.filter(d=>d===f).length})).filter(g=>g.n).sort((a,b)=>b.n-a.n||faceValue(b.f)-faceValue(a.f));
 const counts=groups.map(g=>g.n).join(""),type=({"11111":0,"2111":1,"221":2,"311":3,"32":4,"41":5,"5":6})[counts];
 const sorted=groups.flatMap(g=>Array(g.n).fill(g.f)),key=[type,...groups.map(g=>faceValue(g.f))];
 const name=type===0?"Sin pareja":type===2?"Doble pareja de "+figureNames[groups[0].f]+" y "+figureNames[groups[1].f]:type===4?"Full de "+figureNames[groups[0].f]+" y "+figureNames[groups[1].f]:handTypes[type]+" de "+figureNames[groups[0].f];
 return {type,key,sorted,name,detail:name+" · "+sorted.map(v=>figureNames[v]).join(" ")};
}
const hands=[],rankMap=new Map();
(function buildHands(){
 const unique=new Map();
 function visit(a,min){if(a.length===5){const x=handInfo(a);unique.set(x.sorted.join(""),x);return;}for(let i=min;i<6;i++)visit([...a,faces[i]],i);}
 visit([],0);hands.push(...[...unique.values()].sort((a,b)=>compareKeys(a.key,b.key)));
 const lookup=new Map(hands.map((h,i)=>[h.sorted.join(""),i]));
 function ordered(a){if(a.length===5){rankMap.set(a.join(""),lookup.get(handInfo(a).sorted.join("")));return;}for(const f of faces)ordered([...a,f]);}ordered([]);
})();
const maxRank=hands.length-1,rankOf=values=>rankMap.get(values.join(""));
function possibleRanks(publicValues){
 const a=publicValues.slice(),ranks=[];function fill(i){if(i===5){ranks.push(rankOf(a));return;}if(publicValues[i])fill(i+1);else for(const f of faces){a[i]=f;fill(i+1);}}
 fill(0);return ranks;
}
let state=null,setupOpen=true,privateView=false,selected=Array(5).fill(false),pendingVisibility=null,rolling=false,botTimer=null,epoch=0;
let drafts=[],setupReturn=false,claimRank=null;
function save(){try{localStorage.setItem(storageKey,JSON.stringify(state));}catch(e){console.warn("No se pudo guardar Mentiroso",e);}}
function freshState(players,limit){
 return {players:players.map(p=>({...p,penalty:0,truth:0,bluffs:0})),limit,active:0,round:1,phase:"play",values:Array(5).fill(null),visible:[true,true,false,false,false],used:Array(5).fill(false),claim:null,result:null,history:[],winner:null};
}
function activePlayer(){return state.players[state.active];}
function remaining(){return state.players.filter(p=>p.penalty<state.limit).length;}
function nextAlive(index){for(let k=1;k<=state.players.length;k++){const i=(index+k)%state.players.length;if(state.players[i].penalty<state.limit)return i;}return index;}
function addHistory(s){state.history.unshift(s);state.history=state.history.slice(0,20);}
function resetLocal(){
 privateView=false;selected=state.values.every(v=>v===null)?Array(5).fill(true):Array(5).fill(false);pendingVisibility=state.visible.slice();claimRank=null;
}
function stopWork(){epoch++;clearTimeout(botTimer);botTimer=null;stopDiceSound();rolling=false;}
function showGame(){setupOpen=false;$("setup").classList.add("hidden");$("game").classList.remove("hidden");resetLocal();render();}
function rememberFields(){if(!$("nameFields").children.length)return;drafts=Array.from($("nameFields").children,(_,i)=>({name:$("name"+i).value,control:$("control"+i).value}));}
function makeFields(){
 const n=Number($("playerCount").value);$("nameFields").innerHTML=Array.from({length:n},(_,i)=>{
 const p=drafts[i]||{name:"",control:i?"normal":"human"};
 return '<div class="player-control"><div><label for="name'+i+'">Jugador '+(i+1)+'</label><input id="name'+i+'" maxlength="20" placeholder="Nombre" value="'+esc(p.name)+'"></div><div><label for="control'+i+'">Control</label><select id="control'+i+'">'+Object.entries(controlLabels).map(([v,l])=>'<option value="'+v+'" '+(v===p.control?"selected":"")+'>'+l+'</option>').join("")+'</select></div></div>';
 }).join("");
}
$("playerCount").addEventListener("change",()=>{const old=drafts.slice();rememberFields();for(let i=drafts.length;i<old.length;i++)drafts[i]=old[i];makeFields();});
function prefill(){
 try{
  const a=JSON.parse(localStorage.getItem("pokerDadosCasino"))?.players;if(Array.isArray(a)&&a.length>=2&&a.length<=6){drafts=a.map(p=>({name:String(p.name||""),control:controlLabels[p.control]?p.control:"human"}));$("playerCount").value=String(a.length);}
 }catch(e){}
 makeFields();
}
function startGame(){
 rememberFields();const n=Number($("playerCount").value),limit=Number($("limit").value),p=drafts.slice(0,n).map((x,i)=>({name:x.name.trim()||(x.control==="human"?"Jugador ":"CPU ")+(i+1),control:x.control}));
 if(!p.some(x=>x.control==="human")){alert("Debe haber al menos un jugador humano.");return;}
 stopWork();stopFinale();state=freshState(p,limit);setupReturn=false;save();showGame();
}
function newGame(){
 if(rolling||!confirm("¿Cambiar jugadores o duración? Al comenzar se reiniciará solo la partida de Mentiroso."))return;
 stopWork();stopFinale();setupOpen=true;setupReturn=true;drafts=state.players.map(p=>({name:p.name,control:p.control}));$("playerCount").value=String(drafts.length);$("limit").value=String(state.limit);makeFields();
 $("game").classList.add("hidden");$("setup").classList.remove("hidden");$("cancelSetup").classList.remove("hidden");
}
function cancelSetup(){if(setupReturn){setupReturn=false;showGame();}}
function resetGame(){if(rolling||!confirm("¿Reiniciar la partida de Mentiroso?"))return;stopWork();stopFinale();state=freshState(state.players,state.limit);save();showGame();}
function handMini(rank){return hands[rank].sorted.map(v=>'<span class="mini-die">'+faceContent(v)+'</span>').join("");}
function setVisible(id,yes){$(id).classList.toggle("hidden",!yes);}
function winnerBanner(){
 if(state.winner===null){setVisible("winBanner",false);return;}
 const p=state.players[state.winner];renderMatchResult([p],p.penalty);$("winBanner").textContent=bot(p)?"🤖 Gana "+p.name+". ¡Otra vez será!":"🏆 ¡"+p.name+" gana! Último superviviente";
}
function render(){
 if(setupOpen||!state)return;
 const p=activePlayer(),human=!bot(p),play=state.phase==="play",decision=state.phase==="decision",result=state.phase==="result"||state.phase==="finished",priv=play&&human&&privateView,interactive=priv&&!rolling,first=state.values.every(v=>v===null);
 $("playerTabs").innerHTML=state.players.map((x,i)=>'<div class="person '+(i===state.active?"active ":"")+(x.penalty>=state.limit?"out":"")+'"><b>'+esc(x.name)+(bot(x)?" 🤖":"")+'</b><div class="letters">'+letters.slice(0,state.limit).split("").map((c,k)=>'<span class="'+(k<x.penalty?"lost":"left")+'">'+c+'</span>').join("")+'</div><small>'+(x.penalty>=state.limit?"ELIMINADO":x.penalty+" / "+state.limit+" faltas"+(bot(x)?" · "+controlLabels[x.control].replace("CPU · ",""):""))+'</small></div>').join("");
 $("roundNumber").textContent="RONDA "+state.round+" · "+remaining()+" EN JUEGO";
 $("currentName").textContent=state.winner!==null?state.players[state.winner].name:p.name+(human?"":" 🤖");
 $("phaseText").textContent=rolling?"Lanzando dados…":state.phase==="finished"?"Partida terminada":result?"Ronda resuelta":decision?"¿Verdad o mentira?":human?(privateView?"Tu turno: conserva, lanza o anuncia":"Turno privado: entrega el teléfono a "+p.name):"La máquina está pensando…";
 setVisible("claimPanel",!!state.claim);
 if(state.claim){$("claimBy").textContent=state.players[state.claim.by].name+" ANUNCIÓ";$("claimText").textContent=hands[state.claim.rank].detail;$("claimDice").innerHTML=handMini(state.claim.rank);}
 $("cup").classList.toggle("shaking",rolling);
 $("cupText").textContent=result?"Cubilete abierto":priv?"Solo tú puedes ver los dados ocultos":state.visible.filter(v=>!v).length+" dados ocultos";
 $("diceRow").innerHTML=state.values.map((v,i)=>{
  const vis=result||state.visible[i]||priv,show=v&&vis;
  const sel=interactive&&selected[i],used=state.used[i];
  const classes=(sel?"selected ":"")+(used?"used ":"")+(!show?"covered ":"")+(rolling&&selected[i]?"rolling":"");
  return '<button type="button" class="die-button '+classes+'" '+(interactive&&!used&&!first?'onclick="toggleDie('+i+')"':'disabled')+' aria-label="Dado '+(i+1)+(show?", "+figureNames[v]:", oculto")+(used?", ya lanzado":"")+'" aria-pressed="'+!!sel+'"><span class="die-cube"><span class="die-face die-front">'+(show?faceContent(v):"♠")+'</span></span><span class="die-status">'+(sel?"LANZAR":used?"LANZADO":v?(state.visible[i]?"VISIBLE":"OCULTO"):"")+'</span></button>';
 }).join("");
 setVisible("visibilityRow",interactive);
 if(interactive)$("visibilityRow").innerHTML=state.values.map((v,i)=>'<button class="'+(pendingVisibility[i]?"":"private")+'" '+(!selected[i]&&state.visible[i]?"disabled":"")+' onclick="toggleVisibility('+i+')">'+(pendingVisibility[i]?"👁 Mesa":"🔒 Tapa")+'</button>').join("");
 $("diceHelp").textContent=result?"Todos los dados quedan a la vista.":decision?"Decide sin mirar el interior del cubilete.":!priv?(human?"Pulsa ver mis dados solo cuando tengas el teléfono.":"Los dados privados de la CPU permanecen tapados."):first?"El primer jugador lanza los cinco. Elige cuáles se verán (mínimo dos).":"Toca los dados que quieras relanzar y elige mesa o tapa. Cada dado puede lanzarse una vez por turno.";
 setVisible("decision",decision&&human);$("believe").textContent=state.claim?.rank===maxRank?"ACEPTO · PIERDO":"ME LO CREO";
 setVisible("peekButton",play&&human&&!priv&&!rolling);
 setVisible("rollButton",priv);$("rollButton").disabled=rolling||!selected.some(Boolean)||pendingVisibility.filter(Boolean).length<2;
 $("rollButton").textContent=rolling?"🎲 LANZANDO…":!selected.some(Boolean)?"🎲 SELECCIONA DADOS":"🎲 LANZAR "+selected.filter(Boolean).length+" DADO"+(selected.filter(Boolean).length===1?"":"S");
 setVisible("realHand",priv&&!first&&!rolling);if(priv&&!first&&!rolling)$("realHand").textContent="Tu jugada real: "+hands[rankOf(state.values)].detail;
 setVisible("declaration",priv&&!first&&!rolling);
 if(priv&&!first&&!rolling)renderChoices();else{$("realHand").textContent="";$("claimHint").textContent="";$("claimType").innerHTML="";$("claimChoice").innerHTML="";$("choiceDice").innerHTML="";}
 if(!interactive)$("visibilityRow").innerHTML="";
 setVisible("roundResult",result);if(result)$("roundResult").textContent=state.result||"";
 setVisible("nextRound",state.phase==="result");
 $("playersButton").disabled=rolling;$("resetButton").disabled=rolling;
 $("history").innerHTML=state.history.length?state.history.map(t=>"<div>"+esc(t)+"</div>").join(""):"Aún no se ha anunciado ninguna jugada.";
 renderSoundToggle();winnerBanner();scheduleBot();
}
function renderChoices(){
 const min=state.claim?state.claim.rank+1:0,actual=rankOf(state.values);
 if(claimRank===null||claimRank<min||claimRank>maxRank)claimRank=Math.max(min,actual);
 const type=hands[claimRank].type;
 $("claimType").innerHTML=handTypes.map((name,i)=>hands.some((h,r)=>h.type===i&&r>=min)?'<option value="'+i+'" '+(i===type?"selected":"")+'>'+name+'</option>':"").join("");
 $("claimChoice").innerHTML=hands.map((h,r)=>r>=min&&h.type===type?'<option value="'+r+'" '+(r===claimRank?"selected":"")+'>'+esc(h.detail)+'</option>':"").join("");
 $("choiceDice").innerHTML=handMini(claimRank);
 $("claimHint").textContent=claimRank>actual?"🎭 Estás anunciando un farol.":claimRank<actual?"Estás anunciando menos de lo que tienes.":"Tu anuncio coincide con la tirada real.";
 $("passButton").disabled=pendingVisibility.filter(Boolean).length<2||rolling;
}
$("claimType").addEventListener("change",()=>{const t=Number($("claimType").value);claimRank=hands.findIndex((h,r)=>h.type===t&&r>(state.claim?.rank??-1));renderChoices();});
$("claimChoice").addEventListener("change",()=>{claimRank=Number($("claimChoice").value);renderChoices();});
function peek(){if(setupOpen||state.phase!=="play"||bot(activePlayer())||rolling)return;privateView=true;render();}
function toggleDie(i){if(!privateView||rolling||state.used[i]||!state.values[i])return;selected[i]=!selected[i];if(!selected[i])pendingVisibility[i]=state.visible[i];playSound(selected[i]?"hold":"release");render();}
function toggleVisibility(i){
 if(!privateView||rolling||(!selected[i]&&state.visible[i]))return;
 if(pendingVisibility[i]&&pendingVisibility.filter(Boolean).length<=2){$("diceHelp").textContent="Deben quedar al menos dos dados visibles.";return;}
 pendingVisibility[i]=!pendingVisibility[i];if(!selected[i])state.visible[i]=pendingVisibility[i];save();render();
}
async function doRoll(indices,visibility){
 if(rolling||setupOpen||state.phase!=="play"||!indices.length||indices.some(i=>state.used[i])||visibility.filter(Boolean).length<2)return false;
 const token=epoch;rolling=true;selected=state.values.map((_,i)=>indices.includes(i));render();
 const audio=playDiceSound(indices.length);
 await Promise.all([audio,new Promise(r=>setTimeout(r,diceSoundEnabled?180:350))]);
 if(token!==epoch)return false;
 rollDiceValues(state.values,indices);
 state.used=state.used.map((u,i)=>u||indices.includes(i));state.visible=visibility.slice();pendingVisibility=state.visible.slice();selected=Array(5).fill(false);rolling=false;claimRank=null;
 save();render();return true;
}
function humanRoll(){if(!privateView||bot(activePlayer())||rolling)return;doRoll(selected.flatMap((v,i)=>v?[i]:[]),pendingVisibility.slice());}
function pass(rank){
 if(rolling||state.phase!=="play"||state.values.some(v=>!v)||!Number.isInteger(rank)||rank<0||rank>maxRank||rank<=(state.claim?.rank??-1)||state.visible.filter(Boolean).length<2)return false;
 state.claim={rank,by:state.active};addHistory(activePlayer().name+": "+hands[rank].detail);state.active=nextAlive(state.active);state.phase="decision";
 resetLocal();save();render();return true;
}
function humanPass(){if(!privateView||bot(activePlayer())||rolling)return;if(pendingVisibility.some((v,i)=>v!==state.visible[i])){$("diceHelp").textContent="Lanza los dados con cambios de visibilidad o deselecciónalos.";return;}pass(claimRank);}
function acceptClaim(fromBot=false){
 if(state.phase!=="decision"||rolling||bot(activePlayer())!==fromBot)return;
 if(state.claim.rank===maxRank){resolveClaim(false);return;}
 addHistory(activePlayer().name+" se lo cree.");state.phase="play";state.used=Array(5).fill(false);resetLocal();save();render();
}
function challengeClaim(fromBot=false){if(state.phase!=="decision"||rolling||bot(activePlayer())!==fromBot)return;resolveClaim(true);}
function resolveClaim(doubt){
 const declared=state.claim.rank,actual=rankOf(state.values),liar=actual<declared,by=state.claim.by,challenger=state.active,loser=doubt&&liar?by:challenger;
 if(doubt){const p=state.players[by];if(liar)p.bluffs++;else p.truth++;}
 state.players[loser].penalty++;
 const reason=doubt?(liar?state.players[by].name+" iba de farol.":"La declaración de "+state.players[by].name+" era válida."):state.players[challenger].name+" aceptó el repóker de ases.";
 state.result=reason+"\nSe anunció: "+hands[declared].detail+"\nTirada real: "+hands[actual].detail+"\n"+state.players[loser].name+" recibe la letra "+letters[state.players[loser].penalty-1]+(state.players[loser].penalty>=state.limit?" · ELIMINADO":"")+".";
 addHistory(reason+" "+state.players[loser].name+" recibe una falta.");state.resultLoser=loser;state.phase="result";state.active=loser;resetLocal();
 if(remaining()===1){state.winner=state.players.findIndex(p=>p.penalty<state.limit);state.phase="finished";}
 save();render();if(state.winner!==null){celebrateMatch([state.players[state.winner]],state.players[state.winner].penalty);winnerBanner();}
}
function advanceRound(){
 if(state.phase!=="result"||rolling)return;
 state.active=nextAlive(state.resultLoser);state.round++;state.phase="play";state.values=Array(5).fill(null);state.visible=[true,true,false,false,false];state.used=Array(5).fill(false);state.claim=null;state.result=null;resetLocal();save();render();
}
// CPU: la decisión de desafío recibe sólo los dados públicos, nunca la mano real.
function challengeProbability(rank,publicDice,style,observed){
 const possible=possibleRanks(publicDice),valid=possible.filter(r=>r>=rank).length,p=valid/possible.length;
 if(!valid)return 1;if(valid===possible.length)return 0;
 const prior=(observed.bluffs+1)/(observed.truth+observed.bluffs+3);
 const confidence=style==="easy"?.76:style==="normal"?.64:.52;
 return Math.min(.98,Math.max(.03,(1-p)*(confidence+prior*.45)));
}
function chooseMask(values,floor,style){
 const actual=rankOf(values);if(actual===maxRank)return [];
 let best=[],bestScore=-Infinity;
 for(let mask=0;mask<32;mask++){
  const idx=values.flatMap((_,i)=>mask&(1<<i)?[i]:[]),c=values.slice();let wins=0,sum=0,total=0;
  function recurse(j){if(j===idx.length){const r=rankOf(c);wins+=r>floor?1:0;sum+=r/maxRank;total++;return;}for(const f of faces){c[idx[j]]=f;recurse(j+1);}}
  recurse(0);const score=wins/total*(style==="easy"?1.5:3)+sum/total*.5-idx.length*.008+(style==="easy"?Math.random()*.18:0);
  if(score>bestScore){bestScore=score;best=idx;}
 }
 return best;
}
function botDeclare(style){
 const floor=state.claim?.rank??-1,actual=rankOf(state.values),possible=Array.from(new Set(possibleRanks(state.values.map((v,i)=>state.visible[i]?v:null)))).filter(r=>r>floor).sort((a,b)=>a-b);
 const truth=possible.filter(r=>r<=actual),lies=possible.filter(r=>r>actual);
 const bluffChance=style==="easy"?.08:style==="normal"?.22:.42;
 if(truth.length&&(!lies.length||Math.random()>bluffChance)){
  // Una mano menor sigue siendo válida y reduce la probabilidad de desafío.
  return Math.random()<.30?truth[0]:actual;
 }
 if(lies.length){const nearby=lies.slice(0,style==="hard"?Math.min(5,lies.length):1);return nearby[Math.floor(Math.random()*nearby.length)];}
 return truth.length?truth[truth.length-1]:Math.min(maxRank,floor+1);
}
function scheduleBot(){
 if(setupOpen||rolling||botTimer||!state||state.phase==="finished")return;
 // La revelación de cada ronda puede leerse siempre; el usuario elige cuándo seguir.
 if(state.phase==="result")return;if(!bot(activePlayer()))return;
 const token=epoch;botTimer=setTimeout(async()=>{
  botTimer=null;if(token!==epoch||setupOpen||!bot(activePlayer()))return;
  const style=activePlayer().control;
  if(state.phase==="decision"){
   const publicDice=state.values.map((v,i)=>state.visible[i]?v:null),q=challengeProbability(state.claim.rank,publicDice,style,state.players[state.claim.by]);
   if(state.claim.rank===maxRank||Math.random()<q)challengeClaim(true);else acceptClaim(true);return;
  }
  if(state.phase!=="play")return;
  if(state.values.some(v=>!v)||!state.used.some(Boolean)){
   const idx=state.values.some(v=>!v)?[0,1,2,3,4]:chooseMask(state.values,state.claim?.rank??-1,style);
   if(idx.length){
    // Elegir los dados públicos antes de conocer la nueva tirada.
    const vis=state.visible.map((v,i)=>v&&!idx.includes(i)),order=[0,1,2,3,4].sort((a,b)=>Number(idx.includes(a))-Number(idx.includes(b)));
    for(const i of order)if(vis.filter(Boolean).length<2)vis[i]=true;
    await doRoll(idx,vis);if(token!==epoch)return;
    // doRoll ya programa el siguiente paso de la CPU, sin volver a tirar.
    return;
   }
  }
  pass(botDeclare(style));
 },state.phase==="decision"?800:650);
}
function load(){
 try{
  const s=JSON.parse(localStorage.getItem(storageKey));
  if(!s||!Array.isArray(s.players)||s.players.length<2||s.players.length>6||![3,5,9].includes(s.limit)||!s.players.every(p=>controlLabels[p.control]&&Number.isInteger(p.penalty)&&p.penalty>=0&&p.penalty<=s.limit)||!s.players.some(p=>!bot(p))||!Number.isInteger(s.active)||!s.players[s.active]||!["play","decision","result","finished"].includes(s.phase)||!Array.isArray(s.values)||s.values.length!==5||!s.values.every(v=>v===null||faces.includes(v))||!Array.isArray(s.visible)||s.visible.length!==5||s.visible.filter(Boolean).length<2||!Array.isArray(s.used)||s.used.length!==5||!Array.isArray(s.history))return false;
  if(s.claim&&(!hands[s.claim.rank]||!s.players[s.claim.by]))return false;
  if(s.phase==="decision"&&!s.claim)return false;
  if(s.phase==="finished"&&!s.players[s.winner])return false;
  state=s;showGame();return true;
 }catch(e){return false;}
}
if(!load())prefill();
