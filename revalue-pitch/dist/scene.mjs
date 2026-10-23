import * as THREE from './vendor/three.module.js';
import { GLTFLoader } from './vendor/GLTFLoader.js';
import { mergeGeometries } from './vendor/BufferGeometryUtils.js';

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const mix = THREE.MathUtils.lerp;
const smooth = value => value * value * (3 - 2 * value);
const colorNavy = new THREE.Color('#0b1849');
const colorCream = new THREE.Color('#ebede3');

export async function createScene(container, state) {
  const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: devicePixelRatio < 2, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, innerWidth < 700 ? 1.4 : 1.7));
  renderer.setSize(innerWidth, innerHeight);
  renderer.setClearColor('#0b1849', 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.4;
  renderer.shadowMap.enabled = false;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.domElement.setAttribute('data-engine', `three.js r${THREE.REVISION}`);
  renderer.domElement.addEventListener('webglcontextlost', event => { event.preventDefault(); container.classList.remove('has-webgl'); document.body.classList.add('no-webgl'); });
  container.append(renderer.domElement);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(36, innerWidth / innerHeight, 0.1, 80);
  const world = new THREE.Group();
  scene.add(world);
  const ambient = new THREE.HemisphereLight('#edf5ff', '#132439', 2.4);
  scene.add(ambient);
  const key = new THREE.DirectionalLight('#fff0cf', 5.2);
  key.position.set(-3, 7, 5);
  key.castShadow = false;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.camera.left = -6; key.shadow.camera.right = 6; key.shadow.camera.top = 7; key.shadow.camera.bottom = -4;
  key.shadow.normalBias = 0.035;
  scene.add(key);
  const rim = new THREE.PointLight('#e4b028', 28, 18, 2);
  rim.position.set(2, 3, -3);
  scene.add(rim);
  const fill = new THREE.PointLight('#869eff', 18, 15, 2);
  fill.position.set(-5, 1, 4);
  scene.add(fill);

  const navyMat = new THREE.MeshStandardMaterial({ color: '#1b2b5b', roughness: 0.68, metalness: 0.1 });
  const edgeMat = new THREE.MeshStandardMaterial({ color: '#d4ad53', roughness: 0.5, metalness: 0.6 });
  const darkMat = new THREE.MeshStandardMaterial({ color: '#101f4d', roughness: 0.8 });
  const cabinet = new THREE.Group();
  const box = (w,h,d,mat,x,y,z, parent = cabinet) => { const mesh = new THREE.Mesh(new THREE.BoxGeometry(w,h,d), mat); mesh.position.set(x,y,z); mesh.castShadow = true; mesh.receiveShadow = true; parent.add(mesh); return mesh; };
  box(4.3,0.16,2.2,navyMat,0,-1.06,0);
  box(4.3,0.12,1.95,navyMat,0,2.9,-.05);
  box(.1,4,1.95,navyMat,-2.1,.9,-.05);
  box(.1,4,1.95,navyMat,2.1,.9,-.05);
  box(4.2,3.9,.08,darkMat,0,.9,-1);
  box(4.12,.06,1.86,edgeMat,0,.25,-.02);
  box(.025,4,.025,edgeMat,-2.15,.9,.94);
  box(.025,4,.025,edgeMat,2.15,.9,.94);
  box(4.3,.025,.025,edgeMat,0,2.96,.94);
  const door = new THREE.Group(); door.position.set(-2.15,.9,.97); cabinet.add(door);
  box(2.1,3.9,.08,navyMat,1.05,0,0,door);
  box(.05,.5,.06,edgeMat,1.8,.1,.09,door);
  door.rotation.y = 1.55;
  world.add(cabinet);

  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(3.35,3.5,.14,80),new THREE.MeshStandardMaterial({color:'#132351',roughness:.57,metalness:.12}));
  plinth.position.set(0,-1.2,0); plinth.receiveShadow = true; world.add(plinth);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(3.39,.009,8,120),edgeMat); ring.rotation.x = Math.PI/2; ring.position.y = -1.12; world.add(ring);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(20,20),new THREE.ShadowMaterial({opacity:.18})); floor.rotation.x = -Math.PI/2; floor.position.y=-1.3; floor.receiveShadow=true; world.add(floor);
  const grid = new THREE.GridHelper(18,30,'#53647a','#253868'); grid.material.transparent=true; grid.material.opacity=.2; grid.position.y=-1.29; world.add(grid);
  const scan = new THREE.Mesh(new THREE.TorusGeometry(1.58,.012,8,100),new THREE.MeshBasicMaterial({color:'#2e7a43',transparent:true,opacity:0}));
  scan.rotation.x=Math.PI/2; world.add(scan);
  const scanLight = new THREE.PointLight('#86e7a1',0,7); world.add(scanLight);
  const orbit = new THREE.Mesh(new THREE.TorusGeometry(2.7,.006,5,120),new THREE.MeshBasicMaterial({color:'#e4b028',transparent:true,opacity:.35})); orbit.rotation.set(1.2,.15,.3); orbit.position.y=.6; world.add(orbit);
  const particlesGeometry = new THREE.BufferGeometry();
  const particlePositions = new Float32Array(80*3);
  let seed = 781;
  const random = () => { seed = (seed * 16807) % 2147483647; return (seed-1)/2147483646; };
  for (let i=0;i<particlePositions.length;i+=3) { particlePositions[i]=(random()-.5)*16; particlePositions[i+1]=(random()-.5)*10; particlePositions[i+2]=(random()-.5)*9; }
  particlesGeometry.setAttribute('position',new THREE.BufferAttribute(particlePositions,3));
  const particles = new THREE.Points(particlesGeometry,new THREE.PointsMaterial({color:'#e4b028',size:.022,transparent:true,opacity:.55,sizeAttenuation:true}));
  scene.add(particles);

  const gltf = await new GLTFLoader().loadAsync('./assets/revalue-objects.glb');
  const objects = {};
  const sizes = {sneakers:2.35,headphones:1.4,books:1.55,phone:1.25};
  const home = {sneakers:[.25,.66,.4],headphones:[1.06,1.9,-.25],books:[-.8,-.5,.3],phone:[-.98,1.5,-.3]};
  for (const [name,size] of Object.entries(sizes)) {
    const source = gltf.scene.getObjectByName(name);
    if (!source) throw new Error(`Missing Blender object: ${name}`);
    source.updateWorldMatrix(true,true);
    const model = new THREE.Group();
    const batches = new Map();
    source.traverse(node => {
      if (!node.isMesh) return;
      const material = Array.isArray(node.material) ? node.material[0] : node.material;
      let geometry = node.geometry.clone();
      if (geometry.index) geometry = geometry.toNonIndexed();
      for (const attribute of Object.keys(geometry.attributes)) if (!['position','normal'].includes(attribute)) geometry.deleteAttribute(attribute);
      geometry.applyMatrix4(node.matrixWorld);
      if (!geometry.attributes.normal) geometry.computeVertexNormals();
      if (!batches.has(material.uuid)) batches.set(material.uuid,{material,geometries:[]});
      batches.get(material.uuid).geometries.push(geometry);
    });
    for (const {material,geometries} of batches.values()) {
      const merged = mergeGeometries(geometries,false);
      if (!merged) throw new Error(`Cannot merge Blender mesh batch: ${name}`);
      model.add(new THREE.Mesh(merged,material));
      geometries.forEach(geometry=>geometry.dispose());
    }
    const bounds = new THREE.Box3().setFromObject(model);
    const dimensions = bounds.getSize(new THREE.Vector3());
    const center = bounds.getCenter(new THREE.Vector3());
    model.position.sub(center);
    const pivot = new THREE.Group(); pivot.add(model); pivot.scale.setScalar(size/Math.max(dimensions.x,dimensions.y,dimensions.z));
    model.traverse(node => { if (node.isMesh) { node.castShadow=true; node.receiveShadow=true; } });
    const wrapper = new THREE.Group(); wrapper.add(pivot); wrapper.position.fromArray(home[name]);
    wrapper.userData.home = new THREE.Vector3(...home[name]); wrapper.userData.pivot=pivot;
    world.add(wrapper); objects[name]=wrapper;
  }
  objects.sneakers.rotation.set(.1,-.3,-.08);
  objects.headphones.rotation.set(.2,-.4,.1);
  objects.phone.rotation.set(.05,-.2,-.17);
  objects.books.rotation.set(0,-.3,.07);
  const may = buildMayDiorama(objects);
  scene.add(may.group);
  const lampLight = new THREE.PointLight('#ffc67a', 0, 5, 1.6); lampLight.position.set(.42,1.02,-.04); may.group.add(lampLight);
  const focusLight = new THREE.PointLight('#ffe1a3', 0, 3, 1.8); may.group.add(focusLight);
  const focusPoint = new THREE.Vector3();
  const slotTarget = new THREE.Vector3();

  container.classList.add('has-webgl');
  container.dataset.status='ready';
  container.dataset.sceneReady='true';
  container.dataset.modelSource='blender';
  document.body.classList.remove('no-webgl');
  let targetProgress = 0;
  let currentProgress = 0;
  let lastTime = 0;
  let visible = !document.hidden;
  let renderDirty = true;
  const vector = new THREE.Vector3();
  const cameraTarget = new THREE.Vector3();
  const cameraDest = new THREE.Vector3();

  function resize() {
    camera.aspect=innerWidth/innerHeight; camera.updateProjectionMatrix();
    renderer.setSize(innerWidth,innerHeight); renderDirty=true;
  }
  function onScroll() {
    // Sections after the cutscene: how(0) → demo(1) → next(2) → future(3).
    const how = document.getElementById('how');
    targetProgress = state.inPrologue ? 2 : 2+clamp((scrollY-how.offsetTop+innerHeight*.5)/Math.max(1,how.offsetHeight),0,1);
    // Only the closing chapter shows the 3D objects; Concept uses flat feature illustrations.
    const hide = !state.inPrologue && state.chapter < 3;
    renderer.domElement.style.opacity=hide?'0':'1';
    renderDirty=true;
  }
  document.addEventListener('visibilitychange',()=>{visible=!document.hidden;renderDirty=true;});
  addEventListener('resize',resize,{passive:true});
  resize(); onScroll();

  // Camera keys at each beat boundary (0–8): dolly-in, small orbit, wallet close-up, lift, isolate, dolly-out.
  const cutKeys = [
    [[4.2,1.8,1.3],[0,.85,.3]],
    [[2.9,1.45,1.0],[0,.88,.3]],
    [[1.7,1.65,-1.9],[0,.9,.15]],
    [[.62,1.25,-.42],[.1,.79,.28]],
    [[2.65,1.5,1.45],[.62,1.18,.2]],
    [[2.0,1.38,1.3],[.62,1.24,.2]],
    [[2.15,1.4,1.5],[.62,1.24,.2]],
    [[2.35,1.45,1.7],[.62,1.24,.2]],
    [[2.5,1.5,1.9],[.62,1.24,.2]],
  ];
  const hpHome = new THREE.Vector3(.62,.86,.2);
  const hpLift = new THREE.Vector3(.62,1.24,.2);
  function renderCutscene(t,alpha) {
    const T = state.reduced ? 0 : clamp(state.prologueTime,0,7.999);
    const beat = Math.floor(T), frac = T-beat;
    const mobile = innerWidth<700;
    world.visible=false; particles.visible=false; may.group.visible=true;
    // Keep the diorama in its own screen region: right half on desktop, under the caption on mobile.
    camera.setViewOffset(innerWidth,innerHeight,mobile?0:-innerWidth*.23,mobile?-innerHeight*.2:0,innerWidth,innerHeight);
    const k = smooth(frac);
    cameraDest.fromArray(cutKeys[beat][0]).lerp(vector.fromArray(cutKeys[beat+1][0]),k);
    cameraTarget.fromArray(cutKeys[beat][1]).lerp(vector.fromArray(cutKeys[beat+1][1]),k);
    if (mobile) cameraDest.sub(cameraTarget).multiplyScalar(1.45).add(cameraTarget);
    camera.position.lerp(cameraDest,alpha);
    camera.lookAt(cameraTarget);
    camera.updateMatrixWorld();

    // Shot 01 lamp reveal → shot 03 focus on the wallet → shot 04 the room recedes, headphones remain.
    const lampOn = smooth(clamp((T-.15)/.5,0,1));
    const roomFade = 1-smooth(clamp((T-3.05)/.7,0,1));
    const walletFocus = smooth(clamp((T-2)/.35,0,1))*(1-smooth(clamp((T-3)/.4,0,1)));
    const hpFocus = smooth(clamp((T-2.75)/.5,0,1));
    lampLight.intensity = 7*lampOn*roomFade*(1-walletFocus*.55);
    ambient.intensity = mix(.15,.75,lampOn)*mix(1,.55,walletFocus);
    key.intensity = 1.1*lampOn*mix(.4,1,roomFade);
    rim.intensity = 10*hpFocus; fill.intensity = 0;
    focusPoint.copy(may.wallet.position).lerp(vector.copy(may.headphones.position),hpFocus);
    focusLight.position.copy(focusPoint).add(vector.set(.15,.35,.3));
    focusLight.intensity = 5*Math.max(walletFocus,hpFocus);
    for (const material of may.fadeMaterials) material.opacity = roomFade;
    may.room.visible = roomFade>.02;

    // Shot 02: books stack up, clock races, May reaches for the apron on her chair.
    may.extraBooks.forEach((book,i)=>{ const s=smooth(clamp((T-1.1-i*.2)/.25,0,1)); book.visible=s>.01; book.scale.set(1,Math.max(.01,s),1); });
    const reach = smooth(clamp((T-1.45)/.35,0,1))*(1-smooth(clamp((T-2.05)/.3,0,1)));
    may.rightArm.rotation.set(mix(-1.05,.75,reach),0,mix(.08,-.35,reach));
    may.head.rotation.x = mix(.28,.05,reach);
    const race = clamp(T-1,0,1)*Math.PI*8;
    may.minute.rotation.z = -race - t*.2; may.hour.rotation.z = -race/12 - .9;

    // Headphones: lift (shot 04), hold while the clock and "?" labels circle (05), then match-move into the HTML card (06).
    const lift = smooth(clamp((T-3)/.8,0,1));
    const hp = may.headphones;
    hp.position.copy(hpHome).lerp(hpLift,lift);
    hp.position.y += lift*Math.sin(t*1.1)*.02;
    hp.scale.setScalar(may.hpScale);
    hp.rotation.set(.2,-.4+lift*(.5+Math.sin(t*.5)*.25),.1);
    const handoff = smooth(clamp((T-5.4)/2.1,0,1));
    const slot = document.getElementById('handoff-art')?.getBoundingClientRect();
    if (handoff>0 && slot?.height) {
      const ndcX = (slot.left+slot.width/2)/innerWidth*2-1, ndcY = -((slot.top+slot.height/2)/innerHeight*2-1);
      const distance = 1.6;
      slotTarget.set(ndcX,ndcY,.5).unproject(camera).sub(camera.position).normalize().multiplyScalar(distance).add(camera.position);
      const worldPerPixel = 2*distance*Math.tan(THREE.MathUtils.degToRad(camera.fov/2))/innerHeight;
      hp.position.lerp(slotTarget,handoff);
      hp.scale.setScalar(mix(may.hpScale,slot.height*.78*worldPerPixel/1.4,handoff));
      hp.quaternion.slerp(camera.quaternion,handoff*.75);
    }
    container.dataset.handoff = handoff.toFixed(2);

    const clockIn = T<3 ? 1 : T<4 ? roomFade : smooth(clamp((T-4)/.15,0,1))*(1-smooth(clamp((T-4.7)/.25,0,1)));
    may.clock.visible = clockIn>.02;
    may.clockMaterials.forEach(m=>{ m.opacity=clockIn; });
    if (T>=4) {
      const a = t*.9;
      may.clock.position.set(hp.position.x+Math.cos(a)*.3,hp.position.y+.05+Math.sin(a*1.3)*.08,hp.position.z+Math.sin(a)*.3);
      may.clock.scale.setScalar(Math.max(.01,clockIn));
    } else { may.clock.position.copy(may.clockHome); may.clock.scale.setScalar(1); }

    container.dataset.cutsceneBeat = String(beat);
    container.dataset.roomVisible = String(may.room.visible);
    renderer.render(scene,camera);
  }

  function render(time) {
    requestAnimationFrame(render);
    if (!visible) return;
    if (!state.inPrologue && state.chapter < 3) return;
    if (state.reduced && !renderDirty) return;
    const delta=Math.min((time-lastTime)/1000||.016,.06); lastTime=time;
    const t=state.reduced?0:time*.001;
    const alpha=state.reduced?1:1-Math.exp(-delta*5);
    if (state.inPrologue) { renderCutscene(t,alpha); currentProgress=targetProgress; renderDirty=false; return; }
    if (camera.view?.enabled) camera.clearViewOffset();
    may.group.visible=false; world.visible=true; particles.visible=true;
    rim.intensity=28; fill.intensity=18;
    currentProgress=mix(currentProgress,targetProgress,alpha);
    const p=state.reduced ? (state.chapter===0 ? 2.4 : 0) : currentProgress;
    const mobile=innerWidth<700;
    const opening=smooth(clamp(p/1.1,0,1));
    const scanPhase=smooth(clamp((p-1.3)/.7,0,1));
    const closing=state.chapter===3;
    const roomVisibility=1-smooth(clamp((p-.6)/.9,0,1));
    cabinet.visible=roomVisibility>.015&&!closing;
    cabinet.scale.setScalar(Math.max(.01,roomVisibility));
    cabinet.position.y=(1-roomVisibility)*-1.5;
    door.rotation.y=1.55+opening*.3;
    plinth.visible=!mobile||p<1.3;
    plinth.material.color.copy(colorNavy).lerp(colorCream,scanPhase*.65);
    ring.visible=p<1.8;
    grid.material.opacity=.16*(1-scanPhase);
    orbit.material.opacity=.3*(1-scanPhase);
    orbit.rotation.z=.3+t*.035;
    scan.material.opacity=scanPhase*.58*(closing?0:1);
    scan.position.set(.05,.3+Math.sin(t*1.2)*.65,0);
    scanLight.intensity=scanPhase*4;
    scanLight.position.copy(scan.position);
    const cameraAngle=mix(.42,-.24,opening);
    cameraDest.set(Math.sin(cameraAngle)*8.8, mix(2.8,2.1,scanPhase),Math.cos(cameraAngle)*8.8);
    cameraTarget.set(0,.45,0);
    if (mobile) {
      world.position.set(.08,-1.65+scanPhase*.25,0);
      cameraDest.multiplyScalar(1.07);
      cameraTarget.y=.9;
      world.scale.setScalar(.56-scanPhase*.08);
    } else {
      world.position.set(2.15-opening*.15,.1,0);
      world.scale.setScalar(.76+scanPhase*.02);
    }
    if (closing) {
      world.position.set(mobile?0:2.1,mobile?-1.2:-.4,0);
      world.scale.setScalar(mobile?.58:.74);
      cameraDest.set(2,2.2,9);
      plinth.visible=false; orbit.material.opacity=.4;
      scan.material.opacity=0; grid.material.opacity=0;
    }
    container.dataset.roomVisible = String(world.visible);
    const parallax=state.reduced?0:.14;
    cameraDest.x+=state.pointer.x*parallax;
    cameraDest.y-=state.pointer.y*parallax*.6;
    camera.position.lerp(cameraDest,alpha);
    camera.lookAt(cameraTarget);
    const spread = opening*(1-scanPhase);
    for (const [name,object] of Object.entries(objects)) {
      vector.copy(object.userData.home);
      const index=Object.keys(objects).indexOf(name);
      if (name==='sneakers') { vector.set(.1,.7+spread*.25,.5); }
      if (name==='headphones') { vector.x+=spread*1.25; vector.y+=spread*.55; vector.z-=spread*.6; }
      if (name==='books') { vector.x-=spread*1; vector.y+=spread*.25; vector.z+=spread*.55; }
      if (name==='phone') { vector.x-=spread*.45; vector.y+=spread*.9; vector.z-=spread*.2; }
      if (scanPhase>0) {
        if (name==='sneakers') vector.lerp(new THREE.Vector3(.1,.65,.5),scanPhase);
        else { vector.x += Math.sign(vector.x||1)*scanPhase*1.4; vector.y -= scanPhase*.8; }
      }
      const isOther=name!=='sneakers';
      object.visible=state.inPrologue || !isOther || scanPhase<.97 || closing;
      const itemScale=state.inPrologue||closing?1:(isOther?mix(1,.3,scanPhase):mix(1,1.3,scanPhase));
      if (state.inPrologue) vector.copy(object.userData.home);
      if (closing) { vector.copy(object.userData.home);vector.x*=1.35;vector.y+=.35; }
      vector.y+=Math.sin(t*.85+index*1.8)*.055*(state.reduced?0:1);
      object.position.lerp(vector,alpha);
      object.scale.setScalar(itemScale);
      if (!state.reduced) object.rotation.y=mix(name==='books'?-.3:-.4,-.8,scanPhase)+Math.sin(t*.3+index)*.09+spread*.4;
      object.rotation.z=(name==='phone'?-.15:name==='books'?.06:-.04)+Math.sin(t*.6+index)*.025;
    }
    ambient.intensity=mix(2.4,3.5,scanPhase);
    key.intensity=mix(5.2,4.5,scanPhase);
    particles.material.opacity=mix(.5,.1,scanPhase);
    particles.rotation.y=t*.012;
    renderer.render(scene,camera);
    container.dataset.drawCalls = String(renderer.info.render.calls);
    renderDirty=false;
  }
  camera.position.set(3.5,2.8,8);
  requestAnimationFrame(render);
  return { onScroll, setReduced:()=>{renderDirty=true;} };
}

