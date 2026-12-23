


/* ========== CONFIG ========== */
const CONFIG = {
  palette: {
    skyTop: '#7391a8', skyMid: '#a9b2a8', horizon: '#d4ccba',
    fog: '#d4ccba', ground: '#55635a',
    steel: 0xc9ced6, frame: 0x5e636b, pipeOrange: 0xe2732a, pipeTeal: 0x17b9c6,
    catalyst: 0x8fd98a, liquid: 0x6f8a3a, data: 0x39c6ff, beacon: 0xff3b2f, distant: 0x232833,
  },
  camera: { pos: [238,188,280], target: [-3,24,0], minDistance: 50, maxDistance: 1100, maxPolar: 1.46 },
  fogDensity: 0.00066,
  exposure: 1.02,
  cutaway: { start: 1.68, length: 4.18 },   // 剖口朝初始相机
  particles: 2000,
  autoRotate: false, autoRotateSpeed: 0.26,
  maxPixelRatio: 1.5,
  showFps: false,
};

/* ========== 渲染器 / 场景 / 相机 ========== */
const app = document.getElementById('app');
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio || 1, CONFIG.maxPixelRatio));
renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = CONFIG.exposure;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
app.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(CONFIG.palette.fog, CONFIG.fogDensity);

const PORTRAIT = innerHeight > innerWidth * 1.15;
const camera = new THREE.PerspectiveCamera(PORTRAIT ? 56 : 42, innerWidth / innerHeight, 1, 6000);
// 竖屏（手机）视野更窄：开大 FOV + 抬高目标点，避免主体挤在画面下缘、上方大片空黑
camera.position.set(...(PORTRAIT ? [130, 108, 186] : CONFIG.camera.pos));

const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(...(PORTRAIT ? [2, 40, 0] : CONFIG.camera.target));
controls.enableDamping = true;
controls.dampingFactor = .06;
controls.minDistance = CONFIG.camera.minDistance;
controls.maxDistance = CONFIG.camera.maxDistance;
controls.maxPolarAngle = CONFIG.camera.maxPolar;
controls.autoRotate = CONFIG.autoRotate;
controls.autoRotateSpeed = CONFIG.autoRotateSpeed;
controls.addEventListener('start',()=>{ if(typeof camAnim!=='undefined') camAnim=null; });

// 竖屏自适应：横向视野随宽高比收窄。按"最长边容下厂区"计算，再抬高机位俯视，
// 避免把相机推到很远导致画面里只剩一小块
(function frameForAspect() {
  const aspect = innerWidth / innerHeight;
  if (aspect >= 1) return;
  const tgt = new THREE.Vector3(...CONFIG.camera.target);
  // 竖屏时拉远至 1.55 倍，同时把相机抬高（更俯视），让厂区在竖幅里占满宽度
  const dir = camera.position.clone().sub(tgt).normalize();
  const dist = camera.position.distanceTo(tgt) * 1.34;
  dir.y = Math.max(dir.y, .5);
  camera.position.copy(tgt).add(dir.normalize().multiplyScalar(dist));
  // 目标点上移，把天空留白让给厂区
  const lift = CONFIG.camera.target[1] + 16;
  camera.position.y += 6; controls.target.y = lift; camera.lookAt(controls.target);
})();

const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

/* ========== 材质 ========== */
const DS = THREE.DoubleSide;

// 圆形点贴图：PointsMaterial 不给 map 时每个粒子渲染成硬边正方形，
// 近景会看成"白色纸屑"。所有点粒子统一用这张径向渐变贴图，得到柔和的圆点。
const DOT_TEX = (() => {
  const s = 64, c = document.createElement('canvas'); c.width = c.height = s;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(.35, 'rgba(255,255,255,.85)');
  grd.addColorStop(.7, 'rgba(255,255,255,.28)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd; g.fillRect(0, 0, s, s);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  // 关 mipmap：粒子在屏幕上很小时会采样最粗一级 mipmap，径向渐变被平均成均匀方块，
  // 看上去就是「白色小方块/纸片」。只用线性过滤后小粒子仍是柔边圆点。
  t.generateMipmaps = false; t.minFilter = THREE.LinearFilter;
  return t;
})();

const MAT = {
  steel:  new THREE.MeshStandardMaterial({ color: 0xb3bac4, metalness: .9, roughness: .32, side: DS, envMapIntensity: 1.35, emissive: 0x171c23, emissiveIntensity: .28 }),
  steelD: new THREE.MeshStandardMaterial({ color: 0x818890, metalness: .9, roughness: .44, side: DS, emissive: 0x1d232c, emissiveIntensity: .32 }),
  // 远装置：偏冷、少高光，避免大面积反光把体量切碎
  steelFar: new THREE.MeshStandardMaterial({ color: 0x8d949d, metalness: .72, roughness: .52, side: DS, emissive: 0x1a2029, emissiveIntensity: .3 }),
  tankShell: new THREE.MeshStandardMaterial({ color: 0x7f868e, metalness: .5, roughness: .62, side: DS, emissive: 0x1c222a, emissiveIntensity: .3 }),
  frame:  new THREE.MeshStandardMaterial({ color: CONFIG.palette.frame, metalness: .8, roughness: .5 }),
  orange: new THREE.MeshStandardMaterial({ color: 0xc4652c, metalness: .55, roughness: .4 }),
  teal:   new THREE.MeshStandardMaterial({ color: 0x1f7f88, metalness: .55, roughness: .45 }),
  tray:   new THREE.MeshStandardMaterial({ color: 0x888e96, metalness: .12, roughness: .9, emissive: 0x3d434b, emissiveIntensity: .8, side: DS }),
  trayEdge: new THREE.MeshStandardMaterial({ color: 0xb2b8c0, metalness: .82, roughness: .38, emissive: 0x232a33, emissiveIntensity: .3 }),
  liquid: new THREE.MeshStandardMaterial({ color: 0x6a8228, metalness: 0, roughness: .4, transparent: true, opacity: .6,
           emissive: 0x56691c, emissiveIntensity: 1.3, depthWrite: false, side: THREE.BackSide }),
  liquidTop: new THREE.MeshStandardMaterial({ color: 0x7e9a3e, metalness: .1, roughness: .22,
           emissive: 0x6f8a24, emissiveIntensity: 1.15, transparent: true, opacity: .92,
           side: THREE.DoubleSide, depthWrite: false }),
  motor:  new THREE.MeshStandardMaterial({ color: 0x59657a, metalness: .7, roughness: .35 }),
  edge:   new THREE.MeshStandardMaterial({ color: 0xeef2f6, metalness: .9, roughness: .2, emissive: 0x6fb6ff, emissiveIntensity: .35 }),
  cyclo:  new THREE.MeshStandardMaterial({ color: 0xc9ced6, metalness: .85, roughness: .32, envMapIntensity: 1.5, emissive: 0x4a5468, emissiveIntensity: .8 }),
  stripe: new THREE.MeshStandardMaterial({ color: 0xd1a016, metalness: .2, roughness: .6 }),
  concrete: new THREE.MeshStandardMaterial({ color: 0x6b7178, metalness: .04, roughness: .92, emissive: 0x2a2e33, emissiveIntensity: .4 }),
  asphalt:  new THREE.MeshStandardMaterial({ color: 0x1a1c22, metalness: .05, roughness: .95 }),
  glassLit: new THREE.MeshStandardMaterial({ color: 0x17324a, metalness: .3, roughness: .18,
             emissive: 0x2f8fc4, emissiveIntensity: .85, transparent: true, opacity: .92 }),
  data:   new THREE.MeshBasicMaterial({ color: CONFIG.palette.data, transparent: true, opacity: .55,
           blending: THREE.AdditiveBlending, depthWrite: false }),
  dataSoft: new THREE.MeshBasicMaterial({ color: 0x38c8ff, transparent: true, opacity: .26,
           blending: THREE.AdditiveBlending, depthWrite: false }),
};

/* ========== 工具 ========== */
function roundedPath(pts, r = 1.2) {
  const path = new THREE.CurvePath();
  let cur = new THREE.Vector3(...pts[0]);
  for (let i = 1; i < pts.length - 1; i++) {
    const p = new THREE.Vector3(...pts[i]), n = new THREE.Vector3(...pts[i + 1]);
    const d1 = p.clone().sub(cur), d2 = n.clone().sub(p);
    const rr = Math.min(r, d1.length() * .45, d2.length() * .45);
    const a = p.clone().sub(d1.normalize().multiplyScalar(rr));
    const b = p.clone().add(d2.normalize().multiplyScalar(rr));
    if (a.distanceTo(cur) > 1e-3) path.add(new THREE.LineCurve3(cur.clone(), a));
    path.add(new THREE.QuadraticBezierCurve3(a, p, b));
    cur = b;
  }
  path.add(new THREE.LineCurve3(cur.clone(), new THREE.Vector3(...pts[pts.length - 1])));
  return path;
}
function makePipe(pts, radius, mat, bend = 1.2) {
  const path = roundedPath(pts, bend);
  const seg = Math.max(20, pts.length * 18);
  const mesh = new THREE.Mesh(new THREE.TubeGeometry(path, seg, radius, 10, false), mat);
  const fl = new THREE.Group();
  for (const [idx, dir] of [[0, 1], [pts.length - 1, -1]]) {
    const a = new THREE.Vector3(...pts[idx]), b = new THREE.Vector3(...pts[idx + dir]);
    const f = new THREE.Mesh(new THREE.CylinderGeometry(radius * 1.6, radius * 1.6, radius * .9, 12), MAT.frame);
    f.position.copy(a);
    f.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.sub(a).normalize());
    fl.add(f);
  }
  return new THREE.Group().add(mesh, fl);
}
function makeVessel(profile, mat = MAT.steel, cut = true) {
  const pts = profile.map(([r, y]) => new THREE.Vector2(r, y));
  const g = cut
    ? new THREE.LatheGeometry(pts, 56, CONFIG.cutaway.start, CONFIG.cutaway.length)
    : new THREE.LatheGeometry(pts, 40);
  const grp = new THREE.Group();
  grp.add(new THREE.Mesh(g, mat));
  if (cut) {
    for (const phi of [CONFIG.cutaway.start, CONFIG.cutaway.start + CONFIG.cutaway.length]) {
      const path = new THREE.CurvePath();
      const p3 = pts.map(v => new THREE.Vector3(Math.sin(phi) * v.x, v.y, Math.cos(phi) * v.x));
      for (let i = 1; i < p3.length; i++) path.add(new THREE.LineCurve3(p3[i - 1], p3[i]));
      grp.add(new THREE.Mesh(new THREE.TubeGeometry(path, pts.length * 3, .14, 5, false), MAT.edge));
    }
  }
  return grp;
}
function makeHorizontalVessel(r, len, mat = MAT.steel) {
  const p = [];
  for (let i = 0; i <= 8; i++) { const a = i / 8 * Math.PI / 2; p.push(new THREE.Vector2(Math.sin(a) * r, -len / 2 - Math.cos(a) * r)); }
  p.push(new THREE.Vector2(r, len / 2));
  for (let i = 1; i <= 8; i++) { const a = i / 8 * Math.PI / 2; p.push(new THREE.Vector2(Math.cos(a) * r, len / 2 + Math.sin(a) * r)); }
  const m = new THREE.Mesh(new THREE.LatheGeometry(p, 32), mat);
  m.rotation.z = -Math.PI / 2;
  return m;
}
const shadowTex = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d'), gr = g.createRadialGradient(64, 64, 4, 64, 64, 64);
  gr.addColorStop(0, 'rgba(0,0,0,.7)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
})();
function addContactShadow(group, r, x = 0, z = 0) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(r * 2, r * 2),
    new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false }));
  m.rotation.x = -Math.PI / 2; m.position.set(x, .3, z); group.add(m);   // 必须在厂区地坪（y=.12）之上，否则整片接触阴影被地坪盖住
}
// 塔器框架：四腿 + 多层格栅平台 + 栏杆 + 斜撑
// 平台不用实心环片（侧看是一条粗白带，像套环）；改用放射状格栅条 + 内外边梁，读作可站人的平台
const grateMat = new THREE.MeshStandardMaterial({ color: 0x6e747c, metalness: .75, roughness: .55 });
const grateDark = new THREE.MeshStandardMaterial({ color: 0x4b5158, metalness: .6, roughness: .7, emissive: 0x1c2126, emissiveIntensity: .5 });
function createStructure(radius, height, levels, coreR, mat = MAT.frame) {
  const g = new THREE.Group();
  const legGeo = new THREE.BoxGeometry(.42, height, .42);
  for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
    const leg = new THREE.Mesh(legGeo, mat);
    leg.position.set(sx * radius, height / 2, sz * radius); g.add(leg);
    // 腿间横撑：沿四面把相邻立柱连起来（不再用"竖直斜杆"，之前那版是游离的细杆，近景极假）
    for (let i = 0; i < levels.length; i++) {
      const y0 = levels[i] - 6, y1 = levels[i];
      if (y0 < 3) continue;
      const my = (y0 + y1) / 2, span = radius * 2;
      // 在 x 面（沿 z 方向的两根立柱之间）
      const b1 = new THREE.Mesh(new THREE.BoxGeometry(.14, .14, span), mat);
      b1.position.set(sx * radius, my, 0); g.add(b1);
      // 在 z 面（沿 x 方向的两根立柱之间）
      const b2 = new THREE.Mesh(new THREE.BoxGeometry(span, .14, .14), mat);
      b2.position.set(0, my, sz * radius); g.add(b2);
    }
  }
  const innerR = Math.max(coreR + .15, radius * .55);
  const outerR = radius + .55;
  const railGeo = new THREE.TorusGeometry(outerR, .055, 4, 36);
  const ringBeamGeo = new THREE.TorusGeometry(outerR, .1, 4, 36);
  const innerBeamGeo = new THREE.TorusGeometry(innerR, .08, 4, 32);
  const spokeGeo = new THREE.BoxGeometry(outerR - innerR, .07, .12);
  for (const y of levels) {
    // 内外边梁
    for (const [geo, yy] of [[ringBeamGeo, y], [innerBeamGeo, y]]) {
      const m = new THREE.Mesh(geo, mat); m.rotation.x = Math.PI / 2; m.position.y = yy; g.add(m);
    }
    // 放射状格栅条：只要 12 根、更细更暗。原来 18 根 + 亮灰，远看每个平台都成了一团白刺球
    const spokes = 12;
    for (let k = 0; k < spokes; k++) {
      const a = k / spokes * Math.PI * 2;
      const sp = new THREE.Mesh(spokeGeo, grateDark);
      sp.position.set(Math.cos(a) * (innerR + outerR) / 2, y, Math.sin(a) * (innerR + outerR) / 2);
      sp.rotation.y = -a; g.add(sp);
    }
    // 两道栏杆（上扶手 + 中横杆）
    const rail = new THREE.Mesh(railGeo, mat); rail.rotation.x = Math.PI / 2; rail.position.y = y + 1.05; g.add(rail);
    const rail2 = new THREE.Mesh(railGeo, mat); rail2.rotation.x = Math.PI / 2; rail2.position.y = y + .55; g.add(rail2);
    // 栏杆立柱
    for (let k = 0; k < 8; k++) {
      const a = k / 8 * Math.PI * 2 + .2;
      const post = new THREE.Mesh(new THREE.BoxGeometry(.07, 1.05, .07), mat);
      post.position.set(Math.cos(a) * outerR, y + .52, Math.sin(a) * outerR); g.add(post);
    }
    // 三角托架：把伸出的平台"托"回塔壳，否则远看是一圈悬空白片
    for (let k = 0; k < 8; k++) {
      const a = k / 8 * Math.PI * 2 + .2;
      const len = Math.hypot(outerR - coreR, 1.5);
      const brk = new THREE.Mesh(new THREE.BoxGeometry(len, .1, .1), mat);
      brk.position.set(Math.cos(a) * (coreR + outerR) / 2, y - .72, Math.sin(a) * (coreR + outerR) / 2);
      brk.rotation.y = -a; brk.rotation.z = .46; g.add(brk);
    }
  }
  return g;
}
function seededRandom(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
// 给装置组开启投影/受影：跳过点云、线、精灵这类不参与阴影的对象
function enableShadows(obj) {
  obj.traverse(o => {
    if (!o.isMesh || o.isPoints || o.isLine || o.isSprite) return;
    const m = o.material;
    if (!m || m.isMeshBasicMaterial || m.isSpriteMaterial) return;   // 天空/剪影/光效/面板不投影
    if (m.transparent && m.opacity < .55) return;                    // 液体、玻璃等半透不投影
    o.castShadow = true; o.receiveShadow = true;
  });
}
// 流化床内颗粒的允许半径随高度变化（锥底段线性放大，床层段恒定）
function bedRadius(y) { return y < 9 ? 1.3 + (y - 1.6) * 3.9 / 7.4 : 4.9; }

/* ========== 天空 ========== */
function createSky() {
  const c = document.createElement('canvas'); c.width = 4; c.height = 512;
  const g = c.getContext('2d'), gr = g.createLinearGradient(0, 0, 0, 512);
  // 清晨天空：天顶柔蓝灰 → 中层过渡 → 地平线暖米色，连续无色带；地平线色=雾色，天地接缝消失
  gr.addColorStop(0, '#587a9c'); gr.addColorStop(.3, '#7a97ad');
  gr.addColorStop(.42, '#aab3a8'); gr.addColorStop(.48, '#cbc3ae');
  gr.addColorStop(.505, '#d4ccba');
  // 地平线以下：同一暖色系渐暗，不再出现棕红横带
  gr.addColorStop(.53, '#c4bba8'); gr.addColorStop(.56, '#aea695');
  gr.addColorStop(.6, '#968f82'); gr.addColorStop(.66, '#7f7a70');
  gr.addColorStop(.75, '#6a665f'); gr.addColorStop(1, '#56534f');
  g.fillStyle = gr; g.fillRect(0, 0, 4, 512);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const sky = new THREE.Mesh(new THREE.SphereGeometry(2400, 48, 64),
    new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide, fog: false }));
  scene.add(sky);

  // 太阳光晕：挪到与主光同方位（-x 略偏 -z、仰角≈16°），加性混合；开深度测试避免透过设备发光
  const gc = document.createElement('canvas'); gc.width = gc.height = 256;
  const gg = gc.getContext('2d'), rg = gg.createRadialGradient(128, 128, 0, 128, 128, 128);
  rg.addColorStop(0, 'rgba(255,216,152,.55)');
  rg.addColorStop(.18, 'rgba(255,198,132,.3)');
  rg.addColorStop(.45, 'rgba(238,172,108,.1)');
  rg.addColorStop(.72, 'rgba(150,104,66,.015)');
  rg.addColorStop(1, 'rgba(0,0,0,0)');
  gg.fillStyle = rg; gg.fillRect(0, 0, 256, 256);
  const gt = new THREE.CanvasTexture(gc); gt.colorSpace = THREE.SRGBColorSpace;
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: gt, transparent: true, depthWrite: false, fog: false,
    blending: THREE.AdditiveBlending
  }));
  glow.position.set(-1750, 520, -570); glow.scale.set(1100, 420, 1); scene.add(glow);

  // 贴地平线的宽幅暖雾带：把天空的暖色往地面方向压下来，缝掉天地色温差
  const bc = document.createElement('canvas'); bc.width = 256; bc.height = 64;
  const bg = bc.getContext('2d'), bgd = bg.createLinearGradient(0, 0, 0, 64);
  bgd.addColorStop(0, 'rgba(236,208,164,0)'); bgd.addColorStop(.42, 'rgba(236,208,164,.9)');
  bgd.addColorStop(.62, 'rgba(228,196,148,.75)'); bgd.addColorStop(1, 'rgba(222,190,142,0)');
  bg.fillStyle = bgd; bg.fillRect(0, 0, 256, 64);
  const bt = new THREE.CanvasTexture(bc); bt.colorSpace = THREE.SRGBColorSpace;
  const band = new THREE.Sprite(new THREE.SpriteMaterial({
    map: bt, transparent: true, opacity: .3, depthWrite: false, fog: false
  }));
  band.position.set(-1250, 80, -760); band.scale.set(3200, 260, 1); scene.add(band);
}
/* ========== 地面 / 道路 ========== */
const PAD = { w: 480, d: 260, cx: 0, cz: 0 };
function createGround() {
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(6000, 6000),
    new THREE.MeshStandardMaterial({ color: 0x0b0c10, metalness: .1, roughness: .85, envMapIntensity: .15 }));
  ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);

  // 厂区地坪（分块混凝土纹理）
  const c = document.createElement('canvas'); c.width = c.height = 512;
  const g = c.getContext('2d');
  g.fillStyle = '#464b53'; g.fillRect(0, 0, 512, 512);
  // 分缝对比压到很低：抬高后近景不会出现"大块错位方格"
  g.strokeStyle = 'rgba(255,255,255,.035)'; g.lineWidth = 2;
  g.strokeRect(0, 0, 512, 512);
  g.strokeStyle = 'rgba(0,0,0,.055)'; g.lineWidth = 1;
  for (let i = 1; i < 4; i++) { g.beginPath(); g.moveTo(i * 128, 0); g.lineTo(i * 128, 512); g.stroke(); g.beginPath(); g.moveTo(0, i * 128); g.lineTo(512, i * 128); g.stroke(); }
  const tex = new THREE.CanvasTexture(c); tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace; tex.repeat.set(PAD.w / 32, PAD.d / 32);
  const pad = new THREE.Mesh(new THREE.PlaneGeometry(PAD.w, PAD.d),
    new THREE.MeshStandardMaterial({ map: tex, metalness: .05, roughness: .88, envMapIntensity: .22 }));
  pad.rotation.x = -Math.PI / 2; pad.position.set(PAD.cx, .12, PAD.cz); pad.receiveShadow = true; scene.add(pad);

  // 装置区之间的铺装分区色块，避免一整块灰板
  for (const [x, z, w, d, col] of [
    [-168, -62, 82, 44, 0x3c4048], [-95, -70, 56, 38, 0x3e424a],
    [105, -56, 96, 40, 0x3c4048], [-150, 80, 130, 52, 0x41454d],
    [80, 80, 60, 40, 0x3c4048], [172, 72, 62, 46, 0x3e424a], [-58, 40, 56, 30, 0x464a52],
  ]) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, .16, d),
      new THREE.MeshStandardMaterial({ color: col, metalness: .05, roughness: .9 }));
    m.position.set(x, .2, z); scene.add(m);
  }

  // 道路
  const roads = [
    [0, 36, PAD.w - 20, 13], [0, -104, PAD.w - 20, 10],
    [-50, -32, 11, 152], [142, 8, 11, 236],
  ];
  for (const [x, z, w, d] of roads) {
    const r = new THREE.Mesh(new THREE.PlaneGeometry(w, d), MAT.asphalt);
    r.rotation.x = -Math.PI / 2; r.position.set(x, .26, z); scene.add(r);
  }
  // 道路中心虚线
  const dash = new THREE.InstancedMesh(new THREE.BoxGeometry(3.2, .04, .34), MAT.stripe, 320);
  const dd = new THREE.Object3D(); let k = 0;
  for (let x = -PAD.w / 2 + 12; x < PAD.w / 2 - 12 && k < 160; x += 7) {
    dd.position.set(x, .31, 36); dd.rotation.y = 0; dd.updateMatrix(); dash.setMatrixAt(k++, dd.matrix);
    dd.position.set(x, .31, -104); dd.updateMatrix(); dash.setMatrixAt(k++, dd.matrix);
  }
  for (let z = -104; z < 36 && k < 320; z += 7) {
    dd.position.set(-50, .31, z); dd.rotation.y = Math.PI / 2; dd.updateMatrix(); dash.setMatrixAt(k++, dd.matrix);
    dd.position.set(142, .31, z); dd.updateMatrix(); dash.setMatrixAt(k++, dd.matrix);
  }
  dash.count = k; dash.computeBoundingSphere(); scene.add(dash);

  // 地坪裙边：把 0.12 厚的铺装"落"到地面上，消除整块板边缘发白的悬空感
  const skirtMat = new THREE.MeshStandardMaterial({ color: 0x33383f, metalness: .05, roughness: .95 });
  const skirt = new THREE.Mesh(new THREE.BoxGeometry(PAD.w + 1.2, 1.8, PAD.d + 1.2), skirtMat);
  skirt.position.set(PAD.cx, -.9 + .12, PAD.cz); skirt.receiveShadow = true; scene.add(skirt);
  // 外围过渡带：一圈略宽的碎石色垫层，让厂区和黑地面之间有过渡，不出现硬边
  const apron = new THREE.Mesh(new THREE.PlaneGeometry(PAD.w + 190, PAD.d + 190),
    new THREE.MeshStandardMaterial({ color: 0x1b1e24, metalness: .05, roughness: .98 }));
  apron.rotation.x = -Math.PI / 2; apron.position.set(PAD.cx, .06, PAD.cz); apron.receiveShadow = true;
  scene.add(apron);

  // 厂区围墙 + 红色警示边界（低矮，只做轮廓）
  const wallMat = new THREE.MeshStandardMaterial({ color: 0x3c4048, metalness: .1, roughness: .9 });
  for (const [x, z, w, d] of [[0, PAD.d / 2 - 1, PAD.w, 1.4], [0, -PAD.d / 2 + 1, PAD.w, 1.4],
                              [PAD.w / 2 - 1, 0, 1.4, PAD.d], [-PAD.w / 2 + 1, 0, 1.4, PAD.d]]) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, 2.4, d), wallMat);
    m.position.set(x, 1.2, z); scene.add(m);
  }
}

/* ========== 光照 ========== */
function createLights() {
  // 清晨低角度暖 key + 冷色天光：这里给初值，createMorningArt 改过之后由 artLighting 统一覆盖为最终值
  scene.add(new THREE.HemisphereLight(0xc4d3e2, 0x5b5247, 1.1));
  const sun = new THREE.DirectionalLight(0xffc48c, 4.6); sun.position.set(-520, 165, -170); scene.add(sun);
  // 主光投影：低角度长影，阴影视锥罩住全厂（480×260）
  sun.castShadow = true;
  sun.shadow.mapSize.set(PORTRAIT ? 2048 : 4096, PORTRAIT ? 2048 : 4096);
  const sc = sun.shadow.camera;
  sc.left = -270; sc.right = 270; sc.top = 270; sc.bottom = -270; sc.near = 10; sc.far = 1500;
  sun.shadow.bias = -0.0003;
  sun.shadow.normalBias = .2;
  // 冷色 fill 补在镜头一侧保住暗部层次；rim/top 只留一点方向感
  const fill = new THREE.DirectionalLight(0x9cb8d8, .42); fill.position.set(300, 180, 320); scene.add(fill);
  const rim = new THREE.DirectionalLight(0xa8bcf0, .18); rim.position.set(-260, 120, 340); scene.add(rim);
  const top = new THREE.DirectionalLight(0xcfe2ff, .2); top.position.set(40, 420, 80); scene.add(top);
  // 局部点光：黄昏遗留，artLighting 里统一压成微弱点缀
  for (const [x, y, z, col, it, dist] of [
    [-30, 26, 8, 0x7cfc6a, 90, 70], [-4, 26, 12, 0x39c6ff, 420, 80],
    [22, 50, 10, 0x39c6ff, 420, 90], [-22, 46, 8, 0xff9a5a, 380, 90],
    [0, 96, 6, 0x55d8ff, 900, 150], [205, 118, -95, 0xff7a35, 1200, 180],
    [-165, 60, -62, 0x6fb6ff, 380, 120], [105, 40, -56, 0xffa465, 420, 120],
  ]) { const l = new THREE.PointLight(col, it, dist, 1.8); l.position.set(x, y, z); scene.add(l); }
}
/* ========== 常减压装置 CDU（左侧塔群） ========== */
function createCDU() {
  const g = new THREE.Group();
  // 三座主塔：高度递减、直径递减，读出"系列"
  const cols = [
    { x: -196, z: -64, h: 84, r: 5.4, name: 'T-101' },
    { x: -176, z: -74, h: 72, r: 4.6, name: 'T-102' },
    { x: -156, z: -64, h: 60, r: 4.0, name: 'T-103' },
  ];
  for (const c of cols) {
    const t = new THREE.Group(); t.position.set(c.x, 0, c.z);
    t.add(makeVessel([[0, 3], [c.r * .9, 3.6], [c.r, 4.6], [c.r, c.h], [c.r * .82, c.h + 1.6], [0, c.h + 2.3]], MAT.steelFar, false));
    const skirt = new THREE.Mesh(new THREE.CylinderGeometry(c.r * .95, c.r * 1.02, 3.4, 32), MAT.steelD); skirt.position.y = 1.7; t.add(skirt);
    const nz = new THREE.Mesh(new THREE.CylinderGeometry(.75, .75, 1.4, 16), MAT.steelD); nz.position.y = c.h + 2.9; t.add(nz);
    // 塔侧平台（每隔 14m 一层）
    const lv = []; for (let y = 16; y < c.h - 6; y += 14) lv.push(y);
    t.add(createStructure(c.r + 1.6, c.h - 2, lv, c.r));
    g.add(t);
    addContactShadow(g, c.r + 4, c.x, c.z);
  }
  // 加热炉 H-101：箱体 + 双烟囱 + 燃烧器
  const fur = new THREE.Group(); fur.position.set(-206, 0, -42);
  const box = new THREE.Mesh(new THREE.BoxGeometry(16, 22, 18), MAT.steelFar); box.position.y = 11; fur.add(box);
  const roof = new THREE.Mesh(new THREE.BoxGeometry(17, .8, 19), MAT.frame); roof.position.y = 22.4; fur.add(roof);
  for (const sx of [-4, 4]) {
    const st = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.9, 16, 14), MAT.steelD);
    st.position.set(sx, 30, -4); fur.add(st);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(1.9, 1.9, 1.6, 14), MAT.frame);
    cap.position.set(sx, 38.4, -4); fur.add(cap);
  }
  // 炉管 + 平台
  for (let i = 0; i < 3; i++) {
    const pl = new THREE.Mesh(new THREE.BoxGeometry(16.4, .3, 2.2), MAT.frame); pl.position.set(0, 13 + i * 3.4, 9.6); fur.add(pl);
    const rl = new THREE.Mesh(new THREE.BoxGeometry(16.4, .12, .12), MAT.frame); rl.position.set(0, 14.2 + i * 3.4, 10.6); fur.add(rl);
  }
  for (let i = 0; i < 7; i++) {
    const b = new THREE.Mesh(new THREE.CylinderGeometry(.5, .5, 1.2, 10), MAT.orange);
    b.position.set(-6 + i * 2.4, 1.2, 9.4); fur.add(b);
  }
  addContactShadow(fur, 14);
  g.add(fur);
  // 换热器排：每台都有鞍座 + 顶部/底部接管，并串到同一根进料母管上（不留孤立壳体）
  for (let i = 0; i < 5; i++) {
    const z = -44 + i * 7.5;
    const ex = makeHorizontalVessel(1.5, 9, MAT.steelFar);
    ex.position.set(-148, 3.2, z); g.add(ex);
    for (const dz of [-3.4, 3.4]) {
      const sd = new THREE.Mesh(new THREE.BoxGeometry(3.4, 2.2, 1.1), MAT.frame);
      sd.position.set(-148, 1.1, z + dz); g.add(sd);
    }
    // 上下接管 + 法兰
    for (const [dy, col] of [[2.6, MAT.orange], [-2.6, MAT.teal]]) {
      const noz = new THREE.Mesh(new THREE.CylinderGeometry(.34, .34, 1.5, 12), col);
      noz.position.set(-148 + 3.2, 3.2 + dy, z); g.add(noz);
      const fl = new THREE.Mesh(new THREE.CylinderGeometry(.52, .52, .2, 12), MAT.frame);
      fl.position.set(-148 + 3.2, 3.2 + dy + Math.sign(dy) * .8, z); g.add(fl);
    }
  }
  // 换热器上部母管：把五台串成一组，不再是五个孤立壳体
  g.add(makePipe([[-144.8, 6.4, -46], [-144.8, 6.4, -14]], .42, MAT.orange, 1));
  g.add(makePipe([[-144.8, .6, -46], [-144.8, .6, -14]], .36, MAT.teal, 1));
  scene.add(g);
  return g;
}

/* ========== 催化裂化 FCC（提升管 + 再生器） ========== */
function createFCC() {
  const g = new THREE.Group(); g.position.set(-100, 0, -74);
  // 提升管
  const riser = new THREE.Mesh(new THREE.CylinderGeometry(1.7, 2.1, 40, 20), MAT.steelFar);
  riser.position.y = 20; g.add(riser);
  const riserTop = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 1.9, 6, 20), MAT.steelFar);
  riserTop.position.y = 43; g.add(riserTop);
  // 再生器（大直径、带封头，架在框架上）
  const regen = new THREE.Group(); regen.position.set(15, 0, 2);
  regen.add(makeVessel([[0, 22], [4.4, 22.6], [6.6, 25.5], [6.6, 40], [5.6, 44], [0, 45.6]], MAT.steelFar, false));
  regen.add(createStructure(8.4, 22, [10, 18], 6.6));
  // 顶部两级旋风
  for (const [dx, dz, r] of [[-2.6, -1.4, 1.7], [2.6, 1.4, 1.7]]) {
    const cyc = makeVessel([[0, 46], [r * .6, 46.2], [r, 48], [r, 54], [r * .7, 55.4], [0, 56]], MAT.steelFar, false);
    cyc.position.set(dx, 0, dz); regen.add(cyc);
  }
  g.add(regen);
  // 斜管（待生/再生催化剂）
  g.add(makePipe([[2.2, 44, 1.6], [6, 40, 2], [10, 30, 3], [12.5, 22, 2.6]], 1.1, MAT.steelD, 2));
  g.add(makePipe([[12, 24, 0], [8, 24, -1], [3, 26, 0], [1.8, 30, 0]], .9, MAT.steelD, 1.6));
  // 主分馏塔（FCC 配套）
  const frac = new THREE.Group(); frac.position.set(-14, 0, 12);
  frac.add(makeVessel([[0, 2.6], [3.4, 3.2], [4.2, 4.2], [4.2, 34], [3.4, 36], [0, 37]], MAT.steelFar, false));
  frac.add(createStructure(5.8, 30, [12, 22], 4.2));
  g.add(frac);
  addContactShadow(g, 20, 4, 2);
  scene.add(g);
  return g;
}

/* ========== 乙烯裂解炉群 + 急冷塔 ========== */
function createCracker() {
  const g = new THREE.Group();
  const xs = [74, 94, 114, 134];
  for (let i = 0; i < xs.length; i++) {
    const f = new THREE.Group(); f.position.set(xs[i], 0, -60);
    // 炉体
    const body = new THREE.Mesh(new THREE.BoxGeometry(12, 26, 15), MAT.steelFar); body.position.y = 13; f.add(body);
    // 侧壁燃烧器（成排亮点）
    for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(1.1, .9, .5), MAT.orange);
      b.position.set(-4.2 + c * 2.8, 5 + r * 7.4, 7.7); f.add(b);
    }
    // 对流段烟道 + 烟囱
    const duct = new THREE.Mesh(new THREE.BoxGeometry(9, 6, 7), MAT.steelD); duct.position.set(0, 29, -3); f.add(duct);
    const st = new THREE.Mesh(new THREE.CylinderGeometry(1.7, 2.1, 18, 14), MAT.steelD); st.position.set(0, 40, -3); f.add(st);
    // 顶部平台 + 爬梯
    const plat = new THREE.Mesh(new THREE.BoxGeometry(13.4, .35, 1.8), MAT.frame); plat.position.set(0, 26.4, 8); f.add(plat);
    for (let k = 0; k < 3; k++) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(13.4, .1, .1), MAT.frame);
      rail.position.set(0, 27 + k * .5, 8.9); f.add(rail);
    }
    addContactShadow(f, 11);
    g.add(f);
  }
  // 急冷塔 + 碱洗塔
  for (const [x, z, h, r] of [[152, -64, 64, 4.6], [166, -48, 52, 3.8]]) {
    const t = new THREE.Group(); t.position.set(x, 0, z);
    t.add(makeVessel([[0, 2.6], [r * .9, 3.2], [r, 4.2], [r, h], [r * .8, h + 1.4], [0, h + 2]], MAT.steelFar, false));
    t.add(createStructure(r + 1.8, h - 4, [14, 28, 42], r));
    g.add(t); addContactShadow(g, r + 4, x, z);
  }
  // 裂解气压缩机厂房（长条体量）
  const bld = new THREE.Mesh(new THREE.BoxGeometry(24, 12, 14), MAT.steelFar);
  bld.position.set(108, 6, -34); g.add(bld);
  const roofStrip = new THREE.Mesh(new THREE.BoxGeometry(24.4, .5, 14.4), MAT.frame); roofStrip.position.set(108, 12.3, -34); g.add(roofStrip);
  scene.add(g);
  return g;
}

/* ========== 罐区（立式拱顶 + 防火堤） ========== */
function createTankFarm() {
  const g = new THREE.Group();
  const rnd = seededRandom(31);
  const rows = [60, 88, 116], x0 = -198, dx = 40;
  // 三种罐体规格（大/中/小）+ 两种外装（裸钢 / 白色保温），避免"28 个同款白桶"
  const shellBare = new THREE.MeshStandardMaterial({ color: 0x8b939d, metalness: .55, roughness: .62 });
  const shellClad = new THREE.MeshStandardMaterial({ color: 0xb9bec6, metalness: .12, roughness: .82 });
  const sizeSet = [[10.2, 19.5], [8.4, 15], [6.6, 11.6]];
  const tankR = [];
  for (let r = 0; r < rows.length; r++) for (let c = 0; c < 4; c++) {
    const x = x0 + c * dx, z = rows[r];
    const [R0, H0] = sizeSet[(r * 4 + c) % 3];
    const R = R0 + rnd() * .9, H = H0 + rnd() * 1.6;
    tankR.push(R);
    const clad = ((r * 4 + c) % 5 === 1 || (r * 4 + c) % 7 === 3);
    const t = new THREE.Group(); t.position.set(x, 0, z);
    t.add(makeVessel([[0, .2], [R * .96, .2], [R, 1.4], [R, H], [R * .72, H + 2.2], [R * .34, H + 2.9], [0, H + 3]],
      clad ? shellClad : shellBare, false));
    // 罐壁加强环（每 5m 一道）：罐体有横向分节，才不像塑料桶
    for (let yy = 3.4; yy < H - 1; yy += 5) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(R * 1.004, .13, 5, 40), MAT.frame);
      ring.rotation.x = Math.PI / 2; ring.position.y = yy; t.add(ring);
    }
    // 底部座圈
    const base = new THREE.Mesh(new THREE.CylinderGeometry(R * 1.02, R * 1.05, 1.1, 32), MAT.frame);
    base.position.y = .55; t.add(base);
    // 侧壁盘梯立杆
    for (let k = 0; k <= 10; k += 5) {
      const a = -0.8 + k * .13;
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(.07, .07, H * k / 10 + 1, 5), MAT.frame);
      pole.position.set(Math.cos(a) * (R + .55), (H * k / 10 + 1) / 2 + 1.6, Math.sin(a) * (R + .55)); t.add(pole);
    }
    // 罐顶呼吸阀
    const vent = new THREE.Mesh(new THREE.CylinderGeometry(.45, .45, .9, 10), MAT.frame); vent.position.y = H + 3.4; t.add(vent);
    // 盘梯示意（沿罐壁的一串踏步）
    for (let k = 0; k < 10; k++) {
      const a = -0.8 + k * .13, yy = 2 + k * (H - 2) / 10;
      const step = new THREE.Mesh(new THREE.BoxGeometry(1.5, .12, .5), MAT.frame);
      step.position.set(Math.cos(a) * (R + .3), yy, Math.sin(a) * (R + .3)); step.rotation.y = -a; t.add(step);
    }
    // M5 罐顶接管：中心立管 → 罐顶径向管 → 罐壁一侧下弯，读出收发油流程
    t.add(cy(.3, 1.8, MAT.steelD, 0, H + 3.6, 0, 10));
    const trun = cy(.26, R * .92, MAT.steelD, R * .47, H + 3.3, 0, 10); trun.rotation.z = Math.PI / 2; t.add(trun);
    t.add(cy(.26, 2.8, MAT.steelD, R * .92, H + 1.9, 0, 10));
    // M5 底部侧接管：带法兰，落地后汇入堤内低位主管
    const noz = cy(.32, 1.8, MAT.steelD, 0, 2, -(R + .6), 10); noz.rotation.x = Math.PI / 2; t.add(noz);
    const flg = cy(.6, .24, MAT.steelD, 0, 2, -(R + 1.55), 12); flg.rotation.x = Math.PI / 2; t.add(flg);
    g.add(t); addContactShadow(g, R + 3, x, z);
  }
  // M5 防火堤：看得见的混凝土堤 + 深色压顶 + 伸缩缝暗条；两道内隔堤把三排罐分成三格
  const bundMat = new THREE.MeshStandardMaterial({ color: 0xa3a49c, roughness: .95, emissiveIntensity: 0 });
  const capMat = new THREE.MeshStandardMaterial({ color: 0x565a5e, roughness: .9, emissiveIntensity: 0 });
  const walls = [[-140, 44, 138, 1.8], [-140, 132, 138, 1.8], [-209, 88, 1.8, 92], [-71, 88, 1.8, 92],
    [-140, 74, 136.4, 1.2], [-140, 102, 136.4, 1.2],
    [128, 50, 60, 1.8], [128, 98, 60, 1.8], [99, 74, 1.8, 50], [157, 74, 1.8, 50]];
  for (const [wx, wz, ww, wd] of walls) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(ww, 2.4, wd), bundMat); m.position.set(wx, 1.2, wz); g.add(m);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(ww + .2, .28, wd + .2), capMat); cap.position.set(wx, 2.5, wz); g.add(cap);
  }
  // 伸缩缝暗条：InstancedMesh 一把梭，沿堤身每约 12 单位一道
  const joints = new THREE.InstancedMesh(new THREE.BoxGeometry(.34, 2.3, 2.2), capMat, 100);
  const jd = new THREE.Object3D(); let ji = 0;
  for (const [wx, wz, ww, wd] of walls) {
    const horiz = ww > wd, L = horiz ? ww : wd;
    const n = Math.floor(L / 12);
    for (let k = 1; k <= n; k++) {
      jd.rotation.set(0, horiz ? 0 : Math.PI / 2, 0);
      jd.position.set(horiz ? wx - L / 2 + k * 12 : wx, 1.15, horiz ? wz : wz - L / 2 + k * 12);
      jd.updateMatrix(); joints.setMatrixAt(ji++, jd.matrix);
    }
  }
  joints.count = ji; joints.instanceMatrix.needsUpdate = true; joints.computeBoundingSphere(); g.add(joints);
  // M5 堤内低位主管：每排罐南侧一条，支架高约 1.2，罐底法兰短管垂落接入
  const hdrZ = [46.5, 75.6, 103.6];
  const sup = new THREE.InstancedMesh(new THREE.BoxGeometry(.26, 1.4, .26), MAT.frame, 30);
  const sd = new THREE.Object3D(); let si2 = 0;
  for (let r = 0; r < 3; r++) {
    const hp = cy(.38, 130, MAT.steelD, -139, 1.35, hdrZ[r], 10); hp.rotation.z = Math.PI / 2; g.add(hp);
    for (let k = 0; k < 10; k++) {
      sd.position.set(-200 + k * 13.4, .7, hdrZ[r]); sd.updateMatrix(); sup.setMatrixAt(si2++, sd.matrix);
    }
    for (let c = 0; c < 4; c++) {
      const x = x0 + c * dx;
      g.add(line3([x, 1.35, rows[r] - tankR[r * 4 + c] - 1.6], [x, 1.35, hdrZ[r]], .26, MAT.steelD));
    }
  }
  sup.count = si2; sup.instanceMatrix.needsUpdate = true; sup.computeBoundingSphere(); g.add(sup);
  // M5 消防设施：堤顶 6 根消防炮立柱 + 4 根红白泡沫栓 + 堤外 2 台卧式泡沫液罐
  const redMat = new THREE.MeshStandardMaterial({ color: 0xb8452f, roughness: .6, metalness: .3, emissiveIntensity: 0 });
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xd9dcd6, roughness: .8, emissiveIntensity: 0 });
  for (const [mx, mz] of [[-190, 44], [-150, 44], [-110, 44], [-190, 132], [-150, 132], [-110, 132]]) {
    g.add(bx(1.2, .5, 1.2, MAT.frame, mx, 2.6, mz));
    g.add(cy(.3, 8.6, redMat, mx, 6.9, mz, 10));
    const gun = cy(.2, 2.4, redMat, mx + .7, 11.3, mz, 8); gun.rotation.z = 1.35; g.add(gun);
  }
  for (const [hx, hz] of [[-202, 48], [-78, 48], [-202, 128], [-78, 128]]) {
    g.add(cy(.22, 1.4, whiteMat, hx, .7, hz, 8));
    g.add(cy(.3, .3, redMat, hx, 1.5, hz, 8));
  }
  for (const [fx, fz] of [[-216, 62], [-216, 114]]) {
    const ft = makeHorizontalVessel(1.5, 7, MAT.steelD); ft.position.set(fx, 2.2, fz); ft.rotation.y = Math.PI / 2; g.add(ft);
    for (const sx of [-2.2, 2.2]) g.add(bx(1.2, 1.6, 2.6, MAT.frame, fx + sx, .8, fz));
  }
  // LPG 球罐区（右侧后排）
  for (const [x, z] of [[116, 62], [140, 62], [116, 86], [140, 86]]) {
    const s = new THREE.Mesh(new THREE.SphereGeometry(7.6, 32, 22), MAT.steelFar);
    s.position.set(x, 10.4, z); g.add(s);
    for (let k = 0; k < 6; k++) {
      const a = k / 6 * Math.PI * 2;
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(.34, .34, 9, 8), MAT.frame);
      leg.position.set(x + Math.cos(a) * 6.2, 4.5, z + Math.sin(a) * 6.2); g.add(leg);
    }
    // M5 球罐罐顶平台 + 顶部接管
    const plat = new THREE.Mesh(new THREE.TorusGeometry(3.4, .14, 5, 28), MAT.frame);
    plat.rotation.x = Math.PI / 2; plat.position.set(x, 16.4, z); g.add(plat);
    for (let k = 0; k < 4; k++) {
      const a = k / 4 * Math.PI * 2 + .4;
      g.add(cy(.06, 1.1, MAT.frame, x + Math.cos(a) * 3.3, 16.6, z + Math.sin(a) * 3.3, 5));
    }
    g.add(cy(.3, 1.6, MAT.steelD, x, 18.2, z, 8));
    addContactShadow(g, 11, x, z);
  }
  // M5 球罐间连通管（四面成环）
  for (const [ax, az, bx2, bz] of [[123.2, 62, 132.8, 62], [123.2, 86, 132.8, 86], [116, 69.2, 116, 78.8], [140, 69.2, 140, 78.8]])
    g.add(line3([ax, 8, az], [bx2, 8, bz], .38, MAT.steelD));
  scene.add(g);
  return g;
}

/* ========== 公用工程：冷却塔 / 锅炉 / 空分 ========== */
function createUtilities() {
  const g = new THREE.Group();
  // 双曲线冷却塔
  // 双曲线冷却塔：r(y) = Rt·√(1 + ((R0/Rt)²−1)·((H−y)/H)²)，底大、腰细、顶微张
  function coolingTower(x, z, H, R0, Rw, Rt) {
    const t = new THREE.Group(); t.position.set(x, 0, z);
    const pts = [];
    const k = (R0 / Rt) * (R0 / Rt) - 1;
    for (let i = 0; i <= 16; i++) {
      const u = i / 16, y = u * H;
      const r = Rt * Math.sqrt(1 + k * Math.pow(1 - u, 2));
      pts.push(new THREE.Vector2(r, y));
    }
    const shell = new THREE.Mesh(new THREE.LatheGeometry(pts, 44), new THREE.MeshStandardMaterial({
      color: 0x767c84, metalness: .08, roughness: .88, side: DS, emissive: 0x23282e, emissiveIntensity: .35 }));
    t.add(shell);
    // 顶部刚性环
    const rim = new THREE.Mesh(new THREE.TorusGeometry(pts[pts.length - 1].x, .34, 5, 44), MAT.frame);
    rim.rotation.x = Math.PI / 2; rim.position.y = H; t.add(rim);
    // M6 塔口内筒暗盖：顶圈读出"有厚度的壳体"，汽羽从这里升起
    const throat = new THREE.Mesh(new THREE.CircleGeometry(pts[pts.length - 1].x - 1.1, 40),
      new THREE.MeshStandardMaterial({ color: 0x2e3236, roughness: 1, emissiveIntensity: 0 }));
    throat.rotation.x = -Math.PI / 2; throat.position.y = H - 1.6; t.add(throat);
    // 底部进风口支柱（斜撑式）
    for (let kk = 0; kk < 16; kk++) {
      const a = kk / 16 * Math.PI * 2;
      const leg = new THREE.Mesh(new THREE.BoxGeometry(.9, 6.5, .9), MAT.frame);
      leg.position.set(Math.cos(a) * (R0 * .82), 3.1, Math.sin(a) * (R0 * .82));
      leg.rotation.z = Math.cos(a) * .16; leg.rotation.x = -Math.sin(a) * .16; t.add(leg);
    }
    // 底部水池环
    const pool = new THREE.Mesh(new THREE.RingGeometry(R0 * .55, R0 * 1.02, 40),
      new THREE.MeshStandardMaterial({ color: 0x1e3a4a, metalness: .3, roughness: .34, emissive: 0x11212b, emissiveIntensity: .5 }));
    pool.rotation.x = -Math.PI / 2; pool.position.y = .3; t.add(pool);
    addContactShadow(t, R0 + 5);
    g.add(t);
    return { x, z, y: H };
  }
  const ct1 = coolingTower(150, -78, 54, 19, 11.5, 13.5);
  const ct2 = coolingTower(180, -52, 46, 15, 9.5, 11.5);
  // 锅炉房
  const boiler = new THREE.Group(); boiler.position.set(-8, 0, 112);   // 中前部但不贴前景镜头，避免挡视线   // 原 (146,100) 与 LPG 球罐防火堤重叠，移到中前部空地
  const bh = new THREE.Mesh(new THREE.BoxGeometry(30, 17, 18), MAT.steelFar); bh.position.y = 8.5; boiler.add(bh);
  const brow = new THREE.Mesh(new THREE.BoxGeometry(31, .9, 19), MAT.frame); brow.position.y = 17.4; boiler.add(brow);
  const bst = new THREE.Mesh(new THREE.CylinderGeometry(1.9, 2.3, 30, 14), MAT.steelD); bst.position.set(13, 31, -4); boiler.add(bst);
  // 厂房窗带
  for (let k = 0; k < 6; k++) {
    const win = new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.5, .2), MAT.glassLit);
    win.position.set(-12 + k * 4.8, 13.4, 9.1); boiler.add(win);
  }
  addContactShadow(boiler, 18);
  g.add(boiler);
  // 空分组（冷箱 + 球罐）
  const air = new THREE.Mesh(new THREE.BoxGeometry(14, 30, 12), MAT.steelFar); air.position.set(196, 15, 26); g.add(air);
  scene.add(g);
  return { g, steamOrigins: [[ct1.x, ct1.y, ct1.z, 1], [ct2.x, ct2.y, ct2.z, 1]] };
}

/* ========== 中央控制室 ========== */
function createControlRoom() {
  const g = new THREE.Group(); g.position.set(-62, 0, 42);
  // 主体两层 + 玻璃幕墙
  const body = new THREE.Mesh(new THREE.BoxGeometry(42, 13, 20), MAT.steelFar); body.position.y = 6.5; g.add(body);
  const band1 = new THREE.Mesh(new THREE.BoxGeometry(42.6, 3.2, .4), MAT.glassLit); band1.position.set(0, 8.4, 10.2); g.add(band1);
  const band1b = band1.clone(); band1b.position.z = -10.2; g.add(band1b);
  const band1c = new THREE.Mesh(new THREE.BoxGeometry(.4, 3.2, 20.6), MAT.glassLit); band1c.position.set(21.3, 8.4, 0); g.add(band1c);
  const band1d = band1c.clone(); band1d.position.x = -21.3; g.add(band1d);
  // 屋顶：设备 + 天线 + 卫星锅
  const roof = new THREE.Mesh(new THREE.BoxGeometry(44, .7, 22), MAT.frame); roof.position.y = 13.2; g.add(roof);
  for (const [x, z, h] of [[-14, -6, 3], [6, 5, 2.2], [14, -4, 4]]) {
    const eq = new THREE.Mesh(new THREE.BoxGeometry(4, h, 3.4), MAT.steelD); eq.position.set(x, 13.5 + h / 2, z); g.add(eq);
  }
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(.16, .22, 13, 8), MAT.frame); mast.position.set(0, 20, 0); g.add(mast);
  const beacon = new THREE.Mesh(new THREE.SphereGeometry(.42, 8, 6), new THREE.MeshBasicMaterial({ color: 0xff3b2f, fog: false }));
  beacon.position.set(0, 26.6, 0); g.add(beacon); beacons.push(beacon);
  const dish = new THREE.Mesh(new THREE.SphereGeometry(2.2, 18, 12, 0, Math.PI * 2, 0, Math.PI * .42), MAT.steel);
  dish.rotation.x = -1.1; dish.position.set(16, 15.4, 4); g.add(dish);
  // 入口雨棚 + 台阶
  const canopy = new THREE.Mesh(new THREE.BoxGeometry(14, .5, 5), MAT.frame); canopy.position.set(0, 5.4, 12.4); g.add(canopy);
  addContactShadow(g, 24);
  scene.add(g);
  return g;
}

/* ========== 火炬 ========== */
let flare = null;
function createFlare() {
  const g = new THREE.Group(); g.position.set(206, 0, -96);
  // 桁架塔身
  const H = 126;
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(.2, .32, H, 6), MAT.frame);
    leg.position.set(sx * 2.4, H / 2, sz * 2.4);
    leg.scale.set(1, 1, 1); g.add(leg);
  }
  for (let y = 6; y < H; y += 8) {
    const r = 2.6;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(r * 1.32, .1, 4, 4), MAT.frame);
    ring.rotation.x = Math.PI / 2; ring.rotation.z = Math.PI / 4; ring.position.y = y; g.add(ring);
    const ring2 = ring.clone(); ring2.rotation.z = Math.PI / 4 + Math.PI / 2; g.add(ring2);
  }
  // 火炬头
  const tip = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.5, 4, 14), MAT.steelD); tip.position.y = H + 2; g.add(tip);
  // 火焰：三层锥体构成有体积的火舌（外层橙、中层亮黄、内芯白），再加两枚光晕精灵，
  // 俯瞰/远看时靠光晕保住"有火"的读数，不会退化成一条亮线
  const flame = new THREE.Group(); flame.position.y = H + 4.2;
  const mkCone = (r, h, col, op) => {
    const m = new THREE.Mesh(new THREE.ConeGeometry(r, h, 16, 1, true),
      new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false, side: DS }));
    m.position.y = h * .42; return m;
  };
  const c1 = mkCone(3.6, 16, 0xff6a18, .42); flame.add(c1);
  const c2 = mkCone(2.2, 10.5, 0xffa53a, .55); flame.add(c2);
  const c3 = mkCone(1.0, 6, 0xffcf72, .55); flame.add(c3);
  // 光晕
  const fc = document.createElement('canvas'); fc.width = fc.height = 128;
  const fg = fc.getContext('2d'), frg = fg.createRadialGradient(64, 64, 2, 64, 64, 64);
  frg.addColorStop(0, 'rgba(255,196,120,.55)'); frg.addColorStop(.38, 'rgba(255,132,42,.26)'); frg.addColorStop(1, 'rgba(255,80,18,0)');
  fg.fillStyle = frg; fg.fillRect(0, 0, 128, 128);
  const ftex = new THREE.CanvasTexture(fc);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: ftex, transparent: true, opacity: .62, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
  halo.scale.set(21, 21, 1); halo.position.y = 5.5; flame.add(halo);
  g.add(flame);
  flare = { flame, c1, c2, c3, light: new THREE.PointLight(0xff7a35, 1400, 260, 1.6) };
  flare.light.position.set(0, H + 8, 0); g.add(flare.light);
  scene.add(g);
}

/* ========== 核心工艺装置（剖视 hero：流化床 + 搅拌釜 + 双塔） ========== */
let bedParticles = null, agitator = null;
const HERO = 1.55;   // 核心装置放大系数：小模型摆在巨型厂区里会读成教学模型
function createFluidizedBed() {
  const g = new THREE.Group(); g.position.set(-30, 0, 0); g.scale.setScalar(HERO);
  g.add(makeVessel([[0, .8], [1.3, .8], [1.3, 1.6], [5.2, 9], [5.2, 27], [4.6, 29.5], [0, 30.5]]));
  const skirt = new THREE.Mesh(new THREE.CylinderGeometry(3.6, 3.9, 1.6, 40, 1, true), MAT.frame); skirt.position.y = .8; g.add(skirt);
  const outlet = new THREE.Mesh(new THREE.CylinderGeometry(.6, .6, 1.3, 16), MAT.frame); outlet.position.y = .65; g.add(outlet);
  const ofl = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, .25, 16), MAT.frame); ofl.position.y = 1.25; g.add(ofl);
  const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(.9, .9, 2, 20), MAT.steelD); nozzle.position.y = 31.3; g.add(nozzle);
  const flange = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.5, .4, 20), MAT.frame); flange.position.y = 30.5; g.add(flange);

  const glow = new THREE.Mesh(new THREE.LatheGeometry([new THREE.Vector2(0, 2), new THREE.Vector2(1.2, 2), new THREE.Vector2(4.8, 9), new THREE.Vector2(4.8, 17), new THREE.Vector2(0, 17)], 32,
    CONFIG.cutaway.start, CONFIG.cutaway.length),
    new THREE.MeshBasicMaterial({ color: 0x6a7a58, transparent: true, opacity: .085, side: DS, depthWrite: false }));
  g.add(glow);

  const N = CONFIG.particles, rnd = seededRandom(7);
  const pos = new Float32Array(N * 3), meta = [];
  for (let i = 0; i < N; i++) {
    const y0 = 2.6 + rnd() * 21.2;
    const keep = Math.max(.22, 1 - (y0 - 12) / 10) * Math.min(1, (y0 - 2.6) / 3 + .12);
    if (rnd() > keep) { i--; continue; }
    meta.push({ y0, u: Math.sqrt(rnd()), a: rnd() * Math.PI * 2, sp: 1.4 + rnd() * 2.2, ph: rnd() * 6.28 });
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  const points = new THREE.Points(geo, new THREE.PointsMaterial({ map: DOT_TEX, color: 0xc9c2a4, size: .28,
    transparent: true, opacity: .72, depthWrite: false, sizeAttenuation: true }));
  points.frustumCulled = false; g.add(points);
  bedParticles = { pos, meta, geo, yMin: 2.6, span: 21.2 };

  // 旋风分离器：筒体 13–32，下面接料腿一直落到地面；再用一圈型钢支腿托住筒体，
  // 否则整台设备只有一根细料腿，近景看是"悬空的白罐"
  const cy = new THREE.Group(); cy.position.set(8.5, 0, -5);
  cy.add(makeVessel([[0, 13], [1.4, 13], [2.9, 19], [2.9, 30], [2.4, 31.5], [0, 32]], MAT.cyclo, false));
  const leg = new THREE.Mesh(new THREE.CylinderGeometry(.42, .42, 13, 12), MAT.cyclo); leg.position.y = 6.5; cy.add(leg);
  const top = new THREE.Mesh(new THREE.CylinderGeometry(.9, .9, 3, 12), MAT.cyclo); top.position.y = 33; cy.add(top);
  // 四条支腿 + 底部环梁（落地支撑）
  for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
    const sl = new THREE.Mesh(new THREE.BoxGeometry(.26, 13, .26), MAT.frame);
    sl.position.set(sx * 2.2, 6.5, sz * 2.2); cy.add(sl);
  }
  for (const yy of [4.5, 11.5]) {
    const beam = new THREE.Mesh(new THREE.TorusGeometry(3.1, .1, 4, 24), MAT.frame);
    beam.rotation.x = Math.PI / 2; beam.position.y = yy; cy.add(beam);
  }
  g.add(cy);
  // S 形管线工业化：加粗、端头与弯头法兰、弯头下斜撑——去掉玻璃器皿感
  g.add(makePipe([[-5.6, 24, 0], [-2, 24, 0], [8.5, 24, 0], [8.5, 29, -5], [5.4, 29, -5]], .8, MAT.steelD));
  for (const [fx, fy, fz, rot] of [[-5.6, 24, 0, 'z'], [8.5, 29, -5, 'y'], [5.4, 29, -5, 'z']]) {
    const fl = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, .4, 16), MAT.frame); fl.position.set(fx, fy, fz);
    if (rot === 'z') fl.rotation.z = Math.PI / 2;
    g.add(fl);
  }
  g.add(line3([8.3, 25.2, -2.8], [8.4, 19, -2.2], .16, MAT.frame));  // 弯头下斜撑，撑到旋风筒肩
  const col = new THREE.Mesh(new THREE.CylinderGeometry(.22, .22, 23, 10), MAT.frame); col.position.set(6.2, 11.8, 0); g.add(col); // 长水平段支撑柱
  const cp = new THREE.Mesh(new THREE.CylinderGeometry(.5, .5, .4, 10), MAT.frame); cp.position.set(6.2, .35, 0); g.add(cp);
  g.add(makePipe([[8.5, 0.6, -5], [8.5, 0.6, 0], [5.4, 0.6, 0], [5.4, 8.6, 0]], .32, MAT.steelD));
  g.add(createStructure(6.4, 28, [11, 20, 27.5], 5.2));
  addContactShadow(g, 12);
  scene.add(g);
}
function createStirredReactor() {
  const g = new THREE.Group(); g.position.set(-4, 0, 5); g.scale.setScalar(HERO);
  // 工业化反应器：完整保温包覆壳（无剖口、无通长液位窗），用仪表、法兰与平台讲"压力容器"
  const insul = new THREE.MeshStandardMaterial({ color: 0xc9ccd0, metalness: .75, roughness: .38, emissiveIntensity: 0 });
  const flg = new THREE.MeshStandardMaterial({ color: 0x8a919b, metalness: .9, roughness: .4 });
  g.add(makeVessel([[0, 3], [2.7, 3.3], [4.9, 5.5], [4.9, 16.2], [4.4, 17.5], [2.5, 18.6], [0, 18.8]], insul, false));
  // 包覆板竖缝（每 60°）与 4 道横向包箍
  for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3 + .26; const sm = bx(.16, 10.6, .16, BM.dark, Math.cos(a) * 4.94, 10.9, Math.sin(a) * 4.94); sm.rotation.y = -a; g.add(sm); }
  const bandGeo = new THREE.TorusGeometry(4.99, .1, 6, 48);
  for (const y of [6.3, 9.2, 12.1, 15]) { const bd = new THREE.Mesh(bandGeo, BM.dark); bd.rotation.x = Math.PI / 2; bd.position.y = y; g.add(bd); }
  // 裙座 + 检修孔 + 锚座法兰环
  const skirt = new THREE.Mesh(new THREE.CylinderGeometry(4.05, 5.15, 4.4, 40), BM.dark); skirt.position.y = 2.4; g.add(skirt);
  const anch = new THREE.Mesh(new THREE.CylinderGeometry(5.45, 5.62, .45, 40), BM.wallLight); anch.position.y = .35; g.add(anch);
  const smh = bx(1.15, 1.5, .5, flg, 4.35, 1.9, 2.1); smh.rotation.y = -1.12; g.add(smh);
  // 前侧细长液位计：玻璃管 + 上下带法兰阀门 + 60% 黄绿液柱（仪表尺度，不再通长）
  const glass = new THREE.MeshStandardMaterial({ color: 0xaebfc2, metalness: .1, roughness: .15, transparent: true, opacity: .4 });
  const liq2 = new THREE.MeshStandardMaterial({ color: 0xb9c65a, emissive: 0x8a9426, emissiveIntensity: .5, transparent: true, opacity: .88 });
  const vGeo = new THREE.CylinderGeometry(.3, .3, 1.2, 12), vfGeo = new THREE.CylinderGeometry(.44, .44, .16, 12);
  for (const vy of [5.9, 11.7]) {
    const v = new THREE.Mesh(vGeo, flg); v.rotation.x = Math.PI / 2; v.position.set(1.3, vy, 5.15); g.add(v);
    const vf = new THREE.Mesh(vfGeo, flg); vf.rotation.x = Math.PI / 2; vf.position.set(1.3, vy, 4.75); g.add(vf);
  }
  const tg = new THREE.Mesh(new THREE.CylinderGeometry(.22, .22, 6, 12), glass); tg.position.set(1.3, 8.8, 5.6); g.add(tg);
  const lc = new THREE.Mesh(new THREE.CylinderGeometry(.14, .14, 3.6, 10), liq2); lc.position.set(1.3, 7.8, 5.6); g.add(lc);
  // 磁翻板液位计：浅色立柱 + 红白相间刻度条（Canvas 纹理）
  const mg = bx(.5, 5, .3, BM.wallLight, -1.7, 8.8, 5.05); g.add(mg);
  const sc = document.createElement('canvas'); sc.width = 12; sc.height = 120; const scx = sc.getContext('2d');
  for (let i = 0; i < 15; i++) { scx.fillStyle = i % 2 ? '#d8dee0' : '#c25547'; scx.fillRect(0, i * 8, 12, 8); }
  const scT = new THREE.CanvasTexture(sc); scT.colorSpace = THREE.SRGBColorSpace;
  const strip = new THREE.Mesh(new THREE.PlaneGeometry(.34, 4.6), new THREE.MeshBasicMaterial({ map: scT }));
  strip.position.set(-1.7, 8.8, 5.22); g.add(strip);
  // 顶盖人孔（偏心，避开驱动轴）：颈管 + 法兰环 + 盖板 + 螺栓圈（InstancedMesh 省对象）
  const mh = new THREE.Group(); mh.position.set(2.2, 0, 1.2); g.add(mh);
  const mn = new THREE.Mesh(new THREE.CylinderGeometry(.75, .75, .7, 18), flg); mn.position.y = 18.95; mh.add(mn);
  const mfl = new THREE.Mesh(new THREE.CylinderGeometry(1.08, 1.08, .2, 18), flg); mfl.position.y = 19.3; mh.add(mfl);
  const mcv = new THREE.Mesh(new THREE.CylinderGeometry(.88, .88, .16, 18), flg); mcv.position.y = 19.48; mh.add(mcv);
  const d = new THREE.Object3D(), boltGeo = new THREE.CylinderGeometry(.09, .09, .3, 6);
  const mb = new THREE.InstancedMesh(boltGeo, flg, 8);
  for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2; d.position.set(Math.cos(a) * .98, 19.4, Math.sin(a) * .98); d.rotation.set(0, 0, 0); d.updateMatrix(); mb.setMatrixAt(k, d.matrix); }
  mh.add(mb);
  // 驱动底座法兰 + 两只吊耳
  const df = new THREE.Mesh(new THREE.CylinderGeometry(1.9, 1.9, .24, 24), flg); df.position.y = 19.1; g.add(df);
  const lugGeo = new THREE.TorusGeometry(.3, .09, 6, 14);
  for (const s of [-1, 1]) { const lug = new THREE.Mesh(lugGeo, flg); lug.position.set(s * 1.45, 23.5, 0); g.add(lug); }
  // 上筒体侧面人孔：径向短颈 + 法兰 + 盖板 + 螺栓
  const man2 = new THREE.Group(); man2.rotation.y = -.95; man2.position.y = 14.2; g.add(man2);
  const sn = new THREE.Mesh(new THREE.CylinderGeometry(.8, .8, 1, 18), flg); sn.rotation.z = Math.PI / 2; sn.position.x = 4.98; man2.add(sn);
  const sf = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.15, .22, 18), flg); sf.rotation.z = Math.PI / 2; sf.position.x = 5.62; man2.add(sf);
  const scv = new THREE.Mesh(new THREE.CylinderGeometry(.92, .92, .16, 18), flg); scv.rotation.z = Math.PI / 2; scv.position.x = 5.82; man2.add(scv);
  const sb = new THREE.InstancedMesh(boltGeo, flg, 8);
  for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2; d.position.set(5.72, Math.cos(a) * 1.33, Math.sin(a) * 1.33); d.rotation.set(0, 0, Math.PI / 2); d.updateMatrix(); sb.setMatrixAt(k, d.matrix); }
  man2.add(sb);
  // 顶部驱动装置（电机箱 + 散热片）保留
  const base = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.5, 1.4, 20), MAT.steelD); base.position.y = 19.9; g.add(base);
  const coupling = new THREE.Mesh(new THREE.CylinderGeometry(.45, .45, .8, 12), MAT.steelD); coupling.position.y = 20.6; g.add(coupling);
  const motor = new THREE.Group(); motor.position.y = 22.4;
  motor.add(new THREE.Mesh(new THREE.BoxGeometry(2.4, 2.4, 2.4), MAT.motor));
  for (let k = 0; k < 7; k++) {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(.12, 1.9, 2.5), MAT.steelD); fin.position.x = -1.2 + k * .4; fin.position.y = -.2; motor.add(fin);
  }
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(.6, .6, .5, 12), MAT.steelD); cap.position.y = 1.45; motor.add(cap);
  const mbox = new THREE.Mesh(new THREE.BoxGeometry(1.1, .7, .5), MAT.motor); mbox.position.set(0, .3, 1.45); motor.add(mbox);
  g.add(motor);
  // 搅拌轴：包覆壳内不可见，仅保留动画句柄
  const ag = new THREE.Group(); ag.visible = false;
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(.25, .25, 13, 10), MAT.steel); shaft.position.y = 12.2; ag.add(shaft);
  g.add(ag); agitator = ag;
  // 进料/出料/放空：三根带法兰管线落到地坪
  g.add(makePipe([[4.85, 8.6, .73], [8.1, 8.6, 1.5], [8.1, .5, 1.5]], .34, MAT.orange, 1));
  g.add(makePipe([[-4.0, 4.6, -1.66], [-7.4, 4.6, -3.1], [-7.4, .5, -3.1]], .34, MAT.teal, 1));
  g.add(makePipe([[-3.9, 11.4, 2.9], [-6.6, 11.4, 5.4], [-6.6, .5, 5.4]], .3, MAT.frame, 1));
  // 环形平台 ×2：格栅环板 + 24 根放射条 + 踢脚板 + 双扶手 + 14 立柱 + 托架（不动 createStructure，反应器专用）
  const pm = new THREE.MeshStandardMaterial({ color: 0x6e747c, metalness: .75, roughness: .55, side: DS });
  for (const [py, ir] of [[12.8, 5.02], [17.2, 4.66]]) {
    const orr = ir + 2.05, railR = orr - .1;
    const plate = new THREE.Mesh(new THREE.RingGeometry(ir, orr, 48, 1), pm); plate.rotation.x = -Math.PI / 2; plate.position.y = py; g.add(plate);
    const spoke = new THREE.InstancedMesh(new THREE.BoxGeometry(orr - ir - .2, .08, .1), grateDark, 24);
    for (let k = 0; k < 24; k++) { const a = k / 24 * Math.PI * 2; d.position.set(Math.cos(a) * (ir + orr) / 2, py + .07, Math.sin(a) * (ir + orr) / 2); d.rotation.set(0, -a, 0); d.updateMatrix(); spoke.setMatrixAt(k, d.matrix); }
    g.add(spoke);
    const toe = new THREE.Mesh(new THREE.TorusGeometry(orr - .08, .05, 4, 48), BM.dark); toe.rotation.x = Math.PI / 2; toe.position.y = py + .32; g.add(toe);
    const rg = new THREE.TorusGeometry(railR, .05, 4, 48);
    for (const ry of [.55, 1.05]) { const r = new THREE.Mesh(rg, MAT.frame); r.rotation.x = Math.PI / 2; r.position.y = py + ry; g.add(r); }
    const post = new THREE.InstancedMesh(new THREE.BoxGeometry(.07, 1.05, .07), MAT.frame, 14);
    for (let k = 0; k < 14; k++) { const a = k / 14 * Math.PI * 2 + .12; d.position.set(Math.cos(a) * railR, py + .52, Math.sin(a) * railR); d.rotation.set(0, 0, 0); d.updateMatrix(); post.setMatrixAt(k, d.matrix); }
    g.add(post);
    const brk = new THREE.InstancedMesh(new THREE.BoxGeometry(orr - 4.5, .1, .12), MAT.frame, 8);
    for (let k = 0; k < 8; k++) { const a = (k + .5) / 8 * Math.PI * 2; d.position.set(Math.cos(a) * (4.5 + orr) / 2, py - .62, Math.sin(a) * (4.5 + orr) / 2); d.rotation.set(0, -a, .45); d.updateMatrix(); brk.setMatrixAt(k, d.matrix); }
    g.add(brk);
  }
  // 笼式直爬梯：地坪 → 顶层平台，带笼圈、踏步与到壳体的连接件
  const lad = new THREE.Group(); lad.position.set(4.55, 0, 6.1); lad.rotation.y = Math.atan2(4.55, 6.1); g.add(lad);
  const stG = new THREE.BoxGeometry(.14, 17.2, .26);
  for (const s of [-1, 1]) { const st = new THREE.Mesh(stG, MAT.frame); st.position.set(s * .34, 8.9, 0); lad.add(st); }
  const rung = new THREE.InstancedMesh(new THREE.BoxGeometry(.7, .07, .07), MAT.frame, 16);
  for (let k = 0; k < 16; k++) { d.position.set(0, 1.2 + k * 1.02, 0); d.rotation.set(0, 0, 0); d.updateMatrix(); rung.setMatrixAt(k, d.matrix); }
  lad.add(rung);
  const hoopG = new THREE.TorusGeometry(.52, .045, 5, 16);
  for (const hy of [8.4, 10.3, 12.2, 14.1, 16]) { const hp = new THREE.Mesh(hoopG, MAT.frame); hp.rotation.x = Math.PI / 2; hp.position.y = hy; lad.add(hp); }
  for (const ty of [4.5, 9.5, 14.5]) lad.add(bx(.14, .1, 2.7, MAT.frame, 0, ty, -1.22));
  lad.add(bx(1.1, .15, 1.3, grateDark, 0, 17.3, -.2));
  addContactShadow(g, 13);
  scene.add(g);
}function createDistillationColumn(x, z, height) {
  const g = new THREE.Group(); g.position.set(x, 0, z); g.scale.setScalar(HERO);
  g.add(makeVessel([[0, 2.6], [2.6, 3.2], [3, 4], [3, height], [2.3, height + 1.8], [0, height + 2.6]], MAT.steelD));
  const skirt = new THREE.Mesh(new THREE.CylinderGeometry(3, 3.1, 3, 40), MAT.steelD); skirt.position.y = 1.5; g.add(skirt);
  const nz = new THREE.Mesh(new THREE.CylinderGeometry(.8, .8, 1.6, 16), MAT.steelD); nz.position.y = height + 3.2; g.add(nz);
  // 塔板：贴到接近塔内壁（间隙过大时，剖口看到的是"悬空的白圆盘"），
  // 每三层加一块降液挡板，剖口里能读出"盘 + 竖隔板"的层级，而不是一条条横带
  const trayGeo = new THREE.CylinderGeometry(2.86, 2.86, .07, 44, 1, false, CONFIG.cutaway.start, CONFIG.cutaway.length);
  const trayEdgeGeo = new THREE.CylinderGeometry(2.86, 2.86, .16, 44, 1, true, CONFIG.cutaway.start, CONFIG.cutaway.length);
  let trayCount = 0;
  for (let y = 6.0; y < height - 2; y += 3.2) {   // 塔盘稀疏些，剖口里能看出层级而不糊成一片
    const tray = new THREE.Mesh(trayGeo, MAT.tray); tray.position.y = y; g.add(tray);
    // 板边加厚一圈（深色），从剖口看有厚度
    const te = new THREE.Mesh(trayEdgeGeo, MAT.trayEdge); te.position.y = y; g.add(te);
    // 降液挡板：每层一块竖板，错开位置
    if (trayCount % 2 === 0) {
      const baf = new THREE.Mesh(new THREE.BoxGeometry(.12, 1.5, 2.6), MAT.trayEdge);
      baf.position.set(1.2 * (trayCount % 4 === 0 ? 1 : -1), y + .78, 0); g.add(baf);
    }
    trayCount++;
  }
  const levels = []; for (let y = 12; y < height - 3; y += 12) levels.push(y);
  g.add(createStructure(4.1, height - 1, levels, 3));

  // 人孔：沿塔身螺旋上排，每个带一圈法兰环——近景靠这个读出"这是压力容器"
  const manMat = new THREE.MeshStandardMaterial({ color: 0x9aa1ab, metalness: .85, roughness: .42 });
  const flangeMat = new THREE.MeshStandardMaterial({ color: 0x777e88, metalness: .9, roughness: .4 });
  for (let y = 8.5, k = 0; y < height - 4; y += 6.6, k++) {
    const a = k * 1.15 - .5;
    const nx = Math.cos(a) * 3.02, nz = Math.sin(a) * 3.02;
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(.42, .42, .7, 14), manMat);
    neck.position.set(nx, y, nz); neck.rotation.z = Math.PI / 2; neck.rotation.y = -a; g.add(neck);
    const fl = new THREE.Mesh(new THREE.TorusGeometry(.5, .085, 6, 20), flangeMat);
    fl.position.set(nx * 1.14, y, nz * 1.14); fl.rotation.y = -a + Math.PI / 2; g.add(fl);
  }
  // 侧线抽出管口：三根带法兰的短接管（塔侧）
  for (const [yy, ang] of [[height * .72, .55], [height * .5, 1.3], [height * .3, 2.1]]) {
    const px = Math.cos(ang) * 3.1, pz = Math.sin(ang) * 3.1;
    const noz = new THREE.Mesh(new THREE.CylinderGeometry(.34, .34, 2.2, 12), manMat);
    noz.position.set(px * 1.2, yy, pz * 1.2);
    noz.rotation.z = Math.PI / 2; noz.rotation.y = -ang; g.add(noz);
    const fl2 = new THREE.Mesh(new THREE.CylinderGeometry(.52, .52, .16, 16), flangeMat);
    fl2.position.set(px * 1.5, yy, pz * 1.5);
    fl2.rotation.z = Math.PI / 2; fl2.rotation.y = -ang; g.add(fl2);
  }
  // 外侧直爬梯（带护笼）：从裙座一直到塔顶平台
  const ladderMat = new THREE.MeshStandardMaterial({ color: 0x8b939d, metalness: .7, roughness: .5 });
  const lx = -3.62, lz = 0;      // 放在塔壳（r≈3.0）之外，不穿进剖口
  for (const sx of [-.34, .34]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(.1, height + 1.5, .1), ladderMat);
    rail.position.set(lx, (height + 1.5) / 2 + 1.2, lz + sx); g.add(rail);
  }
  for (let y = 2.6; y < height + 2; y += 1.05) {
    const rung = new THREE.Mesh(new THREE.BoxGeometry(.09, .07, .72), ladderMat);
    rung.position.set(lx, y, lz); g.add(rung);
  }
  // 护笼：两根外弧立杆 + 少量横档（比整圈 torus 更像真实护笼，也不会读成"挂着的圆环"）
  for (const sz of [-.44, .44]) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(.07, height - 10, .07), ladderMat);
    bar.position.set(lx - .5, (height - 10) / 2 + 11, lz + sz); g.add(bar);
  }
  // 立面方向每 2.2m 一道连接横档（沿转轴方向，不穿过塔身）
  for (let y = 11.5; y < height + 1; y += 2.2) {
    const hb = new THREE.Mesh(new THREE.BoxGeometry(.09, .06, .9), ladderMat);
    hb.position.set(lx - .5, y, lz); g.add(hb);
  }

  addContactShadow(g, 10);
  scene.add(g);
  return g;
}
function createHeroUnit() {
  createFluidizedBed();
  createStirredReactor();
  const c1 = createDistillationColumn(16, -2, 44);
  const c2 = createDistillationColumn(29, -2, 46);
  // 冷凝器 / 回流罐 / 再沸器
  const cond = makeHorizontalVessel(1.3, 7); cond.position.set(16, 50.5, -9); scene.add(cond);
  const drum = makeHorizontalVessel(1.5, 5); drum.position.set(8, 45, -9); scene.add(drum);
  const reb = makeHorizontalVessel(1.4, 6); reb.position.set(16, 2.2, 7); scene.add(reb);
  const t1 = makeHorizontalVessel(3, 12); t1.position.set(38, 4, 15); scene.add(t1);
  const t2 = makeHorizontalVessel(1.8, 7); t2.position.set(22, 2.4, 15); scene.add(t2);
  // 卧式容器的鞍座：否则贴地的圆头管段没有支撑，近景像散落的施工余料
  for (const [cx, cy, cz, len, rad] of [[38, 4, 15, 12, 3], [22, 2.4, 15, 7, 1.8], [16, 2.2, 7, 6, 1.4]]) {
    for (const off of [-len * .3, len * .3]) {
      const sad = new THREE.Mesh(new THREE.BoxGeometry(1.1, cy, rad * 1.9), MAT.frame);
      sad.position.set(cx + off, cy / 2, cz); scene.add(sad);
    }
  }
  for (const [x, z, r] of [[38, 15, 10], [22, 15, 6], [16, -9, 6], [8, -9, 4.5], [16, 7, 5]]) {
    const sh = new THREE.Group(); addContactShadow(sh, r, x, z); scene.add(sh);
  }
  for (const [x, r] of [[33.5, 3], [42.5, 3], [19.5, 1.8], [24.5, 1.8]]) {
    const s = new THREE.Mesh(new THREE.BoxGeometry(.8, r + .6, r * 1.6), MAT.frame); s.position.set(x, (r + .6) / 2, 15); scene.add(s);
  }
  for (const [x, z, h] of [[13, -9, 49.2], [19, -9, 49.2], [6.2, -9, 43.5], [9.8, -9, 43.5]]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(.5, h, .5), MAT.frame); leg.position.set(x, h / 2, z); scene.add(leg);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(1.6, .3, 2.2), MAT.frame); cap.position.set(x, h, z); scene.add(cap);
  }
  for (const x of [13.8, 18.2]) {
    const s = new THREE.Mesh(new THREE.BoxGeometry(.8, 2.2, 2.6), MAT.frame); s.position.set(x, 1.1, 7); scene.add(s);
  }
  scene.add(makePipe([[16, 48.3, -2], [16, 50.5, -2], [16, 50.5, -5.8]], .45, MAT.orange));
  scene.add(makePipe([[12.4, 50.5, -9], [8, 50.5, -9], [8, 46.7, -9]], .4, MAT.teal));
  scene.add(makePipe([[8, 43.3, -9], [8, 41, -9], [16, 41, -5.8]], .4, MAT.teal));
  scene.add(makePipe([[18.2, 38, -2], [26.8, 38, -2]], .5, MAT.orange));
  scene.add(makePipe([[29, 4, 1.8], [29, 4, 10], [38, 4, 10], [38, 4, 11.8]], .5, MAT.orange));
  scene.add(makePipe([[16, 4, 1.8], [16, 2.2, 5.6]], .45, MAT.steelD));
  scene.add(makePipe([[16, 9, 1.8], [16, 9, 7], [20, 9, 7], [20, 2.2, 7]], .45, MAT.steelD));
  // 装置内部连接
  scene.add(makePipe([[-24.6, 15, 0], [-10, 15, 0], [-10, 15, 5], [-9.4, 15, 5]], .5, MAT.teal));
  scene.add(makePipe([[-4, 12, -6.2], [-4, 12, -14], [16, 12, -14], [16, 12, -5.8]], .5, MAT.orange));
  scene.add(makePipe([[22, 6, 1.8], [22, 6, 11], [22, 4.4, 13.3]], .4, MAT.teal));
  return { c1, c2 };
}

/* ========== 全厂管廊 ========== */
function createPipeRack(z, levels, x0, x1, slots = [-1.8, 0, 1.8], step = 12) {
  const g = new THREE.Group();
  const n = Math.round((x1 - x0) / step) + 1;
  const h = levels[levels.length - 1] + 1.2;
  const post = new THREE.InstancedMesh(new THREE.BoxGeometry(.5, h, .5), MAT.frame, n * 2);
  const beam = new THREE.InstancedMesh(new THREE.BoxGeometry(step, .4, .4), MAT.frame, (n - 1) * levels.length);
  const d = new THREE.Object3D(); let pi = 0, bi = 0;
  for (let i = 0; i < n; i++) for (const sz of [-1, 1]) {
    d.position.set(x0 + i * step, h / 2, sz * 2.6); d.updateMatrix(); post.setMatrixAt(pi++, d.matrix);
  }
  for (let i = 0; i < n - 1; i++) for (const y of levels) {
    d.position.set(x0 + (i + .5) * step, y, 0); d.updateMatrix(); beam.setMatrixAt(bi++, d.matrix);
  }
  // S5 柱脚混凝土基墩：立柱不再直接插地
  const fd = new THREE.InstancedMesh(new THREE.BoxGeometry(1.6, .5, 1.6),
    new THREE.MeshStandardMaterial({ color: 0x74756d, roughness: .95, emissiveIntensity: 0 }), n * 2);
  let fi = 0;
  for (let i = 0; i < n; i++) for (const sz of [-1, 1]) {
    d.position.set(x0 + i * step, .25, sz * 2.6); d.updateMatrix(); fd.setMatrixAt(fi++, d.matrix);
  }
  fd.instanceMatrix.needsUpdate = true; fd.computeBoundingSphere();
  g.add(fd);
  post.instanceMatrix.needsUpdate = beam.instanceMatrix.needsUpdate = true;
  post.computeBoundingSphere(); beam.computeBoundingSphere();
  g.add(post, beam);
  const colors = [MAT.orange, MAT.teal, MAT.steelD, MAT.orange, MAT.steelD, MAT.teal];
  let k = 0;
  for (const y of levels) for (const off of slots) {
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(.38, .38, x1 - x0, 10), colors[k++ % colors.length]);
    pipe.rotation.z = Math.PI / 2; pipe.position.set((x0 + x1) / 2, y + .75, off); g.add(pipe);
  }
  g.position.z = z; scene.add(g);
  return g;
}
function createRacks() {
  // 主干管廊放在装置群后方（z=-96），不遮挡前方的核心反应/分离装置
  createPipeRack(-96, [14, 17.5, 21], -226, 226, [-2.4, 0, 2.4], 12);
  // 支线：从主廊引向各装置区
  const branches = [
    [[-196, 14, -96], [-196, 14, -74]], [[-176, 14, -96], [-176, 14, -84]],
    [[-156, 14, -96], [-156, 14, -72]], [[-104, 17.5, -96], [-104, 17.5, -78]],
    [[78, 14, -96], [78, 14, -70]], [[114, 14, -96], [114, 14, -70]],
    [[152, 14, -96], [152, 14, -68]], [[166, 14, -96], [166, 14, -54]],
  ];
  for (const [a, b] of branches) { const m=[a[0]+(b[0]-a[0])*.5,a[1],a[2]+(b[2]-a[2])*.5]; scene.add(makePipe([a,m,b], .5, MAT.orange, .8)); }
  // 罐区进料支管
  scene.add(makePipe([[-198, 21, -96], [-198, 21, -20], [-198, 21, 30], [-198, 21, 52]], .45, MAT.teal, 2));
  // 贴地大管径地沟管（连通 CDU—FCC）
  scene.add(makePipe([[-208, 2.4, -50], [-208, 2.4, -22], [-150, 2.4, -22], [-150, 2.4, -48]], 1.1, MAT.steelD, 3));
  // 前排低矮管廊（只到膝盖高度，读作"装置间连接"，不挡视线）
  createPipeRack(52, [4.2], -232, 40, [-1.2, 1.2], 16);
}

/* ========== 厂区细节：罐车 / 泛光灯 / 管廊成网 / 装卸区 ========== */
let trucks = [];
function createSiteDetail() {
  const rnd = seededRandom(131);

  // ---- 罐车：尺度参照物（人眼靠车长判断厂区大小）----
  const truckBody = new THREE.MeshStandardMaterial({ color: 0xd8dce2, metalness: .55, roughness: .35, emissive: 0x2c333b, emissiveIntensity: .5 });
  const truckCab = new THREE.MeshStandardMaterial({ color: 0x2f4a72, metalness: .6, roughness: .4, emissive: 0x1b2c44, emissiveIntensity: .5 });
  const tyre = new THREE.MeshStandardMaterial({ color: 0x14161a, metalness: .1, roughness: .95 });
  const routes = [
    { pts: [[-190, 36], [-60, 36], [40, 36], [150, 36]], sp: 5.2, ph: 0 },
    { pts: [[150, -104], [40, -104], [-80, -104], [-170, -104]], sp: 4.4, ph: .38 },
    { pts: [[-50, -96], [-50, -30], [-50, 30]], sp: 3.6, ph: .7 },
  ];
  for (const r of routes) {
    const g = new THREE.Group();
    // 罐体
    const tank = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.15, 7.4, 16), truckBody);
    tank.rotation.z = Math.PI / 2; tank.position.y = 2.5; g.add(tank);
    for (const dx of [-3.7, 3.7]) {
      const cap = new THREE.Mesh(new THREE.SphereGeometry(1.15, 12, 8), truckBody);
      cap.position.set(dx, 2.5, 0); cap.scale.set(.55, 1, 1); g.add(cap);
    }
    // 驾驶室
    const cab = new THREE.Mesh(new THREE.BoxGeometry(2.3, 2.2, 2.3), truckCab);
    cab.position.set(5.1, 2.2, 0); g.add(cab);
    const wind = new THREE.Mesh(new THREE.BoxGeometry(.12, .9, 1.9), MAT.glassLit);
    wind.position.set(6.28, 2.6, 0); g.add(wind);
    // 底盘 + 车轮
    const chassis = new THREE.Mesh(new THREE.BoxGeometry(12.4, .5, 2.3), MAT.frame);
    chassis.position.set(0, 1.2, 0); g.add(chassis);
    for (const wx of [-4.2, -1.6, 3.9, 5.1]) for (const wz of [-1.15, 1.15]) {
      const w = new THREE.Mesh(new THREE.CylinderGeometry(.85, .85, .45, 12), tyre);
      w.rotation.x = Math.PI / 2; w.position.set(wx, .85, wz); g.add(w);
    }
    // 罐顶环形护栏
    for (let k = 0; k < 6; k++) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(.07, .7, .07), MAT.frame);
      rail.position.set(-3.2 + k * 1.3, 3.9, 0); g.add(rail);
    }
    g.position.set(r.pts[0][0], 0, r.pts[0][1]);
    scene.add(g);
    trucks.push({ g, route: r, t: r.ph });
  }

  // ---- 泛光灯塔：黄昏厂区的"光源逻辑" ----
  for (const [x, z, h] of [[-216, -20, 26], [-40, -108, 26], [150, -18, 26], [-120, 42, 24], [96, 44, 24], [-150, 136, 22], [140, 128, 24]]) {
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(.28, .4, h, 8), MAT.frame);
    mast.position.set(x, h / 2, z); scene.add(mast);
    const head = new THREE.Mesh(new THREE.BoxGeometry(3.4, .5, 1.2), MAT.steelD);
    head.position.set(x, h, z); scene.add(head);
    for (let k = 0; k < 3; k++) {
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(.8, .16, .9),
        new THREE.MeshBasicMaterial({ color: 0xfff0c8, fog: false }));
      lamp.position.set(x - 1.1 + k * 1.1, h - .34, z); scene.add(lamp);
    }
    const glow = new THREE.PointLight(0xffe0a8, 260, 90, 1.8);
    glow.position.set(x, h - 1, z); scene.add(glow);
  }

  // ---- 管廊成网：在主干管廊之外，加三条横向支廊，把各装置区串起来 ----
  createPipeRack(-64, [8, 11], -232, -60, [-1.6, 1.6], 14);
  createPipeRack(-64, [8, 11], 44, 232, [-1.6, 1.6], 14);
  createPipeRack(96, [7, 10], -230, -60, [-1.6, 1.6], 14);

  // ---- 装卸区：罐区前方的装车鹤管 + 停车位 ----
  for (let i = 0; i < 7; i++) {
    const x = -180 + i * 16;
    const riser = new THREE.Mesh(new THREE.CylinderGeometry(.28, .28, 7, 10), MAT.steelD);
    riser.position.set(x, 3.5, 150); scene.add(riser);
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(.2, .2, 5.4, 8), MAT.orange);
    arm.rotation.z = Math.PI / 2; arm.position.set(x + 2.6, 6.8, 150); scene.add(arm);
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(13, .4, 9), MAT.frame);
    canopy.position.set(x, 8.4, 150); scene.add(canopy);
    // 车位标线
    const bay = new THREE.Mesh(new THREE.BoxGeometry(.22, .04, 7), MAT.stripe);
    bay.position.set(x - 6, .3, 150); scene.add(bay);
  }

  // ---- 中部装置间空地：补一组卧式换热器 + 泵组 + 小中间罐，避免中部大片空场 ----
  for (const [x, z, len] of [[-46, 12, 9], [-46, 5.4, 7], [-64, 12, 8], [-64, 5.4, 9.5]]) {
    const hx = makeHorizontalVessel(1.5, len);
    hx.position.set(x, 2.5, z); hx.rotation.y = Math.PI / 2;   // 沿 X 轴摆放，和鞍座同向
    scene.add(hx);
    addContactShadow(scene, 5.5, x, z);
    for (const sx of [-len * .3, len * .3]) {
      const saddle = new THREE.Mesh(new THREE.BoxGeometry(1.0, 1.9, 2.4), MAT.frame);
      saddle.position.set(x + sx, .95, z); scene.add(saddle);
    }
    // 两端接管：接到旁边的管廊，避免"孤零零一根管段"
    scene.add(makePipe([[x + len / 2, 2.5, z], [x + len / 2 + 2.6, 2.5, z], [x + len / 2 + 2.6, 4.2, z]], .32, MAT.steelD));
  }
  // 泵组：两两成对、朝向交替，读作"泵区"而不是一排摆件
  for (const [x, z, flip] of [[-40, 20, 1], [-52, 20, -1], [-64, 21.5, 1], [-76, 21.5, -1]]) {
    const base = new THREE.Mesh(new THREE.BoxGeometry(4.6, .4, 2.6), MAT.frame);
    base.position.set(x + flip * 1.0, .2, z); scene.add(base);
    const pump = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.05, 1.9, 16), MAT.steelD);
    pump.rotation.z = Math.PI / 2; pump.position.set(x, 1.4, z); scene.add(pump);
    const motor = new THREE.Mesh(new THREE.CylinderGeometry(.72, .72, 1.5, 14), MAT.orange);
    motor.rotation.z = Math.PI / 2; motor.position.set(x + flip * 1.85, 1.35, z); scene.add(motor);
    // 进出口法兰短管
    scene.add(makePipe([[x - flip * 1.2, 1.4, z], [x - flip * 1.2, 1.4, z + 1.6], [x - flip * 1.2, 2.6, z + 1.6]], .28, MAT.teal));
  }
  for (const [x, z, R, H] of [[-92, 20, 4.2, 9], [-108, 20, 3.6, 7.4]]) {
    const t = new THREE.Group(); t.position.set(x, 0, z);
    t.add(makeVessel([[0, .2], [R * .94, .2], [R, 1.2], [R, H], [R * .66, H + 1.4], [0, H + 2]], MAT.tankShell, false));
    for (let yy = 3; yy < H - 1; yy += 3.4) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(R * 1.005, .1, 4, 32), MAT.frame);
      ring.rotation.x = Math.PI / 2; ring.position.y = yy; t.add(ring);
    }
    scene.add(t); addContactShadow(scene, R + 2.5, x, z);
  }

  // ---- 罐区防火堤已在 createTankFarm 内，补上堤顶人行踏步与跨堤斜梯 ----
  for (const [x, z] of [[-140, 44], [-72, 88], [-140, 132]]) {
    const stair = new THREE.Mesh(new THREE.BoxGeometry(2.4, .3, 5.2), MAT.frame);
    stair.position.set(x, 1.4, z + (z < 88 ? 2.4 : -2.4)); stair.rotation.x = .32; scene.add(stair);
  }

  // ---- S5 柱脚基础墩：双塔框架与反应区护架立柱落地处 ----
  const pierG = new THREE.Group();
  const pierMat = new THREE.MeshStandardMaterial({ color: 0x74756d, roughness: .95, emissiveIntensity: 0 });
  for (const [px, pz] of [[6, -16], [6, 10], [38, -16], [38, 10], [-104, -53], [-104, 37], [-36, -53], [-36, 37]])
    pierG.add(bx(1.8, .8, 1.8, pierMat, px, .4, pz));
  scene.add(pierG);

  // ---- S6 运营痕迹：仓储月台托盘堆 + 集装箱堆场 ----
  const pr = seededRandom(913);
  const yardG = new THREE.Group();
  const pallets = new THREE.InstancedMesh(new THREE.BoxGeometry(1.25, 1.3, 1.25),
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .9, emissiveIntensity: 0 }), 64);
  let pi2 = 0; const pd = new THREE.Object3D();
  for (const [cx0, cz0, nx, nz] of [[137, 106, 4, 3], [166, 106, 3, 3]])
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) for (let lv = 0; lv < 2; lv++) {
      pd.position.set(cx0 + i * 1.7 + pr() * .5, .75 + lv * 1.35, cz0 + j * 1.7 + pr() * .5);
      pd.rotation.set(0, (pr() - .5) * .3, 0); pd.updateMatrix(); pallets.setMatrixAt(pi2, pd.matrix);
      pallets.setColorAt(pi2, new THREE.Color().setHSL(.08 + pr() * .04, .25 + pr() * .2, .3 + pr() * .18)); pi2++;
    }
  pallets.count = pi2; pallets.instanceMatrix.needsUpdate = true;
  if (pallets.instanceColor) pallets.instanceColor.needsUpdate = true;
  pallets.computeBoundingSphere(); yardG.add(pallets);
  const boxCols = [0x8a4a3a, 0x3d5a74, 0x767b7f, 0x8a4a3a, 0x3d5a74];
  const contGeo = new THREE.BoxGeometry(6, 2.6, 2.6);
  [[148, 110, .05, 0], [148, 110, -.02, 1], [160, 109, -.04, 0], [172, 111, .08, 0], [181, 108, .03, 0]].forEach(([cxx, czz, ry, st], i) => {
    const cm = new THREE.Mesh(contGeo, new THREE.MeshStandardMaterial({ color: boxCols[i], roughness: .8, metalness: .25, emissiveIntensity: 0 }));
    cm.position.set(cxx, st ? 3.95 : 1.3, czz); cm.rotation.y = ry; yardG.add(cm);
  });
  scene.add(yardG);

  // ---- S6 厂前区后勤车辆：沿路网循环行驶（artEnvUpdate 驱动，带朝向）----
  const env2 = scene.userData.env || (scene.userData.env = {}); env2.vehicles = env2.vehicles || [];
  const vanBody = new THREE.MeshStandardMaterial({ color: 0xd9ddd6, roughness: .5, metalness: .2, emissiveIntensity: 0 });
  const vanBody2 = new THREE.MeshStandardMaterial({ color: 0x9aa8ae, roughness: .5, metalness: .2, emissiveIntensity: 0 });
  const cabG = new THREE.MeshStandardMaterial({ color: 0x35506e, roughness: .5, metalness: .3, emissiveIntensity: 0 });
  const wheelG = new THREE.MeshStandardMaterial({ color: 0x14161a, roughness: .95, emissiveIntensity: 0 });
  const mkVan = (bodyM) => {
    const vg = new THREE.Group();
    vg.add(bx(4, .25, 1.7, MAT.frame, 0, .45, 0));
    vg.add(bx(2.7, 1.6, 1.8, bodyM, -.55, 1.35, 0));
    vg.add(bx(1.2, 1.1, 1.7, cabG, 1.55, 1.2, 0));
    for (const wx of [-1.5, 1.5]) for (const wz of [-.85, .85]) {
      const w = cy(.4, .3, wheelG, wx, .4, wz, 10); w.rotation.x = Math.PI / 2; vg.add(w);
    }
    return vg;
  };
  const vanRoutes = [
    { wp: [[-70, 34.2], [140.5, 34.2], [140.5, -104.6], [-70, -104.6]], sp: 12.5, ph: .05 },
    { wp: [[-70, 37.8], [140.5, 37.8], [140.5, -103.4], [-70, -103.4]], sp: 10.5, ph: .55 },
    { wp: [[-48, 32.6], [139, 32.6], [139, -50], [-48, -50]], sp: 9, ph: .3 },
  ];
  for (const rt of vanRoutes) {
    const vg = mkVan(pr() > .5 ? vanBody : vanBody2); scene.add(vg);
    const seg = []; let total = 0;
    for (let k = 0; k < rt.wp.length; k++) {
      const a = rt.wp[k], b = rt.wp[(k + 1) % rt.wp.length];
      const L = Math.hypot(b[0] - a[0], b[1] - a[1]); seg.push(L); total += L;
    }
    env2.vehicles.push({ g: vg, wp: rt.wp, seg, total, sp: rt.sp, t: rt.ph });
  }
}

/* ========== 智能化层 ========== */
const statusRings = [], sensorGroups = [], drones = [], arcs = [], edgeBrains = [];
let scanRing = null, aiCore = null;

function addStatusRing(x, z, r, color) {
  const m = new THREE.Mesh(new THREE.RingGeometry(r, r + .9, 48),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity: .3, blending: THREE.AdditiveBlending, side: DS, depthWrite: false }));
  m.rotation.x = -Math.PI / 2; m.position.set(x, .5, z);
  m.userData.ph = Math.random() * 6.28; scene.add(m); statusRings.push(m);
}

function createSensors() {
  const rnd = seededRandom(77);
  // 关键设备表面散布测点：按圆柱/箱体近似撒点
  const emitters = [
    // 圆柱设备 [x,z,y0,y1,r,n]
    [-196, -64, 4, 84, 5.8, 14], [-176, -74, 4, 72, 5, 12], [-156, -64, 4, 60, 4.4, 11],
    [-100, -74, 2, 44, 2.4, 9], [-85, -72, 22, 45, 7, 12], [-114, -62, 3, 37, 4.6, 9],
    [152, -64, 3, 64, 5, 11], [166, -48, 3, 52, 4.2, 9],
    [16, -2, 3, 44, 3.4, 9], [29, -2, 3, 46, 3.4, 9],
    [-30, 0, 2, 30, 5.6, 11], [-4, 5, 3, 18, 5, 9],
    // 罐区
    [-198, 60, 2, 20, 10, 5], [-158, 60, 2, 20, 10, 5], [-118, 60, 2, 20, 10, 5], [-78, 60, 2, 20, 10, 5],
    [-198, 88, 2, 20, 10, 5], [-158, 88, 2, 20, 10, 5], [-118, 88, 2, 20, 10, 5], [-78, 88, 2, 20, 10, 5],
    [-198, 116, 2, 20, 10, 5], [-158, 116, 2, 20, 10, 5], [-118, 116, 2, 20, 10, 5], [-78, 116, 2, 20, 10, 5],
    // 冷却塔
    [150, -78, 6, 52, 15, 10], [180, -52, 6, 44, 12, 8],
  ];
  for (const [cx, cz, y0, y1, r, n] of emitters) {
    for (let i = 0; i < n; i++) {
      const a = rnd() * Math.PI * 2, y = y0 + rnd() * (y1 - y0);
      const p = new THREE.Vector3(cx + Math.cos(a) * r, y, cz + Math.sin(a) * r);
      const g = new THREE.Group(); g.userData.base = p;
      g.userData.ph = rnd() * 6.28;
      const m = new THREE.Mesh(new THREE.SphereGeometry(.3, 6, 5),
        new THREE.MeshBasicMaterial({ color: 0x5ad8ff, transparent: true, opacity: .5, blending: THREE.AdditiveBlending, depthWrite: false }));
      m.position.copy(p); g.add(m); scene.add(g);
      sensorGroups.push(g);
    }
  }
  // 状态环（绿=正常 / 黄=关注 / 红=告警）
  const rings = [
    [-196, -64, 9, 0x38e07d], [-176, -74, 8, 0x38e07d], [-156, -64, 7, 0x38e07d],
    [-100, -74, 6, 0x38e07d], [-85, -72, 11, 0xffc266],
    [152, -64, 8, 0x38e07d], [166, -48, 7, 0x38e07d],
    [16, -2, 7, 0x38e07d], [29, -2, 7, 0x38e07d],
    [-30, 0, 9, 0x38e07d], [-4, 5, 8, 0xff5d5d],
    [150, -78, 22, 0x38e07d], [180, -52, 18, 0x38e07d],
    [116, 62, 11, 0x38e07d], [140, 62, 11, 0xffc266], [116, 86, 11, 0x38e07d], [140, 86, 11, 0x38e07d],
  ];
  for (const [x, z, r, c] of rings) addStatusRing(x, z, r, c);
}

// 中枢大脑：厂内私有算力上的大参数模型。体量必须一眼压过小脑（小脑核半径 1.9，这里 5.0+）
// 用三层同心结构读"参数规模"：实心内核（计算）+ 高密度皮层网格（参数）+ 外层骨架（容量）
function createAICore() {
  const g = new THREE.Group(); g.position.set(-2, 88, 4);
  // ① 实心内核：从内到外渐亮，避免"白炽灯泡"的一块死白
  const core = new THREE.Mesh(new THREE.IcosahedronGeometry(10.8, 2),
    new THREE.MeshBasicMaterial({ color: 0x7ae4ff, transparent: true, opacity: .55, blending: THREE.AdditiveBlending, depthWrite: false }));
  g.add(core);
  // ② 皮层网格：高密度六边形感，读作"参数在海量节点上分布"
  const cortex = new THREE.Mesh(new THREE.IcosahedronGeometry(12.2, 2),
    new THREE.MeshBasicMaterial({ color: 0xaef4ff, wireframe: true, transparent: true, opacity: .34, blending: THREE.AdditiveBlending, depthWrite: false }));
  g.add(cortex);
  // ③ 外层骨架：低密度大三角面，给出体积边界
  const wire = new THREE.Mesh(new THREE.IcosahedronGeometry(17.6, 1),
    new THREE.MeshBasicMaterial({ color: 0x8fe8ff, wireframe: true, transparent: true, opacity: .2, blending: THREE.AdditiveBlending, depthWrite: false }));
  g.add(wire);
  // ④ 柔光罩：让内核有"往外发光"的渐变，而不是硬边球
  const halo = new THREE.Mesh(new THREE.SphereGeometry(15.4, 24, 16),
    new THREE.MeshBasicMaterial({ color: 0x2f9fd8, transparent: true, opacity: .085, blending: THREE.AdditiveBlending, depthWrite: false }));
  g.add(halo);
  const halo2 = new THREE.Mesh(new THREE.SphereGeometry(22.8, 20, 14),
    new THREE.MeshBasicMaterial({ color: 0x1f6f9c, transparent: true, opacity: .045, blending: THREE.AdditiveBlending, depthWrite: false }));
  g.add(halo2);
  // ⑤ 双环：轨道尺度拉开，读作"系统级"，与小脑的单窄环区分
  const r1 = new THREE.Mesh(new THREE.TorusGeometry(24.5, .34, 6, 72),
    new THREE.MeshBasicMaterial({ color: 0x59d8ff, transparent: true, opacity: .62, blending: THREE.AdditiveBlending, depthWrite: false }));
  r1.rotation.x = 1.2; g.add(r1);
  const r2 = new THREE.Mesh(new THREE.TorusGeometry(28.6, .22, 6, 72),
    new THREE.MeshBasicMaterial({ color: 0x8ef0c8, transparent: true, opacity: .36, blending: THREE.AdditiveBlending, depthWrite: false }));
  r2.rotation.x = .5; r2.rotation.y = .8; g.add(r2);
  // 向下投光
  // 投光锥只下探到塔顶以上（原 96 高、沉到地下，且穿塔身成一道楔形亮带）
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(2.8, 11.5, 58, 28, 1, true),
    new THREE.MeshBasicMaterial({ color: 0x3fb8e8, transparent: true, opacity: .03, blending: THREE.AdditiveBlending, depthWrite: false, side: DS }));
  beam.position.y = -30; g.add(beam);
  // 轨道数据点
  const partGeo = new THREE.BufferGeometry();
  const N = 90, pp = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) { const a = i / N * Math.PI * 2, r = 21 + Math.random() * 11; pp[i * 3] = Math.cos(a) * r; pp[i * 3 + 1] = (Math.random() - .5) * 19; pp[i * 3 + 2] = Math.sin(a) * r; }
  partGeo.setAttribute('position', new THREE.BufferAttribute(pp, 3));
  // 加性混合 + 不随距离衰减 = 近景时每颗都是一个大白点；开衰减并压小尺寸
  const parts = new THREE.Points(partGeo, new THREE.PointsMaterial({ map: DOT_TEX, color: 0x9df0ff, size: .26, transparent: true, opacity: .42, blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true }));
  g.add(parts);
  scene.add(g);
  aiCore = { g, core, cortex, wire, r1, r2, parts };
}

/* ---- 端侧小脑：贴在关键设备旁的小参数模型，体量明显小于中枢 ---- */
// 每个小脑 = 一个小的八面体核 + 单环 + 一条垂到设备的锚线 + 一条向上汇入中枢的数据弧
// 坐标必须落在真实设备上方（否则近景看是"插在空地上的水晶"）：
//   反应器/流化床 x≈8~10；精馏塔 x=16 与 x=29；换热器组 (38,15)/(22,15)；冷却塔 (150,-78)；控制室 (-62,42)
const EDGE_DEFS = [
  { name: '反应器小脑', sub: 'R-201 · 1.5B', x: -10, y: 30, z: 8,   gy: 22, hue: 0x7ef0c0 },
  { name: '精馏塔小脑', sub: 'T-101 · 2B',    x: 40,  y: 40, z: -12, gy: 34, hue: 0x7ef0c0 },
  { name: '压缩机小脑', sub: 'C-301 · 1B',    x: 58,  y: 26, z: -30, gy: 16, hue: 0x8fd8ff, ly: 30 },   // ly：标签抬高量，默认 14；这里抬高避免与精馏塔小脑标签互叠
  { name: '换热网络小脑', sub: 'E-401 · 0.8B', x: 38,  y: 22, z: 15,  gy: 13, hue: 0x8fd8ff },   // 落在卧式换热器组正上方
  { name: '公用工程小脑', sub: 'UTL · 1.5B',  x: 150, y: 30, z: -78, gy: 22, hue: 0xffd88f },   // 落在冷却塔顶
  { name: '安全报警小脑', sub: 'SIS · 1B',    x: -26, y: 26, z: 24,  gy: 14, hue: 0xffb08f },   // 挂在核心区旁的辅助设施上（控制室太靠左，竖屏会被裁）
];

const coneGeo = new THREE.ConeGeometry(.26, 1.1, 6); coneGeo.rotateX(Math.PI / 2);   // 锥尖朝 +Z，配 lookAt
function createEdgeBrains() {
  for (const d of EDGE_DEFS) {
    const g = new THREE.Group(); g.position.set(d.x, d.y, d.z);

    // 核心：小八面体（体积约为中枢内核的 1/6，直观读出"参数量小"）
    // 实心核（普通混合）+ 白芯：原来用加性混合，亮度跟着背景走，亮处白炽、暗处几乎看不见
    const node = new THREE.Mesh(new THREE.OctahedronGeometry(1.9, 0),
      new THREE.MeshBasicMaterial({ color: d.hue, transparent: true, opacity: .96, depthWrite: false }));
    g.add(node);
    const nodeCore = new THREE.Mesh(new THREE.OctahedronGeometry(.8, 0),
      new THREE.MeshBasicMaterial({ color: 0xffffff, depthWrite: false }));
    g.add(nodeCore);

    // 外层菱形线框
    const shell = new THREE.Mesh(new THREE.OctahedronGeometry(2.9, 0),
      new THREE.MeshBasicMaterial({ color: d.hue, wireframe: true, transparent: true, opacity: .3, blending: THREE.AdditiveBlending, depthWrite: false }));
    g.add(shell);

    // 窄环：只转一圈（区别于中枢的双环）
    const ring = new THREE.Mesh(new THREE.TorusGeometry(4.0, .075, 5, 40),
      new THREE.MeshBasicMaterial({ color: d.hue, transparent: true, opacity: .45, blending: THREE.AdditiveBlending, depthWrite: false }));
    ring.rotation.x = 1.3; g.add(ring);

    // 光晕
    const glow = new THREE.Mesh(new THREE.SphereGeometry(4.6, 14, 10),
      new THREE.MeshBasicMaterial({ color: d.hue, transparent: true, opacity: .055, blending: THREE.AdditiveBlending, depthWrite: false }));
    g.add(glow);

    // 向上汇入中枢的数据链（点数少、细，区别于中枢的数据雨）
    const N = 5, pp = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) pp[i * 3 + 1] = i * 1.6;
    const trailGeo = new THREE.BufferGeometry();
    trailGeo.setAttribute('position', new THREE.BufferAttribute(pp, 3));
    const trail = new THREE.Points(trailGeo, new THREE.PointsMaterial({ map: DOT_TEX,
      color: d.hue, size: .55, transparent: true, opacity: .5,
      blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true
    }));
    trail.position.y = 4.2; g.add(trail);

    // 到中枢的连线：一条细弧，表明"归中枢统辖"。
    // 终点落在脑球外壳上而不是球心——落到球心的话弧线会没进球体，看上去像凭空消失。
    const BC = new THREE.Vector3(-2, 88, 4);
    const dir = new THREE.Vector3(d.x - BC.x, 0, d.z - BC.z).normalize();
    const land = BC.clone().add(dir.clone().multiplyScalar(22)).add(new THREE.Vector3(0, 6, 0));
    const mid = new THREE.Vector3((d.x + land.x) / 2, Math.max(d.y, land.y) + 26, (d.z + land.z) / 2);
    const curve = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(d.x, d.y + 4, d.z),
      mid,
      land
    );
    const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 28, .095, 5, false),
      new THREE.MeshBasicMaterial({ color: d.hue, transparent: true, opacity: .26, blending: THREE.AdditiveBlending, depthWrite: false }));
    scene.add(tube);

    // 汇入端口：落点处一个亮点 + 垂直于来向的小环，让"数据汇入大脑"有可见的落点
    const tangent = land.clone().sub(mid).normalize();
    // 端口亮点要小且用加性混合：实心的低面数小球在近景是一块多边形白斑（盲评里的"白色方块"）
    const portDot = new THREE.Mesh(new THREE.SphereGeometry(.34, 12, 10),
      new THREE.MeshBasicMaterial({ color: d.hue, transparent: true, opacity: .75, blending: THREE.AdditiveBlending, depthWrite: false }));
    portDot.position.copy(land); scene.add(portDot);
    const portRing = new THREE.Mesh(new THREE.TorusGeometry(1.5, .07, 6, 28),
      new THREE.MeshBasicMaterial({ color: d.hue, transparent: true, opacity: .55, blending: THREE.AdditiveBlending, depthWrite: false }));
    portRing.position.copy(land);
    portRing.lookAt(land.clone().add(tangent));
    scene.add(portRing);

    // 方向箭头：静帧里弧线是对称的，读不出"小脑→大脑"还是"大脑→小脑"。
    // 每条弧放 3 枚锥形箭头沿线朝大脑飞，任何一帧都能读出上行方向。
    const cones = [];
    for (let j = 0; j < 3; j++) {
      const cone = new THREE.Mesh(coneGeo,
        // 加性混合：不透明的浅色锥体在近景会读成白色纸片
        new THREE.MeshBasicMaterial({ color: d.hue, transparent: true, opacity: .5, blending: THREE.AdditiveBlending, depthWrite: false }));
      scene.add(cone); cones.push(cone);
    }

    // 沿弧线跑的数据包：读作"小脑在向大脑上报"，这是两级架构的核心动作
    const P = 46, dp = new Float32Array(P * 3);
    for (let i = 0; i < P; i++) { const p3 = curve.getPoint(i / (P - 1)); dp[i * 3] = p3.x; dp[i * 3 + 1] = p3.y; dp[i * 3 + 2] = p3.z; }
    const dGeo = new THREE.BufferGeometry(); dGeo.setAttribute('position', new THREE.BufferAttribute(dp, 3));
    const dots = new THREE.Points(dGeo, new THREE.PointsMaterial({ map: DOT_TEX,
      color: d.hue, size: .7, transparent: true, opacity: .38,
      blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true
    }));
    scene.add(dots);

    // ★ 安装结构：不能只有一根细光缆，否则近景就是"悬空的 UI 图标"。
    //   给每个小脑做一套实体件：立杆（金属）+ 底座法兰 + 顶部抱箍，从设备顶把钱它托起来。
    const drop = Math.max(1.2, d.y - 2.6 - d.gy);           // 节点底端到设备顶的距离
    const mast = new THREE.Mesh(
      new THREE.CylinderGeometry(.16, .22, drop, 8),
      new THREE.MeshStandardMaterial({ color: 0x8d949c, metalness: .85, roughness: .42, emissive: 0x161a1f, emissiveIntensity: .3 }));
    mast.position.y = -drop / 2 - 2.6;
    g.add(mast);
    // 杆身上的走线管（细，贴着杆，读作线缆槽）
    const conduit = new THREE.Mesh(
      new THREE.CylinderGeometry(.055, .055, drop * .92, 5),
      new THREE.MeshStandardMaterial({ color: 0x5d636a, metalness: .7, roughness: .55 }));
    conduit.position.set(.22, -drop / 2 - 2.6, 0); g.add(conduit);
    // 底座法兰：一块落在设备顶上的圆盘 + 一圈螺栓
    const flange = new THREE.Mesh(
      new THREE.CylinderGeometry(.95, 1.05, .3, 16),
      new THREE.MeshStandardMaterial({ color: 0xa6adb5, metalness: .88, roughness: .38, emissive: 0x1a1f25, emissiveIntensity: .28 }));
    flange.position.y = -drop - 2.6 + .15; g.add(flange);
    for (let k = 0; k < 6; k++) {
      const a = k / 6 * Math.PI * 2;
      const bolt = new THREE.Mesh(new THREE.CylinderGeometry(.09, .09, .42, 5), MAT.frame);
      bolt.position.set(Math.cos(a) * .72, -drop - 2.6 + .28, Math.sin(a) * .72);
      g.add(bolt);
    }
    // 顶部抱箍：把节点本体夹住，而不是让它自己飘着
    const yoke = new THREE.Mesh(
      new THREE.TorusGeometry(2.35, .13, 6, 24),
      new THREE.MeshStandardMaterial({ color: 0x9aa2aa, metalness: .85, roughness: .4, emissive: 0x181d23, emissiveIntensity: .3 }));
    yoke.rotation.x = Math.PI / 2; yoke.position.y = -2.55; g.add(yoke);
    // 落点光晕：贴在设备顶上的一圈微光，把"装在这里"点明
    const foot = new THREE.Mesh(new THREE.RingGeometry(1.0, 1.75, 24),
      new THREE.MeshBasicMaterial({ color: d.hue, transparent: true, opacity: .5, blending: THREE.AdditiveBlending, side: DS, depthWrite: false }));
    foot.rotation.x = -Math.PI / 2;
    foot.position.set(0, -drop - 2.55, 0);
    g.add(foot);

    scene.add(g);
    edgeBrains.push({ g, node, nodeCore, shell, ring, glow, trail, curve, dots, cones, mast, foot, ph: Math.random() * 6.28, hue: d.hue });
  }
}

// 数字孪生扫描环：上下扫掠的雷达圈
function createScanRing() {
  const g = new THREE.Group();
  const ring = new THREE.Mesh(new THREE.RingGeometry(238, 242, 96),
    new THREE.MeshBasicMaterial({ color: 0x4cd0ff, transparent: true, opacity: .16, blending: THREE.AdditiveBlending, side: DS, depthWrite: false }));
  ring.rotation.x = -Math.PI / 2; g.add(ring);
  const ring2 = new THREE.Mesh(new THREE.RingGeometry(226, 227.2, 96),
    new THREE.MeshBasicMaterial({ color: 0x4cd0ff, transparent: true, opacity: .1, blending: THREE.AdditiveBlending, side: DS, depthWrite: false }));
  ring2.rotation.x = -Math.PI / 2; g.add(ring2);
  // 扫描面上的"测点闪烁"
  const N = 90, geo = new THREE.BufferGeometry(), pos = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) {
    const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * 236;
    pos[i * 3] = Math.cos(a) * r; pos[i * 3 + 1] = 0; pos[i * 3 + 2] = Math.sin(a) * r;
  }
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const pts = new THREE.Points(geo, new THREE.PointsMaterial({ map: DOT_TEX, color: 0x6fe0ff, size: .8, transparent: true, opacity: .3, blending: THREE.AdditiveBlending, depthWrite: false }));
  g.add(pts);
  scene.add(g);
  scanRing = { g, pts };
}

// 巡检无人机
function createDrones() {
  const conf = [
    { r: 78, y: 56, sp: .16, ph: 0, x: -10, z: -16 },
    { r: 112, y: 68, sp: -.11, ph: 2.1, x: 60, z: -48 },
    { r: 150, y: 46, sp: .09, ph: 4.2, x: -120, z: 20 },
    { r: 92, y: 74, sp: -.14, ph: 1.2, x: 110, z: 40 },
  ];
  const rnd = seededRandom(91);
  for (const c of conf) {
    const g = new THREE.Group();
    // 深色机身：原来的浅色小盒子在天空背景下读成白色纸屑
    const body = new THREE.Mesh(new THREE.BoxGeometry(2.0, .5, 2.0),
      new THREE.MeshStandardMaterial({ color: 0x1c2430, metalness: .6, roughness: .5, emissive: 0x0d3a4a, emissiveIntensity: .6 })); g.add(body);
    for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const arm = new THREE.Mesh(new THREE.BoxGeometry(1.6, .12, .22), MAT.frame);
      arm.position.set(sx * 1.3, .1, sz * 1.3); arm.rotation.y = sz > 0 ? (sx > 0 ? .8 : 2.4) : (sx > 0 ? -.8 : -2.4); g.add(arm);
      const rot = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 1.0, .04, 12),
        new THREE.MeshBasicMaterial({ color: 0x9fd8ee, transparent: true, opacity: .3, depthWrite: false }));
      rot.position.set(sx * 2.0, .16, sz * 2.0); g.add(rot); g.userData.rotors = (g.userData.rotors || []).concat(rot);
    }
    const led = new THREE.Mesh(new THREE.SphereGeometry(.3, 6, 5),
      new THREE.MeshBasicMaterial({ color: 0xff4a4a, fog: false }));
    led.position.set(0, -.2, 1.0); g.add(led);
    g.scale.setScalar(1.9);   // 放大后能读出四旋翼轮廓
    scene.add(g);
    drones.push({ g, ...c, t: rnd() * 10 });
  }
}

// 设备 → AI 核心 / 面板 的数据弧线
function createArcs() {
  const pairs = [
    [[-196, 84, -64], [-2, 104, 4]], [[-100, 56, -74], [-2, 104, 4]],
    [[105, 40, -60], [-2, 104, 4]], [[150, 54, -78], [-2, 104, 4]],
    [[-148, 30, 82], [-2, 104, 4]], [[-62, 16, 42], [-2, 104, 4]],
    [[16, 52, -2], [-2, 104, 4]], [[206, 130, -96], [-2, 104, 4]],
    [[-196, 84, -64], [-150, 104, -40]], [[-100, 56, -74], [-96, 96, -22]],
    [[105, 40, -60], [104, 92, -26]], [[150, 54, -78], [132, 96, -58]],
    [[-148, 30, 82], [-128, 84, 60]], [[16, 52, -2], [38, 94, -18]],
  ];
  const per = 5;
  const mesh = new THREE.InstancedMesh(new THREE.SphereGeometry(.34, 8, 6),
    new THREE.MeshBasicMaterial({ color: 0x6fe0ff, transparent: true, opacity: .95, blending: THREE.AdditiveBlending, depthWrite: false }), pairs.length * per);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); mesh.frustumCulled = false;
  for (const [a, b] of pairs) {
    const mid = new THREE.Vector3((a[0] + b[0]) / 2, Math.max(a[1], b[1]) + 22, (a[2] + b[2]) / 2);
    const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(...a), mid, new THREE.Vector3(...b));
    const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 40, .1, 5, false), MAT.dataSoft);
    tube.material = MAT.dataSoft.clone(); tube.material.opacity = .17; scene.add(tube);   // 线只做底衬，主读数是沿线跑的脉冲点
    arcs.push(curve);
  }
  scene.add(mesh);
  return { mesh, per };
}
let arcPulses = null;

// 道路上流动的光带（物流/数据流）
let roadFlows = null;
function createRoadFlows() {
  const n = 46;
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1.8, .14, .5),
    new THREE.MeshBasicMaterial({ color: 0x4cd0ff, transparent: true, opacity: .8, blending: THREE.AdditiveBlending, depthWrite: false }), n * 2);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); mesh.frustumCulled = false; scene.add(mesh);
  roadFlows = { mesh, n };
}

/* ========== 智能化增强：六组炫酷视觉层 ========== */
let fx = {};

// ① 全厂地网：地面上的发光网格（读作"整个厂区已被数字化建模"），带向外扩散的扫描波
function createGroundGrid() {
  // 矩形网格：严格贴合厂区地坪 480×260（GridHelper 只能画正方形，会溢出到厂外黑地）
  const HX = 234, HZ = 124, STEP = 10;
  const pos = [];
  // 每条线两端各内缩 4，避免在地坪边缘勾出一圈"发光边框"
  for (let x = -HX + STEP; x <= HX - STEP + .01; x += STEP) {
    pos.push(x, 0, -HZ + 4, x, 0, HZ - 4);
  }
  for (let z = -HZ + STEP; z <= HZ - STEP + .01; z += STEP) {
    pos.push(-HX + 4, 0, z, HX - 4, 0, z);
  }
  const gGeo = new THREE.BufferGeometry();
  gGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  const grid = new THREE.LineSegments(gGeo,
    new THREE.LineBasicMaterial({ color: 0x3d8cc4, transparent: true, opacity: .26,
      depthWrite: false, blending: THREE.AdditiveBlending }));
  grid.position.y = .34;
  scene.add(grid);

  // 扩散波：三道同心环向外扫
  const waves = [];
  for (let i = 0; i < 3; i++) {
    const ring = new THREE.Mesh(new THREE.RingGeometry(1, 1.09, 96),
      new THREE.MeshBasicMaterial({ color: 0x4cd0ff, transparent: true, opacity: .3,
        blending: THREE.AdditiveBlending, side: DS, depthWrite: false }));
    ring.rotation.x = -Math.PI / 2; ring.position.y = .38; scene.add(ring);
    waves.push({ ring, ph: i / 3 });
  }
  fx.groundGrid = { grid, waves };
}

// ② 悬浮数据碑阵：设备旁竖起的细长全息光柱，柱内数据向上流动
function createDataPillars() {
  const specs = [
    [-196, -64, 46, 0x4cd0ff], [-176, -74, 40, 0x4cd0ff], [-156, -64, 34, 0x4cd0ff],
    [-100, -74, 30, 0x66e0a8], [150, -78, 34, 0x4cd0ff], [180, -52, 28, 0x4cd0ff],
    [7.6, 4.6, 30, 0x66e0a8], [37.6, 4.6, 32, 0x66e0a8], [-37, 3, 22, 0x66e0a8],   // 移到核心装置外围空地，离塔壳足够远
    [-4, 5, 16, 0xff9a5a], [-160, 60, 20, 0x4cd0ff], [-80, 60, 20, 0x4cd0ff],
  ];
  const pillars = [];
  for (const [x, z, h, col] of specs) {
    // 柱体：极细的透明圆柱 + 上下两道环
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(.34, .34, h, 12, 1, true),
      new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: .2,
        blending: THREE.AdditiveBlending, depthWrite: false, side: DS }));
    beam.position.set(x, h / 2, z); scene.add(beam);
    for (const yy of [.5, h]) {
      const rim = new THREE.Mesh(new THREE.TorusGeometry(.52, .06, 4, 20),
        new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 1,
          blending: THREE.AdditiveBlending, depthWrite: false }));
      rim.rotation.x = Math.PI / 2; rim.position.set(x, yy, z); scene.add(rim);
    }
    // 柱内流动光点
    const N = 16, geo = new THREE.BufferGeometry(), pos = new Float32Array(N * 3), ph = [];
    for (let i = 0; i < N; i++) { pos[i * 3] = x; pos[i * 3 + 1] = i / N * h; pos[i * 3 + 2] = z; ph.push(i / N); }
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
    const pts = new THREE.Points(geo, new THREE.PointsMaterial({ map: DOT_TEX, color: col, size: .5, transparent: true,
      opacity: .55, blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true }));
    pts.frustumCulled = false; scene.add(pts);
    pillars.push({ geo, pos, ph, h });
  }
  fx.pillars = pillars;
}

// ③ 全息塔器线框：给几座主塔叠一层蓝色线框（"被扫描建模过"的视觉语言）
function createWireOverlay() {
  const specs = [
    [[-196, -64, 5.4, 84], [-176, -74, 4.6, 72], [-156, -64, 4, 60]],
    [[16, -2, 3, 44], [29, -2, 3, 46]],
  ];
  // 用"水平扫描环带 + 少量竖直母线"代替密网格线框——远看是扫描光，近看不会像脚手架
  const bandMat = new THREE.MeshBasicMaterial({ color: 0x5ad8ff, transparent: true,
    opacity: .2, blending: THREE.AdditiveBlending, depthWrite: false });
  const cableMat = new THREE.MeshBasicMaterial({ color: 0x7fe4ff, transparent: true,
    opacity: .14, blending: THREE.AdditiveBlending, depthWrite: false });
  for (const group of specs) for (const [x, z, r, h] of group) {
    const g = new THREE.Group(); g.position.set(x, 0, z);
    const step = Math.max(5.2, h / 8);   // 环带稀一点，近景不糊成白弹簧
    for (let y = step; y < h; y += step) {
      const band = new THREE.Mesh(new THREE.TorusGeometry(r * 1.03, .045, 4, 40), bandMat);
      band.rotation.x = Math.PI / 2; band.position.y = y; g.add(band);
    }
    for (let k = 0; k < 4; k++) {
      const a = k / 4 * Math.PI * 2 + Math.PI / 4;
      const cable = new THREE.Mesh(new THREE.CylinderGeometry(.026, .026, h, 4), cableMat);
      cable.position.set(Math.cos(a) * r * 1.03, h / 2, Math.sin(a) * r * 1.03);
      g.add(cable);
    }
    scene.add(g);
  }
}

// ④ 预测性维护光弧：从设备到"预测"标签的短弧，代表 AI 正在预测该设备
function createPredictionArcs() {
  const specs = [
    [[-196, 70, -64], [-196, 96, -30], 'T-101 剩余寿命 8.2 年'],
    [[16, 40, -2], [40, 74, 22], '塔板效率 -0.4%/月'],
    [[-30, 26, 0], [-58, 54, 18], '床层压降 ↑ 1.8%'],
  ];
  const group = new THREE.Group();
  for (const [a, b] of specs) {
    const va = new THREE.Vector3(...a), vb = new THREE.Vector3(...b);
    const mid = va.clone().add(vb).multiplyScalar(.5); mid.y += 12;
    const curve = new THREE.QuadraticBezierCurve3(va, mid, vb);
    const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 30, .09, 5, false),
      new THREE.MeshBasicMaterial({ color: 0xffc266, transparent: true, opacity: .45,
        blending: THREE.AdditiveBlending, depthWrite: false }));
    group.add(tube);
  }
  scene.add(group);
  fx.predArcs = group;
}

// ⑤ 告警脉冲：两处"关注"设备持续发出脉冲环（对应 HUD 的 2 项告警）
function createAlertPulses() {
  const specs = [[-85, -72, 0xff5d5d, 11], [116, 62, 0xffc266, 11]];
  const list = [];
  for (const [x, z, col, r] of specs) {
    const rings = [];
    for (let i = 0; i < 3; i++) {
      const m = new THREE.Mesh(new THREE.RingGeometry(r, r + .7, 48),
        new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: .5,
          blending: THREE.AdditiveBlending, side: DS, depthWrite: false }));
      m.rotation.x = -Math.PI / 2; m.position.set(x, .6, z); scene.add(m);
      rings.push(m);
    }
    // 竖直光柱标出告警设备
    const beacon = new THREE.Mesh(new THREE.CylinderGeometry(.5, .5, 26, 10, 1, true),
      new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: .08,
        blending: THREE.AdditiveBlending, depthWrite: false, side: DS }));
    beacon.position.set(x, 13, z); scene.add(beacon);   // 原 70 高：在右 45° 机位读成一根从地面捅到脑球底下的悬空细线
    list.push({ rings, ph: 0 });
  }
  fx.alerts = list;
}

// ⑥ 轨道数据卫星：绕 AI 中枢运转的小方块 + 拖尾（读作"多个模型在并行推理"）
function createOrbitSats() {
  const sats = [];
  // 中枢放大 2.2 倍后，原来的轨道(r 15~35, y 104)贴着球体外缘飞，在天空里读成一枚枚白色纸片。
  // 改为：青色小方块 + 轨道外移到球体(外骨架 r17.6 / 光罩 r22.8 / 轨道环 r28.6)之外。
  const mat = new THREE.MeshBasicMaterial({ color: 0x4fc6f0, transparent: true, opacity: .8,
    blending: THREE.AdditiveBlending, depthWrite: false });
  for (let i = 0; i < 7; i++) {
    const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(.8, .3, .8), mat);
    body.rotation.set(i * .4, i * .7, i * .3); g.add(body);
    // 拖尾：一段细线
    const tail = new THREE.Mesh(new THREE.BoxGeometry(2.6, .06, .06), new THREE.MeshBasicMaterial({
      color: 0x4cd0ff, transparent: true, opacity: .35, blending: THREE.AdditiveBlending, depthWrite: false }));
    tail.position.x = -2.0; g.add(tail);
    scene.add(g);
    sats.push({ g, r: 36 + i * 2.6, sp: .35 + i * .07, ph: i * .9, tilt: .3 + i * .12, yOff: 88 + (i % 3) * 3 });
  }
  fx.sats = sats;
}

function createAIFX() {
  createGroundGrid(); createDataPillars(); createWireOverlay();
  createPredictionArcs(); createAlertPulses(); createOrbitSats();
}


// ⑦ AI 思维脉冲：从核心沿地面扩散的高亮弧段（不是整圈，是带缺口的脉冲弧，读作"推理在进行"）
function createAIThoughtPulses() {
  const pulses = [];
  for (let i = 0; i < 4; i++) {
    const arc = new THREE.Mesh(
      new THREE.RingGeometry(1, 1.09, 64, 1, 0, Math.PI * .42),
      new THREE.MeshBasicMaterial({ color: 0x8ef0ff, transparent: true, opacity: .5,
        blending: THREE.AdditiveBlending, side: DS, depthWrite: false }));
    arc.rotation.x = -Math.PI / 2;
    arc.position.set(-2, 105, 4);
    scene.add(arc);
    pulses.push({ arc, ph: i / 4, spin: .6 + i * .18 });
  }
  fx.thoughts = pulses;
}

// ⑧ 设备全息基座：几台主设备下方旋转的双环 + 竖直光幕（"被数字孪生覆盖"的最直观符号）
function createHoloBases() {
  // 第 5 项是"形态"：react=反应器（粗齿轮弧）/ column=塔（4 段短弧）/ tank=罐（整圈细环）
  const specs = [
    [-30, 0, 8.4, 0x66e0a8, 'react'], [-4, 5, 7.4, 0x8ef0ff, 'react'],
    [16, -2, 6.0, 0x4cd0ff, 'column'], [29, -2, 6.0, 0x4cd0ff, 'column'],
    [-196, -64, 10.5, 0x4cd0ff, 'column'], [-100, -74, 7.5, 0x4cd0ff, 'tank'],
  ];
  const bases = [];
  for (const [x, z, r, col, form] of specs) {
    const g = new THREE.Group(); g.position.set(x, .45, z);
    // 双环
    const r1 = new THREE.Mesh(new THREE.TorusGeometry(r, .07, 4, 48),
      new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: .8,
        blending: THREE.AdditiveBlending, depthWrite: false }));
    r1.rotation.x = Math.PI / 2; g.add(r1);
    // 外侧刻度弧（两段对称短弧，比一排细杆更像仪表盘）
    const ticks = new THREE.Group();
    const tickMat = new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: .72,
      blending: THREE.AdditiveBlending, side: DS, depthWrite: false });
    if (form === 'react') {
      // 反应器：两段宽厚弧，读作"桨叶在转"
      for (let k = 0; k < 2; k++) {
        const arc = new THREE.Mesh(new THREE.RingGeometry(r + .22, r + .58, 40, 1,
          k * Math.PI + .26, Math.PI * .46), tickMat);
        arc.rotation.x = -Math.PI / 2; ticks.add(arc);
      }
    } else if (form === 'tank') {
      // 储罐：一整圈细环，节奏慢下来
      const ring = new THREE.Mesh(new THREE.RingGeometry(r + .3, r + .42, 64), tickMat);
      ring.rotation.x = -Math.PI / 2; ticks.add(ring);
    } else {
      // 塔器：6 段等分布料分格弧
      for (let k = 0; k < 6; k++) {
        const arc = new THREE.Mesh(new THREE.RingGeometry(r + .26, r + .44, 12, 1,
          k / 6 * Math.PI * 2 + .08, Math.PI * .2), tickMat);
        arc.rotation.x = -Math.PI / 2; ticks.add(arc);
      }
    }
    g.add(ticks);
    // 竖直光幕（一圈很淡的圆柱）
    const curtain = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 5, 40, 1, true),
      new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: .1,
        blending: THREE.AdditiveBlending, depthWrite: false, side: DS }));
    curtain.position.y = 2.5; g.add(curtain);
    scene.add(g);
    bases.push({ g, r1, ticks, spin: (x > 0 ? 1 : -1) * .5 });
  }
  fx.bases = bases;
}

// ⑨ 数据雨：AI 核心下方垂落的细密光点，像"推理结果正在落盘"
function createDataRain() {
  const N = 64, geo = new THREE.BufferGeometry();
  const pos = new Float32Array(N * 3), spd = new Float32Array(N), ph = new Float32Array(N);
  const rnd = seededRandom(311);
  for (let i = 0; i < N; i++) {
    // 收窄到核心正下方（r≤9），少量大颗、快落——读作"数据在落盘"，不是全屏灰尘
    const a = rnd() * Math.PI * 2, r = Math.sqrt(rnd()) * 9;
    pos[i * 3] = -2 + Math.cos(a) * r; pos[i * 3 + 1] = rnd() * 90; pos[i * 3 + 2] = 4 + Math.sin(a) * r;
    spd[i] = 14 + rnd() * 20; ph[i] = rnd();
  }
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  const pts = new THREE.Points(geo, new THREE.PointsMaterial({ map: DOT_TEX, color: 0x8fe8ff, size: .45,
    transparent: true, opacity: .38, blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true }));
  pts.frustumCulled = false; scene.add(pts);
  fx.rain = { geo, pos, spd, N };
}

function createAIFX2() { createAIThoughtPulses(); createHoloBases(); createDataRain(); }
/* ========== 设备标签 ========== */
const labels = [];
function createLabel(text, x, y, z, sub = '', big = false) {
  // 按实测文字宽度生成画布，sprite 宽高比跟着内容走——中英文都不会被裁断
  const H = 128, F1 = big ? 44 : 32, F2 = big ? 22 : 19, PAD = 34;
  const meas = document.createElement('canvas').getContext('2d');
  meas.font = `600 ${F1}px "Microsoft YaHei",sans-serif`; const w1 = meas.measureText(text).width;
  meas.font = `400 ${F2}px "Bahnschrift","Segoe UI",sans-serif`; const w2 = sub ? meas.measureText(sub).width : 0;
  const boxW = Math.ceil(Math.max(w1, w2)) + PAD * 2;
  const W = Math.max(384, boxW + 40);
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  // 中枢大脑用暖金描边+更实的底，与端侧小脑的青蓝冷色区分开
  g.fillStyle = big ? 'rgba(30,20,8,.86)' : 'rgba(5,16,32,.72)';
  g.beginPath(); g.roundRect((W - boxW) / 2, 14, boxW, sub ? 96 : 64, 8); g.fill();
  g.strokeStyle = big ? 'rgba(255,205,110,.85)' : 'rgba(90,205,255,.5)'; g.lineWidth = big ? 3 : 2; g.stroke();
  g.fillStyle = big ? 'rgba(255,232,170,.99)' : 'rgba(170,230,255,.96)';
  g.font = `600 ${F1}px "Microsoft YaHei",sans-serif`;
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(text, W / 2, sub ? 48 : 46);
  if (sub) { g.fillStyle = big ? 'rgba(235,200,140,.9)' : 'rgba(118,168,208,.85)'; g.font = `400 ${F2}px "Bahnschrift","Segoe UI",sans-serif`; g.fillText(sub, W / 2, 88); }
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearFilter;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, depthTest: false, fog: false }));
  sp.position.set(x, y, z);
  const base = big ? 11.5 : 7.4;
  sp.scale.set(base * W / H, base, 1); sp.renderOrder = 9;
  sp.userData.baseW = base * W / H; sp.userData.baseH = base;   // 供每帧按距离做屏幕恒定缩放
  scene.add(sp); labels.push(sp);

  // 引线 + 锚点：让标签明确指向下方设备（否则远看是"悬在空中的小牌"）
  const leadLen = Math.min(big ? 16 : 12, Math.max(6, y * .22));
  const pts = [new THREE.Vector3(x, y - base / 2 + .2, z), new THREE.Vector3(x, y - base / 2 - leadLen, z)];
  const lead = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts),
    new THREE.LineBasicMaterial({ color: big ? 0xffcd6e : 0x6fd0f5, transparent: true, opacity: big ? .72 : .5,
      depthWrite: false, depthTest: false, fog: false }));
  lead.renderOrder = 8; scene.add(lead);
  const dot = new THREE.Mesh(new THREE.SphereGeometry(.34, 8, 6),
    new THREE.MeshBasicMaterial({ color: big ? 0xffe2a0 : 0x9fe8ff, transparent: true, opacity: .85,
      depthWrite: false, depthTest: false, fog: false }));
  dot.renderOrder = 8;
  dot.position.set(x, y - base / 2 - leadLen, z); scene.add(dot);
}

/* ========== 数字面板（高清 Canvas UI） ========== */
function rr(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y); g.lineTo(x + w - r, y); g.quadraticCurveTo(x + w, y, x + w, y + r);
  g.lineTo(x + w, y + h - r); g.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  g.lineTo(x + r, y + h); g.quadraticCurveTo(x, y + h, x, y + h - r);
  g.lineTo(x, y + r); g.quadraticCurveTo(x, y, x + r, y); g.closePath();
}
function panelChrome(g, title, tag, statusText, statusColor) {
  const bg = g.createLinearGradient(0, 0, 0, 576);
  bg.addColorStop(0, 'rgba(7,20,40,.95)'); bg.addColorStop(1, 'rgba(3,9,20,.93)');
  g.fillStyle = bg; g.fillRect(0, 0, 1024, 576);
  // 网格
  g.strokeStyle = 'rgba(64,180,240,.06)'; g.lineWidth = 1;
  for (let x = 0; x <= 1024; x += 64) { g.beginPath(); g.moveTo(x, 76); g.lineTo(x, 576); g.stroke(); }
  for (let y = 76; y <= 576; y += 48) { g.beginPath(); g.moveTo(0, y); g.lineTo(1024, y); g.stroke(); }
  // 顶栏
  g.fillStyle = 'rgba(26,110,180,.18)'; g.fillRect(0, 0, 1024, 76);
  g.strokeStyle = 'rgba(90,210,255,.45)'; g.lineWidth = 2;
  g.beginPath(); g.moveTo(0, 76); g.lineTo(1024, 76); g.stroke();
  g.textAlign = 'left'; g.textBaseline = 'middle';
  g.fillStyle = 'rgba(168,228,255,.98)'; g.font = '600 33px "Microsoft YaHei",sans-serif';
  g.fillText(title, 26, 39);
  // 右侧区：tag 贴右端，状态胶囊排在 tag 左侧，两者按实测宽度避让，绝不重叠
  const RIGHT = 998;
  g.font = '400 25px "Bahnschrift","Segoe UI",sans-serif';
  const tagW = g.measureText(tag).width;
  g.textAlign = 'right'; g.fillStyle = 'rgba(120,182,220,.8)';
  g.fillText(tag, RIGHT, 40);
  if (statusText) {
    g.font = '500 25px "Microsoft YaHei",sans-serif';
    const tw = g.measureText(statusText).width;
    const pw = tw + 46;
    const px = Math.max(26, RIGHT - tagW - 22 - pw);
    // 只有真的放得下才画胶囊，放不下就只保留 tag，避免叠字
    if (px + pw < RIGHT - tagW - 8) {
      g.fillStyle = 'rgba(12,40,64,.92)'; rr(g, px, 23, pw, 32, 16); g.fill();
      g.strokeStyle = statusColor + '99'; g.lineWidth = 1.5; g.stroke();
      g.fillStyle = statusColor; g.beginPath(); g.arc(px + 19, 39, 5, 0, 7); g.fill();
      g.textAlign = 'left'; g.fillText(statusText, px + 31, 40);
    }
  }
  // 边框 + 四角
  g.strokeStyle = 'rgba(90,200,250,.34)'; g.lineWidth = 2; g.strokeRect(1, 1, 1022, 574);
  g.strokeStyle = 'rgba(140,230,255,.85)'; g.lineWidth = 5;
  for (const [cx, cy, dx, dy] of [[0, 0, 1, 1], [1024, 0, -1, 1], [0, 576, 1, -1], [1024, 576, -1, -1]]) {
    g.beginPath(); g.moveTo(cx + dx * 4, cy + dy * 34); g.lineTo(cx + dx * 4, cy + dy * 4); g.lineTo(cx + dx * 34, cy + dy * 4); g.stroke();
  }
}
function sparkline(g, x, y, w, h, data, color, lw = 4, fill = true) {
  g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip();
  if (fill) {
    const grad = g.createLinearGradient(0, y, 0, y + h);
    grad.addColorStop(0, color + '3a'); grad.addColorStop(1, color + '00');
    g.beginPath(); g.moveTo(x, y + h);
    data.forEach((v, i) => g.lineTo(x + i / (data.length - 1) * w, y + h - v * h));
    g.lineTo(x + w, y + h); g.closePath(); g.fillStyle = grad; g.fill();
  }
  g.beginPath();
  data.forEach((v, i) => { const px = x + i / (data.length - 1) * w, py = y + h - v * h; i ? g.lineTo(px, py) : g.moveTo(px, py); });
  g.strokeStyle = color; g.lineWidth = lw; g.lineJoin = 'round';
  g.shadowColor = color; g.shadowBlur = 14; g.stroke(); g.restore();
}
function spark(base, n, amp = .3) {
  const a = []; let v = .5;
  for (let i = 0; i < n; i++) { v = Math.max(.08, Math.min(.95, v + (Math.sin(i * 1.7 + base) * .5 + (seededRandom(base * 97 + i)() - .5)) * amp)); a.push(v); }
  return a;
}

// ① KPI 总览
function panelKPI(seed) {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 576;
  const g = c.getContext('2d');
  panelChrome(g, '全厂运行总览', 'PLANT OVERVIEW', '运行正常', '#38e07d');
  // 大数字
  g.textAlign = 'left'; g.fillStyle = 'rgba(150,235,255,.98)';
  g.font = '600 132px "Bahnschrift","Segoe UI",sans-serif';
  g.shadowColor = '#3fb8ff'; g.shadowBlur = 26;
  g.fillText('92.4', 62, 208);
  g.shadowBlur = 0;
  g.font = '500 44px "Bahnschrift",sans-serif'; g.fillStyle = 'rgba(110,190,230,.9)';
  g.fillText('%', 388, 190);
  g.font = '400 26px "Microsoft YaHei",sans-serif'; g.fillStyle = 'rgba(130,178,214,.85)';
  g.fillText('全厂综合负荷率', 66, 258);
  // 右上角环形
  g.save(); g.translate(872, 200);
  g.strokeStyle = 'rgba(70,160,210,.22)'; g.lineWidth = 22;
  g.beginPath(); g.arc(0, 0, 84, 0, Math.PI * 2); g.stroke();
  g.strokeStyle = '#3fd8a8'; g.lineWidth = 22; g.lineCap = 'round';
  g.shadowColor = '#3fd8a8'; g.shadowBlur = 18;
  g.beginPath(); g.arc(0, 0, 84, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * .986); g.stroke();
  g.shadowBlur = 0;
  g.textAlign = 'center'; g.fillStyle = 'rgba(190,245,225,.98)'; g.font = '600 46px "Bahnschrift",sans-serif';
  g.fillText('98.6', 0, 8);
  g.fillStyle = 'rgba(120,175,200,.8)'; g.font = '400 24px "Microsoft YaHei",sans-serif';
  g.fillText('能效指数', 0, 42);
  g.restore();
  // 趋势
  sparkline(g, 62, 300, 900, 118, spark(seed, 42, .16), '#4cd0ff', 3.4);
  g.strokeStyle = 'rgba(90,190,240,.16)'; g.lineWidth = 1;
  for (let i = 0; i <= 4; i++) { g.beginPath(); g.moveTo(62, 300 + i * 29.5); g.lineTo(962, 300 + i * 29.5); g.stroke(); }
  // 三项子指标
  const rows = [['负荷均衡度', .91, '#4cd0ff'], ['装置平稳率', .96, '#38e07d'], ['单位能耗', .72, '#ffc266']];
  g.textAlign = 'left';
  rows.forEach(([name, v, col], i) => {
    const y = 448 + i * 34;
    g.fillStyle = 'rgba(126,172,204,.9)'; g.font = '400 24px "Microsoft YaHei",sans-serif';
    g.fillText(name, 62, y);
    g.fillStyle = 'rgba(60,120,160,.25)'; rr(g, 236, y - 9, 520, 14, 7); g.fill();
    g.fillStyle = col; rr(g, 236, y - 9, 520 * v, 14, 7); g.fill();
    g.fillStyle = col; g.textAlign = 'right'; g.font = '600 24px "Bahnschrift",sans-serif';
    g.fillText((v * 100).toFixed(1) + '%', 962, y); g.textAlign = 'left';
  });
  // 底部：两级脑运行状态条（一长一短两条，直观读出"1 大 + N 小"）
  g.fillStyle = 'rgba(9,30,52,.8)'; rr(g, 62, 540, 900, 26, 13); g.fill();
  g.strokeStyle = 'rgba(90,200,250,.28)'; g.lineWidth = 1.4; g.stroke();
  // 大脑：占 1 段
  g.fillStyle = 'rgba(80,200,255,.85)'; rr(g, 70, 546, 92, 14, 7); g.fill();
  g.fillStyle = 'rgba(150,235,255,.98)'; g.font = '600 20px "Microsoft YaHei",sans-serif';
  g.textAlign = 'left'; g.fillText('大脑 1', 168, 558);
  // 小脑：6 段小方块
  for (let i = 0; i < 7; i++) {
    g.fillStyle = 'rgba(126,240,192,.8)';
    rr(g, 258 + i * 34, 546, 26, 14, 5); g.fill();
  }
  g.fillStyle = 'rgba(126,240,192,.95)'; g.font = '600 20px "Microsoft YaHei",sans-serif';
  g.fillText('端侧小脑 7/7 在线', 468, 558);
  g.fillStyle = 'rgba(110,160,196,.8)'; g.font = '400 20px "Microsoft YaHei",sans-serif';
  g.textAlign = 'right'; g.fillText('全端侧 · 数据不出厂', 954, 558);
  return c;
}

// ② 关键参数趋势（多序列）
function panelTrend(seed) {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 576;
  const g = c.getContext('2d');
  panelChrome(g, '关键参数趋势', 'PROCESS TRENDS', '稳态', '#38e07d');
  const x0 = 92, y0 = 118, W = 840, H = 306;
  // 轴
  g.strokeStyle = 'rgba(90,190,240,.2)'; g.lineWidth = 1;
  for (let i = 0; i <= 5; i++) { const y = y0 + i * H / 5; g.beginPath(); g.moveTo(x0, y); g.lineTo(x0 + W, y); g.stroke(); }
  g.fillStyle = 'rgba(96,150,190,.7)'; g.font = '400 24px "Bahnschrift",sans-serif'; g.textAlign = 'right';
  for (let i = 0; i <= 5; i++) g.fillText((160 - i * 20) + '°', x0 - 14, y0 + i * H / 5 + 6);
  g.textAlign = 'center';
  for (let i = 0; i <= 6; i++) g.fillText((i * 4) + ':00', x0 + i * W / 6, y0 + H + 30);
  // 三条序列
  const series = [
    ['T-101 塔顶', spark(seed + 1, 40, .12).map(v => v * .5 + .3), '#4cd0ff'],
    ['反应器出口', spark(seed + 2, 40, .1).map(v => v * .42 + .42), '#38e07d'],
    ['T-103 塔底', spark(seed + 3, 40, .09).map(v => v * .3 + .18), '#ffb257'],
  ];
  for (const [, data, col] of series) sparkline(g, x0, y0, W, H, data, col, 3.2, false);
  // 图例 + 当前值
  g.textAlign = 'left';
  series.forEach(([name, data, col], i) => {
    const y = 470 + i * 26;
    g.fillStyle = col; g.beginPath(); g.arc(x0 + 8, y - 6, 6, 0, 7); g.fill();
    g.fillStyle = 'rgba(140,186,220,.9)'; g.font = '400 24px "Microsoft YaHei",sans-serif';
    g.fillText(name, x0 + 26, y);
    g.textAlign = 'right'; g.fillStyle = col; g.font = '600 24px "Bahnschrift",sans-serif';
    g.fillText((120 + i * 22 + data[data.length - 1] * 30).toFixed(1) + ' °C', 962, y); g.textAlign = 'left';
  });
  // 预测区间（虚线）
  g.setLineDash([8, 8]); g.strokeStyle = 'rgba(255,140,90,.55)'; g.lineWidth = 2;
  g.beginPath(); g.moveTo(x0 + W * .78, y0); g.lineTo(x0 + W * .78, y0 + H); g.stroke(); g.setLineDash([]);
  g.fillStyle = 'rgba(255,150,100,.85)'; g.font = '400 24px "Microsoft YaHei",sans-serif'; g.textAlign = 'center';
  g.fillText('预测区', x0 + W * .89, y0 + 22); g.textAlign = 'left';
  return c;
}

// ③ 两级脑协同诊断
function panelAgent(seed) {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 576;
  const g = c.getContext('2d');
  panelChrome(g, '两级脑协同 · R-201', 'BRAIN', '小脑→大脑', '#ffc266');
  // 左：推理链（小脑在前，大脑在后——体现分诊方向）
  const steps = [
    ['小脑 · 反应器', '热点评分 0.87 · 转化率偏差', '#7ef0c0', 'done'],
    ['小脑 · 精馏塔', '塔压上行 · 回流比偏低', '#7ef0c0', 'done'],
    ['大脑 · 跨环节耦合', '判定同一根因 · 置信 94.2%', '#ffc266', 'run'],
    ['大脑 · 模拟器复算', 'Aspen ×3 收敛 · 待批准', '#5aa8d8', 'wait'],
  ];
  g.textAlign = 'left';
  steps.forEach(([t, s, col, st], i) => {
    const y = 132 + i * 96;
    // 连接线
    if (i < steps.length - 1) { g.strokeStyle = 'rgba(90,180,230,.35)'; g.lineWidth = 2; g.beginPath(); g.moveTo(52, y + 16); g.lineTo(52, y + 96); g.stroke(); }
    // 节点：小脑用菱形，大脑用圆（形态区分两级）
    g.fillStyle = st === 'done' ? col : (st === 'run' ? 'rgba(255,194,102,.9)' : 'rgba(255,194,102,.15)');
    if (i < 2) {   // 小脑：菱形
      g.save(); g.translate(52, y + 4); g.rotate(Math.PI / 4);
      g.fillRect(-8, -8, 16, 16); g.restore();
      g.strokeStyle = '#7ef0c0'; g.lineWidth = 2;
      g.save(); g.translate(52, y + 4); g.rotate(Math.PI / 4); g.strokeRect(-8, -8, 16, 16); g.restore();
    } else {       // 大脑：圆
      g.beginPath(); g.arc(52, y + 4, st === 'run' ? 13 : 11, 0, 7); g.fill();
      if (st === 'run') { g.strokeStyle = col; g.lineWidth = 3; g.stroke(); }
    }
    g.fillStyle = 'rgba(178,222,246,.96)'; g.font = '500 26px "Microsoft YaHei",sans-serif';
    g.fillText(t, 82, y + 4);
    g.fillStyle = 'rgba(104,158,196,.85)'; g.font = '400 24px "Microsoft YaHei",sans-serif';
    g.fillText(s, 82, y + 34);
  });
  // 右：置信度 + 建议
  g.fillStyle = 'rgba(9,30,52,.85)'; rr(g, 470, 116, 508, 246, 10); g.fill();
  g.strokeStyle = 'rgba(90,200,250,.3)'; g.lineWidth = 1.6; g.stroke();
  g.fillStyle = 'rgba(120,200,240,.9)'; g.font = '400 24px "Microsoft YaHei",sans-serif';
  g.fillText('大脑综合置信度', 494, 150);
  g.fillStyle = 'rgba(150,240,255,.98)'; g.font = '600 54px "Bahnschrift",sans-serif';
  g.fillText('94.2', 494, 208); g.font = '400 24px "Bahnschrift",sans-serif'; g.fillText('%', 610, 205);
  // 置信条
  ['小脑数据充分性', '两级判断一致度', '外推风险'].forEach((n, i) => {
    const y = 246 + i * 40, v = [.93, .96, .18][i];
    g.fillStyle = 'rgba(110,160,200,.85)'; g.font = '400 24px "Microsoft YaHei",sans-serif';
    g.fillText(n, 494, y);
    g.fillStyle = 'rgba(50,100,140,.3)'; rr(g, 626, y - 8, 250, 12, 6); g.fill();
    g.fillStyle = i === 2 ? '#38e07d' : '#4cd0ff'; rr(g, 626, y - 8, 250 * v, 12, 6); g.fill();
    g.fillStyle = 'rgba(150,190,215,.8)'; g.font = '400 24px "Bahnschrift",sans-serif'; g.textAlign = 'right';
    g.fillText(Math.round(v * 100) + '%', 952, y); g.textAlign = 'left';
  });
  // 建议卡
  g.fillStyle = 'rgba(18,58,40,.9)'; rr(g, 470, 386, 508, 150, 10); g.fill();
  g.strokeStyle = 'rgba(70,220,150,.55)'; g.lineWidth = 1.8; g.stroke();
  g.fillStyle = 'rgba(110,240,175,.95)'; g.font = '600 24px "Microsoft YaHei",sans-serif';
  g.fillText('建议操作 · 待 setpoint 批准门', 494, 416);
  g.fillStyle = 'rgba(210,240,228,.96)'; g.font = '400 23px "Microsoft YaHei",sans-serif';
  g.fillText('将 R-201 回流量提高 2.4%，压低塔顶温', 494, 452);
  g.fillText('度偏差；预计转化率 +0.6%，能耗 −1.1%', 494, 484);
  g.fillStyle = 'rgba(120,180,170,.85)'; g.font = '400 24px "Microsoft YaHei",sans-serif';
  g.fillText('证据: 小脑×2 / 案例 #A-2207 / 模拟器复算', 494, 516);
  return c;
}

// ④ 塔剖面（温度/压力分布）
function panelColumn(seed) {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 576;
  const g = c.getContext('2d');
  panelChrome(g, 'T-101 温度剖面', 'COLUMN PROFILE', '正常', '#38e07d');
  // 塔身
  const cx = 250, top = 118, bot = 502, W = 96;
  g.fillStyle = 'rgba(30,60,88,.55)'; g.fillRect(cx - W / 2, top, W, bot - top);
  g.strokeStyle = 'rgba(110,200,245,.6)'; g.lineWidth = 2; g.strokeRect(cx - W / 2, top, W, bot - top);
  // 塔板
  g.strokeStyle = 'rgba(120,190,230,.28)'; g.lineWidth = 1;
  for (let i = 1; i < 16; i++) { const y = top + i * (bot - top) / 16; g.beginPath(); g.moveTo(cx - W / 2 + 3, y); g.lineTo(cx + W / 2 - 3, y); g.stroke(); }
  // 温度曲线
  const pts = [[0, .88], [.12, .82], [.24, .72], [.38, .58], [.5, .44], [.62, .33], [.74, .24], [.86, .16], [1, .08]];
  g.beginPath();
  pts.forEach(([u, v], i) => {
    const x = 420 + v * 480, y = top + u * (bot - top);
    i ? g.lineTo(x, y) : g.moveTo(x, y);
  });
  g.strokeStyle = '#ff9f43'; g.lineWidth = 4; g.lineJoin = 'round';
  g.shadowColor = '#ff9f43'; g.shadowBlur = 16; g.stroke(); g.shadowBlur = 0;
  // 曲线点 + 标注
  pts.forEach(([u, v], i) => {
    if (i % 2) return;
    const x = 420 + v * 480, y = top + u * (bot - top);
    g.fillStyle = '#ffd7a8'; g.beginPath(); g.arc(x, y, 5, 0, 7); g.fill();
    g.fillStyle = 'rgba(255,208,160,.9)'; g.font = '400 24px "Bahnschrift",sans-serif'; g.textAlign = 'left';
    g.fillText((42 + u * 118).toFixed(0) + '°C', x + 14, y + 6);
  });
  // 进料点
  const fy = top + .56 * (bot - top);
  g.fillStyle = '#4cd0ff'; g.beginPath(); g.moveTo(cx - W / 2 - 34, fy); g.lineTo(cx - W / 2 - 6, fy - 10); g.lineTo(cx - W / 2 - 6, fy + 10); g.closePath(); g.fill();
  g.fillStyle = 'rgba(140,220,255,.95)'; g.font = '500 24px "Microsoft YaHei",sans-serif'; g.textAlign = 'right';
  g.fillText('进料 218°C', cx - W / 2 - 42, fy + 7);
  // 顶部/底部数值
  g.textAlign = 'left';
  [['塔顶 68.2 °C', 150], ['塔底 142.6 °C', 476]].forEach(([t, y]) => {
    g.fillStyle = 'rgba(11,34,56,.9)'; rr(g, 420, y - 26, 300, 34, 6); g.fill();
    g.strokeStyle = 'rgba(90,190,240,.3)'; g.lineWidth = 1.2; g.stroke();
    g.fillStyle = 'rgba(170,225,248,.95)'; g.font = '500 24px "Microsoft YaHei",sans-serif';
    g.fillText(t, 436, y - 3);
  });
  // 右侧指标
  const stats = [['回流比', '2.84'], ['理论板数', '42'], ['压降', '18.6 kPa']];
  stats.forEach(([n, v], i) => {
    const y = 300 + i * 74;
    g.fillStyle = 'rgba(100,152,190,.85)'; g.font = '400 24px "Microsoft YaHei",sans-serif'; g.textAlign = 'left';
    g.fillText(n, 760, y);
    g.fillStyle = 'rgba(150,235,255,.96)'; g.font = '600 30px "Bahnschrift",sans-serif';
    g.fillText(v, 760, y + 34);
  });
  return c;
}

// ⑤ 知识检索 RAG
function panelRAG(seed) {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 576;
  const g = c.getContext('2d');
  panelChrome(g, '工艺知识检索', 'RAG RETRIEVAL', '已命中', '#4cd0ff');
  // 查询
  g.fillStyle = 'rgba(10,32,54,.9)'; rr(g, 48, 102, 928, 56, 10); g.fill();
  g.strokeStyle = 'rgba(90,200,250,.4)'; g.lineWidth = 1.6; g.stroke();
  g.fillStyle = '#4cd0ff'; g.font = '600 24px "Bahnschrift",sans-serif'; g.textAlign = 'left';
  g.fillText('Q', 70, 135);
  g.fillStyle = 'rgba(190,228,248,.95)'; g.font = '400 24px "Microsoft YaHei",sans-serif';
  g.fillText('R-201 反应温度波动 ±2.4°C 的可能原因与处置', 104, 136);
  // 文档卡
  const docs = [
    ['工艺操作规程 SOP-R201-04', '温度控制回路与夹套冷却水调节阀的联动逻辑 ……', 96],
    ['历史异常案例 #A-2207', '同类工况下由冷却水中断导致温升 3.1°C，处置耗时 42min', 91],
    ['设备维护手册 · 换热器', '夹套结垢会使传热系数下降 15~25%，建议每 18 月清洗', 84],
  ];
  docs.forEach(([title, snip, score], i) => {
    const y = 186 + i * 118;
    g.fillStyle = 'rgba(8,26,46,.9)'; rr(g, 48, y, 928, 100, 9); g.fill();
    g.strokeStyle = 'rgba(80,180,235,.26)'; g.lineWidth = 1.4; g.stroke();
    // 图标
    g.fillStyle = 'rgba(50,130,190,.28)'; rr(g, 66, y + 20, 52, 60, 6); g.fill();
    g.strokeStyle = 'rgba(110,210,255,.6)'; g.lineWidth = 2;
    g.strokeRect(76, y + 28, 32, 44);
    g.beginPath(); g.moveTo(82, y + 40); g.lineTo(102, y + 40); g.moveTo(82, y + 50); g.lineTo(102, y + 50); g.moveTo(82, y + 60); g.lineTo(96, y + 60); g.stroke();
    // 文本
    g.fillStyle = 'rgba(180,222,248,.97)'; g.font = '500 23px "Microsoft YaHei",sans-serif';
    g.fillText(title, 138, y + 36);
    g.fillStyle = 'rgba(112,164,200,.9)'; g.font = '400 24px "Microsoft YaHei",sans-serif';
    g.fillText(snip, 138, y + 72);
    // 相关度
    g.textAlign = 'right';
    g.fillStyle = 'rgba(90,150,190,.85)'; g.font = '400 17px "Microsoft YaHei",sans-serif'; g.fillText('相关度', 946, y + 30);
    g.fillStyle = '#4cd0ff'; g.font = '600 27px "Bahnschrift",sans-serif'; g.fillText(score + '%', 946, y + 60);
    g.fillStyle = 'rgba(50,110,150,.3)'; rr(g, 846, y + 72, 100, 7, 3.5); g.fill();
    g.fillStyle = '#4cd0ff'; rr(g, 846, y + 72, score, 7, 3.5); g.fill();
    g.textAlign = 'left';
  });
  // 页脚
  g.fillStyle = 'rgba(96,150,190,.8)'; g.font = '400 24px "Microsoft YaHei",sans-serif';
  g.fillText('命中 3 / 3,842 条   ·   检索耗时 0.42 s   ·   向量库 + 工艺文档图谱', 48, 546);
  return c;
}

// ⑥ 预测性告警
function panelAlerts(seed) {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 576;
  const g = c.getContext('2d');
  panelChrome(g, '预测性告警', 'ALERTS', '2 项关注', '#ffc266');
  const rows = [
    ['中', '#ffc266', 'P-2103A 进料泵', '轴承振动 4.2 mm/s 持续上升', '预计 26h 后越限', '置信 88%'],
    ['低', '#4cd0ff', 'E-1105 冷却器', '传热系数较基线下降 12%', '建议列入下月检修', '置信 76%'],
    ['—', '#38e07d', 'C-301 压缩机', '运行平稳，参数在包络内', '无异常', '—'],
  ];
  rows.forEach(([lvl, col, tag, msg, eta, conf], i) => {
    const y = 116 + i * 138;
    g.fillStyle = 'rgba(8,26,46,.9)'; rr(g, 48, y, 928, 118, 10); g.fill();
    g.strokeStyle = col + '55'; g.lineWidth = 1.6; g.stroke();
    // 左侧色条
    g.fillStyle = col; rr(g, 48, y, 7, 118, 3.5); g.fill();
    // 等级徽章
    g.fillStyle = col + '22'; rr(g, 76, y + 18, 74, 42, 8); g.fill();
    g.strokeStyle = col + '88'; g.lineWidth = 1.4; g.stroke();
    g.fillStyle = col; g.font = '600 24px "Microsoft YaHei",sans-serif'; g.textAlign = 'center';
    g.fillText(lvl === '—' ? '正常' : lvl, 113, y + 46);
    // 设备
    g.textAlign = 'left'; g.fillStyle = 'rgba(182,224,248,.98)'; g.font = '600 24px "Microsoft YaHei",sans-serif';
    g.fillText(tag, 176, y + 40);
    g.fillStyle = 'rgba(116,168,204,.92)'; g.font = '400 24px "Microsoft YaHei",sans-serif';
    g.fillText(msg, 176, y + 76);
    // 右侧
    g.textAlign = 'right';
    g.fillStyle = col; g.font = '500 24px "Microsoft YaHei",sans-serif';
    g.fillText(eta, 952, y + 42);
    g.fillStyle = 'rgba(110,160,196,.85)'; g.font = '400 24px "Bahnschrift",sans-serif';
    g.fillText(conf, 952, y + 74);
    g.textAlign = 'left';
  });
  // 页脚：模型信息
  g.fillStyle = 'rgba(96,150,190,.78)'; g.font = '400 24px "Microsoft YaHei",sans-serif';
  g.fillText('基于设备退化模型 + 历史故障库 1,204 例   ·   提前 48h 预警窗口', 48, 546);
  return c;
}

function paintPanel(canvas, kind, seed) {
  const g = canvas.getContext('2d');
  g.setTransform(1, 0, 0, 1, 0, 0);
  const W = canvas.width, H = canvas.height;
  // 统一按 860×484 的逻辑尺寸绘制，再整体缩放到画布实际像素
  const S = W / 1024;
  g.clearRect(0, 0, W, H);
  g.save(); g.scale(S, S);
  g.__k = kind; g.__seed = seed;
  const c = ({ 0: panelKPI, 1: panelTrend, 2: panelAgent, 3: panelColumn, 4: panelRAG, 5: panelAlerts })[kind](seed);
  g.drawImage(c, 0, 0);
  g.restore();
}

function createPanels() {
  const dock = document.getElementById('panelDock');
  const tgl = document.getElementById('panelToggle');
  if (tgl && dock) tgl.addEventListener('click', () => {
    dock.classList.toggle('hidden');
    tgl.textContent = dock.classList.contains('hidden') ? '◨ 数据面板' : '◧ 数据面板';
  });
  // 屏幕空间信息栏：六块面板各自绘制到固定 DOM 画布，不再作为 3D 平面
  const PANEL_KINDS = [0, 2, 5, 1, 3, 4];   // KPI、智能体诊断、趋势、告警、塔剖面、知识检索
  window.__panelCanvases = [];
  for (let i = 0; i < 7; i++) {
    const cv = document.getElementById('pc' + i);
    if (!cv) continue;
    paintPanel(cv, PANEL_KINDS[i], 3 + i * 7);
    window.__panelCanvases.push({ cv, kind: PANEL_KINDS[i], seed: 3 + i * 7, idx: i });
  }

  // ★ 按实际可用高度决定显示几块：面板宽 332、高宽比 484/860，加 9px 间距
  //   逐块累加，放不下就不再显示——比 CSS 断点可靠（断点不知道字体缩放和实际宽高）
  function fitPanels() {
    if (!dock) return;
    const dockTop = dock.getBoundingClientRect().top;
    const avail = innerHeight - dockTop - 16;          // 留 16px 下边距
    const dockW = dock.clientWidth || 332;
    const blkH = dockW * (484 / 860) + 9;
    // 窄屏（手机竖屏）最多两块，宽屏最多三块——面板是辅助信息，不该占满屏
    const cap = innerWidth < 700 ? 2 : 3;
    const fit = Math.min(cap, Math.max(1, Math.floor((avail + 9) / blkH)));
    for (const { cv, idx } of window.__panelCanvases) {
      cv.style.display = idx < fit ? 'block' : 'none';
    }
  }
  fitPanels();
  addEventListener('resize', fitPanels);

  // 每 8 秒刷新一块面板，制造"实时刷新"的感觉（数据是程序化的，但刷新节奏真实）
  let rot = 0;
  setInterval(() => {
    const it = window.__panelCanvases[rot % window.__panelCanvases.length];
    if (!it) return;
    it.seed += 13;
    it.cv.style.opacity = .35;
    setTimeout(() => { paintPanel(it.cv, it.kind, it.seed); it.cv.style.opacity = 1; }, 180);
    rot++;
  }, 8000);
}


/* ========== NEXT：真实工艺厂区与全端侧两级脑 ========== */
const NEXT = { mode: 'overview', selected: null, brainLost: false, time: 0, labels: [], flows: [], buildings: [], pickables: [], core: null, hub: null, robots: [], routes: [], robotHub: null };
const PALETTE = { ink: 0x162936, steel: 0xaebcc4, teal: 0x40c9c0, amber: 0xeab663, glass: 0x5a9eaa, green: 0x69d6a0, red: 0xe88467 };
const BM = {
  wall: new THREE.MeshStandardMaterial({ color: 0x83939b, metalness: .32, roughness: .7 }),
  wallLight: new THREE.MeshStandardMaterial({ color: 0xb7c2c5, metalness: .25, roughness: .65 }),
  dark: new THREE.MeshStandardMaterial({ color: 0x273b46, metalness: .5, roughness: .5 }),
  roof: new THREE.MeshStandardMaterial({ color: 0x586e79, metalness: .65, roughness: .44 }),
  glass: new THREE.MeshPhysicalMaterial({ color: 0x315768, metalness: .45, roughness: .18, transparent: true, opacity: .88, clearcoat: 1 }),
  glassLit: new THREE.MeshStandardMaterial({ color: 0x426e78, emissive: 0x87b4ac, emissiveIntensity: .3, metalness: .25, roughness: .26 }),
  amber: new THREE.MeshStandardMaterial({ color: 0xbc853d, metalness: .55, roughness: .4 }),
  green: new THREE.MeshStandardMaterial({ color: 0x4a7163, metalness: .3, roughness: .65 }),
  white: new THREE.MeshStandardMaterial({ color: 0xcbd3d4, metalness: .5, roughness: .42 }),
};
function bx(w,h,d,mat,x=0,y=0,z=0) { const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),mat); m.position.set(x,y,z); return m; }
function cy(r,h,mat,x=0,y=0,z=0,n=20) { const m=new THREE.Mesh(new THREE.CylinderGeometry(r,r,h,n),mat); m.position.set(x,y,z); return m; }
function line3(a,b,rad,mat) { const A=new THREE.Vector3(...a),B=new THREE.Vector3(...b),v=B.clone().sub(A); const m=new THREE.Mesh(new THREE.CylinderGeometry(rad,rad,v.length(),6),mat); m.position.copy(A).add(B).multiplyScalar(.5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),v.normalize()); return m; }
function roofSign(text,w=30,bg='#203640',fg='#d9efec') {
  const c=document.createElement('canvas');c.width=768;c.height=128;const x=c.getContext('2d');x.fillStyle=bg;x.fillRect(0,0,768,128);x.fillStyle=fg;x.font='600 48px "Microsoft YaHei"';x.textAlign='center';x.textBaseline='middle';x.fillText(text,384,66);
  const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;const m=new THREE.Mesh(new THREE.PlaneGeometry(w,w/6),new THREE.MeshBasicMaterial({map:t,side:DS}));return m;
}
function factoryBuilding({x,z,w,d,h,name,type='hall'}) {
  const g=new THREE.Group();g.position.set(x,0,z);
  g.add(bx(w+1,.6,d+1,BM.dark,0,.3,0));g.add(bx(w,h,d,BM.wall,0,h/2+.6,0));
  for(let xx=-w/2+.5;xx<=w/2;xx+=4){g.add(bx(.15,h+.2,.22,BM.wallLight,xx,h/2+.6,d/2+.12));g.add(bx(.15,h+.2,.22,BM.wallLight,xx,h/2+.6,-d/2-.12));}
  for(let zz=-d/2+.5;zz<=d/2;zz+=4)g.add(bx(.22,h+.2,.15,BM.wallLight,w/2+.12,h/2+.6,zz));
  g.add(bx(w+1,1,d+1,BM.roof,0,h+1.1,0));
  if(type==='hall'){
    for(let xx=-w/2+5;xx<w/2-2;xx+=8){g.add(bx(5,2.4,.18,BM.glassLit,xx,h-2,d/2+.14));g.add(bx(5,2.4,.18,BM.glassLit,xx,h-2,-d/2-.14));}
    for(let zz=-d/2+3;zz<d/2;zz+=6)g.add(bx(.18,2.4,4,BM.glass,w/2+.14,h-2,zz));
    g.add(bx(8,6,.24,BM.dark,-w*.22,3.6,d/2+.18));g.add(bx(11,.35,3,BM.roof,-w*.22,7,d/2+1.4));
    for(let i=0;i<3;i++){const xx=-w*.3+i*w*.3;g.add(cy(1.4,2.2,BM.dark,xx,h+2.6,0));g.add(cy(1.65,.25,BM.wallLight,xx,h+3.8,0));}
  } else {
    for(const yy of [h*.38,h*.72]){g.add(bx(w*.88,2.8,.2,BM.glassLit,0,yy,d/2+.14));g.add(bx(.2,2.8,d*.8,BM.glassLit,w/2+.14,yy,0));}
    for(let xx=-w*.4;xx<w*.42;xx+=3)g.add(bx(.18,h*.55,.55,BM.wallLight,xx,h*.54,d/2+.4));
    g.add(bx(w*.45,.4,4,BM.roof,-w*.18,4,d/2+2));for(let i=0;i<4;i++)g.add(bx(3,1.8,2,BM.dark,-w*.3+i*w*.2,h+2,0));
  }
  const sign=roofSign(name,Math.min(w*.64,36));sign.position.set(0,h*.62,d/2+.32);g.add(sign);
  g.userData.facility=name;g.traverse(o=>{if(o.isMesh)o.userData.facility=name;});NEXT.buildings.push(g);NEXT.pickables.push(g);scene.add(g);return g;
}
function createHeroEquipment(){
  // 原精细模型按真实台数阵列化：3 流化床、3 反应器、双塔、三级冷凝
  const beds=[],reactors=[];
  scene.traverse(o=>{if(o.isGroup&&Math.abs(o.scale.x-HERO)<.01){if(Math.abs(o.position.x+30)<.01)beds.push(o);if(Math.abs(o.position.x+4)<.01)reactors.push(o);}});
  const bed0=beds[0],reactor0=reactors[0];
  if(bed0){bed0.position.set(-88,0,-7);bed0.scale.setScalar(.92);for(const z of [-39,25]){const q=bed0.clone(true);q.position.set(-88,0,z);scene.add(q);}}
  if(reactor0){reactor0.position.set(-51,0,-7);reactor0.scale.setScalar(1.25);for(const z of [-39,25]){const q=reactor0.clone(true);q.position.set(-51,0,z);scene.add(q);}}
  // 三级冷凝：每台有独立支座、管口与检修空间，沿分离厂房外侧排布
  for(let i=0;i<3;i++){
    const x=45+i*13,z=-4,y=15+i*2;const h=makeHorizontalVessel(2.15,8.4,MAT.steel);h.position.set(x,y,z);h.rotation.y=Math.PI/2;scene.add(h);
    for(const dx of [-3,3]){scene.add(bx(1.1,y-1,3.5,BM.dark,x+dx,(y-1)/2,z));scene.add(bx(1.4,.4,4,BM.wallLight,x+dx,y-1,z));}
    scene.add(makePipe([[x-4,y,z],[x-6,y,z],[x-6,4,z],[x+4,4,z]],.32,i===1?MAT.orange:MAT.teal,1));
    const lb=roofSign(`E-30${i+1} · ${i+1}级冷凝`,12,'#35515c');lb.position.set(x,y+3,z+2.3);scene.add(lb);
  }
  // 设备身份铭牌与分区地坪
  const marks=[['FB-101 / 102 / 103 · 流化床×3',-88,45,7],['R-201 / 202 / 203 · 大型反应器×3',-51,45,7],['T-301 / T-302 · 双塔精馏',23,80,-2]];
  for(const [t,x,y,z] of marks){const lb=roofSign(t,27,'#29424b','#d5e5e2');lb.position.set(x,y,z);scene.add(lb);}
  for(const [x,z,w,d] of [[-70,-8,65,88],[18,-2,25,30],[58,-4,52,27]])scene.add(bx(w,.15,d,new THREE.MeshStandardMaterial({color:0x52656a,roughness:.9}),x,.28,z));
}function createIndustrialHall({x,z,w,d,h,name,roof='saw',color=0x8a9aa0}){
  if(!BM.wall.map){const c=document.createElement('canvas');c.width=128;c.height=128;const q=c.getContext('2d');q.fillStyle='#d2d5d2';q.fillRect(0,0,128,128);for(let x=0;x<128;x+=16){q.fillStyle=x%32?'#c3c9c8':'#e0e1dc';q.fillRect(x,0,2,128);}const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(8,3);t.colorSpace=THREE.SRGBColorSpace;BM.wall.map=t;BM.wall.needsUpdate=true;}
  const g=new THREE.Group();g.position.set(x,0,z);const wall=new THREE.MeshStandardMaterial({color,metalness:.38,roughness:.66});const trim=BM.wallLight;
  g.add(bx(w+2,.8,d+2,BM.dark,0,.4,0));g.add(bx(w,h,d,wall,0,h/2+.8,0));
  // 主立面分跨：立柱、窗带、门洞、防撞护脚形成尺度层级
  for(let xx=-w/2;xx<=w/2+.1;xx+=w/6){g.add(bx(.45,h+.5,.5,trim,xx,h/2+.8,d/2+.2));g.add(bx(.45,h+.5,.5,trim,xx,h/2+.8,-d/2-.2));}
  for(let zz=-d/2;zz<=d/2+.1;zz+=d/4){g.add(bx(.5,h+.5,.45,trim,w/2+.2,h/2+.8,zz));}
  for(let xx=-w*.36;xx<w*.4;xx+=w*.18){g.add(bx(w*.13,2.8,.2,BM.glassLit,xx,h*.67,d/2+.27));g.add(bx(w*.13,.16,.35,BM.dark,xx,h*.67,d/2+.4));}
  for(let i=0;i<3;i++){const xx=-w*.29+i*w*.29;g.add(bx(w*.16,h*.36,.24,BM.dark,xx,h*.18+.8,d/2+.27));g.add(bx(w*.17,.4,2.8,BM.roof,xx,h*.38+1,d/2+1.4));for(const s of [-1,1])g.add(bx(.4,1.2,.4,BM.amber,xx+s*w*.09,1.2,d/2+1.6));}
  if(roof==='saw'){
    // 锯齿天窗厂房：采光带朝向一致，轮廓与普通仓库拉开
    const bays=5,bw=w/bays;for(let i=0;i<bays;i++){const xx=-w/2+bw*(i+.5);const r=bx(bw+.2,.5,d+1,BM.roof,xx,h+1,0);g.add(r);g.add(bx(bw*.84,3,.2,BM.glassLit,xx,h+2.2,-d*.18));const slope=bx(bw*.92,.3,d*.82,BM.roof,xx,h+3,d*.08);slope.rotation.z=-.15;g.add(slope);}
  }else if(roof==='monitor'){
    g.add(bx(w+1,.8,d+1,BM.roof,0,h+1,0));g.add(bx(w*.7,4,d*.38,wall,0,h+3,0));
    for(const side of [-1,1])g.add(bx(w*.62,2,.18,BM.glassLit,0,h+3,side*d*.2));
    g.add(bx(w*.73,.5,d*.43,BM.roof,0,h+5.2,0));
  }else{
    g.add(bx(w+1,.7,d+1,BM.roof,0,h+1,0));for(let i=0;i<4;i++){const xx=-w*.32+i*w*.21;g.add(cy(1.5,2.2,BM.dark,xx,h+2.5,0));g.add(cy(1.8,.25,trim,xx,h+3.7,0));}
  }
  // 侧墙风管、室外梯、标识
  for(let i=0;i<3;i++){const z0=-d*.28+i*d*.28;g.add(bx(1.6,1.6,4,BM.dark,w/2+1,h*.6,z0));g.add(cy(.55,h*.55,BM.dark,w/2+1,h*.28,z0));}
  const sign=roofSign(name,Math.min(w*.62,34),'#243e47','#d9e8e4');sign.position.set(0,h*.84,d/2+.38);g.add(sign);
  g.userData.facility=name;g.traverse(o=>{if(o.isMesh)o.userData.facility=name;});NEXT.buildings.push(g);NEXT.pickables.push(g);scene.add(g);return g;
}
function createCampusNext(){
  createHeroEquipment();
  // 与主设备贴合的厂房：开放框架用于大型塔器，封闭厂房用于辅助和配套设施
  createIndustrialHall({x:-143,z:-8,w:42,d:82,h:22,name:'原料与催化剂准备厂房',roof:'saw',color:0x87999b});
  createIndustrialHall({x:96,z:-6,w:33,d:48,h:20,name:'分离与冷凝辅助厂房',roof:'monitor',color:0x94a2a5});
  factoryBuilding({x:-118,z:82,w:42,d:26,h:16,name:'中央控制与智能算力中心',type:'office'});
  factoryBuilding({x:-60,z:88,w:34,d:24,h:13,name:'质量分析与实验中心',type:'office'});
  createIndustrialHall({x:79,z:88,w:50,d:28,h:17,name:'公用工程与变配电厂房',roof:'flat',color:0x829297});
  createIndustrialHall({x:160,z:76,w:52,d:28,h:15,name:'成品仓储与智能装卸',roof:'monitor',color:0x89999d});
  createIndustrialHall({x:7,z:92,w:44,d:23,h:12,name:'机器人集成调度与机库',roof:'flat',color:0x6e858b});
  // 机库前五个泊位及自动充电桩
  for(let i=0;i<5;i++){const x=-9+i*8;scene.add(bx(6,.1,16,BM.dark,x,.5,111));scene.add(bx(.14,.12,16,BM.amber,x-3,.56,111));scene.add(bx(5,5,.4,BM.dark,x,3,104));scene.add(bx(3.8,.25,.2,new THREE.MeshBasicMaterial({color:0x7ccdc0}),x,5.4,104.3));scene.add(bx(.6,1.2,.6,BM.amber,x+2,1,108));}
  // 双塔与冷凝装置的开放框架、连桥及检修吊装梁
  const frame=new THREE.Group();
  for(const x of [6,38])for(const z of [-16,10])frame.add(bx(.65,78,.65,BM.dark,x,39,z));
  for(const y of [16,32,48,64,77]){frame.add(bx(33,.5,.5,BM.dark,22,y,-16));frame.add(bx(.5,.5,27,BM.dark,6,y,-3));frame.add(bx(.5,.5,27,BM.dark,38,y,-3));}
  for(const x of [6,38]){frame.add(line3([x,0,-16],[x,32,10],.2,BM.dark));frame.add(line3([x,32,-16],[x,64,10],.2,BM.dark));}
  frame.add(bx(33,.65,3,BM.dark,22,50,8));frame.add(bx(33,.15,.15,BM.amber,22,51.2,9.3));scene.add(frame);
  // 反应区开放护架：细柱、分层平台、斜撑，不遮挡三台流化床与三台反应器
  const openFrame=new THREE.Group();openFrame.position.set(-70,0,-8);
  for(const xx of [-34,34])for(const zz of [-45,45])openFrame.add(bx(.5,53,.5,BM.dark,xx,26.5,zz));
  for(const yy of [17,34,52]){openFrame.add(bx(69,.45,.45,BM.dark,0,yy,-45));openFrame.add(bx(.45,.45,91,BM.dark,-34,yy,0));}
  for(const xx of [-34,34]){openFrame.add(line3([xx,0,-45],[xx,26,0],.14,BM.dark));openFrame.add(line3([xx,26,0],[xx,52,45],.14,BM.dark));}scene.add(openFrame);
  // 厂际管线、管廊桥和可维护通道
  scene.add(makePipe([[-110,18,-51],[-110,18,-58],[35,18,-58],[35,18,-18]],.65,MAT.teal,2));
  scene.add(makePipe([[42,14,6],[60,14,6],[60,14,28],[124,14,28]],.55,MAT.orange,2));
  // 冷凝分级回流总管：接收三级冷凝支路，避免设备管口止于空地
  scene.add(makePipe([[37,4,-4],[37,4,-18],[77,4,-18],[77,14,-4]],.42,MAT.teal,1.2));
  scene.add(makePipe([[-112,10,35],[-112,10,58],[-60,10,58],[-60,10,76]],.35,BM.dark,1.5));
  // 综合管廊的补充横向跨接，形成园区网络而不是孤立线路
  for(const z of [-28,5,65]){scene.add(makePipe([[-142,8,z],[-118,8,z],[-118,8,35],[-52,8,35]],.38,MAT.steelD,1.2));}
  // S4 草坪：不规则多边形色块 + 浅色步道，破掉贴纸感
  const lawnRnd=seededRandom(613);
  const lawnMat=new THREE.MeshStandardMaterial({color:0x44634f,roughness:1,emissiveIntensity:0});
  const walkMat=new THREE.MeshStandardMaterial({color:0x939a8c,roughness:1,emissiveIntensity:0});
  for(const [x,z,w,d,walk] of [[-186,-5,30,45,1],[176,-6,30,30,0],[-8,66,50,10,1],[20,66,32,12,0]]){
    const hw=w/2,hd=d/2,sh=new THREE.Shape();
    [[x-hw,z-hd],[x,z-hd],[x+hw,z-hd],[x+hw,z],[x+hw,z+hd],[x,z+hd],[x-hw,z+hd],[x-hw,z]].forEach(([px,pz],i)=>{
      const jx=px+(lawnRnd()*2-1)*1.8,jz=pz+(lawnRnd()*2-1)*1.8;
      if(i===0)sh.moveTo(jx,-jz);else sh.lineTo(jx,-jz);
    });
    sh.closePath();
    const lm=new THREE.Mesh(new THREE.ShapeGeometry(sh),lawnMat);lm.rotation.x=-Math.PI/2;lm.position.y=.32;scene.add(lm);
    if(walk)scene.add(bx(w*.7,.06,2,walkMat,x+(lawnRnd()*6-3),.36,z+(lawnRnd()*4-2)));
  }
  factoryBuilding({x:-202,z:24,w:18,d:10,h:7,name:'厂区综合门禁',type:'office'});
  // 水处理设施：澄清池补周边堰 / 中心配水井 / 旋转刮泥桥（M6）
  const clrEnv=scene.userData.env||(scene.userData.env={});clrEnv.clarifiers=clrEnv.clarifiers||[];
  const weirMat=new THREE.MeshStandardMaterial({color:0xa8aca6,roughness:.9,side:DS,emissiveIntensity:0});
  [[190,-16,.1],[210,-16,-.13],[190,4,.11],[210,4,-.09]].forEach(([x,z,sp])=>{
    scene.add(cy(8,1.6,BM.dark,x,.8,z,40));
    scene.add(cy(7.3,.12,new THREE.MeshStandardMaterial({color:0x4f8f98,metalness:.2,roughness:.25,emissiveIntensity:0}),x,1.7,z,40));
    const weir=new THREE.Mesh(new THREE.CylinderGeometry(7.75,7.75,.9,40,1,true),weirMat);weir.position.set(x,1.9,z);scene.add(weir);
    scene.add(cy(1.3,2.6,BM.wallLight,x,2.1,z,16));
    scene.add(cy(.5,2,BM.dark,x,1.5,z));
    const br=new THREE.Group();br.position.set(x,2.45,z);
    br.add(bx(15,.3,.7,BM.wallLight,0,0,0));
    br.add(bx(15,.06,.06,BM.wallLight,0,.8,-.36));br.add(bx(15,.06,.06,BM.wallLight,0,.8,.36));
    for(let k=0;k<6;k++){br.add(bx(.06,.85,.06,BM.dark,-7.2+2.9*k,.42,-.36));br.add(bx(.06,.85,.06,BM.dark,-7.2+2.9*k,.42,.36));}
    scene.add(br);clrEnv.clarifiers.push({b:br,sp});
  });
  createIndustrialHall({x:190,z:39,w:28,d:15,h:8,name:'消防与应急保障',roof:'flat',color:0x8d9695});
  scene.add(bx(30,.25,17,new THREE.MeshStandardMaterial({color:0x386c77,metalness:.3,roughness:.2}),169,.4,-33));
  for(let x=-215;x<220;x+=18){scene.add(bx(7,.04,3.5,BM.dark,x,.34,122));scene.add(bx(.16,.05,3.5,BM.white,x-3.5,.38,122));}
  for(let i=0;i<4;i++){const x=142+i*11;scene.add(bx(9,1.2,3,BM.dark,x,1.2,101));scene.add(bx(8,.4,4,BM.roof,x,5,94));}
  createLandscape();
}
function createLandscape(){
  // M7 行道树：三种冠形 + 尺寸/色相/位置抖动，打破等距矩阵感
  const trunk=new THREE.MeshStandardMaterial({color:0x4d4439,roughness:1,emissiveIntensity:0});
  const crownMat=new THREE.MeshStandardMaterial({color:0xffffff,roughness:1,emissiveIntensity:0});
  const pts=[];for(let x=-220;x<220;x+=15)pts.push([x,129]);for(let z=-95;z<115;z+=16)pts.push([-232,z]);
  const rnd=seededRandom(417),d=new THREE.Object3D(),col=new THREE.Color();
  const N=pts.length,kind=[],kc=[0,0,0];
  for(let i=0;i<N;i++){const k=i%3;kind.push(k);kc[k]++;}
  const trunks=new THREE.InstancedMesh(new THREE.CylinderGeometry(.3,.45,4,7),trunk,N);
  const geos=[new THREE.IcosahedronGeometry(2.8,1),new THREE.ConeGeometry(2.2,6,7),new THREE.IcosahedronGeometry(2.2,1)];
  const crowns=geos.map((g2,k)=>new THREE.InstancedMesh(g2,crownMat,kc[k]));
  const ci=[0,0,0];let n=0;
  for(const [x,z] of pts){
    const px=x+(rnd()*6-3),pz=z+(rnd()*6-3),k=kind[n],s=.85+rnd()*.4;
    d.position.set(px,2,pz);d.rotation.set(0,0,0);d.scale.set(1,s,1);d.updateMatrix();trunks.setMatrixAt(n,d.matrix);
    if(k===0){d.position.set(px,4.6+rnd()*1.2,pz);d.scale.set(s*(.85+rnd()*.3),s*(.6+rnd()*.2),s*(.85+rnd()*.3));}
    else if(k===1){d.position.set(px,5+rnd()*.8,pz);d.scale.set(s*(.8+rnd()*.3),s*(.85+rnd()*.3),s*(.8+rnd()*.3));}
    else{d.position.set(px,6.2+rnd()*1.2,pz);d.scale.set(s*(.7+rnd()*.25),s*(1.6+rnd()*.5),s*(.7+rnd()*.25));}
    d.rotation.set(0,rnd()*6.28,0);d.updateMatrix();crowns[k].setMatrixAt(ci[k],d.matrix);
    col.setHSL(.33+rnd()*.12,.25+rnd()*.17,.22+rnd()*.13);crowns[k].setColorAt(ci[k],col);ci[k]++;n++;
  }
  trunks.instanceMatrix.needsUpdate=true;trunks.computeBoundingSphere();
  for(const c of crowns){c.instanceMatrix.needsUpdate=true;c.computeBoundingSphere();if(c.instanceColor)c.instanceColor.needsUpdate=true;}
  // S4 低矮灌丛：不规则撒在厂房边缘与草坪边界
  const shrubs=new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1.2,0),crownMat,40);
  const anchors=[[-143,-8,42,82],[96,-6,33,48],[-118,82,42,26],[-60,88,34,24],[79,88,50,28],[160,76,52,28],[7,92,44,23],[-186,-5,30,45],[176,-6,30,30],[-8,66,50,10],[20,66,32,12]];
  for(let i=0;i<40;i++){
    const a=anchors[Math.floor(rnd()*anchors.length)],side=Math.floor(rnd()*4),off=2.5+rnd()*3.5;
    let sxp,szp;
    if(side===0){sxp=a[0]-a[2]/2+rnd()*a[2];szp=a[1]-a[3]/2-off;}
    else if(side===1){sxp=a[0]-a[2]/2+rnd()*a[2];szp=a[1]+a[3]/2+off;}
    else if(side===2){sxp=a[0]-a[2]/2-off;szp=a[1]-a[3]/2+rnd()*a[3];}
    else{sxp=a[0]+a[2]/2+off;szp=a[1]-a[3]/2+rnd()*a[3];}
    const ss=.5+rnd()*.7;
    d.position.set(sxp,.4+ss*.55,szp);d.rotation.set(0,rnd()*6.28,0);
    d.scale.set(ss*(.8+rnd()*.5),ss,ss*(.8+rnd()*.5));d.updateMatrix();
    shrubs.setMatrixAt(i,d.matrix);
    col.setHSL(.3+rnd()*.12,.25+rnd()*.15,.18+rnd()*.1);shrubs.setColorAt(i,col);
  }
  shrubs.instanceMatrix.needsUpdate=true;shrubs.computeBoundingSphere();
  if(shrubs.instanceColor)shrubs.instanceColor.needsUpdate=true;
  scene.add(trunks);for(const c of crowns)scene.add(c);scene.add(shrubs);
}
function holoText(text,sub,color='#8ee8df',w=360,opts={}){
  const c=document.createElement('canvas');c.width=512;c.height=144;const x=c.getContext('2d');x.clearRect(0,0,512,144);x.fillStyle=opts.bg||'rgba(9,27,35,.88)';x.beginPath();x.roundRect(12,10,488,120,12);x.fill();x.strokeStyle=color;x.lineWidth=opts.stroke||2;x.stroke();x.fillStyle='#e6f5f2';x.font='600 36px "Microsoft YaHei"';x.textAlign='center';x.fillText(text,256,60);x.fillStyle=color;x.font='400 22px Bahnschrift';x.fillText(sub,256,101);
  const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;const s=new THREE.Sprite(new THREE.SpriteMaterial({map:t,transparent:true,depthTest:false,depthWrite:false}));s.scale.set(18,5.1,1);s.renderOrder=30;return s;
}
function createBrainHub(){
  const base=new THREE.Group();base.position.set(-118,17,82);base.add(cy(10,.7,BM.dark,0,0,0,48));
  const ring=new THREE.Mesh(new THREE.TorusGeometry(9,.16,6,64),new THREE.MeshBasicMaterial({color:PALETTE.amber,transparent:true,opacity:.65,depthWrite:false}));ring.rotation.x=Math.PI/2;ring.position.y=.6;base.add(ring);
  for(let i=0;i<12;i++){const a=i/12*Math.PI*2;base.add(bx(.45,2.5,.45,BM.amber,Math.cos(a)*8,1.5,Math.sin(a)*8));}scene.add(base);NEXT.hub=base;
  const core=new THREE.Group();core.position.set(-118,42,82);
  const orb=new THREE.Mesh(new THREE.IcosahedronGeometry(5.2,3),new THREE.MeshPhysicalMaterial({color:0x66b7b4,emissive:0x276e73,emissiveIntensity:.5,metalness:.15,roughness:.22,transparent:true,opacity:.72,clearcoat:1,depthWrite:false}));core.add(orb);
  const wire=new THREE.Mesh(new THREE.IcosahedronGeometry(7.3,2),new THREE.MeshBasicMaterial({color:PALETTE.amber,wireframe:true,transparent:true,opacity:.36,depthWrite:false}));core.add(wire);
  const orbit=new THREE.Mesh(new THREE.TorusGeometry(10,.09,5,80),new THREE.MeshBasicMaterial({color:PALETTE.amber,transparent:true,opacity:.55,depthWrite:false}));orbit.rotation.x=1.05;core.add(orbit);
  const orbit2=orbit.clone();orbit2.scale.setScalar(1.18);orbit2.rotation.set(.4,.9,0);core.add(orbit2);
  const label=holoText('中枢大脑','PLANT INTELLIGENCE · ON-PREMISE','#eac77e');label.position.set(0,14,0);core.add(label);
  scene.add(core);NEXT.core={g:core,orb,wire,orbit,orbit2};NEXT.pickables.push(core);core.userData.facility='中枢大脑';
}
const UNIT_DEFS=[
 {name:'流化床小脑',tag:'FB-101/102/103 · LOCAL',x:-88,y:45,z:7,color:0x63dbc0,focus:'流化床',desc:'三台流化床分组监测 · 床层压降、转化率软测量与飞温预警'},
 {name:'反应器小脑',tag:'R-201/202/203 · LOCAL',x:-51,y:41,z:7,color:0x63dbc0,focus:'反应器',desc:'三台大型反应器 · 异常检测与操作窗口建议'},
 {name:'精馏塔小脑',tag:'T-301/302 · LOCAL',x:26,y:58,z:-2,color:0x63dbc0,focus:'精馏塔',desc:'双塔组成软测量 · 液泛预警 · 回流比优化'},
 {name:'冷凝器小脑',tag:'E-301/302/303 · LOCAL',x:58,y:27,z:-4,color:0x63dbc0,focus:'冷凝器',desc:'三级冷凝传热效率跟踪 · 污垢趋势与清洗时机'},
 {name:'公用工程小脑',tag:'UTILITY · PLANT',x:85,y:26,z:88,color:0x83bddd,focus:'公用工程厂房',desc:'蒸汽、循环水与仪空气供需预测及调优'},
 {name:'安全报警小脑',tag:'SIS · INDEPENDENT',x:-96,y:27,z:83,color:0xe7a16f,focus:'安全与报警',desc:'报警泛滥抑制与初筛 · 仅初筛不作处置'},
 {name:'质量小脑',tag:'QUALITY · PLANT',x:-59,y:22,z:88,color:0x83bddd,focus:'质量分析中心',desc:'质量预测 · 化验与工况对齐 · 归因初筛'},
];
function createUnitNodes(){
  for(const u of UNIT_DEFS){
    const g=new THREE.Group();g.position.set(u.x,u.y,u.z);
    const cage=new THREE.Mesh(new THREE.OctahedronGeometry(1.5,0),new THREE.MeshBasicMaterial({color:u.color,wireframe:true,transparent:true,opacity:.8,depthWrite:false}));
    const core=new THREE.Mesh(new THREE.OctahedronGeometry(.55,0),new THREE.MeshBasicMaterial({color:u.color}));g.add(cage,core);
    const ring=new THREE.Mesh(new THREE.TorusGeometry(2.1,.045,5,40),new THREE.MeshBasicMaterial({color:u.color,transparent:true,opacity:.5,depthWrite:false}));ring.rotation.x=1.2;g.add(ring);
    const status=new THREE.Mesh(new THREE.SphereGeometry(.14,8,6),new THREE.MeshBasicMaterial({color:PALETTE.green}));status.position.set(1.8,0,0);g.add(status);
    const label=holoText(u.name,u.tag,u===UNIT_DEFS[5]?'#e7a16f':'#91dcd5');label.scale.set(13.5,3.8,1);label.position.set(0,5.5,0);g.add(label);g.add(cy(.16,3,BM.dark,0,-2.4,0,8));
    const labelLocal=holoText(u.name,'LOCAL · 仅监测报警','#e7b06a');labelLocal.scale.set(13.5,3.8,1);labelLocal.position.set(0,5.5,0);labelLocal.visible=false;g.add(labelLocal);
    g.userData.unit=u;g.userData.facility=u.focus;g.traverse(o=>{o.userData.unit=u;});scene.add(g);NEXT.pickables.push(g);
    const a=new THREE.Vector3(u.x,u.y+1,u.z),b=new THREE.Vector3(-118,42,82);const mid=a.clone().lerp(b,.5);mid.y=Math.max(a.y,b.y)+18;
    const curve=new THREE.QuadraticBezierCurve3(a,mid,b);const mat=new THREE.MeshBasicMaterial({color:u.color,transparent:true,opacity:.34,blending:THREE.AdditiveBlending,depthWrite:false});
    const tube=new THREE.Mesh(new THREE.TubeGeometry(curve,48,.045,4,false),mat);scene.add(tube);
    const N=12,geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.BufferAttribute(new Float32Array(N*3),3).setUsage(THREE.DynamicDrawUsage));const pts=new THREE.Points(geo,new THREE.PointsMaterial({map:DOT_TEX,color:u.color,size:1.25,transparent:true,opacity:.95,blending:THREE.AdditiveBlending,depthWrite:false}));pts.frustumCulled=false;scene.add(pts);
    NEXT.flows.push({g,cage,core,ring,status,label,labelLocal,tube,pts,curve,u,phase:Math.random()*6.28});
  }
}
function createProcessRoute(){
  const points=[[-110,0,-55],[-88,0,-48],[-51,0,-48],[25,0,-18],[48,0,6],[69,0,28]];
  const path=new THREE.CurvePath();for(let i=0;i<points.length-1;i++)path.add(new THREE.LineCurve3(new THREE.Vector3(...points[i]),new THREE.Vector3(...points[i+1])));
  const tube=new THREE.Mesh(new THREE.TubeGeometry(path,90,.12,5,false),new THREE.MeshBasicMaterial({color:0x5cbcb7,transparent:true,opacity:.42,depthWrite:false}));scene.add(tube);
  for(let i=0;i<points.length-1;i++){const a=points[i],b=points[i+1];const m=new THREE.Mesh(new THREE.ConeGeometry(.6,1.6,3),new THREE.MeshBasicMaterial({color:0x72d1c6,transparent:true,opacity:.65}));m.position.set((a[0]+b[0])/2,.55,(a[2]+b[2])/2);m.rotation.z=-Math.PI/2;m.rotation.y=-Math.atan2(b[2]-a[2],b[0]-a[0]);scene.add(m);}
}
function createZoneLabels(){
  // 机器人枢纽已有专属标签，分区标签里删掉重复条目；智能算力中心下移错开「中枢大脑」标签
  const defs=[['反应与流化单元','3 FLUIDIZED BEDS / 3 REACTORS',-70,63,-34],['分离与冷凝单元','2 COLUMNS / 3 CONDENSERS',40,88,-4],['智能算力中心','ON-PREMISE AI',-97,22,101],['质量分析中心','QUALITY',-61,25,88],['公用工程','UTILITIES',81,29,88],['仓储与装卸','LOGISTICS',160,27,76],['水系统与应急保障','WATER / SAFETY',189,17,2]];
  for(const [a,b,x,y,z] of defs){const s=holoText(a,b,'#9dbebf');s.scale.set(14,3.9,1);s.position.set(x,y,z);s.material.opacity=.82;scene.add(s);NEXT.labels.push(s);}
}
function createRobot(type,color=0xd5a452){
  const g=new THREE.Group();const bodyMat=new THREE.MeshStandardMaterial({color,metalness:.65,roughness:.35});const rubber=new THREE.MeshStandardMaterial({color:0x15252c,roughness:.9});
  if(type==='amr'||type==='warehouse'){
    g.add(bx(4.8,1.2,3.2,BM.dark,0,1.05,0));g.add(bx(4.2,.35,2.8,bodyMat,0,1.8,0));
    if(type==='warehouse'){g.add(bx(3.2,2.2,2.4,BM.wallLight,0,3,0));for(const x of [-1.3,1.3])g.add(bx(.18,3,.18,BM.dark,x,3.4,1.1));}
    else {g.add(bx(2.4,.5,2,BM.wallLight,0,2.25,0));g.add(cy(.35,.25,new THREE.MeshBasicMaterial({color:0x66d5c3}),0,2.65,0));}
    for(const x of [-1.6,1.6])for(const z of [-1.6,1.6]){const w=cy(.55,.35,rubber,x,.65,z,12);w.rotation.x=Math.PI/2;g.add(w);}
  }else if(type==='quadruped'){
    g.add(bx(3.2,1.25,1.45,bodyMat,0,2,0));g.add(bx(.85,.8,1.1,BM.dark,1.85,2.15,0));
    const eye=bx(.12,.22,.7,new THREE.MeshBasicMaterial({color:0x73d8cd}),2.3,2.25,0);g.add(eye);
    for(const x of [-1.15,1.15])for(const z of [-.65,.65]){g.add(line3([x,1.8,z],[x+.35,.85,z*1.45],.16,BM.dark));g.add(line3([x+.35,.85,z*1.45],[x-.05,.18,z*1.55],.13,bodyMat));g.add(bx(.55,.2,.4,rubber,x-.05,.12,z*1.55));}
  }else{
    g.add(bx(2.6,.8,2.2,BM.dark,0,.65,0));g.add(cy(.85,1.4,bodyMat,0,1.8,0));
    for(const z of [-1.15,1.15])g.add(bx(2.8,.65,.4,rubber,0,.55,z));
    const arm=new THREE.Group();arm.position.set(0,2.4,0);arm.add(line3([0,0,0],[0,2.5,0],.24,bodyMat));arm.add(line3([0,2.5,0],[1.5,3.4,0],.2,bodyMat));arm.add(line3([1.5,3.4,0],[2.2,2.8,0],.15,BM.dark));g.add(arm);g.userData.arm=arm;
  }
  const beacon=cy(.16,.3,new THREE.MeshBasicMaterial({color:0x66d5c3}),0,type==='quadruped'?3:3.3,0);g.add(beacon);g.userData.type=type;g.userData.beacon=beacon;return g;
}
function createRobotFleet(){
  const specs=[
    {type:'quadruped',name:'巡检机器人 R-01',route:[[-25,35],[-75,35],[-110,25],[-75,15],[-25,35]],speed:.025,phase:0},
    {type:'amr',name:'转运 AMR T-02',route:[[7,114],[7,65],[7,36],[105,36],[145,60],[145,95],[7,114]],speed:.018,phase:.28},
    {type:'warehouse',name:'仓储机器人 W-03',route:[[150,97],[185,97],[185,110],[150,110],[150,97]],speed:.024,phase:.5},
    {type:'maintenance',name:'检维修机器人 M-04',route:[[-4,114],[-4,90],[-35,60],[-35,45],[-4,90],[-4,114]],speed:.016,phase:.12},
    {type:'special',name:'特种作业机器人 S-05',route:[[15,112],[15,70],[42,38],[75,30],[42,38],[15,70],[15,112]],speed:.014,phase:.65},
  ];
  for(const s of specs){const g=createRobot(s.type);scene.add(g);g.userData.facility=s.name;NEXT.pickables.push(g);
    const pts=s.route.map(p=>new THREE.Vector3(p[0],.46,p[1]));const curve=new THREE.CatmullRomCurve3(pts,true,'catmullrom',.08);
    const line=new THREE.Mesh(new THREE.TubeGeometry(curve,100,.065,4,true),new THREE.MeshBasicMaterial({color:s.type==='special'?0xe8b16e:0x54d6bf,transparent:true,opacity:.58,depthWrite:false}));line.visible=false;scene.add(line);
    NEXT.robots.push({...s,g,curve,line,t:s.phase});NEXT.routes.push(line);
  }
  // 机器人调度数字孪生：机库上方的任务、机队、充电和作业许可状态
  const hub=new THREE.Group();hub.position.set(7,22,92);
  const disk=cy(7,.18,new THREE.MeshBasicMaterial({color:0x4baca5,transparent:true,opacity:.16,depthWrite:false}),0,0,0,48);hub.add(disk);
  for(let i=0;i<5;i++){const a=i/5*Math.PI*2;const n=bx(.8,.8,.8,new THREE.MeshBasicMaterial({color:0x75d4c5}),Math.cos(a)*5,1.2,Math.sin(a)*5);hub.add(n);}
  const label=holoText('机器人集成数字孪生调度','FLEET · TASK · PERMIT · CHARGE','#88d9cb');label.position.set(0,8,0);label.scale.set(11,3.1,1);hub.add(label);scene.add(hub);NEXT.robotHub=hub;
}
function setMode(mode){
  NEXT.mode=mode;NEXT.brainLost=mode==='local';
  if(mode==='robots'){NEXT.robots.forEach(r=>{r.t=r.phase;});moveCamera(VIEWS.robots.p,VIEWS.robots.t);document.getElementById('robotBoard').classList.add('show');}else {document.getElementById('robotBoard').classList.remove('show');if(mode==='brain')moveCamera(VIEWS.brain.p,VIEWS.brain.t);if(mode==='overview')moveCamera(VIEWS.overview.p,VIEWS.overview.t);if(mode==='local')moveCamera(VIEWS.local.p,VIEWS.local.t);}
  document.getElementById('panelDock').classList.toggle('suppressed',mode==='robots'||mode==='brain');
  document.querySelectorAll('[data-mode]').forEach(b=>b.classList.toggle('active',b.dataset.mode===mode));
  const title=document.getElementById('modeTitle'),desc=document.getElementById('modeDesc');
  const text={overview:['全厂运行总览','三台流化床、三台反应器、双塔与三级冷凝构成主工艺；厂房、机器人与配套设施统一建模。'],brain:['两级脑协同','设备级与厂房级小脑就地分析，跨环节任务上报中枢大脑。'],robots:['机器人集成调度','巡检、转运、特种作业、检维修与仓储机器人统一编排；路线、任务和作业许可同步呈现。'],local:['断脑自治演示','模拟大脑通信中断：小脑保留监测与报警，停止所有控制动作。']}[mode];
  title.textContent=text[0];desc.textContent=text[1];
  for(const f of NEXT.flows){f.tube.visible=mode==='brain'||mode==='local';f.pts.visible=mode==='brain';f.g.visible=mode!=='overview'||f.u.focus===NEXT.selected;f.status.material.color.setHex(mode==='local'?PALETTE.amber:PALETTE.green);}
  if(NEXT.core){NEXT.core.g.visible=mode!=='local';NEXT.core.g.scale.setScalar(mode==='brain'?1.15:1);}
  for(const s of NEXT.labels)s.visible=mode==='overview';for(const r of NEXT.robots){r.line.visible=mode==='robots';r.g.visible=true;}if(NEXT.robotHub)NEXT.robotHub.visible=mode==='robots';
  document.getElementById('localBadge').classList.toggle('show',mode==='local');
  updateInspector();
  if(typeof syncModeNarrative==='function')syncModeNarrative();
}
function updateInspector(){
  const box=document.getElementById('inspector');if(!NEXT.selected){box.classList.remove('show');return;}
  const u=UNIT_DEFS.find(v=>v.focus===NEXT.selected);document.getElementById('inspTitle').textContent=NEXT.selected;
  document.getElementById('inspBody').innerHTML=u?`<span class="tag">${u.tag}</span><p>${u.desc}</p><div class="state"><i></i>${NEXT.brainLost?'本地自治 · 仅监测与报警':'小脑在线 · 已接入脑间契约'}</div>`:`<p>该设施已纳入全厂数字孪生底座，运行数据在厂内治理并服务两级智能体。</p>`;
  box.classList.add('show');
}
const raycaster=new THREE.Raycaster(),pointer=new THREE.Vector2();let downAt=null;
function bindNextInteraction(){
  renderer.domElement.addEventListener('pointerdown',e=>downAt=[e.clientX,e.clientY]);
  renderer.domElement.addEventListener('pointerup',e=>{if(!downAt||Math.hypot(e.clientX-downAt[0],e.clientY-downAt[1])>5)return;pointer.set(e.clientX/innerWidth*2-1,-e.clientY/innerHeight*2+1);raycaster.setFromCamera(pointer,camera);const hits=raycaster.intersectObjects(NEXT.pickables,true);if(hits.length){let o=hits[0].object;while(o&&!o.userData.facility)o=o.parent;if(o){const f=o.userData.unit?o.userData.unit.focus:o.userData.facility;focusFacility(f);}}});
  document.querySelectorAll('[data-mode]').forEach(b=>b.addEventListener('click',()=>setMode(b.dataset.mode)));
  document.getElementById('homeBtn').addEventListener('click',homeView);
  document.getElementById('closeInspector').addEventListener('click',()=>{NEXT.selected=null;document.getElementById('inspector').classList.remove('show');});
  document.getElementById('panelDock').classList.add('collapsed');document.getElementById('panelToggle').textContent='运行数据';
  document.getElementById('panelToggle').addEventListener('click',()=>{const d=document.getElementById('panelDock');d.classList.toggle('collapsed');document.getElementById('panelToggle').textContent=d.classList.contains('collapsed')?'运行数据':'收起数据';});
}
const VIEWS={overview:{p:[238,188,280],t:[-3,24,0]},reaction:{p:[62,62,102],t:[-18,27,0]},brain:{p:[-15,87,184],t:[-74,32,57]},robots:{p:[-10,92,225],t:[30,4,40]},local:{p:[96,84,215],t:[-38,30,40]}};
let camAnim=null;
function moveCamera(p,t){camAnim={from:camera.position.clone(),to:new THREE.Vector3(...p),tf:controls.target.clone(),tt:new THREE.Vector3(...t),u:0,start:performance.now()};}
function homeView(){NEXT.selected=null;document.getElementById('inspector').classList.remove('show');moveCamera(VIEWS.overview.p,VIEWS.overview.t);document.getElementById('viewTitle').textContent='全厂总览 · 生产、厂房与智能协同';}
function focusFacility(name){NEXT.selected=name;const map={'流化床':[42,50,70], '反应器':[35,44,62], '精馏塔':[86,75,75], '冷凝器':[68,70,40], '公用工程厂房':[135,52,143], '质量分析中心':[-5,38,140], '安全与报警':[-57,43,130]};const p=map[name]||[120,85,150];moveCamera(p,[name==='流化床'?-30:name==='反应器'?-4:20,24,0]);document.getElementById('viewTitle').textContent=name+' · 单元巡检';setMode('brain');updateInspector();}
function updateNext(dt,t){
  NEXT.time=t;
  if(NEXT.core){NEXT.core.wire.rotation.y+=dt*.16;NEXT.core.orb.rotation.y-=dt*.1;NEXT.core.orbit.rotation.z+=dt*.16;NEXT.core.orbit2.rotation.z-=dt*.11;NEXT.core.g.position.y=42+Math.sin(t*.55)*.35;}
  for(const f of NEXT.flows){f.cage.rotation.y+=dt*.22;f.ring.rotation.z+=dt*.18;f.label.visible=(NEXT.mode==='brain'||NEXT.selected===f.u.focus)&&NEXT.mode!=='local';if(f.labelLocal)f.labelLocal.visible=NEXT.mode==='local';
    if(f.pts.visible){const a=f.pts.geometry.attributes.position.array;for(let i=0;i<12;i++){const u=(t*.09+i/12+f.phase*.05)%1;const q=f.curve.getPoint(u);a[i*3]=q.x;a[i*3+1]=q.y;a[i*3+2]=q.z;}f.pts.geometry.attributes.position.needsUpdate=true;}
  }
  for(const r of NEXT.robots){if(NEXT.mode!=='local')r.t=(r.t+dt*r.speed)%1;const p=r.curve.getPointAt(r.t),q=r.curve.getPointAt((r.t+.002)%1);r.g.position.copy(p);r.g.position.y=.35;r.g.lookAt(q.x,.35,q.z);r.g.rotateY(Math.PI/2);if(r.g.userData.arm)r.g.userData.arm.rotation.y=Math.sin(t*.7+r.phase)*.25;r.g.userData.beacon.material.color.setHex(NEXT.mode==='local'?0xe7ad61:0x66d5c3);if(r.arrows&&NEXT.mode==='robots'){for(let i=0;i<6;i++){const a=r.arrows[i],u=(r.t*4+i/6)%1;const p2=r.curve.getPointAt(u,ART._v2),q2=r.curve.getPointAt((u+.005)%1,ART._v3);a.position.copy(p2);a.position.y=.8;ART._v1.subVectors(q2,p2);if(ART._v1.lengthSq()>1e-6){ART._v1.normalize();a.quaternion.setFromUnitVectors(ART._up,ART._v1);}}}}
  if(NEXT.robotHub)NEXT.robotHub.rotation.y+=dt*.08;
  if(camAnim){camAnim.u=Math.min(1,(performance.now()-camAnim.start)/1500);const e=camAnim.u*camAnim.u*(3-2*camAnim.u);camera.position.lerpVectors(camAnim.from,camAnim.to,e);controls.target.lerpVectors(camAnim.tf,camAnim.tt,e);if(camAnim.u===1)camAnim=null;}artLightingUpdate(dt,t);artModesUpdate(dt,t);artEnvUpdate(dt,t);cabinUpdate(dt,t);holxUpdate(dt,t);robotV3Update(dt,t);brainLinkUpdate(dt,t);robotsXUpdate(dt,t);overviewFXUpdate(dt,t);detailUpdate(dt,t);robotTypesUpdate(dt,t);
}
function createNextUI(){
  document.getElementById('brand').querySelector('h1').textContent='化工生产基地 · 全流程数字孪生座舱';
  document.getElementById('brand').querySelector('.sub').innerHTML='<span class="dot-live"></span>FULL-PROCESS DIGITAL TWIN · 数据不出厂';
  document.getElementById('viewTitle').textContent='全厂总览 · 生产、厂房与智能协同';
  const bar=document.createElement('div');bar.id='modeBar';bar.innerHTML='<button data-mode="overview" class="active">全厂总览</button><button data-mode="brain">两级脑协同</button><button data-mode="robots">机器人调度</button><button data-mode="local">断脑自治</button><button id="homeBtn" title="回到总览">⌂</button>';document.body.appendChild(bar);
  const intro=document.createElement('div');intro.id='story';intro.innerHTML='<div class="eyebrow">OPERATIONS INTELLIGENCE</div><h2 id="modeTitle">全厂运行总览</h2><p id="modeDesc">设备、厂房与配套设施统一建模；点击装置可进入单元巡检。</p>';document.body.appendChild(intro);
  const insp=document.createElement('aside');insp.id='inspector';insp.innerHTML='<button id="closeInspector">×</button><div class="eyebrow">UNIT INSPECTION</div><h3 id="inspTitle"></h3><div id="inspBody"></div>';document.body.appendChild(insp);
  const rb=document.createElement('div');rb.id='robotBoard';rb.innerHTML='<div class="rbSummary"><b>05</b><span>作业机器人</span><b>03</b><span>跨区域任务</span><b>02</b><span>授权作业票</span></div>'+ '<div class="rbHead"><span>机器人集成数字孪生调度</span><b>5 / 5 在线</b></div><div class="rbGrid"><div><i class="cyan"></i><b>R-01</b><span>四足巡检</span><em>反应单元 · 巡检中</em></div><div><i></i><b>T-02</b><span>厂内转运</span><em>备件配送 · 途中</em></div><div><i></i><b>W-03</b><span>仓储管理</span><em>成品库 · 盘点中</em></div><div><i class="amber"></i><b>M-04</b><span>检维修</span><em>工单已授权 · 前往机位</em></div><div><i class="amber"></i><b>S-05</b><span>特种作业</span><em>电子围栏 · 准入有效</em></div></div><div class="rbFoot"><span>调度平台</span><b>任务编排 / 交通管制 / 充电管理 / 作业许可</b><em>独立急停 · 断链停车 · 人工接管</em></div>';document.body.appendChild(rb);
  const badge=document.createElement('div');badge.id='localBadge';badge.textContent='LOCAL AUTONOMY · 只监测 / 只报警 / 不动作';document.body.appendChild(badge);
  const st=document.createElement('style');st.textContent=`
   #modeBar{position:fixed;left:50%;transform:translateX(-50%);bottom:24px;display:flex;gap:3px;padding:4px;background:rgba(9,25,34,.85);border:1px solid rgba(142,190,194,.25);border-radius:8px;z-index:12;backdrop-filter:blur(16px)}
   #modeBar button{pointer-events:auto;border:0;background:transparent;color:#8ca8b0;font:500 12px 'Microsoft YaHei';padding:9px 17px;border-radius:5px;cursor:pointer;white-space:nowrap}
   #modeBar button.active{background:#dce8e4;color:#17363c;box-shadow:0 2px 10px #0003}#homeBtn{border-left:1px solid #6b8b9144!important;font-size:18px!important;padding:5px 13px!important}
   #story{position:fixed;left:26px;top:118px;width:285px;color:#e6efec;z-index:6;text-shadow:0 2px 8px #10252b;background:rgba(12,30,38,.84);backdrop-filter:blur(12px);padding:13px 16px;border-left:2px solid #d8b879;border-radius:2px;box-shadow:inset 0 0 0 1px rgba(142,190,194,.28)}
   #story .eyebrow,#inspector .eyebrow{font:500 10px Bahnschrift;letter-spacing:2.4px;color:#ecd29a;margin-bottom:8px}
   #story h2{font-size:23px;font-weight:500;letter-spacing:1px;margin:0 0 8px}#story p{font-size:12px;line-height:1.8;color:#d4e2e0;margin:0;max-width:270px}
   #inspector{position:fixed;left:26px;top:250px;width:275px;padding:18px 20px;background:rgba(12,30,38,.91);border:1px solid #78aaa64d;border-radius:8px;z-index:10;color:#e2efec;backdrop-filter:blur(16px);opacity:0;transform:translateX(-15px);pointer-events:none;transition:.25s}
   #inspector.show{opacity:1;transform:none;pointer-events:auto}#inspector h3{font-size:18px;margin:0 0 12px}#inspector p{font-size:12px;line-height:1.8;color:#adc5c5}.tag{font:10px Bahnschrift;color:#d5b675;letter-spacing:1px}.state{font-size:11px;border-top:1px solid #ffffff1c;padding-top:12px;margin-top:12px}.state i{display:inline-block;width:6px;height:6px;background:#6cd5a1;border-radius:50%;margin-right:7px}
   #closeInspector{position:absolute;right:8px;top:5px;border:0;background:none;color:#9db2b5;font-size:22px;cursor:pointer}
   #localBadge{display:none;position:fixed;left:50%;top:24px;transform:translateX(-50%);z-index:13;background:#e3b76c;color:#25343a;font:600 13px Bahnschrift,'Microsoft YaHei';letter-spacing:1.5px;padding:10px 18px;border-radius:3px;box-shadow:0 2px 14px rgba(0,0,0,.35)}#localBadge.show{display:block}
   #degradeFx{position:fixed;inset:0;pointer-events:none;z-index:4;opacity:0;transition:opacity .6s;background:radial-gradient(ellipse at 50% 44%,rgba(30,16,6,0) 44%,rgba(26,13,5,.38) 100%)}
   #degradeFx:before{content:'';position:absolute;inset:0;background:repeating-linear-gradient(0deg,rgba(6,3,1,.09) 0,rgba(6,3,1,.09) 1px,transparent 1px,transparent 4px)}
   #degradeFx.show{opacity:1}
   @media(min-width:861px){#degradeFx.show{backdrop-filter:saturate(.62) contrast(1.04)}}
   #caption{display:none}#agentbar{bottom:84px;width:360px}#legend{display:none}#panelDock{opacity:.94}.collapsed,.suppressed{display:none!important}
   #robotBoard{display:none;position:fixed;left:26px;top:240px;width:300px;padding:16px;background:rgba(10,27,35,.94);border:1px solid #74aaa14d;border-radius:8px;z-index:9;color:#dceae6;backdrop-filter:blur(16px)}#robotBoard.show{display:block}.rbSummary{display:grid;grid-template-columns:repeat(6,auto);gap:5px;align-items:baseline;margin-bottom:12px;padding-bottom:12px;border-bottom:1px solid #ffffff18}.rbSummary b{font:600 22px Bahnschrift;color:#d6bc7d}.rbSummary span{font-size:9px;color:#87a3a7;margin-right:7px}.rbHead{display:flex;justify-content:space-between;font-size:13px;margin-bottom:14px}.rbHead b{color:#7bd6b0;font-size:11px}.rbGrid>div{display:grid;grid-template-columns:14px 48px 72px 1fr;align-items:center;padding:9px 0;border-top:1px solid #ffffff10;font-size:11px}.rbGrid i{width:6px;height:6px;border-radius:50%;background:#6bd5a1}.rbGrid i.amber{background:#e3b66f}.rbGrid span{color:#aac0c1}.rbGrid em{font-style:normal;color:#718e95;font-size:10px}.rbFoot{margin-top:12px;padding-top:12px;border-top:1px solid #ffffff20;font-size:10px;line-height:2}.rbFoot span,.rbFoot em{display:block;color:#76979c}.rbFoot b{display:block;font-weight:400;color:#b7ceca}
   @media(max-width:1100px){#robotBoard{width:280px;top:210px}}
   @media(max-width:860px){#robotBoard{left:12px;top:180px;width:250px;max-height:45vh;overflow:auto}#story{left:14px;top:92px;width:220px;padding:9px 12px}#story h2{font-size:16px;margin-bottom:0}#story p{display:none}#story .eyebrow{font-size:7px;margin-bottom:5px}#inspector{left:14px;top:180px;width:220px}#modeBar{bottom:18px}#modeBar button{padding:8px 9px;font-size:9px}#homeBtn{padding:5px 9px!important}#caption{bottom:72px}#localBadge{top:auto;bottom:68px;font-size:8px;width:max-content;padding:6px 9px}#panelToggle{top:88px;font-size:9px}}
  `;document.head.appendChild(st);
}

/* ========== 美术迭代：方向晨光、工业化细节与模式叙事 ========== */
const ART={haze:[],breaks:[],robotFx:[],modeLabel:null,breakRings:[],arrows:null};
function createMorningArt(){
  // 降低无方向顶光，主光低角度产生可读的长影；保留冷色天光填充
  scene.traverse(o=>{if(o.isDirectionalLight){if(o.intensity>3)o.intensity=3.1;else if(o.intensity<.6)o.intensity*=.55;}});
  const sun=scene.children.find(o=>o.isDirectionalLight&&o.castShadow);
  if(sun){sun.position.set(-430,155,280);sun.color.setHex(0xffd39b);sun.intensity=3.6;sun.shadow.mapSize.set(2048,2048);sun.shadow.normalBias=.35;sun.shadow.bias=-.00045;}
  renderer.toneMappingExposure=1.14;
  // 地面从纯黑虚空过渡为薄雾工业园区，不设突兀硬边
  const ground=scene.children.find(o=>o.isMesh&&o.geometry&&o.geometry.type==='PlaneGeometry'&&o.geometry.parameters.width===6000);
  if(ground){ground.material.color.setHex(0x53625d);ground.material.roughness=1;}
  const hazeTex=(()=>{const c=document.createElement('canvas');c.width=512;c.height=128;const g=c.getContext('2d'),q=g.createLinearGradient(0,0,0,128);q.addColorStop(0,'rgba(158,177,174,0)');q.addColorStop(.45,'rgba(158,177,174,.12)');q.addColorStop(1,'rgba(158,177,174,0)');g.fillStyle=q;g.fillRect(0,0,512,128);const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;return t;})();
  for(let i=0;i<4;i++){const sp=new THREE.Sprite(new THREE.SpriteMaterial({map:hazeTex,transparent:true,opacity:.35,depthWrite:false,fog:false}));sp.position.set((i-1.5)*300,22,-260-i*45);sp.scale.set(600,95,1);scene.add(sp);ART.haze.push(sp);}
  // 场地分区与道路工程细节
  const lineMat=new THREE.MeshBasicMaterial({color:0xc7c3a4,transparent:true,opacity:.55});
  for(let x=-225;x<225;x+=12){scene.add(bx(7,.03,.16,lineMat,x,.36,29.6));scene.add(bx(7,.03,.16,lineMat,x,.36,42.4));}
  for(let z=-92;z<110;z+=16){scene.add(bx(.16,.03,7,lineMat,136.8,.36,z));scene.add(bx(.16,.03,7,lineMat,147.2,.36,z));}
  // 排水沟、检修通道与装卸泊位，让空地有功能含义
  for(const z of [-52,47]){scene.add(bx(450,.08,.4,BM.dark,0,.34,z));for(let x=-220;x<220;x+=4)scene.add(bx(.12,.09,.5,BM.wallLight,x,.39,z));}
  for(let i=0;i<8;i++){const x=117+i*13;scene.add(bx(.14,.03,18,lineMat,x,.36,56));scene.add(bx(10,.03,.18,lineMat,x+5,.36,47));}
  // 厂房周边的备件托盘、管架材料和维护围栏
  for(const [x,z] of [[-175,-42],[-172,-48],[119,20],[124,25],[57,61]]){
    scene.add(bx(8,.7,4,BM.dark,x,.7,z));for(let i=0;i<4;i++){const pipe=cy(.45,7,BM.wallLight,x-3+i*2,1.8,z,10);pipe.rotation.z=Math.PI/2;scene.add(pipe);}
  }
}
function industrializeReactors(){
  // 三台反应器差异化细节：z=-7 一台保留局部圆形视镜，每台正面挂设备铭牌
  const rs=[];scene.traverse(o=>{if(o.isGroup&&o.position.x===-51&&[-39,-7,25].includes(o.position.z))rs.push(o);});
  rs.forEach((g,idx)=>{
    const lb=roofSign('R-20'+(idx+1),5,'#2c464f');lb.position.set(3.3,6.9,3.5);lb.rotation.y=.76;g.add(lb);
    if(idx===0){
      // 局部视镜：一圈螺栓法兰 + 内见一条液面线，作为局部剖视示意（不再通长）
      const flg=new THREE.MeshStandardMaterial({color:0x8a919b,metalness:.9,roughness:.4});
      const pg=new THREE.Group();pg.position.set(3.9,10.5,2.96);pg.rotation.y=.92;g.add(pg);
      const ring=new THREE.Mesh(new THREE.TorusGeometry(1.18,.12,8,28),flg);ring.position.z=.06;pg.add(ring);
      const gl=new THREE.Mesh(new THREE.CircleGeometry(1.05,28),new THREE.MeshStandardMaterial({color:0x35505a,metalness:.2,roughness:.15,transparent:true,opacity:.7}));gl.position.z=.04;pg.add(gl);
      const lv=new THREE.Mesh(new THREE.CircleGeometry(1.05,28,Math.PI,Math.PI),new THREE.MeshStandardMaterial({color:0xb9c65a,emissive:0x8a9426,emissiveIntensity:.55,transparent:true,opacity:.92,side:DS}));lv.position.z=.08;pg.add(lv);
      const d=new THREE.Object3D();const bt=new THREE.InstancedMesh(new THREE.CylinderGeometry(.09,.09,.34,6),flg,8);
      for(let k=0;k<8;k++){const a=k/8*Math.PI*2;d.position.set(Math.cos(a)*1.48,Math.sin(a)*1.48,.16);d.rotation.set(Math.PI/2,0,0);d.updateMatrix();bt.setMatrixAt(k,d.matrix);}
      pg.add(bt);
    }
  });
}function createModeNarrative(){
  // 中枢明确落在智能算力中心上方：增加底座到核心的垂直数据束与双重承接环
  if(NEXT.hub){
    const beam=new THREE.Mesh(new THREE.CylinderGeometry(.5,2.2,23,16,1,true),new THREE.MeshBasicMaterial({color:0x62c9c1,transparent:true,opacity:.12,blending:THREE.AdditiveBlending,depthWrite:false,side:DS}));beam.position.set(0,12,0);NEXT.hub.add(beam);
    const ring=new THREE.Mesh(new THREE.RingGeometry(10.4,11.1,64),new THREE.MeshBasicMaterial({color:0xe0b267,transparent:true,opacity:.4,side:DS,depthWrite:false}));ring.rotation.x=-Math.PI/2;ring.position.y=.5;NEXT.hub.add(ring);
  }
  // 大脑信标造型减少毛线团感：清晰的双层球壳 + 轴向环，核心降低线框密度
  if(NEXT.core){NEXT.core.wire.material.opacity=.23;NEXT.core.orb.material.opacity=.82;NEXT.core.orb.material.emissiveIntensity=.8;}
  for(const f of NEXT.flows){
    const baseRing=new THREE.Mesh(new THREE.RingGeometry(2.1,2.6,32),new THREE.MeshBasicMaterial({color:f.u.color,transparent:true,opacity:.35,side:DS,depthWrite:false}));baseRing.rotation.x=-Math.PI/2;baseRing.position.set(f.u.x,.7,f.u.z);scene.add(baseRing);f.baseRing=baseRing;
    const br=new THREE.Group();const p=f.curve.getPoint(.52);br.position.copy(p);const m=new THREE.MeshBasicMaterial({color:0xe58b6b,transparent:true,opacity:.95,depthWrite:false});br.add(bx(4,.24,.24,m,0,0,0));const b2=bx(4,.24,.24,m,0,0,0);b2.rotation.z=Math.PI/2;br.add(b2);br.visible=false;scene.add(br);ART.breaks.push(br);
    // 断脑：节点下方的琥珀竖向光柱（挂在小脑组上，随节点显隐）
    const beam=cy(1.8,16,new THREE.MeshBasicMaterial({color:0xe7a45e,transparent:true,opacity:.28,blending:THREE.AdditiveBlending,depthWrite:false}),0,8-f.u.y,0,12);beam.visible=false;f.g.add(beam);f.beam=beam;
  }
  // 断点放大 1.8 倍，断点处加一圈由小到大淡出的扩散环
  for(const b of ART.breaks){b.scale.setScalar(1.8);const rg=new THREE.Mesh(new THREE.RingGeometry(1.6,1.95,28),new THREE.MeshBasicMaterial({color:0xd88f5c,transparent:true,opacity:0,side:DS,depthWrite:false}));rg.rotation.x=-Math.PI/2;rg.position.copy(b.position);rg.visible=false;scene.add(rg);ART.breakRings.push(rg);}
  // 机器人模式：让机器人成为主角——类型色光环/光柱、标签引线、加粗动线与流动箭头
  ART.arrows=new THREE.Group();scene.add(ART.arrows);
  const rtype={quadruped:0x5cd6bd,amr:0x62b7ee,warehouse:0x8fd0a0,maintenance:0xe7c46a,special:0xe8975a};
  // 光柱贴图：自下而上渐隐的白色渐变，加性混合后按类型色着色，远机位也能一眼定位机器人
  const pc=document.createElement('canvas');pc.width=8;pc.height=64;const pg2=pc.getContext('2d'),pgd=pg2.createLinearGradient(0,64,0,0);
  pgd.addColorStop(0,'rgba(255,255,255,.95)');pgd.addColorStop(.55,'rgba(255,255,255,.35)');pgd.addColorStop(1,'rgba(255,255,255,0)');pg2.fillStyle=pgd;pg2.fillRect(0,0,8,64);
  const ptex=new THREE.CanvasTexture(pc);ptex.colorSpace=THREE.SRGBColorSpace;const pgeo=new THREE.CylinderGeometry(.55,1.15,26,12,1,true);
  for(const r of NEXT.robots){r.line.geometry.dispose();r.line.geometry=new THREE.TubeGeometry(r.curve,100,.14,5,true);r.line.material.opacity=.7;}
  NEXT.robots.forEach((r,i)=>{
    const tc=rtype[r.type]||0x5cd6bd;
    const ring=new THREE.Mesh(new THREE.RingGeometry(4.1,4.6,36),new THREE.MeshBasicMaterial({color:tc,transparent:true,opacity:.7,side:DS,depthWrite:false}));ring.rotation.x=-Math.PI/2;ring.position.y=.12;r.g.add(ring);
    const lb=holoText(r.name,r.type.toUpperCase()+' · ACTIVE',r.type==='special'?'#e8b677':'#7ee0c5');lb.scale.set(11,3.1,1);lb.position.set(0,9,0);r.g.add(lb);r.g.userData.ring=ring;r.g.userData.label=lb;
    const lead=line3([0,3.6,0],[0,7.4,0],.05,new THREE.MeshBasicMaterial({color:tc,transparent:true,opacity:.5,blending:THREE.AdditiveBlending,depthWrite:false}));r.g.add(lead);r.g.userData.lead=lead;
    const pillar=new THREE.Mesh(pgeo,new THREE.MeshBasicMaterial({map:ptex,color:tc,transparent:true,opacity:.55,blending:THREE.AdditiveBlending,depthWrite:false,side:DS}));pillar.position.y=13;r.g.add(pillar);r.g.userData.pillar=pillar;pillar.visible=false;
    ring.visible=lb.visible=lead.visible=false;
    const end=r.curve.getPointAt(.72);const target=new THREE.Mesh(new THREE.RingGeometry(2.3,2.8,32),new THREE.MeshBasicMaterial({color:tc,transparent:true,opacity:.5,side:DS,depthWrite:false}));target.rotation.x=-Math.PI/2;target.position.copy(end);target.position.y=.6;target.visible=false;scene.add(target);ART.robotFx.push(target);
    // 目标环细竖光标 + 沿路径移动的方向箭头（箭头统一放进一个组，控制顶层对象数）
    const cur=cy(.05,5,new THREE.MeshBasicMaterial({color:tc,transparent:true,opacity:.55,blending:THREE.AdditiveBlending,depthWrite:false}),0,2.5,0,6);target.add(cur);
    r.arrows=[];for(let k=0;k<6;k++){const cone=new THREE.Mesh(new THREE.ConeGeometry(.38,1.05,4),new THREE.MeshBasicMaterial({color:tc,transparent:true,opacity:.9,depthWrite:false}));cone.visible=false;ART.arrows.add(cone);r.arrows.push(cone);}
  });
  const modeLabel=holoText('LOCAL AUTONOMY','中枢通信中断 · 端侧维持监测与报警','#f0a35e',520,{stroke:4,bg:'rgba(46,18,8,.94)'});modeLabel.position.set(-118,61,82);modeLabel.scale.set(30,8.4,1);modeLabel.visible=false;scene.add(modeLabel);ART.modeLabel=modeLabel;
  // 中枢离线标记：暗色线框球 + 红橙双环 + 向下渐隐红光束
  const off=new THREE.Group();off.position.set(-118,42,82);
  const shell=new THREE.Mesh(new THREE.IcosahedronGeometry(5.4,1),new THREE.MeshBasicMaterial({color:0x9c4a38,wireframe:true,transparent:true,opacity:.5,depthWrite:false}));off.add(shell);
  const r1=new THREE.Mesh(new THREE.TorusGeometry(8,.14,6,64),new THREE.MeshBasicMaterial({color:0xd4694f,transparent:true,opacity:.7,depthWrite:false}));r1.rotation.x=1.2;off.add(r1);
  const r2=new THREE.Mesh(new THREE.TorusGeometry(10.4,.1,6,64),new THREE.MeshBasicMaterial({color:0xe0a35c,transparent:true,opacity:.55,depthWrite:false}));r2.rotation.set(.5,-.8,0);off.add(r2);
  const beamC=document.createElement('canvas');beamC.width=16;beamC.height=128;const bg2=beamC.getContext('2d');const gr=bg2.createLinearGradient(0,0,0,128);gr.addColorStop(0,'rgba(215,70,40,.85)');gr.addColorStop(1,'rgba(215,70,40,0)');bg2.fillStyle=gr;bg2.fillRect(0,0,16,128);
  const beamT=new THREE.CanvasTexture(beamC);beamT.colorSpace=THREE.SRGBColorSpace;
  const dbeam=new THREE.Mesh(new THREE.CylinderGeometry(1.8,4.2,26,16,1,true),new THREE.MeshBasicMaterial({map:beamT,transparent:true,opacity:.9,depthWrite:false,side:DS}));dbeam.position.y=-13;off.add(dbeam);
  off.scale.setScalar(1.25);off.visible=false;scene.add(off);ART.offline=off;ART.offShell=shell;ART.offR1=r1;ART.offR2=r2;
  // 中控楼顶红色警示灯（local 模式 1Hz 闪烁）
  const alarm=new THREE.Group();alarm.position.set(-118,0,82);alarm.add(cy(.1,2.2,BM.dark,0,18.1,0,8));const lamp=cy(.42,.55,new THREE.MeshBasicMaterial({color:0xe14b38,transparent:true,opacity:.95}),0,19.6,0,12);alarm.add(lamp);alarm.visible=false;scene.add(alarm);ART.alarm=alarm;ART.alarmLamp=lamp;
}
function syncModeNarrative(){
  const local=NEXT.mode==='local',brain=NEXT.mode==='brain',robots=NEXT.mode==='robots';
  for(const b of ART.breaks)b.visible=local;
  for(const rg of ART.breakRings)rg.visible=local;
  if(ART.modeLabel)ART.modeLabel.visible=local;
  if(ART.offline)ART.offline.visible=local;
  if(ART.alarm)ART.alarm.visible=local;
  if(ART.fx)ART.fx.classList.toggle('show',local);
  for(const f of NEXT.flows){
    f.tube.visible=brain||local;f.pts.visible=brain;
    f.tube.material.color.setHex(local?0xb8503c:f.u.color);f.tube.material.opacity=local?.2:.34;
    if(f.baseRing){f.baseRing.visible=brain||local;f.baseRing.material.color.setHex(local?0xe5b66f:f.u.color);}
    if(f.beam)f.beam.visible=local;
    if(f.labelLocal)f.labelLocal.visible=local;
    f.label.visible=!local&&(brain||NEXT.selected===f.u.focus);
    if(local){f.cage.material.color.setHex(0xe6b573);f.core.material.color.setHex(0xe6b573);}
    else{f.cage.material.color.setHex(f.u.color);f.core.material.color.setHex(f.u.color);}
    f.cage.material.opacity=robots?.35:.8;
  }
  if(NEXT.core){NEXT.core.g.visible=!local;if(NEXT.hub)NEXT.hub.visible=!local;}
  NEXT.robots.forEach(r=>{r.g.userData.ring.visible=robots;r.g.userData.label.visible=robots;if(r.g.userData.lead)r.g.userData.lead.visible=robots;if(r.g.userData.pillar)r.g.userData.pillar.visible=robots;r.line.visible=robots;if(r.arrows)for(const a of r.arrows)a.visible=robots;});
  for(const t of ART.robotFx)t.visible=robots;
  for(const s of NEXT.labels)s.visible=NEXT.mode==='overview';
  const agentTitle=document.querySelector('#agentbar .t span'),agentState=document.querySelector('#agentbar .t em');
  if(agentTitle)agentTitle.textContent=local?'端侧小脑 · 本地自治':'两级脑 · 全端侧';
  if(agentState){agentState.textContent=local?'DEGRADED':'ONLINE';agentState.style.color=local?'#e5b56e':'#46e88a';}
  // KPI 与叙事一致：中枢离线时体现端侧自治，切回其他模式还原原始文案
  if(ART.kpiAgent){if(local)ART.kpiAgent.innerHTML='<div class="k">智能体在线</div><div class="v" style="color:#e6b26a;text-shadow:0 0 14px rgba(255,170,60,.35)">7<small style="color:#c9965e">/7 · 端侧</small></div>';else ART.kpiAgent.innerHTML=ART.kpiAgentHTML;}
  if(ART.kpiWarn){if(local)ART.kpiWarn.innerHTML='<div class="k">预测告警</div><div class="v">6<small>项</small></div>';else ART.kpiWarn.innerHTML=ART.kpiWarnHTML;}
}

/* ---------- 美术钩子：各补丁只替换属于自己的桩函数，不改动他人区域 ---------- */
function artLighting(){
  // 最终光照以本函数为准：createMorningArt 已把主光/曝光改过一轮，这里显式重设清晨数值
  const sun=scene.children.find(o=>o.isDirectionalLight&&o.castShadow);
  if(sun){
    sun.position.set(-520,165,-170);sun.color.setHex(0xffc48c);sun.intensity=4.6;
    sun.shadow.mapSize.set(PORTRAIT?2048:4096,PORTRAIT?2048:4096);
    if(sun.shadow.map){sun.shadow.map.dispose();sun.shadow.map=null;}
    const sc=sun.shadow.camera;sc.left=-270;sc.right=270;sc.top=270;sc.bottom=-270;sc.near=10;sc.far=1500;
    sc.updateProjectionMatrix();
    sun.shadow.bias=-0.0003;sun.shadow.normalBias=.2;
  }
  const hemi=scene.children.find(o=>o.isHemisphereLight);
  if(hemi){hemi.color.setHex(0xc4d3e2);hemi.groundColor.setHex(0x4f5a4c);hemi.intensity=1.15;}
  const dirs=scene.children.filter(o=>o.isDirectionalLight);
  if(dirs[1]){dirs[1].color.setHex(0x9cb8d8);dirs[1].position.set(300,180,320);dirs[1].intensity=.42;}  // 冷色 fill 在镜头侧
  for(let i=2;i<dirs.length;i++)dirs[i].intensity=Math.min(dirs[i].intensity,.2);                      // rim/top 压低
  scene.traverse(o=>{
    if(o.isPointLight)o.intensity*=.12;   // 黄昏遗留点光全部压成微弱点缀
    const m=o.material;if(!m||Array.isArray(m))return;
    if((m.isMeshStandardMaterial||m.isMeshPhysicalMaterial)&&!m.userData.artLit){
      m.userData.artLit=true;   // 一次性标记，防重复施加
      if(m.envMapIntensity)m.envMapIntensity*=.5;
      if(m.emissive&&(m.emissive.r>0||m.emissive.g>0||m.emissive.b>0))m.emissiveIntensity*=.35;
    }
  });
  // 大地/过渡带改暖橄榄灰：厂区外也"落"在晨光里，不再是大片黑虚空
  const ground=scene.children.find(o=>o.isMesh&&o.geometry&&o.geometry.type==='PlaneGeometry'&&o.geometry.parameters.width===6000);
  if(ground){ground.material.color.setHex(0x4f6254);ground.material.roughness=1;}
  const apron=scene.children.find(o=>o.isMesh&&o.geometry&&o.geometry.type==='PlaneGeometry'&&o.geometry.parameters.width===670);
  if(apron)apron.material.color.setHex(0x46504a);
  // 薄雾 Sprite 转暖灰，与雾色统一
  for(const sp of ART.haze){sp.material.color.setHex(0xd2c9b6);sp.material.opacity=.12;}
  renderer.toneMappingExposure=1.02;
}
function artLightingUpdate(dt,t){/* 清晨光照为静态设定，无需逐帧更新 */}
function artModes(){
  // 降级滤镜覆盖层（扫描线+琥珀暗角，桌面端再叠降饱和）挂到画布之上、UI 之下
  ART._v1=new THREE.Vector3();ART._v2=new THREE.Vector3();ART._v3=new THREE.Vector3();ART._up=new THREE.Vector3(0,1,0);
  const fx=document.createElement('div');fx.id='degradeFx';document.body.appendChild(fx);ART.fx=fx;
  // KPI 原始字符串快照，供模式切换后还原
  ART.kpiAgent=document.querySelectorAll('#kpis .kpi')[2];ART.kpiWarn=document.querySelector('#kpis .kpi.warn');
  if(ART.kpiAgent)ART.kpiAgentHTML=ART.kpiAgent.innerHTML;
  if(ART.kpiWarn)ART.kpiWarnHTML=ART.kpiWarn.innerHTML;
  // 机器人标签的遮挡检测：只对实体建筑（StandardMaterial）做射线，每帧轮询一台，避免标签浮在遮挡物上
  ART.occluders=[];scene.traverse(o=>{if(o.isMesh&&o.material&&o.material.isMeshStandardMaterial)ART.occluders.push(o);});
  ART.ray=new THREE.Raycaster();ART.robOcc=0;
}
function artModesUpdate(dt,t){
  const local=NEXT.mode==='local',robots=NEXT.mode==='robots';
  // 标签按相机距离淡出：远处雾中不再出现无主漂浮字；分区标签贴近时直接隐藏
  for(const s of NEXT.labels){if(!s.visible)continue;ART._v1.copy(s.position);const d=camera.position.distanceTo(ART._v1);s.material.opacity=d<90?0:.82*Math.min(Math.max((620-d)/220,0),1);}
  for(const f of NEXT.flows){const L=local?f.labelLocal:f.label;if(L&&L.visible){ART._v1.copy(f.g.position);ART._v1.y+=5.5;const d=camera.position.distanceTo(ART._v1);L.material.opacity=Math.min(Math.max((620-d)/220,0),1);}}
  if(local){
    // 断点脉动 + 扩散环（1.4s 一圈）+ 琥珀光柱呼吸 + 楼顶警示灯 1Hz 闪烁 + 离线双环慢转
    const pulse=.5+.5*Math.sin(t*4.49);const k=(t%1.4)/1.4;
    for(const b of ART.breaks)if(b.children.length)b.children[0].material.opacity=.5+.45*pulse;
    for(const rg of ART.breakRings){rg.scale.setScalar(1+k*2.6);rg.material.opacity=(1-k)*.5;}
    for(const f of NEXT.flows){if(f.baseRing&&f.baseRing.visible)f.baseRing.scale.setScalar(.9+.28*Math.sin(t*3+f.phase));if(f.beam&&f.beam.visible)f.beam.material.opacity=.2+.1*pulse;}
    if(ART.offline){ART.offShell.rotation.y+=dt*.3;ART.offR1.rotation.z+=dt*.5;ART.offR2.rotation.z-=dt*.35;}
    if(ART.alarmLamp)ART.alarmLamp.material.color.setHex((t%1)<.55?0xe14b38:0x58241c);
  }else{
    for(const f of NEXT.flows)if(f.baseRing)f.baseRing.scale.setScalar(1);
  }
  if(robots){
    // 机器人被建筑挡住时收起其标签（每帧轮询一台，遮挡检测足够快且无感）
    if(ART.occluders&&ART.occluders.length){ART.robOcc=(ART.robOcc+1)%NEXT.robots.length;const rr=NEXT.robots[ART.robOcc];if(rr&&rr.g.userData.label){ART._v2.copy(rr.g.position);ART._v2.y+=2.2;ART._v1.subVectors(ART._v2,camera.position);const dist=ART._v1.length();ART.ray.set(camera.position,ART._v1.normalize());ART.ray.far=Math.max(dist-4,.1);rr.g.userData.label.visible=ART.ray.intersectObjects(ART.occluders,false).length===0;}}
    for(const r of NEXT.robots){if(!r.arrows)continue;for(let i=0;i<6;i++){const a=r.arrows[i],u=(r.t*4+i/6)%1;const p2=r.curve.getPointAt(u,ART._v2),q2=r.curve.getPointAt((u+.005)%1,ART._v3);a.position.copy(p2);a.position.y=.8;ART._v1.subVectors(q2,p2);if(ART._v1.lengthSq()>1e-6){ART._v1.normalize();a.quaternion.setFromUnitVectors(ART._up,ART._v1);}}}
    for(let i=0;i<ART.robotFx.length;i++){const tg=ART.robotFx[i];if(tg.visible)tg.material.opacity=.4+.25*Math.sin(t*2.4+i*1.3);}
  }
}
function artReactors(){
  // 流化床工业化：z=-7 一台保留剖视与颗粒动画，另两台完整包覆；三台补风室/鼓风机与去反应器的转移管线
  const covMat=new THREE.MeshStandardMaterial({color:0xc9ccd0,metalness:.75,roughness:.38});
  const covGeo=new THREE.LatheGeometry([[0,.7],[1.42,.7],[1.42,1.7],[5.42,9],[5.42,27],[4.82,29.6],[0,30.7]].map(p=>new THREE.Vector2(p[0],p[1])),40);
  const beds=[];scene.traverse(o=>{if(o.isGroup&&o.position.x===-88&&[-39,-7,25].includes(o.position.z))beds.push(o);});
  beds.forEach(b=>{
    // 底部风室（裙座外包鼓风箱）+ 进风管 + 进气箱/鼓风机
    b.add(cy(4.55,1.7,BM.dark,0,.95,0,36));
    b.add(makePipe([[3.1,1.1,3.2],[4.6,1.1,4.4]],.5,MAT.orange,1));
    b.add(bx(2.2,2,2.2,BM.dark,4.9,1.1,4.9));
    b.add(cy(.4,.7,BM.amber,4.9,2.4,4.9,10));
    if(Math.abs(b.position.z+7)>.01){ // 非中间台：隐藏催化剂颗粒与剖视发光，套完整包覆壳
      b.traverse(o=>{if(o.isPoints)o.visible=false;if(o.isMesh&&o.material.isMeshBasicMaterial&&o.material.transparent&&o.material.opacity<.15)o.visible=false;});
      b.add(new THREE.Mesh(covGeo,covMat));
    }
  });
  // 流化床 → 同排反应器 顶部转移管线（工艺连接看得见）
  for(const z of [-39,-7,25])scene.add(makePipe([[-88,29.9,z],[-88,32.8,z],[-54.5,32.8,z],[-54.9,23,z]],.5,MAT.teal,1));
}
function artEnv(){
  // 环境细节：冷却塔汽羽 / 锅炉烟囱淡烟（Sprite 池，artEnvUpdate 推进，不在帧内建对象）
  const E=scene.userData.env||(scene.userData.env={});
  E.plumes=E.plumes||[];E.clarifiers=E.clarifiers||[];E.vehicles=E.vehicles||[];
  const cnv=document.createElement('canvas');cnv.width=cnv.height=128;
  const c2=cnv.getContext('2d'),grd=c2.createRadialGradient(64,64,4,64,64,64);
  grd.addColorStop(0,'rgba(244,239,230,.6)');grd.addColorStop(.45,'rgba(244,239,230,.22)');grd.addColorStop(1,'rgba(244,239,230,0)');
  c2.fillStyle=grd;c2.fillRect(0,0,128,128);
  const tex=new THREE.CanvasTexture(cnv);tex.generateMipmaps=false;tex.minFilter=THREE.LinearFilter;
  const holder=new THREE.Group();scene.add(holder);
  const rnd=seededRandom(733);
  const addPlume=(x,y,z,n,T,s0,s1,op,ry,dx,tint)=>{
    for(let i=0;i<n;i++){
      const sp=new THREE.Sprite(new THREE.SpriteMaterial({map:tex,transparent:true,opacity:0,depthWrite:false,color:tint}));
      holder.add(sp);
      E.plumes.push({sp,x:x+rnd()*4-2,y:y+rnd()*2,z:z+rnd()*4-2,T:T*(.85+rnd()*.3),s0,s1,op,ry:ry*(.8+rnd()*.4),dx:dx*(.8+rnd()*.4),ph:rnd()});
    }
  };
  // 冷却塔汽羽：塔口向 +x 漂移上升，14-20s 循环
  addPlume(150,56,-78,8,17,26,62,.34,17,24,0xffffff);
  addPlume(180,48,-52,7,15,22,54,.34,14,20,0xffffff);
  // 锅炉烟囱淡烟
  addPlume(5,47.5,108,4,16,8,24,.2,12,8,0xdde2e4);
}
function artEnvUpdate(dt,t){
  const E=scene.userData.env;if(!E)return;
  const ps=E.plumes||[];
  for(let i=0;i<ps.length;i++){const p=ps[i],u=(t/p.T+p.ph)%1;
    p.sp.material.opacity=Math.sin(u*Math.PI)*p.op;
    p.sp.position.set(p.x+u*p.dx,p.y+u*p.ry,p.z);
    const s=p.s0+u*(p.s1-p.s0);p.sp.scale.set(s,s*.72,1);
  }
  const cs=E.clarifiers||[];
  for(let i=0;i<cs.length;i++)cs[i].b.rotation.y+=dt*cs[i].sp;
  const vs=E.vehicles||[];
  for(let i=0;i<vs.length;i++){const v=vs[i];v.t=(v.t+dt*v.sp/v.total)%1;
    let dd=v.t*v.total,si=0;
    while(si<v.seg.length-1&&dd>v.seg[si]){dd-=v.seg[si];si++;}
    const A=v.wp[si],B=v.wp[(si+1)%v.wp.length],f=dd/v.seg[si];
    v.g.position.set(A[0]+(B[0]-A[0])*f,0,A[1]+(B[1]-A[1])*f);
    v.g.rotation.y=Math.atan2(-(B[1]-A[1]),B[0]-A[0]);
  }
}
/* ---------- 座舱钩子：v3 沉浸式驾驶座舱（主舱/透视/机器人增强） ---------- */

function cabinInit(){
  if(window.__cabin)return;
  var C=window.__cabin={ok:false,last:null,lt:-1,lc:-1,holx:false,modes:['overview','brain','robots','local'],tabEls:[],pv:[],bars:[],steps:[],bsp:[.055,.04,.065,.032,.026],bph:[0,.2,.45,.6,.8]};
  try{
  var el=function(t,c,h){var e=document.createElement(t);if(c)e.className=c;if(h!=null)e.innerHTML=h;return e;};
  var st=el('style');st.id='cabinStyle';st.textContent="\n/* ===== CABIN v3 \u00b7 \u6c89\u6d78\u5f0f\u9a7e\u9a76\u5ea7\u8231\uff08patch_C \u6ce8\u5165\uff09 ===== */\n@keyframes cabPulse{0%,100%{opacity:1}50%{opacity:.22}}\n@keyframes cabFlow{0%{left:-1%;opacity:0}7%{opacity:1}93%{opacity:1}100%{left:99%;opacity:0}}\n@media (min-width:1000px){\n  #hud,#story,#modeBar,#robotBoard,#panelDock,#panelToggle,#localBadge{display:none!important}\n  #inspector{left:50%!important;top:auto!important;bottom:84px!important;width:300px!important;transform:translateX(-50%)!important;z-index:15!important;background:rgba(6,15,26,.93)!important;border:1px solid rgba(79,227,255,.4)!important;border-radius:2px!important;box-shadow:0 14px 44px rgba(0,0,0,.55),0 0 22px rgba(79,227,255,.12)!important}\n  #inspector:before{content:'';position:absolute;left:-1px;top:-1px;width:14px;height:14px;border-left:2px solid #4fe3ff;border-top:2px solid #4fe3ff}\n  #inspector:after{content:'';position:absolute;right:-1px;bottom:-1px;width:14px;height:14px;border-right:2px solid #4fe3ff;border-bottom:2px solid #4fe3ff}\n  #inspector .eyebrow{color:#4fe3ff!important;letter-spacing:2.6px}\n  #inspector h3{font-family:Bahnschrift,'Microsoft YaHei',sans-serif!important;letter-spacing:1.5px;color:#eef8ff}\n  #inspector .tag{color:#ffb44d!important}\n}\n#cabinTop{position:fixed;left:0;right:0;top:0;height:64px;z-index:14;display:flex;align-items:center;gap:12px;padding:0 16px;background:linear-gradient(180deg,rgba(4,10,19,.94),rgba(7,17,30,.82));border-bottom:1px solid rgba(79,227,255,.3);box-shadow:0 2px 22px rgba(0,0,0,.5);backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);user-select:none;-webkit-user-select:none}\n#cabinTop:after{content:'';position:absolute;left:0;right:0;bottom:-1px;height:1px;background:linear-gradient(90deg,transparent,rgba(79,227,255,.7) 30%,rgba(79,227,255,.15) 60%,rgba(79,227,255,.7));pointer-events:none}\n#cabinTop.loc{border-bottom-color:rgba(255,180,77,.5)}\n#cabinTop.loc:after{background:linear-gradient(90deg,transparent,rgba(255,180,77,.65) 30%,rgba(255,180,77,.12) 60%,rgba(255,180,77,.65))}\n.cabBrand{display:flex;align-items:center;gap:11px;min-width:0;flex:none}\n.cabHex{width:34px;height:38px;flex:none;filter:drop-shadow(0 0 9px rgba(79,227,255,.35))}\n.cabHex svg{display:block}\n.cabTT{min-width:0}\n.cabTT h1{margin:0;font:600 16px/1.25 'Microsoft YaHei';color:#ecf6ff;letter-spacing:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;text-shadow:0 0 16px rgba(79,227,255,.3)}\n.cabSub{margin-top:4px;font:400 8.5px Bahnschrift;color:#5f8fae;letter-spacing:2px;white-space:nowrap;display:flex;align-items:center;gap:7px}\n.cabLive{width:6px;height:6px;border-radius:50%;background:#46e88a;box-shadow:0 0 9px #46e88a;animation:cabPulse 1.8s ease-in-out infinite;flex:none}\n.cabTabs{display:flex;gap:8px;flex:none;margin-left:4px}\n.ctab{appearance:none;background:rgba(79,227,255,.05);border:1px solid rgba(79,227,255,.22);color:#9fc6d8;font:500 12.5px 'Microsoft YaHei';letter-spacing:1px;padding:7px 13px;cursor:pointer;transition:color .2s,border-color .2s,background .2s,box-shadow .2s;white-space:nowrap}\n.ctab i{font:400 8.5px Bahnschrift;color:#5f8fae;letter-spacing:1px;margin-right:6px;font-style:normal}\n.ctab:hover{color:#dcf3ff;border-color:rgba(79,227,255,.5)}\n.ctab.active{background:linear-gradient(160deg,rgba(79,227,255,.24),rgba(79,227,255,.08));border-color:#4fe3ff;color:#ecfaff;text-shadow:0 0 10px rgba(79,227,255,.7);box-shadow:0 0 14px rgba(79,227,255,.32),inset 0 0 12px rgba(79,227,255,.1)}\n.ctab.active i{color:#bfeeff}\n.cabSep{width:1px;height:30px;background:linear-gradient(180deg,transparent,rgba(79,227,255,.4),transparent);flex:none}\n.cabBtn{appearance:none;background:rgba(79,227,255,.06);border:1px solid rgba(79,227,255,.24);color:#bfe2ef;font:500 11.5px 'Microsoft YaHei';letter-spacing:1px;padding:7px 11px;cursor:pointer;transition:.2s;flex:none;white-space:nowrap}\n.cabBtn:hover{color:#fff;border-color:#4fe3ff;box-shadow:0 0 10px rgba(79,227,255,.3)}\n.cabBtn.on{background:rgba(79,227,255,.2);border-color:#4fe3ff;color:#ecfaff;text-shadow:0 0 8px rgba(79,227,255,.8);box-shadow:0 0 14px rgba(79,227,255,.35)}\n.cabKpis{margin-left:auto;display:flex;gap:8px;align-items:stretch;flex:none}\n.ck{min-width:86px;padding:6px 11px 7px;background:rgba(79,227,255,.05);border:1px solid rgba(79,227,255,.18);position:relative}\n.ck:before{content:'';position:absolute;left:-1px;top:-1px;width:7px;height:7px;border-left:1px solid rgba(79,227,255,.6);border-top:1px solid rgba(79,227,255,.6)}\n.ck .k{font:400 8.5px 'Microsoft YaHei';color:#6496b4;letter-spacing:1.5px;white-space:nowrap}\n.ck .v{margin-top:3px;font:600 15px/1 Bahnschrift;color:#8fd8ff;text-shadow:0 0 12px rgba(60,190,255,.45);white-space:nowrap}\n.ck .v b{font-weight:600}\n.ck .v small{font:400 9px Bahnschrift;color:#5f8db3;margin-left:2px}\n.ck .v.amb{color:#ffb44d;text-shadow:0 0 12px rgba(255,180,77,.4)}\n.ck .v.amb small{color:rgba(255,180,77,.75)}\n.ck.clk .v{color:#d9ecf5;text-shadow:none;font-weight:400;letter-spacing:1px}\n.ck.clk .k{color:#54798e}\n.cabPanel{position:fixed;top:84px;bottom:96px;width:288px;z-index:13;display:flex;flex-direction:column;background:linear-gradient(178deg,rgba(8,18,31,.9),rgba(5,11,20,.86));border:1px solid rgba(79,227,255,.24);box-shadow:0 12px 44px rgba(0,0,0,.55),inset 0 0 30px rgba(79,227,255,.04);backdrop-filter:blur(13px);-webkit-backdrop-filter:blur(13px);overflow:hidden;user-select:none;-webkit-user-select:none}\n#cabLeft{left:16px}\n#cabRight{right:16px}\n.cabPanel:before,.cabPanel:after{content:'';position:absolute;width:15px;height:15px;pointer-events:none;z-index:2}\n.cabPanel:before{left:-1px;top:-1px;border-left:2px solid #4fe3ff;border-top:2px solid #4fe3ff;filter:drop-shadow(0 0 5px rgba(79,227,255,.55))}\n.cabPanel:after{right:-1px;bottom:-1px;border-right:2px solid #4fe3ff;border-bottom:2px solid #4fe3ff;filter:drop-shadow(0 0 5px rgba(79,227,255,.55))}\n.cabPanel.hot{border-color:#4fe3ff;box-shadow:0 0 36px rgba(79,227,255,.4),inset 0 0 34px rgba(79,227,255,.09)}\n.cabPanel.hot .cabHead h2{text-shadow:0 0 20px rgba(79,227,255,1);color:#fff}\n.cabPanel.hot .cabHead{background:linear-gradient(90deg,rgba(79,227,255,.18),transparent 72%)}\n.cabPanel.hot .fbar{background:rgba(79,227,255,.16)}\n.cabHead{padding:13px 16px 11px;border-bottom:1px solid rgba(79,227,255,.16);background:linear-gradient(90deg,rgba(79,227,255,.08),transparent 72%)}\n.cabHead h2{margin:0;font:600 14px/1.35 'Microsoft YaHei';color:#ecf6ff;letter-spacing:1.2px;text-shadow:0 0 14px rgba(79,227,255,.3)}\n.cabHead .en{margin-top:5px;font:400 8px Bahnschrift;color:#517d95;letter-spacing:2.4px}\n.cabBody{flex:1;overflow-y:auto;overflow-x:hidden;display:flex;flex-direction:column}\n.cabBody::-webkit-scrollbar{width:4px}\n.cabBody::-webkit-scrollbar-thumb{background:rgba(79,227,255,.28)}\n.cabSec{padding:11px 16px 6px;font:600 11px 'Microsoft YaHei';color:#8fd4e8;letter-spacing:2px;display:flex;align-items:center;gap:8px}\n.cabSec:before{content:'';width:3px;height:10px;background:#4fe3ff;box-shadow:0 0 7px #4fe3ff;flex:none}\n.cabSec em{font:400 7.5px Bahnschrift;color:#4c7d95;letter-spacing:1.6px;margin-left:auto;font-style:normal}\n.pstep{display:flex;gap:10px;padding:7px 14px 7px 16px;cursor:pointer;transition:background .15s}\n.pstep:hover{background:rgba(79,227,255,.07)}\n.pstep.sel{background:rgba(79,227,255,.1);box-shadow:inset 2px 0 0 #4fe3ff}\n.prail{width:12px;flex:none;position:relative;display:flex;justify-content:center;padding-top:5px}\n.pdot{width:7px;height:7px;border-radius:50%;background:#46e88a;box-shadow:0 0 8px rgba(70,232,138,.9);position:relative;z-index:1}\n.pline{position:absolute;top:16px;bottom:-9px;left:50%;width:1px;margin-left:-.5px;background:linear-gradient(180deg,rgba(79,227,255,.5),rgba(79,227,255,.1))}\n.pstep:last-child .pline{display:none}\n.pbody{min-width:0;flex:1}\n.pname{font:500 12px/1.3 'Microsoft YaHei';color:#d9edf6;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}\n.pname em{font:400 7.5px Bahnschrift;font-style:normal;color:#4c7d95;letter-spacing:1px;margin-left:6px}\n.pval{margin-top:3px;font:400 10px Consolas,monospace;color:#7fa8bc}\n.pval b{color:#4fe3ff;font-weight:600;font-size:11.5px;text-shadow:0 0 8px rgba(79,227,255,.4)}\n.pval .pu{color:#5f8fae;margin-left:2px}\n.hubRow{display:flex;align-items:center;gap:8px;padding:6px 16px 2px;font:500 12px 'Microsoft YaHei';color:#c8e2ec}\n.hubDot{width:8px;height:8px;border-radius:50%;background:#46e88a;box-shadow:0 0 9px #46e88a;flex:none}\n#cabLeft.loc .hubDot{background:#ff5d5d;box-shadow:0 0 9px #ff5d5d}\n#cabHub{font:600 10.5px Bahnschrift;letter-spacing:1.5px;margin-left:2px}\n#cabHub.on{color:#46e88a;text-shadow:0 0 8px rgba(70,232,138,.6)}\n#cabHub.off{color:#ff5d5d;text-shadow:0 0 8px rgba(255,93,93,.6)}\n#cabDeg{display:none;font:600 8px Bahnschrift;letter-spacing:1.2px;color:#160e02;background:#ffb44d;padding:2px 6px;box-shadow:0 0 10px rgba(255,180,77,.45)}\n.bnodes{display:grid;grid-template-columns:repeat(4,1fr);gap:6px;padding:8px 16px 4px}\n.bnode{display:flex;align-items:center;gap:5px;font:400 9.5px 'Microsoft YaHei';color:#9dc3d4;background:rgba(79,227,255,.04);border:1px solid rgba(79,227,255,.12);padding:5px 7px;white-space:nowrap;overflow:hidden}\n.bnode i{width:5px;height:5px;border-radius:50%;background:#63dbc0;box-shadow:0 0 6px rgba(99,219,192,.8);flex:none}\n.bnodes.loc .bnode{border-color:rgba(255,180,77,.28);color:#d8b98c}\n.bnodes.loc .bnode i{background:#ffb44d;box-shadow:0 0 7px rgba(255,180,77,.8)}\n.arow{display:flex;align-items:center;gap:8px;margin:0 16px;padding:6px 0;border-top:1px solid rgba(79,227,255,.08);font:400 10.5px 'Microsoft YaHei';color:#b9d4e0}\n.arow:first-child{border-top:none}\n.arow i{width:6px;height:6px;border-radius:50%;flex:none}\n.arow i.warn{background:#ffb44d;box-shadow:0 0 7px rgba(255,180,77,.7)}\n.arow i.ok{background:#46e88a;box-shadow:0 0 7px rgba(70,232,138,.7)}\n.arow span{flex:1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}\n.arow b{font:600 9px 'Microsoft YaHei';letter-spacing:1px;flex:none}\n.arow b.warn{color:#ffb44d}\n.arow b.ok{color:#46e88a}\n.fstats{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;padding:12px 16px 4px}\n.fstats div{background:rgba(79,227,255,.05);border:1px solid rgba(79,227,255,.16);padding:8px 0 7px;text-align:center;position:relative}\n.fstats div:before{content:'';position:absolute;right:-1px;bottom:-1px;width:6px;height:6px;border-right:1px solid rgba(79,227,255,.55);border-bottom:1px solid rgba(79,227,255,.55)}\n.fstats b{display:block;font:600 17px/1 Bahnschrift;color:#ffd68f;text-shadow:0 0 12px rgba(255,180,77,.3)}\n.fstats span{display:block;margin-top:4px;font:400 8.5px 'Microsoft YaHei';color:#6496b4;letter-spacing:1px}\n.frow{display:flex;gap:9px;padding:7px 16px;align-items:flex-start}\n.fdot{width:8px;height:8px;border-radius:50%;margin-top:5px;flex:none}\n.fdot.c0{background:#4fe3ff;box-shadow:0 0 8px rgba(79,227,255,.8)}\n.fdot.c1{background:#5aa0ff;box-shadow:0 0 8px rgba(90,160,255,.8)}\n.fdot.c2{background:#46e88a;box-shadow:0 0 8px rgba(70,232,138,.8)}\n.fdot.c3{background:#ffd34d;box-shadow:0 0 8px rgba(255,211,77,.8)}\n.fdot.c4{background:#ff9a4d;box-shadow:0 0 8px rgba(255,154,77,.8)}\n.fmain{flex:1;min-width:0}\n.f1{display:flex;align-items:baseline;gap:6px;font:500 11.5px 'Microsoft YaHei';color:#d9edf6;white-space:nowrap}\n.f1 b{font:600 11.5px Bahnschrift;color:#eaf6ff;letter-spacing:.5px}\n.f1 em{font-style:normal;color:#6f96a8;font-size:9.5px;margin-left:auto;overflow:hidden;text-overflow:ellipsis;flex:1;text-align:right}\n.fbar{margin-top:5px;height:3px;background:rgba(79,227,255,.1);position:relative;overflow:hidden}\n.fbar i{display:block;height:100%;width:0;background:linear-gradient(90deg,rgba(79,227,255,.45),#4fe3ff);box-shadow:0 0 7px rgba(79,227,255,.7)}\n.qrow{display:flex;gap:8px;margin:0 16px;padding:6px 0;border-top:1px solid rgba(79,227,255,.08);align-items:baseline}\n.qrow:first-child{border-top:none}\n.qrow i{font-style:normal;color:#4fe3ff;font-size:8px;flex:none}\n.qrow b{font:500 10.5px 'Microsoft YaHei';color:#c9e4ef;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}\n.qrow span{margin-left:auto;font:400 9px 'Microsoft YaHei';flex:none}\n.qrow span.ok{color:#46e88a}\n.qrow span.warn{color:#ffb44d}\n.qrow span.info{color:#4fe3ff}\n.rfFoot{margin-top:auto;padding:10px 16px 12px;border-top:1px solid rgba(79,227,255,.16);font:400 9.5px/1.7 'Microsoft YaHei';color:#6f96a8}\n.rfFoot span{color:#8fa9b5;letter-spacing:.5px}\n#cabBot{position:fixed;left:0;right:0;bottom:0;height:64px;z-index:14;display:flex;align-items:center;gap:18px;padding:0 20px;background:linear-gradient(0deg,rgba(4,10,19,.94),rgba(7,17,30,.82));border-top:1px solid rgba(79,227,255,.3);box-shadow:0 -2px 22px rgba(0,0,0,.5);backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);user-select:none;-webkit-user-select:none}\n#cabBot:before{content:'';position:absolute;left:0;right:0;top:-1px;height:1px;background:linear-gradient(90deg,transparent,rgba(79,227,255,.6) 30%,rgba(79,227,255,.12) 60%,rgba(79,227,255,.6));pointer-events:none}\n.cabStat{display:flex;align-items:center;gap:9px;font:500 11.5px 'Microsoft YaHei';color:#c9e4ef;flex:none;white-space:nowrap}\n.cabStat em{font:400 10px 'Microsoft YaHei';font-style:normal;color:#5f8fae;margin-left:6px}\n#cabDot{width:8px;height:8px;border-radius:50%;flex:none}\n#cabDot.dotG{background:#46e88a;box-shadow:0 0 9px #46e88a;animation:cabPulse 1.8s ease-in-out infinite}\n#cabDot.dotA{background:#ffb44d;box-shadow:0 0 9px #ffb44d;animation:cabPulse .9s ease-in-out infinite}\n#cabSys.amber{color:#ffb44d;text-shadow:0 0 8px rgba(255,180,77,.4)}\n.cabFlow{flex:1;height:14px;position:relative;min-width:100px}\n.cabFlow .rail{position:absolute;left:0;right:0;top:7px;height:1px;background:linear-gradient(90deg,rgba(79,227,255,.06),rgba(79,227,255,.45) 50%,rgba(79,227,255,.06))}\n.cabFlow .tick{position:absolute;top:4px;width:1px;height:7px;background:rgba(79,227,255,.3)}\n.cabFlow i{position:absolute;top:5px;width:5px;height:5px;border-radius:50%;background:#4fe3ff;box-shadow:0 0 9px #4fe3ff;animation:cabFlow 8s linear infinite}\n.cabHint{font:400 10px 'Microsoft YaHei';color:#5f8fae;letter-spacing:1px;flex:none;white-space:nowrap}\n#cabFx{position:fixed;inset:0;z-index:12;pointer-events:none}\n#cabFrame{position:fixed;left:14px;right:14px;top:72px;bottom:74px;pointer-events:none}\n#cabFrame i{position:absolute;width:22px;height:22px;border:0 solid rgba(79,227,255,.6)}\n#cabFrame i:nth-child(1){left:0;top:0;border-left-width:2px;border-top-width:2px}\n#cabFrame i:nth-child(2){right:0;top:0;border-right-width:2px;border-top-width:2px}\n#cabFrame i:nth-child(3){left:0;bottom:0;border-left-width:2px;border-bottom-width:2px}\n#cabFrame i:nth-child(4){right:0;bottom:0;border-right-width:2px;border-bottom-width:2px}\n#cabFrame b{position:absolute;background:rgba(79,227,255,.45)}\n#cabFrame b:nth-of-type(1){left:50%;top:0;width:26px;height:1px;margin-left:-13px}\n#cabFrame b:nth-of-type(2){left:50%;bottom:0;width:26px;height:1px;margin-left:-13px}\n#cabFrame b:nth-of-type(3){left:0;top:50%;width:1px;height:26px;margin-top:-13px}\n#cabFrame b:nth-of-type(4){right:0;top:50%;width:1px;height:26px;margin-top:-13px}\n.cgrid{position:absolute;inset:0;background-image:linear-gradient(rgba(79,227,255,.05) 1px,transparent 1px),linear-gradient(90deg,rgba(79,227,255,.05) 1px,transparent 1px);background-size:46px 46px;opacity:.45}\n.cscan{position:absolute;inset:0;background:repeating-linear-gradient(0deg,rgba(255,255,255,.028) 0,rgba(255,255,255,.028) 1px,transparent 1px,transparent 3px);opacity:.3}\n.cvigT{position:absolute;left:0;right:0;top:64px;height:80px;background:linear-gradient(180deg,rgba(2,7,14,.42),transparent)}\n.cvigB{position:absolute;left:0;right:0;bottom:64px;height:80px;background:linear-gradient(0deg,rgba(2,7,14,.42),transparent)}\n@media (min-width:1200px){#cabLeft,#cabRight{width:288px}#cabFrame{left:314px;right:314px}}\n@media (min-width:1000px) and (max-width:1199px){#cabLeft,#cabRight{display:none}}\n@media (max-width:1499px){.cabSub{display:none}}\n@media (max-width:1360px){.ck{min-width:0;padding:5px 8px 6px}.ck .k{display:none}.ctab{padding:6px 10px;font-size:11.5px}.ctab i{display:none}.cabTT h1{font-size:14px}}\n@media (max-width:1120px){.ck.clk{display:none}.cabBtn{padding:6px 8px;font-size:10.5px}}\n@media (max-width:999px){\n  #cabLeft,#cabRight,#cabBot,#cabFx{display:none!important}\n  #brand,#kpis,#legend,#agentbar{display:none!important}\n  #cabinTop{flex-wrap:wrap;height:auto;min-height:46px;row-gap:6px;padding:7px 10px;backdrop-filter:none;-webkit-backdrop-filter:none}\n  .cabSub,.cabKpis,#cabHolx,#cabHome,.cabSep{display:none!important}\n  .cabHex{width:24px;height:27px}\n  .cabHex svg{width:24px;height:27px}\n  .cabTT h1{font-size:12.5px;letter-spacing:.5px}\n  .cabTabs{flex:1 1 100%;margin-left:0;justify-content:space-between;gap:6px}\n  .ctab{padding:5px 8px;font-size:10.5px;letter-spacing:0;flex:1;text-align:center}\n}\n";document.head.appendChild(st);
  /* ---- 四周装饰层（pointer-events:none） ---- */
  var fx=el('div');fx.id='cabFx';
  fx.innerHTML='<div id="cabFrame"><i></i><i></i><i></i><i></i><b></b><b></b><b></b><b></b></div><div class="cgrid"></div><div class="cscan"></div><div class="cvigT"></div><div class="cvigB"></div>';
  document.body.appendChild(fx);
  /* ---- 顶栏 ---- */
  var top=el('header');top.id='cabinTop';
  top.innerHTML='<div class="cabBrand"><div class="cabHex"><svg viewBox="0 0 34 38" width="34" height="38"><polygon points="17,2 31,10 31,28 17,36 3,28 3,10" fill="rgba(79,227,255,.1)" stroke="#4fe3ff" stroke-width="1.4"/><circle cx="17" cy="19" r="3.2" fill="#4fe3ff"/><circle cx="10.5" cy="13" r="1.7" fill="#7fe9ff"/><circle cx="23.5" cy="13" r="1.7" fill="#7fe9ff"/><circle cx="17" cy="26.5" r="1.7" fill="#ffb44d"/><path d="M17 19 L10.5 13 M17 19 L23.5 13 M17 19 L17 26.5" stroke="rgba(127,233,255,.7)" stroke-width="1"/></svg></div><div class="cabTT"><h1>化工生产基地 · 全流程数字孪生座舱</h1><div class="cabSub"><span class="cabLive"></span>FULL-PROCESS DIGITAL TWIN · ON-PREMISE · SITE-01</div></div></div>';
  var nav=el('nav');nav.className='cabTabs';top.appendChild(nav);
  var tn=['全厂总览','两级脑协同','机器人调度','断脑自治'];
  for(var i=0;i<4;i++){
    (function(idx){
      var b=el('button','ctab'+(idx===0?' active':''),'<i>0'+(idx+1)+'</i>'+tn[idx]);
      b.addEventListener('click',function(){if(window.__setMode)window.__setMode(C.modes[idx]);});
      nav.appendChild(b);C.tabEls.push(b);
    })(i);
  }
  top.appendChild(el('div','cabSep'));
  var hx=el('button','cabBtn','设备透视');hx.id='cabHolx';hx.title='切换设备透视';
  hx.addEventListener('click',function(){C.holx=!C.holx;hx.classList.toggle('on',C.holx);if(window.__holx&&window.__holx.toggle){try{window.__holx.toggle();}catch(err){}}});
  top.appendChild(hx);
  var hm=el('button','cabBtn','⌂ 总览');hm.id='cabHome';hm.title='回到总览';
  hm.addEventListener('click',function(){var hb=document.getElementById('homeBtn');if(hb)hb.click();if(window.__setMode)window.__setMode('overview');});
  top.appendChild(hm);
  var kp=el('div');kp.className='cabKpis';
  kp.innerHTML='<div class="ck"><div class="k">实时吞吐</div><div class="v"><b id="ckThr">1,846</b><small>t/d</small></div></div><div class="ck"><div class="k">在运装置</div><div class="v">27<small>套</small></div></div><div class="ck"><div class="k">智能体在线</div><div class="v" id="ckAg">7<small>/7</small></div></div><div class="ck"><div class="k">预测告警</div><div class="v" id="ckWarn">2<small>项</small></div></div><div class="ck clk"><div class="k">SYSTEM TIME</div><div class="v" id="ckClock">--:--:--</div></div>';
  top.appendChild(kp);
  document.body.appendChild(top);
  /* ---- 左面板 ---- */
  var stages=[
    ['原料与催化剂准备','FEED / CATALYST','催化剂供应率','%',98.6,.7,.21,0,1],
    ['流化床反应','FB-101/102/103','床层温度','℃',512,6,.17,1.3,0],
    ['大型反应器','R-201/202/203','操作压力','MPa',1.86,.05,.23,2.1,2],
    ['双塔精馏','T-301/302','回流比','',2.4,.12,.13,.7,2],
    ['三级冷凝','E-301/302/303','冷凝负荷','MW',14.2,.8,.19,2.9,1],
    ['成品仓储','WAREHOUSE','成品库存','%',68,2,.09,4.2,0]
  ];
  var left=el('aside');left.id='cabLeft';left.className='cabPanel';
  left.innerHTML='<div class="cabHead"><h2>工厂全流程数字孪生平台</h2><div class="en">FULL-PROCESS DIGITAL TWIN PLATFORM</div></div><div class="cabBody">'+
    '<div class="cabSec">工艺流程<em>PROCESS</em></div><div id="cabProc"></div>'+
    '<div class="cabSec">两级脑协同<em>DUAL-BRAIN</em></div>'+
    '<div class="hubRow"><span class="hubDot"></span>中枢大脑<b id="cabHub" class="on">ONLINE</b><span id="cabDeg">DEGRADED</span></div><div class="bnodes" id="cabNodes"></div>'+
    '<div class="cabSec">实时告警<em>ALERTS</em></div><div id="cabAlarms"></div>'+
    '<div class="rfFoot">中枢大脑 · 本地知识库 RAG · 端云协同推理<br><span>数据不出厂 · 模型更新灰度下发</span></div></div>';
  document.body.appendChild(left);
  var proc=left.querySelector('#cabProc');
  for(var i2=0;i2<stages.length;i2++){
    (function(idx){
      var sgc=stages[idx];
      var unit=sgc[3]?'<span class="pu">'+sgc[3]+'</span>':'';
      var row=el('div','pstep','<div class="prail"><span class="pdot"></span><span class="pline"></span></div><div class="pbody"><div class="pname">'+sgc[0]+'<em>'+sgc[1]+'</em></div><div class="pval">'+sgc[2]+' <b>····</b>'+unit+'</div></div>');
      row.addEventListener('click',function(){
        for(var k=0;k<C.steps.length;k++)C.steps[k].classList.remove('sel');
        row.classList.add('sel');
        if(window.__setMode)window.__setMode('overview');
      });
      proc.appendChild(row);C.steps.push(row);
      C.pv.push({el:row.querySelector('.pval b'),b:sgc[4],a:sgc[5],f:sgc[6],p:sgc[7],d:sgc[8]});
    })(i2);
  }
  var bn=['流化床','反应器','精馏塔','冷凝器','公用工程','安全与报警','质量'];
  var nw=left.querySelector('#cabNodes');
  for(var i3=0;i3<bn.length;i3++)nw.appendChild(el('span','bnode','<i></i>'+bn[i3]));
  var al=left.querySelector('#cabAlarms');
  var alm=[['R-202 夹套温差 +2.3℃','关注','warn'],['E-302 冷凝效率 -1.8%','关注','warn'],['T-302 液泛裕度 12%','正常','ok']];
  for(var i4=0;i4<alm.length;i4++)al.appendChild(el('div','arow','<i class="'+alm[i4][2]+'"></i><span>'+alm[i4][0]+'</span><b class="'+alm[i4][2]+'">'+alm[i4][1]+'</b>'));
  /* ---- 右面板 ---- */
  var fleet=[
    ['R-01','四足巡检','反应单元 · 巡检中','c0'],
    ['T-02','厂内转运','备件配送 · 途中','c1'],
    ['W-03','仓储管理','成品库 · 盘点中','c2'],
    ['M-04','检维修','工单已授权 · 前往机位','c3'],
    ['S-05','特种作业','电子围栏 · 准入有效','c4']
  ];
  var right=el('aside');right.id='cabRight';right.className='cabPanel';
  right.innerHTML='<div class="cabHead"><h2>全厂机器人集成数智化调度平台</h2><div class="en">ROBOT FLEET SCHEDULING PLATFORM</div></div><div class="cabBody">'+
    '<div class="fstats"><div><b>05</b><span>作业机器人</span></div><div><b>03</b><span>跨区域任务</span></div><div><b>02</b><span>授权作业票</span></div></div>'+
    '<div class="cabSec">机队状态<em>FLEET</em></div><div id="cabFleet"></div>'+
    '<div class="cabSec">调度队列<em>QUEUE</em></div><div id="cabQueue"></div>'+
    '<div class="rfFoot">任务编排 / 交通管制 / 充电管理 / 作业许可<br><span>独立急停 · 断链停车 · 人工接管</span></div></div>';
  document.body.appendChild(right);
  var fl=right.querySelector('#cabFleet');
  for(var i5=0;i5<fleet.length;i5++){
    var fr=fleet[i5];
    var row2=el('div','frow','<i class="fdot '+fr[3]+'"></i><div class="fmain"><div class="f1"><b>'+fr[0]+'</b><span>'+fr[1]+'</span><em>'+fr[2]+'</em></div><div class="fbar"><i></i></div></div>');
    fl.appendChild(row2);C.bars.push(row2.querySelector('.fbar i'));
  }
  var ql=right.querySelector('#cabQueue');
  var que=[['T-02 → 成品库 A 区','进行中','ok'],['M-04 → 反应器 R-203 机位','待执行','warn'],['S-05 → 精馏塔 T-302 受限空间','已许可','info']];
  for(var i6=0;i6<que.length;i6++)ql.appendChild(el('div','qrow','<i>▶</i><b>'+que[i6][0]+'</b><span class="'+que[i6][2]+'">'+que[i6][1]+'</span>'));
  /* ---- 底栏 ---- */
  var bot=el('footer');bot.id='cabBot';
  bot.innerHTML='<div class="cabStat"><span id="cabDot" class="dotG"></span><span id="cabSys">端侧小脑 7/7 在线</span><em>数据不出厂 · 测点 3,842 · 完整率 99.2%</em></div><div class="cabFlow"><span class="rail"></span><span class="tick" style="left:25%"></span><span class="tick" style="left:50%"></span><span class="tick" style="left:75%"></span><i></i><i style="animation-delay:-2.7s"></i><i style="animation-delay:-5.3s"></i></div><div class="cabHint">点击设备查看详情 · 拖动旋转 · 滚轮缩放</div>';
  document.body.appendChild(bot);
  /* ---- 引用收集 ---- */
  C.top=top;C.left=left;C.right=right;
  C.hub=document.getElementById('cabHub');C.deg=document.getElementById('cabDeg');C.nodesWrap=nw;
  C.kpiAg=document.getElementById('ckAg');C.kpiWarn=document.getElementById('ckWarn');
  C.thr=document.getElementById('ckThr');C.clock=document.getElementById('ckClock');
  C.sys=document.getElementById('cabSys');C.dot=document.getElementById('cabDot');
  C.ok=true;
  }catch(e){if(window.console&&console.warn)console.warn('cabinInit skipped:',e);}
}


function cabinUpdate(dt,t){
  var C=window.__cabin;if(!C||!C.ok)return;
  var m=NEXT.mode;
  if(m!==C.last){
    C.last=m;
    var loc=m==='local';
    for(var i=0;i<4;i++)C.tabEls[i].classList.toggle('active',C.modes[i]===m);
    C.hub.textContent=loc?'OFFLINE':'ONLINE';C.hub.className=loc?'off':'on';
    C.deg.style.display=loc?'inline-block':'none';
    C.nodesWrap.classList.toggle('loc',loc);
    C.left.classList.toggle('loc',loc);
    C.right.classList.toggle('hot',m==='robots');
    C.top.classList.toggle('loc',loc);
    C.kpiAg.innerHTML=loc?'7<small>/7 · 端侧</small>':'7<small>/7</small>';
    C.kpiAg.classList.toggle('amb',loc);
    C.kpiWarn.innerHTML=loc?'6<small>项</small>':'2<small>项</small>';
    C.kpiWarn.classList.toggle('amb',loc);
    C.sys.textContent=loc?'断脑自治 · DEGRADED':'端侧小脑 7/7 在线';
    C.sys.className=loc?'amber':'';
    C.dot.className=loc?'dotA':'dotG';
  }
  /* 数据节流按真实时间 t（clock.elapsedTime）驱动，低帧率环境下也能立即出数 */
  if(C.lt<0||t-C.lt>=.5){
    C.lt=t;
    for(var j=0;j<C.pv.length;j++){var q=C.pv[j];q.el.textContent=(q.b+q.a*Math.sin(t*q.f+q.p)).toFixed(q.d);}
    C.thr.textContent=(''+Math.round(1846+8*Math.sin(t*.11))).replace(/\B(?=(\d{3})+(?!\d))/g,',');
    for(var k=0;k<C.bars.length;k++){var p=(t*C.bsp[k]+C.bph[k])%1;C.bars[k].style.width=(p*100).toFixed(1)+'%';}
  }
  if(C.lc<0||t-C.lc>=1){
    C.lc=t;
    var d=new Date();C.clock.textContent=('0'+d.getHours()).slice(-2)+':'+('0'+d.getMinutes()).slice(-2)+':'+('0'+d.getSeconds()).slice(-2);
  }
}


function holxInit(){
  if(window.__holx)return;
  const S={on:false,swaps:[],wires:[],groups:[],beds:[],reag:[],cols:[],rings:[],cond:[]};
  // 全息壳材质（三种透明度变体）+ 硬边线框 + 扫描环
  const holoA=new THREE.MeshStandardMaterial({color:0x3fd6ff,emissive:0x1fa8d8,emissiveIntensity:.55,transparent:true,opacity:.2,roughness:.15,metalness:.2,side:THREE.DoubleSide,depthWrite:false});
  const holoR=holoA.clone();holoR.opacity=.23;holoR.color.setHex(0x36cdf5);holoR.emissiveIntensity=.6;
  const holoC=holoA.clone();holoC.opacity=.17;holoC.emissive.setHex(0x2cc4ef);holoC.emissiveIntensity=.7;
  const wireMat=new THREE.LineBasicMaterial({color:0x6ff2ff,transparent:true,opacity:.3,depthWrite:false});
  const ringMat=new THREE.MeshBasicMaterial({color:0x6ff2ff,transparent:true,opacity:.5,blending:THREE.AdditiveBlending,depthWrite:false,side:THREE.DoubleSide});
  // 内部构件材质
  const mShaft=new THREE.MeshBasicMaterial({color:0x8ff4ff,transparent:true,opacity:.85,depthWrite:false});
  const mBlade=new THREE.MeshBasicMaterial({color:0x55dcff,transparent:true,opacity:.85,depthWrite:false,side:THREE.DoubleSide});
  const mLiq=new THREE.MeshBasicMaterial({color:0x49f0c0,transparent:true,opacity:.2,side:THREE.DoubleSide,depthWrite:false,blending:THREE.AdditiveBlending});
  const mHelix=new THREE.PointsMaterial({map:DOT_TEX,color:0x8df2e0,size:.42,transparent:true,opacity:.7,blending:THREE.AdditiveBlending,depthWrite:false,sizeAttenuation:true});
  const mSteam=new THREE.PointsMaterial({map:DOT_TEX,color:0x9df0ff,size:.6,transparent:true,opacity:.65,blending:THREE.AdditiveBlending,depthWrite:false,sizeAttenuation:true});
  const mFlow=new THREE.PointsMaterial({map:DOT_TEX,color:0xaef6ff,size:.32,transparent:true,opacity:.9,blending:THREE.AdditiveBlending,depthWrite:false,sizeAttenuation:true});
  const mBed=new THREE.PointsMaterial({map:DOT_TEX,color:0x7ff7d2,size:.34,transparent:true,opacity:.8,blending:THREE.AdditiveBlending,depthWrite:false,sizeAttenuation:true});
  const mTube=new THREE.MeshBasicMaterial({color:0x6fe8ff,transparent:true,opacity:.78,depthWrite:false});
  const brightTray=new THREE.MeshStandardMaterial({color:0x3a7390,emissive:0x25bfe8,emissiveIntensity:1.3,metalness:.3,roughness:.5,side:THREE.DoubleSide});
  const brightEdge=new THREE.MeshStandardMaterial({color:0x9adef0,emissive:0x35c4ef,emissiveIntensity:.85,metalness:.4,roughness:.35});
  const rnd=seededRandom(911);
  const dynGeo=n=>{const g2=new THREE.BufferGeometry();g2.setAttribute('position',new THREE.BufferAttribute(new Float32Array(n*3),3).setUsage(THREE.DynamicDrawUsage));return g2;};
  // 壳体全息化：登记材质换回表 + 叠加硬边线框（挂在 mesh 下随设备变换）
  function holo(mesh,mat){
    S.swaps.push({m:mesh,o:mesh.material,h:mat});
    const wire=new THREE.LineSegments(new THREE.EdgesGeometry(mesh.geometry,25),wireMat);
    wire.visible=false; mesh.add(wire); S.wires.push(wire);
  }
  // 水平扫描环：沿 y0..y1 往返
  function mkRing(parent,R,y0,y1,ph,sp){
    const r=new THREE.Mesh(new THREE.TorusGeometry(R,.14,6,48),ringMat);
    r.rotation.x=Math.PI/2;r.position.y=y0;parent.add(r);
    S.rings.push({r:r,y0:y0,y1:y1,ph:ph,sp:sp});
  }
  // ---- 流化床 x3：主壳体/包覆壳全息化 + 发光颗粒 + 气速光带 ----
  const meta=bedParticles.meta,yMin=2.6,span=21.2;
  const beds=scene.children.filter(o=>o.isGroup&&Math.abs(o.position.x+88)<.01&&[-39,-7,25].includes(o.position.z));
  beds.forEach((g,i)=>{
    g.traverse(o=>{
      if(o.isMesh&&o.geometry&&o.geometry.type==='LatheGeometry'){
        o.geometry.computeBoundingBox();
        const sz=o.geometry.boundingBox.max.y-o.geometry.boundingBox.min.y;
        if(sz>25)holo(o,holoA);   // 主壳体+包覆壳；旋风筒(bbox~19)/剖视 glow(bbox~15) 排除
      }
    });
    const hg=new THREE.Group();g.add(hg);S.groups.push(hg);
    const geo=dynGeo(meta.length);
    const pts=new THREE.Points(geo,mBed);pts.frustumCulled=false;hg.add(pts);
    const band=new THREE.Mesh(new THREE.CylinderGeometry(1.15,2.5,17,14,1,true),new THREE.MeshBasicMaterial({color:0x49f0c0,transparent:true,opacity:.1,blending:THREE.AdditiveBlending,depthWrite:false,side:THREE.DoubleSide}));
    band.position.y=10.8;hg.add(band);
    mkRing(hg,5.7,2.5,27.5,i*2.4,.5);
    S.beds.push({pts:pts,pos:geo.attributes.position.array,geo:geo,ph:i*9.7,band:band});
  });
  // ---- 反应器 x3：搅拌轴+双层桨（各自转速）+ 发光液位 + 螺旋上升粒子 ----
  const reag=scene.children.filter(o=>o.isGroup&&Math.abs(o.position.x+51)<.01&&[-39,-7,25].includes(o.position.z));
  const rSpd=[3.4,2.6,4.2];
  reag.forEach((g,i)=>{
    g.traverse(o=>{if(o.isMesh&&o.geometry&&o.geometry.type==='LatheGeometry')holo(o,holoR);});
    const hg=new THREE.Group();g.add(hg);S.groups.push(hg);
    const ag=new THREE.Group();hg.add(ag);
    const shaft=new THREE.Mesh(new THREE.CylinderGeometry(.28,.28,13.4,10),mShaft);
    shaft.position.y=12.1;ag.add(shaft);
    for(const iy of [8.6,14.1]){
      const hub=new THREE.Mesh(new THREE.CylinderGeometry(.52,.52,.8,10),mBlade);
      hub.position.y=iy;ag.add(hub);
      for(let k=0;k<4;k++){
        const arm=new THREE.Group();arm.rotation.y=k*Math.PI/2;arm.position.y=iy;ag.add(arm);
        const bl=new THREE.Mesh(new THREE.BoxGeometry(3.9,.14,.5),mBlade);
        bl.position.x=2.35;bl.rotation.z=.38;arm.add(bl);
      }
    }
    const liq=new THREE.Mesh(new THREE.CylinderGeometry(4.5,4.5,7.4,36,1,true),mLiq);
    liq.position.y=9.7;hg.add(liq);
    const hm=[];for(let k=0;k<110;k++)hm.push({a:rnd()*6.283,r:2+(k%3)*.42,y0:rnd()*12.2,sp:2.2+rnd()*1.8});
    const hgeo=dynGeo(hm.length);
    const hpts=new THREE.Points(hgeo,mHelix);hpts.frustumCulled=false;hg.add(hpts);
    mkRing(hg,5.25,5.2,16.8,i*2.1,.6);
    S.reag.push({ag:ag,pts:hpts,pos:hgeo.attributes.position.array,geo:hgeo,meta:hm,spd:rSpd[i],ph:i*5.3});
  });
  // ---- 精馏塔 x2：塔板/挡板调亮 + 蒸汽螺旋粒子 + 塔顶回流光点 ----
  const cols=scene.children.filter(o=>o.isGroup&&Math.abs(o.position.z+2)<.01&&[16,29].includes(o.position.x));
  cols.forEach((g,ci)=>{
    const h=Math.abs(g.position.x-16)<.01?44:46;
    g.traverse(o=>{
      if(o.isMesh&&o.geometry&&o.geometry.type==='LatheGeometry')holo(o,holoC);
      else if(o.isMesh&&o.material===MAT.tray)S.swaps.push({m:o,o:o.material,h:brightTray});
      else if(o.isMesh&&o.material===MAT.trayEdge)S.swaps.push({m:o,o:o.material,h:brightEdge});
    });
    const hg=new THREE.Group();g.add(hg);S.groups.push(hg);
    const sm=[];for(let k=0;k<150;k++)sm.push({a:rnd()*6.283,y0:rnd()*(h-7),sp:2.6+rnd()*2.4});
    const sgeo=dynGeo(sm.length);
    const spts=new THREE.Points(sgeo,mSteam);spts.frustumCulled=false;hg.add(spts);
    const topM=new THREE.MeshBasicMaterial({color:0xaef4ff,transparent:true,opacity:.85,depthWrite:false});
    const bulb=new THREE.Mesh(new THREE.SphereGeometry(.7,14,10),topM);bulb.position.y=h+3.2;hg.add(bulb);
    const halo=new THREE.Mesh(new THREE.TorusGeometry(1.3,.11,6,32),topM);halo.rotation.x=Math.PI/2;halo.position.y=h+3.2;hg.add(halo);
    mkRing(hg,3.45,6,h-2,ci*1.7,.45);
    S.cols.push({pts:spts,pos:sgeo.attributes.position.array,geo:sgeo,meta:sm,h:h,topM:topM,ph:ci*4.1});
  });
  // ---- 三级冷凝器 x3：7 根换热管 + 管内流动光点 + 轴向扫描环 ----
  const conds=scene.children.filter(o=>o.isMesh&&o.geometry&&o.geometry.type==='LatheGeometry'&&Math.abs(o.position.z+4)<.01&&[[45,15],[58,17],[71,19]].some(p=>Math.abs(p[0]-o.position.x)<.01&&Math.abs(p[1]-o.position.y)<.01));
  conds.forEach((m,i)=>{
    holo(m,holoA);
    const hg=new THREE.Group();m.add(hg);S.groups.push(hg);
    const off=[[0,0]];
    for(let k=0;k<6;k++)off.push([Math.cos(k/6*6.283)*1.12,Math.sin(k/6*6.283)*1.12]);
    const tg=new THREE.Group();hg.add(tg);
    for(const o of off){
      const t=new THREE.Mesh(new THREE.CylinderGeometry(.1,.1,8.3,6),mTube);
      t.position.set(o[0],0,o[1]);tg.add(t);
    }
    const fm=[];for(let k=0;k<84;k++)fm.push({k:k%7,y0:rnd()*8.4});
    const fgeo=dynGeo(fm.length);
    const fpts=new THREE.Points(fgeo,mFlow);fpts.frustumCulled=false;hg.add(fpts);
    const rr=new THREE.Mesh(new THREE.TorusGeometry(2.45,.13,6,40),ringMat);
    rr.rotation.x=Math.PI/2;hg.add(rr);
    S.cond.push({pts:fpts,pos:fgeo.attributes.position.array,geo:fgeo,meta:fm,off:off,ring:rr,ph:i*3.7});
  });
  function apply(on){
    S.on=on;
    for(const s of S.swaps)s.m.material=on?s.h:s.o;
    for(const w of S.wires)w.visible=on;
    for(const g of S.groups)g.visible=on;
  }
  window.__holx={get on(){return S.on;},set:function(v){apply(!!v);},toggle:function(){apply(!S.on);},_s:S};
  apply(true);
}


function holxUpdate(dt,t){
  const S=window.__holx&&window.__holx._s;
  if(!S||!S.on)return;
  const meta=bedParticles.meta,yMin=2.6,span=21.2;
  // 流化床：催化剂颗粒（复用 meta，各自相位）+ 气速光带呼吸
  for(const b of S.beds){
    const tt=t+b.ph,pos=b.pos;
    for(let i=0;i<meta.length;i++){
      const m=meta[i];
      const y=yMin+((m.y0-yMin+tt*m.sp)%span+span)%span;
      const r=m.u*(bedRadius(y)-.35)+Math.sin(tt*2.2+m.ph)*.25;
      pos[i*3]=Math.cos(m.a+tt*.15)*r;pos[i*3+1]=y;pos[i*3+2]=Math.sin(m.a+tt*.15)*r;
    }
    b.geo.attributes.position.needsUpdate=true;
    b.band.material.opacity=.07+.05*(.5+.5*Math.sin(t*1.7+b.ph));
  }
  // 反应器：搅拌轴/桨叶旋转 + 螺旋上升粒子
  for(const R of S.reag){
    R.ag.rotation.y+=dt*R.spd;
    const tt=t+R.ph;
    for(let k=0;k<R.meta.length;k++){
      const m=R.meta[k];
      const y=4.9+((m.y0+tt*m.sp)%12.2);
      const ang=m.a+(y-4.9)*.52;
      R.pos[k*3]=Math.cos(ang)*m.r;R.pos[k*3+1]=y;R.pos[k*3+2]=Math.sin(ang)*m.r;
    }
    R.geo.attributes.position.needsUpdate=true;
  }
  // 精馏塔：蒸汽螺旋上升 + 塔顶回流光点呼吸
  for(const C of S.cols){
    for(let k=0;k<C.meta.length;k++){
      const m=C.meta[k];
      const y=4.5+((m.y0+t*m.sp)%(C.h-7));
      const ang=m.a+y*.5+t*.25;
      const r=1+.35*Math.sin(y*.35+m.a*2);
      C.pos[k*3]=Math.cos(ang)*r;C.pos[k*3+1]=y;C.pos[k*3+2]=Math.sin(ang)*r;
    }
    C.geo.attributes.position.needsUpdate=true;
    C.topM.opacity=.65+.25*Math.sin(t*2.1+C.ph);
  }
  // 冷凝器：管内流动光点 + 轴向扫描环往返
  for(const c of S.cond){
    for(let k=0;k<c.meta.length;k++){
      const m=c.meta[k],o=c.off[m.k];
      const y=-4.2+((m.y0+t*3.4)%8.4);
      c.pos[k*3]=o[0];c.pos[k*3+1]=y;c.pos[k*3+2]=o[1];
    }
    c.geo.attributes.position.needsUpdate=true;
    const u=.5+.5*Math.sin(t*.8+c.ph);
    c.ring.position.y=-3.8+7.6*u;
  }
  // 每台设备的水平扫描环
  for(const r of S.rings){
    const u=.5+.5*Math.sin(t*r.sp+r.ph);
    r.r.position.y=r.y0+(r.y1-r.y0)*u;
  }
}

function robotV3Init(){
  if(!window.__rbB){window.__rbB={group:new THREE.Group(),tex:null,p:new THREE.Vector3(),q:new THREE.Vector3(),up:new THREE.Vector3(0,1,0)};}
  const RB=window.__rbB;
  if(!RB.tex){
    const cv=document.createElement('canvas');cv.width=16;cv.height=128;
    const cx=cv.getContext('2d');const gr=cx.createLinearGradient(0,128,0,0);
    gr.addColorStop(0,'rgba(255,255,255,.95)');gr.addColorStop(.4,'rgba(255,255,255,.42)');gr.addColorStop(1,'rgba(255,255,255,0)');
    cx.fillStyle=gr;cx.fillRect(0,0,16,128);
    RB.tex=new THREE.CanvasTexture(cv);RB.tex.colorSpace=THREE.SRGBColorSpace;
  }
  const CT={quadruped:0x4ff5e0,amr:0x57b8ff,warehouse:0x7df7a8,maintenance:0xffd25e,special:0xff9a52};
  const HT={quadruped:'#4ff5e0',amr:'#57b8ff',warehouse:'#7df7a8',maintenance:'#ffd25e',special:'#ff9a52'};
  const SC={quadruped:2.1,amr:1.9,warehouse:1.7,maintenance:2.0,special:1.9};
  const TI={quadruped:'R-01 巡检机器人',amr:'T-02 转运 AMR',warehouse:'W-03 仓储机器人',maintenance:'M-04 检维修机器人',special:'S-05 特种作业机器人'};
  const SB={quadruped:'INSPECTION · ACTIVE',amr:'TRANSFER · ACTIVE',warehouse:'WAREHOUSE · ACTIVE',maintenance:'MAINTENANCE · ACTIVE',special:'SPECIAL OPS · ACTIVE'};
  const pilGeo=new THREE.CylinderGeometry(3.2,1.6,64,18,1,true);
  const ringGeo1=new THREE.RingGeometry(5.0,5.9,48);
  const ringGeo2=new THREE.RingGeometry(6.9,8.0,48);
  const arcGeo=new THREE.RingGeometry(9.3,10.3,64,1,0,4.3);
  const beGeo=new THREE.OctahedronGeometry(1.15,0);
  const leadGeo=new THREE.CylinderGeometry(.09,.09,1,6);
  const flGeo=new THREE.SphereGeometry(1.5,12,10);
  const LBLH=[15,17,25,21,28];
  NEXT.robots.forEach(function(r,i){
    const tc=CT[r.type]||0x4ff5e0;
    r.g.scale.setScalar(SC[r.type]||1.9);
    if(r.g.userData.beacon)r.g.userData.beacon.scale.setScalar(2);
    const fx=new THREE.Group();r.rbfx=fx;RB.group.add(fx);
    const mk=function(geo,op){const m=new THREE.Mesh(geo,new THREE.MeshBasicMaterial({color:tc,transparent:true,opacity:op,blending:THREE.AdditiveBlending,depthWrite:false,side:THREE.DoubleSide}));m.rotation.x=-Math.PI/2;m.position.y=.55;fx.add(m);return m;};
    fx.userData.r1=mk(ringGeo1,.8);
    fx.userData.r2=mk(ringGeo2,.42);
    const arc=mk(arcGeo,.3);arc.position.y=.62;fx.userData.arc=arc;
    const pil=new THREE.Mesh(pilGeo,new THREE.MeshBasicMaterial({map:RB.tex,color:tc,transparent:true,opacity:.8,blending:THREE.AdditiveBlending,depthWrite:false,side:THREE.DoubleSide}));
    pil.position.y=32;fx.add(pil);fx.userData.pil=pil;
    const fl=new THREE.Mesh(flGeo,new THREE.MeshBasicMaterial({color:tc,transparent:true,opacity:.65,blending:THREE.AdditiveBlending,depthWrite:false}));
    fl.position.y=64;fx.add(fl);fx.userData.fl=fl;
    const be=new THREE.Mesh(beGeo,new THREE.MeshBasicMaterial({color:tc,transparent:true,opacity:.95,blending:THREE.AdditiveBlending,depthWrite:false}));
    be.position.y=9.5;fx.add(be);fx.userData.be=be;
    const ly=LBLH[i]||18,len=Math.max(ly-9.4,2),lead=new THREE.Mesh(leadGeo,new THREE.MeshBasicMaterial({color:tc,transparent:true,opacity:.5,blending:THREE.AdditiveBlending,depthWrite:false}));
    lead.scale.y=len;lead.position.y=5.5+len/2;fx.add(lead);fx.userData.lead=lead;
    const lb=holoText(TI[r.type]||r.name,SB[r.type]||'ACTIVE',HT[r.type]||'#4ff5e0');
    lb.scale.set(26,7.3,1);lb.position.set(0,ly,0);fx.add(lb);fx.userData.lb=lb;
    r.line.material.color.setHex(tc);
    if(r.arrows)for(const a of r.arrows){a.scale.setScalar(2.4);a.material.color.setHex(tc);a.material.opacity=.95;}
  });
  if(ART.robotFx)ART.robotFx.forEach(function(g,k){const rr=NEXT.robots[k];if(rr)g.material.color.setHex(CT[rr.type]||0x4ff5e0);});
  RB.group.visible=false;scene.add(RB.group);
}
function robotV3Update(dt,t){
  const RB=window.__rbB;if(!RB||!RB.group)return;
  const mode=NEXT.mode,local=mode==='local',robots=mode==='robots',show=!local;
  RB.group.visible=show;
  for(let i=0;i<NEXT.robots.length;i++){
    const r=NEXT.robots[i],fx=r.rbfx;if(!fx)continue;
    const ud=fx.userData,gud=r.g.userData;
    fx.position.set(r.g.position.x,0,r.g.position.z);
    ud.pil.material.opacity=.62+.2*Math.sin(t*2.1+i*1.7);
    ud.pil.scale.setScalar(1+.05*Math.sin(t*1.8+i));
    ud.be.position.y=9.5+Math.sin(t*2.6+i*1.3)*1.1;
    ud.be.rotation.y+=dt*2.4;
    ud.be.scale.setScalar(1+.18*Math.sin(t*3.4+i*2.1));
    ud.fl.scale.setScalar(.85+.22*Math.sin(t*3.2+i*1.6));
    ud.r1.material.opacity=.6+.22*Math.sin(t*3+i*1.1);
    ud.r2.scale.setScalar(1+.07*Math.sin(t*2.4+i*1.9));
    ud.arc.rotation.z+=dt*(.55+i*.08);
    ud.arc.scale.setScalar(1+.12*Math.sin(t*3+i));
    ud.lead.material.opacity=.4+.18*Math.sin(t*2.6+i);
    // 名牌按相机距离淡出/缩小：贴近镜头时（如 closeup/巡检机位）不再变成遮幅巨牌
    if(ud.lb){var _d=Math.sqrt((camera.position.x-r.g.position.x)*(camera.position.x-r.g.position.x)+(camera.position.y-14)*(camera.position.y-14)+(camera.position.z-r.g.position.z)*(camera.position.z-r.g.position.z));var _k=Math.min(1,Math.max(0,(_d-80)/90));ud.lb.material.opacity=_k;ud.lb.visible=_k>0.03;ud.lb.scale.set(26*(0.55+0.45*_k),7.3*(0.55+0.45*_k),1);
}
    if(gud.ring)gud.ring.visible=false;
    if(gud.label)gud.label.visible=false;
    if(gud.lead)gud.lead.visible=false;
    if(gud.pillar)gud.pillar.visible=false;
    r.line.visible=show;
    r.line.material.opacity=robots?.9:.45;
    if(r.arrows){const n=r.arrows.length;for(let k=0;k<n;k++){const a=r.arrows[k];a.visible=show;
      if(show&&!robots){const u=(r.t*4+k/n)%1;const p2=r.curve.getPointAt(u,RB.p),q2=r.curve.getPointAt((u+.005)%1,RB.q);
        a.position.copy(p2);a.position.y=1.1;RB.q.sub(p2);
        if(RB.q.lengthSq()>1e-6){RB.q.normalize();a.quaternion.setFromUnitVectors(RB.up,RB.q);}}}}
  }
  if(ART.robotFx)for(let k=0;k<ART.robotFx.length;k++){const g=ART.robotFx[k];g.visible=show;if(show)g.material.opacity=.42+.25*Math.sin(t*2.4+k*1.3);}
}
/* ---------- 本轮钩子：脑连线增强 / 机器人增强 / 总览叠加（三个补丁各改各的桩） ---------- */
function brainLinkInit(){
// ---- patch A: 两级脑连线增强 ----
var BL=window.BL=window.BL||{};BL.halos=[];BL.cores=[];BL.glows=[];BL.rings=[];BL.flashV=[];BL.off=[];BL.prevU=[];
BL._p=new THREE.Vector3();BL._c=new THREE.Color();BL._w=new THREE.Color(0xffffff);
if(typeof VIEWS!=='undefined'){VIEWS.brain.p=[52,132,290];VIEWS.brain.t=[-42,32,42];}
BL.hubLabel=null;if(NEXT.core){for(var hc=0;hc<NEXT.core.g.children.length;hc++){var hch=NEXT.core.g.children[hc];if(hch.isSprite){BL.hubLabel=hch;break;}}}
var rc=document.createElement('canvas');rc.width=rc.height=128;
var rg2=rc.getContext('2d');rg2.strokeStyle='rgba(255,255,255,1)';rg2.lineWidth=6;rg2.shadowColor='rgba(255,255,255,.9)';rg2.shadowBlur=14;
rg2.beginPath();rg2.arc(64,64,42,0,Math.PI*2);rg2.stroke();rg2.stroke();
BL.ringTex=new THREE.CanvasTexture(rc);BL.ringTex.colorSpace=THREE.SRGBColorSpace;
var NL=NEXT.flows.length;
for(var i=0;i<NL;i++){
  var f=NEXT.flows[i];
  var core=new THREE.Mesh(new THREE.TubeGeometry(f.curve,64,.18,6,false),new THREE.MeshBasicMaterial({color:f.u.color,transparent:true,opacity:.78,depthWrite:false,fog:false}));
  core.visible=false;scene.add(core);BL.cores.push(core);
  var halo=new THREE.Mesh(new THREE.TubeGeometry(f.curve,48,.6,6,false),new THREE.MeshBasicMaterial({color:f.u.color,transparent:true,opacity:.2,blending:THREE.AdditiveBlending,depthWrite:false,fog:false}));
  halo.visible=false;scene.add(halo);BL.halos.push(halo);
  var glow=new THREE.Sprite(new THREE.SpriteMaterial({map:DOT_TEX,color:f.u.color,transparent:true,opacity:.5,blending:THREE.AdditiveBlending,depthWrite:false,fog:false}));
  glow.position.set(f.u.x,f.u.y+1.2,f.u.z);glow.scale.set(10,10,1);glow.visible=false;scene.add(glow);BL.glows.push(glow);
  var ring=new THREE.Sprite(new THREE.SpriteMaterial({map:BL.ringTex,color:f.u.color,transparent:true,opacity:0,blending:THREE.AdditiveBlending,depthWrite:false,fog:false}));
  ring.position.set(-118,45.5,82);ring.scale.set(8,8,1);ring.visible=false;scene.add(ring);BL.rings.push(ring);
  f._ringT=1;BL.flashV.push(0);
  for(var j=0;j<3;j++){BL.off.push(j/3+i*.11);BL.prevU.push(j/3+i*.11);}
  BL.off.push(.62+i*.11);BL.prevU.push(.62+i*.11);
}
var DN=28,dpos=new Float32Array(NL*DN*3),dcol=new Float32Array(NL*DN*3);
for(var i=0;i<NL;i++){BL._c.setHex(NEXT.flows[i].u.color);
  for(var j=0;j<DN;j++){var k=(i*DN+j)*3;dcol[k]=BL._c.r;dcol[k+1]=BL._c.g;dcol[k+2]=BL._c.b;}}
var dg=new THREE.BufferGeometry();
dg.setAttribute('position',new THREE.BufferAttribute(dpos,3).setUsage(THREE.DynamicDrawUsage));
dg.setAttribute('color',new THREE.BufferAttribute(dcol,3));
BL.dots=new THREE.Points(dg,new THREE.PointsMaterial({map:DOT_TEX,vertexColors:true,size:2.3,transparent:true,opacity:.95,blending:THREE.AdditiveBlending,depthWrite:false,fog:false,sizeAttenuation:true}));
BL.dots.frustumCulled=false;BL.dots.visible=false;scene.add(BL.dots);BL.DN=DN;
var PN=4,TN=3,ppos=new Float32Array(NL*PN*TN*3),pcol=new Float32Array(NL*PN*TN*3);
var AMB=new THREE.Color(0xeac77e),tmpc=new THREE.Color();
var wm=[.8,.35,.12];
for(var i=0;i<NL;i++){BL._c.setHex(NEXT.flows[i].u.color);
  for(var j=0;j<PN;j++){for(var s=0;s<TN;s++){var k=((i*PN+j)*TN+s)*3;
    if(j<PN-1){tmpc.copy(BL._c).lerp(BL._w,wm[s]);}else{tmpc.copy(AMB).lerp(BL._w,.3).multiplyScalar(.6);}
    pcol[k]=tmpc.r;pcol[k+1]=tmpc.g;pcol[k+2]=tmpc.b;}}}
var pg=new THREE.BufferGeometry();
pg.setAttribute('position',new THREE.BufferAttribute(ppos,3).setUsage(THREE.DynamicDrawUsage));
pg.setAttribute('color',new THREE.BufferAttribute(pcol,3));
BL.pulses=new THREE.Points(pg,new THREE.PointsMaterial({map:DOT_TEX,vertexColors:true,size:4.6,transparent:true,opacity:.95,blending:THREE.AdditiveBlending,depthWrite:false,fog:false,sizeAttenuation:true}));
BL.pulses.frustumCulled=false;BL.pulses.visible=false;scene.add(BL.pulses);BL.PN=PN;BL.TN=TN;
var fpos=new Float32Array(NL*3),fcol=new Float32Array(NL*3);
for(var i=0;i<NL;i++){var a=i*2.39996,el=.42+.14*(i%3);
  fpos[i*3]=-118+Math.sin(a)*Math.cos(el)*6.4;fpos[i*3+1]=42+Math.sin(el)*6.4;fpos[i*3+2]=82+Math.cos(a)*Math.cos(el)*6.4;}
var fg=new THREE.BufferGeometry();
fg.setAttribute('position',new THREE.BufferAttribute(fpos,3));
fg.setAttribute('color',new THREE.BufferAttribute(fcol,3).setUsage(THREE.DynamicDrawUsage));
BL.flash=new THREE.Points(fg,new THREE.PointsMaterial({map:DOT_TEX,vertexColors:true,size:7,transparent:true,opacity:.95,blending:THREE.AdditiveBlending,depthWrite:false,fog:false,sizeAttenuation:true}));
BL.flash.frustumCulled=false;BL.flash.visible=false;scene.add(BL.flash);
BL.shell=new THREE.Mesh(new THREE.SphereGeometry(8.8,32,20),new THREE.MeshBasicMaterial({color:0x8fe8d6,transparent:true,opacity:.14,blending:THREE.AdditiveBlending,depthWrite:false,fog:false}));
BL.shell.position.set(-118,42,82);BL.shell.visible=false;scene.add(BL.shell);
}
function brainLinkUpdate(dt,t){
// ---- patch A: 两级脑连线增强(逐帧兜底, 模式切换后自动恢复) ----
if(!BL.dots)return;
var m=NEXT.mode,brain=m==='brain',ov=m==='overview',enh=brain||ov;
var NL=NEXT.flows.length;
if(!enh){
  for(var i=0;i<NL;i++){
    BL.cores[i].visible=false;BL.halos[i].visible=false;BL.glows[i].visible=false;BL.rings[i].visible=false;
    var f=NEXT.flows[i];f.cage.scale.setScalar(1);f.label.scale.set(13.5,3.8,1);
  }
  BL.dots.visible=false;BL.pulses.visible=false;BL.flash.visible=false;BL.shell.visible=false;
  if(NEXT.core){NEXT.core.wire.material.opacity=.23;NEXT.core.orb.material.emissiveIntensity=.8;}
  return;
}
BL.dots.visible=true;BL.pulses.visible=true;BL.flash.visible=brain;BL.shell.visible=true;
BL.dots.material.size=brain?2.7:2.0;BL.dots.material.opacity=brain?.95:.75;
BL.pulses.material.size=brain?4.6:3.2;BL.pulses.material.opacity=brain?.95:.6;
BL.shell.material.opacity=(brain?.11:.045)+.05*Math.sin(t*1.6);
BL.shell.scale.setScalar(1+.035*Math.sin(t*1.15));
if(NEXT.core){
  NEXT.core.wire.material.opacity=brain?.42:.28;
  NEXT.core.orb.material.emissiveIntensity=brain?1.1:.85;
  if(BL.hubLabel)BL.hubLabel.scale.set(brain?24:18,brain?6.8:5.1,1);
  if(brain)NEXT.core.g.scale.setScalar(1.13+.025*Math.sin(t*2.1));
}
var darr=BL.dots.geometry.attributes.position.array;
var parr=BL.pulses.geometry.attributes.position.array;
var fa=BL.flash.geometry.attributes.color.array;
for(var i=0;i<NL;i++){
  var f=NEXT.flows[i];
  f.pts.visible=false;
  var core=BL.cores[i],halo=BL.halos[i],glow=BL.glows[i],ring=BL.rings[i];
  core.visible=true;core.material.color.setHex(f.u.color);core.material.opacity=brain?.85:.48;
  halo.visible=true;halo.material.color.setHex(f.u.color);halo.material.opacity=brain?.24:.09;
  f.tube.visible=true;f.tube.material.color.setHex(f.u.color);f.tube.material.opacity=brain?.45:.24;
  glow.visible=true;glow.material.color.setHex(f.u.color);glow.material.opacity=(brain?.48:.24)+.14*Math.sin(t*2.6+f.phase);
  if(brain){f.label.scale.set(16.5,4.6,1);f.cage.scale.setScalar(1+.08*Math.sin(t*3+f.phase));}
  else{f.label.scale.set(13.5,3.8,1);f.cage.scale.setScalar(1);}
  if(f._ringT<1){
    f._ringT=Math.min(1,f._ringT+dt*1.5);
    var e=1-Math.pow(1-f._ringT,2);
    ring.visible=true;ring.material.color.setHex(f.u.color);ring.material.opacity=(1-e)*(brain?.95:.5);
    var sc=12+28*e;ring.scale.set(sc,sc,1);
  }else{ring.visible=false;}
  var k=i*BL.DN*3;
  for(var j=0;j<BL.DN;j++){
    var u=(t*.16+j/BL.DN+f.phase*.05)%1;
    f.curve.getPoint(u,BL._p);
    darr[k]=BL._p.x;darr[k+1]=BL._p.y;darr[k+2]=BL._p.z;k+=3;
  }
  var pk=i*BL.PN*BL.TN*3;
  for(var j=0;j<BL.PN;j++){
    var idx=i*BL.PN+j,u2;
    if(j<BL.PN-1){u2=(t*.34+BL.off[idx])%1;if(u2<BL.prevU[idx]-.5){f._ringT=0;BL.flashV[i]=1;}}
    else{u2=1-((t*.25+BL.off[idx])%1);}
    BL.prevU[idx]=u2;
    for(var q=0;q<BL.TN;q++){
      var uu=j<BL.PN-1?Math.max(0,u2-q*.045):Math.min(1,u2+q*.045);
      f.curve.getPoint(uu,BL._p);
      parr[pk]=BL._p.x;parr[pk+1]=BL._p.y;parr[pk+2]=BL._p.z;pk+=3;
    }
  }
  BL.flashV[i]=Math.max(0,BL.flashV[i]-dt*1.4);
  var fv=BL.flashV[i]*(brain?1:.5);
  BL._c.setHex(f.u.color).lerp(BL._w,.65).multiplyScalar(fv);
  fa[i*3]=BL._c.r;fa[i*3+1]=BL._c.g;fa[i*3+2]=BL._c.b;
}
BL.dots.geometry.attributes.position.needsUpdate=true;
BL.pulses.geometry.attributes.position.needsUpdate=true;
BL.flash.geometry.attributes.color.needsUpdate=true;
}
function robotsXInit(){
  if(window.__rxB)return;
  var X=window.__rxB={group:new THREE.Group(),pins:new THREE.Group(),pinsArr:[],humans:[],tex:null,base:5};
  scene.add(X.group);scene.add(X.pins);
  // ---- 光柱渐变贴图（与 v3 同款自下而上渐隐） ----
  var cv=document.createElement('canvas');cv.width=16;cv.height=128;
  var cx=cv.getContext('2d');var gr=cx.createLinearGradient(0,128,0,0);
  gr.addColorStop(0,'rgba(255,255,255,.95)');gr.addColorStop(.4,'rgba(255,255,255,.42)');gr.addColorStop(1,'rgba(255,255,255,0)');
  cx.fillStyle=gr;cx.fillRect(0,0,16,128);
  X.tex=new THREE.CanvasTexture(cv);X.tex.colorSpace=THREE.SRGBColorSpace;
  var HC=0x5fe6ff,HS='#5fe6ff';
  var bodyMat=new THREE.MeshStandardMaterial({color:0xbfc7cc,metalness:.6,roughness:.38});
  var jointMat=new THREE.MeshStandardMaterial({color:0x1d2b33,metalness:.4,roughness:.8});
  var glowMat=new THREE.MeshBasicMaterial({color:HC});
  var sp=function(r,x,y,z){var m=new THREE.Mesh(new THREE.SphereGeometry(r,10,8),jointMat);m.position.set(x,y,z);return m;};
  // ---- 人形本体：正脸朝 +X（与现有机器人 lookAt+rotateY(PI/2) 约定一致） ----
  function buildHumanoid(){
    var g=new THREE.Group(),rig=new THREE.Group();g.add(rig);
    var legL=new THREE.Group(),legR=new THREE.Group();
    legL.position.set(0,2.08,.5);legR.position.set(0,2.08,-.5);
    function leg(grp,side){
      grp.add(line3([0,0,0],[0,-1.14,.02*side],.155,bodyMat));
      grp.add(sp(.18,0,-1.14,.02*side));
      grp.add(line3([0,-1.14,.02*side],[0,-1.86,.06*side],.12,jointMat));
      grp.add(bx(.74,.16,.36,jointMat,.1,-1.98,.06*side));
      grp.add(bx(.2,.1,.38,glowMat,.34,-1.9,.06*side));
    }
    leg(legL,1);leg(legR,-1);rig.add(legL,legR);
    rig.add(bx(.92,.44,.92,jointMat,0,2.3,0));
    rig.add(sp(.21,0,2.56,0));
    rig.add(bx(1.06,1.36,.86,bodyMat,0,3.32,0));
    rig.add(bx(.14,.62,.52,glowMat,.54,3.36,0));           // 胸前状态灯
    rig.add(bx(.3,.92,.62,jointMat,-.64,3.42,0));          // 背部电源包
    rig.add(line3([-.64,3.88,0],[-.78,4.3,0],.035,jointMat));
    var tip=new THREE.Mesh(new THREE.SphereGeometry(.1,8,6),glowMat);tip.position.set(-.78,4.36,0);rig.add(tip);
    var armL=new THREE.Group(),armR=new THREE.Group();
    armL.position.set(0,3.98,.6);armR.position.set(0,3.98,-.6);
    function arm(grp,scan){
      grp.add(sp(.24,0,0,0));
      grp.add(line3([0,0,0],[0,-.88,-.05],.135,bodyMat));
      grp.add(sp(.17,0,-.88,-.05));
      grp.add(line3([0,-.88,-.05],[.3,-1.58,-.02],.11,jointMat));
      grp.add(sp(.15,.3,-1.58,-.02));
      if(scan){grp.add(bx(.24,.16,.32,jointMat,.44,-1.62,-.02));grp.add(bx(.1,.18,.06,glowMat,.57,-1.62,-.02));}
    }
    arm(armL,false);arm(armR,true);rig.add(armL,armR);
    rig.add(cy(.11,.24,jointMat,0,4.14,0,10));
    rig.add(bx(.62,.54,.6,bodyMat,0,4.52,0));
    rig.add(bx(.1,.2,.42,glowMat,.32,4.54,0));             // 面罩条
    rig.add(bx(.1,.14,.2,jointMat,.32,4.72,0));            // 额部传感器
    var beacon=cy(.1,.34,glowMat,0,4.98,0,10);rig.add(beacon);
    g.scale.setScalar(1.6);
    g.userData.type='humanoid';g.userData.beacon=beacon;
    g.userData.ring=new THREE.Object3D();g.userData.ring.visible=false;
    g.userData.label=new THREE.Object3D();g.userData.label.visible=false;
    g.userData.lead=new THREE.Object3D();g.userData.lead.visible=false;
    g.userData.pillar=new THREE.Object3D();g.userData.pillar.visible=false;
    g.userData.rig=rig;g.userData.legL=legL;g.userData.legR=legR;g.userData.armL=armL;g.userData.armR=armR;
    return g;
  }
  // ---- v3 同款特效组：地面光环 + 光柱 + 顶珠 + 名牌（robotV3Init 已跑过，新人形需自建） ----
  var ringGeo1=new THREE.RingGeometry(5.0,5.9,48),ringGeo2=new THREE.RingGeometry(6.9,8.0,48),arcGeo=new THREE.RingGeometry(9.3,10.3,64,1,0,4.3);
  var pilGeo=new THREE.CylinderGeometry(3.2,1.6,64,18,1,true);
  var beGeo=new THREE.OctahedronGeometry(1.15,0),flGeo=new THREE.SphereGeometry(1.5,12,10),leadGeo=new THREE.CylinderGeometry(.09,.09,1,6);
  function buildFx(r,lblH,labelTxt){
    var fx=new THREE.Group();X.group.add(fx);r.rbfxOwn=fx;
    var ud=fx.userData;
    var mk=function(geo,op){var m=new THREE.Mesh(geo,new THREE.MeshBasicMaterial({color:HC,transparent:true,opacity:op,blending:THREE.AdditiveBlending,depthWrite:false,side:THREE.DoubleSide}));m.rotation.x=-Math.PI/2;m.position.y=.55;fx.add(m);return m;};
    ud.r1=mk(ringGeo1,.8);ud.r2=mk(ringGeo2,.42);
    ud.arc=mk(arcGeo,.3);ud.arc.position.y=.62;
    ud.pil=new THREE.Mesh(pilGeo,new THREE.MeshBasicMaterial({map:X.tex,color:HC,transparent:true,opacity:.8,blending:THREE.AdditiveBlending,depthWrite:false,side:THREE.DoubleSide}));
    ud.pil.position.y=32;fx.add(ud.pil);
    ud.fl=new THREE.Mesh(flGeo,new THREE.MeshBasicMaterial({color:HC,transparent:true,opacity:.65,blending:THREE.AdditiveBlending,depthWrite:false}));
    ud.fl.position.y=64;fx.add(ud.fl);
    ud.be=new THREE.Mesh(beGeo,new THREE.MeshBasicMaterial({color:HC,transparent:true,opacity:.95,blending:THREE.AdditiveBlending,depthWrite:false}));
    ud.be.position.y=9.5;fx.add(ud.be);
    var ly=lblH,len=Math.max(ly-9.4,2);
    ud.lead=new THREE.Mesh(leadGeo,new THREE.MeshBasicMaterial({color:HC,transparent:true,opacity:.5,blending:THREE.AdditiveBlending,depthWrite:false}));
    ud.lead.scale.y=len;ud.lead.position.y=5.5+len/2;fx.add(ud.lead);
    ud.lb=holoText(labelTxt,'HUMANOID PATROL · ACTIVE',HS);
    ud.lb.scale.set(26,7.3,1);ud.lb.position.set(0,ly,0);fx.add(ud.lb);
    return fx;
  }
  // ---- 新增两台人形巡检机器人（push 进 NEXT.robots，字段与既有 5 台契约一致） ----
  var specs=[
    {type:'humanoid',name:'人形巡检机器人 H-01',route:[[-18,33],[28,33],[74,33],[96,38],[96,44],[48,44],[0,44],[-18,38]],speed:.015,phase:.38,ly:18},
    {type:'humanoid',name:'人形巡检机器人 H-06',route:[[10,36],[10,62],[10,76],[44,76],[66,64],[66,42],[36,34]],speed:.013,phase:.78,ly:22}
  ];
  for(var i=0;i<specs.length;i++){
    var s=specs[i],g=buildHumanoid();
    scene.add(g);g.userData.facility=s.name;NEXT.pickables.push(g);
    var pts=s.route.map(function(p){return new THREE.Vector3(p[0],.46,p[1]);});
    var curve=new THREE.CatmullRomCurve3(pts,true,'catmullrom',.08);
    var line=new THREE.Mesh(new THREE.TubeGeometry(curve,100,.14,5,true),new THREE.MeshBasicMaterial({color:HC,transparent:true,opacity:.58,depthWrite:false}));
    line.visible=false;scene.add(line);
    var r={type:s.type,name:s.name,speed:s.speed,phase:s.phase,g:g,curve:curve,line:line,t:s.phase,route:s.route};
    NEXT.robots.push(r);
    var fx=buildFx(r,s.ly,s.name);
    g.userData.facility=s.name;
    // 路径流动箭头（与既有 5 台同构，交由 updateNext / robotV3Update / artModesUpdate 驱动）
    r.arrows=[];
    for(var k=0;k<6;k++){var cone=new THREE.Mesh(new THREE.ConeGeometry(.38,1.05,4),new THREE.MeshBasicMaterial({color:HC,transparent:true,opacity:.95,depthWrite:false}));cone.scale.setScalar(2.4);cone.visible=false;ART.arrows.add(cone);r.arrows.push(cone);}
    X.humans.push({r:r,fx:fx,ph:s.phase*6.28,legL:g.userData.legL,legR:g.userData.legR,armL:g.userData.armL,armR:g.userData.armR,rig:g.userData.rig});
  }
  // ---- 总览定位钉：7 台机器人各一枚（高空倒锥 + 菱形 + 垂线 + 下行点名环），仅 overview 显示 ----
  var PTC={quadruped:0x4ff5e0,amr:0x57b8ff,warehouse:0x7df7a8,maintenance:0xffd25e,special:0xff9a52,humanoid:HC};
  var PH=[70,78,74,84,80,88,92];
  var pinLineGeo=new THREE.CylinderGeometry(.13,.13,1,6),pinConeGeo=new THREE.ConeGeometry(1.9,3.6,4),pinOctGeo=new THREE.OctahedronGeometry(1.15,0),pinRingGeo=new THREE.TorusGeometry(1.5,.08,6,28);
  for(var p=0;p<NEXT.robots.length&&p<7;p++){
    var rr=NEXT.robots[p],tc=PTC[rr.type]||HC,h=PH[p]||76;
    var pg=new THREE.Group();
    var lm=new THREE.Mesh(pinLineGeo,new THREE.MeshBasicMaterial({color:tc,transparent:true,opacity:.45,blending:THREE.AdditiveBlending,depthWrite:false}));
    lm.scale.y=h-3;lm.position.y=1.5+(h-3)/2;pg.add(lm);
    var cm=new THREE.Mesh(pinConeGeo,new THREE.MeshBasicMaterial({color:tc,transparent:true,opacity:.85,blending:THREE.AdditiveBlending,depthWrite:false}));
    cm.rotation.x=Math.PI;cm.position.y=h;pg.add(cm);
    var om=new THREE.Mesh(pinOctGeo,new THREE.MeshBasicMaterial({color:tc,transparent:true,opacity:.9,blending:THREE.AdditiveBlending,depthWrite:false}));
    om.position.y=h+2.7;pg.add(om);
    var rm=new THREE.Mesh(pinRingGeo,new THREE.MeshBasicMaterial({color:tc,transparent:true,opacity:.55,blending:THREE.AdditiveBlending,depthWrite:false}));
    rm.rotation.x=Math.PI/2;pg.add(rm);
    X.pins.add(pg);X.pinsArr.push({g:pg,cone:cm,oct:om,ring:rm,line:lm,h:h,ph:p*1.37});
  }
  // ---- UI：机队 5→7（座舱右面板 + 机器人调度板），仅改 DOM 不动源码 ----
  try{
    var C=window.__cabin;
    if(C&&C.ok){
      var st1=document.querySelector('#cabRight .fstats div b');
      if(st1)st1.textContent='07';
      var fl=document.getElementById('cabFleet');
      if(fl&&!fl.getAttribute('data-hx')){
        fl.setAttribute('data-hx','1');
        var rows=[['H-01','人形巡检','主干道 · 巡线中'],['H-06','人形巡检','装置区 · 巡线中']];
        for(var q=0;q<rows.length;q++){
          var row=document.createElement('div');row.className='frow';
          row.innerHTML='<i class="fdot c0"></i><div class="fmain"><div class="f1"><b>'+rows[q][0]+'</b><span>'+rows[q][1]+'</span><em>'+rows[q][2]+'</em></div><div class="fbar"><i></i></div></div>';
          fl.appendChild(row);
          if(C.bars&&C.bsp&&C.bph){C.bars.push(row.querySelector('.fbar i'));C.bsp.push(.05);C.bph.push(q?.35:.62);}
        }
      }
    }
    var rb=document.getElementById('robotBoard');
    if(rb&&!rb.getAttribute('data-hx')){
      rb.setAttribute('data-hx','1');
      var sm=rb.querySelector('.rbSummary b');if(sm)sm.textContent='07';
      var hd=rb.querySelector('.rbHead b');if(hd)hd.textContent='7 / 7 在线';
      var grid=rb.querySelector('.rbGrid');
      if(grid){
        var add=function(id,em){var d=document.createElement('div');d.innerHTML='<i class="cyan"></i><b>'+id+'</b><span>人形巡检</span><em>'+em+'</em>';grid.appendChild(d);};
        add('H-01','主干道 · 巡线中');add('H-06','装置区 · 巡线中');
      }
    }
  }catch(e){}
}
function robotsXUpdate(dt,t){
  var X=window.__rxB;if(!X)return;
  var mode=NEXT.mode,local=mode==='local',robots=mode==='robots',show=!local;
  X.group.visible=show;
  X.pins.visible=(mode==='overview');
  var i,k;
  for(i=0;i<X.humans.length;i++){
    var h=X.humans[i],r=h.r,fx=h.fx,ud=fx.userData;
    fx.position.set(r.g.position.x,0,r.g.position.z);
    k=X.base+i;
    ud.pil.material.opacity=.62+.2*Math.sin(t*2.1+k*1.7);
    ud.pil.scale.setScalar(1+.05*Math.sin(t*1.8+k));
    ud.be.position.y=9.5+Math.sin(t*2.6+k*1.3)*1.1;
    ud.be.rotation.y+=dt*2.4;
    ud.be.scale.setScalar(1+.18*Math.sin(t*3.4+k*2.1));
    ud.fl.scale.setScalar(.85+.22*Math.sin(t*3.2+k*1.6));
    ud.r1.material.opacity=.6+.22*Math.sin(t*3+k*1.1);
    ud.r2.scale.setScalar(1+.07*Math.sin(t*2.4+k*1.9));
    ud.arc.rotation.z+=dt*(.55+k*.08);
    ud.arc.scale.setScalar(1+.12*Math.sin(t*3+k));
    ud.lead.material.opacity=.4+.18*Math.sin(t*2.6+k);
    if(ud.lb){var dx=camera.position.x-r.g.position.x,dy=camera.position.y-14,dz=camera.position.z-r.g.position.z;
      var d=Math.sqrt(dx*dx+dy*dy+dz*dz),_k=Math.min(1,Math.max(0,(d-80)/90));
      ud.lb.material.opacity=_k;ud.lb.visible=_k>0.03;ud.lb.scale.set(26*(0.55+0.45*_k),7.3*(0.55+0.45*_k),1);}
    r.line.visible=show;
    r.line.material.opacity=robots?.9:.45;
    // 行走摆动：双腿交替、双臂反相，躯干轻微起伏
    var w=Math.sin(t*4.6+h.ph);
    h.legL.rotation.x=w*.3;h.legR.rotation.x=-w*.3;
    h.armL.rotation.x=-w*.24;h.armR.rotation.x=w*.24;
    h.rig.position.y=Math.abs(Math.sin(t*4.6+h.ph))*.09;
  }
  if(X.pins.visible){
    for(i=0;i<X.pinsArr.length;i++){
      var pp=X.pinsArr[i],rr2=NEXT.robots[i];
      if(!rr2)continue;
      pp.g.position.set(rr2.g.position.x,0,rr2.g.position.z);
      pp.line.material.opacity=.3+.14*Math.sin(t*1.6+pp.ph*2);
      pp.cone.material.opacity=.7+.25*Math.sin(t*2.2+pp.ph*3);
      pp.oct.rotation.y+=dt*.9;
      pp.oct.position.y=pp.h+2.7+Math.sin(t*1.8+pp.ph)*.5;
      var fr=(t*.42+pp.ph)%1;
      pp.ring.position.y=3+(pp.h-3)*(1-fr);
      pp.ring.material.opacity=.55*(1-fr)+.08;
      pp.ring.scale.setScalar(1+fr*.6);
    }
  }
}

function overviewFXInit(){
  // C: 总览默认机位重新构图——中枢大脑(西端)收进中央可视区,机位略拉近
  VIEWS.overview.p=[275,230,330];VIEWS.overview.t=[10,18,62];
  const bx=-118,by=42,bz=82;
  const g=new THREE.Group();window.__ovFX={g,pulses:[],caps:[],pillars:[],halo1:null,halo2:null,beam:null};
  // 大脑:脑心高度双层光环(地面版会被罐区遮挡,挂在 y=42 与脑同层)
  const h1=new THREE.Mesh(new THREE.RingGeometry(12.6,14.2,64),new THREE.MeshBasicMaterial({color:0x5fd7c8,transparent:true,opacity:.42,blending:THREE.AdditiveBlending,depthWrite:false,side:THREE.DoubleSide}));
  h1.rotation.x=-Math.PI/2;h1.position.set(bx,by,bz);g.add(h1);window.__ovFX.halo1=h1;
  const h2=new THREE.Mesh(new THREE.RingGeometry(16.4,17,64),new THREE.MeshBasicMaterial({color:0xeab663,transparent:true,opacity:.3,blending:THREE.AdditiveBlending,depthWrite:false,side:THREE.DoubleSide}));
  h2.rotation.x=-Math.PI/2;h2.position.set(bx,by,bz);g.add(h2);window.__ovFX.halo2=h2;
  // 大脑:空中广播脉冲圈(雷达波从大脑扫向全厂=小脑方向)
  for(let i=0;i<2;i++){
    const pr=new THREE.Mesh(new THREE.RingGeometry(58,60,64),new THREE.MeshBasicMaterial({color:0x7ce0cd,transparent:true,opacity:0,blending:THREE.AdditiveBlending,depthWrite:false,side:THREE.DoubleSide}));
    pr.rotation.x=-Math.PI/2;pr.position.set(bx,by-2,bz);g.add(pr);window.__ovFX.pulses.push(pr);
  }
  // 大脑:竖直引导光柱(远机位锚定,贯穿地面到脑心)
  const beam=new THREE.Mesh(new THREE.CylinderGeometry(1.8,3,42,16,1,true),new THREE.MeshBasicMaterial({color:0x6fdacd,transparent:true,opacity:.18,blending:THREE.AdditiveBlending,depthWrite:false,side:THREE.DoubleSide}));
  beam.position.set(bx,21,bz);g.add(beam);window.__ovFX.beam=beam;
  // 7 小脑:定位光柱+顶部信标(总览默认脑节点隐藏,此层补出两级脑架构)
  UNIT_DEFS.forEach((u,i)=>{
    const h=u.y+10;
    const pillar=new THREE.Mesh(new THREE.CylinderGeometry(.6,.95,h,6,1,true),new THREE.MeshBasicMaterial({color:u.color,transparent:true,opacity:.2,blending:THREE.AdditiveBlending,depthWrite:false,side:THREE.DoubleSide}));
    pillar.position.set(u.x,h*.5,u.z);g.add(pillar);window.__ovFX.pillars.push(pillar);
    const cap=new THREE.Mesh(new THREE.OctahedronGeometry(1.6,0),new THREE.MeshBasicMaterial({color:u.color,transparent:true,opacity:.95,blending:THREE.AdditiveBlending,depthWrite:false}));
    cap.position.set(u.x,u.y,u.z);g.add(cap);window.__ovFX.caps.push(cap);
  });
  g.visible=false;scene.add(g);
}


function overviewFXUpdate(dt,t){
  const F=window.__ovFX;if(!F)return;
  const on=NEXT.mode==='overview';
  if(F.g.visible!==on)F.g.visible=on;
  if(!on)return;
  F.halo1.rotation.z+=dt*.25;F.halo1.material.opacity=.34+.1*Math.sin(t*1.1);
  F.halo2.rotation.z-=dt*.18;F.halo2.material.opacity=.22+.09*Math.sin(t*.9+1.7);
  F.beam.material.opacity=.14+.06*Math.sin(t*.8);
  for(let i=0;i<F.pulses.length;i++){
    const u=(t*.2+i*.5)%1,s=.3+u*1.9;F.pulses[i].scale.setScalar(s);
    F.pulses[i].material.opacity=(1-u)*.5;
  }
  for(let i=0;i<F.caps.length;i++){
    const c=F.caps[i];c.rotation.y=t*.9+i*1.3;c.position.y=UNIT_DEFS[i].y+.6+Math.sin(t*1.5+i)*.7;
    F.pillars[i].material.opacity=.16+.07*Math.sin(t*1.3+i*.8);
  }
}

/* ---------- 本轮钩子：设备详情卡 / 机器人类型-作业匹配 ---------- */
function detailInit(){
  if(window.__detail)return;
  var D=window.__detail={key:undefined,lost:undefined,render:function(){}};
  // 隐藏旧 #inspector（座舱样式曾把它移到底部中央；资料展示统一交给 detailCard）
  var st=document.createElement('style');st.id='detailCardStyle';
  st.textContent='#inspector{display:none!important}'
   +'#detailCard{position:fixed;left:50%;bottom:76px;transform:translateX(-50%) translateY(10px);box-sizing:border-box;width:440px;max-width:calc(100vw - 32px);max-height:min(60vh,560px);overflow-y:auto;overflow-x:hidden;z-index:16;padding:15px 18px 13px;background:linear-gradient(178deg,rgba(8,18,31,.95),rgba(5,11,20,.93));border:1px solid rgba(79,227,255,.36);border-radius:2px;box-shadow:0 14px 44px rgba(0,0,0,.6),0 0 22px rgba(79,227,255,.12);backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);color:#d9edf6;font-family:"Microsoft YaHei",sans-serif;opacity:0;pointer-events:none;transition:opacity .22s,transform .22s;user-select:none;-webkit-user-select:none}'
   +'#detailCard.show{opacity:1;pointer-events:auto;transform:translateX(-50%) translateY(0)}'
   +'#detailCard:before{content:"";position:absolute;left:-1px;top:-1px;width:14px;height:14px;border-left:2px solid #4fe3ff;border-top:2px solid #4fe3ff;pointer-events:none}'
   +'#detailCard:after{content:"";position:absolute;right:-1px;bottom:-1px;width:14px;height:14px;border-right:2px solid #4fe3ff;border-bottom:2px solid #4fe3ff;pointer-events:none}'
   +'#detailCard::-webkit-scrollbar{width:4px}#detailCard::-webkit-scrollbar-thumb{background:rgba(79,227,255,.28)}'
   +'#detailCard .dClose{position:absolute;right:8px;top:8px;width:26px;height:26px;background:rgba(79,227,255,.07);border:1px solid rgba(79,227,255,.3);color:#9fc6d8;font:400 15px/22px Bahnschrift,"Microsoft YaHei";cursor:pointer;text-align:center;padding:0;border-radius:2px}'
   +'#detailCard .dClose:hover{color:#fff;border-color:#4fe3ff;box-shadow:0 0 10px rgba(79,227,255,.3)}'
   +'#detailCard .dEyebrow{font:500 9px Bahnschrift;letter-spacing:2.6px;color:#4fe3ff;margin-bottom:7px;padding-right:30px}'
   +'#detailCard h3{margin:0;font:600 17px/1.3 "Microsoft YaHei";color:#eef8ff;letter-spacing:1px;padding-right:30px;text-shadow:0 0 14px rgba(79,227,255,.3)}'
   +'#detailCard .dChips{display:flex;gap:6px;flex-wrap:wrap;margin:8px 0 10px}'
   +'#detailCard .dChips span{font:500 10px "Microsoft YaHei";letter-spacing:.5px;padding:3px 8px;border:1px solid rgba(79,227,255,.25);color:#9fd3e6;background:rgba(79,227,255,.05);border-radius:2px;white-space:nowrap}'
   +'#detailCard .dChips span.amber{border-color:rgba(255,180,77,.4);color:#ffcf8a;background:rgba(255,180,77,.07)}'
   +'#detailCard .dChips span.green{border-color:rgba(70,232,138,.35);color:#7fe8ae;background:rgba(70,232,138,.06)}'
   +'#detailCard .dKpis{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin-bottom:10px}'
   +'#detailCard .dKpis div{background:rgba(79,227,255,.05);border:1px solid rgba(79,227,255,.16);padding:7px 9px 6px;position:relative;min-width:0}'
   +'#detailCard .dKpis div:before{content:"";position:absolute;right:-1px;bottom:-1px;width:6px;height:6px;border-right:1px solid rgba(79,227,255,.5);border-bottom:1px solid rgba(79,227,255,.5)}'
   +'#detailCard .dKpis .k{font:400 9px "Microsoft YaHei";color:#6496b4;letter-spacing:1px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}'
   +'#detailCard .dKpis .v{margin-top:3px;font:600 13px/1.25 Bahnschrift,"Microsoft YaHei";color:#8fd8ff;text-shadow:0 0 10px rgba(60,190,255,.4);word-break:break-all}'
   +'#detailCard .dSec{font:600 11px "Microsoft YaHei";color:#8fd4e8;letter-spacing:2px;display:flex;align-items:center;gap:7px;margin:10px 0 6px}'
   +'#detailCard .dSec:before{content:"";width:3px;height:10px;background:#4fe3ff;box-shadow:0 0 7px #4fe3ff;flex:none}'
   +'#detailCard .dSec em{font:400 7.5px Bahnschrift;color:#4c7d95;letter-spacing:1.6px;margin-left:auto;font-style:normal}'
   +'#detailCard p{margin:0 0 6px;font:400 11.5px/1.75 "Microsoft YaHei";color:#adc9d4}'
   +'#detailCard .dBrain{border:1px solid rgba(79,227,255,.14);background:rgba(79,227,255,.04);padding:8px 10px;margin:2px 0 4px}'
   +'#detailCard .dBrain b{font:600 11.5px "Microsoft YaHei";color:#d9edf6}'
   +'#detailCard .dBrain .tag{font:400 8.5px Bahnschrift;color:#ffb44d;letter-spacing:1px;margin-left:7px}'
   +'#detailCard .dBrain p{margin:5px 0 0;font-size:10.5px;color:#9dc3d0;line-height:1.7}'
   +'#detailCard .dState{display:flex;align-items:center;gap:7px;margin-top:7px;font:500 10px "Microsoft YaHei";color:#7fe8ae;border-top:1px solid rgba(255,255,255,.08);padding-top:7px}'
   +'#detailCard .dState i{width:6px;height:6px;border-radius:50%;background:#46e88a;box-shadow:0 0 8px rgba(70,232,138,.9);flex:none}'
   +'#detailCard .dState.loc{color:#ffcf8a}#detailCard .dState.loc i{background:#ffb44d;box-shadow:0 0 8px rgba(255,180,77,.8)}'
   +'#detailCard .dRel{display:grid;grid-template-columns:1fr 1fr;gap:5px 12px}'
   +'#detailCard .dRel div{display:flex;gap:6px;align-items:baseline;font:400 10.5px "Microsoft YaHei";min-width:0}'
   +'#detailCard .dRel em{font-style:normal;color:#5f8fae;flex:none;letter-spacing:1px}'
   +'#detailCard .dRel span{color:#b9d4e0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}'
   +'@media (max-width:999px){#detailCard{left:10px;right:10px;width:auto;transform:translateY(10px);bottom:72px;max-height:42vh;padding:12px 13px 11px}#detailCard.show{transform:translateY(0)}#detailCard .dKpis{grid-template-columns:repeat(2,1fr)}#detailCard .dRel{grid-template-columns:1fr}}';
  document.head.appendChild(st);
  var card=document.createElement('aside');card.id='detailCard';
  card.innerHTML='<button class="dClose" id="detailClose" title="关闭 (Esc)">&times;</button>'
   +'<div class="dEyebrow">UNIT DETAIL · 设备与设施资料卡</div>'
   +'<h3 id="dcTitle"></h3><div class="dChips" id="dcChips"></div>'
   +'<div class="dKpis" id="dcKpis"></div><div id="dcBody"></div>';
  document.body.appendChild(card);
  D.card=card;
  document.getElementById('detailClose').addEventListener('click',function(){NEXT.selected=null;});
  // —— 设备注册：补齐 userData.facility 并插入 pickables 最前，射线按距离命中设备本体 ——
  function reg(o,name){if(!o)return;o.userData.facility=name;NEXT.pickables.unshift(o);}
  scene.traverse(function(o){
    if(!o.parent||o.parent!==scene)return;
    var g=o.geometry;
    if(o.isGroup&&Math.abs(o.position.x+88)<.01&&[-39,-7,25].indexOf(o.position.z)>=0&&Math.abs(o.scale.x-.92)<.01)reg(o,'流化床');
    else if(o.isGroup&&Math.abs(o.position.x+51)<.01&&[-39,-7,25].indexOf(o.position.z)>=0&&Math.abs(o.scale.x-1.25)<.01)reg(o,'反应器');
    else if(o.isGroup&&(Math.abs(o.position.x-16)<.01||Math.abs(o.position.x-29)<.01)&&Math.abs(o.position.z+2)<.01&&Math.abs(o.scale.x-1.55)<.01)reg(o,'精馏塔');
    else if(o.isMesh&&g&&g.type==='LatheGeometry'&&[45,58,71].indexOf(o.position.x)>=0&&[15,17,19].indexOf(o.position.y)>=0&&Math.abs(o.position.z+4)<.01)reg(o,'冷凝器');
    else if(o.isMesh&&g&&g.type==='BoxGeometry'&&Math.abs(o.position.z+4)<.01&&[42,48,55,61,68,74].indexOf(o.position.x)>=0&&o.position.y>1&&o.position.y<19)reg(o,'冷凝器');
  });
  // —— 补充监听（注册在原 pointerup 之后，不阻止原逻辑）：
  //  1) 点空白（无命中）收起资料卡；  2) 设备命中后恢复 focusFacility 原定的巡检机位（原本会被 setMode('brain') 的机位覆盖）
  var rc=new THREE.Raycaster(),pv=new THREE.Vector2(),dn=null;
  var DEV_POSE={'流化床':[[42,50,70],[-30,24,0]],'反应器':[[35,44,62],[-4,24,0]],'精馏塔':[[86,75,75],[20,24,0]],'冷凝器':[[68,70,40],[20,24,0]]};
  renderer.domElement.addEventListener('pointerdown',function(e){dn=[e.clientX,e.clientY];});
  renderer.domElement.addEventListener('pointerup',function(e){
    if(!dn)return;var moved=Math.hypot(e.clientX-dn[0],e.clientY-dn[1]);dn=null;
    if(moved>6)return;
    pv.set(e.clientX/innerWidth*2-1,-e.clientY/innerHeight*2+1);rc.setFromCamera(pv,camera);
    var hits=rc.intersectObjects(NEXT.pickables,true);
    if(hits.length){var o=hits[0].object;while(o&&!o.userData.facility)o=o.parent;
      if(o&&DEV_POSE[o.userData.facility]){var p=DEV_POSE[o.userData.facility];moveCamera(p[0],p[1]);}}
    else NEXT.selected=null;
  });
  document.addEventListener('keydown',function(e){if(e.key==='Escape'&&NEXT.selected)NEXT.selected=null;});
  // —— 资料数据库（口径与《化工生产线数智化建设方案》一致）——
  var DB={
  '流化床':{cat:'主工艺设备 · 反应与流化单元',tag:'FB-101 / FB-102 / FB-103',
   kpis:[['设计台数','3 台'],['床层温度','约 510 ℃'],['床层压降','波动预警'],['催化剂循环','跑剂预警'],['小脑参数','0.5–2 B'],['响应要求','高频 · 低延迟']],
   intro:['流化床使催化剂颗粒在气流作用下呈流化态，气固两相充分接触；FB-101 / 102 / 103 三台同构并联，是全厂主工艺链的入口设备。',
    '上游由原料与催化剂准备厂房连续供料，出口经转移管线送入反应器 R-201 / 202 / 203；床层压降与床层温度是判断流化质量与飞温风险的关键过程量。',
    '三台布置于反应与流化单元西北侧，共享公用工区与检修通道；z 向跨距约 64 m，管线与鼓风机按台独立配置。'],
   rel:[['位号','FB-101 / FB-102 / FB-103'],['布置','3 台并联 · 同构'],['上游','原料与催化剂准备厂房'],['下游','反应器 R-201 / 202 / 203'],['所属单元','反应与流化单元'],['挂载小脑','流化床小脑']]},
  '反应器':{cat:'主工艺设备 · 反应与流化单元',tag:'R-201 / R-202 / R-203',
   kpis:[['设计台数','3 台'],['夹套温差','+2.3 ℃'],['转化率','软测量'],['选择性','软测量'],['飞温预警','前兆 ≥7 天'],['小脑参数','1–3 B']],
   intro:['三台大型反应器（R-201 / 202 / 203）承接流化床出口物料完成主反应，夹套控温；R-201 保留局部圆形视镜，可透视内部液位与料面。',
    '反应器小脑做转化率 / 选择性软测量与异常检测，输出局部操作窗口建议；飞温与热点前兆预警目标提前量 ≥7 天、误报率 ≤5%。',
    '单台反应器内的判断在小脑闭环；「异常是否由上游原料波动引起」这类跨环节问题上报中枢大脑做联合推理。'],
   rel:[['位号','R-201 / R-202 / R-203'],['上游','流化床 FB-101 / 102 / 103'],['下游','精馏塔 T-301 / T-302'],['关键监测','温度场 · 夹套温差'],['挂载小脑','反应器小脑'],['所属单元','反应与流化单元']]},
  '精馏塔':{cat:'主工艺设备 · 分离与冷凝单元',tag:'T-301 / T-302',
   kpis:[['设计台数','2 塔'],['回流比','2.4 – 2.5'],['塔高','44 / 46 m'],['塔顶塔底组成','软测量'],['液泛预警','夹带监测'],['小脑参数','1–3 B']],
   intro:['T-301 / T-302 双塔串联完成反应产物的精馏分离：塔顶采出经三级冷凝器组 E-301 / 302 / 303 冷凝，回流罐与再沸器构成塔顶-塔底热循环。',
    '精馏塔小脑做塔顶 / 塔底组成软测量、液泛与夹带预警，并给出回流比局部优化建议（当前运行区间 2.4 – 2.5）。',
    '塔体按剖视建模：塔板、降液挡板、人孔法兰与侧线抽出口清晰可辨；双塔热耦合与全厂蒸汽平衡由中枢大脑统筹。'],
   rel:[['位号','T-301 / T-302'],['上游','反应器 R-201 / 202 / 203'],['下游','冷凝器 E-301 / 302 / 303'],['关键监测','塔板效率 · 灵敏板温度'],['挂载小脑','精馏塔小脑'],['所属单元','分离与冷凝单元']]},
  '冷凝器':{cat:'主工艺设备 · 三级冷凝',tag:'E-301 / E-302 / E-303',
   kpis:[['设计台数','3 台 · 串联'],['冷凝负荷','13.4 MW'],['传热效率','逐级跟踪'],['污垢趋势','清洗时机建议'],['冷却介质','循环水'],['小脑参数','0.5–2 B']],
   intro:['三级冷凝器（E-301 / 302 / 303）沿分离与冷凝辅助厂房外侧逐级抬升排布：卧式容器、双支座支撑，逐级冷凝精馏塔顶采出。',
    '冷凝器小脑持续跟踪各级传热效率与冷凝温差，监测污垢趋势并给出清洗时机建议；全厂冷公用工程平衡归中枢大脑。',
    '第三级（E-303）标高最高，与塔顶管线高差最大，检修通道与吊装空间独立设置。'],
   rel:[['位号','E-301 / E-302 / E-303'],['级配','三级串联 · 逐级冷凝'],['上游','精馏塔 T-301 / T-302'],['关联厂房','分离与冷凝辅助厂房'],['挂载小脑','冷凝器小脑'],['所属单元','分离与冷凝单元']]},
  '中枢大脑':{cat:'中央智能 · 厂内算力',tag:'PLANT INTELLIGENCE · ON-PREMISE',
   kpis:[['部署位置','中央控制与算力中心'],['数据边界','数据不出厂'],['核心职责','跨环节耦合推理'],['输出','根因假设 · 证据链'],['下挂对象','7 个端侧小脑'],['状态','在线']],
   intro:['中枢大脑部署于中央控制与智能算力中心上方，掌握全厂运行图景；当某现象涉及两个以上工段（如塔压异常 + 反应器温度漂移 + 冷凝器传热效率下降）时，由大脑做联合判断。',
    '大脑输出根因假设排序与证据链；跨环节任务与全局调优由大脑下发，各小脑保留本地监测与报警，通信中断时进入断脑自治。'],
   rel:[['部署','中央控制与智能算力中心'],['下挂','7 个端侧小脑'],['协同','两级脑 · 脑间契约'],['失效模式','小脑本地自治（断脑自治模式）']]},
  '公用工程厂房':{cat:'公用工程单元（小脑挂载点）',tag:'UTILITY · PLANT',
   kpis:[['供应介质','蒸汽 · 循环水 · 仪空气'],['供电','全厂变配电'],['能力','供需预测与调优'],['小脑参数','1–3 B']],
   intro:['公用工程厂房对应场景中的「公用工程与变配电厂房」，集中供应蒸汽、循环水与仪表空气，并承担全厂变配电。',
    '公用工程小脑做供需预测与调优建议；全厂公用工程平衡归中枢大脑。'],
   rel:[['对应建筑','公用工程与变配电厂房'],['服务范围','全厂工艺与配套']]},
  '质量分析中心':{cat:'质量单元（小脑挂载点）',tag:'QUALITY · PLANT',
   kpis:[['挂载','质量小脑'],['职责','质量预测 · 归因初筛'],['数据源','化验 + 工况对齐'],['输出','初筛建议']],
   intro:['质量分析中心对应「质量分析与实验中心」：承担出厂质量化验并与工况对齐，为质量小脑提供标注样本。',
    '质量预测与归因初筛在小脑侧完成；放行判定与处置仍走既定质量流程。'],
   rel:[['对应建筑','质量分析与实验中心'],['挂载','质量小脑（QUALITY · PLANT）'],['相邻','中央控制与智能算力中心']]},
  '安全与报警':{cat:'安全仪表层（小脑挂载点）',tag:'SIS · INDEPENDENT',
   kpis:[['挂载','安全报警小脑'],['定位','报警初筛 · 泛滥抑制'],['独立性','SIS 独立回路'],['处置边界','仅初筛 · 不作处置']],
   intro:['安全报警小脑独立于工艺控制回路部署，做报警泛滥抑制与初筛；初筛结果供人复核，不做任何自动处置。',
    '与消防与应急保障设施联动：处置始终走既定应急流程与作业许可。'],
   rel:[['关联建筑','消防与应急保障'],['原则','报警只初筛 · 处置走流程'],['独立','通信中断不影响 SIS 本地报警']]},
  '原料与催化剂准备厂房':{cat:'主工艺配套 · 上游供料',tag:'RAW MATERIAL PREP',
   kpis:[['建筑尺寸','42 × 82 m'],['屋面','锯齿天窗 · 采光带一致'],['供料对象','流化床 × 3'],['位置','厂区西北侧']],
   intro:['储存并预处理主工艺原料，完成催化剂配制与输送，向 FB-101 / 102 / 103 三台流化床连续供料。',
    '厂房与流化床之间设转移管线；供料异常由原料准备侧监测，跨环节影响由中枢大脑评估排产。'],
   rel:[['下游','流化床 FB-101 / 102 / 103'],['位置','反应与流化单元西侧'],['建模','封闭厂房 · 锯齿屋面']]},
  '分离与冷凝辅助厂房':{cat:'分离单元配套',tag:'SEPARATION AUX',
   kpis:[['建筑尺寸','33 × 48 m'],['屋面','监控（monitor）型'],['服务对象','双塔 · 冷凝器 × 3'],['位置','分离单元东侧']],
   intro:['为精馏塔 T-301 / T-302 与三级冷凝器组提供辅助设备间、管线走廊与检修空间。',
    '室外三级冷凝器沿厂房外侧逐级排布，支座、管口与吊装通道统一建模。'],
   rel:[['服务设备','E-301 / 302 / 303 · T-301 / 302'],['相邻','成品仓储与智能装卸（东侧）']]},
  '中央控制与智能算力中心':{cat:'智能中枢 · 算力底座',tag:'ON-PREMISE AI',
   kpis:[['承载','中枢大脑'],['数据','不出厂'],['下挂小脑','7 个'],['建筑类型','办公型']],
   intro:['全厂指挥与算力核心：中枢大脑在此运行，承接各端侧小脑上报，完成跨环节耦合推理与根因假设排序。',
    '生产数据在厂内治理并服务两级智能体；建筑位于厂区管理区，与质量分析与实验中心相邻。'],
   rel:[['承载','中枢大脑（PLANT INTELLIGENCE）'],['相邻','质量分析与实验中心'],['演练','断脑自治（local）可用']]},
  '质量分析与实验中心':{cat:'质量配套 · 化验对齐',tag:'QUALITY LAB',
   kpis:[['挂载','质量小脑'],['职责','化验 · 工况对齐'],['输出','标注样本 · 初筛'],['建筑类型','办公型']],
   intro:['承担出厂质量化验与工况对齐，为质量小脑提供标注样本；质量预测与归因初筛在小脑侧完成，放行判定仍走质量流程。'],
   rel:[['挂载','质量小脑（QUALITY · PLANT）'],['相邻','中央控制与智能算力中心']]},
  '公用工程与变配电厂房':{cat:'公用工程 · 供配电',tag:'UTILITY & POWER',
   kpis:[['介质','蒸汽 · 循环水 · 仪空气'],['供电','全厂变配电'],['能力','供需预测与调优'],['屋面','平（flat）型']],
   intro:['集中供应蒸汽、循环水与仪表空气，并承担全厂变配电；公用工程小脑做供需预测与调优建议。',
    '全厂公用工程平衡归中枢大脑；小脑只给出本环节的预测与调优建议。'],
   rel:[['挂载','公用工程小脑（UTILITY · PLANT）'],['服务范围','全厂工艺与配套'],['位置','厂区南侧']]},
  '成品仓储与智能装卸':{cat:'物流 · 成品',tag:'WAREHOUSE & LOADING',
   kpis:[['驻场机器人','仓储机器人 W-03'],['职能','包装 · 码盘 · 装车'],['调度','机器人集成数字孪生'],['屋面','监控（monitor）型']],
   intro:['成品包装、码盘与装车一体化；W-03 仓储机器人在库区盘点与搬运，装卸计划与机器人任务由调度平台统一编排。'],
   rel:[['驻场机器人','W-03'],['位置','厂区东侧 · 装车区'],['上游','精馏与冷凝单元（成品）']]},
  '机器人集成调度与机库':{cat:'机器人 · 机库枢纽',tag:'FLEET HUB',
   kpis:[['在册机器人','7 台'],['职能','充电 · 维保 · 编排'],['上方标识','机器人集成数字孪生调度'],['安全','独立急停 · 人工接管']],
   intro:['机队驻场枢纽：充电、维保与任务编排；机库上方实时呈现任务、机队、充电与作业许可状态。',
    '机器人调度平台负责任务编排、交通管制、充电管理与作业许可；独立急停、断链停车与人工接管保留。'],
   rel:[['在册','R-01 · T-02 · W-03 · M-04 · S-05 · H-01 · H-06'],['调度','任务 / 交通 / 充电 / 许可']]},
  '厂区综合门禁':{cat:'安保 · 出入管控',tag:'GATE HOUSE',
   kpis:[['职能','人车登记 · 出入核验'],['联动','电子围栏'],['规模','小型办公型'],['位置','厂区西侧入口']],
   intro:['厂区常规出入口，人车登记与身份核验；与特种作业电子围栏联动，特种作业机器人 S-05 作业前校验准入。'],
   rel:[['联动','电子围栏 · 作业许可'],['位置','厂区西侧']]},
  '消防与应急保障':{cat:'安全 · 应急',tag:'FIRE & EMERGENCY',
   kpis:[['职能','消防 · 应急物资'],['联动','SIS 独立报警'],['水系统','与水系统共建'],['位置','公用工程区附近']],
   intro:['消防设施与应急物资储备；安全报警由独立 SIS 小脑做初筛与泛滥抑制——仅初筛、不作处置，处置走既定应急流程。'],
   rel:[['关联小脑','安全报警小脑（SIS）'],['原则','报警只初筛 · 处置走流程']]},
  '巡检机器人 R-01':{cat:'移动智能 · 机器人集成调度',tag:'QUADRUPED · ACTIVE',
   kpis:[['类型','四足巡检'],['状态','在线 · 巡检中'],['路线','反应单元环线'],['安全','独立急停 · 人工接管']],
   intro:['四足巡检机器人，沿反应与流化单元外围路线自主巡检，复核跑冒滴漏与仪表读数；路线、任务与许可由调度平台同步。'],
   rel:[['编号','R-01'],['类型','四足 · quadruped'],['路线','反应与流化单元环线']]},
  '转运 AMR T-02':{cat:'移动智能 · 机器人集成调度',tag:'AMR · IN TRANSIT',
   kpis:[['类型','厂内转运'],['状态','在线 · 途中'],['路线','纵贯线 · 仓储环线'],['安全','独立急停 · 人工接管']],
   intro:['AMR 转运机器人，承担厂内备件与物料跨区域配送；在交通管制下穿行管廊与厂区道路，任务由平台编排。'],
   rel:[['编号','T-02'],['类型','AMR 转运'],['路线','纵贯干线 · 仓储区']]},
  '仓储机器人 W-03':{cat:'移动智能 · 机器人集成调度',tag:'WAREHOUSE · ACTIVE',
   kpis:[['类型','仓储管理'],['状态','在线 · 盘点中'],['驻场','成品仓储与智能装卸'],['安全','独立急停 · 人工接管']],
   intro:['仓储机器人，驻成品库执行盘点与搬运，与装车计划和装卸任务联动。'],
   rel:[['编号','W-03'],['类型','仓储 · warehouse'],['驻场','成品仓储与智能装卸']]},
  '检维修机器人 M-04':{cat:'移动智能 · 机器人集成调度',tag:'MAINTENANCE · PERMIT OK',
   kpis:[['类型','检维修'],['状态','工单已授权'],['路线','机库 · 检修点'],['安全','作业票 · 独立急停']],
   intro:['检维修机器人，接工单前往机位执行检维修辅助作业；作业票授权后开工，过程受作业许可与电子围栏约束。'],
   rel:[['编号','M-04'],['类型','检维修'],['状态','工单已授权 · 前往机位']]},
  '特种作业机器人 S-05':{cat:'移动智能 · 机器人集成调度',tag:'SPECIAL · FENCE OK',
   kpis:[['类型','特种作业'],['状态','电子围栏 · 准入有效'],['路线','动态任务线'],['安全','作业票 · 独立急停']],
   intro:['特种作业机器人，在电子围栏内执行许可作业；准入与作业票绑定，门禁与围栏联动校验。'],
   rel:[['编号','S-05'],['类型','特种作业'],['围栏','准入有效']]},
  '人形巡检机器人 H-01':{cat:'移动智能 · 机器人集成调度',tag:'HUMANOID · ACTIVE',
   kpis:[['类型','人形巡检'],['状态','在线'],['路线','主工艺走廊'],['安全','独立急停 · 人工接管']],
   intro:['人形巡检机器人，沿主工艺走廊巡检，可跨楼梯与检修平台通行，兼顾读表与区域复核。'],
   rel:[['编号','H-01'],['类型','人形 · humanoid'],['路线','主工艺走廊']]},
  '人形巡检机器人 H-06':{cat:'移动智能 · 机器人集成调度',tag:'HUMANOID · ACTIVE',
   kpis:[['类型','人形巡检'],['状态','在线'],['路线','分离单元环线'],['安全','独立急停 · 人工接管']],
   intro:['人形巡检机器人，负责分离与冷凝单元区域的例行巡检与读表复核。'],
   rel:[['编号','H-06'],['类型','人形 · humanoid'],['路线','分离单元环线']]}
  };
  var BOUNDARY={
  '流化床':'单台流化床的运行状态归小脑；停工检修对全厂排产的影响上报中枢大脑。',
  '反应器':'单台反应器内的判断归小脑；「异常是否由上游原料波动引起」归中枢大脑。',
  '精馏塔':'单塔优化归小脑；双塔热耦合与全厂蒸汽平衡归中枢大脑。',
  '冷凝器':'单台冷凝器结垢归小脑；全厂冷公用工程平衡归中枢大脑。',
  '公用工程厂房':'供需预测与调优建议在小脑；全厂公用工程平衡归中枢大脑。',
  '质量分析中心':'质量预测与归因初筛在小脑；放行判定与处置仍走质量流程。',
  '安全与报警':'报警初筛与泛滥抑制在小脑；仅初筛、不作处置，处置走 SIS 与人工流程。'
  };
  function kpisHTML(a){var h='';for(var i=0;i<a.length;i++)h+='<div><div class="k">'+a[i][0]+'</div><div class="v">'+a[i][1]+'</div></div>';return h;}
  function brainHTML(sel,lost){
    var u=null;for(var i=0;i<UNIT_DEFS.length;i++)if(UNIT_DEFS[i].focus===sel){u=UNIT_DEFS[i];break;}
    if(!u)return'';
    return'<div class="dSec">本单元小脑<em>EDGE BRAIN</em></div><div class="dBrain"><b>'+u.name+'</b><span class="tag">'+u.tag+'</span>'
     +'<p>职责：'+u.desc+'。</p>'
     +(BOUNDARY[sel]?'<p>边界：'+BOUNDARY[sel]+'</p>':'')
     +'<div class="dState'+(lost?' loc':'')+'"><i></i>'+(lost?'本地自治 · 仅监测与报警，控制动作已冻结':'小脑在线 · 已接入脑间契约，控制动作走批准门')+'</div></div>';
  }
  function relHTML(a){if(!a||!a.length)return'';var h='<div class="dSec">关联信息<em>REFERENCES</em></div><div class="dRel">';
    for(var i=0;i<a.length;i++)h+='<div><em>'+a[i][0]+'</em><span>'+a[i][1]+'</span></div>';return h+'</div>';}
  D.render=function(){
    var sel=NEXT.selected,lost=!!NEXT.brainLost;D.key=sel;D.lost=lost;
    if(!sel){card.classList.remove('show');return;}
    var e=DB[sel],cat,tag,kpis,intro,rel;
    if(e){cat=e.cat;tag=e.tag;kpis=e.kpis;intro=e.intro;rel=e.rel;}
    else{cat='数字孪生对象';tag='';kpis=[['状态','在线 · 数据厂内治理'],['覆盖','几何 · 台账 · 工况'],['服务','中枢大脑 + 端侧小脑']];
      intro=['「'+sel+'」已纳入全厂数字孪生底座：几何、台账与运行数据统一建模，数据不出厂，服务中枢大脑与各端侧小脑。',
       '点击主工艺设备（流化床 / 反应器 / 精馏塔 / 冷凝器）、厂房、机器人或大脑节点，可查看对应的详细资料卡。'];
      rel=[['查看','顶部按钮可切换 总览 / 两级脑 / 机器人 / 断脑自治']];}
    document.getElementById('dcTitle').textContent=sel;
    document.getElementById('dcChips').innerHTML='<span class="'+(lost?'amber':'green')+'">'+(lost?'本地自治 · 仅监测报警':'运行中 · 在线')+'</span><span>'+cat+'</span>'+(tag?'<span>'+tag+'</span>':'');
    document.getElementById('dcKpis').innerHTML=kpisHTML(kpis);
    var body='';for(var i=0;i<intro.length;i++)body+='<p>'+intro[i]+'</p>';
    body+=brainHTML(sel,lost);
    body+=relHTML(rel);
    document.getElementById('dcBody').innerHTML=body;
    card.classList.add('show');
  };
}

function detailUpdate(dt,t){
  var D=window.__detail;if(!D||!D.render)return;
  if(NEXT.selected!==D.key||!!NEXT.brainLost!==D.lost)D.render();
}

function robotTypesInit(){
  // ---- patch R: 机型-作业匹配 —— 人形/四足只做巡检；S-05 明确防爆履带特种作业；名牌分层防重叠 ----
  if(window.__rbR)return;window.__rbR=true;
  var PLAN={
    'R-01':{t:'R-01 巡检机器人',s:'QUADRUPED · INSPECTION',ly:15,dx:0,c:'#4ff5e0'},
    'T-02':{t:'T-02 转运 AMR',s:'AMR · TRANSFER',ly:14,dx:0,c:'#57b8ff'},
    'W-03':{t:'W-03 仓储机器人',s:'WAREHOUSE · STOCKTAKE',ly:25,dx:0,c:'#7df7a8'},
    'M-04':{t:'M-04 检维修机器人',s:'WHEELED ARM · MAINTENANCE',ly:21,dx:0,c:'#ffd25e'},
    'S-05':{t:'S-05 防爆特种作业机器人',s:'EX-PROOF TRACKED · SPECIAL OPS',ly:38,dx:0,c:'#ff9a52'},
    'H-01':{t:'人形巡检机器人 H-01',s:'HUMANOID PATROL · TRUNK ROAD',ly:20,dx:6,c:'#5fe6ff'},
    'H-06':{t:'人形巡检机器人 H-06',s:'HUMANOID PATROL · UNIT AREA',ly:30,dx:-6,c:'#5fe6ff'}
  };
  function rid(r){var m=/([A-Z]-\d{2})/.exec(r.name||'');return m?m[1]:'';}
  function repaint(lb,tt,sub,col){
    var tex=lb.material.map,cv=tex&&tex.image;if(!cv||!cv.getContext)return;
    var x=cv.getContext('2d');x.clearRect(0,0,512,144);
    x.fillStyle='rgba(9,27,35,.88)';x.beginPath();x.roundRect(12,10,488,120,12);x.fill();
    x.strokeStyle=col;x.lineWidth=2;x.stroke();
    x.textAlign='center';x.fillStyle='#e6f5f2';x.font='600 36px "Microsoft YaHei"';x.fillText(tt,256,60);
    x.fillStyle=col;x.font='400 22px Bahnschrift';x.fillText(sub,256,101);
    tex.needsUpdate=true;
  }
  for(var i=0;i<NEXT.robots.length;i++){
    var r=NEXT.robots[i],id=rid(r),p=PLAN[id];if(!p)continue;
    var fx=r.rbfxOwn||r.rbfx;if(!fx||!fx.userData.lb)continue;
    var ud=fx.userData;
    repaint(ud.lb,p.t,p.s,p.c);
    ud.lb.position.set(p.dx,p.ly,0);
    if(ud.lead){var len=Math.max(p.ly-9.4,2);ud.lead.scale.y=len;ud.lead.position.y=5.5+len/2;}
    if(id==='S-05'){r.name=p.t;r.g.userData.facility=p.t;}
  }
  // ---- 座舱右面板：机队 7 行按「机型 · 作业」改写 + 机型适配说明块 ----
  try{
    var FT={'R-01':'四足 · 巡检（装置区）','T-02':'轮式 AMR · 转运','W-03':'仓储 · 库内盘点','M-04':'轮式机械臂 · 检维修','S-05':'防爆履带 · 特种作业','H-01':'人形 · 巡检（主干道）','H-06':'人形 · 巡检（装置区）'};
    var fl=document.getElementById('cabFleet');
    if(fl&&!fl.getAttribute('data-rx')){
      fl.setAttribute('data-rx','1');
      var rows=fl.querySelectorAll('.frow');
      for(var k=0;k<rows.length;k++){
        var b=rows[k].querySelector('.f1 b'),sp=rows[k].querySelector('.f1 span');
        if(b&&sp&&FT[b.textContent])sp.textContent=FT[b.textContent];
      }
      var tip=document.createElement('div');tip.id='cabTypeMap';
      tip.style.cssText='margin:2px 16px 8px;padding:8px 10px;background:rgba(79,227,255,.05);border:1px solid rgba(79,227,255,.16);font:400 9.5px/1.9 "Microsoft YaHei";color:#7fa8bc';
      tip.innerHTML='<b style="color:#8fd4e8;font-weight:600;letter-spacing:1px">机型适配</b> · 人形/四足→巡检 ｜ AMR→转运 ｜ 仓储→库内 ｜ 机械臂→检维修 ｜ 防爆履带→特种作业（高风险区）';
      fl.parentNode.insertBefore(tip,fl.nextSibling);
    }
    // ---- 调度板（<1000px 显示）：7 行机型文案 + 列宽微调 + 机型适配脚注 ----
    var rb=document.getElementById('robotBoard');
    if(rb&&!rb.getAttribute('data-rx')){
      rb.setAttribute('data-rx','1');
      var GT={'R-01':'四足·巡检','T-02':'AMR·转运','W-03':'仓储·盘点','M-04':'轮式·检维修','S-05':'防爆·特种作业','H-01':'人形·巡检','H-06':'人形·巡检'};
      var grid=rb.querySelector('.rbGrid');
      if(grid){
        var gr=grid.querySelectorAll('div');
        for(var m=0;m<gr.length;m++){
          var gb=gr[m].querySelector('b'),gs=gr[m].querySelector('span'),ge=gr[m].querySelector('em');
          if(gb&&GT[gb.textContent]){
            gs.textContent=GT[gb.textContent];
            if(gb.textContent==='S-05'&&ge)ge.textContent='高风险区 · 准入有效';
          }
        }
      }
      var st=document.createElement('style');
      st.textContent='.rbGrid>div{grid-template-columns:14px 48px 88px 1fr}';
      document.head.appendChild(st);
      var foot=rb.querySelector('.rbFoot');
      if(foot){var fe=document.createElement('em');fe.textContent='机型适配：人形/四足→巡检 · AMR→转运 · 机械臂→检维修 · 防爆履带→特种作业';foot.appendChild(fe);}
    }
  }catch(e){}
}
function robotTypesUpdate(dt,t){
  // patch R: robots 模式说明补写机型适配（setMode 每次切入会重写旧句，故按需替换一次）
  if(NEXT.mode==='robots'){
    var md=document.getElementById('modeDesc');
    if(md&&md.textContent.indexOf('巡检、转运、特种作业')>=0)md.textContent='人形/四足机器人专司巡检，AMR 转运、仓储机器人库内管理，检维修与防爆履带特种作业按机型适配作业场景；路线、任务与许可同步呈现。';
  }
}
function createNextScene(){
  // 关闭上一版的装饰性特效，避免两套视觉语言互相污染
  if(aiCore)aiCore.g.visible=false;
  for(const b of edgeBrains){b.g.visible=false;b.dots.visible=false;for(const c of b.cones)c.visible=false;}
  if(scanRing)scanRing.g.visible=false;
  if(fx.groundGrid)fx.groundGrid.grid.visible=false;
  if(fx.rain)fx.rain.points && (fx.rain.points.visible=false);
  for(const l of labels)l.visible=false;
  for(const s of sensorGroups)s.visible=false;
  for(const r of statusRings)r.visible=false;
  for(const d of drones)d.g.visible=false;
  // 移除旧版弧线和悬浮小脑附属物（按几何与材质特征筛选，不影响设备）
  const remove=[];scene.traverse(o=>{if(o.isMesh&&o.geometry&&o.geometry.type==='TubeGeometry'&&o.material&&o.material.isMeshBasicMaterial)remove.push(o);if(o.isMesh&&o.geometry&&['OctahedronGeometry','TorusGeometry'].includes(o.geometry.type)&&o.material&&o.material.isMeshBasicMaterial)remove.push(o);});for(const o of remove)o.visible=false;
  createCampusNext();createBrainHub();createUnitNodes();createProcessRoute();createZoneLabels();createNextUI();bindNextInteraction();
  createRobotFleet();createMorningArt();industrializeReactors();createModeNarrative();artLighting();artModes();artReactors();artEnv();cabinInit();holxInit();robotV3Init();brainLinkInit();robotsXInit();overviewFXInit();detailInit();robotTypesInit();homeView();setMode('overview');window.__setMode=setMode;window.__next=NEXT;
}
/* ========== 远景厂区 ========== */
let steam = null, beacons = [];
function createBackdrop() {
  const rnd = seededRandom(21), d = new THREE.Object3D(), tint = new THREE.Color();
  // 农田拼块：低饱和小麦/橄榄/翻耕/浅绿，铺出半径 420–1500 的郊区平原（不再是大片黑虚空）
  const farmCols = [0x86985e, 0x9ea768, 0xb09a62, 0x7c9a62, 0xb7ad76, 0x6f8a56];
  const farm = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshLambertMaterial({ color: 0xffffff }), 44);
  let fi = 0;
  while (fi < 44) {
    const a = rnd() * Math.PI * 2, dist = 420 + rnd() * 1080;
    const x = Math.cos(a) * dist, z = Math.sin(a) * dist;
    d.rotation.set(0, rnd() * Math.PI, 0);
    d.scale.set(90 + rnd() * 130, .5, 80 + rnd() * 120);
    d.position.set(x, .25, z); d.updateMatrix(); farm.setMatrixAt(fi, d.matrix);
    tint.setHex(farmCols[(rnd() * farmCols.length) | 0]).offsetHSL((rnd() - .5) * .015, 0, (rnd() - .5) * .045);
    farm.setColorAt(fi, tint); fi++;
  }
  farm.computeBoundingSphere(); scene.add(farm);
  // 围墙外近郊草地拼块：农田从 420 才开始，260–520 这圈用不同绿补满，不留裸地沙荒带
  const meadowCols = [0x6a8a58, 0x7d9a5e, 0x8fa862, 0x5f8252, 0xa3a866, 0x74935c];
  const meadow = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial({ color: 0xffffff }), 34);
  let mi = 0;
  while (mi < 34) {
    const a = rnd() * Math.PI * 2, dist = 290 + rnd() * 240;
    const x = Math.cos(a) * dist, z = Math.sin(a) * dist;
    if (Math.abs(x) < 268 && Math.abs(z) < 158) continue;
    d.rotation.set(0, rnd() * Math.PI, 0);
    d.scale.set(40 + rnd() * 70, .4, 34 + rnd() * 60); d.position.set(x, .22, z); d.updateMatrix(); meadow.setMatrixAt(mi, d.matrix);
    tint.setHex(meadowCols[(rnd() * meadowCols.length) | 0]).offsetHSL((rnd() - .5) * .02, 0, (rnd() - .5) * .05); meadow.setColorAt(mi, tint); mi++;
  }
  meadow.computeBoundingSphere(); scene.add(meadow);

  // 防风林带：针叶锥冠 + 阔叶球冠混植，株距/树高抖动并带双排与零散树丛，避免等距同款
  const crownMat = new THREE.MeshLambertMaterial({ color: 0xffffff });
  const cone = new THREE.InstancedMesh(new THREE.ConeGeometry(1, 1, 7), crownMat, 260);
  const blob = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), crownMat, 260);
  const trunk = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1, 1, 6), new THREE.MeshLambertMaterial({ color: 0x6b5a44 }), 520);
  let ci = 0, bi = 0, ti = 0;
  const tree = (x, z) => {
    const h = 7 + rnd() * 13, r = 3 + rnd() * 3.2, th = 2 + rnd() * 1.5;
    tint.setHex(0x4f6a40).offsetHSL((rnd() - .5) * .03, (rnd() - .5) * .1, (rnd() - .5) * .09);
    d.rotation.set(0, 0, 0);
    if (rnd() < .55 && ci < 260) { d.scale.set(r, h, r); d.position.set(x, th + h / 2, z); d.updateMatrix(); cone.setMatrixAt(ci, d.matrix); cone.setColorAt(ci++, tint); }
    else if (bi < 260) { d.scale.set(r * 1.1, h * .62, r * 1.1); d.position.set(x, th + h * .5, z); d.updateMatrix(); blob.setMatrixAt(bi, d.matrix); blob.setColorAt(bi++, tint); }
    d.scale.set(1.1, th, 1.1); d.position.set(x, th / 2, z); d.updateMatrix(); trunk.setMatrixAt(ti++, d.matrix);
  };
  for (let b = 0; b < 9 && ti < 514; b++) {
    const a0 = rnd() * Math.PI * 2, r0 = 380 + rnd() * 300, len = 150 + rnd() * 220;
    const tx = -Math.sin(a0), tz = Math.cos(a0);
    for (let sPos = -len / 2; sPos < len / 2 && ti < 510; sPos += 11 + rnd() * 14) {
      const x = Math.cos(a0) * r0 + tx * sPos, z = Math.sin(a0) * r0 + tz * sPos;
      if (Math.abs(x) < 280 && Math.abs(z) < 170) continue;
      tree(x, z);
      if (rnd() < .4) tree(x + (rnd() - .5) * 9 + Math.cos(a0) * 7, z + (rnd() - .5) * 9 + Math.sin(a0) * 7);
    }
  }
  for (let g = 0; g < 9 && ti < 508; g++) {
    const a0 = rnd() * Math.PI * 2, r0 = 300 + rnd() * 320, cx = Math.cos(a0) * r0, cz = Math.sin(a0) * r0;
    if (Math.abs(cx) < 300 && Math.abs(cz) < 190) continue;
    for (let k = 0; k < 5 + rnd() * 5; k++) tree(cx + (rnd() - .5) * 34, cz + (rnd() - .5) * 34);
  }
  cone.count = ci; blob.count = bi; trunk.count = ti;
  cone.computeBoundingSphere(); blob.computeBoundingSphere(); trunk.computeBoundingSphere(); scene.add(cone, blob, trunk);

  // 邻厂轮廓：3 簇塔器/烟囱/箱体/球罐（650–1000 外），不透明受光，靠雾做空气透视
  const farMat = new THREE.MeshBasicMaterial({ color: 0x8b9aa5 });   // 不透明雾灰剪影：只靠雾做空气透视，不受主光直射
  const farTowers = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1, 1, 10), farMat, 46);
  const farBoxes = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), farMat, 24);
  const farSpheres = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 12, 9), farMat, 15);
  let fti = 0, fbi = 0, fsi = 0;
  for (const [cx, cz] of [[-760, -430], [240, -860], [820, 300]]) {
    for (let i = 0; i < 15 && fti < 46; i++, fti++) {
      const tall = rnd() < .28, h = tall ? 62 + rnd() * 46 : 18 + rnd() * 34, r = tall ? 2 + rnd() * 1.6 : 2.4 + rnd() * 3;
      d.rotation.set(0, 0, 0); d.scale.set(r, h, r);
      d.position.set(cx + (rnd() - .5) * 300, h / 2, cz + (rnd() - .5) * 300); d.updateMatrix();
      farTowers.setMatrixAt(fti, d.matrix);
    }
    for (let i = 0; i < 8 && fbi < 24; i++, fbi++) {
      const h = 8 + rnd() * 16, w = 14 + rnd() * 22;
      d.rotation.set(0, 0, 0); d.scale.set(w, h, w * (.6 + rnd() * .5));
      d.position.set(cx + (rnd() - .5) * 320, h / 2, cz + (rnd() - .5) * 320); d.updateMatrix();
      farBoxes.setMatrixAt(fbi, d.matrix);
    }
    for (let i = 0; i < 5 && fsi < 15; i++, fsi++) {
      const r = 5 + rnd() * 6;
      d.rotation.set(0, 0, 0); d.scale.set(r, r, r);
      d.position.set(cx + (rnd() - .5) * 260, r + 2, cz + (rnd() - .5) * 260); d.updateMatrix();
      farSpheres.setMatrixAt(fsi, d.matrix);
    }
  }
  farTowers.computeBoundingSphere(); farBoxes.computeBoundingSphere(); farSpheres.computeBoundingSphere();
  scene.add(farTowers, farBoxes, farSpheres);

  // 近景 5 根烟囱：改受光混凝土实体，加基座落地，顶部红白航空带 + 障碍灯
  const stackMat = new THREE.MeshStandardMaterial({ color: 0x8d8a84, roughness: .85, metalness: .05 });
  const plinthMat = new THREE.MeshStandardMaterial({ color: 0x7c7872, roughness: .95 });
  const shells = new THREE.InstancedMesh(new THREE.CylinderGeometry(3.2, 5.4, 1, 14), stackMat, 5);
  const plinths = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), plinthMat, 5);
  const redBands = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1, 1, 14),
    new THREE.MeshStandardMaterial({ color: 0xb04438, roughness: .6 }), 10);
  const whiteBands = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1, 1, 14),
    new THREE.MeshStandardMaterial({ color: 0xd9d4c8, roughness: .7 }), 10);
  const beaconGeo = new THREE.SphereGeometry(1.3, 8, 6);
  const stacks = [[120, -230, 150], [-330, -180, 130], [300, 40, 122], [-420, 160, 108], [40, -330, 165]];
  let ki = 0;
  for (const [x, z, h] of stacks) {
    d.rotation.set(0, 0, 0);
    d.scale.set(1, h, 1); d.position.set(x, 6 + h / 2, z); d.updateMatrix(); shells.setMatrixAt(ki, d.matrix);
    d.scale.set(10, 6, 10); d.position.set(x, 3, z); d.updateMatrix(); plinths.setMatrixAt(ki, d.matrix);
    for (let k = 0; k < 4; k++) {
      const y = 6 + h - 4 - k * 7, frac = (y - 6) / h, r = 5.4 - 2.2 * frac + .35;
      d.scale.set(r, 5, r); d.position.set(x, y, z); d.updateMatrix();
      if (k % 2 === 0) redBands.setMatrixAt(ki * 2 + k / 2, d.matrix);
      else whiteBands.setMatrixAt(ki * 2 + (k - 1) / 2, d.matrix);
    }
    const b = new THREE.Mesh(beaconGeo, new THREE.MeshBasicMaterial({ color: CONFIG.palette.beacon, fog: false }));
    b.position.set(x, 6 + h + 1.6, z); scene.add(b); beacons.push(b);
    ki++;
  }
  shells.computeBoundingSphere(); plinths.computeBoundingSphere();
  redBands.computeBoundingSphere(); whiteBands.computeBoundingSphere();
  scene.add(shells, plinths, redBands, whiteBands);

  // 蒸汽/淡烟：冷却塔白雾源已移除（由另一补丁负责），只留烟囱与裂解炉淡烟
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'), rg = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  rg.addColorStop(0, 'rgba(255,255,255,.46)'); rg.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = rg; g.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.generateMipmaps = false; tex.minFilter = THREE.LinearFilter;   // 同 DOT_TEX：避免小粒子退化成方块
  steam = [];
  const origins = [];
  for (const [x, z, h] of stacks) origins.push([x, h + 8, z, 150, 15, .16, 34]);
  // 裂解炉烟囱
  for (const x of [74, 94, 114, 134]) origins.push([x, 49, -63, 70, 8, .1, 26]);
  for (const [x, y, z, N, size, op, rise] of origins) {
    const pos = new Float32Array(N * 3), life = new Float32Array(N), col = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) life[i] = .08 + rnd() * .92;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3).setUsage(THREE.DynamicDrawUsage));
    // 淡烟比旧版实一点：读得出"烟囱在工作"，仍保持柔边（顶点色按年龄淡入淡出）
    const pts = new THREE.Points(geo, new THREE.PointsMaterial({ map: tex, color: 0xe8dccb, size: size * 1.5, vertexColors: true, transparent: true, opacity: op * .85, depthWrite: false, sizeAttenuation: true }));
    pts.frustumCulled = false; scene.add(pts);
    steam.push({ pos, life, col, geo, origin: new THREE.Vector3(x, y, z), rise });
  }
}
/* ========== 动画 ========== */
const clock = new THREE.Clock();
const dummy = new THREE.Object3D();
function updateAnimations(dt, t) {
  // 催化剂颗粒
  const { pos, meta, geo, yMin, span } = bedParticles;
  for (let i = 0; i < meta.length; i++) {
    const m = meta[i];
    const y = yMin + ((m.y0 - yMin + t * m.sp) % span + span) % span;
    const r = m.u * (bedRadius(y) - .35) + Math.sin(t * 2.2 + m.ph) * .25;
    pos[i * 3] = Math.cos(m.a + t * .15) * r; pos[i * 3 + 1] = y; pos[i * 3 + 2] = Math.sin(m.a + t * .15) * r;
  }
  geo.attributes.position.needsUpdate = true;
  agitator.rotation.y += dt * 3.2;

  // 面板已改为屏幕空间 DOM 画布，这里不再做 3D 浮动
  // 标签轻微浮动
  for (let i = 0; i < labels.length; i++) labels[i].position.y += Math.sin(t * .9 + i) * dt * .06;

  // 标签屏幕恒定大小：按相机距离反向缩放，避免近景时标签糊满屏幕
  // （限定 0.5–1.9 倍，远了也别小到看不清、近了别大到挡住装置）
  for (const sp of labels) {
    const d = camera.position.distanceTo(sp.position);
    const k = Math.max(.5, Math.min(1.9, d / 340));
    sp.scale.set(sp.userData.baseW * k, sp.userData.baseH * k, 1);
  }

  // 数据弧脉冲
  if (arcPulses) {
    const { mesh, per } = arcPulses; let k = 0;
    for (const curve of arcs) for (let j = 0; j < per; j++) {
      const u = ((t * .16 + j / per) % 1 + 1) % 1;
      curve.getPointAt(u, dummy.position);
      dummy.scale.setScalar(.4 + Math.sin(u * Math.PI) * .8); dummy.updateMatrix();
      mesh.setMatrixAt(k++, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  }

  // 传感器呼吸
  for (let i = 0; i < sensorGroups.length; i++) {
    const s = sensorGroups[i], b = s.userData.base;
    s.position.copy(b);
    s.position.y += Math.sin(t * 1.6 + s.userData.ph) * .18;
    const k = .55 + Math.sin(t * 2.4 + s.userData.ph) * .45;
    s.children[0].material.opacity = .3 + k * .6;
  }
  // 状态环呼吸
  for (const r of statusRings) r.material.opacity = .16 + (Math.sin(t * 1.4 + r.userData.ph) * .5 + .5) * .3;

  // 中枢大脑
  if (aiCore) {
    aiCore.core.rotation.y += dt * .3; aiCore.core.rotation.x += dt * .12;
    aiCore.cortex.rotation.y -= dt * .55; aiCore.cortex.rotation.z += dt * .3;   // 皮层自转，读作"参数在高维空间里转"
    aiCore.wire.rotation.y -= dt * .18; aiCore.wire.rotation.z += dt * .08;
    aiCore.r1.rotation.z += dt * .5; aiCore.r2.rotation.z -= dt * .35;
    const s = 1 + Math.sin(t * 1.8) * .05; aiCore.core.scale.setScalar(s);
    aiCore.parts.rotation.y += dt * .22;
  }
  // 端侧小脑：慢速自转 + 呼吸，明显比中枢"安静"，体现它们是常驻而不是在密集推理
  for (const b of edgeBrains) {
    b.node.rotation.y += dt * .22; b.node.rotation.x += dt * .09;
    b.shell.rotation.y -= dt * .13;
    b.ring.rotation.z += dt * .3;
    const k = 1 + Math.sin(t * 1.1 + b.ph) * .07;
    b.node.scale.setScalar(k);
    // 光晕偶尔"亮一下"，模拟小脑上报（WARN 级）
    const pulse = Math.max(0, Math.sin(t * .7 + b.ph * 2.3) - .88) / .12;
    b.glow.material.opacity = .05 + pulse * .16;
    b.trail.position.y = 4.2 + (Math.sin(t * 1.6 + b.ph) * .5 + .5) * 1.4;
    // 数据包沿弧线向中枢流动：每帧把点往前推一小段，读作"上报中"
    for (let j = 0; j < b.cones.length; j++) {
      const u = (t * .13 + j / b.cones.length + b.ph * .05) % 1;
      const c = b.cones[j];
      c.position.copy(b.curve.getPoint(u));
      c.lookAt(b.curve.getPoint(Math.min(1, u + .02)));
    }
    if (b.nodeCore) { b.nodeCore.rotation.y -= dt * .4; b.nodeCore.rotation.x += dt * .17; }
    if (b.curve && b.dots) {
      const P = b.dots.geometry.attributes.position.array.length / 3;
      const base = (t * .11 + b.ph * .16) % 1;
      const arr = b.dots.geometry.attributes.position.array;
      for (let i = 0; i < P; i++) {
        const u = (base + i / P) % 1;
        const p3 = b.curve.getPoint(u);
        arr[i * 3] = p3.x; arr[i * 3 + 1] = p3.y; arr[i * 3 + 2] = p3.z;
      }
      b.dots.geometry.attributes.position.needsUpdate = true;
    }
  }
  // 扫描环上下扫掠
  if (scanRing) {
    const u = (Math.sin(t * .16) * .5 + .5);
    scanRing.g.position.y = 3 + u * 108;
    scanRing.pts.material.opacity = .2 + u * .45;
    scanRing.g.rotation.y += dt * .05;
  }
  // 无人机
  for (const d of drones) {
    d.t += dt * d.sp;
    const a = d.t + d.ph;
    d.g.position.set(d.x + Math.cos(a) * d.r, d.y + Math.sin(t * .9 + d.ph) * 2.2, d.z + Math.sin(a) * d.r * .62);
    d.g.rotation.y = -a;
    if (d.g.userData.rotors) for (const r of d.g.userData.rotors) r.rotation.y += dt * 40;
    d.g.children[d.g.children.length - 1].material.color.setHex(Math.sin(t * 6 + d.ph) > 0 ? 0xff4a4a : 0x551111);
  }
  // 道路光流
  if (roadFlows) {
    const { mesh, n } = roadFlows; let k = 0;
    for (let i = 0; i < n; i++) {
      const u = ((t * .11 + i / n) % 1 + 1) % 1;
      dummy.position.set(-230 + u * 460, .5, 36); dummy.scale.setScalar(.7); dummy.rotation.set(0, 0, 0); dummy.updateMatrix();
      mesh.setMatrixAt(k++, dummy.matrix);
    }
    for (let i = 0; i < n; i++) {
      const u = ((t * .09 + i / n) % 1 + 1) % 1;
      dummy.position.set(-230 + (1 - u) * 460, .5, -104); dummy.updateMatrix();
      mesh.setMatrixAt(k++, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  }
  // 罐车沿厂区道路行驶
  for (const tr of trucks) {
    const r = tr.route;
    tr.t += dt * tr.sp / 260; if (tr.t > 1) tr.t -= 1;
    const pts = r.pts;
    if (!Array.isArray(pts) || pts.length < 2) continue;
    const n = pts.length - 1, u = Math.max(0, Math.min(.999, tr.t)) * n;
    const i = Math.min(n - 1, Math.floor(u)), f = u - i;
    const p0 = pts[i], p1 = pts[i + 1];
    if (!p0 || !p1) continue;
    const x0 = p0[0], z0 = p0[1], x1 = p1[0], z1 = p1[1];
    tr.g.position.set(x0 + (x1 - x0) * f, 0, z0 + (z1 - z0) * f);
    tr.g.rotation.y = Math.atan2(-(z1 - z0), x1 - x0);
  }
  // ---- 智能化特效动画 ----
  if (fx.groundGrid) {
    for (const w of fx.groundGrid.waves) {
      w.ph = (w.ph + dt * .12) % 1;
      const r = 14 + w.ph * 96;          // 只覆盖核心装置区，不扫满整片地坪
      w.ring.scale.setScalar(r);
      w.ring.material.opacity = .30 * (1 - w.ph) * (1 - w.ph);
    }
  }
  if (fx.pillars) {
    for (const pl of fx.pillars) {
      for (let i = 0; i < pl.ph.length; i++) {
        pl.ph[i] = (pl.ph[i] + dt * .22) % 1;
        pl.pos[i * 3 + 1] = pl.ph[i] * pl.h;
      }
      pl.geo.attributes.position.needsUpdate = true;
    }
  }
  if (fx.alerts) {
    for (const a of fx.alerts) {
      a.ph = (a.ph + dt * .55) % 1;
      a.rings.forEach((ring, i) => {
        const u = (a.ph + i / a.rings.length) % 1;
        ring.scale.setScalar(.4 + u * 2.6);
        ring.material.opacity = .55 * (1 - u);
      });
    }
  }
  if (fx.sats) {
    for (const st of fx.sats) {
      const a = t * st.sp + st.ph;
      st.g.position.set(Math.cos(a) * st.r, st.yOff + Math.sin(a * 1.7 + st.tilt) * 3.2, Math.sin(a) * st.r);
      st.g.rotation.y = -a;
      st.g.rotation.z = st.tilt * .4;
    }
  }
  if (fx.thoughts) {
    for (const th of fx.thoughts) {
      th.ph = (th.ph + dt * .26) % 1;
      const r = 6 + th.ph * 54;          // 半径收在核心装置区上空，避免俯瞰成大块扇形
      th.arc.scale.setScalar(r);
      th.arc.rotation.z += dt * th.spin;
      th.arc.material.opacity = .50 * (1 - th.ph) * (1 - th.ph);
    }
  }
  if (fx.bases) {
    for (const b of fx.bases) {
      b.ticks.rotation.y += dt * b.spin * .8;
      b.r1.material.opacity = .55 + Math.sin(t * 2.4) * .25;
    }
  }
  if (fx.rain) {
    const { geo, pos, spd, N } = fx.rain;
    for (let i = 0; i < N; i++) {
      pos[i * 3 + 1] -= spd[i] * dt;
      if (pos[i * 3 + 1] < .5) pos[i * 3 + 1] = 100;
    }
    geo.attributes.position.needsUpdate = true;
  }
  // 航标灯
  for (let i = 0; i < beacons.length; i++) beacons[i].scale.setScalar(Math.sin(t * 3 + i * 2) > .2 ? 1.4 : .25);
  // 火炬火焰
  if (flare) {
    const f = .86 + Math.sin(t * 9) * .1 + Math.sin(t * 17.3) * .05;
    flare.c1.scale.set(f, 1 + Math.sin(t * 11) * .14, f);
    flare.c2.scale.set(1 / f, 1 + Math.sin(t * 13 + 1) * .12, 1 / f);
    if (flare.c3) flare.c3.scale.set(1.1 / f, 1 + Math.sin(t * 15) * .16, 1.1 / f);
    flare.light.intensity = 900 + Math.sin(t * 12) * 260 + Math.sin(t * 23) * 140;
  }
  // 蒸汽
  for (const s of steam) {
    for (let i = 0; i < s.life.length; i++) {
      s.life[i] += dt * .07; if (s.life[i] > 1) s.life[i] -= .92;
      const u = s.life[i];
      // 用固定的相位偏移（按粒子索引离散成几组），避免每颗乱飘成"断续白弧"
      const ph = (i % 7) * .9;
      s.pos[i * 3] = s.origin.x + Math.sin(u * 3.2 + ph) * u * 11 + u * 30;
      s.pos[i * 3 + 1] = s.origin.y + u * s.rise;
      s.pos[i * 3 + 2] = s.origin.z + Math.cos(u * 2.6 + ph) * u * 11 + u * 6;
      // 前 1/4 生命周期淡入，后 1/3 淡出
      // 单颗再压低：寿命中段多颗仍会叠在同一处，单颗太实就叠成白块
      const k = .6 * Math.min(1, u * 4) * Math.min(1, (1 - u) * 3);
      s.col[i * 3] = s.col[i * 3 + 1] = s.col[i * 3 + 2] = k;
    }
    s.geo.attributes.position.needsUpdate = true;
    s.geo.attributes.color.needsUpdate = true;
  }
  // HUD 智能体文案轮播
  hudTick(dt);
}

/* ========== HUD ========== */
const AGENT_MSGS = [
  '<b>中枢大脑</b> · 1 套主用 + 1 套热备 · 全端侧部署，数据不出厂',
  '<b>端侧小脑 7/7 在线</b> · 反应器 / 精馏塔 / 压缩机 / 换热网络 / 公用工程 / 安全报警',
  '小脑 R-201 上报 <b>WARN</b> · 热点评分 0.87 · 已转大脑跨环节耦合判定',
  '<b>大脑</b> 联合两小脑证据 · 判定同一根因 · 置信 94.2% · 待 setpoint 批准门',
  '小脑 P-2103A 振动趋势异常 · <b>预测 26h</b> 后越限 · 大脑已排入检修建议',
  '断脑测试通过 · 切断大脑后 6 个小脑均保持监测 · 本环节安全指标无下降',
  '全厂 <b>3,842</b> 个测点接入 · 小脑只加载本环节知识切片 · 大脑承载全库 RAG',
];
let hudT = 0, hudI = 0;
const hudEl = document.getElementById('agentmsg');
function hudTick(dt) {
  hudT += dt;
  if (hudT > 4.2) {
    hudT = 0; hudI = (hudI + 1) % AGENT_MSGS.length;
    hudEl.style.opacity = 0;
    setTimeout(() => { hudEl.innerHTML = AGENT_MSGS[hudI]; hudEl.style.opacity = 1; }, 220);
  }
}
hudEl.style.transition = 'opacity .22s';

/* ========== 入口 ========== */
const fpsEl = document.getElementById('fps');
let frames = 0, fpsT = 0;
function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), .05), t = clock.elapsedTime;
  updateAnimations(dt, t);
  updateNext(dt, t);
  controls.update();
  renderer.render(scene, camera);
  frames++; fpsT += dt;
  if (fpsT >= .5) { if (CONFIG.showFps) fpsEl.textContent = `${Math.round(frames / fpsT)} FPS`; frames = 0; fpsT = 0; }
}
window.__scene = scene; window.__camera = camera;
window.__view = (p, t) => { camAnim=null; camera.position.set(...p); controls.target.set(...t); controls.update(); };
addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});

(async () => {
  const bar = document.querySelector('#bar i'), step = document.getElementById('step');
  const steps = [
    ['构建清晨天空与工业光照', () => { createSky(); createGround(); createLights(); }],
    ['建设流化床、反应器与精馏装置', createHeroUnit],
    ['铺设主干管廊与厂际连接', createRacks],
    ['建设冷却塔、罐区与公用设施', () => { createTankFarm(); createUtilities(); createFlare(); }],
    ['布置厂区道路、车辆与物流设施', createSiteDetail],
    ['建设生产厂房、配套设施与两级智能体', createNextScene],
    ['生成运行数据面板', () => { createPanels(); createBackdrop(); }],
  ];
  // 每步之间让出主线程；rAF 在后台/不可见标签会被浏览器暂停，这里用 rAF 与 60ms 定时器竞速兜底
  const yieldFrame = () => new Promise(r => { let done = false; const fn = () => { if (!done) { done = true; r(); } }; requestAnimationFrame(fn); setTimeout(fn, 60); });
  for (let i = 0; i < steps.length; i++) {
    step.textContent = steps[i][0]; bar.style.width = `${(i / steps.length) * 100}%`;
    await yieldFrame();
    steps[i][1]();
  }
  // 全厂统一开启投影/受影（构建完成后再遍历一次，避免每处构造函数都要改）
  enableShadows(scene);
  bar.style.width = '100%';
  await yieldFrame();
  const loader = document.getElementById('loader'); loader.style.opacity = '0';
  setTimeout(() => loader.remove(), 900);
  animate();
})();

