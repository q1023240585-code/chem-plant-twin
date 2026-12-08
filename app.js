


/* ========== CONFIG ========== */
const CONFIG = {
  palette: {
    skyTop: '#101632', skyMid: '#33203f', horizon: '#b25f38',
    fog: '#2a2030', ground: '#0d0e12',
    steel: 0xc9ced6, frame: 0x5e636b, pipeOrange: 0xe2732a, pipeTeal: 0x17b9c6,
    catalyst: 0x8fd98a, liquid: 0x6f8a3a, data: 0x39c6ff, beacon: 0xff3b2f, distant: 0x232833,
  },
  camera: { pos: [204, 146, 248], target: [-6, 38, -26], minDistance: 50, maxDistance: 1100, maxPolar: 1.46 },
  fogDensity: 0.0014,
  exposure: 1.22,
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
  gr.addColorStop(0, '#0b1026'); gr.addColorStop(.18, CONFIG.palette.skyTop);
  gr.addColorStop(.34, CONFIG.palette.skyTop);   // 顶部连续过渡，避免球顶极点处压出橙色断层
  gr.addColorStop(.455, CONFIG.palette.skyMid); gr.addColorStop(.51, CONFIG.palette.horizon);
  // 地平线以下多点过渡（色阶够密才不会出现横贯画面的色带）
  gr.addColorStop(.517, '#a8562f'); gr.addColorStop(.53, '#8e4a2c');
  gr.addColorStop(.545, '#6b3a28'); gr.addColorStop(.562, '#4b2c28');
  gr.addColorStop(.585, '#33222a'); gr.addColorStop(.625, '#241a22');
  gr.addColorStop(.665, '#1c1620'); gr.addColorStop(.77, '#121016'); gr.addColorStop(1, '#0a090c');
  g.fillStyle = gr; g.fillRect(0, 0, 4, 512);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const sky = new THREE.Mesh(new THREE.SphereGeometry(2400, 48, 64),
    new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide, fog: false }));
  scene.add(sky);

  const gc = document.createElement('canvas'); gc.width = gc.height = 256;
  const gg = gc.getContext('2d'), rg = gg.createRadialGradient(128, 128, 0, 128, 128, 128);
  rg.addColorStop(0, 'rgba(255,172,92,.22)');
  rg.addColorStop(.22, 'rgba(240,132,66,.14)');
  rg.addColorStop(.45, 'rgba(198,88,44,.05)');
  rg.addColorStop(.7, 'rgba(110,46,28,.008)');
  rg.addColorStop(1, 'rgba(0,0,0,0)');
  gg.fillStyle = rg; gg.fillRect(0, 0, 256, 256);
  const gt = new THREE.CanvasTexture(gc); gt.colorSpace = THREE.SRGBColorSpace;
  // 用加性混合：渐变外圈的 0 是"加 0"，不会留下一块半透明矩形边
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: gt, transparent: true, depthWrite: false, depthTest: false, fog: false,
    blending: THREE.AdditiveBlending
  }));
  glow.position.set(-820, 200, -980); glow.scale.set(900, 320, 1); glow.renderOrder = -1; scene.add(glow);
}

