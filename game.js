/* ═══════════════════════════════════════════════════════════════════════════
   NIGHTFALL RUN — TC Industries prototype flight trials
   Three.js r128 (UMD). Single rAF loop, instanced canyon, baked PMREM
   environment, custom bright-pass bloom + ACES composite. No build step.
   ═══════════════════════════════════════════════════════════════════════════ */
(function () {
'use strict';
if (!window.THREE) { window.__nfLoad.fail('Three.js runtime missing.'); return; }

const T = THREE;
const $ = id => document.getElementById(id);
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const rnd = (a, b) => a + Math.random() * (b - a);
const rint = (a, b) => Math.floor(rnd(a, b + 1));
const pick = a => a[Math.floor(Math.random() * a.length)];
const damp = (a, b, l, dt) => lerp(a, b, 1 - Math.exp(-l * dt));

/* ── capability check ─────────────────────────────────────────────────── */
try {
  const c = document.createElement('canvas');
  if (!(c.getContext('webgl2') || c.getContext('webgl'))) throw new Error('no webgl');
} catch (e) {
  window.__nfLoad.fail('WebGL is not available in this browser. Enable hardware acceleration and reload.');
  return;
}
window.__nfLoad.step(56, 'Building canyon…');

/* ── tuning ───────────────────────────────────────────────────────────── */
const HALF_W = 25, CEIL = 27, FLOOR_REL = -15;
const GATES_PER_SECTOR = 12, MAX_SECTOR = 8, TOTAL_GATES = GATES_PER_SECTOR * MAX_SECTOR;
const GATE_GAP = 112;

const DIFF = {
  cadet: { key:'cadet', label:'CADET', speed:74,  gateTime:3.5, start:26, hazard:0.55, gateR:10.4, cells:1.15 },
  pilot: { key:'pilot', label:'PILOT', speed:90,  gateTime:3.0, start:22, hazard:1.00, gateR:9.2,  cells:1.00 },
  ace:   { key:'ace',   label:'ACE',   speed:106, gateTime:2.6, start:19, hazard:1.55, gateR:8.2,  cells:0.9 }
};

const SECTORS = [
  { name:'DOCKYARD SPUR', fog:0x081826, top:0x03070e, hor:0x0d2c3e, glow:0x1b7fc0, neon:[0x22e0ff,0x2f7dff], key:0xa8dcff, rim:0x22e0ff },
  { name:'REFINERY ROW',  fog:0x1a1207, top:0x090503, hor:0x33190a, glow:0xff8a1e, neon:[0xff9d2e,0xffd166], key:0xffd7ad, rim:0xff7a18 },
  { name:'NEON DISTRICT', fog:0x160a1e, top:0x08040f, hor:0x300b34, glow:0xff2f7e, neon:[0xff2f7e,0x9b5cff], key:0xffc9e8, rim:0xff2f7e },
  { name:'COOLANT VEIN',  fog:0x06191a, top:0x02080b, hor:0x08322e, glow:0x2fffc2, neon:[0x2fffc2,0x7dff6b], key:0xc9fff2, rim:0x2fffc2 },
  { name:'FOUNDRY DEEP',  fog:0x1b0a06, top:0x090302, hor:0x3a1109, glow:0xff4d2e, neon:[0xff4d2e,0xffb02e], key:0xffcdb4, rim:0xff4d2e },
  { name:'SIGNAL GRAVE',  fog:0x0a0f1f, top:0x03050e, hor:0x141c42, glow:0x5c7cff, neon:[0x5c7cff,0x22e0ff], key:0xcad8ff, rim:0x5c7cff },
  { name:'BLACK SPILLWAY',fog:0x08120a, top:0x020603, hor:0x0e2812, glow:0x7dff6b, neon:[0x7dff6b,0x2fffc2], key:0xd9ffd2, rim:0x7dff6b },
  { name:'THE LAST GATE', fog:0x12081b, top:0x05020a, hor:0x28123f, glow:0xc86bff, neon:[0xc86bff,0xff2f7e], key:0xead4ff, rim:0xc86bff }
];

const store = {
  get(k, d) { try { const v = localStorage.getItem('nfrun.' + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem('nfrun.' + k, JSON.stringify(v)); } catch (e) {} }
};
let diffKey = store.get('diff', 'pilot'); if (!DIFF[diffKey]) diffKey = 'pilot';

/* ── path (infinite, deterministic) ───────────────────────────────────── */
const pathX = s => Math.sin(s * 0.0031) * 36 + Math.sin(s * 0.00108 + 1.7) * 68 + Math.sin(s * 0.0074 + .4) * 8;
const pathY = s => 19 + Math.sin(s * 0.0021 + .9) * 8.5 + Math.sin(s * 0.0052 + 2.3) * 3.2;
function pathAt(s, out) { return out.set(pathX(s), pathY(s), -s); }

/* ── renderer / scene ─────────────────────────────────────────────────── */
const renderer = new T.WebGLRenderer({ antialias: false, powerPreference: 'high-performance', stencil: false });
const isMobile = matchMedia('(pointer:coarse)').matches;
const DPR_CAP = isMobile ? 1.4 : 1.75;
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, DPR_CAP));
renderer.setSize(innerWidth, innerHeight);
renderer.setClearColor(0x03070d, 1);
renderer.shadowMap.enabled = false;
$('stage').appendChild(renderer.domElement);

const scene = new T.Scene();
scene.fog = new T.FogExp2(SECTORS[0].fog, 0.0062);
const camera = new T.PerspectiveCamera(64, innerWidth / innerHeight, 0.5, 1600);
camera.position.set(0, 26, 40);

const hemi = new T.HemisphereLight(0x9fd0ff, 0x0a1a24, 0.55); scene.add(hemi);
const keyLight = new T.DirectionalLight(SECTORS[0].key, 1.15);
keyLight.position.set(-90, 130, 60); scene.add(keyLight);
const rimLight = new T.DirectionalLight(SECTORS[0].rim, 0.85);
rimLight.position.set(70, 30, -110); scene.add(rimLight);
const engineLight = new T.PointLight(0x35e6ff, 2.4, 46, 2); scene.add(engineLight);
const beaconA = new T.PointLight(0xff9d2e, 0, 120, 2); scene.add(beaconA);
const beaconB = new T.PointLight(0x22e0ff, 0, 120, 2); scene.add(beaconB);

/* ── baked environment (PMREM, generated once) ────────────────────────── */
function bakeEnv() {
  const es = new T.Scene();
  const mk = (c, i) => new T.MeshBasicMaterial({ color: c, side: T.DoubleSide });
  const shell = new T.Mesh(new T.BoxGeometry(60, 40, 60), new T.MeshBasicMaterial({ color: 0x08161f, side: T.BackSide }));
  es.add(shell);
  const panel = (w, h, col, pos, rot) => {
    const m = new T.Mesh(new T.PlaneGeometry(w, h), mk(col));
    m.position.set(pos[0], pos[1], pos[2]); m.rotation.set(rot[0], rot[1], rot[2]); es.add(m);
  };
  panel(48, 48, 0x2b5f80, [0, 19.5, 0], [Math.PI / 2, 0, 0]);      // sky bounce
  panel(30, 16, 0x22e0ff, [-29, 4, 0], [0, Math.PI / 2, 0]);        // cyan wall
  panel(26, 14, 0xff6a2e, [29, 2, -6], [0, -Math.PI / 2, 0]);       // amber wall
  panel(22, 10, 0xff2f7e, [0, 3, -29], [0, 0, 0]);                  // magenta back
  panel(40, 40, 0x040a10, [0, -19.5, 0], [-Math.PI / 2, 0, 0]);     // dark floor
  const pm = new T.PMREMGenerator(renderer);
  pm.compileEquirectangularShader();
  const rt = pm.fromScene(es, 0.04);
  pm.dispose();
  shell.geometry.dispose(); shell.material.dispose();
  return rt.texture;
}
const envMap = bakeEnv();
scene.environment = envMap;

/* ── canvas textures ──────────────────────────────────────────────────── */
function asphaltTex() {
  const c = document.createElement('canvas'); c.width = c.height = 512;
  const g = c.getContext('2d');
  g.fillStyle = '#0a1219'; g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 14000; i++) {
    const v = Math.random();
    g.fillStyle = 'rgba(' + (30 + v * 70 | 0) + ',' + (44 + v * 80 | 0) + ',' + (56 + v * 90 | 0) + ',' + (0.05 + v * 0.16) + ')';
    g.fillRect(Math.random() * 512, Math.random() * 512, 1 + Math.random() * 2, 1 + Math.random() * 2);
  }
  g.strokeStyle = 'rgba(120,160,180,.05)'; g.lineWidth = 1;
  for (let i = 0; i < 26; i++) {
    g.beginPath(); let x = Math.random() * 512, y = Math.random() * 512; g.moveTo(x, y);
    for (let j = 0; j < 5; j++) { x += rnd(-70, 70); y += rnd(-70, 70); g.lineTo(x, y); }
    g.stroke();
  }
  g.strokeStyle = 'rgba(34,224,255,.07)'; g.lineWidth = 2;
  g.strokeRect(0, 0, 512, 512);
  const t = new T.CanvasTexture(c);
  t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(40, 40);
  t.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
  return t;
}
function windowTex() {
  const c = document.createElement('canvas'); c.width = 128; c.height = 256;
  const g = c.getContext('2d'); g.fillStyle = '#050b12'; g.fillRect(0, 0, 128, 256);
  for (let y = 6; y < 250; y += 11) for (let x = 6; x < 122; x += 12) {
    if (Math.random() < 0.42) {
      const warm = Math.random() < .6;
      g.fillStyle = warm ? 'rgba(255,190,110,' + rnd(.35, 1) + ')' : 'rgba(120,220,255,' + rnd(.3, .9) + ')';
      g.fillRect(x, y, 6, 5);
    }
  }
  const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; return t;
}
function decalTex() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 128;
  const g = c.getContext('2d'); g.clearRect(0, 0, 256, 128);
  g.fillStyle = '#22e0ff'; g.fillRect(10, 74, 236, 5);
  g.fillStyle = '#ff9d2e'; g.fillRect(10, 84, 90, 4);
  g.fillStyle = '#eaf6ff'; g.font = '900 46px system-ui,sans-serif'; g.fillText('TC-09', 12, 62);
  g.font = '700 17px system-ui,sans-serif'; g.fillStyle = '#8ea9bb'; g.fillText('NIGHTFALL', 128, 108);
  const t = new T.CanvasTexture(c); return t;
}
function sparkTex() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d');
  const rg = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  rg.addColorStop(0, 'rgba(255,255,255,1)'); rg.addColorStop(.35, 'rgba(255,255,255,.55)');
  rg.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = rg; g.fillRect(0, 0, 64, 64);
  return new T.CanvasTexture(c);
}
const TEX_ASPHALT = asphaltTex(), TEX_WINDOW = windowTex(), TEX_DECAL = decalTex(), TEX_SPARK = sparkTex();

