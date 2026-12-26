import { MORPHOLOGY_PRESETS, createArthropodAnatomy, compileAppendageChains, resizeAnatomyBody, setAnatomyDimension, addAnatomyFork } from "./anatomy.js";

const esc=s=>String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));

export function mountMorphologyEditor({onApply=()=>{}}={}) {
  let anatomy=createArthropodAnatomy("grasshopper"),selectedSegment=0;
  const root=document.createElement("section");root.id="rpg-morphology-editor";root.setAttribute("aria-label","Arthropod morphology editor");
  root.innerHTML=`
    <header><div><small>CREATURE WORKSHOP</small><strong>Arthropod Morphology</strong></div><button data-close aria-label="Close morphology editor">×</button></header>
    <div class="morph-layout">
      <div class="morph-preview"><canvas width="720" height="420" aria-label="Live creature anatomy preview"></canvas><div class="morph-preview-foot">SIDE PROFILE · ARTICULATED ANATOMY</div></div>
      <div class="morph-controls">
        <label>Body plan<select data-species>${Object.entries(MORPHOLOGY_PRESETS).map(([id,p])=>`<option value="${id}">${esc(p.label)}</option>`).join("")}</select></label>
        <div class="morph-group"><b>Body geometry</b>
          <label>Body segments <output data-out="segments">6</output><input data-path="segments" type="range" min="2" max="24" step="1" value="6"></label>
          <label>Body width <output data-out="width">1.00</output><input data-path="width" type="range" min=".35" max="2.2" step=".05" value="1"></label>
          <label>Segment length <output data-out="length">1.00</output><input data-path="length" type="range" min=".4" max="2.2" step=".05" value="1"></label>
          <label>Selected segment<select data-segment></select></label>
          <label>Selected length <output data-out="segmentLength">1.00</output><input data-path="selected.length" data-out="segmentLength" type="range" min=".1" max="3" step=".05" value="1"></label>
          <label>Selected width <output data-out="segmentWidth">1.00</output><input data-path="selected.width" data-out="segmentWidth" type="range" min=".1" max="3" step=".05" value="1"></label>
          <label>Selected height <output data-out="segmentHeight">1.00</output><input data-path="selected.height" data-out="segmentHeight" type="range" min=".1" max="3" step=".05" value="1"></label>
          <label>Selected angle <output data-out="segmentAngle">0</output><input data-path="selected.angle" data-out="segmentAngle" type="range" min="-3.14" max="3.14" step=".05" value="0"></label>
          <label>Segment offset X <output data-out="offsetX">0</output><input data-path="selected.offset.x" data-out="offsetX" type="range" min="-2" max="2" step=".05" value="0"></label>
          <label>Segment offset Y <output data-out="offsetY">0</output><input data-path="selected.offset.y" data-out="offsetY" type="range" min="-2" max="2" step=".05" value="0"></label>
        </div>
        <div class="morph-group"><b>Head and sensory organs</b>
          <label>Antenna length <output data-out="antennaLength">1.30</output><input data-path="head.antennaLength" type="range" min="0" max="4" step=".1" value="1.3"></label>
          <label>Eye count <output data-out="eyes">2</output><input data-path="head.eyes" type="range" min="0" max="12" step="1" value="2"></label>
          <label>Eye scale <output data-out="eyeScale">1.00</output><input data-path="head.eyeScale" type="range" min=".2" max="2.5" step=".05" value="1"></label>
          <label>Antenna count <output data-out="antennae">2</output><input data-path="head.antennae" type="range" min="0" max="6" step="1" value="2"></label>
          <label>Mandible count <output data-out="mandibles">2</output><input data-path="head.mandibles" type="range" min="0" max="4" step="1" value="2"></label>
          <label>Mandible size <output data-out="jawScale">.80</output><input data-path="head.jawScale" type="range" min=".2" max="2.5" step=".05" value=".8"></label>
        </div>
        <div class="morph-group"><b>Limbs and extensions</b>
          <label>Leg joints <output data-out="joints">3</output><input data-path="legs.joints" type="range" min="1" max="8" step="1" value="3"></label>
          <label>Wing pairs <output data-out="wingPairs">2</output><input data-path="wings.pairs" type="range" min="0" max="4" step="1" value="2"></label>
          <label>Appendage joints <output data-out="appendageJoints">3</output><input data-path="appendageJoints" type="range" min="1" max="8" step="1" value="3"></label>
          <label>Leg span <output data-out="span">1.55</output><input data-path="legs.span" type="range" min=".4" max="3.5" step=".05" value="1.55"></label>
          <label>Wing spread <output data-out="wingSpread">1.15</output><input data-path="wings.spread" type="range" min="0" max="2.5" step=".05" value="1.15"></label>
          <label>Stinger segments <output data-out="stingerSegments">0</output><input data-path="stinger.segments" type="range" min="0" max="10" step="1" value="0"></label>
        </div>
        <div class="morph-actions"><button data-add-segment>+ Body segment</button><button data-add-fork>+ Fork / branch</button><button data-save>Save template</button><button data-apply>Apply to player</button></div>
        <small data-status>Changes update the anatomical preview immediately.</small>
      </div>
    </div>`;
  const style=document.createElement("style");style.textContent=`
    #rpg-morphology-editor{position:fixed;z-index:120;inset:5vh 3vw;display:none;overflow:auto;border:1px solid #55766d;border-radius:18px;background:rgba(7,18,22,.98);color:#e8fff5;box-shadow:0 24px 90px #000d;font:13px/1.4 system-ui}
    #rpg-morphology-editor.open{display:block}#rpg-morphology-editor header{position:sticky;top:0;z-index:2;display:flex;justify-content:space-between;align-items:center;padding:14px 18px;background:#10252a;border-bottom:1px solid #34564d}
    #rpg-morphology-editor header small{display:block;color:#82d9b5;font-size:9px;letter-spacing:.18em;font-weight:900}#rpg-morphology-editor header strong{font-size:17px}
    #rpg-morphology-editor button,#rpg-morphology-editor select{background:#17352f;color:#eafff5;border:1px solid #527d6c;border-radius:9px;padding:9px 11px;font-weight:750}
    #rpg-morphology-editor header button{font-size:23px;padding:3px 11px}
    #rpg-morphology-editor .morph-layout{display:grid;grid-template-columns:minmax(0,1.2fr) minmax(280px,.8fr);gap:16px;padding:16px}
    #rpg-morphology-editor .morph-preview{position:sticky;top:76px;align-self:start;background:radial-gradient(ellipse at center,#183a36,#091316 72%);border:1px solid #34564d;border-radius:13px;overflow:hidden}
    #rpg-morphology-editor canvas{display:block;width:100%;height:auto}#rpg-morphology-editor .morph-preview-foot{padding:8px 12px;color:#8fcbb0;font-size:9px;letter-spacing:.15em}
    #rpg-morphology-editor .morph-controls{display:grid;gap:12px}#rpg-morphology-editor label{display:grid;grid-template-columns:1fr auto;gap:5px;color:#cce8db;font-size:11px}
    #rpg-morphology-editor label select,#rpg-morphology-editor label input{grid-column:1/-1;width:100%}#rpg-morphology-editor output{color:#91e6bc;font-variant-numeric:tabular-nums}
    #rpg-morphology-editor .morph-group{display:grid;gap:9px;padding:12px;border:1px solid #2b5146;border-radius:12px;background:#0c201f}
    #rpg-morphology-editor .morph-group b{color:#9ce8c3;font-size:11px;letter-spacing:.08em;text-transform:uppercase}
    #rpg-morphology-editor .morph-actions{display:grid;grid-template-columns:1fr 1fr;gap:8px}#rpg-morphology-editor [data-apply]{background:#235c45;border-color:#6bd6a0}
    #rpg-morphology-editor [data-status]{color:#9ebcaf}
    @media(max-width:760px){#rpg-morphology-editor{inset:2vh 2vw;border-radius:12px}#rpg-morphology-editor .morph-layout{grid-template-columns:1fr;padding:10px}#rpg-morphology-editor .morph-preview{position:relative;top:auto}#rpg-morphology-editor canvas{max-height:30vh}}
  `;document.head.appendChild(style);document.body.appendChild(root);
  const canvas=root.querySelector("canvas"),ctx=canvas.getContext("2d"),status=root.querySelector("[data-status]");
  const setStatus=t=>status.textContent=t;
  function render(){
    const w=canvas.width,h=canvas.height;ctx.clearRect(0,0,w,h);ctx.save();ctx.translate(300,210);
    const segs=anatomy.body.segments,scale=24;let x=0;
    ctx.strokeStyle="#8dcab1";ctx.fillStyle="#416d61";ctx.lineWidth=3;
    for(let i=segs.length-1;i>=0;i--){const s=segs[i],rx=s.width*scale*(anatomy._width||1),ry=s.height*scale;ctx.beginPath();ctx.ellipse(x+(s.offset?.x||0)*scale,(s.offset?.y||0)*scale,rx,ry,s.angle||0,0,Math.PI*2);ctx.fill();ctx.stroke();x+=s.length*scale*.9}
    const headX=x+16,head=anatomy.head;
    ctx.fillStyle="#638d7a";ctx.beginPath();ctx.ellipse(headX,0,head.scale*22,head.scale*19,0,0,Math.PI*2);ctx.fill();ctx.stroke();
    ctx.fillStyle="#f4d58a";for(let i=0;i<head.eyes;i++){const side=i%2?1:-1,row=Math.floor(i/2);ctx.beginPath();ctx.arc(headX+side*12,-side*4-row*5,Math.max(2,head.eyeScale*4),0,Math.PI*2);ctx.fill()}
    ctx.strokeStyle="#b6dfc9";ctx.lineWidth=3;
    for(let i=0;i<head.antennae;i++){const side=i%2?1:-1;ctx.beginPath();ctx.moveTo(headX+side*8,-12);ctx.quadraticCurveTo(headX+side*24,-head.antennaLength*18-14,headX+side*42,-head.antennaLength*28-8);ctx.stroke()}
    ctx.strokeStyle="#d8c18a";ctx.lineWidth=4;for(let i=0;i<head.mandibles;i++){const side=i%2?1:-1;ctx.beginPath();ctx.moveTo(headX+side*9,10);ctx.lineTo(headX+side*(18+head.jawScale*9),18+head.jawScale*8);ctx.stroke()}
    const pairs=anatomy.legs.pairs,joints=anatomy.legs.joints,span=anatomy.legs.span*18;
    for(let i=0;i<pairs;i++){const bx=segs.length*scale*.9-i*scale*1.3-10;for(const side of [-1,1]){let px=bx,py=side*10;ctx.strokeStyle="#8eb7a0";ctx.lineWidth=4;for(let j=0;j<joints;j++){const ang=side*(Math.PI/2+(j%2?-.45:.32));const nx=px+Math.cos(ang)*span*(j===0?1:.78),ny=py+Math.sin(ang)*span*(j===0?1:.78);ctx.beginPath();ctx.moveTo(px,py);ctx.lineTo(nx,ny);ctx.stroke();px=nx;py=ny}}}
    if(anatomy.wings){ctx.fillStyle="rgba(139,199,179,.28)";ctx.strokeStyle="#a8d8c0";for(let i=0;i<anatomy.wings.pairs;i++)for(const side of [-1,1]){ctx.beginPath();ctx.ellipse(headX-50-i*24,side*(24+i*7),42*anatomy.wings.spread,13,side*.35,0,Math.PI*2);ctx.fill();ctx.stroke()}}
    const chains=compileAppendageChains(anatomy);for(const chain of chains){ctx.strokeStyle=chain.kind==="tail"?"#e6b66e":"#b4d9a7";ctx.lineWidth=7;ctx.beginPath();chain.points.forEach((p,i)=>{const px=headX+p.x*scale,py=p.y*scale+(chain.side||0)*12;i?ctx.lineTo(px,py):ctx.moveTo(px,py)});ctx.stroke()}
    if(anatomy.stinger){ctx.fillStyle="#f3c36f";ctx.beginPath();ctx.moveTo(headX+8,0);ctx.lineTo(headX+42,-anatomy.stinger.segments*4);ctx.lineTo(headX+34,8);ctx.fill()}
    for(const fork of anatomy.forks){ctx.strokeStyle="#f1ca85";ctx.lineWidth=5;ctx.beginPath();ctx.moveTo(headX,0);ctx.lineTo(headX+fork.joints*9,fork.side*18);ctx.stroke()}
    ctx.restore();
  }
  function setPath(path,value){if(path.startsWith("selected.")){const key=path.slice(9),parts=key.split(".");let target=anatomy.body.segments[selectedSegment];for(const part of parts.slice(0,-1)){target[part] ||= {};target=target[part]}target[parts.at(-1)]=Number(value);return}if(path==="appendageJoints"){for(const a of anatomy.appendages||[])a.joints=Array.from({length:Number(value)},(_,i)=>({length:.9-i*.1,angle:(a.side||1)*(i%2?.4:-.3)}));return}if(path==="segments"){anatomy=resizeAnatomyBody(anatomy,value);return}if(path==="width"){anatomy._width=Number(value);return}if(path==="length"){anatomy.body.segments.forEach(s=>s.length=Number(value));return}if(path==="stinger.segments"){anatomy.stinger=value>0?{segments:Number(value),scale:1}:null;return}if(path==="wings.spread"){if(!anatomy.wings)anatomy.wings={pairs:2,spread:1,folded:true};anatomy.wings.spread=Number(value);return}if(path==="wings.pairs"){if(!anatomy.wings)anatomy.wings={pairs:0,spread:1,folded:true};anatomy.wings.pairs=Number(value);return}anatomy=setAnatomyDimension(anatomy,path,value)}
  function sync(){const segmentSelect=root.querySelector("[data-segment]");segmentSelect.innerHTML=anatomy.body.segments.map((s,i)=>`<option value="${i}">${i+1} · ${s.id}</option>`).join("");segmentSelect.value=String(Math.min(selectedSegment,anatomy.body.segments.length-1));selectedSegment=Number(segmentSelect.value);root.querySelectorAll("[data-path]").forEach(input=>{const path=input.dataset.path;let v;if(path.startsWith("selected.")){const key=path.slice(9),parts=key.split(".");v=parts.reduce((o,k)=>o?.[k],anatomy.body.segments[selectedSegment])}else if(path==="appendageJoints")v=anatomy.appendages?.[0]?.joints?.length||3;else if(path==="segments")v=anatomy.body.segments.length;else if(path==="width")v=anatomy._width??1;else if(path==="length")v=anatomy.body.segments[0].length;else if(path==="stinger.segments")v=anatomy.stinger?.segments||0;else if(path==="wings.spread")v=anatomy.wings?.spread||0;else if(path==="wings.pairs")v=anatomy.wings?.pairs||0;else{const parts=path.split(".");v=parts.reduce((o,k)=>o?.[k],anatomy)}if(v!==undefined){input.value=v;const out=root.querySelector(`[data-out="${input.dataset.out||path.split(".").at(-1)}"]`);if(out)out.textContent=Number(v).toFixed(2).replace(/\.00$/,"")}});render()}
  root.querySelector("[data-species]").addEventListener("change",e=>{anatomy=createArthropodAnatomy(e.target.value);selectedSegment=0;sync();setStatus("Loaded "+anatomy.label+" anatomical preset.")});
  root.querySelector("[data-segment]").addEventListener("change",e=>{selectedSegment=Number(e.target.value);sync()});
  root.querySelectorAll("[data-path]").forEach(input=>input.addEventListener("input",()=>{setPath(input.dataset.path,input.value);sync()}));
  root.querySelector("[data-add-segment]").addEventListener("click",()=>{anatomy=resizeAnatomyBody(anatomy,anatomy.body.segments.length+1);selectedSegment=anatomy.body.segments.length-1;sync()});
  root.querySelector("[data-add-fork]").addEventListener("click",()=>{anatomy=addAnatomyFork(anatomy,{id:"custom-fork-"+(anatomy.forks.length+1),parent:"head",kind:"branch",side:anatomy.forks.length%2?1:-1,joints:3});sync();setStatus("Added a branch point. It is retained in the saved anatomy graph.")});
  root.querySelector("[data-save]").addEventListener("click",()=>{const saved=JSON.parse(localStorage.getItem("centi-morphology-templates")||"[]");saved.push({name:anatomy.label+" custom "+(saved.length+1),anatomy});localStorage.setItem("centi-morphology-templates",JSON.stringify(saved));setStatus("Template saved locally ("+saved.length+" total).")});
  root.querySelector("[data-apply]").addEventListener("click",()=>{onApply(JSON.parse(JSON.stringify(anatomy)));setStatus("Anatomy applied to the selected player profile.")});
  root.querySelector("[data-close]").addEventListener("click",()=>root.classList.remove("open"));
  sync();
  return {root,open:()=>root.classList.add("open"),getAnatomy:()=>JSON.parse(JSON.stringify(anatomy))};
}
