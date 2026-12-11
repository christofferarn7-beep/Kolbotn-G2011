/*
 * 3d/scene.js – tegner en demo med three.js (pakket med i appen, ingen CDN).
 * Mørk «A Kampdag»: kveld på kunstgresset under flomlys, ekte skygger fra lyskasteren, tåke som går over
 * i mørket rundt øvelsen. Innendørs: varm lampe over parkett. Figurene og utstyret lages fra de samme
 * formene som 2.0 (kjerne.js), så stillinger og mål er like.
 */
import {
  WebGLRenderer, Scene, PerspectiveCamera, BufferGeometry, Float32BufferAttribute, Uint16BufferAttribute,
  Mesh, MeshStandardMaterial, MeshBasicMaterial, ShaderMaterial, SpotLight, DirectionalLight, HemisphereLight,
  PlaneGeometry, SphereGeometry, BoxGeometry, CanvasTexture, Color, Fog, Vector3, Quaternion, Object3D,
  Sprite, SpriteMaterial, AdditiveBlending, BackSide, RepeatWrapping, SRGBColorSpace, NeutralToneMapping,
  PCFShadowMap, DoubleSide, ShadowMaterial
} from 'three';
import { D2R, clamp, figurFormer, utstyrFormer, utstyrDeler, lagBakke, css } from './kjerne.js';

/* Farger fra lagets oppsett (CSS-variablene), så et nytt lag får sin egen figur uten kodeendring. */
function lagFarger() {
  const cs = typeof getComputedStyle === 'function' ? getComputedStyle(document.documentElement) : null;
  const v = (navn, std) => {
    const x = cs ? cs.getPropertyValue(navn).trim() : '';
    return /^#[0-9a-f]{6}$/i.test(x) ? x : std;
  };
  /* Figuren i lagets aksentfarge, gjort klar nok til å synes under flomlyset (metning opp, lyshet ca. 55 %) */
  const figur = new Color(v('--lag-aksent', '#7CC4FF'));
  const hsl = {};
  figur.getHSL(hsl);
  figur.setHSL(hsl.h, Math.max(hsl.s, 0.7), clamp(hsl.l, 0.45, 0.56));
  return { figur: '#' + figur.getHexString(), makker: '#D5DCE4', kjegle: v('--kjegle', '#F08A3C') };
}

function geometri(g) {
  const b = new BufferGeometry();
  b.setAttribute('position', new Float32BufferAttribute(g.P, 3));
  b.setAttribute('normal', new Float32BufferAttribute(g.N || g.P, 3));
  b.setIndex(new Uint16BufferAttribute(g.I, 1));
  b.computeBoundingSphere();
  return b;
}

/* Kunstgress: klippestriper på 5 m og litt korn. Ett bilde dekker 10 × 10 m og gjentas. */
function gressTekstur() {
  const N = 256, c = document.createElement('canvas');
  c.width = N; c.height = N;
  const g = c.getContext('2d');
  g.fillStyle = '#2B6A33'; g.fillRect(0, 0, N / 2, N);
  g.fillStyle = '#26602E'; g.fillRect(N / 2, 0, N / 2, N);
  const d = g.getImageData(0, 0, N, N);
  let s = 7;
  const tilf = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < d.data.length; i += 4) {
    const k = 0.95 + tilf() * 0.1;
    d.data[i] *= k; d.data[i + 1] *= k; d.data[i + 2] *= k;
  }
  g.putImageData(d, 0, 0);
  return c;
}

/* Parkett: bord på 1,4 × 0,18 m med forskjøvne skjøter. Bildet dekker 2,8 × 1,44 m. */
function parkettTekstur() {
  const W = 512, H = 264, c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d');
  const rad = H / 8, bord = W / 2;
  let s = 3;
  const tilf = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let r = 0; r < 8; r++) {
    const fors = (r * 0.37 % 1) * bord;
    for (let b = -1; b < 3; b++) {
      const l = 0.84 + tilf() * 0.24;
      g.fillStyle = `rgb(${Math.round(158 * l)},${Math.round(117 * l)},${Math.round(79 * l)})`;
      g.fillRect(b * bord + fors, r * rad, bord, rad);
      g.fillStyle = 'rgba(40, 24, 10, 0.5)';
      g.fillRect(b * bord + fors, r * rad, 2, rad);
    }
    g.fillStyle = 'rgba(40, 24, 10, 0.45)';
    g.fillRect(0, r * rad, W, 1.5);
  }
  return c;
}