// Stand-in miniature for "One day in May's life". Only headphones/books/phone come from the Blender GLB.
// shortcut: May, desk, chair, lamp, apron, clock and wallet are primitive stand-ins; swap for revalue-may-cutscene.glb once it is exported.
function buildMayDiorama(objects) {
  const group = new THREE.Group();
  const room = new THREE.Group(); group.add(room);
  const fadeMaterials = [];
  const mat = (color,extra={}) => { const m = new THREE.MeshStandardMaterial({color,roughness:.75,transparent:true,...extra}); fadeMaterials.push(m); return m; };
  const desk = mat('#d9cdb0'), deskDark = mat('#a99772'), navy = mat('#26346b'), navyDark = mat('#141c3a'), skin = mat('#e3bd98'), hair = mat('#1c1a26');
  const hoodie = mat('#33468c'), gold = mat('#e4b028',{metalness:.35,roughness:.45}), cream = mat('#ebede3'), base = mat('#0e1533',{roughness:.9}), wallet = mat('#4a3426');
  const add = (geometry,material,x,y,z,parent=room) => { const mesh = new THREE.Mesh(geometry,material); mesh.position.set(x,y,z); parent.add(mesh); return mesh; };
  const box = (w,h,d,material,x,y,z,parent) => add(new THREE.BoxGeometry(w,h,d),material,x,y,z,parent);
  const capsule = (r,l,material,x,y,z,parent) => add(new THREE.CapsuleGeometry(r,l,4,10),material,x,y,z,parent);

  add(new THREE.CylinderGeometry(1.7,1.75,.06,48),base,0,-.03,0.2);
  box(1.6,.06,.8,desk,0,.75,0);
  for (const x of [-.74,.74]) for (const z of [-.34,.34]) box(.05,.72,.05,deskDark,x,.36,z);
  box(.5,.05,.48,navy,0,.45,.66);
  box(.5,.62,.05,navy,0,.79,.9);
  for (const x of [-.22,.22]) for (const z of [.45,.87]) box(.04,.43,.04,navyDark,x,.22,z);
  const apron = box(.34,.44,.025,gold,0,.68,.93); apron.rotation.x = .08;
  box(.2,.012,.012,gold,0,.94,.93);

  // May: rounded, faceless stand-in, seated and reading.
  const mayGroup = new THREE.Group(); room.add(mayGroup);
  capsule(.17,.26,hoodie,0,.86,.66,mayGroup).rotation.x = -.18;
  for (const x of [-.09,.09]) {
    capsule(.065,.3,navyDark,x,.53,.45,mayGroup).rotation.x = Math.PI/2;
    capsule(.055,.32,navyDark,x,.27,.28,mayGroup);
  }
  const head = new THREE.Group(); head.position.set(0,1.2,.6); mayGroup.add(head);
  add(new THREE.SphereGeometry(.135,20,14),skin,0,0,0,head);
  const hairCap = add(new THREE.SphereGeometry(.148,20,14,0,Math.PI*2,0,Math.PI*.62),hair,0,.015,.02,head); hairCap.rotation.x = -.35;
  capsule(.06,.12,hair,0,-.08,.12,head);
  const arm = (x) => { const pivot = new THREE.Group(); pivot.position.set(x,1.02,.64); mayGroup.add(pivot); capsule(.05,.28,hoodie,0,-.18,0,pivot); add(new THREE.SphereGeometry(.045,10,8),skin,0,-.36,0,pivot); pivot.rotation.x = -1.05; return pivot; };
  arm(-.2); const rightArm = arm(.2);

  // Desk props: open book, lamp, wallet with few coins, extra books that pile up in shot 02.
  const page = (rz,x) => { const p = box(.2,.008,.28,cream,x,.79,.2); p.rotation.z = rz; };
  page(.12,-.1); page(-.12,.1);
  add(new THREE.CylinderGeometry(.08,.1,.03,16),navyDark,.55,.795,-.25);
  const lampArm = box(.025,.42,.025,navyDark,.5,.99,-.17); lampArm.rotation.set(.35,0,.25);
  const shade = add(new THREE.ConeGeometry(.13,.15,18,1,true),gold,.42,1.16,-.06); shade.rotation.set(.35,0,.3); shade.material.side = THREE.DoubleSide;
  add(new THREE.SphereGeometry(.035,10,8),new THREE.MeshBasicMaterial({color:'#ffe2a8'}),.42,1.1,-.05);
  const walletGroup = new THREE.Group(); walletGroup.position.set(.12,.785,.3); room.add(walletGroup);
  box(.17,.014,.12,wallet,0,0,0,walletGroup);
  const flap = box(.17,.014,.12,wallet,0,.05,-.07,walletGroup); flap.rotation.x = 1.05;
  for (const [x,z] of [[-.04,.02],[.03,-.01]]) add(new THREE.CylinderGeometry(.022,.022,.007,14),gold,x,.011,z,walletGroup);
  const extraBooks = [0,1,2].map(i => { const b = box(.34,.05,.25,[navy,gold,cream][i],-.55,.805+i*.052,.06); b.rotation.y = .15*(i-1); return b; });

  // Reused Blender assets: books and phone fade with the room; the headphones stay the hero object throughout.
  // GLB wrappers are normalised to their `sizes` entry (books 1.55, phone 1.25, headphones 1.4).
  const reuse = (source,native,size,x,y,z,fade) => {
    const copy = source.clone(); copy.position.set(x,y,z); copy.scale.setScalar(size/native);
    if (fade) copy.traverse(node => { if (node.isMesh) { node.material = node.material.clone(); node.material.transparent = true; fadeMaterials.push(node.material); } });
    return copy;
  };
  const books = reuse(objects.books,1.55,.42,-.42,.86,-.18,true); books.rotation.set(0,.4,0); room.add(books);
  const phone = reuse(objects.phone,1.25,.24,-.12,.79,.3,true); phone.rotation.set(-Math.PI/2+.05,0,.4); room.add(phone);
  const hpScale = .34/1.4;
  const headphones = objects.headphones.clone(); headphones.position.set(.62,.86,.2); headphones.scale.setScalar(hpScale); group.add(headphones);

  // Clock lives outside the room so it can circle the headphones in shot 05.
  const clockMaterials = [new THREE.MeshStandardMaterial({color:'#ebede3',roughness:.6,transparent:true}), new THREE.MeshStandardMaterial({color:'#141c3a',roughness:.6,transparent:true})];
  const clock = new THREE.Group(); const clockHome = new THREE.Vector3(.3,.86,-.28); clock.position.copy(clockHome); clock.rotation.y = .7; group.add(clock);
  add(new THREE.CylinderGeometry(.085,.085,.035,24),clockMaterials[0],0,0,0,clock).rotation.x = Math.PI/2;
  add(new THREE.TorusGeometry(.085,.012,8,24),clockMaterials[1],0,0,0,clock);
  const hand = (length,width) => { const pivot = new THREE.Group(); pivot.position.z = .02; clock.add(pivot); box(width,length,.006,clockMaterials[1],0,length/2,0,pivot); return pivot; };
  const minute = hand(.07,.008), hour = hand(.045,.012);

  return { group, room, fadeMaterials, clockMaterials, headphones, hpScale, wallet: walletGroup, clock, clockHome, minute, hour, extraBooks, rightArm, head };
}