/* ── sky dome ─────────────────────────────────────────────────────────── */
const skyUni = {
  uTop: { value: new T.Color(SECTORS[0].top) },
  uHor: { value: new T.Color(SECTORS[0].hor) },
  uGlow: { value: new T.Color(SECTORS[0].glow) },
  uTime: { value: 0 }
};
const sky = new T.Mesh(
  new T.SphereGeometry(900, 32, 20),
  new T.ShaderMaterial({
    side: T.BackSide, depthWrite: false, fog: false, uniforms: skyUni,
    vertexShader: `varying vec3 vD; void main(){ vD=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader: `
      varying vec3 vD; uniform vec3 uTop,uHor,uGlow; uniform float uTime;
      float h3(vec3 p){ p=fract(p*0.3183099+vec3(.11,.27,.43)); p*=17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
      void main(){
        vec3 d=normalize(vD);
        float up=clamp(d.y*0.5+0.5,0.0,1.0);
        vec3 col=mix(uHor,uTop,pow(up,0.72));
        col+=uGlow*pow(1.0-abs(d.y),9.0)*0.55;
        vec3 g=floor(d*270.0);
        float s=h3(g);
        float star=smoothstep(0.9972,1.0,s)*(0.55+0.45*sin(uTime*2.2+s*90.0));
        col+=vec3(0.85,0.93,1.0)*star*smoothstep(-0.02,0.25,d.y);
        vec3 md=normalize(vec3(-0.42,0.55,0.72));
        float m=dot(d,md);
        col+=vec3(0.82,0.88,1.0)*smoothstep(0.99935,0.99965,m)*1.6;
        col+=vec3(0.35,0.45,0.62)*pow(max(m,0.0),300.0)*0.5;
        gl_FragColor=vec4(col,1.0);
      }`
  })
);
sky.frustumCulled = false; scene.add(sky);

/* ── ground ───────────────────────────────────────────────────────────── */
const ground = new T.Mesh(
  new T.PlaneGeometry(1600, 1600),
  new T.MeshStandardMaterial({
    map: TEX_ASPHALT, color: 0x2a3d4a, roughness: 0.34, metalness: 0.82, envMapIntensity: 1.35
  })
);
ground.rotation.x = -Math.PI / 2; ground.position.y = 0; scene.add(ground);

/* ── shared materials ─────────────────────────────────────────────────── */
const matWall = new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.88, metalness: 0.22, envMapIntensity: 0.55 });
const matNeon = new T.MeshBasicMaterial({ color: 0xffffff, toneMapped: false, fog: true });
const matSteel = new T.MeshStandardMaterial({ color: 0x39505f, roughness: 0.42, metalness: 0.9, envMapIntensity: 1.1 });
const matDark = new T.MeshStandardMaterial({ color: 0x131e26, roughness: 0.7, metalness: 0.55 });
const matTower = new T.MeshStandardMaterial({ map: TEX_WINDOW, color: 0x22303c, roughness: 0.8, metalness: 0.3, emissive: 0xffffff, emissiveMap: TEX_WINDOW, emissiveIntensity: 0.9 });

/* ── instanced canyon ─────────────────────────────────────────────────── */
const WALL_N = 132, WALL_STEP = 17;
const wallGeo = new T.BoxGeometry(1, 1, 1);
const walls = new T.InstancedMesh(wallGeo, matWall, WALL_N);
walls.instanceMatrix.setUsage(T.DynamicDrawUsage); walls.frustumCulled = false; scene.add(walls);

const NEON_N = WALL_N * 2;
const neonGeo = new T.BoxGeometry(1, 1, 1);
const neons = new T.InstancedMesh(neonGeo, matNeon, NEON_N);
neons.instanceMatrix.setUsage(T.DynamicDrawUsage); neons.frustumCulled = false; scene.add(neons);

const GREE_N = 200;
const greebles = new T.InstancedMesh(new T.BoxGeometry(1, 1, 1), matSteel, GREE_N);
greebles.instanceMatrix.setUsage(T.DynamicDrawUsage); greebles.frustumCulled = false; scene.add(greebles);

const LANE_N = 120;
const lanes = new T.InstancedMesh(new T.BoxGeometry(1, 1, 1), matNeon, LANE_N);
lanes.instanceMatrix.setUsage(T.DynamicDrawUsage); lanes.frustumCulled = false; scene.add(lanes);

const TOWER_N = 54;
const towers = new T.InstancedMesh(new T.BoxGeometry(1, 1, 1), matTower, TOWER_N);
towers.instanceMatrix.setUsage(T.DynamicDrawUsage); towers.frustumCulled = false; scene.add(towers);

const dummy = new T.Object3D();
const tmpC = new T.Color();
const wallData = [], neonData = [], greeData = [], laneData = [], towerData = [];
let palette = { neon: [new T.Color(SECTORS[0].neon[0]), new T.Color(SECTORS[0].neon[1])] };

function placeWall(i, s) {
  const side = i % 2 === 0 ? -1 : 1;
  const w = rnd(15, 30), h = rnd(42, 155), d = WALL_STEP * rnd(1.05, 1.5);
  const off = HALF_W + rnd(4, 16) + w * 0.5;
  const px = pathX(s) + side * off, pz = -s;
  const yaw = Math.atan2(pathX(s + 6) - pathX(s - 6), 12);
  dummy.position.set(px, h * 0.5 - rnd(2, 8), pz);
  dummy.rotation.set(0, yaw, rnd(-0.02, 0.02));
  dummy.scale.set(w, h, d);
  dummy.updateMatrix(); walls.setMatrixAt(i, dummy.matrix);
  const shade = rnd(0.32, 0.72);
  tmpC.setRGB(shade * 0.42, shade * 0.56, shade * 0.68);
  walls.setColorAt(i, tmpC);
  wallData[i] = { s, side, off, w, h, px, pz, yaw };

  for (let k = 0; k < 2; k++) {
    const ni = i * 2 + k;
    const vert = Math.random() < 0.3;
    const yy = rnd(6, Math.min(h - 6, 96));
    const len = vert ? rnd(10, 30) : d * rnd(0.5, 0.92);
    const nx = px - side * (w * 0.5 + 0.35);
    dummy.position.set(nx, yy, pz + (vert ? rnd(-d * .3, d * .3) : 0));
    dummy.rotation.set(0, yaw, 0);
    dummy.scale.set(0.34, vert ? len : 0.42, vert ? 0.42 : len);
    dummy.updateMatrix(); neons.setMatrixAt(ni, dummy.matrix);
    const col = palette.neon[Math.random() < 0.72 ? 0 : 1];
    neons.setColorAt(ni, col);
    neonData[ni] = { s, i: ni };
  }
}
function placeGreeble(i, s) {
  const side = Math.random() < .5 ? -1 : 1;
  const off = HALF_W + rnd(1, 7);
  const px = pathX(s) + side * off, pz = -s;
  const yaw = Math.atan2(pathX(s + 6) - pathX(s - 6), 12);
  const h = rnd(3, 26);
  dummy.position.set(px, h * 0.5 + rnd(0, 40), pz);
  dummy.rotation.set(rnd(-.1, .1), yaw, rnd(-.1, .1));
  dummy.scale.set(rnd(1.2, 4.5), h, rnd(1.2, 5));
  dummy.updateMatrix(); greebles.setMatrixAt(i, dummy.matrix);
  greeData[i] = { s };
}
function placeLane(i, s) {
  const side = i % 2 === 0 ? -1 : 1;
  const px = pathX(s) + side * (HALF_W - 1.2);
  const yaw = Math.atan2(pathX(s + 6) - pathX(s - 6), 12);
  dummy.position.set(px, 0.16, -s);
  dummy.rotation.set(0, yaw, 0);
  dummy.scale.set(0.5, 0.12, 12);
  dummy.updateMatrix(); lanes.setMatrixAt(i, dummy.matrix);
  lanes.setColorAt(i, palette.neon[0]);
  laneData[i] = { s };
}
function placeTower(i, s) {
  const side = Math.random() < .5 ? -1 : 1;
  const off = rnd(150, 430);
  const w = rnd(24, 62), h = rnd(90, 300);
  dummy.position.set(pathX(s) + side * off, h * 0.5 - 6, -s + rnd(-40, 40));
  dummy.rotation.set(0, rnd(0, Math.PI), 0);
  dummy.scale.set(w, h, w * rnd(.7, 1.3));
  dummy.updateMatrix(); towers.setMatrixAt(i, dummy.matrix);
  towerData[i] = { s };
}
function initCanyon() {
  for (let i = 0; i < WALL_N; i++) placeWall(i, Math.floor(i / 2) * WALL_STEP - 120);
  for (let i = 0; i < GREE_N; i++) placeGreeble(i, rnd(-120, 1500));
  for (let i = 0; i < LANE_N; i++) placeLane(i, Math.floor(i / 2) * 22 - 120);
  for (let i = 0; i < TOWER_N; i++) placeTower(i, rnd(-200, 2200));
  walls.instanceMatrix.needsUpdate = true; walls.instanceColor.needsUpdate = true;
  neons.instanceMatrix.needsUpdate = true; neons.instanceColor.needsUpdate = true;
  greebles.instanceMatrix.needsUpdate = true;
  lanes.instanceMatrix.needsUpdate = true; lanes.instanceColor.needsUpdate = true;
  towers.instanceMatrix.needsUpdate = true;
}
initCanyon();

/* ── gantries + floodlights (recycled groups) ─────────────────────────── */
const rayMat = new T.ShaderMaterial({
  transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide, fog: false,
  uniforms: { uColor: { value: new T.Color(0xffc27a) }, uTime: { value: 0 }, uOpacity: { value: 0.24 } },
  vertexShader: `varying vec2 vUv; varying vec3 vN; varying vec3 vV;
    void main(){ vUv=uv; vN=normalize(normalMatrix*normal);
      vec4 mv=modelViewMatrix*vec4(position,1.0); vV=normalize(-mv.xyz);
      gl_Position=projectionMatrix*mv; }`,
  fragmentShader: `varying vec2 vUv; varying vec3 vN; varying vec3 vV;
    uniform vec3 uColor; uniform float uTime,uOpacity;
    void main(){
      float edge=pow(1.0-abs(dot(normalize(vN),normalize(vV))),1.6);
      float fall=smoothstep(0.0,0.42,vUv.y)*smoothstep(1.0,0.55,vUv.y);
      float flick=0.86+0.14*sin(uTime*7.0+vUv.x*22.0);
      gl_FragColor=vec4(uColor, edge*fall*uOpacity*flick);
    }`
});
function makeGantry() {
  const g = new T.Group();
  const postGeo = new T.BoxGeometry(1.6, 46, 1.6);
  const beamGeo = new T.BoxGeometry(HALF_W * 2 + 12, 2.2, 2.4);
  const l = new T.Mesh(postGeo, matSteel); l.position.set(-HALF_W - 5, 23, 0); g.add(l);
  const r = new T.Mesh(postGeo, matSteel); r.position.set(HALF_W + 5, 23, 0); g.add(r);
  const b = new T.Mesh(beamGeo, matSteel); b.position.set(0, 45, 0); g.add(b);
  const stripMat = new T.MeshBasicMaterial({ color: 0x22e0ff, toneMapped: false });
  const strip = new T.Mesh(new T.BoxGeometry(HALF_W * 2 + 10, 0.4, 0.5), stripMat);
  strip.position.set(0, 43.4, 1.2); g.add(strip);
  g.userData.strip = stripMat;
  for (let i = -2; i <= 2; i++) {
    const lampMat = new T.MeshBasicMaterial({ color: 0xffcf94, toneMapped: false });
    const lamp = new T.Mesh(new T.BoxGeometry(1.5, 0.5, 1.5), lampMat);
    lamp.position.set(i * 11, 43.2, 0); g.add(lamp);
    const cone = new T.Mesh(new T.ConeGeometry(7.5, 34, 14, 1, true), rayMat);
    cone.position.set(i * 11, 26, 0); cone.rotation.x = Math.PI; g.add(cone);
  }
  return g;
}
const gantries = [];
for (let i = 0; i < 7; i++) { const g = makeGantry(); g.userData.s = i * 210; scene.add(g); gantries.push(g); }

function makeFlood() {
  const g = new T.Group();
  const pole = new T.Mesh(new T.CylinderGeometry(0.5, 0.8, 34, 6), matSteel);
  pole.position.y = 17; g.add(pole);
  const headMat = new T.MeshBasicMaterial({ color: 0xffd9a0, toneMapped: false });
  const head = new T.Mesh(new T.BoxGeometry(3.2, 1.4, 2.2), headMat);
  head.position.y = 34; g.add(head);
  const cone = new T.Mesh(new T.ConeGeometry(16, 46, 16, 1, true), rayMat);
  cone.position.set(0, 12, 0); cone.rotation.x = Math.PI; cone.rotation.z = 0.22; g.add(cone);
  g.userData.head = headMat;
  return g;
}
const floods = [];
for (let i = 0; i < 10; i++) { const f = makeFlood(); f.userData.s = i * 132 + 60; f.userData.side = i % 2 ? 1 : -1; scene.add(f); floods.push(f); }

/* ── rain + embers (GPU driven) ───────────────────────────────────────── */
const RAIN_N = isMobile ? 700 : 1500;
const rainPos = new Float32Array(RAIN_N * 6), rainTip = new Float32Array(RAIN_N * 2);
for (let i = 0; i < RAIN_N; i++) {
  const x = rnd(-110, 110), y = rnd(-70, 70), z = rnd(-110, 110);
  rainPos[i * 6] = x; rainPos[i * 6 + 1] = y; rainPos[i * 6 + 2] = z;
  rainPos[i * 6 + 3] = x; rainPos[i * 6 + 4] = y; rainPos[i * 6 + 5] = z;
  rainTip[i * 2] = 0; rainTip[i * 2 + 1] = 1;
}
const rainGeo = new T.BufferGeometry();
rainGeo.setAttribute('position', new T.BufferAttribute(rainPos, 3));
rainGeo.setAttribute('aTip', new T.BufferAttribute(rainTip, 1));
const rainUni = { uTime: { value: 0 }, uCam: { value: new T.Vector3() }, uSpeed: { value: 62 }, uColor: { value: new T.Color(0x9fe4ff) }, uBoost: { value: 0 } };
const rain = new T.LineSegments(rainGeo, new T.ShaderMaterial({
  transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: rainUni,
  vertexShader: `attribute float aTip; uniform float uTime,uSpeed,uBoost; uniform vec3 uCam; varying float vA;
    void main(){
      vec3 p=position;
      float sp=uSpeed*(0.7+0.6*fract(p.x*0.37))*(1.0+uBoost*0.8);
      p.y=mod(p.y-uTime*sp+70.0,140.0)-70.0;
      p.x+=sin(uTime*0.4+p.z*0.05)*3.0;
      p+=aTip*vec3(1.1,-2.4-uBoost*5.0,0.0);
      p+=uCam;
      vec4 mv=modelViewMatrix*vec4(p,1.0);
      float d=-mv.z;
      vA=smoothstep(190.0,30.0,d)*smoothstep(3.0,14.0,d);
      gl_Position=projectionMatrix*mv;
    }`,
  fragmentShader: `uniform vec3 uColor; varying float vA;
    void main(){ gl_FragColor=vec4(uColor, vA*0.30); }`
}));
rain.frustumCulled = false; scene.add(rain);

const EMB_N = isMobile ? 260 : 520;
const embPos = new Float32Array(EMB_N * 3), embSeed = new Float32Array(EMB_N);
for (let i = 0; i < EMB_N; i++) {
  embPos[i * 3] = rnd(-90, 90); embPos[i * 3 + 1] = rnd(-40, 60); embPos[i * 3 + 2] = rnd(-90, 90);
  embSeed[i] = Math.random();
}
const embGeo = new T.BufferGeometry();
embGeo.setAttribute('position', new T.BufferAttribute(embPos, 3));
embGeo.setAttribute('aSeed', new T.BufferAttribute(embSeed, 1));
const embUni = { uTime: { value: 0 }, uCam: { value: new T.Vector3() }, uPR: { value: renderer.getPixelRatio() }, uColor: { value: new T.Color(0xffb066) } };
const embers = new T.Points(embGeo, new T.ShaderMaterial({
  transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: embUni,
  vertexShader: `attribute float aSeed; uniform float uTime,uPR; uniform vec3 uCam; varying float vA;
    void main(){
      vec3 p=position;
      p.y=mod(p.y+uTime*(1.4+aSeed*3.0)+40.0,100.0)-40.0;
      p.x+=sin(uTime*0.5+aSeed*30.0)*4.0;
      p.z+=cos(uTime*0.4+aSeed*22.0)*4.0;
      p+=uCam;
      vec4 mv=modelViewMatrix*vec4(p,1.0);
      float d=-mv.z;
      vA=smoothstep(170.0,20.0,d)*smoothstep(4.0,16.0,d)*(0.35+0.65*aSeed);
      gl_PointSize=(1.6+aSeed*3.4)*uPR*(70.0/max(d,1.0));
      gl_Position=projectionMatrix*mv;
    }`,
  fragmentShader: `uniform vec3 uColor; varying float vA;
    void main(){ vec2 c=gl_PointCoord-0.5; float a=smoothstep(0.5,0.0,length(c));
      gl_FragColor=vec4(uColor,a*vA*0.75); }`
}));
embers.frustumCulled = false; scene.add(embers);

/* ── particle burst pool ──────────────────────────────────────────────── */
const P_MAX = 420;
const pPos = new Float32Array(P_MAX * 3), pCol = new Float32Array(P_MAX * 3), pSize = new Float32Array(P_MAX);
const parts = [];
for (let i = 0; i < P_MAX; i++) parts.push({ life: 0, max: 1, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, r: 1, g: 1, b: 1, s: 1, drag: 2 });
let pAlive = 0;
const partGeo = new T.BufferGeometry();
partGeo.setAttribute('position', new T.BufferAttribute(pPos, 3));
partGeo.setAttribute('aColor', new T.BufferAttribute(pCol, 3));
partGeo.setAttribute('aSize', new T.BufferAttribute(pSize, 1));
partGeo.setDrawRange(0, 0);
const partUni = { uPR: { value: renderer.getPixelRatio() }, uMap: { value: TEX_SPARK } };
const partMesh = new T.Points(partGeo, new T.ShaderMaterial({
  transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: partUni,
  vertexShader: `attribute vec3 aColor; attribute float aSize; uniform float uPR; varying vec3 vC;
    void main(){ vC=aColor; vec4 mv=modelViewMatrix*vec4(position,1.0);
      gl_PointSize=aSize*uPR*(220.0/max(-mv.z,1.0)); gl_Position=projectionMatrix*mv; }`,
  fragmentShader: `uniform sampler2D uMap; varying vec3 vC;
    void main(){ float a=texture2D(uMap,gl_PointCoord).a; gl_FragColor=vec4(vC,a); }`
}));
partMesh.frustumCulled = false; scene.add(partMesh);

function burst(x, y, z, n, col, spd, life, size) {
  const c = new T.Color(col);
  for (let i = 0; i < n && pAlive < P_MAX; i++) {
    const p = parts[pAlive++];
    const a = rnd(0, Math.PI * 2), e = rnd(-1, 1), r = Math.sqrt(1 - e * e);
    const v = rnd(spd * 0.3, spd);
    p.x = x; p.y = y; p.z = z;
    p.vx = Math.cos(a) * r * v; p.vy = e * v; p.vz = Math.sin(a) * r * v;
    p.life = p.max = life * rnd(0.6, 1.2);
    p.r = c.r; p.g = c.g; p.b = c.b; p.s = (size || 1) * rnd(0.6, 1.5); p.drag = rnd(1.4, 3.2);
  }
}
function updateParts(dt) {
  for (let i = pAlive - 1; i >= 0; i--) {
    const p = parts[i];
    p.life -= dt;
    if (p.life <= 0) { const last = parts[pAlive - 1]; parts[pAlive - 1] = p; parts[i] = last; pAlive--; continue; }
    const k = Math.exp(-p.drag * dt);
    p.vx *= k; p.vy *= k; p.vz *= k; p.vy -= 5 * dt;
    p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
  }
  for (let i = 0; i < pAlive; i++) {
    const p = parts[i], f = p.life / p.max;
    pPos[i * 3] = p.x; pPos[i * 3 + 1] = p.y; pPos[i * 3 + 2] = p.z;
    pCol[i * 3] = p.r * f; pCol[i * 3 + 1] = p.g * f; pCol[i * 3 + 2] = p.b * f;
    pSize[i] = p.s * (0.4 + f * 0.9);
  }
  partGeo.setDrawRange(0, pAlive);
  partGeo.attributes.position.needsUpdate = true;
  partGeo.attributes.aColor.needsUpdate = true;
  partGeo.attributes.aSize.needsUpdate = true;
}

/* ── craft ────────────────────────────────────────────────────────────── */
function buildCraft() {
  const g = new T.Group();
  const hull = new T.MeshStandardMaterial({ color: 0x20323f, roughness: 0.26, metalness: 0.98, envMapIntensity: 1.5 });
  const trim = new T.MeshStandardMaterial({ color: 0x0d161d, roughness: 0.5, metalness: 0.85, envMapIntensity: 1.0 });
  const glass = new T.MeshStandardMaterial({ color: 0x0d2c38, roughness: 0.06, metalness: 0.35, transparent: true, opacity: 0.62, envMapIntensity: 2.2 });
  const glowC = new T.MeshBasicMaterial({ color: 0x35e6ff, toneMapped: false });
  const glowA = new T.MeshBasicMaterial({ color: 0xff9d2e, toneMapped: false });

  const prof = [];
  const P = [[-2.3, .18], [-2.0, .55], [-1.2, .82], [-.2, .92], [.8, .8], [1.7, .5], [2.4, .18], [2.65, .02]];
  P.forEach(p => prof.push(new T.Vector2(p[1], p[0])));
  const fuse = new T.Mesh(new T.LatheGeometry(prof, 20), hull);
  fuse.rotation.x = Math.PI / 2; g.add(fuse);

  const spine = new T.Mesh(new T.BoxGeometry(.22, .18, 4.2), trim);
  spine.position.set(0, .82, -.2); g.add(spine);

  const canopy = new T.Mesh(new T.SphereGeometry(.62, 18, 12), glass);
  canopy.scale.set(.92, .62, 1.75); canopy.position.set(0, .48, .72); g.add(canopy);

  const wingGeo = new T.BoxGeometry(3.3, .16, 1.5);
  [-1, 1].forEach(s => {
    const w = new T.Mesh(wingGeo, hull);
    w.position.set(s * 2.1, -.05, -.45); w.rotation.y = s * 0.26; w.rotation.z = -s * 0.07; g.add(w);
    const edge = new T.Mesh(new T.BoxGeometry(3.2, .07, .16), glowC);
    edge.position.set(s * 2.15, .04, -1.05); edge.rotation.y = s * 0.26; g.add(edge);
    const tip = new T.Mesh(new T.BoxGeometry(.28, .5, 1.1), trim);
    tip.position.set(s * 3.6, .18, -.75); tip.rotation.y = s * 0.26; g.add(tip);
    const tipLight = new T.Mesh(new T.BoxGeometry(.3, .12, .3), s < 0 ? glowA : glowC);
    tipLight.position.set(s * 3.62, .45, -.75); g.add(tipLight);
    const dec = new T.Mesh(new T.PlaneGeometry(2.4, 1.2), new T.MeshBasicMaterial({ map: TEX_DECAL, transparent: true, opacity: .9, toneMapped: false }));
    dec.rotation.x = -Math.PI / 2; dec.rotation.z = s < 0 ? Math.PI : 0;
    dec.position.set(s * 2.0, .05, -.4); g.add(dec);
  });

  const fin = new T.Mesh(new T.BoxGeometry(.16, 1.15, 1.3), hull);
  fin.position.set(0, .78, -1.75); fin.rotation.x = -.22; g.add(fin);
  const finEdge = new T.Mesh(new T.BoxGeometry(.2, .1, 1.2), glowA);
  finEdge.position.set(0, 1.3, -1.85); g.add(finEdge);

  const exhausts = [];
  [-1, 1].forEach(s => {
    const nac = new T.Mesh(new T.CylinderGeometry(.46, .52, 2.1, 14), trim);
    nac.rotation.x = Math.PI / 2; nac.position.set(s * 1.05, -.02, -1.5); g.add(nac);
    const ring = new T.Mesh(new T.TorusGeometry(.46, .07, 6, 16), glowC);
    ring.position.set(s * 1.05, -.02, -2.5); g.add(ring);
    const core = new T.Mesh(new T.CircleGeometry(.4, 16), new T.MeshBasicMaterial({ color: 0xd8fbff, toneMapped: false }));
    core.position.set(s * 1.05, -.02, -2.52); core.rotation.y = Math.PI; g.add(core);
    const plume = new T.Mesh(new T.ConeGeometry(.42, 4.2, 12, 1, true), new T.ShaderMaterial({
      transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide, fog: false,
      uniforms: { uColor: { value: new T.Color(0x4fe9ff) }, uInt: { value: 1 } },
      vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
      fragmentShader: `varying vec2 vUv; uniform vec3 uColor; uniform float uInt;
        void main(){ float f=pow(vUv.y,1.6)*smoothstep(1.0,0.7,vUv.y);
          gl_FragColor=vec4(uColor,f*0.55*uInt); }`
    }));
    plume.rotation.x = -Math.PI / 2; plume.position.set(s * 1.05, -.02, -4.6); g.add(plume);
    exhausts.push(plume);
  });

  const belly = new T.Mesh(new T.BoxGeometry(1.1, .1, 2.6), glowC);
  belly.position.set(0, -.85, -.1); g.add(belly);

  g.userData = { exhausts, glowC, glowA, hull };
  return g;
}
const craft = buildCraft();
scene.add(craft);

const shadowBlob = new T.Mesh(new T.PlaneGeometry(9, 12), new T.MeshBasicMaterial({
  map: TEX_SPARK, color: 0x000000, transparent: true, opacity: .5, depthWrite: false
}));
shadowBlob.rotation.x = -Math.PI / 2; shadowBlob.position.y = 0.08; scene.add(shadowBlob);

/* ── gates ────────────────────────────────────────────────────────────── */
const gateFieldMat = () => new T.ShaderMaterial({
  transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide, fog: false,
  uniforms: { uColor: { value: new T.Color(0x22e0ff) }, uTime: { value: 0 }, uHit: { value: 0 }, uMiss: { value: 0 } },
  vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
  fragmentShader: `varying vec2 vUv; uniform vec3 uColor; uniform float uTime,uHit,uMiss;
    void main(){
      vec2 c=vUv-0.5; float r=length(c)*2.0;
      float rings=0.5+0.5*sin(r*26.0-uTime*3.4);
      float grid=smoothstep(0.86,1.0,max(abs(sin(c.x*40.0)),abs(sin(c.y*40.0))));
      float edge=smoothstep(1.0,0.72,r);
      float a=(rings*0.16+grid*0.12)*edge;
      a+=uHit*edge*0.55;
      vec3 col=mix(uColor, vec3(1.0,0.25,0.3), uMiss);
      gl_FragColor=vec4(col, a*(1.0-uMiss*0.55));
    }`
});
function makeGate() {
  const g = new T.Group();
  const ringMat = new T.MeshBasicMaterial({ color: 0x22e0ff, toneMapped: false });
  const ring = new T.Mesh(new T.TorusGeometry(9, .34, 8, 44), ringMat); g.add(ring);
  const inner = new T.Mesh(new T.TorusGeometry(9, .1, 6, 44), new T.MeshBasicMaterial({ color: 0xffffff, toneMapped: false, transparent: true, opacity: .85 }));
  g.add(inner);
  const field = new T.Mesh(new T.CircleGeometry(8.8, 40), gateFieldMat()); g.add(field);
  const frameMat = matSteel;
  [-1, 1].forEach(s => {
    const post = new T.Mesh(new T.BoxGeometry(.8, 13, .8), frameMat);
    post.position.set(s * 9.4, -6.5, 0); g.add(post);
    const cap = new T.Mesh(new T.BoxGeometry(1.3, .5, 1.3), ringMat);
    cap.position.set(s * 9.4, -12.8, 0); g.add(cap);
  });
  const pulse = new T.Mesh(new T.TorusGeometry(9, .18, 6, 40), new T.MeshBasicMaterial({ color: 0xffffff, toneMapped: false, transparent: true, opacity: 0 }));
  g.add(pulse);
  const pool = new T.Mesh(new T.PlaneGeometry(26, 26), new T.MeshBasicMaterial({
    map: TEX_SPARK, color: 0x22e0ff, transparent: true, opacity: .22, blending: T.AdditiveBlending, depthWrite: false
  }));
  pool.rotation.x = -Math.PI / 2; g.userData.pool = pool; scene.add(pool);
  g.userData = Object.assign(g.userData, { ring, ringMat, inner, field, pulse, pool, state: 'pending', s: 0, ox: 0, oy: 0, r: 9, pulseT: 0 });
  return g;
}
const gates = [];
for (let i = 0; i < 13; i++) { const g = makeGate(); scene.add(g); gates.push(g); }

/* ── cells ────────────────────────────────────────────────────────────── */
function makeCell() {
  const g = new T.Group();
  const core = new T.Mesh(new T.OctahedronGeometry(1.05, 0), new T.MeshStandardMaterial({
    color: 0x7dff6b, emissive: 0x7dff6b, emissiveIntensity: 2.2, roughness: .2, metalness: .6, toneMapped: false
  }));
  g.add(core);
  const halo = new T.Mesh(new T.PlaneGeometry(6, 6), new T.MeshBasicMaterial({
    map: TEX_SPARK, color: 0x9dff8a, transparent: true, opacity: .5, blending: T.AdditiveBlending, depthWrite: false
  }));
  g.add(halo);
  const cage = new T.Mesh(new T.TorusGeometry(1.7, .06, 5, 20), new T.MeshBasicMaterial({ color: 0xd6ffcc, toneMapped: false, transparent: true, opacity: .7 }));
  cage.rotation.x = Math.PI / 2; g.add(cage);
  g.userData = { core, halo, cage, s: 0, ox: 0, oy: 0, alive: true, ph: rnd(0, 6.28) };
  return g;
}
const cells = [];
for (let i = 0; i < 26; i++) { const c = makeCell(); scene.add(c); cells.push(c); }

/* ── hazards ──────────────────────────────────────────────────────────── */
function makeHazard() {
  const g = new T.Group();
  const body = new T.MeshStandardMaterial({ color: 0x2a1a20, roughness: .45, metalness: .85, envMapIntensity: 1.1 });
  const hot = new T.MeshBasicMaterial({ color: 0xff3b30, toneMapped: false });
  const drone = new T.Group();
  const hull = new T.Mesh(new T.BoxGeometry(2.6, 1.1, 2.6), body); drone.add(hull);
  const eye = new T.Mesh(new T.SphereGeometry(.42, 10, 8), hot); eye.position.set(0, 0, 1.4); drone.add(eye);
  [-1, 1].forEach(s => {
    const arm = new T.Mesh(new T.BoxGeometry(3.4, .2, .3), body); arm.position.set(0, .5, s * 1.1); drone.add(arm);
    const rotor = new T.Mesh(new T.TorusGeometry(1.0, .08, 5, 18), hot);
    rotor.rotation.x = Math.PI / 2; rotor.position.set(s * 1.7, .6, 0); drone.add(rotor);
  });
  g.add(drone);
  const bar = new T.Group();
  const rod = new T.Mesh(new T.BoxGeometry(19, .7, .7), body); bar.add(rod);
  for (let i = -3; i <= 3; i++) {
    const lamp = new T.Mesh(new T.BoxGeometry(.9, .9, .9), hot); lamp.position.set(i * 3, 0, 0); bar.add(lamp);
  }
  bar.visible = false; g.add(bar);
  const mine = new T.Group();
  const ball = new T.Mesh(new T.IcosahedronGeometry(1.7, 0), body); mine.add(ball);
  for (let i = 0; i < 8; i++) {
    const a = i / 8 * Math.PI * 2;
    const sp = new T.Mesh(new T.ConeGeometry(.3, 1.5, 5), hot);
    sp.position.set(Math.cos(a) * 2.1, Math.sin(a) * 2.1, 0); sp.rotation.z = a - Math.PI / 2; mine.add(sp);
  }
  mine.visible = false; g.add(mine);
  const halo = new T.Mesh(new T.PlaneGeometry(9, 9), new T.MeshBasicMaterial({
    map: TEX_SPARK, color: 0xff3b30, transparent: true, opacity: .3, blending: T.AdditiveBlending, depthWrite: false
  }));
  g.add(halo);
  g.userData = { drone, bar, mine, halo, hot, s: 0, ox: 0, oy: 0, kind: 'drone', ph: rnd(0, 6.28), alive: true, r: 3.2 };
  return g;
}
const hazards = [];
for (let i = 0; i < 14; i++) { const h = makeHazard(); scene.add(h); hazards.push(h); }

/* ── post-processing ──────────────────────────────────────────────────── */
const quadCam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
const quadGeo = new T.PlaneGeometry(2, 2);
const halfType = renderer.capabilities.isWebGL2 ? T.HalfFloatType : T.UnsignedByteType;
function makeRT(w, h, depth) {
  const rt = new T.WebGLRenderTarget(Math.max(2, w | 0), Math.max(2, h | 0), {
    minFilter: T.LinearFilter, magFilter: T.LinearFilter, format: T.RGBAFormat,
    type: halfType, depthBuffer: !!depth, stencilBuffer: false
  });
  rt.texture.generateMipmaps = false;
  return rt;
}
let rtScene, rtA, rtB, rtC, rtD;
const brightMat = new T.ShaderMaterial({
  uniforms: { tSrc: { value: null }, uThresh: { value: 0.72 }, uKnee: { value: 0.42 } },
  vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.0,1.0); }`,
  fragmentShader: `varying vec2 vUv; uniform sampler2D tSrc; uniform float uThresh,uKnee;
    void main(){ vec3 c=texture2D(tSrc,vUv).rgb;
      float l=dot(c,vec3(0.2126,0.7152,0.0722));
      float s=smoothstep(uThresh,uThresh+uKnee,l);
      gl_FragColor=vec4(c*s,1.0); }`
});
const blurMat = new T.ShaderMaterial({
  uniforms: { tSrc: { value: null }, uDir: { value: new T.Vector2(1, 0) }, uRes: { value: new T.Vector2() } },
  vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.0,1.0); }`,
  fragmentShader: `varying vec2 vUv; uniform sampler2D tSrc; uniform vec2 uDir,uRes;
    void main(){
      vec2 t=uDir/uRes;
      vec3 s=texture2D(tSrc,vUv).rgb*0.227027;
      s+=texture2D(tSrc,vUv+t*1.3846).rgb*0.316216;
      s+=texture2D(tSrc,vUv-t*1.3846).rgb*0.316216;
      s+=texture2D(tSrc,vUv+t*3.2308).rgb*0.070270;
      s+=texture2D(tSrc,vUv-t*3.2308).rgb*0.070270;
      gl_FragColor=vec4(s,1.0);
    }`
});
const compMat = new T.ShaderMaterial({
  uniforms: {
    tScene: { value: null }, tBloom: { value: null }, tWide: { value: null },
    uRes: { value: new T.Vector2() }, uTime: { value: 0 }, uBloom: { value: 0.9 },
    uBoost: { value: 0 }, uDamage: { value: 0 }, uFlash: { value: 0 }, uGrain: { value: 0.045 },
    uFade: { value: 0 }, uTint: { value: new T.Color(0x22e0ff) }
  },
  vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.0,1.0); }`,
  fragmentShader: `
    varying vec2 vUv;
    uniform sampler2D tScene,tBloom,tWide;
    uniform vec2 uRes; uniform vec3 uTint;
    uniform float uTime,uBloom,uBoost,uDamage,uFlash,uGrain,uFade;
    vec3 aces(vec3 x){
      const float a=2.51,b=0.03,c=2.43,d=0.59,e=0.14;
      return clamp((x*(a*x+b))/(x*(c*x+d)+e),0.0,1.0);
    }
    void main(){
      vec2 uv=vUv; vec2 cc=uv-0.5; float r2=dot(cc,cc);
      float ca=0.0012+uBoost*0.0042+uDamage*0.004;
      vec3 col;
      col.r=texture2D(tScene,uv+cc*ca).r;
      col.g=texture2D(tScene,uv).g;
      col.b=texture2D(tScene,uv-cc*ca).b;
      if(uBoost>0.002){
        vec3 acc=vec3(0.0);
        for(int i=1;i<=6;i++){
          float f=float(i)/6.0;
          acc+=texture2D(tScene,uv-cc*f*0.085*uBoost).rgb;
        }
        col=mix(col,acc/6.0,uBoost*0.5*smoothstep(0.015,0.30,r2));
      }
      vec3 bl=texture2D(tBloom,uv).rgb+texture2D(tWide,uv).rgb*0.85;
      col+=bl*uBloom;
      col+=uTint*uFlash*0.5;
      col*=1.0-0.55*smoothstep(0.12,0.72,r2);
      col=aces(col*1.06);
      col=mix(col,vec3(0.62,0.04,0.09),uDamage*smoothstep(0.0,0.55,r2)*0.9);
      col+=uFlash*0.28;
      float g=fract(sin(dot(uv*uRes+uTime*60.0,vec2(12.9898,78.233)))*43758.5453);
      col+=(g-0.5)*uGrain;
      col=pow(max(col,0.0),vec3(1.0/2.2));
      col*=1.0-uFade;
      gl_FragColor=vec4(col,1.0);
    }`
});
const quad = new T.Mesh(quadGeo, compMat);
const quadScene = new T.Scene(); quadScene.add(quad);