/* ========== 地面 / 道路 ========== */
const PAD = { w: 480, d: 260, cx: 0, cz: 0 };
function createGround() {
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(6000, 6000),
    new THREE.MeshStandardMaterial({ color: 0x0b0c10, metalness: .1, roughness: .85, envMapIntensity: .04 }));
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
  scene.add(new THREE.HemisphereLight(0x8296cc, 0x3a2a22, 2.35));
  // 主光放在相机侧上方（右前上），影子投向画面内（左后），才看得见设备落地
  const sun = new THREE.DirectionalLight(0xffc08a, 2.9); sun.position.set(-520, 300, 260); scene.add(sun);
  // 主光投影：整个厂区（480×260）都要落在阴影视锥里，否则只有局部有影子
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  const sc = sun.shadow.camera;
  sc.left = -300; sc.right = 300; sc.top = 300; sc.bottom = -300; sc.near = 50; sc.far = 1200;
  sun.shadow.bias = -0.0008;
  sun.shadow.normalBias = .6;
  const fill = new THREE.DirectionalLight(0x9ccfff, .78); fill.position.set(260, 170, 300); scene.add(fill);
  const rim = new THREE.DirectionalLight(0xa8bcf0, .55); rim.position.set(-260, 120, 340); scene.add(rim);
  // 顶光：大面积厂区俯视时，防止顶面全黑
  const top = new THREE.DirectionalLight(0xcfe2ff, .5); top.position.set(40, 420, 80); scene.add(top);
  // 局部点光：只给关键高光点，别把夜景点亮成白天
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
  for (let i = 0; i < 6; i++) {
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
  for (let r = 0; r < rows.length; r++) for (let c = 0; c < 4; c++) {
    const x = x0 + c * dx, z = rows[r];
    const [R0, H0] = sizeSet[(r * 4 + c) % 3];
    const R = R0 + rnd() * .9, H = H0 + rnd() * 1.6;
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
    g.add(t); addContactShadow(g, R + 3, x, z);
  }
  // 防火堤：四周围墙 + 内部分隔
  const dikeMat = new THREE.MeshStandardMaterial({ color: 0x5a5f66, metalness: .04, roughness: .94, emissive: 0x24282d, emissiveIntensity: .5 });
  for (const [x, z, w, d] of [[-140, 44, 136, 1.6], [-140, 132, 136, 1.6], [-208, 88, 1.6, 90], [-72, 88, 1.6, 90]]) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, 2.2, d), dikeMat); m.position.set(x, 1.1, z); g.add(m);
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
    addContactShadow(g, 11, x, z);
  }
  // 球罐防火堤（围住新球罐位置）
  const dike2Mat = dikeMat;
  for (const [x, z, w, d] of [[128, 50, 60, 1.6], [128, 98, 60, 1.6], [99, 74, 1.6, 50], [157, 74, 1.6, 50]]) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, 2.2, d), dike2Mat); m.position.set(x, 1.1, z); g.add(m);
  }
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
  g.add(makePipe([[-5.6, 24, 0], [-2, 24, 0], [8.5, 24, 0], [8.5, 29, -5], [5.4, 29, -5]], .6, MAT.steelD));
  g.add(makePipe([[8.5, 0.6, -5], [8.5, 0.6, 0], [5.4, 0.6, 0], [5.4, 8.6, 0]], .32, MAT.steelD));
  g.add(createStructure(6.4, 28, [11, 20, 27.5], 5.2));
  addContactShadow(g, 12);
  scene.add(g);
}
function createStirredReactor() {
  const g = new THREE.Group(); g.position.set(-4, 0, 5); g.scale.setScalar(HERO);
  for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(.3, .3, 4.4, 10), MAT.frame);
    leg.position.set(sx * 3.1, 2.2, sz * 3.1); g.add(leg);
  }
  g.add(makeVessel([[0, 3], [2.5, 3.3], [4.6, 5.4], [4.6, 15.8], [4.2, 17], [3.0, 17.9], [1.5, 18.4], [0, 18.5]]));
  const jacket = new THREE.Mesh(new THREE.CylinderGeometry(4.95, 4.95, 8, 44, 1, true, CONFIG.cutaway.start, CONFIG.cutaway.length), MAT.steelD);
  jacket.position.y = 10.8; g.add(jacket);
  const liq = new THREE.Mesh(new THREE.LatheGeometry([new THREE.Vector2(0, 3.5), new THREE.Vector2(2.3, 3.8), new THREE.Vector2(4.25, 5.6), new THREE.Vector2(4.25, 11.6), new THREE.Vector2(0, 11.6)], 44,
    CONFIG.cutaway.start, CONFIG.cutaway.length), MAT.liquid);
  g.add(liq);
  const liqTop = new THREE.Mesh(new THREE.CircleGeometry(4.25, 44,
    Math.PI / 2 - CONFIG.cutaway.start - CONFIG.cutaway.length, CONFIG.cutaway.length), MAT.liquidTop);
  liqTop.rotation.x = -Math.PI / 2; liqTop.position.y = 11.6; g.add(liqTop);
  const manway = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.3, 1.1, 20), MAT.steel); manway.position.y = 18.5; g.add(manway);
  const base = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.5, 1.4, 20), MAT.steelD); base.position.y = 19.9; g.add(base);
  const coupling = new THREE.Mesh(new THREE.CylinderGeometry(.45, .45, .8, 12), MAT.steelD); coupling.position.y = 20.6; g.add(coupling);
  const motor = new THREE.Group(); motor.position.y = 22.4;
  motor.add(new THREE.Mesh(new THREE.BoxGeometry(2.4, 2.4, 2.4), MAT.motor));
  for (let k = 0; k < 7; k++) {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(.12, 1.9, 2.5), MAT.steelD); fin.position.x = -1.2 + k * .4; fin.position.y = -.2; motor.add(fin);
  }
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(.6, .6, .5, 12), MAT.steelD); cap.position.y = 1.45; motor.add(cap);
  const box = new THREE.Mesh(new THREE.BoxGeometry(1.1, .7, .5), MAT.motor); box.position.set(0, .3, 1.45); motor.add(box);
  g.add(motor);
  const ag = new THREE.Group();
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(.25, .25, 13, 10), MAT.steel); shaft.position.y = 12.2; ag.add(shaft);
  for (const y of [7, 12]) {
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(.55, .55, .6, 12), MAT.steel); hub.position.y = y; ag.add(hub);
    for (const rot of [0, Math.PI / 2]) {
      const blade = new THREE.Mesh(new THREE.BoxGeometry(3.4, .55, .14), MAT.steel); blade.position.y = y; blade.rotation.y = rot; ag.add(blade);
    }
  }
  g.add(ag); agitator = ag;
  g.add(createStructure(6, 16, [8.5, 15.5], 4.95));
  addContactShadow(g, 11);
  scene.add(g);
}
function createDistillationColumn(x, z, height) {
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
  for (const [a, b] of branches) scene.add(makePipe([a, b], .5, MAT.orange, .8));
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
  for (let i = 0; i < 6; i++) {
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
  // 底部：两级脑健康度（一长一短两条，直观读出"1 大 + N 小"）
  g.fillStyle = 'rgba(9,30,52,.8)'; rr(g, 62, 540, 900, 26, 13); g.fill();
  g.strokeStyle = 'rgba(90,200,250,.28)'; g.lineWidth = 1.4; g.stroke();
  // 大脑：占 1 段
  g.fillStyle = 'rgba(80,200,255,.85)'; rr(g, 70, 546, 92, 14, 7); g.fill();
  g.fillStyle = 'rgba(150,235,255,.98)'; g.font = '600 20px "Microsoft YaHei",sans-serif';
  g.textAlign = 'left'; g.fillText('大脑 1', 168, 558);
  // 小脑：6 段小方块
  for (let i = 0; i < 6; i++) {
    g.fillStyle = 'rgba(126,240,192,.8)';
    rr(g, 258 + i * 34, 546, 26, 14, 5); g.fill();
  }
  g.fillStyle = 'rgba(126,240,192,.95)'; g.font = '600 20px "Microsoft YaHei",sans-serif';
  g.fillText('端侧小脑 6/6 在线', 468, 558);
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
  const PANEL_KINDS = [0, 2, 1, 5, 3, 4];   // KPI、智能体诊断、趋势、告警、塔剖面、知识检索
  window.__panelCanvases = [];
  for (let i = 0; i < 6; i++) {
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

/* ========== 远景厂区 ========== */
let steam = null, beacons = [];
function createBackdrop() {
  const rnd = seededRandom(21), d = new THREE.Object3D();
  // 远景不做城市高楼：改成"相邻化工园区"的轮廓——细高塔器、卧罐、球罐、球形罐组、管廊骨架
  // 远景剪影：抬亮 + 关雾。否则会被暗紫雾染成一条横贯画面的黑带
  // 远景：颜色贴近雾色 + 开启雾，形成空气透视（不再边缘偏硬像背景板）
  const mat = new THREE.MeshBasicMaterial({ color: 0x30354a, fog: true });
  const towers = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1, 1, 10), mat, 130);
  const boxes = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), mat, 60);
  const drums = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1, 1, 14), mat, 70);
  const spheres = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 12, 9), mat, 40);
  const pick = (lo, hi) => { const a = rnd() * Math.PI * 2, dist = lo + rnd() * (hi - lo); return [Math.cos(a) * dist, Math.sin(a) * dist]; };
  // 细高塔器（炼厂/裂解装置轮廓）
  for (let i = 0; i < 130; i++) {
    let [x, z] = pick(340, 620);
    while (z > 40 && Math.abs(x) < 330) [x, z] = pick(340, 620);
    const h = 18 + rnd() * 42, r = 1.4 + rnd() * 2.6;
    d.scale.set(r, h, r); d.position.set(x, h / 2, z); d.updateMatrix(); towers.setMatrixAt(i, d.matrix);
  }
  // 厂房/炉箱（矮而宽，点缀在塔群之间）
  for (let i = 0; i < 60; i++) {
    let [x, z] = pick(360, 640);
    while (z > 40 && Math.abs(x) < 330) [x, z] = pick(360, 640);
    const h = 5 + rnd() * 9, w = 9 + rnd() * 16;
    d.scale.set(w, h, w * (.5 + rnd() * .6)); d.position.set(x, h / 2, z); d.updateMatrix(); boxes.setMatrixAt(i, d.matrix);
  }
  // 卧罐（横躺，靠旋转读出圆柱感）
  for (let i = 0; i < 70; i++) {
    let [x, z] = pick(350, 600);
    while (z > 40 && Math.abs(x) < 330) [x, z] = pick(350, 600);
    const r = 2.2 + rnd() * 3, len = 8 + rnd() * 18;
    d.scale.set(r, len, r); d.rotation.z = Math.PI / 2; d.position.set(x, r + 1, z);
    d.updateMatrix(); drums.setMatrixAt(i, d.matrix);
    d.rotation.z = 0;
  }
  // 球罐群（LPG 仓储轮廓）
  for (let i = 0; i < 40; i++) {
    let [x, z] = pick(380, 640);
    while (z > 40 && Math.abs(x) < 330) [x, z] = pick(380, 640);
    const r = 4 + rnd() * 5.5;
    d.scale.set(r, r, r); d.position.set(x, r + 1, z); d.updateMatrix(); spheres.setMatrixAt(i, d.matrix);
  }
  towers.computeBoundingSphere(); boxes.computeBoundingSphere();
  drums.computeBoundingSphere(); spheres.computeBoundingSphere();
  scene.add(towers, boxes, drums, spheres);

  const beaconGeo = new THREE.SphereGeometry(1.3, 8, 6);
  const stackMat = new THREE.MeshBasicMaterial({ color: 0x343a50, fog: true });
  const stacks = [[120, -230, 150], [-330, -180, 130], [300, 40, 122], [-420, 160, 108], [40, -330, 165]];
  for (const [x, z, h] of stacks) {
    const s = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 5.4, h, 14), stackMat); s.position.set(x, h / 2, z); scene.add(s);
    const band = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 3.4, 4, 14), new THREE.MeshBasicMaterial({ color: 0x8f96a2 })); band.position.set(x, h - 7, z); scene.add(band);
    const b = new THREE.Mesh(beaconGeo, new THREE.MeshBasicMaterial({ color: CONFIG.palette.beacon, fog: false }));
    b.position.set(x, h + 1.6, z); scene.add(b); beacons.push(b);
  }
  // 蒸汽 / 烟羽
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'), rg = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  rg.addColorStop(0, 'rgba(255,255,255,.46)'); rg.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = rg; g.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.generateMipmaps = false; tex.minFilter = THREE.LinearFilter;   // 同 DOT_TEX：避免小粒子退化成方块
  steam = [];
  const origins = [];
  for (const [x, z, h] of stacks) origins.push([x, h + 2, z, 150, 15, .16, 34]);
  // 冷却塔白雾（更大更软）
  origins.push([150, 56, -78, 220, 34, .12, 46]);
  origins.push([180, 48, -52, 190, 30, .12, 42]);
  // 裂解炉烟囱
  for (const x of [74, 94, 114, 134]) origins.push([x, 49, -63, 70, 8, .1, 26]);
  for (const [x, y, z, N, size, op, rise] of origins) {
    const pos = new Float32Array(N * 3), life = new Float32Array(N), col = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) life[i] = .08 + rnd() * .92;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3).setUsage(THREE.DynamicDrawUsage));
    // 尺寸从 size*2.4 收到 size*1.5：原来的尺寸在近景会被放成一大片白纸。
    // 再配顶点色按年龄淡入——刚出生的粒子全挤在烟囱口，不淡入会叠成不透明白块。
    const pts = new THREE.Points(geo, new THREE.PointsMaterial({ map: tex, color: 0xe8dccb, size: size * 1.5, vertexColors: true, transparent: true, opacity: op * .2, depthWrite: false, sizeAttenuation: true }));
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
  '<b>端侧小脑 6/6 在线</b> · 反应器 / 精馏塔 / 压缩机 / 换热网络 / 公用工程 / 安全报警',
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
  controls.update();
  renderer.render(scene, camera);
  frames++; fpsT += dt;
  if (fpsT >= .5) { if (CONFIG.showFps) fpsEl.textContent = `${Math.round(frames / fpsT)} FPS`; frames = 0; fpsT = 0; }
}
window.__scene = scene; window.__camera = camera;
window.__view = (p, t) => { camera.position.set(...p); controls.target.set(...t); controls.update(); };
addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});