/* Fotball: tolv svarte femkanter rundt hjørnene i et ikosaeder, tegnet som et kart rundt kula. */
function ballTekstur() {
  const W = 256, H = 128, c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d');
  const d = g.createImageData(W, H);
  const a = 0.5257, b = 0.8507;
  const ico = [[0, a, b], [0, a, -b], [a, b, 0], [-a, b, 0], [b, 0, a], [-b, 0, a]];
  for (let y = 0; y < H; y++) {
    const th = (y + 0.5) / H * Math.PI;
    for (let x = 0; x < W; x++) {
      const ph = (x + 0.5) / W * Math.PI * 2;
      const o = [-Math.cos(ph) * Math.sin(th), Math.cos(th), Math.sin(ph) * Math.sin(th)];
      let m = 0;
      for (const v of ico) m = Math.max(m, Math.abs(o[0] * v[0] + o[1] * v[1] + o[2] * v[2]));
      const k = clamp((m - 0.938) / 0.014, 0, 1);
      const i = (y * W + x) * 4;
      d.data[i] = 247 - 241 * k; d.data[i + 1] = 247 - 239 * k; d.data[i + 2] = 242 - 228 * k; d.data[i + 3] = 255;
    }
  }
  g.putImageData(d, 0, 0);
  return c;
}

function glorieTekstur() {
  const N = 128, c = document.createElement('canvas');
  c.width = N; c.height = N;
  const g = c.getContext('2d');
  const r = g.createRadialGradient(N / 2, N / 2, 0, N / 2, N / 2, N / 2);
  r.addColorStop(0, 'rgba(255, 250, 235, 1)');
  r.addColorStop(0.12, 'rgba(255, 244, 220, 0.55)');
  r.addColorStop(0.4, 'rgba(255, 236, 200, 0.12)');
  r.addColorStop(1, 'rgba(255, 236, 200, 0)');
  g.fillStyle = r;
  g.fillRect(0, 0, N, N);
  return c;
}

const HIMMEL_VS = 'varying vec3 vD;void main(){vD=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);gl_Position.z=gl_Position.w*0.9999;}';
const HIMMEL_FS = 'uniform vec3 uZen;uniform vec3 uHor;uniform vec3 uGlow;varying vec3 vD;'
  + 'void main(){float y=max(vD.y,0.0);vec3 c=mix(uHor,uZen,pow(y,0.5));c+=uGlow*0.09*exp(-y*12.0);gl_FragColor=vec4(c,1.0);}';

