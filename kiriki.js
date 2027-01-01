// Kiriki de Vicente: dos dados, cinco faltas, igualar vale. Kiriki real = falta automática al siguiente.
const storageKey="pokerDadosKiriki",limit=5,topRank=18;
const controls={human:"Humano",easy:"CPU · Prudente",normal:"CPU · Equilibrado",hard:"CPU · Farolero"};
const figureNames={A:"As",K:"K",Q:"Q",J:"J","9":"Rojo","8":"Negro"};
const $=id=>document.getElementById(id);
const esc=s=>String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const bot=p=>p&&p.control!=="human";
const faceValue=f=>6-faces.indexOf(f);
function rankOf(values){
 const [a,b]=values.map(faceValue);
 if((a===1&&b===2)||(a===2&&b===1))return topRank;
 if(a===b)return 11+a;
 return a+b; // 11 (K + as) es el ladrillo.
}
const ranks={};
for(let i=4;i<=10;i++)ranks[i]={name:String(i),example:[]};
ranks[11]={name:"Ladrillo (11)",example:["K","A"]};
for(let i=1;i<=6;i++){const f=faces[6-i];ranks[11+i]={name:"Pareja de "+({A:"ases",K:"reyes",Q:"Q",J:"J","9":"rojos","8":"negros"}[f]),example:[f,f]};}
ranks[topRank]={name:"¡¡KIRIKI!!",example:["8","9"]};
const distribution=Object.fromEntries(Object.keys(ranks).map(k=>[k,0]));
for(const a of faces)for(const b of faces){const r=rankOf([a,b]);distribution[r]++;if(!ranks[r].example.length)ranks[r].example=[a,b];}
const mini=vs=>vs.map(v=>'<span class="mini-die">'+faceContent(v)+'</span>').join("");
$("rankTable").querySelector("tbody").innerHTML=Object.entries(ranks).map(([_,x])=>'<tr><td>'+esc(x.name)+'</td><td><div class="claim-dice">'+mini(x.example)+'</div></td></tr>').join("");
let state=null,setupOpen=true,privateView=false,rolling=false,botTimer=null,epoch=0,drafts=[],setupReturn=false,claimRank=null;
function save(){try{localStorage.setItem(storageKey,JSON.stringify(state));}catch(e){console.warn("No se pudo guardar Kiriki",e);}}
function freshState(players){return {players:players.map(p=>({name:p.name,control:p.control,penalty:0,truth:0,bluffs:0})),active:0,round:1,phase:"roll",values:[null,null],claim:null,result:null,resultLoser:null,winner:null,history:[]};}
function activePlayer(){return state.players[state.active];}
function remaining(){return state.players.filter(p=>p.penalty<limit).length;}
function nextAlive(index){for(let k=1;k<=state.players.length;k++){const i=(index+k)%state.players.length;if(state.players[i].penalty<limit)return i;}return index;}
function addHistory(s){state.history.unshift(s);state.history=state.history.slice(0,20);}
function resetLocal(){privateView=false;claimRank=null;}
function stopWork(){epoch++;clearTimeout(botTimer);botTimer=null;stopDiceSound();rolling=false;}
function showGame(){setupOpen=false;$("setup").classList.add("hidden");$("game").classList.remove("hidden");resetLocal();render();}
function rememberFields(){if(!$("nameFields").children.length)return;drafts=Array.from($("nameFields").children,(_,i)=>({name:$("name"+i).value,control:$("control"+i).value}));}
function makeFields(){
 const n=Number($("playerCount").value);$("nameFields").innerHTML=Array.from({length:n},(_,i)=>{
 const p=drafts[i]||{name:"",control:i?"normal":"human"};
 return '<div class="player-control"><div><label for="name'+i+'">Jugador '+(i+1)+'</label><input id="name'+i+'" maxlength="20" placeholder="Nombre" value="'+esc(p.name)+'"></div><div><label for="control'+i+'">Control</label><select id="control'+i+'">'+Object.entries(controls).map(([v,l])=>'<option value="'+v+'" '+(v===p.control?"selected":"")+'>'+l+'</option>').join("")+'</select></div></div>';
 }).join("");
}
$("playerCount").addEventListener("change",()=>{const old=drafts.slice();rememberFields();for(let i=drafts.length;i<old.length;i++)drafts[i]=old[i];makeFields();});
function prefill(){
 try{const a=JSON.parse(localStorage.getItem("pokerDadosMentiroso"))?.players||JSON.parse(localStorage.getItem("pokerDadosCasino"))?.players;if(Array.isArray(a)&&a.length>=2&&a.length<=6){drafts=a.map(p=>({name:String(p.name||""),control:controls[p.control]?p.control:"human"}));$("playerCount").value=String(a.length);}}catch(e){}
 makeFields();
}
function startGame(){
 rememberFields();const n=Number($("playerCount").value),p=drafts.slice(0,n).map((x,i)=>({name:x.name.trim()||(x.control==="human"?"Jugador ":"CPU ")+(i+1),control:x.control}));
 if(!p.some(x=>x.control==="human")){alert("Debe haber al menos un jugador humano.");return;}
 stopWork();stopFinale();state=freshState(p);setupReturn=false;save();showGame();
}
function newGame(){
 if(rolling||!confirm("¿Cambiar jugadores? Al comenzar se reiniciará solo la partida de Kiriki."))return;
 stopWork();stopFinale();setupOpen=true;setupReturn=true;drafts=state.players.map(p=>({name:p.name,control:p.control}));$("playerCount").value=String(drafts.length);makeFields();
 $("game").classList.add("hidden");$("setup").classList.remove("hidden");$("cancelSetup").classList.remove("hidden");
}
function cancelSetup(){if(setupReturn){setupReturn=false;showGame();}}
function resetGame(){if(rolling||!confirm("¿Reiniciar la partida de Kiriki?"))return;stopWork();stopFinale();state=freshState(state.players);save();showGame();}
function visible(id,yes){$(id).classList.toggle("hidden",!yes);}
function winnerBanner(){
 if(state.winner===null){visible("winBanner",false);return;}
 const p=state.players[state.winner];renderMatchResult([p],p.penalty);$("winBanner").textContent=bot(p)?"🤖 Gana "+p.name+". ¡Otra vez será!":"🏆 ¡"+p.name+" gana! Último superviviente";
}
function render(){
 if(setupOpen||!state)return;
 const p=activePlayer(),human=!bot(p),roll=state.phase==="roll",declare=state.phase==="declare",decision=state.phase==="decision",result=state.phase==="result"||state.phase==="finished",priv=(roll||declare)&&human&&privateView;
 $("playerTabs").innerHTML=state.players.map((x,i)=>'<div class="person '+(i===state.active?"active ":"")+(x.penalty>=limit?"out":"")+'"><b>'+esc(x.name)+(bot(x)?" 🤖":"")+'</b><div class="kiriki-cells" aria-label="'+x.penalty+' faltas de cinco">'+Array.from({length:limit},(_,k)=>'<span class="'+(k<x.penalty?"lost":"")+'">'+(k<x.penalty?"×":"")+'</span>').join("")+'</div><small>'+(x.penalty>=limit?"ELIMINADO":x.penalty+" / 5 faltas"+(bot(x)?" · "+controls[x.control].replace("CPU · ",""):""))+'</small></div>').join("");
 $("roundNumber").textContent="RONDA "+state.round+" · "+remaining()+" EN JUEGO";
 $("currentName").textContent=state.winner!==null?state.players[state.winner].name:p.name+(human?"":" 🤖");
 $("phaseText").textContent=rolling?"Lanzando dados…":state.phase==="finished"?"Partida terminada":result?"Ronda resuelta":decision?"¿Verdad o mentira?":human?(priv?(roll?"Tu turno: lanza ambos dados":"Tu turno: decide qué anunciar"):"Turno privado: entrega el teléfono a "+p.name):"La máquina está pensando…";
 visible("claimPanel",!!state.claim);
 if(state.claim){$("claimBy").textContent=state.players[state.claim.by].name+" ANUNCIÓ";$("claimText").textContent=ranks[state.claim.rank].name;$("claimDice").innerHTML="";if(state.claim.rank>=11)$("claimDice").innerHTML=mini(ranks[state.claim.rank].example);}
 $("cup").classList.toggle("shaking",rolling);
 $("cupText").textContent=result?"Cubilete abierto":priv&&declare&&!rolling?"Solo tú ves la tirada real":"Los dos dados están ocultos";
 $("diceRow").innerHTML=state.values.map((v,i)=>{
  const show=v&&(result||(priv&&declare&&!rolling));
  return '<button type="button" class="die-button '+(!show?"covered ":"")+(rolling?"rolling":"")+'" disabled aria-label="Dado '+(i+1)+(show?", "+figureNames[v]:", oculto")+'"><span class="die-cube"><span class="die-face die-front">'+(show?faceContent(v):"♠")+'</span></span><span class="die-status">'+(show?"":"OCULTO")+'</span></button>';
 }).join("");
 $("diceHelp").textContent=result?"La tirada queda a la vista.":decision?"El anuncio es público; los dados reales siguen ocultos.":!priv?(human?"Pulsa cuando tengas el teléfono y nadie más pueda ver tu turno.":"No puedes ver los dados privados de la CPU."):roll?"Lanza los dos dados a la vez.":"Anuncia la jugada recibida o una superior. Puedes decir la verdad o marcarte un farol.";
 visible("decision",decision&&human);
 visible("peekButton",(roll||declare)&&human&&!priv&&!rolling);
 $("peekButton").textContent=declare?"🔐 VER MIS DADOS":"🔐 ES MI TURNO";
 visible("rollButton",priv&&roll);$("rollButton").disabled=rolling;
 $("rollButton").textContent=rolling?"🎲 LANZANDO…":"🎲 LANZAR LOS DOS DADOS";
 visible("realHand",priv&&declare&&!rolling);
 if(priv&&declare&&!rolling)$("realHand").textContent="Tu jugada real: "+ranks[rankOf(state.values)].name;
 visible("declaration",priv&&declare&&!rolling);
 if(priv&&declare&&!rolling)renderChoices();else{$("realHand").textContent="";$("claimHint").textContent="";$("claimChoice").innerHTML="";$("choiceDice").innerHTML="";}
 visible("roundResult",result);if(result){$("roundResult").textContent=state.result?.text||"";$("roundResult").classList.toggle("kiriki-highlight",state.result?.kiriki===true);}
 visible("nextRound",state.phase==="result");
 $("playersButton").disabled=rolling;$("resetButton").disabled=rolling;
 $("history").innerHTML=state.history.length?state.history.map(t=>"<div>"+esc(t)+"</div>").join(""):"Aún no se ha anunciado ninguna jugada.";
 renderSoundToggle();winnerBanner();scheduleBot();
}
function renderChoices(){
 const floor=state.claim?.rank??4,actual=rankOf(state.values);
 if(claimRank===null||claimRank<floor||claimRank>=topRank)claimRank=Math.max(floor,actual);
 $("claimChoice").innerHTML=Object.entries(ranks).map(([r,h])=>Number(r)>=floor&&Number(r)<topRank?'<option value="'+r+'" '+(Number(r)===claimRank?"selected":"")+'>'+esc(h.name)+'</option>':"").join("");
 $("choiceDice").innerHTML="";
 if(claimRank>=11)$("choiceDice").innerHTML=mini(ranks[claimRank].example);
 $("claimHint").textContent=claimRank>actual?"🎭 Estás anunciando un farol.":claimRank<actual?"Anuncias menos de lo que tienes.":"Tu anuncio coincide con la tirada real.";
}
$("claimChoice").addEventListener("change",()=>{claimRank=Number($("claimChoice").value);renderChoices();});
function peek(){if(setupOpen||!["roll","declare"].includes(state.phase)||bot(activePlayer())||rolling)return;privateView=true;render();}
async function doRoll(){
 if(rolling||setupOpen||state.phase!=="roll")return false;
 const token=epoch;rolling=true;render();
 await Promise.all([playDiceSound(2),new Promise(r=>setTimeout(r,diceSoundEnabled?180:350))]);
 if(token!==epoch)return false;
 rollDiceValues(state.values,[0,1]);rolling=false;claimRank=null;
 if(rankOf(state.values)===topRank){
  // Sin elección ni farol: se muestran los dos dados y se penaliza al siguiente activo.
  const next=nextAlive(state.active),origin=state.active;state.claim={rank:topRank,by:origin};
  finishRound(next,activePlayer().name+" ha sacado KIRIKI (rojo + negro).",true);return true;
 }
 state.phase="declare";save();render();return true;
}
function humanRoll(){if(!privateView||bot(activePlayer())||rolling)return;doRoll();}
function pass(rank){
 if(rolling||state.phase!=="declare"||state.values.some(v=>!v)||!Number.isInteger(rank)||rank<4||rank>=topRank||rank<(state.claim?.rank??4))return false;
 state.claim={rank,by:state.active};addHistory(activePlayer().name+": "+ranks[rank].name);
 state.active=nextAlive(state.active);state.phase="decision";resetLocal();save();render();return true;
}
function humanPass(){if(privateView&&!bot(activePlayer())&&!rolling)pass(claimRank);}
function acceptClaim(fromBot=false){
 if(state.phase!=="decision"||rolling||bot(activePlayer())!==fromBot)return;
 addHistory(activePlayer().name+" se lo cree.");state.phase="roll";state.values=[null,null];resetLocal();save();render();
}
function challengeClaim(fromBot=false){
 if(state.phase!=="decision"||rolling||bot(activePlayer())!==fromBot)return;
 const actual=rankOf(state.values),declared=state.claim.rank,liar=actual<declared,by=state.claim.by;
 const claimant=state.players[by];if(liar)claimant.bluffs++;else claimant.truth++;
 finishRound(liar?by:state.active,liar?claimant.name+" iba de farol.":"La declaración de "+claimant.name+" era válida.",false);
}
function finishRound(loser,reason,kiriki){
 const declared=state.claim.rank,actual=rankOf(state.values),p=state.players[loser];p.penalty++;
 state.result={kiriki,text:reason+"\nSe anunció: "+ranks[declared].name+" · Tirada real: "+ranks[actual].name+"\n"+p.name+" recibe una falta ("+p.penalty+"/5)"+(p.penalty>=limit?" · ELIMINADO":"")+"."};
 addHistory(reason+" "+p.name+" recibe una falta.");state.resultLoser=loser;state.active=loser;state.phase="result";resetLocal();
 if(remaining()===1){state.winner=state.players.findIndex(x=>x.penalty<limit);state.phase="finished";}
 save();render();
 if(state.winner!==null){celebrateMatch([state.players[state.winner]],state.players[state.winner].penalty);winnerBanner();}
}
function advanceRound(){
 if(state.phase!=="result"||rolling)return;
 const loser=state.resultLoser;state.active=state.players[loser].penalty<limit?loser:nextAlive(loser);state.round++;state.phase="roll";state.values=[null,null];state.claim=null;state.result=null;resetLocal();save();render();
}
// El bot decide si desafiar usando exclusivamente anuncio, distribución de 36 tiradas e historial público.
function challengeProbability(rank,style,observed){
 const possible=Object.entries(distribution).filter(([r])=>Number(r)<topRank);
 const total=possible.reduce((a,[_,n])=>a+n,0),valid=possible.filter(([r])=>Number(r)>=rank).reduce((a,[_,n])=>a+n,0);
 const prior=(observed.bluffs+1)/(observed.truth+observed.bluffs+3),p=valid/total;
 if(p===1)return 0; // 4 o mayor siempre es cierto si no ha salido Kiriki.
 return Math.min(.95,Math.max(.03,(1-p)*(style==="easy"?.58:style==="normal"?.72:.85)+prior*.18));
}
function botDeclare(style){
 const floor=state.claim?.rank??4,actual=rankOf(state.values),min=Math.max(floor,4),bluffChance=style==="easy"?.06:style==="normal"?.2:.38;
 if(actual>=min&&Math.random()>bluffChance){return Math.random()<.30?min:actual;}
 // Mantener las apuestas creíbles: igualar es legal, el Kiriki no se finge.
 if(actual<min)return min;
 return Math.min(topRank-1,Math.max(min,actual+1+(style==="hard"&&Math.random()<.25?1:0)));
}
function scheduleBot(){
 if(setupOpen||rolling||botTimer||!state||["finished","result"].includes(state.phase)||!bot(activePlayer()))return;
 const token=epoch;botTimer=setTimeout(()=>{
  botTimer=null;if(token!==epoch||setupOpen||!bot(activePlayer()))return;
  const style=activePlayer().control;
  if(state.phase==="decision"){
   const q=challengeProbability(state.claim.rank,style,state.players[state.claim.by]);
   if(Math.random()<q)challengeClaim(true);else acceptClaim(true);return;
  }
  if(state.phase==="roll"){doRoll();return;}
  if(state.phase==="declare")pass(botDeclare(style));
 },state.phase==="decision"?800:650);
}
function load(){
 try{
  const s=JSON.parse(localStorage.getItem(storageKey));
  if(!s||!Array.isArray(s.players)||s.players.length<2||s.players.length>6||!s.players.every(p=>controls[p.control]&&Number.isInteger(p.penalty)&&p.penalty>=0&&p.penalty<=limit)||!s.players.some(p=>!bot(p))||!Number.isInteger(s.active)||!s.players[s.active]||!["roll","declare","decision","result","finished"].includes(s.phase)||!Array.isArray(s.values)||s.values.length!==2||!s.values.every(v=>v===null||faces.includes(v))||!Array.isArray(s.history))return false;
  if(s.claim&&(!ranks[s.claim.rank]||!s.players[s.claim.by]))return false;
  if(["decision","result","finished"].includes(s.phase)&&(!s.claim||s.values.some(v=>!v)))return false;
  if(s.phase==="declare"&&(s.values.some(v=>!v)||rankOf(s.values)===topRank))return false;
  if(s.phase==="roll"&&s.values.some(v=>v!==null))return false;
  if(s.phase==="finished"&&!s.players[s.winner])return false;
  state=s;showGame();return true;
 }catch(e){return false;}
}
if(!load())prefill();