function sizeRTs() {
  const pr = renderer.getPixelRatio();
  const w = Math.floor(innerWidth * pr), h = Math.floor(innerHeight * pr);
  const hw = Math.max(2, Math.floor(w / 2)), hh = Math.max(2, Math.floor(h / 2));
  const qw = Math.max(2, Math.floor(w / 5)), qh = Math.max(2, Math.floor(h / 5));
  if (rtScene) { rtScene.dispose(); rtA.dispose(); rtB.dispose(); rtC.dispose(); rtD.dispose(); }
  rtScene = makeRT(w, h, true);
  rtA = makeRT(hw, hh, false); rtB = makeRT(hw, hh, false);
  rtC = makeRT(qw, qh, false); rtD = makeRT(qw, qh, false);
  compMat.uniforms.uRes.value.set(w, h);
  partUni.uPR.value = pr; embUni.uPR.value = pr;
}
sizeRTs();

function blit(mat, target) {
  quad.material = mat;
  renderer.setRenderTarget(target);
  renderer.clear(true, false, false);
  renderer.render(quadScene, quadCam);
}
function renderFrame() {
  renderer.setRenderTarget(rtScene);
  renderer.clear();
  renderer.render(scene, camera);

  brightMat.uniforms.tSrc.value = rtScene.texture;
  blit(brightMat, rtA);

  blurMat.uniforms.uRes.value.set(rtA.width, rtA.height);
  blurMat.uniforms.tSrc.value = rtA.texture; blurMat.uniforms.uDir.value.set(1.35, 0); blit(blurMat, rtB);
  blurMat.uniforms.tSrc.value = rtB.texture; blurMat.uniforms.uDir.value.set(0, 1.35); blit(blurMat, rtA);

  blurMat.uniforms.uRes.value.set(rtC.width, rtC.height);
  blurMat.uniforms.tSrc.value = rtA.texture; blurMat.uniforms.uDir.value.set(2.6, 0); blit(blurMat, rtC);
  blurMat.uniforms.tSrc.value = rtC.texture; blurMat.uniforms.uDir.value.set(0, 2.6); blit(blurMat, rtD);
  blurMat.uniforms.tSrc.value = rtD.texture; blurMat.uniforms.uDir.value.set(4.2, 0); blit(blurMat, rtC);
  blurMat.uniforms.tSrc.value = rtC.texture; blurMat.uniforms.uDir.value.set(0, 4.2); blit(blurMat, rtD);

  compMat.uniforms.tScene.value = rtScene.texture;
  compMat.uniforms.tBloom.value = rtA.texture;
  compMat.uniforms.tWide.value = rtD.texture;
  quad.material = compMat;
  renderer.setRenderTarget(null);
  renderer.render(quadScene, quadCam);
}

