// Motor compartido de dados para Casino Edition. Los modos controlan sus reglas.
const faces=["A","K","Q","J","9","8"];
function rollDiceValues(values,indices){
 for(const i of indices)values[i]=faces[Math.floor(Math.random()*faces.length)];
 return values;
}
// Geometría vectorial propia basada en los dados clásicos de cubilete:
 // As (punto grande), K roja, Q y J negras, ocho puntos rojos y siete negros.
 // Los identificadores internos ("9"/"8") se conservan para partidas guardadas.
function faceContent(value){
 const red=value==="A"||value==="K"||value==="9";
 let marks="";
 if(value==="A"){
  marks='<circle class="engraving" cx="50" cy="50" r="17"/>';
 }else if(value==="9"||value==="8"){
  const rows=value==="9"?[[24,50,76],[37,63],[24,50,76]]:[[24,50,76],[50],[24,50,76]];
  marks=rows.flatMap((xs,row)=>xs.map(x=>`<circle class="engraving" cx="${x}" cy="${24+26*row}" r="8.7"/>`)).join("");
 }else if(value==="K"){
  marks='<path class="letter" d="M29 24V76 M21 24H38 M21 76H39 M70 24L30 53 M47 41L72 76 M62 24H78 M64 76H80"/>';
 }else if(value==="Q"){
  marks='<path class="letter" d="M50 22C29 22 23 32 23 49V56C23 72 33 78 49 78C65 78 77 69 77 52V46C77 30 67 22 50 22Z M51 63L77 83"/>';
 }else if(value==="J"){
  marks='<path class="letter" d="M45 23H75 M64 23V59C64 74 55 79 44 79C32 79 24 72 24 62"/>';
 }
 return `<svg class="die-mark ${red?"red":"black"}" viewBox="0 0 100 100" aria-hidden="true" focusable="false">${marks}</svg>`;
}
function renderSharedDie(value,index,options={}){
 const shown=value||"A",held=!!options.held,penalty=!!options.penalty;
 const marker=held?(penalty?"RESTA":"RESERVADO"):"";
 const action=options.action?` onclick="${options.action}"`:"";
 const disabled=options.disabled?" disabled":"";
 return `<button type="button" class="die-button ${held?"held":""} ${options.rolling?"rolling":""} ${penalty?"penalty":""}"${disabled}${action} aria-label="Dado ${index+1}, resultado ${shown}, ${held?"reservado":"libre"}" aria-pressed="${held}"><span class="die-cube"><span class="die-face die-front">${faceContent(shown)}</span></span><span class="die-status" aria-hidden="true">${marker}</span></button>`;
}
// Sonidos de objetos grabados en la realidad y editados para el juego.
// CC0: Oldome (cubilete y dados, incl. tapete de fieltro):
// https://freesound.org/people/Oldome/sounds/854514/
// https://freesound.org/people/Oldome/sounds/854515/
// https://freesound.org/people/Oldome/sounds/854516/
// FOSSarts (soft button click 2): https://freesound.org/people/FOSSarts/sounds/750587/
// CC0: jessepash (ovación) https://freesound.org/people/jessepash/sounds/139972/
// Nox_Sound (awww) https://freesound.org/people/Nox_Sound/sounds/752706/
// ShangusBurger / Shane Vincent (suspiro) https://freesound.org/people/ShangusBurger/sounds/764106/
// Los audios locales se incluyen en la caché offline del service worker.
const soundPreferenceKey="pokerDadosCasinoSound";
let diceSoundEnabled=true;
try{diceSoundEnabled=localStorage.getItem(soundPreferenceKey)!=="off";}catch(e){}
const AudioContextClass=window.AudioContext||window.webkitAudioContext;
const soundFiles=["roll-one","roll-few","roll-many","roll-many-alt","button","hold","release","win","lose"];
const audioBytes=new Map(),audioBuffers=new Map();
let diceAudioContext=null,masterGain=null;
let rollSource=null,uiSource=null;
let soundEpoch=0,rollSerial=0,uiSerial=0,alternateRoll=false;
let finishPendingRollSound=null;
function renderSoundToggle(){
 const button=document.getElementById("soundToggle");
 button.textContent=diceSoundEnabled?"🔊 SONIDO ACTIVADO":"🔇 SONIDO DESACTIVADO";
 button.setAttribute("aria-pressed",String(diceSoundEnabled));
 if(!AudioContextClass){
  button.disabled=true;button.textContent="SONIDO NO DISPONIBLE";
  button.setAttribute("aria-pressed","false");
 }
}
function fetchSound(name){
 if(!audioBytes.has(name)){
  const request=fetch("./audio/"+name+".mp3").then(response=>{
   if(!response.ok)throw Error("Audio no disponible");
   return response.arrayBuffer();
  }).catch(error=>{audioBytes.delete(name);throw error;});
  audioBytes.set(name,request);
 }
 return audioBytes.get(name);
}
function decodeSound(name,context){
 if(!audioBuffers.has(name)){
  const request=fetchSound(name).then(bytes=>context.decodeAudioData(bytes.slice(0)))
   .catch(error=>{audioBuffers.delete(name);throw error;});
  audioBuffers.set(name,request);
 }
 return audioBuffers.get(name);
}
function stopSource(source){
 if(!source)return;
 try{source.stop();}catch(e){}
 try{source.disconnect();}catch(e){}
}
function stopDiceSound(){
 soundEpoch++;rollSerial++;uiSerial++;
 stopSource(rollSource);stopSource(uiSource);
 rollSource=null;uiSource=null;
 if(finishPendingRollSound)finishPendingRollSound();
}
function toggleDiceSound(){
 diceSoundEnabled=!diceSoundEnabled;
 try{localStorage.setItem(soundPreferenceKey,diceSoundEnabled?"on":"off");}catch(e){}
 if(!diceSoundEnabled){stopDiceSound();finaleSoundActive=false;}
 else playSound("button");
 renderSoundToggle();
}
function playSound(name,isRoll=false){
 if(name!=="win"&&name!=="lose"&&!isRoll)finaleSoundActive=false;
 if(!diceSoundEnabled||!AudioContextClass)return Promise.resolve();
 const epoch=soundEpoch,serial=isRoll?++rollSerial:++uiSerial;
 if(isRoll){
  stopSource(rollSource);rollSource=null;
  if(finishPendingRollSound)finishPendingRollSound();
 }else{stopSource(uiSource);uiSource=null;}
 return new Promise(resolve=>{
  let finished=false,timer=null,source=null;
  const finish=()=>{
   if(finished)return;
   finished=true;clearTimeout(timer);
   if(finishPendingRollSound===finish)finishPendingRollSound=null;
   resolve();
  };
  if(isRoll){
   finishPendingRollSound=finish;
   // Si falla la carga o el permiso de audio, el turno nunca se bloquea.
   timer=setTimeout(()=>{stopSource(source);if(rollSource===source)rollSource=null;finish();},4000);
  }
  try{
   if(!diceAudioContext){
    diceAudioContext=new AudioContextClass();
    masterGain=diceAudioContext.createGain();
    masterGain.gain.value=.88;
    masterGain.connect(diceAudioContext.destination);
   }
   const context=diceAudioContext;
   // El contexto se inicia directamente desde una pulsación, también en Android.
   const ready=context.state==="running"?Promise.resolve():context.resume();
   Promise.all([ready,decodeSound(name,context)]).then(([,buffer])=>{
    if(finished||!diceSoundEnabled||epoch!==soundEpoch||serial!==(isRoll?rollSerial:uiSerial)||context.state!=="running"){
     finish();return;
    }
    source=context.createBufferSource();
    source.buffer=buffer;source.connect(masterGain);
    if(isRoll)rollSource=source;else uiSource=source;
    source.onended=()=>{
     source.disconnect();
     if(rollSource===source)rollSource=null;
     if(uiSource===source)uiSource=null;
     finish();
    };
    source.start();
    if(isRoll){
     // La finalización normal es onended, no una espera fija. Este límite
     // solo evita quedar atrapado si Chrome interrumpe el contexto de audio.
     clearTimeout(timer);
     timer=setTimeout(()=>{stopSource(source);if(rollSource===source)rollSource=null;finish();},Math.ceil(buffer.duration*1000)+1200);
    }
   }).catch(()=>finish());
  }catch(e){finish();}
 });
}
function playDiceSound(count){
 if(count<1)return Promise.resolve();
 let name=count===1?"roll-one":count<=3?"roll-few":"roll-many";
 if(count>=4){alternateRoll=!alternateRoll;if(!alternateRoll)name="roll-many-alt";}
 return playSound(name,true);
}
// El sonido del cubilete y de las retenciones se activa en su lógica propia.
// Los demás botones comparten un clic corto, sin duplicar efectos.
document.addEventListener("click",event=>{
 const button=event.target.closest?.("button");
 if(!button||button.disabled||button.id==="rollButton"||button.id==="soundToggle"||button.classList.contains("die-button"))return;
 playSound("button");
},true);
// Final de partida común a los dos modos. Nunca se reproduce al restaurar una partida.
let fireworksCanvas=null,fireworksFrame=0;
function stopFinale(){
 if(fireworksFrame)cancelAnimationFrame(fireworksFrame);
 fireworksFrame=0;
 if(fireworksCanvas)fireworksCanvas.remove();
 fireworksCanvas=null;
 // Un sonido final usa el canal UI; cancelar sólo si es el que está sonando.
 if(finaleSoundActive){uiSerial++;stopSource(uiSource);uiSource=null;finaleSoundActive=false;}
}
let finaleSoundActive=false;
function renderMatchResult(winners,points){
 const banner=document.getElementById("winBanner");
 if(!banner)return;
 if(!winners.length){banner.classList.add("hidden");banner.textContent="";return;}
 const humanVictory=winners.some(p=>!["easy","normal","hard"].includes(p.control));
 banner.classList.toggle("defeat-banner",!humanVictory);
 banner.classList.remove("hidden");
 const names=winners.map(p=>p.name).join(" y ");
 const result=points.toLocaleString("es-ES")+" puntos";
 banner.textContent=winners.length>1
  ?(humanVictory?"🏆 ¡Empate! ":"🤖 Empate de la máquina: ")+names+" · "+result
  :(humanVictory?"🏆 ¡"+names+" gana! ":"🤖 Gana "+names+". ¡Otra vez será! ")+result;
}
function celebrateMatch(winners,points){
 if(!winners.length)return;
 stopFinale();
 renderMatchResult(winners,points);
 const humanVictory=winners.some(p=>!["easy","normal","hard"].includes(p.control));
 const reduced=window.matchMedia("(prefers-reduced-motion: reduce)").matches;
 document.getElementById("winBanner")?.scrollIntoView({block:"center",behavior:reduced?"auto":"smooth"});
 if(diceSoundEnabled){
  finaleSoundActive=true;
  const sound=playSound(humanVictory?"win":"lose");
  const token=uiSerial;
  sound.finally(()=>{if(uiSerial===token)finaleSoundActive=false;});
 }
 if(humanVictory&&!reduced)startFireworks();
}
function startFireworks(){
 // Pirotecnia de partículas, sin destellos a pantalla completa ni bloqueo táctil.
 const canvas=document.createElement("canvas");
 canvas.className="fireworks-canvas";canvas.setAttribute("aria-hidden","true");
 document.body.appendChild(canvas);fireworksCanvas=canvas;
 const ctx=canvas.getContext("2d");
 if(!ctx){canvas.remove();fireworksCanvas=null;return;}
 const w=window.innerWidth,h=window.innerHeight,dpr=Math.min(2,window.devicePixelRatio||1);
 canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);ctx.scale(dpr,dpr);
 const colors=["#ffdb68","#ffebae","#ff6f80","#80edff","#89e9a1","#d7a1ff"];
 const points=[];let seed=1234567;
 const rand=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
 const bursts=Array.from({length:10},(_,i)=>({t:200+i*510,x:w*(.16+rand()*.68),y:h*(.14+rand()*.42),color:colors[i%colors.length],fired:false}));
 const start=performance.now();let last=start;
 function frame(now){
  if(fireworksCanvas!==canvas)return;
  const elapsed=now-start,dt=Math.min(.034,(now-last)/1000);last=now;
  ctx.clearRect(0,0,w,h);
  for(const fire of bursts){
   if(elapsed<fire.t||fire.fired)continue;
   fire.fired=true;
   const speed=Math.min(w,h)*.42;
   for(let j=0;j<56;j++){
    const a=2*Math.PI*j/56+rand()*.09,v=speed*(.35+rand()*.70);
    points.push({x:fire.x,y:fire.y,vx:Math.cos(a)*v,vy:Math.sin(a)*v,life:1.15+rand()*.65,max:1.8,color:fire.color,size:1.25+rand()*1.5});
   }
  }
  for(let i=points.length-1;i>=0;i--){
   const p=points[i];p.life-=dt;
   if(p.life<=0){points.splice(i,1);continue;}
   p.vy+=82*dt;p.vx*=Math.pow(.68,dt);p.vy*=Math.pow(.68,dt);
   const ox=p.x,oy=p.y;p.x+=p.vx*dt;p.y+=p.vy*dt;
   ctx.globalAlpha=Math.min(1,p.life/.8);ctx.strokeStyle=p.color;ctx.lineWidth=p.size;ctx.lineCap="round";
   ctx.beginPath();ctx.moveTo(p.x,p.y);ctx.lineTo(ox-p.vx*.028,oy-p.vy*.028);ctx.stroke();
   ctx.fillStyle="#fff";ctx.globalAlpha*=.85;ctx.beginPath();ctx.arc(p.x,p.y,p.size*.48,0,Math.PI*2);ctx.fill();
  }
  ctx.globalAlpha=1;
  if(elapsed<6800)fireworksFrame=requestAnimationFrame(frame);
  else{canvas.remove();fireworksCanvas=null;fireworksFrame=0;}
 }
 fireworksFrame=requestAnimationFrame(frame);
}

renderSoundToggle();
if(AudioContextClass){for(const name of soundFiles)fetchSound(name).catch(()=>{});}