/** Bygger scenen. Returnerer et objekt som avspilleren styrer hver ramme. */
export function lagScene(lerret, spec, komp, valg = {}) {
  const renderer = new WebGLRenderer({ canvas: lerret, antialias: true, alpha: false, powerPreference: 'high-performance' });
  const liten = Math.min(window.innerWidth, window.innerHeight) < 600;
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = NeutralToneMapping;
  renderer.toneMappingExposure = spec.indoor ? 1.0 : 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;

  const farger = Object.assign(lagFarger(), valg.farger || {});
  const inne = !!spec.indoor;
  const scene = new Scene();
  const himmel = inne
    ? { zen: '#060508', hor: '#211A16', glow: '#FFE6C2' }
    : { zen: '#03080F', hor: '#0C1A2B', glow: '#FFF4DE' };
  scene.background = new Color(himmel.hor);
  scene.fog = new Fog(himmel.hor, 30, 120);
  const kamera = new PerspectiveCamera(45, 1, 0.25, 900);

  const bakke = lagBakke(spec, komp);
  const cx = (bakke.x0 + bakke.x1) / 2, cz = -(bakke.y0 + bakke.y1) / 2;
  const R = Math.max(7, 0.5 * Math.hypot(bakke.x1 - bakke.x0, bakke.y1 - bakke.y0) - 1);
  const ting = [];
  const husk = (x) => { ting.push(x); return x; };

  /* Himmel */
  const himmelMat = husk(new ShaderMaterial({
    vertexShader: HIMMEL_VS, fragmentShader: HIMMEL_FS, side: BackSide, depthWrite: false, fog: false,
    uniforms: { uZen: { value: new Color(himmel.zen) }, uHor: { value: new Color(himmel.hor) }, uGlow: { value: new Color(himmel.glow) } }
  }));
  const himmelGeo = husk(new SphereGeometry(450, 24, 12));
  const himmelKule = new Mesh(himmelGeo, himmelMat);
  himmelKule.renderOrder = -1;
  scene.add(himmelKule);

  /* Lys: en lyskaster gir det lyse feltet rundt øvelsen; et parallelt lys fra samme kant gir skyggene,
     med skyggekartet tilpasset øvelsesfeltet (skarpt også i store øvelser som 40 m sprint). */
  const L = new Vector3(0.35, 0.9, 0.42).normalize();
  const nokkel = new SpotLight(inne ? 0xFFF1E0 : 0xFFF6E8, inne ? 0.9 : 1.1, 0, 1, 0.75, 0);
  const avst = R * 3 + 24;
  nokkel.position.set(cx + L.x * avst, L.y * avst, cz + L.z * avst);
  nokkel.target.position.set(cx, 0, cz);
  nokkel.angle = Math.min(1.2, Math.atan((R * 1.9) / avst));
  scene.add(nokkel, nokkel.target);
  const sol = new DirectionalLight(inne ? 0xFFF1E0 : 0xFFF6E8, inne ? 1.8 : 2.0);
  const sAvst = R + 20;
  sol.position.set(cx + L.x * sAvst, L.y * sAvst, cz + L.z * sAvst);
  sol.target.position.set(cx, 0, cz);
  sol.castShadow = true;
  const kart = liten ? 1024 : 2048;
  sol.shadow.mapSize.set(kart, kart);
  const sk = sol.shadow.camera;
  const halv = R * 1.15 + 1;
  sk.left = -halv; sk.right = halv; sk.top = halv; sk.bottom = -halv;
  sk.near = 1; sk.far = sAvst * 2 + 10;
  sk.updateProjectionMatrix();
  sol.shadow.bias = -0.0006;
  sol.shadow.normalBias = 0.04;
  sol.shadow.radius = 3;
  scene.add(sol, sol.target);
  const fyll = new DirectionalLight(inne ? 0x8E8AA0 : 0x8FA6D0, inne ? 0.35 : 0.45);
  fyll.position.set(-0.5, 0.82, -0.3);
  scene.add(fyll);
  const kant = new DirectionalLight(inne ? 0x6F8FC0 : 0x7FB8FF, inne ? 0.5 : 0.9);
  kant.position.set(-0.3, 0.5, -1);
  scene.add(kant);
  scene.add(new HemisphereLight(inne ? 0x2A2420 : 0x20324F, inne ? 0x1A120A : 0x0E1F12, inne ? 0.7 : 0.8));
  /* Svakt lys fra kameraet, så figuren aldri blir en svart silhuett når den har lyskasteren i ryggen */
  const kamLys = new DirectionalLight(inne ? 0xFFE9D0 : 0xDCE8FF, inne ? 0.5 : 0.7);
  scene.add(kamLys, kamLys.target);

  /* Bakken: gress eller parkett, og bakkemerkene (linjer, soner, stigen, avstander) oppå */
  const bunn = husk(new CanvasTexture(inne ? parkettTekstur() : gressTekstur()));
  bunn.colorSpace = SRGBColorSpace;
  bunn.wrapS = bunn.wrapT = RepeatWrapping;
  bunn.anisotropy = renderer.capabilities.getMaxAnisotropy();
  if (inne) bunn.repeat.set(1600 / 2.8, 1600 / 1.44); else bunn.repeat.set(160, 160);
  const bunnGeo = husk(new PlaneGeometry(1600, 1600));
  const bunnMat = husk(new MeshStandardMaterial({ map: bunn, roughness: inne ? 0.55 : 0.95, metalness: 0 }));
  const gulv = new Mesh(bunnGeo, bunnMat);
  gulv.rotation.x = -Math.PI / 2;
  gulv.position.set(cx, 0, cz);
  gulv.receiveShadow = true;
  scene.add(gulv);
  const merkTex = husk(new CanvasTexture(bakke.canvas));
  merkTex.colorSpace = SRGBColorSpace;
  merkTex.anisotropy = bunn.anisotropy;
  const merkGeo = husk(new PlaneGeometry(bakke.x1 - bakke.x0, bakke.y1 - bakke.y0));
  const merkMat = husk(new MeshStandardMaterial({ map: merkTex, transparent: true, depthWrite: false, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
  merkMat.map.generateMipmaps = true;
  const merk = new Mesh(merkGeo, merkMat);
  merk.rotation.x = -Math.PI / 2;
  merk.position.set(cx, 0.006, cz);
  merk.renderOrder = 1;
  merk.receiveShadow = true;
  scene.add(merk);
  /* Skyggene: et eget lag som bare tegner skygge, så de synes like godt som i 2.0 selv med mye fyllys */
  const skyggeGeo = husk(new PlaneGeometry(R * 2.4 + 4, R * 2.4 + 4));
  const skyggeMat = husk(new ShadowMaterial({ color: inne ? 0x120800 : 0x000804, opacity: inne ? 0.5 : 0.55, depthWrite: false }));
  const skyggeLag = new Mesh(skyggeGeo, skyggeMat);
  skyggeLag.rotation.x = -Math.PI / 2;
  skyggeLag.position.set(cx, (spec.objects || []).some((o) => o.type === 'mat') ? 0.03 : 0.008, cz);
  skyggeLag.receiveShadow = true;
  skyggeLag.renderOrder = 2;
  scene.add(skyggeLag);

  /* Lysmaster langt ute (bare ute), med glorie rundt lampene */
  if (!inne) {
    const kaz = ((spec.cam && spec.cam.az) || 0) * D2R;
    const fram = Math.atan2(-Math.cos(kaz), Math.sin(kaz)) / D2R;
    const D = R + 46;
    const mastGeo = husk(new BoxGeometry(1, 1, 1));
    const mastMat = husk(new MeshStandardMaterial({ color: '#18222D', roughness: 0.8 }));
    const lampeMat = husk(new MeshBasicMaterial({ color: '#FFF6E6', fog: false, toneMapped: false }));
    const glorie = husk(new CanvasTexture(glorieTekstur()));
    const glorieMat = husk(new SpriteMaterial({ map: glorie, blending: AdditiveBlending, depthWrite: false, fog: false, transparent: true, opacity: 0.85 }));
    for (const a of [fram - 21, fram + 21, fram + 159, fram - 159]) {
      const r = a * D2R, x = cx + Math.cos(r) * D, z = cz + Math.sin(r) * D, h = 15;
      const mast = new Mesh(mastGeo, mastMat);
      mast.scale.set(0.42, h, 0.42);
      mast.position.set(x, h / 2, z);
      scene.add(mast);
      const hode = new Object3D();
      hode.position.set(x, h, z);
      hode.rotation.set(0, Math.atan2(cx - x, cz - z), 0, 'YXZ');
      hode.rotateX(0.42);
      const ramme = new Mesh(mastGeo, mastMat);
      ramme.scale.set(3.4, 1.5, 0.3);
      ramme.position.set(0, -0.75, -0.12);
      const lampe = new Mesh(mastGeo, lampeMat);
      lampe.scale.set(3.1, 1.25, 0.06);
      lampe.position.set(0, -0.7, 0.05);
      hode.add(ramme, lampe);
      scene.add(hode);
      const s = new Sprite(glorieMat);
      s.scale.set(16, 16, 1);
      s.position.set(x, h - 0.7, z);
      scene.add(s);
    }
  }

  /* Figurene: én form per kroppsdel, plassert med matrisene fra byggFigur */
  const G = { mesh: (g) => husk(geometri(g)) };
  const figForm = figurFormer(G);
  const utForm = utstyrFormer(G);
  const matCache = new Map();
  const mat = (farge, vari) => {
    const n = farge + '|' + (vari || '');
    if (!matCache.has(n)) {
      const c = new Color(farge);
      if (vari === 'ledd') c.multiplyScalar(0.8);
      const m = new MeshStandardMaterial({ color: c, roughness: 0.55, metalness: 0, side: DoubleSide });
      /* Figuren lyser svakt i sin egen farge, så den kan leses på avstand og i motlys */
      if (vari === 'figur' || vari === 'ledd') { m.emissive = c.clone(); m.emissiveIntensity = 0.16; }
      matCache.set(n, husk(m));
    }
    return matCache.get(n);
  };
  const figFarge = (navn) => (navn === 'figur' ? farger.figur : navn === 'makker' ? farger.makker : css(navn));
  const LEDD = new Set(['jSh', 'jEl', 'jKn', 'jAn']);
  const figurer = new Map();
  function figur(akt) {
    if (figurer.has(akt.id)) return figurer.get(akt.id);
    const f = { deler: [], farge: figFarge(akt.farge) };
    figurer.set(akt.id, f);
    return f;
  }

  /* Ballene */
  const ballTex = husk(new CanvasTexture(ballTekstur()));
  ballTex.colorSpace = SRGBColorSpace;
  const ballGeo = husk(new SphereGeometry(0.11, 32, 16));
  const ballMat = husk(new MeshStandardMaterial({ map: ballTex, roughness: 0.42 }));
  const baller = new Map();

  /* Utstyr (kjegler, vegg, mål, brett …) lages på nytt når steget byttes */
  let utstyr = [];
  let utstyrIdx = -1;
  const kjegleFarge = (c) => (!c || c === 'oransje' ? farger.kjegle : css(c));
  function byggUtstyr(idx, brett) {
    for (const m of utstyr) scene.remove(m);
    utstyr = utstyrDeler(spec, utForm, brett, idx).map(([geo, m, farge, skygge]) => {
      const erKjegle = geo === utForm.cone;
      const me = new Mesh(geo, mat(erKjegle ? kjegleFarge(farge) : css(farge)));
      me.matrixAutoUpdate = false;
      me.matrix.fromArray(m);
      me.castShadow = !!skygge;
      me.receiveShadow = true;
      scene.add(me);
      return me;
    });
    utstyrIdx = idx;
  }

  const q = new Quaternion();
  const v3 = new Vector3();

  return {
    renderer, scene, kamera, bakke,
    /** Oppdaterer figurer, ball og utstyr for en ramme. */
    oppdater({ figurer: liste, ballPos, ballRot, brett, idx }) {
      if (idx !== utstyrIdx) byggUtstyr(idx, brett);
      else if (brett) utstyrDeler(spec, utForm, brett, idx).forEach(([, m], i) => { if (utstyr[i]) utstyr[i].matrix.fromArray(m); });
      const synlige = new Set();
      for (const { akt, bygd } of liste) {
        const f = figur(akt);
        synlige.add(akt.id);
        bygd.deler.forEach(([navn, m], i) => {
          let me = f.deler[i];
          if (!me) {
            me = new Mesh(figForm[navn], mat(f.farge, LEDD.has(navn) ? 'ledd' : 'figur'));
            me.matrixAutoUpdate = false;
            me.castShadow = true;
            me.receiveShadow = false; // ingen selvskygge: gir flekker på figuren med grovt skyggekart på mobil
            f.deler[i] = me;
            scene.add(me);
          }
          me.visible = true;
          me.matrix.fromArray(m);
          me.matrixWorldNeedsUpdate = true;
        });
      }
      for (const [id, f] of figurer) if (!synlige.has(id)) f.deler.forEach((m) => { m.visible = false; });
      for (const id in ballPos) {
        let b = baller.get(id);
        if (!b) {
          b = new Mesh(ballGeo, ballMat);
          b.castShadow = true;
          b.receiveShadow = false;
          baller.set(id, b);
          scene.add(b);
        }
        const p = ballPos[id], r = ballRot[id];
        b.position.set(p[0], p[1], -p[2]);
        if (r) b.quaternion.copy(q.set(r.q[0], r.q[1], r.q[2], r.q[3]));
      }
    },
    /** Kamera fra øye, mål og opp-retning (samme regning som 2.0). */
    settKamera(oye, mal, opp, fovy, W, H, avstand) {
      kamera.fov = fovy / D2R;
      kamera.aspect = W / H;
      kamera.position.set(oye[0], oye[1], oye[2]);
      kamera.up.set(opp[0], opp[1], opp[2]);
      kamera.lookAt(mal[0], mal[1], mal[2]);
      kamera.updateProjectionMatrix();
      kamera.updateMatrixWorld();
      himmelKule.position.copy(kamera.position);
      kamLys.position.set(oye[0], oye[1] + 2, oye[2]);
      kamLys.target.position.set(mal[0], mal[1], mal[2]);
      kamLys.target.updateMatrixWorld();
      scene.fog.near = Math.max(28, avstand * 2.4);
      scene.fog.far = Math.max(115, avstand * 6.5);
    },
    storrelse(W, H, dpr) {
      renderer.setPixelRatio(dpr);
      renderer.setSize(W, H, false);
    },
    tegn() { renderer.render(scene, kamera); },
    /** Punkt [x, høyde, kart-y] til skjermpiksler (null bak kameraet). */
    proj(p, W, H) {
      v3.set(p[0], p[1], -p[2]).applyMatrix4(kamera.matrixWorldInverse);
      if (v3.z > -0.05) return null;
      const w = -v3.z;
      v3.applyMatrix4(kamera.projectionMatrix);
      return [(v3.x * 0.5 + 0.5) * W, (1 - (v3.y * 0.5 + 0.5)) * H, w];
    },
    frigi() {
      for (const t of ting) t.dispose && t.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
    }
  };
}