/* ── audio ────────────────────────────────────────────────────────────── */
const A = { ctx: null, master: null, on: store.get('sound', true), ready: false, eng: null, engGain: null, engFilt: null, wind: null, windGain: null, last: {} };
function audioInit() {
  if (A.ready) return;
  const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
  A.ctx = new AC();
  A.master = A.ctx.createGain(); A.master.gain.value = A.on ? 0.55 : 0; A.master.connect(A.ctx.destination);

  const eg = A.ctx.createGain(); eg.gain.value = 0;
  const ef = A.ctx.createBiquadFilter(); ef.type = 'lowpass'; ef.frequency.value = 520; ef.Q.value = 4;
  const o1 = A.ctx.createOscillator(); o1.type = 'sawtooth'; o1.frequency.value = 62;
  const o2 = A.ctx.createOscillator(); o2.type = 'square'; o2.frequency.value = 31;
  const g2 = A.ctx.createGain(); g2.gain.value = .5;
  o1.connect(ef); o2.connect(g2); g2.connect(ef); ef.connect(eg); eg.connect(A.master);
  o1.start(); o2.start();
  A.eng = o1; A.eng2 = o2; A.engGain = eg; A.engFilt = ef;

  const n = A.ctx.sampleRate * 2;
  const buf = A.ctx.createBuffer(1, n, A.ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
  const src = A.ctx.createBufferSource(); src.buffer = buf; src.loop = true;
  const wf = A.ctx.createBiquadFilter(); wf.type = 'bandpass'; wf.frequency.value = 900; wf.Q.value = .6;
  const wg = A.ctx.createGain(); wg.gain.value = 0;
  src.connect(wf); wf.connect(wg); wg.connect(A.master); src.start();
  A.wind = src; A.windGain = wg; A.windFilt = wf;
  A.noiseBuf = buf;
  A.ready = true;
}
function tone(f, dur, type, vol, slide) {
  if (!A.ready || !A.on) return;
  const t = A.ctx.currentTime;
  const o = A.ctx.createOscillator(), g = A.ctx.createGain();
  o.type = type || 'sine'; o.frequency.setValueAtTime(f, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(24, slide), t + dur);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol || .14, t + .01);
  g.gain.exponentialRampToValueAtTime(.0001, t + dur);
  o.connect(g); g.connect(A.master); o.start(t); o.stop(t + dur + .04);
}
function noiseHit(dur, vol, freq, q) {
  if (!A.ready || !A.on) return;
  const t = A.ctx.currentTime;
  const s = A.ctx.createBufferSource(); s.buffer = A.noiseBuf;
  const f = A.ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq || 800; f.Q.value = q || 1;
  const g = A.ctx.createGain(); g.gain.setValueAtTime(vol || .16, t);
  g.gain.exponentialRampToValueAtTime(.0001, t + dur);
  s.connect(f); f.connect(g); g.connect(A.master); s.start(t); s.stop(t + dur + .02);
}
function sfx(k) {
  if (!A.ready || !A.on) return;
  const now = performance.now();
  if (A.last[k] && now - A.last[k] < 40) return;
  A.last[k] = now;
  switch (k) {
    case 'gate': tone(660, .16, 'triangle', .13, 1320); tone(990, .22, 'sine', .07, 1480); break;
    case 'chain': tone(880, .18, 'triangle', .1, 1760); break;
    case 'cell': tone(1200, .08, 'sine', .07, 1800); break;
    case 'miss': tone(200, .22, 'sawtooth', .1, 90); break;
    case 'hit': noiseHit(.3, .22, 260, .8); tone(110, .34, 'sawtooth', .18, 44); break;
    case 'scrape': noiseHit(.09, .07, 2600, 3); break;
    case 'boost': noiseHit(.4, .12, 1600, .7); tone(300, .35, 'sawtooth', .08, 900); break;
    case 'sector': [523, 659, 880, 1175].forEach((f, i) => setTimeout(() => tone(f, .34, 'triangle', .12), i * 90)); break;
    case 'tick': tone(1500, .05, 'square', .07); break;
    case 'crash': noiseHit(1.1, .3, 180, .5); tone(90, 1.3, 'sawtooth', .22, 30); break;
    case 'win': [523, 659, 784, 1047, 1319, 1568].forEach((f, i) => setTimeout(() => tone(f, .5, 'triangle', .13), i * 110)); break;
    case 'ui': tone(760, .05, 'sine', .06, 1020); break;
  }
}
function setSound(on) {
  A.on = on; store.set('sound', on);
  if (A.master) A.master.gain.setTargetAtTime(on ? .55 : 0, A.ctx.currentTime, .05);
  $('audioState').textContent = on ? 'SOUND' : 'MUTED';
  $('btnAudio').classList.toggle('off', !on);
}

