// El 5000: reglas propias; usa el mismo motor de dados, sonido y aspecto que Póker.
const storageKey="pokerDados5000",goal=5000,minBank=300;
const controlLabels={human:"Humano",easy:"CPU · Fácil",normal:"CPU · Normal",hard:"CPU · Difícil"};
const labels={A:"Ases",K:"Reyes",Q:"Q",J:"J","9":"Rojos","8":"Negros"};
const triple={A:1000,K:500,Q:400,J:300,"9":200};
let players=[],active=0,turn=freshTurn(),winner=null;
let editing=false,nameDraft=[],controlDraft=[],rollInProgress=false;
let botRun=null,botEpoch=0,botMessage="";
const $=id=>document.getElementById(id);
const botPause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
function freshTurn(){return {values:Array(5).fill(null),held:Array(5).fill(false),penalty:Array(5).fill(false),points:0,rolls:0,doubles:0,busted:false,lastDelta:0,lastItems:[],lost:0,bustPenalty:0};}
function escapeHTML(s){return String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
function controlOf(p){return p&&["easy","normal","hard"].includes(p.control)?p.control:"human";}
function isBot(p=players[active]){return !!p&&controlOf(p)!=="human";}
function gameVisible(){return !editing&&!$("game").classList.contains("hidden");}
function signed(n){return n>0?"+"+n:n<0?"−"+Math.abs(n):"0";}
function format(n){return n.toLocaleString("es-ES");}
function groupPoints(face,n){
 if(n<1)return 0;
 if(face==="8")return n===3?-1000:n===4?-2000:n===5?-5000:0;
 if(n>=3)return triple[face]*(n-2);
 return face==="A"?n*100:face==="K"?n*50:0;
}
// Puntuar exclusivamente los dados de la tirada NUEVA, no los ya retenidos.
function score5000(values){
 const groups=[],indices=[],negative=[];
 for(const face of faces){
  const found=[];values.forEach((v,i)=>{if(v===face)found.push(i);});
  const points=groupPoints(face,found.length);
  if(!points)continue;
  groups.push({face,count:found.length,points});
  indices.push(...found);
  if(points<0)negative.push(...found);
 }
 return {points:groups.reduce((sum,g)=>sum+g.points,0),indices,negative,groups,bust:indices.length===0};
}
function save(){try{localStorage.setItem(storageKey,JSON.stringify({players,active,turn,winner}));}catch(e){console.warn("No se pudo guardar El 5000",e);}}
function load(){
 try{
  const data=JSON.parse(localStorage.getItem(storageKey));
  if(!data||!Array.isArray(data.players)||data.players.length<2||data.players.length>6)return false;
  players=data.players.map(p=>({name:String(p.name||"Jugador"),control:controlOf(p),score:Number.isSafeInteger(p.score)?p.score:0}));
  if(!players.some(p=>!isBot(p)))players[0].control="human";
  active=Math.max(0,Math.min(Number.isInteger(data.active)?data.active:0,players.length-1));
  winner=Number.isInteger(data.winner)&&players[data.winner]?.score>=goal?data.winner:null;
  const t=data.turn;
  if(t&&Array.isArray(t.values)&&t.values.length===5&&t.values.every(v=>v===null||faces.includes(v))&&Array.isArray(t.held)&&t.held.length===5&&Number.isSafeInteger(t.points)&&Number.isSafeInteger(t.rolls)&&t.rolls>=0){
   turn={...freshTurn(),...t,held:t.held.map(Boolean),penalty:Array.isArray(t.penalty)&&t.penalty.length===5?t.penalty.map(Boolean):Array(5).fill(false)};
  }
  closeSetup();render();return true;
 }catch(e){return false;}
}
function prefillFromPoker(){
 try{
  const p=JSON.parse(localStorage.getItem("pokerDadosCasino"))?.players;
  if(Array.isArray(p)&&p.length>=2&&p.length<=6){
   $("playerCount").value=p.length;nameDraft=p.map(x=>String(x.name||""));controlDraft=p.map(controlOf);
  }
 }catch(e){}
}
function rememberFields(){
 $("nameFields").querySelectorAll("input").forEach((el,i)=>nameDraft[i]=el.value);
 $("nameFields").querySelectorAll("select").forEach((el,i)=>controlDraft[i]=el.value);
}
function makeNameFields(){
 const count=Number($("playerCount").value);
 $("nameFields").innerHTML=Array.from({length:count},(_,i)=>{
  const name=nameDraft[i]??players[i]?.name??"";
  const control=controlDraft[i]??controlOf(players[i]);
  const options=Object.entries(controlLabels).map(([v,label])=>`<option value="${v}" ${v===control?"selected":""}>${label}</option>`).join("");
  return `<div class="player-control"><div><label for="name${i}">Jugador ${i+1}</label><input id="name${i}" maxlength="20" placeholder="Nombre" value="${escapeHTML(name)}"></div><div><label for="control${i}">Control</label><select id="control${i}" aria-label="Control del jugador ${i+1}">${options}</select></div></div>`;
 }).join("");
}
$("playerCount").addEventListener("change",()=>{rememberFields();makeNameFields();});
function collectSettings(){
 const count=Number($("playerCount").value);
 if(!Number.isInteger(count)||count<2||count>6)return null;
 const result=Array.from({length:count},(_,i)=>{
  const control=$("control"+i).value;
  return {name:$("name"+i).value.trim()||(control==="human"?"Jugador ":"CPU ")+(i+1),control};
 });
 if(!result.some(p=>p.control==="human")){alert("Debe haber al menos un jugador humano.");return null;}
 return result;
}
function closeSetup(){
 editing=false;nameDraft=[];controlDraft=[];
 $("setup").classList.add("hidden");$("game").classList.remove("hidden");
 $("startButton").textContent="COMENZAR PARTIDA";$("startButton").onclick=startGame;
 $("cancelPlayersButton").classList.add("hidden");
}
function startGame(){
 const config=collectSettings();if(!config)return;
 stopBot();players=config.map(p=>({...p,score:0}));active=0;winner=null;turn=freshTurn();
 closeSetup();save();render();
}
function editPlayers(){
 if(rollInProgress)return;
 if(!confirm("¿Quieres modificar los jugadores de El 5000?"))return;
 stopBot();editing=true;nameDraft=players.map(p=>p.name);controlDraft=players.map(controlOf);
 $("playerCount").value=players.length;makeNameFields();
 $("game").classList.add("hidden");$("setup").classList.remove("hidden");
 $("startButton").textContent="GUARDAR JUGADORES";$("startButton").onclick=updatePlayers;
 $("cancelPlayersButton").classList.remove("hidden");
}
function cancelEditPlayers(){if(!editing)return;closeSetup();render();}
function updatePlayers(){
 if(!editing)return;const config=collectSettings();if(!config)return;
 if(config.length<players.length&&!confirm("Se quitarán los siguientes jugadores y sus puntos: "+players.slice(config.length).map(p=>p.name).join(", ")+". ¿Continuar?"))return;
 const prev=active,next=Math.min(active,config.length-1);
 const resets=next!==prev||isBot(players[prev])!==(config[next].control!=="human");
 if(resets&&turn.rolls>0&&!confirm("Se reinicia el turno actual, sin perder los puntos ya anotados. ¿Continuar?"))return;
 players=config.map((p,i)=>({...p,score:players[i]?.score??0}));active=next;
 if(resets)turn=freshTurn();
 if(winner!==null&&winner>=players.length)winner=null;
 closeSetup();save();render();
}
function newGame(){
 if(rollInProgress)return;
 if(!confirm("¿Empezar una nueva partida de El 5000? Se borrarán sus puntuaciones."))return;
 stopBot();players.forEach(p=>p.score=0);active=0;winner=null;turn=freshTurn();save();render();
}
function canBank(){return !turn.busted&&turn.points>=minBank&&winner===null;}
function freeCount(){const free=turn.held.filter(v=>!v).length;return free||5;}
function render(){
 if(!players.length)return;
 const p=players[active],bot=isBot(),blocked=rollInProgress||bot||winner!==null;
 $("playerTabs").innerHTML=players.map((x,i)=>`<button class="player-tab ${i===active?"active":""}" disabled>${isBot(x)?"🤖 ":""}${escapeHTML(x.name)}</button>`).join("");
 $("currentName").textContent=p.name+(bot?" · 🤖 "+controlLabels[controlOf(p)]:"");
 $("currentScore").textContent=format(p.score);$("currentScore").classList.toggle("negative",p.score<0);
 $("turnPoints").textContent=format(turn.points);$("turnPoints").classList.toggle("negative",turn.points<0);
 $("potentialScore").textContent=format(p.score+turn.points);$("potentialScore").classList.toggle("negative",p.score+turn.points<0);
 $("diceGame").dataset.bot=String(bot);
 $("diceGame").setAttribute("aria-busy",String(rollInProgress));
 $("diceRow").innerHTML=turn.values.map((v,i)=>renderSharedDie(v,i,{held:turn.held[i],penalty:turn.penalty[i],rolling:rollInProgress&&!turn.held[i],disabled:true})).join("");
 $("rollCount").textContent=`Tirada ${turn.rolls+(rollInProgress?1:0)} · sin límite`+(rollInProgress?" · lanzando…":"");
 const last=$("lastRoll");last.classList.toggle("negative",turn.lastDelta<0||turn.bustPenalty<0);last.classList.toggle("bust",turn.busted);
 last.innerHTML=turn.busted?`<strong>¡TIRADA SIN PUNTOS!</strong>${turn.bustPenalty<0?`Se descuentan ${format(-turn.bustPenalty)} puntos de tu marcador (saldo neto: ${signed(turn.bustPenalty)}).`:turn.lost>0?`Pierdes los ${format(turn.lost)} puntos acumulados del turno.`:"No se suman puntos."}`:turn.lastItems.length?`<strong>Última tirada: ${signed(turn.lastDelta)} puntos</strong>`+turn.lastItems.map(g=>`${g.count} ${labels[g.face]}: ${signed(g.points)}`).join(" · "):"Pulsa lanzar para empezar.";
 const hot=turn.rolls>0&&!turn.busted&&turn.held.every(Boolean);
 $("doubleInfo").textContent=hot?"¡Puedes doblarte! Vuelve a lanzar los cinco dados.":turn.doubles?`DOBLADO × ${turn.doubles} · Acumulas ${format(turn.points)} puntos.`:"";
 $("doubleInfo").classList.toggle("hidden",!$("doubleInfo").textContent);
 $("botMessage").textContent=bot?botMessage:"";$("botMessage").classList.toggle("hidden",!$("botMessage").textContent);
 $("turnNote").textContent=winner!==null?"Partida terminada.":turn.busted?"Se acaba el turno.":rollInProgress?"Espera a que termine el sonido.":canBank()?(p.score+turn.points>=goal?"¡Puedes plantarte y ganar!":"Puedes plantarte o arriesgar otra tirada."):"Necesitas al menos 300 puntos acumulados para plantarte.";
 $("rollButton").disabled=blocked;
 $("rollButton").textContent=rollInProgress?"🎲 LANZANDO…":winner!==null?"PARTIDA TERMINADA":bot?"🤖 TURNO DE LA MÁQUINA":turn.busted?"SIGUIENTE JUGADOR":hot?"🎲 DOBLARSE · LANZAR CINCO":turn.rolls===0?"🎲 LANZAR LOS CINCO DADOS":`🎲 LANZAR ${freeCount()} DADO${freeCount()===1?"":"S"}`;
 $("plantButton").disabled=blocked||!canBank();
 $("plantButton").textContent=canBank()?("PLANTARSE · +"+format(turn.points)+" PUNTOS"):"PLANTARSE (MÍN. 300 PUNTOS)";
 $("winBanner").textContent=winner!==null?`🏆 ¡${players[winner].name} gana con ${format(players[winner].score)} puntos!`:"";
 $("winBanner").classList.toggle("hidden",winner===null);
 $("ranking").innerHTML=players.map((x,i)=>({...x,index:i})).sort((a,b)=>b.score-a.score).map((x,i)=>`<div class="ranking-row ${x.index===active?"ranking-active":""}"><span>${i+1}. ${escapeHTML(x.name)}${isBot(x)?`<small class="bot-ranking">🤖 ${controlLabels[controlOf(x)]}</small>`:""}</span><b>${format(x.score)} puntos</b></div>`).join("");
 document.querySelectorAll(".actions button").forEach(b=>b.disabled=rollInProgress);
 ensureBotTurn();
}
function handleRoll(){if(turn.busted){nextTurn();return;}void doDiceRoll();}
async function doDiceRoll(fromBot=false){
 if(rollInProgress||turn.busted||winner!==null||isBot()!==fromBot)return;
 if(turn.held.every(Boolean)){turn.doubles++;turn.held.fill(false);turn.penalty.fill(false);}
 const indices=turn.held.flatMap((v,i)=>!v?[i]:[]);
 rollInProgress=true;render();
 try{await playDiceSound(indices.length);}catch(e){}
 finally{
  rollDiceValues(turn.values,indices);
  const result=score5000(indices.map(i=>turn.values[i]));
  turn.rolls++;turn.lastDelta=result.points;turn.lastItems=result.groups;
  if(result.bust){
   turn.lost=turn.points;turn.bustPenalty=Math.min(0,turn.points);
   players[active].score+=turn.bustPenalty;
   turn.points=0;turn.busted=true;
  }
  else{
   turn.points+=result.points;
   for(const i of result.indices)turn.held[indices[i]]=true;
   for(const i of result.negative)turn.penalty[indices[i]]=true;
   playSound("hold");
  }
  rollInProgress=false;save();render();
 }
}
function nextTurn(fromBot=false){
 if(rollInProgress||winner!==null||isBot()!==fromBot||!turn.busted)return;
 advance();
}
function advance(){active=(active+1)%players.length;turn=freshTurn();botMessage="";save();render();}
function bankTurn(fromBot=false){
 if(rollInProgress||isBot()!==fromBot||!canBank())return;
 players[active].score+=turn.points;
 if(players[active].score>=goal){winner=active;turn=freshTurn();botMessage="";save();render();return;}
 advance();
}
// Bots: el azar es común a ambos juegos; el nivel sólo afecta a cuándo arriesgar.
let diceOutcomes=null;
function outcomeDistributions(){
 if(diceOutcomes)return diceOutcomes;
 diceOutcomes=Array.from({length:6},()=>[]);
 for(let n=1;n<=5;n++){
  const map=new Map(),values=[];
  function enumerate(){
   if(values.length===n){
    const r=score5000(values),key=r.bust?"bust":r.points+":"+r.indices.length;
    const old=map.get(key);
    if(old)old.count++;else map.set(key,{bust:r.bust,delta:r.points,free:n-r.indices.length||5,count:1});
    return;
   }
   for(const face of faces){values.push(face);enumerate();values.pop();}
  }
  enumerate();
  diceOutcomes[n]=Array.from(map.values()).map(o=>({...o,p:o.count/Math.pow(6,n)}));
 }
 return diceOutcomes;
}
function hardBotRoll(points,free,needed){
 const outcomes=outcomeDistributions(),memo=new Map();
 function stopValue(p){return p>=minBank?(p>=needed?needed+1500:p):0;}
 function best(p,n,depth){
  if(p>=minBank&&p>=needed)return stopValue(p);
  const key=p+":"+n+":"+depth;
  if(memo.has(key))return memo.get(key);
  const stop=stopValue(p);
  if(depth===0)return p>=minBank?stop:Math.min(0,p);
  const roll=outcomes[n].reduce((s,o)=>s+o.p*(o.bust?Math.min(0,p):best(p+o.delta,o.free,depth-1)),0);
  const val=p>=minBank?Math.max(stop,roll):roll;memo.set(key,val);return val;
 }
 const roll=outcomes[free].reduce((s,o)=>s+o.p*(o.bust?Math.min(0,points):best(points+o.delta,o.free,3)),0);
 return roll>stopValue(points)+5;
}
function botShouldBank(level){
 if(!canBank())return false;
 const needed=goal-players[active].score;
 if(turn.points>=needed)return true;
 const n=freeCount();
 if(level==="easy")return n<=2||turn.points>=500||Math.random()<.70;
 if(level==="normal")return !(n>=4&&turn.points<850||n===3&&turn.points<500);
 return !hardBotRoll(turn.points,n,needed);
}
function stopBot(){botEpoch++;botRun=null;botMessage="";}
function botValid(run){return botRun===run&&run.epoch===botEpoch&&run.player===active&&isBot()&&winner===null&&gameVisible();}
function ensureBotTurn(){
 if(botRun||rollInProgress||!isBot()||winner!==null||!gameVisible())return;
 const run={epoch:botEpoch,player:active};botRun=run;void playBotTurn(run);
}
async function playBotTurn(run){
 let failed=false;
 try{
  while(botValid(run)){
   await botPause(650);
   if(!botValid(run))return;
   const p=players[active];
   if(turn.busted){botMessage=p.name+(turn.bustPenalty<0?" pierde "+format(-turn.bustPenalty)+" puntos de su marcador.":" pierde el acumulado de su turno.");render();await botPause(1000);if(botValid(run))nextTurn(true);return;}
   if(botShouldBank(controlOf(p))){botMessage=p.name+" se planta con "+format(turn.points)+" puntos.";render();await botPause(1000);if(botValid(run))bankTurn(true);return;}
   botMessage=p.name+(turn.held.every(Boolean)?" se dobla y lanza los cinco dados.":" lanza "+freeCount()+" dado"+(freeCount()===1?"":"s")+".");render();
   await doDiceRoll(true);
  }
 }catch(e){failed=true;botMessage="No se pudo completar el turno CPU. Puedes editar jugadores o iniciar otra partida.";render();console.error(e);}
 finally{if(botRun===run){botRun=null;if(!failed)ensureBotTurn();}}
}
$("scoreTable").innerHTML=faces.map(f=>`<tr><td class="symbol"><span class="mini-die">${faceContent(f)}</span><small style="font-size:12px">${labels[f]}</small></td>${[1,2,3,4,5].map(n=>`<td style="color:${groupPoints(f,n)<0?"#ffb4a9":"inherit"}">${groupPoints(f,n)?signed(groupPoints(f,n)):"–"}</td>`).join("")}</tr>`).join("");
if(!load()){prefillFromPoker();makeNameFields();}