(async () => {
  const bar = document.querySelector('#bar i'), step = document.getElementById('step');
  const steps = [
    ['铺设厂区与道路', () => { createSky(); createGround(); createLights(); }],
    ['建设常减压与催化裂化装置', () => { createCDU(); createFCC(); }],
    ['安装乙烯裂解炉群', createCracker],
    ['建造罐区与公用工程', () => { createTankFarm(); const u = createUtilities(); window.__ct = u; }],
    ['建造控制室与火炬', () => { createControlRoom(); createFlare(); }],
    ['吊装核心反应与分离装置', createHeroUnit],
    ['架设全厂管廊', createRacks],
    ['布置厂区细节 · 罐车 / 泛光灯 / 装卸区', createSiteDetail],
    ['接入数字孪生 · 传感器 / 扫描 / AI 中枢 / 特效层', () => {
      createSensors(); createAICore(); createEdgeBrains(); createScanRing(); createDrones();
      arcPulses = createArcs(); createRoadFlows();
      createAIFX(); createAIFX2();
    }],
    ['点亮全息面板与远景', () => {
      createPanels(); createBackdrop();
      createLabel('常减压装置', -176, 92, -68, 'CDU · 800 万吨/年');
      createLabel('催化裂化', -100, 62, -74, 'FCC · 300 万吨/年');
      createLabel('乙烯裂解', 22, 78, -94, 'CRACKER · 120 万吨/年');   // 原 x=104 在正面机位会被右侧面板压住只露一个字
      createLabel('原料罐区', -148, 34, 82, 'TANK FARM · 48 万 m³');
      createLabel('公用工程', 92, 100, -62, 'UTILITIES');   // 原 x=176 在正面/俯视机位会被右侧面板盖住
      createLabel('中央控制室', -62, 32, 42, 'CCR');
      createLabel('火炬', 150, 132, -70, 'FLARE');   // 原 x=206 在俯视机位会被右上「数据面板」按钮压住
      createLabel('核心反应与分离', 30, 26, 50, 'REACTION & SEPARATION');   // 作为区域牌放在核心区正前方的前场：脑球占住了上方空间，左右两侧又各有小脑标签
      // 两级脑标注：中枢高、小脑贴各自装置，字体层级通过 y 高度和副标区分
      createLabel('中枢大脑', -2, 136, 4, 'CENTRAL BRAIN · 全端侧', true);   // 内核 10.8 / 外骨架 17.6 / 光罩 22.8，标签须抬到 y=186 以上
      // 小脑标签直接从 EDGE_DEFS 生成：位置与 3D 节点共用同一份数据，改坐标不会漏改标签
      for (const d of EDGE_DEFS) {
        createLabel(d.name, d.x, d.y + (d.ly || 14), d.z, 'EDGE · ' + d.sub.split('· ')[1]);
      }
    }],
    ['绑定交互', () => controls.update()],
  ];
  for (let i = 0; i < steps.length; i++) {
    step.textContent = steps[i][0]; bar.style.width = `${(i / steps.length) * 100}%`;
    await new Promise(r => requestAnimationFrame(r));
    steps[i][1]();
  }
  // 全厂统一开启投影/受影（构建完成后再遍历一次，避免每处构造函数都要改）
  enableShadows(scene);
  bar.style.width = '100%';
  await new Promise(r => requestAnimationFrame(r));
  const loader = document.getElementById('loader'); loader.style.opacity = '0';
  setTimeout(() => loader.remove(), 900);
  animate();
})();