/* ── game state ───────────────────────────────────────────────────────── */
const G = {
  state: 'menu', D: DIFF[diffKey], s: 0, prevS: 0, speed: 0, ox: 0, oy: 0, vx: 0, vy: 0,
  hull: 100, fuel: 100, time: 22, score: 0, combo: 1, bestCombo: 1, gatesPassed: 0, gatesMissed: 0,
  sector: 0, cellsGot: 0, boosting: false, boostFx: 0, shake: 0, damage: 0, flash: 0,
  runT: 0, nextGateS: 0, nextCellS: 0, nextHazS: 0, gateOx: 0, gateOy: 0, ended: false,
  camBlend: 0, tickAt: 99, scrapeCd: 0, deathT: 0, fade: 0, topSpeed: 0
};
const pos = new T.Vector3(), ahead = new T.Vector3(), tan = new T.Vector3(), camTarget = new T.Vector3(),
      camPos = new T.Vector3(), tmpV = new T.Vector3(), tmpV2 = new T.Vector3();
const orbit = { th: 0.7, ph: 1.15, dist: 22, tTh: 0.7, tPh: 1.15, tDist: 22, drag: false, px: 0, py: 0, idle: 0 };
const cur = {
  fog: new T.Color(SECTORS[0].fog), top: new T.Color(SECTORS[0].top), hor: new T.Color(SECTORS[0].hor),
  glow: new T.Color(SECTORS[0].glow), key: new T.Color(SECTORS[0].key), rim: new T.Color(SECTORS[0].rim),
  n0: new T.Color(SECTORS[0].neon[0]), n1: new T.Color(SECTORS[0].neon[1])
};
const tgt = {
  fog: cur.fog.clone(), top: cur.top.clone(), hor: cur.hor.clone(), glow: cur.glow.clone(),
  key: cur.key.clone(), rim: cur.rim.clone(), n0: cur.n0.clone(), n1: cur.n1.clone()
};
function setSectorTargets(i) {
  const S = SECTORS[clamp(i, 0, SECTORS.length - 1)];
  tgt.fog.setHex(S.fog); tgt.top.setHex(S.top); tgt.hor.setHex(S.hor); tgt.glow.setHex(S.glow);
  tgt.key.setHex(S.key); tgt.rim.setHex(S.rim); tgt.n0.setHex(S.neon[0]); tgt.n1.setHex(S.neon[1]);
}
setSectorTargets(0);

function gateRadius() { return G.D.gateR - Math.min(2.2, G.sector * 0.28); }
function targetSpeed() { return G.D.speed * (1 + G.sector * 0.055) * (G.boosting ? 1.75 : 1); }

function recycleGate(g, s) {
  const r = gateRadius();
  G.gateOx = clamp(G.gateOx + rnd(-11, 11), -HALF_W + r + 2, HALF_W - r - 2);
  G.gateOy = clamp(G.gateOy + rnd(-8, 8), FLOOR_REL + r * .7, CEIL - r * .7);
  g.userData.s = s; g.userData.ox = G.gateOx; g.userData.oy = G.gateOy; g.userData.r = r;
  g.userData.state = 'pending'; g.userData.pulseT = 0;
  g.userData.ring.scale.setScalar(r / 9);
  g.userData.inner.scale.setScalar(r / 9);
  g.userData.field.scale.setScalar(r / 9);
  g.userData.pulse.scale.setScalar(r / 9);
  g.userData.field.material.uniforms.uHit.value = 0;
  g.userData.field.material.uniforms.uMiss.value = 0;
  g.userData.pulse.material.opacity = 0;
  const col = Math.random() < .75 ? cur.n0 : cur.n1;
  g.userData.ringMat.color.copy(col);
  g.userData.field.material.uniforms.uColor.value.copy(col);
  g.userData.pool.material.color.copy(col);
  pathAt(s, tmpV);
  g.position.set(tmpV.x + g.userData.ox, tmpV.y + g.userData.oy, tmpV.z);
  const yaw = Math.atan2(pathX(s + 5) - pathX(s - 5), 10);
  g.rotation.set(0, yaw, 0);
  g.userData.pool.position.set(g.position.x, 0.12, g.position.z);
  g.visible = true; g.userData.pool.visible = true;
}
function recycleCell(c, s) {
  c.userData.s = s;
  c.userData.ox = rnd(-HALF_W + 4, HALF_W - 4);
  c.userData.oy = rnd(FLOOR_REL + 4, CEIL - 4);
  c.userData.alive = true; c.visible = true;
  pathAt(s, tmpV);
  c.position.set(tmpV.x + c.userData.ox, tmpV.y + c.userData.oy, tmpV.z);
  const col = Math.random() < .5 ? 0x7dff6b : 0x2fffc2;
  c.userData.core.material.color.setHex(col);
  c.userData.core.material.emissive.setHex(col);
  c.userData.halo.material.color.setHex(col);
}
function recycleHazard(h, s) {
  const kind = pick(['drone', 'drone', 'bar', 'mine']);
  h.userData.kind = kind; h.userData.s = s; h.userData.alive = true; h.visible = true;
  h.userData.drone.visible = kind === 'drone';
  h.userData.bar.visible = kind === 'bar';
  h.userData.mine.visible = kind === 'mine';
  h.userData.r = kind === 'bar' ? 2.6 : kind === 'mine' ? 2.8 : 3.0;
  h.userData.ox = kind === 'bar' ? rnd(-6, 6) : rnd(-HALF_W + 6, HALF_W - 6);
  h.userData.oy = rnd(FLOOR_REL + 5, CEIL - 5);
  h.userData.ph = rnd(0, 6.28);
  pathAt(s, tmpV);
  h.position.set(tmpV.x + h.userData.ox, tmpV.y + h.userData.oy, tmpV.z);
  const yaw = Math.atan2(pathX(s + 5) - pathX(s - 5), 10);
  h.rotation.set(0, yaw, 0);
}

