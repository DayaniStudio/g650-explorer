import * as THREE from 'three';
import {GLTFLoader} from './assets/GLTFLoader.js';
import {HDRLoader} from './assets/HDRLoader.js';
import {OrbitControls} from './assets/OrbitControls.js';
import {mergeGeometries} from './assets/BufferGeometryUtils.js';
import {EffectComposer} from './assets/addons/postprocessing/EffectComposer.js';
import {RenderPass} from './assets/addons/postprocessing/RenderPass.js';
import {SSAOPass} from './assets/addons/postprocessing/SSAOPass.js';
import {OutputPass} from './assets/addons/postprocessing/OutputPass.js';
const $=id=>document.getElementById(id),canvas=$('scene'),reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
const scene=new THREE.Scene();scene.background=new THREE.Color('#d0dce5');
const renderer=new THREE.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'});renderer.setPixelRatio(Math.min(devicePixelRatio,1.75));renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=.95;
const camera=new THREE.PerspectiveCamera(33,1,.06,650);camera.position.set(-33,14,35);
const controls=new OrbitControls(camera,canvas);controls.target.set(0,3,0);controls.enableDamping=true;controls.dampingFactor=.075;controls.minDistance=13;controls.maxDistance=250;controls.maxPolarAngle=Math.PI*.495;controls.enablePan=false;controls.autoRotateSpeed=.45;
const hemi=new THREE.HemisphereLight(0xe8f0ff,0x878689,.28);scene.add(hemi);
const key=new THREE.DirectionalLight(0xfff6e7,1.75);key.position.set(-16,24,15);scene.add(key);
const fill=new THREE.DirectionalLight(0xd7e7ff,.4);fill.position.set(11,10,-16);scene.add(fill);
const floorMaterial=new THREE.MeshBasicMaterial({color:0x9eaebb});
floorMaterial.onBeforeCompile=shader=>{
  shader.uniforms.studioHorizon={value:scene.background};
  shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nvarying vec2 studioPosition;')
    .replace('#include <begin_vertex>','#include <begin_vertex>\nstudioPosition = position.xy;');
  shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
    varying vec2 studioPosition;
    uniform vec3 studioHorizon;
    float floorHash(vec2 cell) {
      return fract(sin(dot(cell, vec2(127.1, 311.7))) * 43758.5453);
    }`)
    .replace('#include <color_fragment>',`#include <color_fragment>
      float distanceFromAircraft = length(studioPosition);
      float grainVisibility = 1.0 - smoothstep(.04, .19, length(fwidth(studioPosition)));
      float grain = floorHash(floor(studioPosition * 27.0)) - .5;
      vec2 edgeDistance = abs(fract((studioPosition + vec2(2.7, 3.3)) / 8.0 - .5) - .5);
      float joint = min(edgeDistance.x, edgeDistance.y);
      float jointVisibility = 1.0 - smoothstep(.03, .18, length(fwidth(studioPosition)));
      diffuseColor.rgb *= 1.0 + grain * grainVisibility * .047;
      diffuseColor.rgb *= 1.0 - (1.0 - smoothstep(0.0, .0035, joint)) * jointVisibility * .055;
      diffuseColor.rgb = mix(diffuseColor.rgb, studioHorizon, smoothstep(14.0, 72.0, distanceFromAircraft));`);
};
const ground=new THREE.Mesh(new THREE.PlaneGeometry(900,900),floorMaterial);ground.rotation.x=-Math.PI/2;ground.position.y=-.015;scene.add(ground);
const shadowMaterial=new THREE.MeshBasicMaterial({transparent:true,opacity:.9,depthWrite:false,toneMapped:false});
shadowMaterial.onBeforeCompile=shader=>{
  shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
    #ifdef USE_MAP
      vec2 fade = smoothstep(vec2(0.0), vec2(.145), min(vMapUv, 1.0-vMapUv));
      diffuseColor.a *= fade.x * fade.y;
    #endif`);
};
const contactShadow=new THREE.Mesh(new THREE.PlaneGeometry(50,50),shadowMaterial);contactShadow.rotation.x=-Math.PI/2;contactShadow.position.y=-.010;contactShadow.visible=false;scene.add(contactShadow);new THREE.TextureLoader().load('./assets/contact-shadow.png?v=3',t=>{shadowMaterial.map=t;shadowMaterial.needsUpdate=true;contactShadow.visible=mode==='exterior'});
const cabinLights=new THREE.Group();scene.add(cabinLights);for(const x of [-8,-5,-2,1,4])for(const s of [-1,1]){const l=new THREE.PointLight(0xfff4e3,1.0,4,2);l.position.set(x,3.92,s*.85);cabinLights.add(l)}cabinLights.visible=false;
const pmrem=new THREE.PMREMGenerator(renderer);new HDRLoader().load('./assets/studio_small_09_1k.hdr',texture=>{scene.environment=pmrem.fromEquirectangular(texture).texture;texture.dispose();pmrem.dispose()});
scene.environmentIntensity=.88;scene.environmentRotation.y=.67;
const composer=new EffectComposer(renderer,new THREE.WebGLRenderTarget(innerWidth,innerHeight,{type:THREE.HalfFloatType,samples:4}));composer.addPass(new RenderPass(scene,camera));const ao=new SSAOPass(scene,camera,innerWidth,innerHeight);ao.kernelRadius=1.6;ao.minDistance=.001;ao.maxDistance=.035;ao.normalMaterial.side=THREE.DoubleSide;ao.enabled=false;composer.addPass(ao);composer.addPass(new OutputPass());
let exterior,cabin,door,mode='exterior',current=0,tween=null,doorTarget=0,doorAngle=0,ready=false,transitioning=false,yaw=0,pitch=0,looking=false,px=0,py=0,cabinX=-8.8,cabinDesired=-8.8,doorRest,entryExtension,extensionRest,extensionRestPosition;
const presets={exterior:[['Perspective',[-28,11.4,32],[1.15,3.18,.9]],['Side',[0,6.4,48],[0,3.3,0]],['Nose',[-53,6.0,0],[0,3.5,0]],['Overhead',[0,81,.01],[0,2.8,0]],['Entry',[-18.2,5.2,13.7],[-10,2.0,.65]]],cabin:[['Club',[-9.1,3.96,0],[-3.0,3.55,0]],['Seating',[-8.4,3.5,0],[-7.7,3.08,-.73]],['Lounge',[-1.8,3.75,0],[.8,3.1,.73]],['Forward',[3.7,3.82,0],[-7,3.55,0]]]};
// Runtime batches reduce draw calls. Blender retains individually editable parts.
function batch(root,keep=null){root.updateWorldMatrix(true,true);const inverse=root.matrixWorld.clone().invert(),groups=new Map();root.traverse(o=>{if(!o.isMesh)return;for(let p=o;p;p=p.parent)if(p===keep)return;const source=o.geometry;let g=source.index?source.toNonIndexed():source.clone();g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inverse,o.matrixWorld));for(const key of Object.keys(g.attributes))if(!['position','normal','uv'].includes(key))g.deleteAttribute(key);if(!g.attributes.uv)g.setAttribute('uv',new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count*2),2));const id=o.material.uuid;if(!groups.has(id))groups.set(id,{material:o.material,list:[]});groups.get(id).list.push(g)});const replacement=new THREE.Group();replacement.name=root.name;replacement.position.copy(root.position);replacement.quaternion.copy(root.quaternion);replacement.scale.copy(root.scale);for(const {material,list}of groups.values()){material.side=THREE.DoubleSide;const geo=mergeGeometries(list);const m=new THREE.Mesh(geo,material);m.castShadow=true;m.receiveShadow=true;replacement.add(m);for(const g of list)g.dispose()}if(keep)replacement.add(keep);root.parent.add(replacement);root.parent.remove(root);return replacement}
function resize(){const w=innerWidth,h=$('experience').clientHeight;renderer.setSize(w,h,false);composer.setSize(w,h);ao.setSize(Math.min(w,1440),Math.min(h,1000));camera.aspect=w/h;camera.updateProjectionMatrix();if(ready&&mode==='exterior')go(current,true)}addEventListener('resize',resize);resize();
function updateButtons(){ $('presets').replaceChildren();presets[mode].forEach((p,i)=>{const b=document.createElement('button');b.textContent=p[0];b.setAttribute('aria-pressed',String(i===current));b.onclick=()=>go(i);$('presets').append(b)}) }
function go(i,instant=false){if(!ready||transitioning)return;current=(i+presets[mode].length)%presets[mode].length;let[name,pos,target]=presets[mode][current];let end=new THREE.Vector3(...pos),aim=new THREE.Vector3(...target);if(mode==='exterior'&&camera.aspect<1.25){if(current===4){end.sub(aim).multiplyScalar(1.5).add(aim)}else{exterior.updateWorldMatrix(true,true);const fitCamera=camera.clone(),p=new THREE.Vector3();for(let iteration=0;iteration<2;iteration++){fitCamera.position.copy(end);fitCamera.lookAt(aim);fitCamera.updateMatrixWorld();let minX=Infinity,maxX=-Infinity,minY=Infinity,maxY=-Infinity;exterior.traverse(o=>{if(!o.isMesh)return;const a=o.geometry.attributes.position;for(let k=0;k<a.count;k+=36){p.fromBufferAttribute(a,k).applyMatrix4(o.matrixWorld).project(fitCamera);minX=Math.min(minX,p.x);maxX=Math.max(maxX,p.x);minY=Math.min(minY,p.y);maxY=Math.max(maxY,p.y)}});const factor=Math.max(1,(maxX-minX)/1.76,(maxY-minY)/1.25);end.sub(aim).multiplyScalar(factor).add(aim)}}}controls.autoRotate=false;$('tour').setAttribute('aria-pressed','false');$('viewlabel').textContent=name;updateButtons();const fromAim=mode==='cabin'?camera.position.clone().add(camera.getWorldDirection(new THREE.Vector3()).multiplyScalar(3)):controls.target.clone();tween={start:performance.now(),duration:instant||reduced?1:1450,from:camera.position.clone(),to:end,fromTarget:fromAim,toTarget:aim};if(mode==='cabin'){cabinX=cabinDesired=end.x;const d=aim.clone().sub(end).normalize();yaw=Math.atan2(d.z,d.x);pitch=Math.asin(d.y)}}
controls.addEventListener('start',()=>{tween=null;controls.autoRotate=false;$('tour').setAttribute('aria-pressed','false');$('viewlabel').textContent='Free view'});
function setMode(next){if(!ready||transitioning||next===mode)return;transitioning=true;looking=false;controls.enabled=false;controls.autoRotate=false;$('curtain').style.opacity='1';setTimeout(()=>{mode=next;const inside=mode==='cabin';camera.fov=inside?64:33;camera.near=inside?.035:.06;camera.far=inside?55:650;camera.updateProjectionMatrix();exterior.visible=!inside;cabin.visible=inside;ground.visible=!inside;contactShadow.visible=!inside&&Boolean(contactShadow.material.map);cabinLights.visible=inside;key.visible=!inside;fill.visible=!inside;hemi.intensity=inside?.35:.28;scene.environmentIntensity=inside?.42:.88;scene.environmentRotation.y=inside?0:.67;ao.enabled=inside;ao.kernelRadius=inside?.35:1.6;ao.maxDistance=inside?.1:.035;renderer.toneMappingExposure=inside?.95:.95;document.body.classList.toggle('cabin',inside);$('exterior').setAttribute('aria-pressed',String(!inside));$('interior').setAttribute('aria-pressed',String(inside));$('door').disabled=inside;$('tour').disabled=inside;$('hint').textContent=inside?'Drag to look · Scroll to move':'Drag to rotate · Scroll to zoom';$('status').textContent=inside?'Illustrative G650 cabin':'G650 · Original variant';controls.enabled=!inside;transitioning=false;go(0,true);$('curtain').style.opacity='0'},reduced?0:260)}
$('exterior').onclick=()=>setMode('exterior');$('interior').onclick=()=>setMode('cabin');$('door').onclick=()=>{if(mode!=='exterior'||!ready)return;doorTarget=doorTarget?0:2.48;$('door').setAttribute('aria-pressed',String(!!doorTarget));$('door').querySelector('span').textContent=doorTarget?'Close entry':'Open entry';go(4)};$('tour').onclick=()=>{if(mode!=='exterior'||!ready)return;tween=null;controls.autoRotate=!controls.autoRotate;$('tour').setAttribute('aria-pressed',String(controls.autoRotate));$('tour').setAttribute('aria-label',controls.autoRotate?'Stop turntable':'Start turntable')};$('about').onclick=()=>$('details').showModal();$('close').onclick=()=>$('details').close();
canvas.addEventListener('pointerdown',e=>{if(mode!=='cabin')return;looking=true;px=e.clientX;py=e.clientY;tween=null;canvas.setPointerCapture(e.pointerId)});canvas.addEventListener('pointerup',()=>looking=false);canvas.addEventListener('pointercancel',()=>looking=false);canvas.addEventListener('pointermove',e=>{if(!looking||mode!=='cabin')return;yaw-=(e.clientX-px)*.0038;pitch=THREE.MathUtils.clamp(pitch+(e.clientY-py)*.0038,-1.2,1.15);px=e.clientX;py=e.clientY});canvas.addEventListener('wheel',e=>{if(mode!=='cabin')return;e.preventDefault();tween=null;cabinDesired=THREE.MathUtils.clamp(cabinDesired+e.deltaY*.0035,-9.1,4.2)},{passive:false});
addEventListener('keydown',e=>{if($('details').open||!ready||e.target.tagName==='BUTTON')return;if(['ArrowRight','ArrowLeft'].includes(e.key)){e.preventDefault();go(current+(e.key==='ArrowRight'?1:-1))}if(e.key==='Home'){e.preventDefault();mode==='exterior'?go(0):setMode('exterior')}if(mode==='cabin'&&['ArrowUp','ArrowDown'].includes(e.key)){e.preventDefault();tween=null;cabinDesired=THREE.MathUtils.clamp(cabinDesired+(e.key==='ArrowUp'?.4:-.4),-9.1,4.2)}});
new GLTFLoader().load('./assets/g650.glb?v=3',g=>{scene.add(g.scene);const er=g.scene.getObjectByName('Exterior'),cr=g.scene.getObjectByName('Cabin');door=g.scene.getObjectByName('EntryDoor');entryExtension=g.scene.getObjectByName('EntryExtension');if(entryExtension){extensionRest=entryExtension.quaternion.clone();extensionRestPosition=entryExtension.position.clone();}if(!er||!cr||!door)throw new Error('Aircraft hierarchy incomplete');exterior=batch(er,door);cabin=batch(cr);doorRest=door.quaternion.clone();cabin.visible=false;ready=true;$('loading').classList.add('done');$('loading').setAttribute('aria-hidden','true');$('status').textContent='G650 · Original variant';go(0,true)},p=>{const progress=$('progress'),label=$('loadtext');if(!p.total||p.loaded>=p.total){progress.removeAttribute('value');label.textContent=p.total?'Preparing aircraft…':'Loading aircraft…';return}const percent=Math.floor(p.loaded/p.total*100);progress.value=percent;label.textContent='Loading aircraft · '+percent+'%'},e=>{$('loadtext').textContent='Aircraft could not load. Refresh the page or check the local server.';$('status').textContent='Load failed';console.error(e)});
let last=performance.now();const axis=new THREE.Vector3(1,0,0);function animate(now){requestAnimationFrame(animate);const dt=Math.min(.05,(now-last)/1000);last=now;if(tween){let t=Math.min(1,(now-tween.start)/tween.duration),e=t*t*t*(t*(t*6-15)+10);camera.position.lerpVectors(tween.from,tween.to,e);controls.target.lerpVectors(tween.fromTarget,tween.toTarget,e);camera.lookAt(controls.target);if(t===1)tween=null}else if(mode==='cabin'&&ready){cabinX=THREE.MathUtils.lerp(cabinX,cabinDesired,1-Math.exp(-dt*8));camera.position.set(cabinX,3.96,0);camera.lookAt(cabinX+Math.cos(yaw)*Math.cos(pitch),3.96+Math.sin(pitch),Math.sin(yaw)*Math.cos(pitch))}else if(!transitioning)controls.update();if(door){doorAngle=THREE.MathUtils.lerp(doorAngle,doorTarget,reduced?1:1-Math.exp(-dt*4));door.quaternion.copy(doorRest).multiply(new THREE.Quaternion().setFromAxisAngle(axis,doorAngle));if(entryExtension){const f=THREE.MathUtils.clamp(doorAngle/2.48,0,1);entryExtension.quaternion.slerpQuaternions(extensionRest,new THREE.Quaternion(),f);entryExtension.position.copy(extensionRestPosition);entryExtension.position.z+=.44*f;}}composer.render(dt)}requestAnimationFrame(animate);










