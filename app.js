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
const scene=new THREE.Scene();scene.background=new THREE.Color('#dce3e9');
const renderer=new THREE.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'});renderer.setPixelRatio(Math.min(devicePixelRatio,1.75));renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=.95;
const camera=new THREE.PerspectiveCamera(33,1,.55,650);camera.position.set(-33,14,35);
const controls=new OrbitControls(camera,canvas);controls.target.set(0,3,0);controls.enableDamping=true;controls.dampingFactor=.075;controls.minDistance=13;controls.maxDistance=250;controls.maxPolarAngle=Math.PI*.495;controls.enablePan=false;controls.autoRotateSpeed=.45;
const hemi=new THREE.HemisphereLight(0xe8f0ff,0x878689,.21);scene.add(hemi);
const key=new THREE.DirectionalLight(0xfff8ef,2.46);key.position.set(-10,22,6);scene.add(key);
key.castShadow=true;
Object.assign(key.shadow.camera,{left:-18,right:18,bottom:-18,top:18,near:.5,far:51});
key.shadow.camera.updateProjectionMatrix();
key.shadow.mapSize.set(2048,2048);
key.shadow.bias=-.00047;key.shadow.normalBias=.047;key.shadow.radius=1.6;
key.shadow.autoUpdate=false;key.shadow.needsUpdate=true;
renderer.shadowMap.type=THREE.PCFShadowMap;
const fill=new THREE.DirectionalLight(0xd7e7ff,.78);fill.position.set(11,10,-16);scene.add(fill);
const floorMaterial=new THREE.MeshBasicMaterial({color:0x88939f});
const stairOpen={value:0};
floorMaterial.onBeforeCompile=shader=>{
  shader.uniforms.stairOpen=stairOpen;
  shader.uniforms.studioHorizon={value:scene.background};
  shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nvarying vec2 studioPosition;')
    .replace('#include <begin_vertex>','#include <begin_vertex>\nstudioPosition = position.xy;');
  shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
    varying vec2 studioPosition;
    uniform vec3 studioHorizon;
    uniform float stairOpen;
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
      diffuseColor.rgb *= .89 + .12 * smoothstep(-16.,16.,studioPosition.y);
      vec2 nose = (studioPosition-vec2(-11.82,0.0))/vec2(.34,.44);
      vec2 mainGear = (vec2(studioPosition.x,abs(studioPosition.y))-vec2(1.15,2.23))/vec2(.50,.62);
      float rr = min(dot(nose,nose),dot(mainGear,mainGear));
      diffuseColor.rgb *= 1.0 - .88*exp(-rr*1.6) - .105*exp(-rr*.12);
      vec2 stair = studioPosition - vec2(-10.,-3.26);
      float foot = length(max(abs(stair)-vec2(.445,.041),0.));
      vec2 under = (stair-vec2(.12,1.04))/vec2(.79,1.56);
      diffuseColor.rgb *= 1.0 - stairOpen*(.58*exp(-foot*foot*45.)+.47*exp(-dot(under,under)));
      diffuseColor.rgb = mix(diffuseColor.rgb, studioHorizon, smoothstep(9.0, 45.0, distanceFromAircraft));`);
};
const ground=new THREE.Mesh(new THREE.PlaneGeometry(900,900),floorMaterial);ground.rotation.x=-Math.PI/2;ground.position.y=-.003;scene.add(ground);
const shadowMaterial=new THREE.MeshBasicMaterial({transparent:true,opacity:.84,depthWrite:false,toneMapped:false});
shadowMaterial.onBeforeCompile=shader=>{
  shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
    #ifdef USE_MAP
      vec2 fade = smoothstep(vec2(0.0), vec2(.145), min(vMapUv, 1.0-vMapUv));
      diffuseColor.a *= fade.x * fade.y;
    #endif`);
};
const contactShadow=new THREE.Mesh(new THREE.PlaneGeometry(50,50),shadowMaterial);contactShadow.rotation.x=-Math.PI/2;contactShadow.position.y=.001;contactShadow.visible=false;scene.add(contactShadow);new THREE.TextureLoader().load('./assets/contact-shadow.png?v=4',t=>{shadowMaterial.map=t;shadowMaterial.needsUpdate=true;contactShadow.visible=mode==='exterior'});
const cabinLights=new THREE.Group();scene.add(cabinLights);for(const x of [-8,-5,-2,1,4])for(const s of [-1,1]){const l=new THREE.PointLight(0xfff4e3,1.0,4,2);l.position.set(x,3.92,s*.85);cabinLights.add(l)}cabinLights.visible=false;
// Keep the photographic environment for the cabin. Add long light banks
// and black flags to the exterior reflection map, in linear radiance.
let cabinEnv,paintEnv;
function lighting(inside){
 scene.environment=(inside?cabinEnv:paintEnv)||null;
 scene.environmentIntensity=inside?.42:.72;
 scene.environmentRotation.y=inside?0:.28;
 hemi.intensity=inside?.35:.21;
 renderer.toneMappingExposure=inside?.95:.89;
}
const pmrem=new THREE.PMREMGenerator(renderer);
new HDRLoader().load('./assets/studio_small_09_1k.hdr',texture=>{
 cabinEnv=pmrem.fromEquirectangular(texture).texture;
 const {data,width,height}=texture.image;
 const unpack=THREE.DataUtils.fromHalfFloat,pack=THREE.DataUtils.toHalfFloat;
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){
  const h=y/height-.5,az=x/width*2*Math.PI;
  const bank=Math.abs(Math.sin(az+.24));
  const split=Math.abs(Math.sin(az*12));
  const horizon=Math.exp(-((h-.046)**2)/.00024);
  let lamp=(bank>.58&&h>.175&&h<.212?12:0)+(bank>.83&&h>.075&&h<.127&&split>.08?4.8:0);
  for(let k=0;k<3;k++){
   let i=4*(y*width+x)+k;
   const photo=Math.min(15,unpack(data[i]));
   const sky=(h>0?.20+1.12*h:.012+.158*Math.abs(h))*(.77+.18*k);
   data[i]=pack(photo*(h<0?.062:.46)+sky+lamp+horizon*(.55+.24*k));
  }
 }
 texture.needsUpdate=true;
 paintEnv=pmrem.fromEquirectangular(texture).texture;
 texture.dispose();pmrem.dispose();lighting(mode==='cabin');
});
lighting(false);
const composer=new EffectComposer(renderer,new THREE.WebGLRenderTarget(innerWidth,innerHeight,{type:THREE.HalfFloatType,samples:4}));composer.addPass(new RenderPass(scene,camera));const ao=new SSAOPass(scene,camera,innerWidth,innerHeight);ao.kernelRadius=1.6;ao.minDistance=.001;ao.maxDistance=.035;ao.normalMaterial.side=THREE.DoubleSide;ao.enabled=false;composer.addPass(ao);composer.addPass(new OutputPass());
let exterior,cabin,door,foldedParts=[],mode='exterior',current=0,tween=null,doorTarget=0,doorAngle=0,ready=false,transitioning=false,yaw=0,pitch=0,looking=false,px=0,py=0,cabinX=-8.8,cabinDesired=-8.8,doorRest,entryExtension,extensionRest,extensionRestPosition;
const presets={exterior:[['Perspective',[-26,10.3,28],[.82,3.05,1.24]],['Side',[0,4.4,41],[0,3.47,0]],['Nose',[-43,4.55,0],[0,3.46,0]],['Overhead',[0,81,.01],[0,2.8,0]],['Entry',[-18.2,5.2,13.7],[-10,2.0,.65]]],cabin:[['Club',[-9.1,3.96,0],[-3.0,3.55,0]],['Seating',[-8.4,3.5,0],[-7.7,3.08,-.73]],['Lounge',[-1.8,3.75,0],[.8,3.1,.73]],['Forward',[3.7,3.82,0],[-7,3.55,0]]]};
// Runtime batches reduce draw calls. Blender retains individually editable parts.
function batch(root,keep=null){root.updateWorldMatrix(true,true);const inverse=root.matrixWorld.clone().invert(),groups=new Map();root.traverse(o=>{if(!o.isMesh)return;for(let p=o;p;p=p.parent)if(p===keep)return;const source=o.geometry;let g=source.index?source.toNonIndexed():source.clone();g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inverse,o.matrixWorld));for(const key of Object.keys(g.attributes))if(!['position','normal','uv'].includes(key))g.deleteAttribute(key);if(!g.attributes.uv)g.setAttribute('uv',new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count*2),2));const id=o.material.uuid;if(!groups.has(id))groups.set(id,{material:o.material,list:[]});groups.get(id).list.push(g)});const replacement=new THREE.Group();replacement.name=root.name;replacement.position.copy(root.position);replacement.quaternion.copy(root.quaternion);replacement.scale.copy(root.scale);for(const {material,list}of groups.values()){material.side=THREE.DoubleSide;const geo=mergeGeometries(list);const m=new THREE.Mesh(geo,material);m.castShadow=true;m.receiveShadow=true;replacement.add(m);for(const g of list)g.dispose()}if(keep)replacement.add(keep);root.parent.add(replacement);root.parent.remove(root);return replacement}
function resize(){const w=innerWidth,h=$('experience').clientHeight;renderer.setSize(w,h,false);composer.setSize(w,h);ao.setSize(Math.min(w,1440),Math.min(h,1000));camera.aspect=w/h;camera.updateProjectionMatrix();if(ready&&mode==='exterior')go(current,true)}addEventListener('resize',resize);resize();
function updateButtons(){ $('presets').replaceChildren();presets[mode].forEach((p,i)=>{const b=document.createElement('button');b.textContent=p[0];b.setAttribute('aria-pressed',String(i===current));b.onclick=()=>go(i);$('presets').append(b)}) }
function go(i,instant=false){if(!ready||transitioning)return;current=(i+presets[mode].length)%presets[mode].length;let[name,pos,target]=presets[mode][current];let end=new THREE.Vector3(...pos),aim=new THREE.Vector3(...target);if(mode==='exterior'&&camera.aspect<1.59){if(current===4){end.sub(aim).multiplyScalar(Math.max(1.04,.89/camera.aspect)).add(aim)}else{exterior.updateWorldMatrix(true,true);const fitCamera=camera.clone(),p=new THREE.Vector3();for(let iteration=0;iteration<2;iteration++){fitCamera.position.copy(end);fitCamera.lookAt(aim);fitCamera.updateMatrixWorld();let minX=Infinity,maxX=-Infinity,minY=Infinity,maxY=-Infinity;exterior.traverse(o=>{if(!o.isMesh)return;const a=o.geometry.attributes.position;for(let k=0;k<a.count;k+=36){p.fromBufferAttribute(a,k).applyMatrix4(o.matrixWorld).project(fitCamera);minX=Math.min(minX,p.x);maxX=Math.max(maxX,p.x);minY=Math.min(minY,p.y);maxY=Math.max(maxY,p.y)}});const factor=Math.max(iteration===0?1:.82,(maxX-minX)/1.78,(maxY-minY)/1.25);end.sub(aim).multiplyScalar(factor).add(aim)}}}controls.autoRotate=false;$('tour').setAttribute('aria-pressed','false');$('viewlabel').textContent=name;updateButtons();const fromAim=mode==='cabin'?camera.position.clone().add(camera.getWorldDirection(new THREE.Vector3()).multiplyScalar(3)):controls.target.clone();tween={start:performance.now(),duration:instant||reduced?1:1450,from:camera.position.clone(),to:end,fromTarget:fromAim,toTarget:aim};if(mode==='cabin'){cabinX=cabinDesired=end.x;const d=aim.clone().sub(end).normalize();yaw=Math.atan2(d.z,d.x);pitch=Math.asin(d.y)}}
controls.addEventListener('start',()=>{tween=null;controls.autoRotate=false;$('tour').setAttribute('aria-pressed','false');$('viewlabel').textContent='Free view'});
function setMode(next){if(!ready||transitioning||next===mode)return;transitioning=true;looking=false;controls.enabled=false;controls.autoRotate=false;$('curtain').style.opacity='1';setTimeout(()=>{mode=next;const inside=mode==='cabin';camera.fov=inside?64:33;camera.near=inside?.035:.55;camera.far=inside?55:650;camera.updateProjectionMatrix();exterior.visible=!inside;cabin.visible=inside;ground.visible=!inside;contactShadow.visible=!inside&&Boolean(contactShadow.material.map);cabinLights.visible=inside;key.visible=!inside;fill.visible=!inside;hemi.intensity=inside?.35:.28;scene.environmentIntensity=inside?.42:.88;scene.environmentRotation.y=inside?0:.67;ao.enabled=inside;ao.kernelRadius=inside?.35:1.6;ao.maxDistance=inside?.1:.035;lighting(inside);key.shadow.needsUpdate=true;document.body.classList.toggle('cabin',inside);$('exterior').setAttribute('aria-pressed',String(!inside));$('interior').setAttribute('aria-pressed',String(inside));$('door').disabled=inside;$('tour').disabled=inside;$('hint').textContent=inside?'Drag to look · Scroll to move':'Drag to rotate · Scroll to zoom';$('status').textContent=inside?'Illustrative G650 cabin':'G650 · Original variant';controls.enabled=!inside;transitioning=false;go(0,true);$('curtain').style.opacity='0'},reduced?0:260)}
$('exterior').onclick=()=>setMode('exterior');$('interior').onclick=()=>setMode('cabin');$('door').onclick=()=>{if(mode!=='exterior'||!ready)return;doorTarget=doorTarget?0:2.48;$('door').setAttribute('aria-pressed',String(!!doorTarget));$('door').querySelector('span').textContent=doorTarget?'Close entry':'Open entry';go(4)};$('tour').onclick=()=>{if(mode!=='exterior'||!ready)return;tween=null;controls.autoRotate=!controls.autoRotate;$('tour').setAttribute('aria-pressed',String(controls.autoRotate));$('tour').setAttribute('aria-label',controls.autoRotate?'Stop turntable':'Start turntable')};$('about').onclick=()=>$('details').showModal();$('close').onclick=()=>$('details').close();
canvas.addEventListener('pointerdown',e=>{if(mode!=='cabin')return;looking=true;px=e.clientX;py=e.clientY;tween=null;canvas.setPointerCapture(e.pointerId)});canvas.addEventListener('pointerup',()=>looking=false);canvas.addEventListener('pointercancel',()=>looking=false);canvas.addEventListener('pointermove',e=>{if(!looking||mode!=='cabin')return;yaw-=(e.clientX-px)*.0038;pitch=THREE.MathUtils.clamp(pitch+(e.clientY-py)*.0038,-1.2,1.15);px=e.clientX;py=e.clientY});canvas.addEventListener('wheel',e=>{if(mode!=='cabin')return;e.preventDefault();tween=null;cabinDesired=THREE.MathUtils.clamp(cabinDesired+e.deltaY*.0035,-9.1,4.2)},{passive:false});
addEventListener('keydown',e=>{if($('details').open||!ready||e.target.tagName==='BUTTON')return;if(['ArrowRight','ArrowLeft'].includes(e.key)){e.preventDefault();go(current+(e.key==='ArrowRight'?1:-1))}if(e.key==='Home'){e.preventDefault();mode==='exterior'?go(0):setMode('exterior')}if(mode==='cabin'&&['ArrowUp','ArrowDown'].includes(e.key)){e.preventDefault();tween=null;cabinDesired=THREE.MathUtils.clamp(cabinDesired+(e.key==='ArrowUp'?.4:-.4),-9.1,4.2)}});
new GLTFLoader().load('./assets/g650.glb?v=4',g=>{scene.add(g.scene);const er=g.scene.getObjectByName('Exterior'),cr=g.scene.getObjectByName('Cabin');door=g.scene.getObjectByName('EntryDoor');entryExtension=g.scene.getObjectByName('EntryExtension');if(entryExtension){extensionRest=entryExtension.quaternion.clone();extensionRestPosition=entryExtension.position.clone();}if(!er||!cr||!door)throw new Error('Aircraft hierarchy incomplete');exterior=batch(er,door);
exterior.traverse(o=>{if(!o.isMesh)return;
 o.castShadow=o.receiveShadow=true;
 const m=o.material;
 if(/Matterhorn|Midnight blue|Titanium mica|deicing|Brushed aluminum|Polished metal/.test(m.name)){
  // Soft occlusion at the nacelle, wing saddle and undercarriage.
  m.onBeforeCompile=shader=>{
   shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 aircraftPoint;')
    .replace('#include <project_vertex>','#include <project_vertex>\naircraftPoint=(modelMatrix*vec4(transformed,1.)).xyz;');
   shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 aircraftPoint;\nfloat softAO(vec3 q){return exp(-dot(q,q));}')
    .replace('#include <opaque_fragment>',`
      vec3 p=vec3(aircraftPoint.xy,abs(aircraftPoint.z));
      vec3 N=inverseTransformDirection(normal,viewMatrix);
      float mask=1.-.44*softAO((p-vec3(5.9,3.98,1.24))/vec3(2.4,.91,.69))
                   -.46*softAO((p-vec3(-1.4,2.47,1.21))/vec3(3.9,.45,.90))
                   -.38*softAO((p-vec3(1.13,1.85,2.19))/vec3(1.28,.88,1.19));
      float belly=smoothstep(.03,.93,-N.y)*(1.-smoothstep(1.97,3.62,p.y));
      float roll=1.-smoothstep(-.64,.15,N.y);
      vec3 eye=normalize(cameraPosition-aircraftPoint);
      vec3 reflected=reflect(-eye,N);
      float strip=exp(-pow(abs(reflected.y-.48)*17.,2.))*(1.-smoothstep(.59,.94,abs(reflected.x)));
      float coat=smoothstep(.22,.86,roughnessFactor<.3?diffuseColor.g:0.);
      outgoingLight+=vec3(.86,.95,1.)*strip*coat*.49;
      outgoingLight*=mix(vec3(1.),vec3(.41,.5,.61),roll*coat);
      outgoingLight*=mask*(1.-.42*belly)*( .56+.44*smoothstep(.48,2.26,p.y));
      #include <opaque_fragment>`);
  };
 }
 if(/liner|fan blade|spinner|backplate|exhaust|Rubber/.test(m.name))m.envMapIntensity=.2;
});key.shadow.needsUpdate=true;cabin=batch(cr);doorRest=door.quaternion.clone();
foldedParts=door.children.filter(o=>/Stair_spine|Stair_handrail|Anti-slip|Step_polished|Rail_upright|EntryExtension/i.test(o.name));cabin.visible=false;ready=true;$('loading').classList.add('done');$('loading').setAttribute('aria-hidden','true');$('status').textContent='G650 · Original variant';go(0,true)},p=>{const progress=$('progress'),label=$('loadtext');if(!p.total||p.loaded>=p.total){progress.removeAttribute('value');label.textContent=p.total?'Preparing aircraft…':'Loading aircraft…';return}const percent=Math.floor(p.loaded/p.total*100);progress.value=percent;label.textContent='Loading aircraft · '+percent+'%'},e=>{$('loadtext').textContent='Aircraft could not load. Refresh the page or check the local server.';$('status').textContent='Load failed';console.error(e)});
let last=performance.now();const axis=new THREE.Vector3(1,0,0);function animate(now){requestAnimationFrame(animate);const dt=Math.min(.05,(now-last)/1000);last=now;if(tween){let t=Math.min(1,(now-tween.start)/tween.duration),e=t*t*t*(t*(t*6-15)+10);camera.position.lerpVectors(tween.from,tween.to,e);controls.target.lerpVectors(tween.fromTarget,tween.toTarget,e);camera.lookAt(controls.target);if(t===1)tween=null}else if(mode==='cabin'&&ready){cabinX=THREE.MathUtils.lerp(cabinX,cabinDesired,1-Math.exp(-dt*8));camera.position.set(cabinX,3.96,0);camera.lookAt(cabinX+Math.cos(yaw)*Math.cos(pitch),3.96+Math.sin(pitch),Math.sin(yaw)*Math.cos(pitch))}else if(!transitioning)controls.update();if(door){if(Math.abs(doorAngle-doorTarget)>.001)key.shadow.needsUpdate=true;doorAngle=THREE.MathUtils.lerp(doorAngle,doorTarget,reduced?1:1-Math.exp(-dt*4));for(const part of foldedParts)part.visible=doorAngle>.012;stairOpen.value=Math.pow(doorAngle/2.48,4);door.quaternion.copy(doorRest).multiply(new THREE.Quaternion().setFromAxisAngle(axis,doorAngle));if(entryExtension){const f=THREE.MathUtils.clamp(doorAngle/2.48,0,1);entryExtension.quaternion.slerpQuaternions(extensionRest,new THREE.Quaternion(),f);entryExtension.position.copy(extensionRestPosition);entryExtension.position.z+=.44*f;entryExtension.scale.y=1+.115*f;}}composer.render(dt)}requestAnimationFrame(animate);