function resetRun() {
  const D = G.D;
  Object.assign(G, {
    s: 0, prevS: 0, speed: D.speed * .55, ox: 0, oy: 0, vx: 0, vy: 0, hull: 100, fuel: 100,
    time: D.start, score: 0, combo: 1, bestCombo: 1, gatesPassed: 0, gatesMissed: 0, sector: 0,
    cellsGot: 0, boosting: false, boostFx: 0, shake: 0, damage: 0, flash: .3, runT: 0,
    nextGateS: 150, nextCellS: 70, nextHazS: 260, gateOx: 0, gateOy: 0, ended: false,
    camBlend: 0, tickAt: 99, scrapeCd: 0, deathT: 0, fade: 0, topSpeed: 0
  });
  pAlive = 0; partGeo.setDrawRange(0, 0);
  setSectorTargets(0);
  cur.fog.copy(tgt.fog); cur.top.copy(tgt.top); cur.hor.copy(tgt.hor); cur.glow.copy(tgt.glow);
  cur.key.copy(tgt.key); cur.rim.copy(tgt.rim); cur.n0.copy(tgt.n0); cur.n1.copy(tgt.n1);
  palette.neon = [cur.n0, cur.n1];
  initCanyon();
  gantries.forEach((g, i) => { g.userData.s = i * 210 + 90; });
  floods.forEach((f, i) => { f.userData.s = i * 132 + 60; });
  gates.forEach((g, i) => recycleGate(g, 150 + i * GATE_GAP));
  G.nextGateS = 150 + gates.length * GATE_GAP;
  cells.forEach((c, i) => recycleCell(c, 70 + i * 46));
  G.nextCellS = 70 + cells.length * 46;
  hazards.forEach((h, i) => recycleHazard(h, 300 + i * (150 / D.hazard)));
  G.nextHazS = 300 + hazards.length * (150 / D.hazard);
  craft.visible = true; craft.userData.hull.color.setHex(0x20323f);
  pathAt(0, pos); craft.position.copy(pos);
  $('sectorname').textContent = SECTORS[0].name;
  $('toasts').innerHTML = '';
  syncHUD();
}

/* ── HUD helpers ──────────────────────────────────────────────────────── */
function toast(text, color) {
  const box = $('toasts');
  if (box.childElementCount > 4) box.removeChild(box.firstChild);
  const d = document.createElement('div');
  d.className = 'toast'; d.style.color = color; d.textContent = text;
  box.appendChild(d);
  setTimeout(() => { if (d.parentNode) d.parentNode.removeChild(d); }, 1100);
}
function banner(title, sub) {
  $('bannertitle').textContent = title; $('bannersub').textContent = sub;
  const b = $('banner'); b.classList.remove('go'); void b.offsetWidth; b.classList.add('go');
}
function syncHUD() {
  $('timeval').textContent = Math.max(0, G.time).toFixed(1);
  $('timepanel').classList.toggle('warn', G.time < 6);
  $('speedval').textContent = Math.round(G.speed * 3.6);
  $('hullbar').style.width = clamp(G.hull, 0, 100) + '%';
  $('hullval').textContent = Math.max(0, Math.round(G.hull)) + '%';
  $('hullbar').parentNode.classList.toggle('low', G.hull < 30);
  $('boostbar').style.width = clamp(G.fuel, 0, 100) + '%';
  $('boostval').textContent = Math.round(G.fuel) + '%';
  $('scoreval').textContent = G.score.toLocaleString();
  $('bestval').textContent = (store.get('best', {})[diffKey] || 0).toLocaleString();
  $('comboval').textContent = '×' + G.combo;
  $('combopanel').classList.toggle('hot', G.combo >= 5);
  $('gateval').textContent = G.gatesPassed + ' / ' + TOTAL_GATES;
  $('distval').textContent = Math.round(G.s) + ' m';
}
function statBlock(label, value, cls) {
  return '<div class="stat ' + (cls || '') + '"><u>' + label + '</u><b>' + value + '</b></div>';
}

/* ── input ────────────────────────────────────────────────────────────── */
const keys = {};
const mouse = { x: innerWidth / 2, y: innerHeight / 2, active: false, boost: false };
const touch = { active: false, id: null, ox: 0, oy: 0, x: 0, y: 0, boost: false };

addEventListener('keydown', e => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].indexOf(e.code) >= 0) e.preventDefault();
  if (e.repeat) { keys[e.code] = true; return; }
  keys[e.code] = true;
  if (e.code === 'Escape' || e.code === 'KeyP') {
    if (G.state === 'play') doPause(); else if (G.state === 'pause') doResume();
  }
  if (e.code === 'Enter') {
    if (G.state === 'menu') startRun();
    else if (G.state === 'end') startRun();
    else if (G.state === 'pause') doResume();
  }
  if (e.code === 'KeyM') { audioInit(); setSound(!A.on); }
});
addEventListener('keyup', e => { keys[e.code] = false; });
addEventListener('blur', () => { for (const k in keys) keys[k] = false; mouse.boost = false; touch.active = false; if (G.state === 'play') doPause(); });
document.addEventListener('visibilitychange', () => { if (document.hidden && G.state === 'play') doPause(); });

const el = renderer.domElement;
el.addEventListener('contextmenu', e => e.preventDefault());
el.addEventListener('pointerdown', e => {
  el.setPointerCapture && el.setPointerCapture(e.pointerId);
  if (G.state === 'play') {
    if (e.pointerType === 'mouse') {
      if (e.button === 2) { mouse.boost = true; return; }
      mouse.active = true; mouse.x = e.clientX; mouse.y = e.clientY;
      document.body.classList.add('aiming');
    } else {
      touch.active = true; touch.id = e.pointerId;
      touch.ox = touch.x = e.clientX; touch.oy = touch.y = e.clientY;
    }
  } else {
    orbit.drag = true; orbit.px = e.clientX; orbit.py = e.clientY; orbit.idle = 0;
  }
});
el.addEventListener('pointermove', e => {
  if (G.state === 'play') {
    if (e.pointerType === 'mouse') {
      mouse.x = e.clientX; mouse.y = e.clientY; mouse.active = true;
      document.body.classList.add('aiming');
      const r = $('reticle'); r.style.left = e.clientX + 'px'; r.style.top = e.clientY + 'px';
    } else if (touch.active && e.pointerId === touch.id) {
      touch.x = e.clientX; touch.y = e.clientY;
      const dx = touch.x - touch.ox, dy = touch.y - touch.oy, m = Math.hypot(dx, dy);
      if (m > 80) { touch.ox = touch.x - dx / m * 80; touch.oy = touch.y - dy / m * 80; }
    }
  } else if (orbit.drag) {
    const dx = e.clientX - orbit.px, dy = e.clientY - orbit.py;
    orbit.px = e.clientX; orbit.py = e.clientY;
    orbit.tTh -= dx * 0.006;
    orbit.tPh = clamp(orbit.tPh - dy * 0.005, 0.22, 1.52);
    orbit.idle = 0;
  }
});
function pointerUp(e) {
  if (e.pointerType === 'mouse') { mouse.boost = false; }
  else if (e.pointerId === touch.id) touch.active = false;
  orbit.drag = false;
}
el.addEventListener('pointerup', pointerUp);
el.addEventListener('pointercancel', pointerUp);
el.addEventListener('pointerleave', () => { if (G.state === 'play') document.body.classList.remove('aiming'); });
el.addEventListener('wheel', e => {
  if (G.state === 'play') return;
  e.preventDefault();
  orbit.tDist = clamp(orbit.tDist + Math.sign(e.deltaY) * 2.4, 9, 60);
  orbit.idle = 0;
}, { passive: false });

const boostBtn = $('btnBoost');
boostBtn.addEventListener('pointerdown', e => { e.preventDefault(); touch.boost = true; });
boostBtn.addEventListener('pointerup', () => { touch.boost = false; });
boostBtn.addEventListener('pointercancel', () => { touch.boost = false; });
boostBtn.addEventListener('pointerleave', () => { touch.boost = false; });

/* ── flow ─────────────────────────────────────────────────────────────── */
function show(id) { $(id).hidden = false; }
function hide(id) { $(id).hidden = true; }
function toMenu() {
  G.state = 'menu'; document.body.classList.remove('playing', 'aiming');
  hide('pause'); hide('end'); hide('hud'); show('menu');
  resetRun();
  craft.position.copy(pathAt(0, tmpV));
  orbit.tTh = 0.7; orbit.tPh = 1.12; orbit.tDist = 22;
  $('menuBest').textContent = (store.get('best', {})[diffKey] || 0).toLocaleString();
  document.querySelectorAll('.diff').forEach(b => b.classList.toggle('sel', b.dataset.diff === diffKey));
  if (A.ready) { A.engGain.gain.setTargetAtTime(0, A.ctx.currentTime, .2); A.windGain.gain.setTargetAtTime(0, A.ctx.currentTime, .2); }
}
function startRun() {
  audioInit();
  if (A.ctx && A.ctx.state === 'suspended') A.ctx.resume();
  hide('menu'); hide('pause'); hide('end'); show('hud');
  resetRun();
  G.state = 'play';
  document.body.classList.add('playing');
  banner('SECTOR 1', SECTORS[0].name);
  sfx('ui');
}
function doPause() {
  if (G.state !== 'play') return;
  G.state = 'pause'; document.body.classList.remove('playing', 'aiming');
  $('pauseStats').innerHTML =
    statBlock('SCORE', G.score.toLocaleString()) +
    statBlock('GATES', G.gatesPassed) +
    statBlock('SECTOR', (G.sector + 1) + ' / ' + MAX_SECTOR) +
    statBlock('CHAIN', '×' + G.combo);
  show('pause');
  orbit.tTh = 0.9; orbit.tPh = 1.1; orbit.tDist = 20; orbit.th = orbit.tTh; orbit.ph = orbit.tPh; orbit.dist = 34;
  if (A.ready) { A.engGain.gain.setTargetAtTime(0, A.ctx.currentTime, .15); A.windGain.gain.setTargetAtTime(0, A.ctx.currentTime, .15); }
  sfx('ui');
}
function doResume() {
  if (G.state !== 'pause') return;
  hide('pause'); G.state = 'play'; G.camBlend = 0;
  document.body.classList.add('playing'); sfx('ui');
}
function endRun(kind) {
  if (G.ended) return;
  G.ended = true; G.state = 'dying'; G.deathT = 0; G.endKind = kind;
  document.body.classList.remove('playing', 'aiming');
  if (kind === 'win') {
    G.score += 2500; sfx('win'); G.flash = .8;
    burst(craft.position.x, craft.position.y, craft.position.z, 90, 0x7dff6b, 46, 1.4, 2.2);
  } else {
    sfx('crash'); G.shake = 34; G.flash = .7;
    burst(craft.position.x, craft.position.y, craft.position.z, 110, 0xff8a2e, 52, 1.5, 2.6);
    burst(craft.position.x, craft.position.y, craft.position.z, 50, 0xff3b30, 30, 1.9, 3.2);
    if (kind === 'hull') craft.visible = false;
    shadowBlob.visible = false;
  }
  if (A.ready) { A.engGain.gain.setTargetAtTime(0, A.ctx.currentTime, .3); A.windGain.gain.setTargetAtTime(0, A.ctx.currentTime, .3); }
}
function showEnd() {
  G.state = 'end';
  const kind = G.endKind;
  const bests = store.get('best', {});
  const prev = bests[diffKey] || 0;
  const record = G.score > prev;
  if (record) { bests[diffKey] = G.score; store.set('best', bests); }
  const titles = { win: ['PROTOCOL COMPLETE', 'ALL EIGHT SECTORS CLEARED'], time: ['SIGNAL LOST', 'THE WINDOW CLOSED'], hull: ['HULL BREACH', 'CRAFT TC-09 DESTROYED'] };
  const subs = {
    win: 'TC-09 came out of the canyon intact and the curfew board lit green. Eight sectors, every gate logged. The night shift is yours.',
    time: 'The relay dropped before you reached the next gate. Fly cleaner chains — every pass buys the seconds you need.',
    hull: 'Traffic won. Drones, bars and mines do not negotiate. Boost through the gaps, not into them.'
  };
  $('endKicker').textContent = titles[kind][1] + ' · ' + G.D.label;
  $('endTitle').textContent = titles[kind][0];
  $('endTitle').style.color = kind === 'win' ? 'var(--green)' : kind === 'hull' ? 'var(--red)' : 'var(--amber)';
  $('endSub').textContent = subs[kind];
  $('endStats').innerHTML =
    statBlock('SCORE', G.score.toLocaleString(), 'hi') +
    statBlock(record ? 'NEW BEST' : 'BEST', Math.max(prev, G.score).toLocaleString(), record ? 'rec' : '') +
    statBlock('GATES', G.gatesPassed + ' / ' + TOTAL_GATES) +
    statBlock('SECTOR', (G.sector + 1) + ' / ' + MAX_SECTOR) +
    statBlock('TOP CHAIN', '×' + G.bestCombo) +
    statBlock('RANGE', Math.round(G.s) + ' m') +
    statBlock('CELLS', G.cellsGot) +
    statBlock('TOP SPEED', Math.round(G.topSpeed * 3.6) + ' kph');
  hide('hud'); show('end');
  orbit.tTh = 1.1; orbit.tPh = 1.05; orbit.tDist = 26; orbit.dist = 46;
}

$('btnStart').onclick = startRun;
$('btnRetry').onclick = startRun;
$('btnRestartP').onclick = startRun;
$('btnResume').onclick = doResume;
$('btnMenuP').onclick = toMenu;
$('btnMenuE').onclick = toMenu;
$('btnPause').onclick = () => { if (G.state === 'play') doPause(); else if (G.state === 'pause') doResume(); };
$('btnAudio').onclick = () => { audioInit(); setSound(!A.on); sfx('ui'); };
document.querySelectorAll('.diff').forEach(b => {
  b.onclick = () => {
    diffKey = b.dataset.diff; G.D = DIFF[diffKey]; store.set('diff', diffKey);
    document.querySelectorAll('.diff').forEach(x => x.classList.toggle('sel', x === b));
    $('menuBest').textContent = (store.get('best', {})[diffKey] || 0).toLocaleString();
    audioInit(); sfx('ui');
  };
});

/* ── simulation ───────────────────────────────────────────────────────── */
function updatePlay(dt) {
  const D = G.D;
  G.runT += dt;

  /* input */
  let ix = 0, iy = 0;
  if (keys.KeyA || keys.ArrowLeft) ix -= 1;
  if (keys.KeyD || keys.ArrowRight) ix += 1;
  if (keys.KeyW || keys.ArrowUp) iy += 1;
  if (keys.KeyS || keys.ArrowDown) iy -= 1;
  if (touch.active) {
    const dx = touch.x - touch.ox, dy = touch.y - touch.oy, m = Math.hypot(dx, dy);
    if (m > 9) { const f = Math.min(1, m / 62); ix += dx / m * f; iy -= dy / m * f; }
  } else if (mouse.active && !isMobile) {
    const nx = (mouse.x / innerWidth - .5) * 2, ny = (mouse.y / innerHeight - .5) * 2;
    if (Math.abs(nx) > .05) ix += clamp(nx * 1.5, -1, 1);
    if (Math.abs(ny) > .05) iy -= clamp(ny * 1.5, -1, 1);
  }
  const im = Math.hypot(ix, iy); if (im > 1) { ix /= im; iy /= im; }

  /* boost */
  const wantBoost = (keys.ShiftLeft || keys.ShiftRight || mouse.boost || touch.boost || keys.Space) && G.fuel > 1;
  if (wantBoost && !G.boosting) sfx('boost');
  G.boosting = wantBoost;
  G.fuel = clamp(G.fuel + (G.boosting ? -26 : 9) * dt, 0, 100);
  G.boostFx = damp(G.boostFx, G.boosting ? 1 : 0, 7, dt);

  /* speed + movement */
  G.speed = damp(G.speed, targetSpeed(), 2.6, dt);
  G.topSpeed = Math.max(G.topSpeed, G.speed);
  G.prevS = G.s;
  G.s += G.speed * dt;
  G.vx = damp(G.vx, ix * 46, 7, dt);
  G.vy = damp(G.vy, iy * 36, 7, dt);
  G.ox += G.vx * dt; G.oy += G.vy * dt;

  /* walls / floor / ceiling */
  G.scrapeCd -= dt;
  if (Math.abs(G.ox) > HALF_W - 2) {
    G.ox = clamp(G.ox, -HALF_W + 2, HALF_W - 2);
    G.vx *= -0.25;
    if (G.scrapeCd <= 0) {
      G.scrapeCd = .18; G.hull -= 3.2; G.damage = Math.min(1, G.damage + .18);
      G.shake = Math.max(G.shake, 5); sfx('scrape');
      pathAt(G.s, tmpV);
      burst(tmpV.x + G.ox, tmpV.y + G.oy, tmpV.z, 5, 0xffb066, 16, .4, .8);
      breakCombo();
    }
  }
  if (G.oy < FLOOR_REL) { G.oy = FLOOR_REL; G.vy = Math.abs(G.vy) * .3; }
  if (G.oy > CEIL) { G.oy = CEIL; G.vy = -Math.abs(G.vy) * .3; }
  pathAt(G.s, pos);
  const absY = pos.y + G.oy;
  if (absY < 2.6) {
    G.oy = 2.6 - pos.y; G.vy = Math.abs(G.vy) * .4 + 8;
    if (G.scrapeCd <= 0) {
      G.scrapeCd = .3; G.hull -= 9; G.damage = Math.min(1, G.damage + .3);
      G.shake = Math.max(G.shake, 12); sfx('hit');
      burst(pos.x + G.ox, 1.2, pos.z, 16, 0xffb066, 22, .6, 1.2);
      breakCombo();
    }
  }

  /* craft transform */
  craft.position.set(pos.x + G.ox, pos.y + G.oy, pos.z);
  const yaw = Math.atan2(pathX(G.s + 6) - pathX(G.s - 6), 12);
  const pitch = -Math.atan2(pathY(G.s + 6) - pathY(G.s - 6), 12) - G.vy * 0.006;
  craft.rotation.order = 'YXZ';
  craft.rotation.set(pitch, yaw - G.vx * 0.004, -G.vx * 0.016 + Math.sin(G.runT * 1.7) * 0.012);
  const thrust = 0.55 + G.boostFx * 1.5 + Math.sin(G.runT * 30) * 0.05;
  craft.userData.exhausts.forEach(p => {
    p.scale.set(1 + G.boostFx * .5, 1 + G.boostFx * 1.4, 1 + G.boostFx * .5);
    p.material.uniforms.uInt.value = thrust;
  });
  engineLight.position.copy(craft.position).add(tmpV.set(0, 0, 2));
  engineLight.intensity = 2.2 + G.boostFx * 4.5;
  engineLight.color.copy(cur.n0);
  shadowBlob.position.set(craft.position.x, 0.08, craft.position.z);
  shadowBlob.material.opacity = clamp(0.55 - craft.position.y * 0.008, 0.06, 0.55);
  shadowBlob.visible = true;

  /* gates */
  for (const g of gates) {
    const u = g.userData;
    u.field.material.uniforms.uTime.value = G.runT;
    if (u.pulseT > 0) {
      u.pulseT -= dt;
      const f = clamp(u.pulseT / .5, 0, 1);
      u.pulse.scale.setScalar((u.r / 9) * (1 + (1 - f) * 1.5));
      u.pulse.material.opacity = f * .9;
      u.field.material.uniforms.uHit.value = f;
    }
    if (u.state === 'pending' && u.s > G.prevS && u.s <= G.s) {
      const dx = G.ox - u.ox, dy = G.oy - u.oy;
      if (Math.hypot(dx, dy) < u.r - 0.6) passGate(g);
      else missGate(g);
    }
    if (u.s < G.s - 70) { recycleGate(g, G.nextGateS); G.nextGateS += GATE_GAP; }
    const dist = u.s - G.s;
    u.pool.material.opacity = clamp(0.26 - dist * 0.0004, 0.03, 0.26) * (u.state === 'passed' ? .4 : 1);
  }

  /* cells */
  for (const c of cells) {
    const u = c.userData;
    if (!u.alive) { if (u.s < G.s - 40) { recycleCell(c, G.nextCellS); G.nextCellS += rnd(38, 62); } continue; }
    c.rotation.y += dt * 1.8; c.rotation.x += dt * .9;
    u.cage.rotation.z += dt * 2.2;
    const bob = Math.sin(G.runT * 2 + u.ph) * .5;
    pathAt(u.s, tmpV);
    c.position.set(tmpV.x + u.ox, tmpV.y + u.oy + bob, tmpV.z);
    u.halo.lookAt(camera.position);
    if (Math.abs(u.s - G.s) < 7 && c.position.distanceTo(craft.position) < 3.6) {
      u.alive = false; c.visible = false; G.cellsGot++;
      G.fuel = clamp(G.fuel + 22 * D.cells, 0, 100);
      G.score += Math.round(30 * G.combo * (G.boosting ? 2 : 1));
      burst(c.position.x, c.position.y, c.position.z, 12, 0x9dff8a, 18, .5, 1);
      sfx('cell');
    }
    if (u.s < G.s - 40) { recycleCell(c, G.nextCellS); G.nextCellS += rnd(38, 62); }
  }

  /* hazards */
  for (const h of hazards) {
    const u = h.userData;
    if (!u.alive) { if (u.s < G.s - 50) { recycleHazard(h, G.nextHazS); G.nextHazS += rnd(120, 200) / D.hazard; } continue; }
    pathAt(u.s, tmpV);
    if (u.kind === 'drone') {
      const sway = Math.sin(G.runT * 1.1 + u.ph) * 13;
      h.position.set(tmpV.x + clamp(u.ox + sway, -HALF_W + 4, HALF_W - 4), tmpV.y + u.oy + Math.sin(G.runT * 2 + u.ph) * 2, tmpV.z);
      u.drone.rotation.y += dt * 1.6;
    } else if (u.kind === 'bar') {
      h.position.set(tmpV.x + u.ox, tmpV.y + u.oy, tmpV.z);
      u.bar.rotation.z += dt * 1.5;
    } else {
      h.position.set(tmpV.x + u.ox, tmpV.y + u.oy + Math.sin(G.runT * 1.4 + u.ph) * 1.4, tmpV.z);
      u.mine.rotation.z += dt * .8; u.mine.rotation.y += dt * .5;
    }
    u.halo.lookAt(camera.position);
    u.halo.material.opacity = .22 + Math.sin(G.runT * 6 + u.ph) * .1;
    if (Math.abs(u.s - G.s) < 8) {
      let hit = false;
      if (u.kind === 'bar') {
        const local = tmpV2.copy(craft.position).sub(h.position);
        const a = -u.bar.rotation.z;
        const rx = local.x * Math.cos(a) - local.y * Math.sin(a);
        const ry = local.x * Math.sin(a) + local.y * Math.cos(a);
        hit = Math.abs(rx) < 10.5 && Math.abs(ry) < 2.4 && Math.abs(local.z) < 2.4;
      } else hit = h.position.distanceTo(craft.position) < u.r + 1.9;
      if (hit) {
        u.alive = false; h.visible = false;
        G.hull -= 26; G.damage = Math.min(1, G.damage + .55);
        G.shake = Math.max(G.shake, 20); G.flash = Math.max(G.flash, .18);
        burst(h.position.x, h.position.y, h.position.z, 26, 0xff6a2e, 30, .8, 1.6);
        sfx('hit'); breakCombo();
        toast('HULL −26', '#ff3b30');
      }
    }
    if (u.s < G.s - 50) { recycleHazard(h, G.nextHazS); G.nextHazS += rnd(120, 200) / D.hazard; }
  }

  /* clock */
  G.time -= dt;
  if (G.time < 5.5 && G.time > 0) {
    const n = Math.ceil(G.time);
    if (n !== G.tickAt) { G.tickAt = n; sfx('tick'); }
  }
  G.score += dt * G.speed * 0.12;

  /* audio */
  if (A.ready && A.on) {
    const f = 52 + G.speed * 0.62 + G.boostFx * 40;
    A.eng.frequency.setTargetAtTime(f, A.ctx.currentTime, .08);
    A.eng2.frequency.setTargetAtTime(f * .5, A.ctx.currentTime, .08);
    A.engFilt.frequency.setTargetAtTime(420 + G.speed * 5 + G.boostFx * 900, A.ctx.currentTime, .1);
    A.engGain.gain.setTargetAtTime(.10 + G.boostFx * .07, A.ctx.currentTime, .12);
    A.windFilt.frequency.setTargetAtTime(700 + G.speed * 7, A.ctx.currentTime, .12);
    A.windGain.gain.setTargetAtTime(.025 + G.speed * 0.0007 + G.boostFx * .05, A.ctx.currentTime, .12);
  }

  /* fail / win */
  if (G.hull <= 0) { G.hull = 0; endRun('hull'); }
  else if (G.time <= 0) { G.time = 0; endRun('time'); }
  else if (G.gatesPassed >= TOTAL_GATES) endRun('win');

  G.damage = damp(G.damage, G.hull < 30 ? .22 : 0, 1.6, dt);
  syncHUD();
}
function breakCombo() {
  if (G.combo > 1) toast('CHAIN LOST', '#ff9d2e');
  G.combo = 1;
}
function passGate(g) {
  const u = g.userData;
  u.state = 'passed'; u.pulseT = .5;
  G.gatesPassed++;
  const bonus = G.D.gateTime * (1 - Math.min(.28, G.sector * .035));
  G.time = Math.min(42, G.time + bonus);
  const mult = G.boosting ? 2 : 1;
  const pts = Math.round(120 * G.combo * mult * (1 + G.sector * .12));
  G.score += pts;
  G.combo = Math.min(25, G.combo + 1);
  G.bestCombo = Math.max(G.bestCombo, G.combo);
  G.fuel = clamp(G.fuel + 5, 0, 100);
  G.flash = Math.max(G.flash, .09);
  burst(g.position.x, g.position.y, g.position.z, 16, u.ringMat.color.getHex(), 24, .6, 1.2);
  toast('+' + bonus.toFixed(1) + 's   +' + pts, '#7dff6b');
  sfx(G.combo > 3 ? 'chain' : 'gate');
  $('combopanel').classList.add('bump');
  setTimeout(() => $('combopanel').classList.remove('bump'), 160);
  const ns = Math.floor(G.gatesPassed / GATES_PER_SECTOR);
  if (ns > G.sector && G.gatesPassed < TOTAL_GATES) {
    G.sector = Math.min(MAX_SECTOR - 1, ns);
    setSectorTargets(G.sector);
    $('sectorname').textContent = SECTORS[G.sector].name;
    banner('SECTOR ' + (G.sector + 1), SECTORS[G.sector].name);
    G.hull = Math.min(100, G.hull + 12);
    G.fuel = 100; G.flash = .3;
    sfx('sector');
  }
}
function missGate(g) {
  const u = g.userData;
  u.state = 'missed';
  u.field.material.uniforms.uMiss.value = 1;
  u.ringMat.color.setHex(0xff3b30);
  G.gatesMissed++;
  G.time -= 1.2;
  breakCombo();
  toast('GATE MISSED  −1.2s', '#ff3b30');
  sfx('miss');
}

/* ── world recycling + ambience ───────────────────────────────────────── */
let neonRefresh = 0;
function updateWorld(dt, t) {
  const s = G.s;
  let wDirty = false, nDirty = false, gDirty = false, lDirty = false, tDirty = false;
  for (let i = 0; i < WALL_N; i++) {
    if (wallData[i].s < s - 150) { placeWall(i, wallData[i].s + (WALL_N / 2) * WALL_STEP); wDirty = true; nDirty = true; }
  }
  for (let i = 0; i < GREE_N; i++) if (greeData[i].s < s - 150) { placeGreeble(i, greeData[i].s + 1650); gDirty = true; }
  for (let i = 0; i < LANE_N; i++) if (laneData[i].s < s - 150) { placeLane(i, laneData[i].s + (LANE_N / 2) * 22); lDirty = true; }
  for (let i = 0; i < TOWER_N; i++) if (towerData[i].s < s - 300) { placeTower(i, towerData[i].s + 2400); tDirty = true; }
  if (wDirty) { walls.instanceMatrix.needsUpdate = true; walls.instanceColor.needsUpdate = true; }
  if (nDirty) { neons.instanceMatrix.needsUpdate = true; neons.instanceColor.needsUpdate = true; }
  if (gDirty) greebles.instanceMatrix.needsUpdate = true;
  if (lDirty) { lanes.instanceMatrix.needsUpdate = true; lanes.instanceColor.needsUpdate = true; }
  if (tDirty) towers.instanceMatrix.needsUpdate = true;

  /* palette lerp */
  const k = 1 - Math.exp(-1.1 * dt);
  cur.fog.lerp(tgt.fog, k); cur.top.lerp(tgt.top, k); cur.hor.lerp(tgt.hor, k);
  cur.glow.lerp(tgt.glow, k); cur.key.lerp(tgt.key, k); cur.rim.lerp(tgt.rim, k);
  cur.n0.lerp(tgt.n0, k); cur.n1.lerp(tgt.n1, k);
  scene.fog.color.copy(cur.fog);
  skyUni.uTop.value.copy(cur.top); skyUni.uHor.value.copy(cur.hor); skyUni.uGlow.value.copy(cur.glow);
  keyLight.color.copy(cur.key); rimLight.color.copy(cur.rim);
  compMat.uniforms.uTint.value.copy(cur.n0);
  neonRefresh -= dt;
  if (neonRefresh <= 0) {
    neonRefresh = .14;
    for (let i = 0; i < NEON_N; i++) neons.setColorAt(i, (i % 4 === 3) ? cur.n1 : cur.n0);
    for (let i = 0; i < LANE_N; i++) lanes.setColorAt(i, cur.n0);
    neons.instanceColor.needsUpdate = true; lanes.instanceColor.needsUpdate = true;
    for (const g of gantries) g.userData.strip.color.copy(cur.n0);
  }

  /* gantries + floods */
  for (const g of gantries) {
    if (g.userData.s < s - 120) g.userData.s += gantries.length * 210;
    pathAt(g.userData.s, tmpV);
    g.position.copy(tmpV); g.position.y = 0;
    g.rotation.y = Math.atan2(pathX(g.userData.s + 5) - pathX(g.userData.s - 5), 10);
  }
  let nearestA = null, nearestB = null, dA = 1e9, dB = 1e9;
  for (const f of floods) {
    if (f.userData.s < s - 120) { f.userData.s += floods.length * 132; f.userData.side = Math.random() < .5 ? -1 : 1; }
    pathAt(f.userData.s, tmpV);
    f.position.set(tmpV.x + f.userData.side * (HALF_W + 10), 0, tmpV.z);
    f.rotation.y = f.userData.side > 0 ? Math.PI : 0;
    f.userData.head.color.copy(cur.glow).lerp(new T.Color(0xffffff), .45);
    const d = Math.abs(f.userData.s - s);
    if (f.userData.side < 0) { if (d < dA) { dA = d; nearestA = f; } }
    else if (d < dB) { dB = d; nearestB = f; }
  }
  if (nearestA) { beaconA.position.set(nearestA.position.x, 32, nearestA.position.z); beaconA.color.copy(cur.glow); beaconA.intensity = clamp(3.4 - dA * .02, 0, 3.4); }
  if (nearestB) { beaconB.position.set(nearestB.position.x, 32, nearestB.position.z); beaconB.color.copy(cur.n0); beaconB.intensity = clamp(3.4 - dB * .02, 0, 3.4); }

  /* ground + sky + particles follow */
  ground.position.set(Math.round(craft.position.x / 40) * 40, 0, Math.round(craft.position.z / 40) * 40);
  sky.position.copy(camera.position);
  rainUni.uTime.value = t; rainUni.uCam.value.copy(camera.position); rainUni.uBoost.value = G.boostFx;
  embUni.uTime.value = t; embUni.uCam.value.copy(camera.position); embUni.uColor.value.copy(cur.glow).lerp(new T.Color(0xffb066), .4);
  rayMat.uniforms.uTime.value = t;
  rayMat.uniforms.uColor.value.copy(cur.glow).lerp(new T.Color(0xffffff), .35);
  skyUni.uTime.value = t;
}

/* ── camera ───────────────────────────────────────────────────────────── */
function updateCamera(dt) {
  if (G.state === 'play' || G.state === 'dying') {
    G.camBlend = Math.min(1, G.camBlend + dt * 1.5);
    const back = 17 + G.boostFx * 4;
    pathAt(G.s - back, tmpV);
    camPos.set(tmpV.x + G.ox * .62, tmpV.y + G.oy * .55 + 4.6, tmpV.z);
    pathAt(G.s + 34, tmpV2);
    camTarget.set(tmpV2.x + G.ox * .35, tmpV2.y + G.oy * .35 + 1.2, tmpV2.z);
    if (G.state === 'dying') {
      camPos.lerp(craft.position.clone().add(new T.Vector3(10, 8, 18)), Math.min(1, G.deathT * .5));
      camTarget.copy(craft.position);
    }
    if (G.camBlend < 1) {
      const o = orbitPos(tmpV.set(0, 0, 0));
      camPos.lerp(o, 1 - G.camBlend);
    }
    camera.position.lerp(camPos, 1 - Math.exp(-11 * dt));
    const sh = G.shake;
    if (sh > .05) {
      camera.position.x += rnd(-sh, sh) * .06;
      camera.position.y += rnd(-sh, sh) * .06;
      camera.position.z += rnd(-sh, sh) * .04;
    }
    camera.lookAt(camTarget);
    camera.rotation.z += -G.vx * 0.0016 + rnd(-1, 1) * G.shake * 0.0009;
    camera.fov = damp(camera.fov, 64 + G.boostFx * 17, 5, dt);
    camera.updateProjectionMatrix();
  } else {
    orbit.idle += dt;
    if (!orbit.drag && orbit.idle > 2.2) orbit.tTh += dt * 0.09;
    orbit.th = damp(orbit.th, orbit.tTh, 6, dt);
    orbit.ph = damp(orbit.ph, orbit.tPh, 6, dt);
    orbit.dist = damp(orbit.dist, orbit.tDist, 5, dt);
    const p = orbitPos(tmpV.set(0, 0, 0));
    camera.position.lerp(p, 1 - Math.exp(-9 * dt));
    camera.lookAt(craft.position.x, craft.position.y + 1.2, craft.position.z);
    camera.fov = damp(camera.fov, 58, 4, dt);
    camera.updateProjectionMatrix();
  }
  G.shake *= Math.exp(-4.5 * dt);
}
const _op = new T.Vector3();
function orbitPos() {
  const sp = Math.sin(orbit.ph), cp = Math.cos(orbit.ph);
  return _op.set(
    craft.position.x + Math.sin(orbit.th) * sp * orbit.dist,
    craft.position.y + cp * orbit.dist + 2,
    craft.position.z + Math.cos(orbit.th) * sp * orbit.dist
  );
}

/* ── resize ───────────────────────────────────────────────────────────── */
let resizeTimer = null;
function onResize() {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, DPR_CAP));
  renderer.setSize(innerWidth, innerHeight);
  sizeRTs();
}
addEventListener('resize', () => { clearTimeout(resizeTimer); resizeTimer = setTimeout(onResize, 90); });
addEventListener('orientationchange', () => setTimeout(onResize, 260));

renderer.domElement.addEventListener('webglcontextlost', e => {
  e.preventDefault();
  window.__nfLoad.fail('The graphics context was lost. Reload to restart the trial.');
});

/* ── main loop ────────────────────────────────────────────────────────── */
let last = performance.now(), tSec = 0, hudAcc = 0;
function frame(now) {
  requestAnimationFrame(frame);
  let dt = (now - last) / 1000; last = now;
  if (dt > 0.05) dt = 0.05;
  tSec += dt;

  if (G.state === 'play') updatePlay(dt);
  else if (G.state === 'dying') {
    G.deathT += dt;
    G.speed = damp(G.speed, 0, 1.6, dt);
    G.s += G.speed * dt;
    if (craft.visible) {
      craft.position.y -= dt * 6; craft.rotation.z += dt * 1.4; craft.rotation.x += dt * .6;
    }
    if (G.deathT > 1.5) showEnd();
  } else {
    /* idle drift on briefing screens */
    G.runT += dt;
    craft.position.y = pathY(0) + Math.sin(tSec * .8) * .6;
    craft.rotation.z = Math.sin(tSec * .6) * .05;
    craft.rotation.x = Math.sin(tSec * .45) * .03;
    craft.userData.exhausts.forEach(p => { p.material.uniforms.uInt.value = .5 + Math.sin(tSec * 3) * .08; });
    engineLight.position.copy(craft.position); engineLight.intensity = 2.2;
    for (const g of gates) g.userData.field.material.uniforms.uTime.value = tSec;
    for (const c of cells) { c.rotation.y += dt * 1.2; c.userData.halo.lookAt(camera.position); }
    for (const h of hazards) { if (h.userData.alive) { h.userData.drone.rotation.y += dt; h.userData.halo.lookAt(camera.position); } }
    shadowBlob.position.set(craft.position.x, .08, craft.position.z);
  }

  updateWorld(dt, tSec);
  updateParts(dt);
  updateCamera(dt);

  G.flash *= Math.exp(-4 * dt);
  compMat.uniforms.uTime.value = tSec;
  compMat.uniforms.uBoost.value = G.boostFx;
  compMat.uniforms.uDamage.value = G.damage;
  compMat.uniforms.uFlash.value = G.flash;
  compMat.uniforms.uBloom.value = 0.85 + G.boostFx * .35;
  compMat.uniforms.uFade.value = G.fade;

  hudAcc += dt;
  if (hudAcc > .5 && G.state === 'play') { hudAcc = 0; syncHUD(); }

  renderFrame();
}

/* ── boot ─────────────────────────────────────────────────────────────── */
window.__nfLoad.step(82, 'Igniting engines…');
setSound(A.on);
toMenu();
onResize();
/* warm-up compile so the first frame is not a stutter */
renderer.compile(scene, camera);
renderFrame();
window.__nfLoad.step(100, 'Ready.');
setTimeout(() => {
  const l = $('load');
  l.style.transition = 'opacity .5s ease';
  l.style.opacity = '0';
  setTimeout(() => { l.hidden = true; }, 520);
}, 260);
requestAnimationFrame(frame);

})();
