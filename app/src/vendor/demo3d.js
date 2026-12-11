/*
 * demo3d.js – 3D-demoer av øvelser for Kolbotn G2011.
 * Ren WebGL, ingen eksterne bibliotek. Viser en blå figur som gjør øvelsen, med kjegler,
 * avstander, tekst og norsk stemme (talesyntesen i nettleseren). Innholdet (spesifikasjonen
 * for hver øvelse) ligger i databasen, ikke her.
 */
(function (global) {
'use strict';

/* ---------- Matte ---------- */

const D2R = Math.PI / 180;
const TAU = Math.PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const EASE = {
  lin: (t) => t,
  io: (t) => t * t * (3 - 2 * t),
  in: (t) => t * t,
  out: (t) => 1 - (1 - t) * (1 - t),
  in3: (t) => t * t * t,
  out3: (t) => 1 - Math.pow(1 - t, 3)
};

/* 4x4-matriser, kolonnevis slik WebGL vil ha dem. */
function M4() {
  const m = new Float32Array(16);
  m[0] = m[5] = m[10] = m[15] = 1;
  return m;
}
function mul(a, b) {
  const o = new Float32Array(16);
  for (let c = 0; c < 4; c++) {
    const b0 = b[c * 4], b1 = b[c * 4 + 1], b2 = b[c * 4 + 2], b3 = b[c * 4 + 3];
    o[c * 4] = a[0] * b0 + a[4] * b1 + a[8] * b2 + a[12] * b3;
    o[c * 4 + 1] = a[1] * b0 + a[5] * b1 + a[9] * b2 + a[13] * b3;
    o[c * 4 + 2] = a[2] * b0 + a[6] * b1 + a[10] * b2 + a[14] * b3;
    o[c * 4 + 3] = a[3] * b0 + a[7] * b1 + a[11] * b2 + a[15] * b3;
  }
  return o;
}
function mulN() {
  let m = arguments[0];
  for (let i = 1; i < arguments.length; i++) m = mul(m, arguments[i]);
  return m;
}
function T(x, y, z) { const m = M4(); m[12] = x; m[13] = y; m[14] = z; return m; }
function S(x, y, z) { const m = M4(); m[0] = x; m[5] = y; m[10] = z; return m; }
function RX(a) { const m = M4(), c = Math.cos(a), s = Math.sin(a); m[5] = c; m[6] = s; m[9] = -s; m[10] = c; return m; }
function RY(a) { const m = M4(), c = Math.cos(a), s = Math.sin(a); m[0] = c; m[2] = -s; m[8] = s; m[10] = c; return m; }
function RZ(a) { const m = M4(), c = Math.cos(a), s = Math.sin(a); m[0] = c; m[1] = s; m[4] = -s; m[5] = c; return m; }
/* Punkt, retning og retning tilbake (transponert rotasjon). */
function tp(m, x, y, z) {
  return [m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]];
}
function td(m, x, y, z) {
  return [m[0] * x + m[4] * y + m[8] * z, m[1] * x + m[5] * y + m[9] * z, m[2] * x + m[6] * y + m[10] * z];
}
function tdi(m, x, y, z) {
  return [m[0] * x + m[1] * y + m[2] * z, m[4] * x + m[5] * y + m[6] * z, m[8] * x + m[9] * y + m[10] * z];
}
function persp(fovy, asp, n, f) {
  const t = 1 / Math.tan(fovy / 2), m = new Float32Array(16);
  m[0] = t / asp; m[5] = t; m[10] = (f + n) / (n - f); m[11] = -1; m[14] = (2 * f * n) / (n - f);
  return m;
}
function norm3(v) { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; }
function cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
function lookAt(e, c, up) {
  const f = norm3([c[0] - e[0], c[1] - e[1], c[2] - e[2]]);
  const s = norm3(cross(f, up));
  const u = cross(s, f);
  const m = M4();
  m[0] = s[0]; m[4] = s[1]; m[8] = s[2];
  m[1] = u[0]; m[5] = u[1]; m[9] = u[2];
  m[2] = -f[0]; m[6] = -f[1]; m[10] = -f[2];
  m[12] = -dot(s, e); m[13] = -dot(u, e); m[14] = dot(f, e);
  return m;
}

/* ---------- Former ---------- */

/* Dreiet form rundt Y-aksen. Ringene går nedenfra og opp: [y, rx, rz]. */
function lathe(rings, seg) {
  seg = seg || 18;
  const P = [], N = [], I = [];
  const n = rings.length;
  const rz = (r) => (r.length > 2 ? r[2] : r[1]);
  for (let i = 0; i < n; i++) {
    const r = rings[i];
    const a = rings[Math.max(0, i - 1)], b = rings[Math.min(n - 1, i + 1)];
    const dy = b[0] - a[0], drx = b[1] - a[1], drz = rz(b) - rz(a);
    for (let j = 0; j <= seg; j++) {
      const t = (j / seg) * TAU, c = Math.cos(t), s = Math.sin(t);
      P.push(r[1] * c, r[0], rz(r) * s);
      let nx, ny, nz;
      if (r[1] < 1e-6 && rz(r) < 1e-6) {
        nx = 0; nz = 0; ny = i === 0 ? -1 : 1;
      } else {
        const ax = -r[1] * s, az = rz(r) * c;
        const bx = drx * c, by = dy, bz = drz * s;
        nx = by * az; ny = bz * ax - bx * az; nz = -by * ax;
        const l = Math.hypot(nx, ny, nz) || 1;
        nx /= l; ny /= l; nz /= l;
      }
      N.push(nx, ny, nz);
    }
  }
  const w = seg + 1;
  for (let i = 0; i < n - 1; i++) {
    for (let j = 0; j < seg; j++) {
      const a = i * w + j, b = a + w;
      I.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }
  return { P, N, I };
}

function ellipsoid(rx, ry, rz, seg, cy) {
  const rings = [];
  const n = 12;
  for (let k = 0; k <= n; k++) {
    const th = -Math.PI / 2 + (Math.PI * k) / n;
    rings.push([(cy || 0) + ry * Math.sin(th), rx * Math.cos(th), rz * Math.cos(th)]);
  }
  return lathe(rings, seg || 18);
}

/* Lem langs -Y fra leddet: r0 ved leddet, r1 i enden, eventuelt en bule på veien. */
function limb(L, r0, r1, bulge) {
  const rings = [];
  for (let k = 0; k <= 4; k++) {
    const th = -Math.PI / 2 + (Math.PI / 2) * (k / 4);
    rings.push([-L + r1 * Math.sin(th), r1 * Math.cos(th)]);
  }
  if (bulge) rings.push([-L * bulge[0], bulge[1]]);
  for (let k = 0; k <= 4; k++) {
    const th = (Math.PI / 2) * (k / 4);
    rings.push([r0 * Math.sin(th), r0 * Math.cos(th)]);
  }
  rings.sort((a, b) => a[0] - b[0]);
  return lathe(rings, 16);
}

function box(w, h, d, cy) {
  const x = w / 2, y = h / 2, z = d / 2, o = cy || 0;
  const F = [
    [[1, 0, 0], [[x, -y, -z], [x, y, -z], [x, y, z], [x, -y, z]]],
    [[-1, 0, 0], [[-x, -y, z], [-x, y, z], [-x, y, -z], [-x, -y, -z]]],
    [[0, 1, 0], [[-x, y, -z], [-x, y, z], [x, y, z], [x, y, -z]]],
    [[0, -1, 0], [[-x, -y, z], [-x, -y, -z], [x, -y, -z], [x, -y, z]]],
    [[0, 0, 1], [[x, -y, z], [x, y, z], [-x, y, z], [-x, -y, z]]],
    [[0, 0, -1], [[-x, -y, -z], [-x, y, -z], [x, y, -z], [x, -y, -z]]]
  ];
  const P = [], N = [], I = [];
  for (const [n, q] of F) {
    const b = P.length / 3;
    for (const p of q) { P.push(p[0], p[1] + o, p[2]); N.push(n[0], n[1], n[2]); }
    I.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }
  return { P, N, I };
}

/* Snur en form (punkter og normaler) med en matrise. Brukes for foten, som peker framover. */
function bake(g, m) {
  const P = [], N = [];
  for (let i = 0; i < g.P.length; i += 3) {
    const p = tp(m, g.P[i], g.P[i + 1], g.P[i + 2]);
    const n = td(m, g.N[i], g.N[i + 1], g.N[i + 2]);
    P.push(p[0], p[1], p[2]); N.push(n[0], n[1], n[2]);
  }
  return { P, N, I: g.I };
}

function merge(list) {
  const P = [], N = [], I = [];
  for (const g of list) {
    const b = P.length / 3;
    P.push(...g.P); N.push(...g.N);
    for (const i of g.I) I.push(i + b);
  }
  return { P, N, I };
}

/* ---------- WebGL ---------- */

/*
 * Lyset er flomlys en kveld på kunstgresset. Fargene regnes lineært (sRGB inn, gamma ut) med en myk
 * skulder, så høylys ikke blir flate hvite felter. Rundt øvelsen er det et lyst felt som går over i
 * mørk kveld. Innendørs er det en varm lampe over parketten.
 */
const GLSL_HOY = '#ifdef GL_FRAGMENT_PRECISION_HIGH\nprecision highp float;\n#else\nprecision mediump float;\n#endif\n';
const GLSL_UT = 'vec3 ut(vec3 c){vec3 o=max(c-0.8,0.0);c=min(c,0.8)+0.2*(1.0-exp(-o*5.0));return pow(c,vec3(0.4545));}'
  + 'float pool(vec2 p){return mix(uPool.w,1.0,1.0-smoothstep(uPool.z*0.85,uPool.z*2.3,length(p-uPool.xy)));}';

const VS_LIT = 'attribute vec3 aP;attribute vec3 aN;uniform mat4 uVP;uniform mat4 uM;uniform mat4 uS;varying vec3 vN;varying vec3 vW;varying vec3 vO;'
  + 'void main(){vec4 w=uS*(uM*vec4(aP,1.0));vW=w.xyz;vO=aP;vN=mat3(uM[0].xyz,uM[1].xyz,uM[2].xyz)*aN;gl_Position=uVP*w;}';
const FS_LIT = GLSL_HOY + 'varying vec3 vN;varying vec3 vW;varying vec3 vO;uniform float uBall;uniform vec3 uC;uniform vec3 uL;uniform vec3 uL2;uniform vec3 uE;uniform vec3 uFog;uniform vec2 uFR;'
  + 'uniform float uA;uniform float uShadow;uniform float uEmit;uniform float uAO;'
  + 'uniform vec3 uKey;uniform vec3 uFill;uniform vec3 uSky;uniform vec3 uBounce;uniform vec3 uRim;uniform vec4 uPool;'
  + GLSL_UT
  + 'void main(){float f=smoothstep(uFR.x,uFR.y,length(uE-vW));'
  + 'if(uShadow>0.5){gl_FragColor=vec4(uC,uA*(1.0-f));return;}'
  + 'if(uEmit>0.5){gl_FragColor=vec4(mix(uC,uFog,f*0.25),1.0);return;}'
  + 'vec3 b=pow(uC,vec3(2.2));'
  /* Fotball: tolv svarte femkanter (hjørnene i et ikosaeder), som ruller med ballen */
  + 'if(uBall>0.5){vec3 o=normalize(vO);float m=abs(dot(o,vec3(0.0,0.5257,0.8507)));m=max(m,abs(dot(o,vec3(0.0,0.5257,-0.8507))));'
  + 'm=max(m,abs(dot(o,vec3(0.5257,0.8507,0.0))));m=max(m,abs(dot(o,vec3(-0.5257,0.8507,0.0))));'
  + 'm=max(m,abs(dot(o,vec3(0.8507,0.0,0.5257))));m=max(m,abs(dot(o,vec3(-0.8507,0.0,0.5257))));'
  + 'b=mix(b,vec3(0.006,0.008,0.014),smoothstep(0.938,0.952,m));}'
  + 'vec3 n=normalize(vN);vec3 v=normalize(uE-vW);if(dot(n,v)<0.0)n=-n;'
  + 'float nl=dot(n,uL);float k=clamp((nl+0.3)/1.3,0.0,1.0);float k2=clamp((dot(n,uL2)+0.25)/1.25,0.0,1.0);'
  + 'float hemi=0.5+0.5*n.y;float ao=mix(1.0,mix(0.62,1.0,smoothstep(0.0,0.55,vW.y)),uAO);float pl=pool(vW.xz);'
  + 'vec3 h=normalize(uL+v);float sp=pow(max(dot(n,h),0.0),56.0)*step(0.0,nl);'
  + 'float fr=pow(1.0-max(dot(n,v),0.0),3.0);'
  + 'vec3 c=b*(mix(uBounce,uSky,hemi)*ao+(uKey*k+uFill*k2)*pl*mix(1.0,ao,0.5))+uKey*sp*mix(0.1,0.24,uAO)*pl+uRim*fr*mix(0.5,1.0,pl)*mix(0.15,1.0,uAO);'
  + 'gl_FragColor=vec4(mix(ut(c),uFog,f),uA);}';

const VS_GROUND = 'attribute vec3 aP;uniform mat4 uVP;varying vec3 vW;void main(){vW=aP;gl_Position=uVP*vec4(aP,1.0);}';
const FS_GROUND = GLSL_HOY + 'varying vec3 vW;uniform sampler2D uD;uniform vec4 uDB;uniform float uHD;uniform vec3 uE;uniform vec3 uFog;uniform vec2 uFR;uniform float uIndoor;'
  + 'uniform vec3 uKey;uniform vec3 uSky;uniform vec3 uL;uniform vec4 uPool;uniform vec4 uBlob[12];'
  + 'float hs(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}'
  + 'float ns(vec2 p){vec2 i=floor(p);vec2 f=fract(p);f=f*f*(3.0-2.0*f);return mix(mix(hs(i),hs(i+vec2(1.0,0.0)),f.x),mix(hs(i+vec2(0.0,1.0)),hs(i+vec2(1.0,1.0)),f.x),f.y);}'
  + GLSL_UT
  + 'void main(){vec2 p=vW.xz;float dist=length(uE-vW);vec3 c;'
  /* Parkett: bord på 1,4 × 0,18 m med forskjøvne skjøter og litt ulik farge */
  + 'if(uIndoor>0.5){float rad=floor(p.y/0.18);float px=p.x+hs(vec2(rad,7.0))*1.4;float id=hs(vec2(floor(px/1.4),rad));'
  + 'vec2 q=vec2(fract(px/1.4)*1.4,fract(p.y/0.18)*0.18);'
  + 'float fuge=smoothstep(0.0,0.008,q.y)*smoothstep(0.0,0.008,0.18-q.y)*smoothstep(0.0,0.012,q.x)*smoothstep(0.0,0.012,1.4-q.x);'
  + 'c=vec3(0.62,0.46,0.31)*(0.84+0.24*id)*(0.93+0.12*ns(vec2(p.x*1.1,p.y*24.0)));c*=mix(mix(0.6,1.0,smoothstep(3.0,10.0,dist)),1.0,fuge);}'
  /* Kunstgress: klippestriper på 5 m og litt variasjon, roligere langt unna */
  + 'else{float tri=abs(fract(p.x/10.0)-0.5)*2.0;float st=smoothstep(0.485,0.515,tri);float nf=1.0-smoothstep(25.0,90.0,dist);'
  + 'c=mix(vec3(0.15,0.37,0.18),vec3(0.185,0.435,0.215),mix(0.5,st,nf));'
  + 'c*=0.93+0.14*(ns(p*0.9)*0.6+ns(p*3.7)*0.4)*mix(0.35,1.0,nf);}'
  + 'if(uHD>0.5){vec2 uv=(p-uDB.xy)/(uDB.zw-uDB.xy);if(uv.x>=0.0&&uv.x<=1.0&&uv.y>=0.0&&uv.y<=1.0){vec4 d=texture2D(uD,uv);c=c*(1.0-d.a)+d.rgb;}}'
  /* Kontaktskygge under føtter, hofter og ball */
  + 'float ao=1.0;for(int i=0;i<12;i++){vec4 b=uBlob[i];vec2 q=(p-b.xy)/max(b.z,0.01);ao*=1.0-b.w*exp(-dot(q,q)*2.5);}'
  + 'vec3 l=pow(c,vec3(2.2))*(uSky*0.9+uKey*max(uL.y,0.0)*pool(p))*ao;'
  + 'gl_FragColor=vec4(mix(ut(l),uFog,smoothstep(uFR.x,uFR.y,dist)),1.0);}';

/* Himmelen: én trekant over hele skjermen, retningen regnes fra kameraet. Lysene får en glorie. */
const VS_SKY = 'attribute vec3 aP;uniform vec3 uF;uniform vec3 uR;uniform vec3 uU;varying vec3 vD;'
  + 'void main(){vD=uF+aP.x*uR+aP.y*uU;gl_Position=vec4(aP.xy,0.999,1.0);}';
const FS_SKY = GLSL_HOY + 'varying vec3 vD;uniform vec3 uZen;uniform vec3 uHor;uniform vec3 uGlow;uniform vec4 uLamp[4];'
  + 'void main(){vec3 d=normalize(vD);float y=max(d.y,0.0);vec3 c=mix(uHor,uZen,pow(y,0.5));c+=uGlow*0.045*exp(-y*16.0);'
  + 'for(int i=0;i<4;i++){vec4 l=uLamp[i];float g=max(dot(d,l.xyz),0.0);c+=uGlow*l.w*(pow(g,500.0)*0.5+pow(g,48.0)*0.07+pow(g,7.0)*0.035);}'
  + 'gl_FragColor=vec4(c,1.0);}';

function lagGL(canvas) {
  const gl = canvas.getContext('webgl', { antialias: true, stencil: true, alpha: false, premultipliedAlpha: false })
    || canvas.getContext('experimental-webgl', { antialias: true, stencil: true });
  if (!gl) return null;
  const prog = (vs, fs) => {
    const p = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
      const s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error('Shader: ' + gl.getShaderInfoLog(s));
      gl.attachShader(p, s);
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('Program: ' + gl.getProgramInfoLog(p));
    const u = {};
    const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) {
      const a = gl.getActiveUniform(p, i);
      u[a.name.replace(/\[0\]$/, '')] = gl.getUniformLocation(p, a.name);
    }
    return { p, u, aP: gl.getAttribLocation(p, 'aP'), aN: gl.getAttribLocation(p, 'aN') };
  };
  const lit = prog(VS_LIT, FS_LIT);
  const ground = prog(VS_GROUND, FS_GROUND);
  const sky = prog(VS_SKY, FS_SKY);
  const meshes = new Map();
  const mesh = (g) => {
    const pb = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, pb);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(g.P), gl.STATIC_DRAW);
    const nb = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, nb);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(g.N || g.P), gl.STATIC_DRAW);
    const ib = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(g.I), gl.STATIC_DRAW);
    return { pb, nb, ib, n: g.I.length };
  };
  const skjerm = mesh({ P: [-1, -1, 0, 3, -1, 0, -1, 3, 0], I: [0, 1, 2] });
  return { gl, lit, ground, sky, skjerm, mesh, meshes };
}

/*
 * Lyssettingen for en scene. Ute: fire lysmaster rundt øvelsen og et lyst felt som dekker den.
 * Inne: varm lampe og mørke vegger. Fargene er sRGB, lysstyrkene lineære.
 */
function lysFor(spec, b) {
  const inne = !!spec.indoor;
  const cx = (b.x0 + b.x1) / 2, cz = -(b.y0 + b.y1) / 2;
  const R = Math.max(7, 0.5 * Math.hypot(b.x1 - b.x0, b.y1 - b.y0) - 1);
  const lys = inne ? {
    zen: [0.02, 0.018, 0.022], hor: [0.13, 0.1, 0.085], glow: [1, 0.9, 0.76],
    key: [1.08, 1.0, 0.88], fill: [0.17, 0.16, 0.19], sky: [0.12, 0.105, 0.1], bounce: [0.1, 0.065, 0.035],
    rim: [0.3, 0.42, 0.62], skygge: [0.07, 0.04, 0.02], kant: 0.22
  } : {
    zen: [0.012, 0.03, 0.068], hor: [0.1, 0.16, 0.235], glow: [1, 0.96, 0.88],
    key: [1.06, 1.03, 0.97], fill: [0.15, 0.19, 0.28], sky: [0.07, 0.1, 0.165], bounce: [0.04, 0.075, 0.04],
    rim: [0.36, 0.64, 1.05], skygge: [0.01, 0.045, 0.03], kant: 0.3
  };
  lys.L = norm3([0.35, 0.9, 0.42]);
  lys.L2 = norm3([-0.5, 0.82, -0.3]);
  lys.pool = [cx, cz, R, lys.kant];
  /* Myke skygger: nøkkellyset tre ganger med litt ulik retning, motlyset to ganger svakere */
  const vri = (L, dx, dz) => norm3([L[0] + dx, L[1], L[2] + dz]);
  lys.pass = [
    [vri(lys.L, 0, 0), 0.14], [vri(lys.L, 0.06, -0.035), 0.14], [vri(lys.L, -0.035, 0.06), 0.14],
    [vri(lys.L2, 0, 0), 0.075], [vri(lys.L2, 0.05, 0.04), 0.075]
  ];
  lys.master = [];
  lys.lamper = [];
  if (!inne) {
    /* Masta står skrått foran og bak der kameraet ser som oftest, så de synes når kameraet står lavt */
    const kaz = ((spec.cam && spec.cam.az) || 0) * D2R;
    const fram = Math.atan2(-Math.cos(kaz), Math.sin(kaz)) / D2R;
    const D = R + 46;
    for (const a of [fram - 21, fram + 21, fram + 159, fram - 159]) {
      const r = a * D2R;
      const x = cx + Math.cos(r) * D, z = cz + Math.sin(r) * D, h = 15;
      const yaw = Math.atan2(cx - x, cz - z);
      const hode = mulN(T(x, h, z), RY(yaw), RX(0.42));
      lys.master.push([mul(T(x, 0, z), S(0.42, h - 0.6, 0.42)), '#18222D']);
      lys.master.push([mul(hode, mul(T(0, -0.75, -0.12), S(3.4, 1.5, 0.3))), '#222D39']);
      lys.lamper.push({ m: mul(hode, mul(T(0, -0.7, 0.05), S(3.1, 1.25, 0.06))), p: tp(hode, 0, -0.08, 0.1) });
    }
  }
  return lys;
}

/* Skyggen av en del: flatet ut på bakken langs lysretningen L (pekende mot lyset). */
function skyggeMatrise(L, h0) {
  return new Float32Array([1, 0, 0, 0, -L[0] / L[1], 0, -L[2] / L[1], 0, 0, 0, 1, 0, 0, h0, 0, 1]);
}

/* Kvaternioner for ballen som ruller: [x, y, z, w] */
function qMul(a, b) {
  return [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
    a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
}
function qMat(q) {
  const [x, y, z, w] = q, m = M4();
  m[0] = 1 - 2 * (y * y + z * z); m[1] = 2 * (x * y + z * w); m[2] = 2 * (x * z - y * w);
  m[4] = 2 * (x * y - z * w); m[5] = 1 - 2 * (x * x + z * z); m[6] = 2 * (y * z + x * w);
  m[8] = 2 * (x * z + y * w); m[9] = 2 * (y * z - x * w); m[10] = 1 - 2 * (x * x + y * y);
  return m;
}

/* Kritisk dempet fjær: myk start og myk stopp, uavhengig av bildefrekvensen. */
function demp(x, mal, v, tid, dt) {
  const w = 2 / Math.max(tid, 0.0001), a = w * dt;
  const e = 1 / (1 + a + 0.48 * a * a + 0.235 * a * a * a);
  const d = x - mal, tmp = (v + w * d) * dt;
  return [mal + (d + tmp) * e, (v - w * tmp) * e];
}

/* ---------- Figuren ---------- */

/* Mål i meter for en spiller på ca. 1,72 m. Figuren ser langs +Z, venstre er +X. */
const B = { hipW: 0.09, hipY: -0.065, th: 0.42, sh: 0.41, ank: 0.075, spY: 0.035, shW: 0.18, shY: 0.41, neckY: 0.465, up: 0.285, fo: 0.25 };
const STAND_PH = B.ank + B.sh + B.th - B.hipY;

const ANG = ['pitch', 'roll', 'sp', 'sr', 'sy', 'hp', 'hy',
  'lsf', 'lsa', 'lst', 'lef', 'rsf', 'rsa', 'rst', 'ref',
  'lhf', 'lha', 'lht', 'lkf', 'laf', 'rhf', 'rha', 'rht', 'rkf', 'raf'];
const NUM = ['lift', 'px', 'pz', 'lfl', 'rfl'];
const TGT = ['lF', 'rF', 'lH', 'rH'];

/* Stillinger skrives i grader og gjøres om til radianer når de leses. */
const POSE_DEG = {
  stand: { sp: 2, lsf: 4, rsf: 4, lsa: 8, rsa: 8, lef: 12, ref: 12, lhf: 1, rhf: 1, lha: 3, rha: 3, lkf: 3, rkf: 3, lfl: 1, rfl: 1 },
  ready: { pitch: 6, sp: 16, hp: -14, lsf: 18, rsf: 18, lsa: 14, rsa: 14, lef: 65, ref: 65, lhf: 38, rhf: 38, lha: 9, rha: 9, lkf: 52, rkf: 52, lfl: 1, rfl: 1 },
  hips: { sp: 2, lsf: -12, rsf: -12, lsa: 38, rsa: 38, lef: 100, ref: 100, lst: -85, rst: 85, lhf: 1, rhf: 1, lha: 4, rha: 4, lkf: 3, rkf: 3, lfl: 1, rfl: 1 }
};

function blankPose() {
  const p = {};
  for (const k of ANG) p[k] = 0;
  for (const k of NUM) p[k] = 0;
  p.lfl = 1; p.rfl = 1;
  return p;
}

/* Leser en stilling fra spesifikasjonen: navn, eller objekt med grader (base gir utgangspunktet). */
function lesPose(def) {
  const p = blankPose();
  const fyll = (d) => {
    if (!d) return;
    if (typeof d === 'string') { fyll(POSE_DEG[d] || POSE_DEG.stand); return; }
    if (d.base) fyll(d.base);
    for (const k in d) {
      if (k === 'base') continue;
      const v = d[k];
      if (ANG.includes(k)) p[k] = v * D2R;
      else if (NUM.includes(k) || k === 'ph') p[k] = v;
      else if (TGT.includes(k) || k === 'kP' || k === 'eP') p[k] = v ? v.slice() : v;
    }
  };
  if (typeof def === 'string') fyll(def);
  else {
    if (!def || def.base == null) fyll('stand');
    fyll(def);
  }
  return p;
}

function kopierPose(a) {
  const p = Object.assign({}, a);
  for (const k of TGT) if (a[k]) p[k] = a[k].slice();
  return p;
}

/* Blander to stillinger. Mål for hender og føtter blandes bare når begge har dem. */
function blandPose(a, b, u) {
  const p = {};
  for (const k of ANG) p[k] = a[k] + (b[k] - a[k]) * u;
  for (const k of NUM) p[k] = (a[k] || 0) + ((b[k] || 0) - (a[k] || 0)) * u;
  if (a.ph != null && b.ph != null) p.ph = a.ph + (b.ph - a.ph) * u;
  for (const k of TGT) {
    if (a[k] && b[k]) p[k] = [lerp(a[k][0], b[k][0], u), lerp(a[k][1], b[k][1], u), lerp(a[k][2], b[k][2], u)];
  }
  p.kP = u < 0.5 ? a.kP || b.kP : b.kP || a.kP;
  p.eP = u < 0.5 ? a.eP || b.eP : b.eP || a.eP;
  return p;
}

/* To-leddet IK i lokale koordinater. pole viser hvor kneet eller albuen skal peke. */
function ik2(v, L1, L2, pole, arm) {
  const d = Math.hypot(v[0], v[1], v[2]);
  const dd = clamp(d, Math.abs(L1 - L2) + 1e-3, L1 + L2 - 1e-3);
  const u = d > 1e-6 ? [v[0] / d, v[1] / d, v[2] / d] : [0, -1, 0];
  const cosA = clamp((L1 * L1 + dd * dd - L2 * L2) / (2 * L1 * dd), -1, 1);
  const sinA = Math.sqrt(1 - cosA * cosA);
  const pd = dot(pole, u);
  let w = [pole[0] - pd * u[0], pole[1] - pd * u[1], pole[2] - pd * u[2]];
  const wl = Math.hypot(w[0], w[1], w[2]);
  if (wl < 1e-5) w = arm ? [0, 0, -1] : [0, 0, 1];
  else w = [w[0] / wl, w[1] / wl, w[2] / wl];
  const t = [cosA * u[0] + sinA * w[0], cosA * u[1] + sinA * w[1], cosA * u[2] + sinA * w[2]];
  const sa = Math.asin(clamp(t[0], -1, 1));
  const f = Math.atan2(t[2], -t[1]);
  const M0 = mul(RX(-f), RZ(sa));
  const q = tdi(M0, (u[0] * dd - L1 * t[0]) / L2, (u[1] * dd - L1 * t[1]) / L2, (u[2] * dd - L1 * t[2]) / L2);
  const bend = Math.acos(clamp(-q[1], -1, 1));
  let tw = 0;
  if (Math.sin(bend) > 0.03) tw = arm ? Math.atan2(q[0], q[2]) : Math.atan2(-q[0], -q[2]);
  return { f, sa, tw, bend };
}

/* Former til figuren. Lages én gang per tegneflate. */
function figurFormer(G) {
  const f = {};
  f.pelvis = G.mesh(ellipsoid(0.15, 0.1, 0.105, 18, -0.03));
  f.torso = G.mesh(lathe([[-0.02, 0, 0], [0.0, 0.12, 0.085], [0.1, 0.13, 0.09], [0.22, 0.15, 0.095], [0.33, 0.17, 0.1], [0.41, 0.175, 0.098], [0.455, 0.15, 0.085], [0.49, 0.09, 0.065], [0.505, 0, 0]], 20));
  f.neck = G.mesh(lathe([[-0.01, 0], [0, 0.046], [0.11, 0.042], [0.12, 0]], 14));
  f.head = G.mesh(ellipsoid(0.092, 0.113, 0.102, 20, 0));
  f.nose = G.mesh(ellipsoid(0.02, 0.026, 0.022, 10, 0));
  f.upper = G.mesh(limb(B.up, 0.05, 0.041, [0.4, 0.052]));
  f.fore = G.mesh(limb(B.fo, 0.04, 0.03, [0.3, 0.043]));
  f.hand = G.mesh(ellipsoid(0.03, 0.05, 0.042, 12, -0.05));
  f.thigh = G.mesh(limb(B.th, 0.078, 0.052, [0.35, 0.08]));
  f.shin = G.mesh(limb(B.sh, 0.054, 0.036, [0.3, 0.06]));
  f.foot = G.mesh(bake(ellipsoid(0.046, 0.125, 0.038, 14, 0), mul(T(0, -0.04, 0.07), RX(Math.PI / 2))));
  f.jSh = G.mesh(ellipsoid(0.052, 0.052, 0.052, 14));
  f.jEl = G.mesh(ellipsoid(0.041, 0.041, 0.041, 12));
  f.jKn = G.mesh(ellipsoid(0.055, 0.055, 0.055, 12));
  f.jAn = G.mesh(ellipsoid(0.038, 0.038, 0.038, 10));
  return f;
}

/*
 * Bygger figuren: matriser for hver del, kontaktpunkter og navngitte punkter.
 * st: { x, z, yaw (modellvinkel), floor }. Står figuren på bakken (ingen ph og ingen mål),
 * flyttes den opp eller ned så laveste punkt treffer gulvet, pluss lift.
 */
function byggFigur(st, pose, former) {
  const floor = st.floor || 0;
  const A = mul(T(st.x, 0, st.z), RY(st.yaw));
  const harMal = !!(pose.lF || pose.rF || pose.lH || pose.rH);
  const fast = pose.ph != null || harMal;
  const ph = pose.ph != null ? pose.ph : STAND_PH;
  const P = mulN(A, T(-(pose.px || 0), ph + floor, pose.pz || 0), RX(pose.pitch), RZ(pose.roll));
  const Sp = mulN(P, T(0, B.spY, 0), RX(pose.sp), RZ(pose.sr), RY(-pose.sy));
  const Hd = mulN(Sp, T(0, B.neckY, 0), RX(pose.hp), RY(-pose.hy));
  const deler = [];
  const kontakt = [];
  const pkt = {};
  const ang = {};
  deler.push(['pelvis', P], ['torso', Sp], ['neck', Hd]);
  const hode = mul(Hd, T(0, 0.205, 0));
  deler.push(['head', hode], ['nose', mul(hode, T(0, -0.01, 0.098))]);
  kontakt.push([tp(hode, 0, 0, 0), 0.105]);
  kontakt.push([tp(P, 0, -0.08, -0.07), 0.09], [tp(P, 0, -0.05, 0.09), 0.03]);
  kontakt.push([tp(Sp, 0, 0.3, 0.1), 0.02], [tp(Sp, 0, 0.26, -0.09), 0.02]);
  pkt.head = tp(hode, 0, 0.02, 0.02);
  pkt.headTop = tp(hode, 0, 0.115, 0.03);
  pkt.chest = tp(Sp, 0, 0.32, 0.12);
  for (const s of ['l', 'r']) {
    const sg = s === 'l' ? 1 : -1;
    /* Bein */
    const J = mul(P, T(sg * B.hipW, B.hipY, 0));
    let hf = pose[s + 'hf'], ha = pose[s + 'ha'], ht = pose[s + 'ht'], kf = pose[s + 'kf'];
    const ft = pose[s + 'F'];
    if (ft) {
      const w = tp(A, -ft[0], ft[1] + floor, ft[2]);
      const v = tdi(J, w[0] - J[12], w[1] - J[13], w[2] - J[14]);
      const kp = pose.kP ? [pose.kP[0] * sg, pose.kP[1], pose.kP[2]] : [sg * 0.12, 0, 1];
      const r = ik2(v, B.th, B.sh, kp, false);
      hf = r.f; ha = sg * r.sa; ht = r.tw; kf = r.bend;
      ang[s + 'hf'] = hf; ang[s + 'ha'] = ha; ang[s + 'ht'] = ht; ang[s + 'kf'] = kf;
    }
    const Th = mulN(J, RX(-hf), RZ(sg * ha), RY(ht));
    const Kn = mulN(Th, T(0, -B.th, 0), RX(kf));
    let af = pose[s + 'af'];
    const fl = pose[s + 'fl'];
    if (fl > 0) {
      const kz = td(Kn, 0, 0, 1), ky = td(Kn, 0, -1, 0);
      if (Math.abs(ky[1]) > 0.2) af += fl * Math.atan(-kz[1] / ky[1]);
    }
    const An = mulN(Kn, T(0, -B.sh, 0), RX(af));
    deler.push(['thigh', Th], ['jKn', Kn], ['shin', Kn], ['jAn', mul(Kn, T(0, -B.sh, 0))], ['foot', An]);
    kontakt.push([tp(An, 0, -0.078, -0.045), 0], [tp(An, 0, -0.075, 0.175), 0], [tp(An, 0, -0.076, 0.12), 0], [tp(Kn, 0, -0.01, 0.045), 0.03]);
    pkt[s + 'Foot'] = tp(An, 0, -0.03, 0.12);
    pkt[s + 'Toe'] = tp(An, 0, -0.04, 0.2);
    pkt[s + 'Knee'] = tp(Kn, 0, 0, 0.05);
    pkt[s + 'Thigh'] = tp(Th, 0, -0.3, 0.09);
    /* Armer */
    const JS = mul(Sp, T(sg * B.shW, B.shY, 0));
    let sf = pose[s + 'sf'], sa = pose[s + 'sa'], stw = pose[s + 'st'], ef = pose[s + 'ef'];
    const ht2 = pose[s + 'H'];
    if (ht2) {
      const w = tp(A, -ht2[0], ht2[1] + floor, ht2[2]);
      const v = tdi(JS, w[0] - JS[12], w[1] - JS[13], w[2] - JS[14]);
      const ep = pose.eP ? [pose.eP[0] * sg, pose.eP[1], pose.eP[2]] : [sg * 0.35, -0.2, -1];
      const r = ik2(v, B.up, B.fo + 0.06, ep, true);
      sf = r.f; sa = sg * r.sa; stw = r.tw; ef = r.bend;
      ang[s + 'sf'] = sf; ang[s + 'sa'] = sa; ang[s + 'st'] = stw; ang[s + 'ef'] = ef;
    }
    const U = mulN(JS, RX(-sf), RZ(sg * sa), RY(stw));
    const F = mulN(U, T(0, -B.up, 0), RX(-ef));
    const W = mul(F, T(0, -B.fo, 0));
    deler.push(['jSh', JS], ['upper', U], ['jEl', F], ['fore', F], ['hand', W]);
    kontakt.push([tp(W, 0, -0.06, 0), 0.035], [tp(F, 0, 0, 0), 0.04]);
    pkt[s + 'Hand'] = tp(W, 0, -0.06, 0);
  }
  let dy = 0;
  if (!fast) {
    let min = Infinity;
    for (const [p, r] of kontakt) min = Math.min(min, p[1] - r);
    dy = floor - min + (pose.lift || 0);
  } else {
    dy = pose.lift || 0;
  }
  if (dy !== 0) {
    for (const d of deler) {
      const m = new Float32Array(d[1]);
      m[13] += dy;
      d[1] = m;
    }
    for (const k in pkt) pkt[k] = [pkt[k][0], pkt[k][1] + dy, pkt[k][2]];
  }
  pkt.pelvis = [P[12], P[13] + dy, P[14]];
  return { deler, pkt, dy, ang, ph: P[13] + dy - floor };
}

/* Høyden på bekkenet når stillingen står på bakken (brukes når nøkler blandes). */
function bekkenHoyde(pose) {
  const r = byggFigur({ x: 0, z: 0, yaw: 0, floor: 0 }, pose, null);
  return r.ph;
}

/* ---------- Bevegelse ---------- */

/* Løpesteg: hofte, kne og ankel gjennom ett steg (fase 0 = foten treffer bakken). */
const CYC = {
  sprint: { h: [25, 5, -15, -28, -8, 35, 62, 48], k: [18, 38, 22, 25, 95, 125, 85, 30], a: [-8, -8, 12, 40, 25, 0, -10, -12] },
  jog: { h: [20, 6, -10, -18, -5, 18, 32, 30], k: [15, 38, 25, 22, 65, 90, 60, 22], a: [-8, -10, 5, 28, 20, 5, -8, -10] },
  walk: { h: [22, 14, 2, -10, -14, 4, 22, 26], k: [4, 14, 6, 6, 38, 60, 22, 4], a: [-12, 0, 4, 8, 18, 4, -6, -12] },
  quick: { h: [18, 8, -6, -12, 4, 30, 42, 30], k: [22, 36, 26, 30, 78, 100, 70, 32], a: [2, 0, 10, 34, 30, 10, 0, 0] }
};
function cyc(arr, p) {
  const n = arr.length;
  const x = (((p % 1) + 1) % 1) * n;
  const i = Math.floor(x), t = x - i;
  const p0 = arr[(i - 1 + n) % n], p1 = arr[i % n], p2 = arr[(i + 1) % n], p3 = arr[(i + 2) % n];
  return 0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (-p0 + 3 * p1 - 3 * p2 + p3) * t * t * t);
}

function stegLengde(v, style) {
  if (style === 'dribble') return 2 * (0.36 + 0.1 * v);
  if (style === 'quick') return 2 * (0.3 + 0.05 * v);
  const w = clamp((2.3 - v) / 0.9, 0, 1);
  return lerp(2 * (0.55 + 0.165 * v), 2 * (0.38 + 0.24 * v), w);
}

function runPose(ph, v, acc, lat, style) {
  const p = lesPose('stand');
  const walkW = style === 'quick' ? 0 : clamp((2.3 - v) / 0.9, 0, 1);
  const sI = clamp((v - 3) / 4.5, 0, 1);
  const drib = style === 'dribble';
  const quick = style === 'quick';
  const val = (key, q) => {
    if (quick) return cyc(CYC.quick[key], q);
    const run = lerp(cyc(CYC.jog[key], q), cyc(CYC.sprint[key], q), drib ? sI * 0.3 : sI);
    return lerp(run, cyc(CYC.walk[key], q), walkW);
  };
  for (const s of ['l', 'r']) {
    const q = ph + (s === 'l' ? 0 : 0.5);
    p[s + 'hf'] = val('h', q) * D2R;
    p[s + 'kf'] = (val('k', q) + (drib ? 12 : 0)) * D2R;
    p[s + 'af'] = val('a', q) * D2R;
    p[s + 'fl'] = 0;
    p[s + 'ha'] = 3 * D2R;
    const hipO = val('h', ph + (s === 'l' ? 0.5 : 0));
    let gain = lerp(lerp(0.8, 1.15, sI), 0.55, walkW);
    let elb = lerp(lerp(88, 84, sI), 18, walkW);
    if (quick) { gain = 1.0; elb = 88; }
    if (drib) { gain *= 0.45; elb = 40; }
    const sf = gain * hipO + (quick ? 0 : lerp(-4, 0, walkW));
    p[s + 'sf'] = sf * D2R;
    p[s + 'ef'] = (elb + (walkW < 1 && !drib ? 0.22 * sf * (1 - walkW) : 0)) * D2R;
    p[s + 'sa'] = (drib ? 24 : lerp(8, 10, sI)) * D2R;
  }
  const lean = lerp(lerp(6, 10, sI), 3, walkW) + (drib ? 10 : 0) + (quick ? 6 : 0) + clamp(acc * 3.2, -14, 30);
  p.pitch = lean * D2R;
  p.sp = (drib ? 12 : 3) * D2R;
  p.roll = clamp(lat * 2.4, -26, 26) * D2R;
  p.hp = -lean * 0.55 * D2R + (drib ? 10 * D2R : 0);
  const w = clamp(v / 0.5, 0, 1);
  return w < 1 ? blandPose(lesPose(drib ? { base: 'ready', pitch: 10, sp: 16 } : 'stand'), p, w) : p;
}

/* ---------- Stier (kartkoordinater: x mot høyre, y framover/oppover på kartet) ---------- */

function vinkelDiff(a, b) {
  let d = b - a;
  while (d > Math.PI) d -= TAU;
  while (d < -Math.PI) d += TAU;
  return d;
}

/* Sentripetal Catmull-Rom gjennom punktene, tett samplet. */
function lagSti(pts) {
  const Q = [];
  for (const p of pts) {
    const l = Q[Q.length - 1];
    if (!l || Math.hypot(p[0] - l[0], p[1] - l[1]) > 1e-3) Q.push([p[0], p[1]]);
  }
  if (Q.length === 1) Q.push([Q[0][0], Q[0][1] + 0.01]);
  const n = Q.length;
  const E = [[2 * Q[0][0] - Q[1][0], 2 * Q[0][1] - Q[1][1]], ...Q, [2 * Q[n - 1][0] - Q[n - 2][0], 2 * Q[n - 1][1] - Q[n - 2][1]]];
  const ut = [];
  const kt = (a, b, t) => t + Math.pow(Math.hypot(b[0] - a[0], b[1] - a[1]), 0.5) + 1e-6;
  for (let i = 1; i < E.length - 2; i++) {
    const p0 = E[i - 1], p1 = E[i], p2 = E[i + 1], p3 = E[i + 2];
    const t0 = 0, t1 = kt(p0, p1, t0), t2 = kt(p1, p2, t1), t3 = kt(p2, p3, t2);
    const m = Math.max(4, Math.ceil(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / 0.05));
    for (let j = 0; j < m; j++) {
      const t = t1 + ((t2 - t1) * j) / m;
      const L = (a, b, ta, tb) => [((tb - t) * a[0] + (t - ta) * b[0]) / (tb - ta), ((tb - t) * a[1] + (t - ta) * b[1]) / (tb - ta)];
      const A1 = L(p0, p1, t0, t1), A2 = L(p1, p2, t1, t2), A3 = L(p2, p3, t2, t3);
      const B1 = L(A1, A2, t0, t2), B2 = L(A2, A3, t1, t3);
      ut.push(L(B1, B2, t1, t2));
    }
  }
  ut.push(Q[n - 1]);
  const S = [];
  let s = 0;
  for (let i = 0; i < ut.length; i++) {
    if (i > 0) s += Math.hypot(ut[i][0] - ut[i - 1][0], ut[i][1] - ut[i - 1][1]);
    S.push({ x: ut[i][0], y: ut[i][1], s });
  }
  let hPrev = null;
  for (let i = 0; i < S.length; i++) {
    const a = S[Math.max(0, i - 1)], b = S[Math.min(S.length - 1, i + 1)];
    let h = Math.atan2(b.x - a.x, b.y - a.y);
    if (hPrev != null) h = hPrev + vinkelDiff(hPrev, h);
    S[i].h = h;
    hPrev = h;
  }
  for (let i = 0; i < S.length; i++) {
    const a = S[Math.max(0, i - 2)], b = S[Math.min(S.length - 1, i + 2)];
    S[i].k = b.s - a.s > 1e-4 ? (b.h - a.h) / (b.s - a.s) : 0;
  }
  return S;
}

/* ---------- Segmenter ---------- */
/*
 * Et segment er en bit av bevegelsen til én figur: dur, ev(t) -> ramme og slutt-tilstand.
 * Tilstand: { x, y (kart), h (retning, 0 = framover på kartet, med klokka), pose, phase, floor }.
 */

function frameFra(st, pose) {
  return { x: st.x, y: st.y, h: st.h, pose, floor: st.floor || 0 };
}

function segVent(st, dur, pose) {
  const p = pose || st.pose;
  return {
    dur,
    blend: 0.25,
    ev(t) {
      const q = kopierPose(p);
      const b = Math.sin(t * 2.2) * 0.012;
      q.sp += b; q.lsa += b * 2; q.rsa += b * 2;
      return frameFra(st, q);
    },
    end: Object.assign({}, st, { pose: p })
  };
}

/* Løp langs en sti med fartsprofil: akselerasjon, nedbremsing og lavere fart i svinger. */
function segLop(st, a) {
  const style = a.style || 'run';
  const pts = [[st.x, st.y]].concat(a.path || []);
  const S = lagSti(pts);
  const vmax = a.v || (style === 'dribble' ? 4.5 : style === 'walk' ? 1.4 : style === 'jog' ? 3.5 : 7);
  const latMax = a.lat || (style === 'dribble' ? 3.2 : style === 'quick' ? 4 : 6.5);
  const acc = a.acc || (style === 'dribble' ? 3 : 4.2);
  const dec = a.dec || 6;
  const n = S.length;
  const v = new Array(n);
  for (let i = 0; i < n; i++) v[i] = Math.min(vmax, Math.sqrt(latMax / Math.max(Math.abs(S[i].k), 1e-3)));
  v[0] = Math.min(v[0], a.v0 != null ? a.v0 : 0);
  for (let i = 1; i < n; i++) v[i] = Math.min(v[i], Math.sqrt(v[i - 1] * v[i - 1] + 2 * acc * (S[i].s - S[i - 1].s)));
  if (a.v1 != null) v[n - 1] = Math.min(v[n - 1], a.v1);
  for (let i = n - 2; i >= 0; i--) v[i] = Math.min(v[i], Math.sqrt(v[i + 1] * v[i + 1] + 2 * dec * (S[i + 1].s - S[i].s)));
  let t = 0, ph = st.phase || 0;
  const startFase = a.phase != null ? a.phase : null;
  if (startFase != null) ph = startFase;
  for (let i = 0; i < n; i++) {
    if (i > 0) {
      const ds = S[i].s - S[i - 1].s;
      const vm = Math.max((v[i] + v[i - 1]) / 2, 0.08);
      t += ds / vm;
      ph += ds / (a.step ? 2 * a.step : stegLengde(vm, style));
    }
    S[i].t = t; S[i].v = v[i]; S[i].ph = ph;
  }
  for (let i = 0; i < n; i++) {
    const b = S[Math.min(n - 1, i + 1)], c = S[Math.max(0, i - 1)];
    S[i].acc = b.t - c.t > 1e-4 ? (b.v - c.v) / (b.t - c.t) : 0;
    S[i].lat = v[i] * v[i] * S[i].k;
  }
  const dur = Math.max(t, 0.01);
  const finn = (tt) => {
    let lo = 0, hi = n - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (S[m].t <= tt) lo = m; else hi = m; }
    const A = S[lo], Bq = S[hi];
    const u = Bq.t - A.t > 1e-6 ? clamp((tt - A.t) / (Bq.t - A.t), 0, 1) : 0;
    return {
      x: lerp(A.x, Bq.x, u), y: lerp(A.y, Bq.y, u), h: lerp(A.h, Bq.h, u), v: lerp(A.v, Bq.v, u),
      acc: lerp(A.acc, Bq.acc, u), lat: lerp(A.lat, Bq.lat, u), ph: lerp(A.ph, Bq.ph, u), s: lerp(A.s, Bq.s, u)
    };
  };
  const last = S[n - 1];
  const hEnd = a.endH != null ? a.endH * D2R : last.h;
  const endPose = runPose(last.ph, last.v, 0, 0, style);
  return {
    dur,
    blend: a.blend != null ? a.blend : 0.22,
    sti: S,
    style,
    at: finn,
    ev(tt) {
      const q = finn(tt);
      const pose = runPose(q.ph, q.v, a.lean === false ? 0 : q.acc, q.lat, style);
      return { x: q.x, y: q.y, h: q.h, pose, floor: st.floor || 0, v: q.v, s: q.s };
    },
    end: { x: last.x, y: last.y, h: hEnd, pose: endPose, phase: last.ph, floor: st.floor || 0 }
  };
}

/*
 * Nøkkelbilder. keys: [{ t, p (stilling), dr, df (meter, i retning ved start), dh (rad), e }].
 * arcs: [{ t0, t1, h }] gir hopp: bekkenet følger en bue mellom to nøkler.
 */
const LEM_VINKLER = { lF: ['lhf', 'lha', 'lht', 'lkf'], rF: ['rhf', 'rha', 'rht', 'rkf'], lH: ['lsf', 'lsa', 'lst', 'lef'], rH: ['rsf', 'rsa', 'rst', 'ref'] };

function loesNokkel(k) {
  k.fast = k.p.ph != null || TGT.some((n) => k.p[n]);
  if (k.fast) {
    k.phRes = k.p.ph != null ? k.p.ph : STAND_PH;
    const r = byggFigur({ x: 0, z: 0, yaw: 0, floor: 0 }, Object.assign(kopierPose(k.p), { ph: k.phRes, lift: 0 }), null);
    k.res = kopierPose(k.p);
    for (const n of TGT) {
      if (!k.p[n]) continue;
      for (const a of LEM_VINKLER[n]) if (r.ang[a] != null) k.res[a] = r.ang[a];
      delete k.res[n];
    }
  } else {
    k.phRes = bekkenHoyde(Object.assign(kopierPose(k.p), { lift: 0 }));
    k.res = k.p;
  }
}

function utenMal(p, res, n) {
  const q = kopierPose(p);
  for (const a of LEM_VINKLER[n]) q[a] = res[a];
  delete q[n];
  return q;
}

function segNokler(st, keys, arcs, opt) {
  opt = opt || {};
  keys = keys.map((k) => Object.assign({ dr: 0, df: 0, dh: 0 }, k));
  keys.sort((a, b) => a.t - b.t);
  for (const k of keys) loesNokkel(k);
  arcs = arcs || [];
  const phVed = (tid) => {
    let best = keys[0];
    for (const k of keys) if (Math.abs(k.t - tid) < Math.abs(best.t - tid)) best = k;
    return best.phRes;
  };
  const dur = keys[keys.length - 1].t;
  const h0 = st.h;
  const til = (dr, df) => [st.x + dr * Math.cos(h0) + df * Math.sin(h0), st.y - dr * Math.sin(h0) + df * Math.cos(h0)];
  const ev = (t) => {
    t = clamp(t, 0, dur);
    let i = 0;
    while (i < keys.length - 2 && keys[i + 1].t <= t) i++;
    const k0 = keys[i], k1 = keys[Math.min(i + 1, keys.length - 1)];
    const span = k1.t - k0.t;
    const lin = span > 1e-6 ? clamp((t - k0.t) / span, 0, 1) : 1;
    const u = (EASE[k1.e || 'io'] || EASE.io)(lin);
    let a = k0.p, b = k1.p;
    for (const n of TGT) {
      if (a[n] && !b[n]) a = utenMal(a, k0.res, n);
      if (!a[n] && b[n]) b = utenMal(b, k1.res, n);
    }
    const pose = blandPose(a, b, u);
    const arc = arcs.find((ar) => t >= ar.t0 - 1e-6 && t <= ar.t1 + 1e-6);
    let up = u;
    if (arc) {
      const ua = clamp((t - arc.t0) / (arc.t1 - arc.t0), 0, 1);
      pose.ph = lerp(phVed(arc.t0), phVed(arc.t1), ua);
      pose.lift = arc.h * 4 * ua * (1 - ua);
      up = lin;
    } else if (k0.fast || k1.fast) {
      pose.ph = lerp(k0.phRes, k1.phRes, u);
    } else {
      delete pose.ph;
    }
    const dr = lerp(k0.dr, k1.dr, up), df = lerp(k0.df, k1.df, up);
    const [x, y] = til(dr, df);
    const fr = { x, y, h: h0 + lerp(k0.dh, k1.dh, u), pose, floor: st.floor || 0 };
    if (opt.extra) opt.extra(t, fr);
    return fr;
  };
  const kl = keys[keys.length - 1];
  const [ex, ey] = til(kl.dr, kl.df);
  return {
    dur,
    blend: opt.blend != null ? opt.blend : 0.2,
    ev,
    keys,
    end: { x: ex, y: ey, h: h0 + kl.dh, pose: kl.p, phase: 0, floor: st.floor || 0 }
  };
}

/* Gjentar en nøkkelrekke n ganger (uten å flytte figuren). */
function gjenta(keys, n, pause) {
  const ut = [];
  const len = keys[keys.length - 1].t + (pause || 0);
  for (let r = 0; r < n; r++) {
    for (let i = 0; i < keys.length; i++) {
      if (r > 0 && i === 0) continue;
      ut.push(Object.assign({}, keys[i], { t: keys[i].t + r * len }));
    }
    if (pause && r < n - 1) ut.push(Object.assign({}, keys[keys.length - 1], { t: (r + 1) * len }));
  }
  return ut;
}

const K = (t, p, o) => Object.assign({ t, p: lesPose(p) }, o || {});

/* Nøkkel med en stilling som allerede er lest (radianer). */
const KP = (t, p, o) => Object.assign({ t, p }, o || {});

/* Vending 180 grader med plantefot, slik som i Jingle-Jangle. */
function segVend(st, a) {
  const s = (a.foot || 'R').toLowerCase() === 'l' ? 'l' : 'r';
  const o = s === 'l' ? 'r' : 'l';
  const dir = a.dir === 'ccw' ? -1 : 1;
  const plant = { pitch: -12, sp: 6, lsa: 30, rsa: 30, lef: 70, ref: 70 };
  plant[s + 'hf'] = 42; plant[s + 'kf'] = 48; plant[o + 'hf'] = -12; plant[o + 'kf'] = 60;
  plant[o + 'af'] = 25; plant[o + 'fl'] = 0.3;
  plant[s + 'sf'] = -30; plant[o + 'sf'] = 40;
  const lav = { pitch: 14, sp: 18, lhf: 55, rhf: 55, lkf: 75, rkf: 75, lha: 14, rha: 14, lsf: 10, rsf: 10, lsa: 35, rsa: 35, lef: 80, ref: 80, hp: -10 };
  const fra = { pitch: 32, sp: 10, hp: -22 };
  fra[s + 'hf'] = -20; fra[s + 'kf'] = 18; fra[s + 'af'] = 30; fra[s + 'fl'] = 0.4;
  fra[o + 'hf'] = 62; fra[o + 'kf'] = 85;
  fra[s + 'sf'] = 55; fra[s + 'ef'] = 90; fra[o + 'sf'] = -40; fra[o + 'ef'] = 70;
  const d = a.dur || 0.62;
  return segNokler(st, [
    KP(0, st.pose || lesPose('stand')),
    K(d * 0.22, plant),
    K(d * 0.55, lav, { dh: dir * Math.PI * 0.7 }),
    K(d, fra, { dh: dir * Math.PI })
  ], null, { blend: 0.05 });
}

/* Snur seg på stedet til en retning (grader på kartet), med små steg. */
function segSnu(st, a) {
  const mal = a.to * D2R;
  const dh = vinkelDiff(st.h, mal);
  const d = a.dur || clamp(Math.abs(dh) / 3.5, 0.35, 1.2);
  const base = a.pose || 'stand';
  return segNokler(st, [
    K(0, base),
    K(d * 0.33, { base, lhf: 25, lkf: 40 }, { dh: dh * 0.4 }),
    K(d * 0.66, { base, rhf: 25, rkf: 40 }, { dh: dh * 0.8 }),
    K(d, base, { dh })
  ]);
}

/*
 * Fotarbeid: hver fot settes ned på faste punkter (lokalt [høyre, fram] fra start).
 * Brukes i stiga, utfall-lignende steg og sidesteg. steps: [[t, 'l'|'r', r, f], ...]
 */
function segFot(st, a) {
  const face = (a.face || 0) * D2R;
  const ph = a.ph || 0.9;
  const lift = a.lift != null ? a.lift : 0.12;
  const rot = (r, f) => [r * Math.cos(face) - f * Math.sin(face), r * Math.sin(face) + f * Math.cos(face)];
  const plant = {
    l: [{ t: 0, p: a.startL || [-0.11, 0] }],
    r: [{ t: 0, p: a.startR || [0.11, 0] }]
  };
  for (const [t, f, r, fw] of a.steps) plant[f].push({ t, p: [r, fw] });
  const dur = Math.max(plant.l[plant.l.length - 1].t, plant.r[plant.r.length - 1].t) + (a.tail || 0.25);
  const sv = a.swing || 0.2;
  const fot = (f, t) => {
    const L = plant[f];
    let i = 0;
    while (i < L.length - 1 && L[i + 1].t <= t) i++;
    if (i === L.length - 1) return { p: L[i].p, h: 0, sw: 0 };
    const nx = L[i + 1];
    const start = Math.max(L[i].t + 0.02, nx.t - sv);
    if (t < start) return { p: L[i].p, h: 0, sw: 0 };
    const u = clamp((t - start) / (nx.t - start), 0, 1);
    const e = EASE.io(u);
    const flytt = Math.hypot(nx.p[0] - L[i].p[0], nx.p[1] - L[i].p[1]);
    return { p: [lerp(L[i].p[0], nx.p[0], e), lerp(L[i].p[1], nx.p[1], e)], h: flytt > 0.02 ? lift * Math.sin(Math.PI * u) : 0, sw: Math.sin(Math.PI * u) * (nx.p[1] >= L[i].p[1] ? 1 : -1) };
  };
  const base = { x: st.x, y: st.y, h: st.h, floor: st.floor || 0 };
  const lean = (a.lean != null ? a.lean : 10);
  const lag = (t) => {
    const L = fot('l', t), R = fot('r', t);
    const mr = (L.p[0] + R.p[0]) / 2, mf = (L.p[1] + R.p[1]) / 2;
    const [lr, lf] = rot(L.p[0] - mr, L.p[1] - mf);
    const [rr, rf] = rot(R.p[0] - mr, R.p[1] - mf);
    const pose = lesPose({ base: 'stand', pitch: lean, sp: 6, hp: -lean * 0.6, lsa: 14, rsa: 14 });
    pose.ph = ph - 0.015 * Math.abs(L.sw + R.sw);
    pose.pz = 0.04;
    pose.lF = [lr, B.ank + L.h, lf];
    pose.rF = [rr, B.ank + R.h, rf];
    pose.laf = (L.h > 0.02 ? 20 : 0) * D2R;
    pose.raf = (R.h > 0.02 ? 20 : 0) * D2R;
    const arm = a.arms === false ? 0 : 1;
    pose.lsf = (10 + arm * 45 * (R.sw - L.sw) * 0.8) * D2R;
    pose.rsf = (10 + arm * 45 * (L.sw - R.sw) * 0.8) * D2R;
    pose.lef = 80 * D2R; pose.ref = 80 * D2R;
    const [wx, wy] = [base.x + mr * Math.cos(base.h) + mf * Math.sin(base.h), base.y - mr * Math.sin(base.h) + mf * Math.cos(base.h)];
    return { x: wx, y: wy, h: base.h + face, pose, floor: base.floor };
  };
  const slutt = lag(dur);
  return { dur, blend: 0.2, ev: lag, end: { x: slutt.x, y: slutt.y, h: slutt.h, pose: Object.assign(kopierPose(slutt.pose)), phase: 0, floor: base.floor } };
}

/* ---------- Øvelser: hopp, styrke, brett og ball ---------- */

const motsatt = (s) => (s === 'l' ? 'r' : 'l');
const side = (leg) => (String(leg || 'L').toLowerCase()[0] === 'r' ? 'r' : 'l');
function med(obj, s, vals) {
  /* Setter verdier for én side: med(o, 'l', { hf: 40 }) gir lhf: 40. */
  for (const k in vals) obj[s + k] = vals[k];
  return obj;
}

/* Stillinger for hopp, per stil. s = foten som tar sats (eller står), o = den andre. */
const HOPP = {
  both: {
    load: () => ({ pitch: 24, sp: 20, hp: -18, lhf: 72, rhf: 72, lkf: 92, rkf: 92, lha: 7, rha: 7, lsf: -50, rsf: -50, lef: 15, ref: 15, lsa: 10, rsa: 10 }),
    take: () => ({ pitch: 14, sp: 4, hp: -8, lhf: -4, rhf: -4, lkf: 4, rkf: 4, laf: 42, raf: 42, lfl: 0, rfl: 0, lsf: 150, rsf: 150, lsa: 12, rsa: 12, lef: 15, ref: 15 }),
    fly: () => ({ pitch: 8, sp: 12, lhf: 62, rhf: 62, lkf: 72, rkf: 72, laf: 15, raf: 15, lfl: 0, rfl: 0, lsf: 95, rsf: 95, lef: 25, ref: 25, lsa: 10, rsa: 10 }),
    land: () => ({ pitch: 18, sp: 18, lhf: 62, rhf: 62, lkf: 76, rkf: 76, lsf: 40, rsf: 40, lef: 35, ref: 35, lsa: 12, rsa: 12 })
  },
  pogo: {
    load: () => ({ base: 'hips', pitch: 4, lhf: 14, rhf: 14, lkf: 20, rkf: 20, laf: 8, raf: 8 }),
    take: () => ({ base: 'hips', pitch: 2, lhf: 2, rhf: 2, lkf: 4, rkf: 4, laf: 40, raf: 40, lfl: 0, rfl: 0 }),
    fly: () => ({ base: 'hips', pitch: 2, lhf: 4, rhf: 4, lkf: 8, rkf: 8, laf: 35, raf: 35, lfl: 0, rfl: 0 }),
    land: () => ({ base: 'hips', pitch: 3, lhf: 8, rhf: 8, lkf: 14, rkf: 14, laf: 30, raf: 30, lfl: 0.3, rfl: 0.3 })
  },
  pogodyp: {
    load: () => ({ base: 'hips', pitch: 14, sp: 6, lhf: 50, rhf: 50, lkf: 68, rkf: 68 }),
    take: () => ({ base: 'hips', pitch: 2, lhf: 2, rhf: 2, lkf: 4, rkf: 4, laf: 40, raf: 40, lfl: 0, rfl: 0 }),
    fly: () => ({ base: 'hips', pitch: 2, lhf: 6, rhf: 6, lkf: 10, rkf: 10, laf: 32, raf: 32, lfl: 0, rfl: 0 }),
    land: () => ({ base: 'hips', pitch: 12, sp: 6, lhf: 45, rhf: 45, lkf: 62, rkf: 62 })
  },
  hop: {
    load: (s) => med(med({ pitch: 16, sp: 12, hp: -10 }, s, { hf: 46, kf: 56, sf: -38, ef: 60, sa: 14 }), motsatt(s), { hf: 22, kf: 92, fl: 0, af: 25, sf: 30, ef: 70, sa: 14 }),
    take: (s) => med(med({ pitch: 12, sp: 4 }, s, { hf: -12, kf: 6, af: 42, fl: 0, sf: 62, ef: 82 }), motsatt(s), { hf: 74, kf: 92, fl: 0, af: 10, sf: -45, ef: 60 }),
    fly: (s) => med(med({ pitch: 10, sp: 6 }, s, { hf: 18, kf: 88, fl: 0, af: 15, sf: 30, ef: 80 }), motsatt(s), { hf: 52, kf: 82, fl: 0, af: 10, sf: -15, ef: 70 }),
    land: (s) => med(med({ pitch: 12, sp: 10 }, s, { hf: 40, kf: 34, sf: 0, ef: 60, sa: 14 }), motsatt(s), { hf: 28, kf: 92, fl: 0, af: 20, sf: 10, ef: 70, sa: 14 })
  },
  bound: {
    load: (s) => med(med({ pitch: 14, sp: 8 }, s, { hf: 24, kf: 40, sf: -20, ef: 70 }), motsatt(s), { hf: 30, kf: 100, fl: 0, af: 20, sf: 20, ef: 70 }),
    take: (s) => med(med({ pitch: 14, sp: 4, hp: -8 }, s, { hf: -18, kf: 8, af: 42, fl: 0, sf: 68, ef: 85 }), motsatt(s), { hf: 80, kf: 95, fl: 0, af: 5, sf: -50, ef: 50 }),
    fly: (s) => med(med({ pitch: 10, sp: 4 }, s, { hf: -24, kf: 58, fl: 0, af: 25, sf: 55, ef: 85 }), motsatt(s), { hf: 62, kf: 48, fl: 0, af: 0, sf: -40, ef: 55 }),
    land: (s) => med(med({ pitch: 12, sp: 6 }, motsatt(s), { hf: 36, kf: 28, sf: -10, ef: 70 }), s, { hf: -10, kf: 72, fl: 0, af: 25, sf: 25, ef: 75 })
  },
  split: {
    load: (s) => med(med({ pitch: 4, sp: 2, hp: -6 }, s, { hf: 84, kf: 92, sf: -30, ef: 80, sa: 12 }), motsatt(s), { hf: -18, kf: 102, af: 45, fl: 0, sf: 40, ef: 80, sa: 12 }),
    take: (s) => med(med({ pitch: 4 }, s, { hf: 32, kf: 12, af: 40, fl: 0, sf: 60, ef: 70 }), motsatt(s), { hf: -10, kf: 14, af: 40, fl: 0, sf: 60, ef: 70 }),
    fly: (s) => med(med({ pitch: 4 }, s, { hf: -10, kf: 40, af: 25, fl: 0, sf: 20, ef: 80 }), motsatt(s), { hf: 44, kf: 46, af: 20, fl: 0, sf: -10, ef: 80 }),
    land: (s) => HOPP.split.load(motsatt(s))
  },
  wirkola: {
    load: (s) => med(med({ pitch: 50, sp: 20, hp: -36, lsf: -40, rsf: -40, lef: 20, ref: 20, lsa: 12, rsa: 12 }, s, { hf: 100, kf: 118 }), motsatt(s), { hf: 8, kf: 78, fl: 0, af: 30 }),
    take: (s) => med(med({ pitch: 10, sp: 2, lsf: 150, rsf: 150, lef: 15, ref: 15 }, s, { hf: -6, kf: 5, af: 42, fl: 0 }), motsatt(s), { hf: 62, kf: 92, fl: 0, af: 10 }),
    fly: (s) => med(med({ pitch: 12, sp: 6, lsf: 110, rsf: 110, lef: 25, ref: 25 }, s, { hf: 22, kf: 52, fl: 0, af: 20 }), motsatt(s), { hf: 46, kf: 70, fl: 0, af: 10 }),
    land: (s) => HOPP.wirkola.load(motsatt(s))
  },
  ettbein: {
    load: (s) => med(med({ pitch: 36, sp: 20, hp: -24, lsf: 45, rsf: 45, lef: 30, ref: 30, lsa: 12, rsa: 12 }, s, { hf: 86, kf: 96 }), motsatt(s), { hf: -6, kf: 86, fl: 0, af: 25 }),
    take: (s) => med(med({ pitch: 10, sp: 4, lsf: 135, rsf: 135, lef: 20, ref: 20 }, s, { hf: -6, kf: 4, af: 42, fl: 0 }), motsatt(s), { hf: 20, kf: 88, fl: 0, af: 20 }),
    fly: (s) => med(med({ pitch: 10, sp: 6, lsf: 110, rsf: 110, lef: 25, ref: 25 }, s, { hf: 10, kf: 24, af: 30, fl: 0 }), motsatt(s), { hf: 18, kf: 88, fl: 0, af: 20 }),
    land: (s) => med(med({ pitch: 22, sp: 14, lsf: 50, rsf: 50, lef: 30, ref: 30 }, s, { hf: 48, kf: 50 }), motsatt(s), { hf: 4, kf: 86, fl: 0, af: 25 })
  }
};
HOPP.kort = {
  load: () => ({ pitch: 10, sp: 6, hp: -10, lhf: 26, rhf: 26, lkf: 34, rkf: 34, lsf: 10, rsf: 10, lef: 85, ref: 85, lsa: 12, rsa: 12 }),
  take: () => ({ pitch: 8, sp: 4, lhf: 6, rhf: 6, lkf: 8, rkf: 8, laf: 38, raf: 38, lfl: 0, rfl: 0, lsf: 30, rsf: 30, lef: 85, ref: 85, lsa: 12, rsa: 12 }),
  fly: () => ({ pitch: 8, sp: 4, lhf: 30, rhf: 30, lkf: 42, rkf: 42, laf: 20, raf: 20, lfl: 0, rfl: 0, lsf: 20, rsf: 20, lef: 85, ref: 85, lsa: 12, rsa: 12 }),
  land: () => ({ pitch: 10, sp: 6, lhf: 22, rhf: 22, lkf: 30, rkf: 30, lsf: 10, rsf: 10, lef: 85, ref: 85, lsa: 12, rsa: 12 })
};
HOPP.broad = HOPP.both;
HOPP.vertical = HOPP.both;

/*
 * Hopp i serie. a: { n, style, legs ('L', 'R', 'alt' eller 'both'), step [høyre, fram] eller steps,
 * h (løft i meter), tc (kontakttid), prep (svikt før første hopp), slutt ('stand' eller 'hold') }
 */
function segHopp(st, a) {
  const style = a.style || 'broad';
  const P = HOPP[style] || HOPP.both;
  const steps = a.steps || Array.from({ length: a.n || 3 }, () => a.step || [0, 1]);
  const h = a.h != null ? a.h : 0.3;
  const tf = Math.max(0.14, 2 * Math.sqrt((2 * h) / 9.81));
  const tc = a.tc || 0.24;
  const enkel = style === 'hop' || style === 'ettbein';
  const veksler = style === 'bound' || style === 'split' || style === 'wirkola' || a.legs === 'alt';
  let leg = side(a.legs === 'alt' || !a.legs ? (a.first || 'L') : a.legs);
  const keys = [KP(0, st.pose || lesPose('stand'))];
  const arcs = [];
  const counts = [];
  let t = 0, dr = 0, df = 0;
  const andel = a.contact != null ? a.contact : 0.16;
  if (a.prep !== false) {
    t += a.prepT || 0.5;
    keys.push(K(t, P.load(leg), { e: a.slowDown ? 'io' : 'io' }));
  }
  for (let i = 0; i < steps.length; i++) {
    const [sr, sf] = steps[i];
    const ny = veksler ? motsatt(leg) : leg;
    t += i === 0 && a.prep !== false ? 0.16 : tc * 0.55;
    dr += sr * andel; df += sf * andel;
    keys.push(K(t, P.take(leg), { dr, df, e: 'out' }));
    const t0 = t;
    t += tf / 2;
    keys.push(K(t, P.fly(leg), { dr: dr + (sr * (1 - andel)) / 2, df: df + (sf * (1 - andel)) / 2, e: 'io' }));
    t += tf / 2;
    dr += sr * (1 - andel); df += sf * (1 - andel);
    keys.push(K(t, P.land(leg), { dr, df, e: 'io' }));
    arcs.push({ t0, t1: t, h });
    counts.push(t);
    leg = ny;
    if (i < steps.length - 1) {
      t += tc * 0.45;
      if (a.pauseEach) {
        t += a.pauseEach;
        keys.push(K(t - a.pauseEach * 0.5, enkel ? P.land(leg) : 'stand', { dr, df }));
        keys.push(K(t, P.load(leg), { dr, df }));
      } else {
        keys.push(K(t, P.load(leg), { dr, df, e: 'out' }));
      }
    }
  }
  t += 0.3;
  keys.push(K(t, P.load(leg), { dr, df, e: 'out' }));
  if (a.slutt !== 'hold') {
    t += 0.5;
    keys.push(K(t, enkel && a.slutt === 'ettbein' ? HOPP.hop.land(leg) : (P.load === HOPP.pogo.load || style === 'pogodyp') ? 'hips' : 'stand', { dr, df }));
  }
  const seg = segNokler(st, keys, arcs);
  seg.counts = counts;
  return seg;
}

/* ---------- Styrke ---------- */

function plank(grip, opp, extra) {
  return Object.assign({
    base: 'stand', pitch: opp ? 69 : 86, sp: 0, hp: -18, ph: opp ? 0.44 : 0.22, pz: opp ? -0.415 : -0.36,
    lF: [-0.1, 0.16, -1.25], rF: [0.1, 0.16, -1.25], lH: [-grip, 0.035, 0.02], rH: [grip, 0.035, 0.02],
    eP: [0.7, -1, 0], lfl: 0, rfl: 0, laf: 0, raf: 0
  }, extra || {});
}

function segArmheving(st, a) {
  const grip = a.var === 'narrow' ? 0.13 : 0.3;
  const n = a.n || 3;
  const keys = [K(0, plank(grip, true))];
  const counts = [];
  let t = 0;
  for (let i = 0; i < n; i++) {
    t += 0.75;
    keys.push(K(t, plank(grip, false)));
    if (a.var === 'clap') {
      t += 0.28;
      keys.push(K(t, plank(grip, true, { e: 'out' })));
      t += 0.22;
      keys.push(K(t, plank(grip, true, { ph: 0.56, pitch: 64, lH: [-0.05, 0.36, 0.14], rH: [0.05, 0.36, 0.14] })));
      t += 0.22;
      keys.push(K(t, plank(grip, true)));
    } else {
      t += 0.6;
      keys.push(K(t, plank(grip, true)));
    }
    counts.push(t);
  }
  const seg = segNokler(st, keys);
  seg.counts = counts;
  return seg;
}

function rygg(extra) {
  return Object.assign({ base: 'stand', pitch: -88, sp: 0, hp: 8, lsf: 45, rsf: 45, lsa: -8, rsa: -8, lef: 135, ref: 135,
    ph: 0.11, lF: [-0.13, 0.075, 0.52], rF: [0.13, 0.075, 0.52], lfl: 1, rfl: 1 }, extra || {});
}

function segSitups(st, a) {
  const n = a.n || 3;
  const keys = [];
  const counts = [];
  let t = 0;
  if (a.var === 'legs') {
    const flat = { base: 'stand', pitch: -88, sp: 0, hp: 10, lsf: 6, rsf: 6, lsa: 14, rsa: 14, lef: 0, ref: 0, lhf: 4, rhf: 4, lkf: 6, rkf: 6, laf: 30, raf: 30, lfl: 0, rfl: 0 };
    keys.push(K(0, flat));
    for (let i = 0; i < n; i++) {
      t += 0.9; keys.push(K(t, Object.assign({}, flat, { lhf: 82, rhf: 82, lkf: 8, rkf: 8 })));
      t += 1.1; keys.push(K(t, Object.assign({}, flat, { lhf: 10, rhf: 10 })));
      counts.push(t);
    }
  } else {
    keys.push(K(0, rygg()));
    for (let i = 0; i < n; i++) {
      const vri = a.var === 'twist' ? (i % 2 ? -38 : 38) : 0;
      t += 0.8; keys.push(K(t, rygg({ sp: 62, pitch: -74, hp: 25, sy: vri, sr: vri * 0.25 })));
      t += 0.25; keys.push(K(t, rygg({ sp: 66, pitch: -72, hp: 25, sy: vri, sr: vri * 0.25 })));
      t += 0.8; keys.push(K(t, rygg({ sp: 4 })));
      counts.push(t);
    }
  }
  const seg = segNokler(st, keys);
  seg.counts = counts;
  return seg;
}

function segSuperman(st, a) {
  const n = a.n || 2;
  const hold = a.hold || 5;
  const ligg = { base: 'stand', pitch: 89, sp: 0, hp: -8, lsf: 176, rsf: 176, lsa: 14, rsa: 14, lef: 4, ref: 4, lhf: 0, rhf: 0, lkf: 2, rkf: 2, lha: 5, rha: 5, laf: 55, raf: 55, lfl: 0, rfl: 0 };
  const opp = Object.assign({}, ligg, { sp: -16, hp: -28, lsf: 196, rsf: 196, lhf: -16, rhf: -16 });
  const keys = [K(0, ligg)];
  const counts = [];
  let t = 0;
  for (let i = 0; i < n; i++) {
    t += 1.0; keys.push(K(t, opp));
    t += hold; keys.push(K(t, Object.assign({}, opp, { sp: -15 })));
    t += 1.0; keys.push(K(t, ligg));
    counts.push(t);
    t += 0.8; keys.push(K(t, ligg));
  }
  const seg = segNokler(st, keys);
  seg.counts = counts;
  seg.holds = [];
  t = 0;
  for (let i = 0; i < n; i++) { seg.holds.push([t + 1.0, t + 1.0 + hold]); t += 2.8 + hold; }
  return seg;
}

function staa(extra) {
  return Object.assign({ base: 'hips', ph: 0.95, lF: [-0.11, B.ank, 0], rF: [0.11, B.ank, 0] }, extra || {});
}

/* Utfall fram, til siden eller bak. Veksler bein. */
function segUtfall(st, a) {
  const n = a.n || 2;
  const keys = [K(0, staa())];
  const counts = [];
  let t = 0;
  for (let i = 0; i < n; i++) {
    const s = i % 2 === 0 ? side(a.first || 'L') : motsatt(side(a.first || 'L'));
    const sg = s === 'l' ? -1 : 1;
    const o = motsatt(s);
    const fot = (ss, v) => { const q = {}; q[ss + 'F'] = v; return q; };
    const hjem = [sg * 0.11, B.ank, 0];
    const annen = [-sg * 0.11, B.ank, 0];
    if (a.var === 'side') {
      const ute = [sg * 0.85, B.ank, 0.05];
      t += 0.4; keys.push(K(t, staa(Object.assign(fot(s, [sg * 0.45, 0.2, 0.02]), { ph: 0.93, px: sg * 0.1 }))));
      t += 0.3; keys.push(K(t, staa(Object.assign(fot(s, ute), { ph: 0.86, px: sg * 0.3, pitch: 8 }))));
      t += 0.6; keys.push(K(t, staa(Object.assign(fot(s, ute), fot(o, annen), { ph: 0.6, px: sg * 0.55, pz: -0.12, pitch: 28, sp: 8, lsf: 55, rsf: 55, lsa: 10, rsa: 10, lef: 40, ref: 40, lst: 0, rst: 0 }))));
      t += 0.6; keys.push(K(t, staa(Object.assign(fot(s, ute), { ph: 0.86, px: sg * 0.3, pitch: 8 }))));
      t += 0.3; keys.push(K(t, staa(Object.assign(fot(s, [sg * 0.45, 0.2, 0.02]), { ph: 0.93, px: sg * 0.1 }))));
      t += 0.3; keys.push(K(t, staa()));
    } else {
      const fram = a.var !== 'back';
      const mover = fram ? s : o;
      const sgm = mover === 'l' ? -1 : 1;
      const mal = fram ? [sgm * 0.13, B.ank, 0.85] : [sgm * 0.13, 0.15, -0.85];
      const mid = fram ? [sgm * 0.12, 0.2, 0.42] : [sgm * 0.12, 0.22, -0.42];
      const stod = fram ? [-sgm * 0.11, 0.145, -0.06] : [-sgm * 0.11, B.ank, 0];
      const pz = fram ? 0.38 : -0.36;
      const ekstra = {};
      if (fram) { ekstra[o + 'af'] = 45; ekstra[o + 'fl'] = 1; } else { ekstra[mover + 'af'] = 45; ekstra[mover + 'fl'] = 1; }
      t += 0.4; keys.push(K(t, staa(Object.assign(fot(mover, mid), { ph: 0.93, pz: pz * 0.3 }))));
      t += 0.3; keys.push(K(t, staa(Object.assign(fot(mover, mal), { ph: 0.84, pz: pz * 0.75 }, ekstra))));
      t += 0.7; keys.push(K(t, staa(Object.assign(fot(mover, mal), fot(fram ? o : s, stod), { ph: 0.52, pz, pitch: 3 }, ekstra))));
      t += 0.7; keys.push(K(t, staa(Object.assign(fot(mover, mal), { ph: 0.84, pz: pz * 0.75 }, ekstra))));
      t += 0.3; keys.push(K(t, staa(Object.assign(fot(mover, mid), { ph: 0.93, pz: pz * 0.3 }))));
      t += 0.3; keys.push(K(t, staa()));
    }
    counts.push(t);
    t += 0.25; keys.push(K(t, staa()));
  }
  const seg = segNokler(st, keys);
  seg.counts = counts;
  return seg;
}

/* Knestående med rett kropp fra knærne og opp. phi = hvor langt fram kroppen er felt (grader). */
function knestaa(phi, extra) {
  const r = phi * D2R;
  return Object.assign({
    base: 'stand', pitch: phi, sp: 0, hp: -6, ph: 0.06 + 0.485 * Math.cos(r), pz: 0.485 * Math.sin(r),
    lhf: 0, rhf: 0, lkf: 90 - phi, rkf: 90 - phi, lha: 4, rha: 4, laf: 85, raf: 85, lfl: 0, rfl: 0,
    lsf: 55, rsf: 55, lsa: -12, rsa: -12, lef: 130, ref: 130
  }, extra || {});
}

function segNordic(st, a) {
  const n = a.n || 1;
  const keys = [K(0, knestaa(0))];
  const counts = [];
  let t = 0;
  for (let i = 0; i < n; i++) {
    t += 3.2; keys.push(K(t, knestaa(66), { e: 'in' }));
    t += 0.4; keys.push(K(t, knestaa(76, { lsf: 80, rsf: 80, lsa: 12, rsa: 12, lef: 25, ref: 25, hp: -25 }), { e: 'lin' }));
    t += 0.35; keys.push(K(t, knestaa(80, { lH: [-0.27, 0.035, 0.98], rH: [0.27, 0.035, 0.98], eP: [0.7, -1, 0], hp: -25 })));
    t += 0.5; keys.push(K(t, knestaa(55, { lH: [-0.27, 0.035, 0.98], rH: [0.27, 0.035, 0.98], eP: [0.7, -1, 0], hp: -20 })));
    t += 1.0; keys.push(K(t, knestaa(0)));
    counts.push(t);
    t += 0.6; keys.push(K(t, knestaa(0)));
  }
  const seg = segNokler(st, keys);
  seg.counts = counts;
  return seg;
}

/* Makkeren holder anklene: knestående bak, lener seg fram med strake armer. */
function segHolder(st, a) {
  const d = a.dur || 6;
  const p = knestaa(12, { sp: 48, hp: -30, lH: [-0.1, 0.14, 0.47], rH: [0.1, 0.14, 0.47], eP: [0.6, 0, -1] });
  const keys = [K(0, p), K(d / 2, Object.assign({}, p, { sp: 50 })), K(d, p)];
  return segNokler(st, keys);
}

function segEttbein(st, a) {
  const n = a.n || 2;
  const s = side(a.legs || 'L');
  const o = motsatt(s);
  const sg = s === 'l' ? -1 : 1;
  const fot = (v) => { const q = {}; q[s + 'F'] = v; return q; };
  const oppe = Object.assign({ base: 'stand', ph: 0.94, px: sg * 0.07, lsf: 15, rsf: 15, lsa: 12, rsa: 12 }, fot([sg * 0.08, B.ank, 0]));
  med(oppe, o, { hf: 35, kf: 70, fl: 0, af: 20 });
  const nede = Object.assign({}, oppe, { ph: a.bench ? 0.5 : 0.55, pz: -0.2, pitch: 36, sp: 14, lsf: 85, rsf: 85, lef: 10, ref: 10, hp: -20 });
  med(nede, o, { hf: 78, kf: 8, fl: 0, af: 25 });
  const keys = [K(0, 'stand'), K(0.6, oppe)];
  const counts = [];
  let t = 0.6;
  for (let i = 0; i < n; i++) {
    t += 1.4; keys.push(K(t, nede));
    t += 0.25; keys.push(K(t, nede));
    t += 0.8; keys.push(K(t, oppe));
    counts.push(t);
    t += 0.3; keys.push(K(t, oppe));
  }
  const seg = segNokler(st, keys);
  seg.counts = counts;
  return seg;
}

/* Killer: ned på magen, sprett opp på beina og hopp så høyt du kan. */
function segKiller(st, a) {
  const n = a.n || 1;
  const keys = [K(0, 'stand')];
  const arcs = [];
  const counts = [];
  let t = 0;
  const huk = { base: 'stand', ph: 0.45, pz: -0.1, pitch: 42, sp: 30, hp: -30, lF: [-0.13, B.ank, 0], rF: [0.13, B.ank, 0], lH: [-0.22, 0.035, 0.42], rH: [0.22, 0.035, 0.42], eP: [0.7, -0.4, -1] };
  const pl = plank(0.25, true, { pz: 0.005, lF: [-0.1, 0.16, -0.83], rF: [0.1, 0.16, -0.83], lH: [-0.25, 0.035, 0.42], rH: [0.25, 0.035, 0.42] });
  const mage = plank(0.3, false, { pitch: 89, ph: 0.13, pz: -0.05, lF: [-0.1, 0.11, -0.95], rF: [0.1, 0.11, -0.95], lH: [-0.3, 0.035, 0.42], rH: [0.3, 0.035, 0.42], hp: -10 });
  for (let i = 0; i < n; i++) {
    t += 0.4; keys.push(K(t, huk));
    t += 0.3; keys.push(K(t, pl));
    t += 0.35; keys.push(K(t, mage));
    t += 0.35; keys.push(K(t, pl));
    t += 0.3; keys.push(K(t, huk));
    t += 0.3; keys.push(K(t, HOPP.both.load()));
    t += 0.16; keys.push(K(t, HOPP.both.take(), { e: 'out' }));
    const t0 = t;
    t += 0.27; keys.push(K(t, Object.assign(HOPP.both.take(), { lsf: 170, rsf: 170, laf: 30, raf: 30 })));
    t += 0.27; keys.push(K(t, HOPP.both.land()));
    arcs.push({ t0, t1: t, h: 0.36 });
    t += 0.35; keys.push(K(t, 'stand'));
    counts.push(t);
  }
  const seg = segNokler(st, keys, arcs);
  seg.counts = counts;
  return seg;
}

/* Startstillinger for øvelser på gulvet, så figuren ligger klar når demoen starter. */
POSE_DEG.plank = plank(0.3, true);
POSE_DEG.plankSmal = plank(0.13, true);
POSE_DEG.rygg = rygg();
POSE_DEG.ryggFlat = { base: 'stand', pitch: -88, sp: 0, hp: 10, lsf: 6, rsf: 6, lsa: 14, rsa: 14, lef: 0, ref: 0, lhf: 4, rhf: 4, lkf: 6, rkf: 6, laf: 30, raf: 30, lfl: 0, rfl: 0 };
POSE_DEG.mage = { base: 'stand', pitch: 89, sp: 0, hp: -8, lsf: 176, rsf: 176, lsa: 14, rsa: 14, lef: 4, ref: 4, lhf: 0, rhf: 0, lkf: 2, rkf: 2, lha: 5, rha: 5, laf: 55, raf: 55, lfl: 0, rfl: 0 };
POSE_DEG.kne = knestaa(0);
POSE_DEG.kneHold = knestaa(12, { sp: 48, hp: -30, lH: [-0.1, 0.14, 0.47], rH: [0.1, 0.14, 0.47], eP: [0.6, 0, -1] });
POSE_DEG.staa = staa();

/* ---------- Balansebrett ---------- */

function segBrett(st, a) {
  const dur = a.dur || 8;
  const mode = a.mode || 'hold';
  const legs = a.legs || 'both';
  const s = legs === 'both' ? null : side(legs);
  const top = 0.095;
  const vipp = (t) => {
    if (mode === 'vipp') {
      const half = dur / 2;
      return t < half ? [11 * Math.sin((TAU * t) / 1.7), 0] : [0, 11 * Math.sin((TAU * (t - half)) / 1.7)];
    }
    if (mode === 'rund') return [10 * Math.sin((TAU * t) / 2.2), 10 * Math.cos((TAU * t) / 2.2)];
    return [3 * Math.sin(t * 2.3) + 1.6 * Math.sin(t * 5.1 + 1), 3 * Math.sin(t * 1.7 + 1) + 1.4 * Math.sin(t * 4.3)];
  };
  const ev = (t) => {
    const [bx, bz] = vipp(t);
    const R = mul(RX(bx * D2R), RZ(-bz * D2R));
    const pa = (r, f) => { const q = tp(R, -r, top + B.ank, f); return [-q[0], q[1], q[2]]; };
    const dyp = mode === 'squat' ? (0.5 - 0.5 * Math.cos((TAU * t) / 3.2)) : 0;
    const pose = lesPose({ base: 'stand', lsa: 48, rsa: 48, lef: 25, ref: 25, lsf: 10, rsf: 10 });
    if (mode === 'throw') {
      const c = (t % 2.4) / 2.4;
      const kast = c < 0.35 ? EASE.io(c / 0.35) : c < 0.6 ? 1 - EASE.io((c - 0.35) / 0.25) : 0;
      pose.lH = [-0.12, 1.15 + 0.15 * kast, 0.32 + 0.25 * kast];
      pose.rH = [0.12, 1.15 + 0.15 * kast, 0.32 + 0.25 * kast];
    }
    const sway = 0.012;
    if (!s) {
      pose.lF = pa(-0.14, 0); pose.rF = pa(0.14, 0);
      pose.ph = top + STAND_PH - 0.03 - dyp * 0.32;
      pose.px = -bz * sway * 0.5;
      pose.pz = bx * 0.004 - dyp * 0.12;
      pose.pitch = (4 + dyp * 30) * D2R;
      pose.sp = (2 + dyp * 10) * D2R;
      pose.laf = bx * D2R; pose.raf = bx * D2R;
      pose.lsf = (10 + dyp * 70) * D2R; pose.rsf = (10 + dyp * 70) * D2R;
    } else {
      const sg = s === 'l' ? -1 : 1;
      pose[s + 'F'] = pa(0, 0);
      med(pose, motsatt(s), { hf: 30 * D2R, kf: 75 * D2R, fl: 0, af: 20 * D2R, ha: 8 * D2R });
      pose.ph = top + STAND_PH - 0.03 - dyp * 0.25;
      pose.px = sg * 0.085 - bz * sway * 0.5;
      pose.pz = bx * 0.004 - dyp * 0.1;
      pose.pitch = (4 + dyp * 26) * D2R;
      pose[s + 'af'] = bx * D2R;
    }
    return { x: st.x, y: st.y, h: st.h, pose, floor: 0, board: [bx, bz] };
  };
  const slutt = ev(dur);
  return { dur, blend: 0.3, ev, end: { x: st.x, y: st.y, h: st.h, pose: slutt.pose, phase: 0, floor: 0 }, brett: true };
}

/* ---------- Ball ---------- */

/* Punkt foran figuren, lokalt [høyre, fram], i kartkoordinater. */
function lokalTilKart(st, r, f) {
  return [st.x + r * Math.cos(st.h) + f * Math.sin(st.h), st.y - r * Math.sin(st.h) + f * Math.cos(st.h)];
}
function kartTilLokal(st, x, y) {
  const dx = x - st.x, dy = y - st.y;
  return [dx * Math.cos(st.h) - dy * Math.sin(st.h), dx * Math.sin(st.h) + dy * Math.cos(st.h)];
}
function punktKart(st, pose) {
  const r = byggFigur({ x: st.x, z: -st.y, yaw: Math.PI - st.h, floor: st.floor || 0 }, pose, null).pkt;
  const ut = {};
  for (const k in r) ut[k] = [r[k][0], r[k][1], -r[k][2]];
  return ut;
}

/* Kjeder flere segmenter til ett. byggere: [(st, ctx) => segment] */
function segRekke(st, byggere, ctx) {
  const segs = [];
  let s = Object.assign({}, st);
  let t = 0;
  const counts = [], calls = [];
  for (const f of byggere) {
    const sub = f(s, Object.assign({}, ctx, { t: (ctx ? ctx.t : 0) + t }));
    if (!sub) continue;
    sub.t0 = t;
    sub.blendFrom = s.pose;
    segs.push(sub);
    if (sub.counts) sub.counts.forEach((c) => counts.push(t + c));
    if (sub.calls) sub.calls.forEach((c) => calls.push(Object.assign({}, c, { t: t + c.t })));
    t += sub.dur;
    s = Object.assign({}, s, sub.end);
  }
  return {
    dur: t,
    blend: 0.2,
    counts: counts.length ? counts : null,
    calls: calls.length ? calls : null,
    ev(tt) {
      let sub = segs[segs.length - 1];
      for (const q of segs) { if (tt < q.t0 + q.dur) { sub = q; break; } }
      const local = clamp(tt - sub.t0, 0, sub.dur);
      const fr = sub.ev(local);
      if (sub.blendFrom && sub.blend > 0 && local < sub.blend && sub !== segs[0]) fr.pose = blandFull(sub.blendFrom, fr.pose, EASE.io(local / sub.blend));
      return fr;
    },
    end: s
  };
}

function ballNaa(ctx, id) { return ballVed(ctx.step, id, ctx.t); }

/* Sist planlagte ankomst for ballen (slutten av siste hendelse). */
function ballAnkomst(ctx, id) {
  const ev = ctx.step.ballEv[id] || [];
  if (!ev.length) return null;
  const l = ev[ev.length - 1];
  return { t: l.t1, p: l.ev(l.t1) };
}

/*
 * Pasning eller skudd. a: { ball, to: [x, y], foot: 'R'|'L', v (m/s), air (løftet), h (høyde i mål),
 * kind: 'inside'|'instep', rebound: [x, y] (ballen kommer tilbake fra vegg hit) }
 */
function segPass(st, a, ctx) {
  const id = a.ball || 'b';
  const s = side(a.foot || 'R');
  const o = motsatt(s);
  const sg = s === 'l' ? -1 : 1;
  const bp = ballNaa(ctx, id);
  const hMal = Math.atan2(a.to[0] - bp[0], a.to[1] - bp[2]);
  const dh = vinkelDiff(st.h, hMal);
  const malSt = { x: 0, y: 0, h: st.h + dh };
  const [ox, oy] = lokalTilKart(malSt, sg * 0.16, 0.4);
  const want = [bp[0] - ox, bp[2] - oy];
  const [dr, df] = kartTilLokal(st, want[0], want[1]);
  const inside = (a.kind || (a.air ? 'instep' : 'inside')) === 'inside';
  const vri = inside ? -sg * 65 : 0;
  const tc = 0.36;
  const bak = med(med({ pitch: 6, sp: 8, hp: 22, sr: -sg * 6, lsa: 30, rsa: 30, lef: 45, ref: 45 }, o, { hf: 18, kf: 30, sa: 48, sf: 20 }), s, { hf: a.air ? -40 : -30, kf: a.air ? 95 : 80, ht: vri, fl: 0, af: inside ? 0 : 35, sf: 25, sa: 20 });
  const treff = med(med({ pitch: a.air ? -4 : 4, sp: a.air ? 2 : 8, hp: 22, lsa: 32, rsa: 32, lef: 45, ref: 45 }, o, { hf: 20, kf: 30, sa: 48, sf: 15 }), s, { hf: a.air ? 25 : 18, kf: a.air ? 28 : 22, ht: vri, fl: 0, af: inside ? 0 : 40, sf: -15, sa: 20 });
  const gjennom = med(med({ pitch: a.air ? -8 : 2, sp: 4, hp: 10, lsa: 30, rsa: 30, lef: 45, ref: 45 }, o, { hf: 12, kf: 22, sa: 40, sf: 10, af: a.air ? 20 : 0, fl: a.air ? 0.5 : 1 }), s, { hf: a.air ? 70 : 45, kf: a.air ? 30 : 18, ht: vri * 0.6, fl: 0, af: inside ? 0 : 35, sf: -30, sa: 20 });
  const seg = segNokler(st, [
    KP(0, st.pose || lesPose('stand')),
    K(0.22, bak, { dr: dr * 0.85, df: df * 0.85, dh }),
    K(tc, treff, { dr, df, dh, e: 'in' }),
    K(0.6, gjennom, { dr: dr + Math.sin(dh) * 0.15, df: df + Math.cos(dh) * 0.15, dh, e: 'out' }),
    K(1.0, a.etter || 'ready', { dr: dr + Math.sin(dh) * 0.25, df: df + Math.cos(dh) * 0.25, dh })
  ]);
  const t0 = ctx.t + tc;
  const dist = Math.hypot(a.to[0] - bp[0], a.to[1] - bp[2]);
  const v = a.v || (a.air ? 18 : 11);
  const ev = ctx.step.ballEv[id];
  ev.push(ballFast(bp, ctx.t, t0));
  if (a.air) {
    const tid = a.t || Math.max(0.5, dist / (v * 0.8));
    ev.push(ballFly([bp[0], 0.11, bp[2]], [a.to[0], a.h || 0.11, a.to[1]], t0, t0 + tid));
    if (a.h && a.h > 0.5) {
      const ned = [a.to[0] + Math.sin(hMal) * -1.5, 0.11, a.to[1] + Math.cos(hMal) * -1.5];
      ev.push(ballFly([a.to[0], a.h, a.to[1]], ned, t0 + tid, t0 + tid + 0.7));
    }
  } else {
    const tid = a.t || dist / (v * 0.78);
    ev.push(ballRull([bp[0], 0.11, bp[2]], [a.to[0], 0.11, a.to[1]], t0, t0 + tid));
    if (a.rebound) {
      const t2 = t0 + tid;
      const d2 = Math.hypot(a.rebound[0] - a.to[0], a.rebound[1] - a.to[1]);
      ev.push(ballRull([a.to[0], 0.11, a.to[1]], [a.rebound[0], 0.11, a.rebound[1]], t2, t2 + d2 / (v * 0.6)));
    }
  }
  if (a.call) seg.calls = [{ t: tc - 0.05, text: a.call, dur: 1.5, color: a.callColor }];
  if (a.pop) {
    const l = ev[ev.length - 1];
    const tl = a.rebound ? ev[ev.length - 2].t1 : (a.air && a.h > 0.5 ? ev[ev.length - 2].t1 : l.t1);
    ctx.step.events.push({ type: 'pop', t: tl, t1: tl + 1.6, p: a.popAt || a.to, text: a.pop, color: a.popColor });
  }
  return seg;
}

/*
 * Mottak: venter på ballen, tar den med første touch i retning dir (grader på kartet).
 * a: { ball, dir, dist, foot, scan: [-70, 70] (blikk mens ballen er på vei) }
 */
function segMottak(st, a, ctx) {
  const id = a.ball || 'b';
  const ank = ballAnkomst(ctx, id);
  const s = side(a.foot || 'R');
  const sg = s === 'l' ? -1 : 1;
  const ta = ank ? Math.max(ank.t - ctx.t, 0.5) : 0.5;
  const pa = ank ? ank.p : ballNaa(ctx, id);
  const dir = (a.dir != null ? a.dir * D2R : st.h);
  const dh = vinkelDiff(st.h, dir);
  const ready = lesPose('ready');
  const keys = [KP(0, st.pose || ready)];
  let t = Math.min(0.35, ta - 0.5);
  if (t > 0.05) keys.push(KP(t, ready));
  if (a.scan && ta - 0.6 > t + 0.3) {
    const dirs = a.scan;
    const room = ta - 0.6 - t;
    const each = room / (dirs.length * 1.5 + 0.5);
    for (const d of dirs) {
      t += each;
      const p = kopierPose(ready); p.hy = d * D2R; p.sy = d * 0.3 * D2R;
      keys.push(KP(t, p));
      t += each * 0.5;
      keys.push(KP(t, p));
    }
    t += each * 0.5;
    keys.push(KP(t, ready));
  }
  /* Står vi feil, flytter vi oss litt mot ballen før touchen. */
  const want = lokalTilKart({ x: 0, y: 0, h: st.h }, sg * 0.14, 0.38);
  const [dr, df] = kartTilLokal(st, pa[0] - want[0], pa[2] - want[1]);
  const touch = med({ base: 'ready', pitch: 8, sp: 12, hp: 25, sy: (dh / D2R) * 0.3 }, s, { hf: 28, kf: 26, ht: -sg * 50, fl: 0, af: 0 });
  keys.push(K(Math.max(t + 0.2, ta - 0.3), 'ready', { dr: dr * 0.7, df: df * 0.7 }));
  keys.push(K(ta, touch, { dr, df, dh: dh * 0.45 }));
  const fw = [Math.sin(dir), Math.cos(dir)];
  const dist = a.dist != null ? a.dist : 1.1;
  keys.push(K(ta + 0.4, { base: 'ready', pitch: 14 }, { dr: dr + Math.sin(dh) * 0.3, df: df + Math.cos(dh) * 0.3, dh }));
  const seg = segNokler(st, keys);
  const ev = ctx.step.ballEv[id];
  const til = [pa[0] + fw[0] * dist, 0.11, pa[2] + fw[1] * dist];
  ev.push(ballRull([pa[0], 0.11, pa[2]], til, ctx.t + ta, ctx.t + ta + 0.7));
  return seg;
}

/* Sjonglering: touch med fot (rf/lf), lår (rt/lt) og hode (h). */
const TOUCH = {
  f: (s) => med({ base: 'stand', pitch: 6, sp: 10, hp: 34, lsa: 38, rsa: 38, lef: 40, ref: 40, lkf: 14, rkf: 14, lhf: 8, rhf: 8 }, s, { hf: 40, kf: 44, fl: 1, af: -6 }),
  t: (s) => med({ base: 'stand', pitch: 2, sp: 6, hp: 40, lsa: 38, rsa: 38, lef: 40, ref: 40, lkf: 12, rkf: 12 }, s, { hf: 92, kf: 92, fl: 0, af: 20 }),
  h: () => ({ base: 'stand', pitch: -2, sp: -12, hp: -44, lsa: 40, rsa: 40, lef: 45, ref: 45, lhf: 18, rhf: 18, lkf: 26, rkf: 26 }),
  n: () => ({ base: 'stand', pitch: 4, sp: 8, hp: 28, lsa: 36, rsa: 36, lef: 40, ref: 40, lhf: 12, rhf: 12, lkf: 18, rkf: 18 })
};
function touchPunkt(pk, type) {
  if (type[1] === 'f') return [pk[type[0] + 'Foot'][0], pk[type[0] + 'Foot'][1] + 0.13, pk[type[0] + 'Foot'][2]];
  if (type[1] === 't') return [pk[type[0] + 'Thigh'][0], pk[type[0] + 'Thigh'][1] + 0.15, pk[type[0] + 'Thigh'][2]];
  return [pk.headTop[0], pk.headTop[1] + 0.12, pk.headTop[2]];
}

function segSjonglering(st, a, ctx) {
  const id = a.ball || 'b';
  const seq = a.seq || ['rf', 'lf', 'rf', 'lf'];
  const gap = (ty) => (ty === 'h' ? 0.82 : ty[1] === 't' ? 0.7 : 0.6);
  const keys = [KP(0, st.pose || lesPose('stand'))];
  const kontakter = [];
  let t = 0.45;
  keys.push(K(0.22, TOUCH.n()));
  const counts = [];
  seq.forEach((ty, i) => {
    const pose = ty === 'h' ? TOUCH.h() : TOUCH[ty[1]](ty[0]);
    keys.push(K(t, pose));
    const pk = punktKart(st, lesPose(pose));
    kontakter.push({ t, p: touchPunkt(pk, ty) });
    counts.push(t);
    const neste = seq[i + 1];
    const g = neste ? gap(neste) : 0.6;
    keys.push(K(t + Math.min(0.22, g * 0.4), TOUCH.n()));
    if (neste && g > 0.5) keys.push(K(t + g - 0.18, TOUCH.n()));
    t += g;
  });
  keys.push(K(t + 0.3, a.etter || 'stand'));
  const seg = segNokler(st, keys);
  seg.counts = a.count === false ? null : counts;
  const ev = ctx.step.ballEv[id];
  const bp = ballNaa(ctx, id);
  const foran = lokalTilKart(st, 0.12, 0.42);
  ev.push(ballRull(bp, [foran[0], 0.11, foran[1]], ctx.t, ctx.t + 0.2));
  ev.push(ballFly([foran[0], 0.11, foran[1]], kontakter[0].p, ctx.t + 0.2, ctx.t + kontakter[0].t));
  for (let i = 0; i < kontakter.length - 1; i++) ev.push(ballFly(kontakter[i].p, kontakter[i + 1].p, ctx.t + kontakter[i].t, ctx.t + kontakter[i + 1].t));
  const sist = kontakter[kontakter.length - 1];
  const ned = lokalTilKart(st, 0.1, 0.5);
  ev.push(ballFly(sist.p, [ned[0], 0.11, ned[1]], ctx.t + sist.t, ctx.t + sist.t + 0.6));
  return seg;
}

/* Fem vendinger med ball. type: inside, outside, cruyff, sole, stepover. */
function segVendingBall(st, a, ctx) {
  const id = a.ball || 'b';
  const s = side(a.foot || 'R');
  const o = motsatt(s);
  const sg = s === 'l' ? -1 : 1;
  const type = a.type || 'inside';
  const venstre = type === 'inside' || type === 'cruyff';
  const dir = (venstre ? -1 : 1) * sg;
  const base = { base: 'ready', pitch: 10, sp: 14, hp: 28 };
  let aksjon;
  if (type === 'inside') aksjon = med(med(Object.assign({}, base), o, { hf: 30, kf: 40 }), s, { hf: 34, kf: 48, ht: -sg * 60, fl: 0, af: 0, ha: -6 });
  else if (type === 'outside') aksjon = med(med(Object.assign({}, base), o, { hf: 30, kf: 40 }), s, { hf: 30, kf: 52, ht: sg * 45, fl: 0, af: 10, ha: 10 });
  else if (type === 'cruyff') aksjon = med(med(Object.assign({}, base, { pitch: 6 }), o, { hf: 25, kf: 35 }), s, { hf: 8, kf: 45, ht: -sg * 65, ha: -18, fl: 0, af: 5 });
  else if (type === 'sole') aksjon = med(med(Object.assign({}, base), o, { hf: 28, kf: 38 }), s, { hf: 38, kf: 40, fl: 0, af: -22 });
  else aksjon = med(med(Object.assign({}, base, { roll: sg * 10 }), o, { hf: 28, kf: 40 }), s, { hf: 48, kf: 72, ha: 22, fl: 0, af: 10 });
  const keys = [KP(0, st.pose || lesPose('ready')), K(0.12, base)];
  if (type === 'cruyff') keys.push(K(0.32, med(Object.assign({}, base), s, { hf: -30, kf: 80, fl: 0, af: 30 })));
  const tt = type === 'cruyff' ? 0.55 : 0.32;
  keys.push(K(tt, aksjon));
  keys.push(K(tt + 0.3, Object.assign({}, base, { pitch: 16 }), { dh: dir * Math.PI * 0.6 }));
  keys.push(K(tt + 0.6, Object.assign({}, base, { pitch: 18 }), { dh: dir * Math.PI }));
  const seg = segNokler(st, keys);
  const ev = ctx.step.ballEv[id];
  const bp = ballNaa(ctx, id);
  const ved = lokalTilKart(st, sg * 0.12, 0.38);
  const tilbake = lokalTilKart(st, sg * 0.1, -0.7);
  ev.push(ballRull(bp, [ved[0], 0.11, ved[1]], ctx.t, ctx.t + tt));
  ev.push(ballRull([ved[0], 0.11, ved[1]], [tilbake[0], 0.11, tilbake[1]], ctx.t + tt, ctx.t + tt + 0.6));
  return seg;
}

/* Overslagsfinte mens du fører: steg over ballen og ta den med deg til den andre siden. */
function segFinte(st, a, ctx) {
  const id = a.ball || 'b';
  const s = side(a.foot || 'R');
  const sg = s === 'l' ? -1 : 1;
  const ny = -sg * (a.angle || 45) * D2R;
  const base = { base: 'ready', pitch: 10, sp: 14, hp: 28 };
  const over = med(Object.assign({}, base, { roll: sg * 12, sr: sg * 6 }), s, { hf: 50, kf: 72, ha: 24, fl: 0, af: 10 });
  const ned = med(Object.assign({}, base, { roll: sg * 16, pitch: 18 }), s, { hf: 40, kf: 60, ha: 18 });
  const keys = [KP(0, st.pose || lesPose('ready')), K(0.3, over), K(0.5, ned), K(0.85, Object.assign({}, base, { pitch: 20, roll: -sg * 8 }), { dh: ny, dr: -sg * 0.25, df: 0.25 })];
  const seg = segNokler(st, keys);
  const ev = ctx.step.ballEv[id];
  const bp = ballNaa(ctx, id);
  const fram = lokalTilKart(st, -sg * 0.1, 0.5);
  const ut = lokalTilKart(Object.assign({}, st, { h: st.h + ny }), 0, 1.6);
  ev.push(ballRull(bp, [fram[0], 0.11, fram[1]], ctx.t, ctx.t + 0.5));
  ev.push(ballRull([fram[0], 0.11, fram[1]], [ut[0] + (bp[0] - fram[0]) * 0, 0.11, ut[1]], ctx.t + 0.55, ctx.t + 1.0));
  return seg;
}

/* Opphopp etter tilløp med heading. */
HOPP.heading = {
  load: (s) => med(med({ pitch: 14, sp: 6, lsf: -30, rsf: -30, lef: 40, ref: 40 }, s, { hf: 34, kf: 48 }), motsatt(s), { hf: 20, kf: 60, fl: 0, af: 20 }),
  take: (s) => med(med({ pitch: 4, sp: -4, hp: -25, lsf: 120, rsf: 120, lsa: 30, rsa: 30, lef: 60, ref: 60 }, s, { hf: -8, kf: 5, af: 40, fl: 0 }), motsatt(s), { hf: 85, kf: 95, fl: 0, af: 10 }),
  fly: (s) => med(med({ pitch: -6, sp: -14, hp: -32, lsf: 100, rsf: 100, lsa: 45, rsa: 45, lef: 80, ref: 80 }, s, { hf: 10, kf: 60, fl: 0, af: 20 }), motsatt(s), { hf: 50, kf: 80, fl: 0 }),
  land: () => Object.assign(HOPP.both.land(), { sp: 24, hp: 12 })
};

function segHeading(st, a, ctx) {
  const id = a.ball;
  const fot = a.foot || 'L';
  const lengde = a.runup || 2.4;
  const mal = lokalTilKart(st, 0, lengde);
  let apex = 0;
  const seg = segRekke(st, [
    (s) => segLop(s, { path: [mal], v: 3.6, v0: 0.5, v1: 2.6, style: 'run' }),
    (s, c) => {
      const h = segHopp(s, { style: 'heading', legs: fot, n: 1, step: [0, 0.5], h: 0.42, prep: false, tc: 0.2 });
      apex = c.t - ctx.t + h.keys.find((k, i) => i === 2).t;
      return h;
    }
  ], ctx);
  if (id) {
    const ev = ctx.step.ballEv[id];
    const st2 = Object.assign({}, st, { x: mal[0], y: mal[1] });
    const hode = lokalTilKart(st2, 0, 0.62);
    const fra = lokalTilKart(st2, 0, 4.5);
    const ut = lokalTilKart(st2, 0, 6.5);
    const t0 = ctx.t + apex;
    ev.push(ballFast([fra[0], 2.6, fra[1]], ctx.t, t0 - 0.55));
    ev.push(ballFly([fra[0], 2.6, fra[1]], [hode[0], 2.25, hode[1]], t0 - 0.55, t0));
    ev.push(ballFly([hode[0], 2.25, hode[1]], [ut[0], 0.11, ut[1]], t0, t0 + 0.75));
  }
  seg.counts = [seg.dur - 0.4];
  return seg;
}

/* Veggpasninger: slå mot veggen, ta imot med første touch, bytt fot. */
function segVegg(st, a, ctx) {
  const id = a.ball || 'b';
  const n = a.n || 4;
  const bygg = [];
  for (let i = 0; i < n; i++) {
    const fot = i % 2 === 0 ? 'R' : 'L';
    const tilbake = lokalTilKart(st, (i % 2 === 0 ? -1 : 1) * 0.16, 0.42);
    bygg.push((s, c) => segPass(s, { ball: id, to: a.wall, foot: fot, v: a.v || 9, rebound: tilbake }, c));
    bygg.push((s, c) => segMottak(s, { ball: id, foot: fot === 'R' ? 'L' : 'R', dir: st.h / D2R + (i % 2 === 0 ? -25 : 25), dist: 0.12 }, c));
  }
  const seg = segRekke(st, bygg, ctx);
  seg.counts = null;
  return seg;
}

/* Liten dytt: ballen trilles fram før tilløpet (langpasning). */
function segDytt(st, a, ctx) {
  const id = a.ball || 'b';
  const bp = ballNaa(ctx, id);
  const til = lokalTilKart(st, a.r || 0, a.f || 1.2);
  const seg = segNokler(st, [KP(0, st.pose || lesPose('stand')), K(0.25, med({ base: 'stand', hp: 25 }, 'r', { hf: 30, kf: 25, ht: -50, fl: 0 })), K(0.6, 'stand')]);
  ctx.step.ballEv[id].push(ballRull(bp, [til[0], 0.11, til[1]], ctx.t + 0.25, ctx.t + 1.1));
  return seg;
}

/* Ballkast mot vegg fra balansebrettet: ballen følger hendene, treffer veggen og kommer tilbake. */
function ballKastVegg(ctx, id, seg, a, st) {
  const t0 = ctx.t;
  const d = a.wall || 2.5;
  const syklus = 2.4;
  const hand = (kast) => { const p = lokalTilKart(st, 0, 0.32 + 0.25 * kast + 0.12); return [p[0], 1.27 + 0.15 * kast, p[1]]; };
  const vegg = lokalTilKart(st, a.miss ? 0.35 : 0, d - 0.25);
  const ev = ctx.step.ballEv[id];
  const n = Math.ceil(seg.dur / syklus);
  for (let i = 0; i < n; i++) {
    const s0 = t0 + i * syklus;
    ev.push({ t0: s0, t1: s0 + 0.35 * syklus, ev: (t) => { const c = (t - s0) / syklus; return hand(c < 0.35 ? EASE.io(c / 0.35) : 1); } });
    ev.push(ballFly(hand(1), [vegg[0], 1.5, vegg[1]], s0 + 0.35 * syklus, s0 + 0.5 * syklus));
    const tilbake = lokalTilKart(st, a.miss ? (i % 2 ? 0.25 : -0.25) : 0, 0.5);
    ev.push(ballFly([vegg[0], 1.5, vegg[1]], [tilbake[0], 1.3, tilbake[1]], s0 + 0.5 * syklus, s0 + 0.75 * syklus));
    ev.push({ t0: s0 + 0.75 * syklus, t1: s0 + syklus, ev: (t) => { const c = (t - s0 - 0.75 * syklus) / (0.25 * syklus); const h0 = hand(0); return [lerp(tilbake[0], h0[0], c), lerp(1.3, h0[1], c), lerp(tilbake[1], h0[2], c)]; } });
  }
}

const BALLKOMMANDO = {
  pass: segPass,
  receive: segMottak,
  juggle: segSjonglering,
  turnball: segVendingBall,
  stepover: segFinte,
  header: segHeading,
  wallpass: segVegg,
  nudge: segDytt
};

/* ---------- Kompilering av en demo ---------- */

const FARGE = {
  rod: '#E53935', gul: '#FDD835', bla: '#1E63C4', gronn: '#2E9E44', lilla: '#C2389A', oransje: '#FB8C00',
  hvit: '#F4F4F4', svart: '#222222', figur: '#2F7FE8', makker: '#1C5BB8', ball: '#F7F7F2', vegg: '#B9B4AA',
  brett: '#8D6E4E', benk: '#5E6B78', matte: '#353B44', mal: '#F2F2F2'
};
const FARGE_NAVN = { rod: 'Rød', gul: 'Gul', bla: 'Blå', gronn: 'Grønn', lilla: 'Lilla', oransje: 'Oransje', hvit: 'Hvit', svart: 'Svart' };
function rgb(c) {
  const h = (FARGE[c] || c || '#888888').replace('#', '');
  return [parseInt(h.slice(0, 2), 16) / 255, parseInt(h.slice(2, 4), 16) / 255, parseInt(h.slice(4, 6), 16) / 255];
}
function css(c) { return FARGE[c] || c || '#888888'; }

/* Gjør en stilling med mål for hender og føtter om til vinkler (for blanding). */
function losOpp(p) {
  if (!TGT.some((n) => p[n])) return p;
  const ph = p.ph != null ? p.ph : STAND_PH;
  const r = byggFigur({ x: 0, z: 0, yaw: 0, floor: 0 }, Object.assign(kopierPose(p), { ph, lift: 0 }), null);
  const q = kopierPose(p);
  for (const n of TGT) {
    if (!q[n]) continue;
    for (const k of LEM_VINKLER[n]) if (r.ang[k] != null) q[k] = r.ang[k];
    delete q[n];
  }
  q.ph = ph;
  return q;
}
function blandFull(a, b, u) {
  const ar = losOpp(a), br = losOpp(b);
  const p = blandPose(ar, br, u);
  if (ar.ph != null || br.ph != null) {
    const pa = ar.ph != null ? ar.ph : bekkenHoyde(ar);
    const pb = br.ph != null ? br.ph : bekkenHoyde(br);
    p.ph = lerp(pa, pb, u);
  } else {
    delete p.ph;
  }
  return p;
}

/* Ballhendelser: hver ball har en liste med { t0, t1, ev(t) -> [x, høyde, y] }. */
function ballRull(p0, p1, t0, t1) {
  return { t0, t1, ev: (t) => { const u = EASE.out(clamp((t - t0) / (t1 - t0), 0, 1)); return [lerp(p0[0], p1[0], u), 0.11, lerp(p0[2], p1[2], u)]; } };
}
function ballFly(p0, p1, t0, t1) {
  const T0 = Math.max(t1 - t0, 0.05), g = 9.81;
  const vy = (p1[1] - p0[1] + (g * T0 * T0) / 2) / T0;
  return { t0, t1, ev: (t) => { const s = clamp(t - t0, 0, T0), u = s / T0; return [lerp(p0[0], p1[0], u), Math.max(0.11, p0[1] + vy * s - (g * s * s) / 2), lerp(p0[2], p1[2], u)]; } };
}
function ballFast(p, t0, t1) { return { t0, t1, ev: () => p.slice() }; }

function kompiler(spec) {
  const aktorer = {};
  for (const a of spec.actors || [{ id: 'A' }]) {
    const pose = lesPose(a.pose || 'stand');
    aktorer[a.id] = {
      id: a.id, farge: a.color || (Object.keys(aktorer).length ? 'makker' : 'figur'), navn: a.label || '',
      st: { x: a.p ? a.p[0] : 0, y: a.p ? a.p[1] : 0, h: (a.h || 0) * D2R, pose, phase: 0, floor: a.floor || 0 }
    };
  }
  const baller = {};
  for (const b of spec.balls || []) baller[b.id] = { id: b.id, pos: [b.p[0], 0.11, b.p[1]] };
  const steg = [];
  for (const sd of spec.steps || []) {
    const skjult = [];
    if (sd.at) {
      for (const id in sd.at) {
        const a = aktorer[id], v = sd.at[id];
        if (v.hide) { skjult.push(id); continue; }
        a.st = Object.assign({}, a.st, { x: v.p[0], y: v.p[1], h: (v.h != null ? v.h : a.st.h / D2R) * D2R, phase: 0 });
        if (v.pose) a.st.pose = lesPose(v.pose);
      }
    }
    if (sd.balls) for (const id in sd.balls) if (baller[id]) baller[id].pos = [sd.balls[id][0], 0.11, sd.balls[id][1]];
    const step = {
      text: sd.text || '', say: sd.say === false ? '' : sd.say || sd.text || '', cam: sd.cam || null, loop: !!sd.loop,
      min: sd.min || 0, tracks: {}, start: {}, ballStart: {}, ballEv: {}, events: [], dur: 0, merke: sd.tag || null, skjult
    };
    for (const id in aktorer) step.start[id] = Object.assign({}, aktorer[id].st);
    for (const id in baller) { step.ballStart[id] = baller[id].pos.slice(); step.ballEv[id] = []; }
    const ctx = { step, baller, aktorer };
    const rekke = sd.do || {};
    /* Den som tar imot, må vite når ballen kommer: pasningene til de andre regnes ut først */
    const tarImot = (id) => (rekke[id] || []).some((c) => c && c.receive);
    const ider = Object.keys(rekke).sort((a, b) => (tarImot(a) ? 1 : 0) - (tarImot(b) ? 1 : 0));
    for (const id of ider) {
      const akt = aktorer[id];
      if (!akt) continue;
      let st = Object.assign({}, akt.st);
      let t = 0;
      const segs = [];
      let forrige = st.pose;
      for (const c of rekke[id]) {
        ctx.t = t;
        ctx.id = id;
        const seg = kommando(st, c, ctx);
        if (!seg) continue;
        seg.t0 = t;
        seg.blendFrom = forrige;
        if (seg.counts) seg.counts.forEach((tc, i) => step.events.push({ type: 'count', t: t + tc, n: i + 1, of: seg.counts.length, a: id }));
        if (seg.holds) seg.holds.forEach(([a0, a1]) => step.events.push({ type: 'hold', t: t + a0, t1: t + a1, a: id }));
        if (seg.calls) seg.calls.forEach((c2) => step.events.push(Object.assign({ type: 'call', a: id }, c2, { t: t + c2.t })));
        segs.push(seg);
        t += seg.dur;
        st = Object.assign({}, st, seg.end);
        forrige = seg.end.pose;
      }
      step.tracks[id] = segs;
      akt.st = st;
      step.dur = Math.max(step.dur, t);
    }
    if (sd.events) for (const e of sd.events) step.events.push(Object.assign({}, e));
    step.dur = Math.max(step.dur, step.min, 0.5);
    for (const id in baller) {
      const ev = step.ballEv[id];
      if (ev.length) {
        const l = ev[ev.length - 1];
        baller[id].pos = l.ev(l.t1);
      }
    }
    step.events.sort((a, b) => a.t - b.t);
    steg.push(step);
  }
  return { spec, aktorer, baller, steg };
}

/* Ballen ved tid t i et steg. */
function ballVed(step, id, t) {
  const ev = step.ballEv[id] || [];
  let p = step.ballStart[id];
  for (const e of ev) {
    if (t < e.t0) break;
    p = e.ev(Math.min(t, e.t1));
  }
  return p;
}

/* Figuren ved tid t i et steg: segment, blanding fra forrige og pust når den står stille. */
function aktorVed(step, akt, t) {
  const segs = step.tracks[akt.id];
  const st = step.start[akt.id];
  if (!segs || !segs.length) {
    const p = kopierPose(st.pose);
    const b = Math.sin(t * 2.2) * 0.012;
    p.sp += b;
    return { x: st.x, y: st.y, h: st.h, pose: p, floor: st.floor || 0 };
  }
  let seg = segs[segs.length - 1];
  for (const s of segs) { if (t < s.t0 + s.dur) { seg = s; break; } }
  const local = clamp(t - seg.t0, 0, seg.dur);
  const fr = seg.ev(local);
  if (seg.blendFrom && seg.blend > 0 && local < seg.blend) {
    fr.pose = blandFull(seg.blendFrom, fr.pose, EASE.io(local / seg.blend));
  }
  if (t > seg.t0 + seg.dur && !seg.brett) {
    const b = Math.sin(t * 2.2) * 0.01;
    fr.pose = kopierPose(fr.pose);
    fr.pose.sp += b;
  }
  fr.seg = seg;
  return fr;
}

/* Hjelper for kommandoer som trenger figurens punkter (hender, føtter, hode) på et tidspunkt. */
function punktVed(fr) {
  return byggFigur({ x: fr.x, z: -fr.y, yaw: Math.PI - fr.h, floor: fr.floor || 0 }, fr.pose, null).pkt;
}
const tilKart = (p) => [p[0], p[1], -p[2]];

function kommando(st, c, ctx) {
  if (c.wait != null) return segVent(st, c.wait, c.pose ? lesPose(c.pose) : st.pose);
  if (c.to) {
    const s2 = Object.assign({}, st, { x: c.to[0], y: c.to[1], h: c.h != null ? c.h * D2R : st.h });
    return { dur: 0, ev: () => frameFra(s2, st.pose), end: s2, blend: 0 };
  }
  if (c.pose) return segNokler(st, [KP(0, st.pose), K(c.dur || 0.6, c.pose, { dh: c.turn ? c.turn * D2R : 0 })]);
  if (c.keys) {
    const keys = c.keys.map((k) => K(k[0], k[1], k[2] ? Object.assign({}, k[2], { dh: (k[2].dh || 0) * D2R }) : null));
    if (keys[0].t > 0) keys.unshift(KP(0, st.pose));
    const ks = c.loop ? gjenta(keys, c.loop, c.pause) : keys;
    return segNokler(st, ks, c.arcs || null);
  }
  if (c.run) {
    const seg = segLop(st, c.run);
    if (c.run.ball) ballFolg(ctx, c.run.ball, seg, c.run);
    if (c.run.draw) (ctx.step.tegn = ctx.step.tegn || []).push({ sti: seg.sti, farge: c.run.draw === true ? 'hvit' : c.run.draw, pil: true });
    return seg;
  }
  if (c.turn) return segVend(st, c.turn);
  if (c.face != null) return segSnu(st, { to: c.face, dur: c.dur, pose: c.pose });
  if (c.feet) return segFot(st, c.feet);
  if (c.jumps) return segHopp(st, c.jumps);
  if (c.ex) {
    const f = { pushup: segArmheving, situp: segSitups, superman: segSuperman, lunge: segUtfall, nordic: segNordic, holder: segHolder, pistol: segEttbein, killer: segKiller }[c.ex];
    return f ? f(st, c) : segVent(st, 1);
  }
  if (c.board) {
    const seg = segBrett(st, c.board);
    if (c.board.mode === 'throw' && c.board.ball) ballKastVegg(ctx, c.board.ball, seg, c.board, st);
    return seg;
  }
  if (c.call) {
    const seg = segVent(st, c.dur || 0.01, st.pose);
    seg.calls = [{ t: 0, text: c.call, dur: c.show || 1.6, color: c.color }];
    return seg;
  }
  if (c.look) return segSe(st, c.look);
  if (typeof BALLKOMMANDO !== 'undefined') {
    for (const k in BALLKOMMANDO) if (c[k]) return BALLKOMMANDO[k](st, c[k], ctx);
  }
  return segVent(st, 0.5);
}

/* Blikk: hodet og overkroppen snur seg for å se seg rundt. look: { dirs: [-70, 60], each: 0.35 } */
function segSe(st, a) {
  const dirs = a.dirs || [-70, 70];
  const each = a.each || 0.38;
  const base = st.pose ? st.pose : lesPose('ready');
  const keys = [KP(0, base)];
  let t = 0;
  for (const d of dirs) {
    t += each;
    const p = kopierPose(base);
    p.hy = d * D2R; p.sy = d * 0.35 * D2R;
    keys.push(KP(t, p));
    t += each * 0.5;
    keys.push(KP(t, p));
  }
  t += each;
  keys.push(KP(t, base));
  return segNokler(st, keys);
}

/* Ballen følger føttene når figuren fører ball. */
function ballFolg(ctx, id, seg, opt) {
  const t0 = ctx.t;
  const td = opt.touch || 1.3;
  const sideOff = opt.foot === 'L' ? -0.08 : 0.08;
  ctx.step.ballEv[id].push({
    t0, t1: t0 + seg.dur,
    ev: (t) => {
      const q = seg.at(clamp(t - t0, 0, seg.dur));
      const fr = (q.s / td) % 1;
      const off = q.s < 0.05 ? 0.45 : 0.34 + 0.55 * Math.sin(Math.PI * Math.pow(fr, 0.6));
      const fw = [Math.sin(q.h), Math.cos(q.h)], rt = [Math.cos(q.h), -Math.sin(q.h)];
      return [q.x + fw[0] * off + rt[0] * sideOff, 0.11, q.y + fw[1] * off + rt[1] * sideOff];
    }
  });
}

/* ---------- Tegning av bakken (kjegler, linjer, avstander) ---------- */

function lagBakke(spec, komp) {
  const marks = (spec.marks || []).slice();
  const pts = [];
  const add = (x, y) => pts.push([x, y]);
  for (const c of spec.cones || []) add(c.p[0], c.p[1]);
  for (const m of marks) {
    if (m.pts) m.pts.forEach((p) => add(p[0], p[1]));
    if (m.a) { add(m.a[0], m.a[1]); add(m.b[0], m.b[1]); }
    if (m.p) add(m.p[0], m.p[1]);
  }
  for (const o of spec.objects || []) if (o.p) add(o.p[0], o.p[1]);
  for (const s of komp.steg) for (const t of s.tegn || []) for (const q of t.sti) add(q.x, q.y);
  for (const id in komp.aktorer) { const st = komp.steg[0] ? komp.steg[0].start[id] : komp.aktorer[id].st; add(st.x, st.y); }
  if (!pts.length) add(0, 0);
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const [x, y] of pts) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  x0 -= 3; x1 += 3; y0 -= 3; y1 += 3;
  let w = x1 - x0, h = y1 - y0;
  const W = 2048;
  let H = 2048;
  while (H > 256 && W / (H / 2) <= w / h + 1e-9) H /= 2;
  if (W / H > w / h) { const nw = (h * W) / H; x0 -= (nw - w) / 2; x1 += (nw - w) / 2; w = nw; }
  else { const nh = (w * H) / W; y0 -= (nh - h) / 2; y1 += (nh - h) / 2; h = nh; }
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const g = cv.getContext('2d');
  const sk = W / w;
  g.setTransform(sk, 0, 0, sk, -x0 * sk, y1 * sk);
  g.scale(1, -1);
  g.lineCap = 'round'; g.lineJoin = 'round';
  const strek = (pts2, farge, bredde, dash, alpha) => {
    g.save();
    g.globalAlpha = alpha == null ? 0.9 : alpha;
    g.strokeStyle = css(farge || 'hvit');
    g.lineWidth = bredde || 0.07;
    g.setLineDash(dash ? [dash[0], dash[1]] : []);
    g.beginPath();
    pts2.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])));
    g.stroke();
    g.restore();
  };
  const pil = (p, ang, farge, st) => {
    g.save();
    g.translate(p[0], p[1]);
    g.rotate(-ang);
    g.fillStyle = css(farge || 'hvit');
    g.globalAlpha = 0.92;
    const s = st || 0.35;
    g.beginPath(); g.moveTo(0, s); g.lineTo(-s * 0.6, -s * 0.4); g.lineTo(s * 0.6, -s * 0.4); g.closePath(); g.fill();
    g.restore();
  };
  const labels = [];
  for (const m of marks) {
    if (m.type === 'line' || m.type === 'path') {
      strek(m.pts, m.color, m.w || 0.07, m.dash ? [0.45, 0.32] : null, m.alpha);
      if (m.arrow) {
        const n = m.pts.length;
        const a = m.pts[n - 2], b = m.pts[n - 1];
        pil(b, Math.atan2(b[0] - a[0], b[1] - a[1]), m.color);
      }
    } else if (m.type === 'zone') {
      g.save(); g.globalAlpha = m.alpha || 0.22; g.fillStyle = css(m.color || 'hvit');
      g.beginPath(); m.pts.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); g.closePath(); g.fill(); g.restore();
      if (m.edge !== false) strek(m.pts.concat([m.pts[0]]), m.color || 'hvit', 0.05, [0.3, 0.2], 0.8);
    } else if (m.type === 'circle') {
      g.save(); g.globalAlpha = 0.85; g.strokeStyle = css(m.color || 'hvit'); g.lineWidth = 0.06;
      if (m.dash) g.setLineDash([0.3, 0.2]);
      g.beginPath(); g.arc(m.p[0], m.p[1], m.r || 1, 0, TAU); g.stroke(); g.restore();
    } else if (m.type === 'dim') {
      const dx = m.b[0] - m.a[0], dy = m.b[1] - m.a[1], L = Math.hypot(dx, dy) || 1;
      const nx = -dy / L, ny = dx / L, off = m.off != null ? m.off : 1;
      const A = [m.a[0] + nx * off, m.a[1] + ny * off], Bp = [m.b[0] + nx * off, m.b[1] + ny * off];
      strek([A, Bp], 'hvit', 0.04, null, 0.95);
      strek([[A[0] - nx * 0.25, A[1] - ny * 0.25], [A[0] + nx * 0.25, A[1] + ny * 0.25]], 'hvit', 0.04, null, 0.95);
      strek([[Bp[0] - nx * 0.25, Bp[1] - ny * 0.25], [Bp[0] + nx * 0.25, Bp[1] + ny * 0.25]], 'hvit', 0.04, null, 0.95);
      if (Math.abs(off) > 0.3) {
        strek([m.a, A], 'hvit', 0.025, [0.12, 0.1], 0.6);
        strek([m.b, Bp], 'hvit', 0.025, [0.12, 0.1], 0.6);
      }
      labels.push({ p: [(A[0] + Bp[0]) / 2, 0.05, (A[1] + Bp[1]) / 2], text: m.label, kind: 'dim' });
    } else if (m.type === 'text') {
      labels.push({ p: [m.p[0], m.h || 0.05, m.p[1]], text: m.text, kind: m.kind || 'text', color: m.color });
    } else if (m.type === 'startline') {
      strek(m.pts, 'hvit', 0.08, null, 0.95);
    }
  }
  for (const o of spec.objects || []) {
    if (o.type !== 'ladder') continue;
    const n = o.n || 10, ru = o.w || 0.45, len = n * ru, bw = o.width || 0.5;
    g.save();
    g.translate(o.p[0], o.p[1]);
    g.rotate(-(o.h || 0) * D2R);
    g.fillStyle = '#1A1A1A';
    g.fillRect(-bw / 2 - 0.02, 0, 0.04, len);
    g.fillRect(bw / 2 - 0.02, 0, 0.04, len);
    g.fillStyle = '#FFD21F';
    for (let i = 0; i <= n; i++) g.fillRect(-bw / 2, i * ru - 0.015, bw, 0.03);
    g.restore();
  }
  const ruteFarge = ['hvit', '#FFE58A', '#BFE3FF'];
  komp.steg.forEach((s) => (s.tegn || []).forEach((t) => {
    const p = t.sti.map((q) => [q.x, q.y]);
    const farge = ruteFarge.includes(t.farge) || FARGE[t.farge] ? t.farge : 'hvit';
    strek(p, farge, 0.07, [0.45, 0.3], 0.85);
    let acc = 0;
    for (let i = 1; i < t.sti.length; i++) {
      acc += t.sti[i].s - t.sti[i - 1].s;
      if (acc > 3.2 && i < t.sti.length - 4) {
        acc = 0;
        pil([t.sti[i].x, t.sti[i].y], t.sti[i].h, farge, 0.28);
      }
    }
    const l = t.sti[t.sti.length - 1];
    if (t.sti.length > 3) pil([l.x, l.y], l.h, farge, 0.3);
  }));
  return { canvas: cv, x0, x1, y0, y1, labels };
}

/* ---------- Former for utstyr ---------- */

function utstyrFormer(G) {
  const u = {};
  u.cone = G.mesh(lathe([[0, 0], [0.0, 0.13], [0.018, 0.13], [0.024, 0.1], [0.27, 0.022], [0.285, 0.012], [0.29, 0]], 18));
  u.ball = G.mesh(ellipsoid(0.11, 0.11, 0.11, 18));
  u.box = G.mesh(box(1, 1, 1, 0.5));
  u.disc = G.mesh(lathe([[0, 0], [0, 0.23], [0.03, 0.23], [0.03, 0]], 28));
  u.dome = G.mesh(ellipsoid(0.07, 0.065, 0.07, 14, 0));
  u.post = G.mesh(lathe([[0, 0.05], [1, 0.05]], 10));
  u.ground = G.mesh({ P: [-200, 0, -200, 200, 0, -200, 200, 0, 200, -200, 0, 200], N: [0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], I: [0, 1, 2, 0, 2, 3] });
  return u;
}

/* Utstyr i scenen som tegnes hver ramme: [mesh, matrise, farge, skygge]. */
function utstyrDeler(spec, u, brett, idx) {
  const ut = [];
  const W = (x, y) => [x, -y];
  for (const c of spec.cones || []) {
    const [x, z] = W(c.p[0], c.p[1]);
    const s = c.size || 1;
    ut.push([u.cone, mul(T(x, 0, z), S(s, s, s)), c.c || 'oransje', true]);
  }
  for (const o of spec.objects || []) {
    if (o.onlyStep != null && o.onlyStep !== idx && !(Array.isArray(o.onlyStep) && o.onlyStep.includes(idx))) continue;
    if (Array.isArray(o.onlyStep) && !o.onlyStep.includes(idx)) continue;
    const [x, z] = W(o.p[0], o.p[1]);
    const R = mul(T(x, 0, z), RY(Math.PI - (o.h || 0) * D2R));
    if (o.type === 'wall') ut.push([u.box, mul(R, S(o.w || 3, o.hh || 2.2, o.d || 0.25)), 'vegg', true]);
    else if (o.type === 'sofa') {
      const w = o.w || 1.8, d = o.d || 0.85, c = o.color || 'benk';
      ut.push([u.box, mul(mul(R, T(0, 0.11, 0)), S(w, 0.31, d)), c, true]);
      ut.push([u.box, mul(mul(R, T(0, 0.42, -d / 2 + 0.09)), S(w, 0.4, 0.18)), c, true]);
      for (const [a, b] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) ut.push([u.box, mul(mul(R, T(a * (w / 2 - 0.06), 0, b * (d / 2 - 0.06))), S(0.06, 0.11, 0.06)), '#3A434C', true]);
    } else if (o.type === 'target') {
      ut.push([u.box, mul(mul(R, T(0, o.y || 0.1, 0)), S(o.w || 0.8, o.hh || 0.45, 0.02)), o.color || 'oransje', false]);
    } else if (o.type === 'box' || o.type === 'bench' || o.type === 'chair' || o.type === 'mat' || o.type === 'pad') {
      const dim = { bench: [1.2, 0.45, 0.35], chair: [0.45, 0.46, 0.45], mat: [0.65, 0.02, 1.9], pad: [0.5, 0.05, 0.35], box: [0.5, 0.5, 0.5] }[o.type];
      const d = [o.w || dim[0], o.hh || dim[1], o.d || dim[2]];
      ut.push([u.box, mul(mul(R, T(0, 0, o.dz || 0)), S(d[0], d[1], d[2])), o.color || (o.type === 'mat' ? 'matte' : o.type === 'pad' ? '#6D7F91' : 'benk'), true]);
      if (o.type === 'chair') ut.push([u.box, mul(mul(R, T(0, 0.46, -0.21)), S(0.45, 0.45, 0.04)), 'benk', true]);
    } else if (o.type === 'goal' || o.type === 'minigoal') {
      const w = o.w || (o.type === 'goal' ? 7.32 : 1.5), hh = o.hh || (o.type === 'goal' ? 2.44 : 0.8), r = o.type === 'goal' ? 0.06 : 0.035;
      const f = o.color || 'mal';
      ut.push([u.box, mul(mul(R, T(-w / 2, 0, 0)), S(r * 2, hh, r * 2)), f, true]);
      ut.push([u.box, mul(mul(R, T(w / 2, 0, 0)), S(r * 2, hh, r * 2)), f, true]);
      ut.push([u.box, mul(mul(R, T(0, hh - r, 0)), S(w + r * 2, r * 2, r * 2)), f, true]);
      const dyp = o.type === 'goal' ? 1.6 : 0.6;
      ut.push([u.box, mul(mul(R, T(-w / 2, 0, -dyp / 2)), S(r, r, dyp)), f, false]);
      ut.push([u.box, mul(mul(R, T(w / 2, 0, -dyp / 2)), S(r, r, dyp)), f, false]);
      ut.push([u.box, mul(mul(R, T(0, 0.001, -dyp)), S(w, r, r)), f, false]);
    } else if (o.type === 'board') {
      const [bx, bz] = brett ? brett : [0, 0];
      const M0 = mulN(T(x, 0, z), RY(Math.PI - (o.h || 0) * D2R), RX(bx * D2R), RZ(-bz * D2R));
      ut.push([u.dome, mul(M0, T(0, 0.04, 0)), '#5D4037', true]);
      ut.push([u.disc, mul(M0, T(0, 0.065, 0)), 'brett', true]);
    }
  }
  return ut;
}

/* ---------- Stemme ---------- */

const Stemme = {
  stemme: null,
  sjekket: false,
  norsk: null,
  finn() {
    if (!('speechSynthesis' in window)) { this.norsk = false; return; }
    const alle = window.speechSynthesis.getVoices() || [];
    if (!alle.length) return;
    this.sjekket = true;
    const no = alle.filter((v) => /^(nb|no|nn)([-_]|$)/i.test(v.lang) || /norw|norsk|bokm/i.test(v.name));
    const pref = ['Nora', 'Pernille', 'Finn', 'Google norsk', 'Iselin', 'Jon'];
    no.sort((a, b) => {
      const ia = pref.findIndex((p) => a.name.indexOf(p) >= 0), ib = pref.findIndex((p) => b.name.indexOf(p) >= 0);
      return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib) || (b.localService ? 1 : 0) - (a.localService ? 1 : 0);
    });
    this.stemme = no[0] || null;
    this.norsk = !!this.stemme;
  },
  init() {
    if (!('speechSynthesis' in window)) { this.norsk = false; return; }
    this.finn();
    window.speechSynthesis.onvoiceschanged = () => this.finn();
  },
  /* Gjør tekst lettere å lese høyt: «5 m» blir «5 meter» osv. */
  uttale(t) {
    return String(t)
      .replace(/(\d)\s?m\b/g, '$1 meter')
      .replace(/(\d)\s?cm\b/g, '$1 centimeter')
      .replace(/(\d)\s?min\b/g, '$1 minutter')
      .replace(/(\d)\s?sek\b/g, '$1 sekunder')
      .replace(/(\d)\s?[x×]\s?(\d)/g, '$1 ganger $2')
      .replace(/(\d)\s?[–-]\s?(\d)/g, '$1 til $2')
      .replace(/(\d)\s?%/g, '$1 prosent')
      .replace(/(\d)\s?°/g, '$1 grader')
      .replace(/\s[–-]\s/g, ', ')
      .replace(/«|»/g, '');
  },
  si(tekst, ferdig) {
    if (!('speechSynthesis' in window) || !tekst) { if (ferdig) ferdig(); return null; }
    const u = new SpeechSynthesisUtterance(this.uttale(tekst));
    u.lang = this.stemme ? this.stemme.lang : 'nb-NO';
    if (this.stemme) u.voice = this.stemme;
    u.rate = 1.0;
    let ok = false;
    const slutt = () => { if (!ok) { ok = true; if (ferdig) ferdig(); } };
    u.onend = slutt;
    u.onerror = slutt;
    const synth = window.speechSynthesis;
    if (synth.speaking || synth.pending) synth.cancel();
    synth.speak(u);
    return u;
  },
  stopp() { if ('speechSynthesis' in window) window.speechSynthesis.cancel(); },
  lasOpp() {
    if (!('speechSynthesis' in window)) return;
    const u = new SpeechSynthesisUtterance(' ');
    u.volume = 0;
    window.speechSynthesis.speak(u);
  }
};

/* ---------- Ikoner ---------- */

const IK = {
  spill: '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M8 5.5v13l10.5-6.5z" fill="currentColor"/></svg>',
  pause: '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z" fill="currentColor"/></svg>',
  forrige: '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M6 5h2v14H6zM19 5.5v13L9.5 12z" fill="currentColor"/></svg>',
  neste: '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M16 5h2v14h-2zM5 5.5v13L14.5 12z" fill="currentColor"/></svg>',
  lyd: '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9.5h3.5L12 6v12l-4.5-3.5H4z" fill="currentColor"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"/></svg>',
  uten: '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9.5h3.5L12 6v12l-4.5-3.5H4z" fill="currentColor"/><path d="M16 9.5l5 5M21 9.5l-5 5"/></svg>',
  lukk: '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  sakte: '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2M10 2.5h4"/></svg>',
  ovenfra: '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="4" width="16" height="16" rx="2.5"/><path d="M12 4v16M4 12h16"/></svg>',
  tredje: '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z"/><path d="M12 12l8-4.5M12 12v9M12 12L4 7.5"/></svg>',
  igjen: '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12a8 8 0 1 0 2.4-5.7"/><path d="M4 4.5v4h4"/></svg>'
};

function el(tag, cls, html) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html != null) e.innerHTML = html;
  return e;
}

/* ---------- Avspilleren ---------- */

function Avspiller(rot, spec, valg) {
  valg = valg || {};
  this.rot = rot;
  this.spec = spec;
  this.valg = valg;
  this.komp = kompiler(spec);
  this.idx = 0;
  this.t = 0;
  this.klokke = 0;
  this.spiller = false;
  this.ferdig = false;
  this.fart = 1;
  /* 3.0: innlest stemme (valg.lydfil) følger Spill/Pause; Stemme-knappen slår den av og på. Ingen autostart. */
  this.lydfil = valg.lydfil || null;
  this.lyd = this.lydfil ? true : valg.lyd !== false;
  this.snakker = false;
  this.brukerKamera = false;
  this.ovenfra = false;
  this.bygg();
}

Avspiller.prototype.bygg = function () {
  const r = this.rot;
  r.classList.add('d3d');
  r.innerHTML = '';
  const scene = el('div', 'd3d-scene');
  this.gl = el('canvas', 'd3d-gl');
  this.ov = el('canvas', 'd3d-ov');
  scene.appendChild(this.gl);
  scene.appendChild(this.ov);
  const topp = el('div', 'd3d-topp');
  this.tittelEl = el('div', 'd3d-tittel');
  this.tittelEl.textContent = this.spec.title || '';
  topp.appendChild(this.tittelEl);
  if (this.valg.lukk) {
    const b = el('button', 'd3d-lukk', IK.lukk);
    b.type = 'button';
    b.setAttribute('aria-label', 'Lukk');
    b.addEventListener('click', () => this.valg.lukk());
    topp.appendChild(b);
  }
  scene.appendChild(topp);
  /* Fremdrift: ett felt per steg, som historier på mobilen */
  this.fremEl = el('div', 'd3d-fremdrift');
  this.fremEl.setAttribute('aria-hidden', 'true');
  this.fremDeler = this.komp.steg.map(() => {
    const s = el('span');
    const i = el('i');
    s.appendChild(i);
    this.fremEl.appendChild(s);
    return i;
  });
  scene.appendChild(this.fremEl);
  this.startEl = el('button', 'd3d-start', IK.spill + '<span>Spill av</span>');
  this.startEl.type = 'button';
  this.startEl.addEventListener('click', () => { Stemme.lasOpp(); this.spill(); });
  scene.appendChild(this.startEl);
  r.appendChild(scene);
  const panel = el('div', 'd3d-panel');
  this.tekstEl = el('div', 'd3d-tekst');
  this.tekstEl.setAttribute('aria-live', 'polite');
  panel.appendChild(this.tekstEl);
  const kontroll = el('div', 'd3d-kontroll');
  const transport = el('div', 'd3d-transport');
  const valg = el('div', 'd3d-valg');
  const knapp = (rad, k, html, tekst) => {
    const b = el('button', 'd3d-k d3d-k-' + k, html);
    b.type = 'button';
    b.setAttribute('aria-label', tekst);
    b.addEventListener('click', () => this.knapp(k));
    rad.appendChild(b);
    return b;
  };
  knapp(transport, 'forrige', IK.forrige, 'Forrige steg');
  this.spillKnapp = knapp(transport, 'spill', IK.spill, 'Spill av');
  knapp(transport, 'neste', IK.neste, 'Neste steg');
  this.lydKnapp = knapp(valg, 'lyd', IK.lyd + '<span>Stemme</span>', 'Stemme av eller på');
  this.fartKnapp = knapp(valg, 'fart', IK.sakte + '<span>Sakte</span>', 'Sakte film');
  this.kamKnapp = knapp(valg, 'kamera', IK.ovenfra + '<span>Ovenfra</span>', 'Bytt kamera');
  kontroll.appendChild(transport);
  kontroll.appendChild(valg);
  panel.appendChild(kontroll);
  this.stegEl = el('ol', 'd3d-steg');
  this.komp.steg.forEach((s, i) => {
    const li = el('li');
    const b = el('button');
    b.type = 'button';
    b.textContent = s.text;
    b.addEventListener('click', () => { Stemme.lasOpp(); this.hopp(i, true); });
    li.appendChild(b);
    this.stegEl.appendChild(li);
  });
  panel.appendChild(this.stegEl);
  this.merkEl = el('p', 'd3d-merk');
  panel.appendChild(this.merkEl);
  r.appendChild(panel);
  this.oppdaterLydKnapp();
  try {
    this.G = lagGL(this.gl);
  } catch (e) {
    this.G = null;
  }
  if (!this.G) {
    scene.classList.add('d3d-feil');
    this.tekstEl.textContent = 'Denne enheten kan ikke vise 3D. Følg stegene under.';
    return;
  }
  this.fig = figurFormer(this.G);
  this.u = utstyrFormer(this.G);
  this.bakke = lagBakke(this.spec, this.komp);
  this.lys = lysFor(this.spec, this.bakke);
  /* Ligger det en matte eller pute på bakken, legges skyggene oppå den */
  this.skyggeH = (this.spec.objects || []).some((o) => o.type === 'mat') ? 0.026 : 0.012;
  const gl = this.G.gl;
  this.tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, this.tex);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, this.bakke.canvas);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  const ext = gl.getExtension('EXT_texture_filter_anisotropic') || gl.getExtension('WEBKIT_EXT_texture_filter_anisotropic');
  if (ext) gl.texParameterf(gl.TEXTURE_2D, ext.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, gl.getParameter(ext.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
  this.kam = this.malKamera(0);
  this.kamNaa = Object.assign({}, this.kam);
  this.kamSnapp = true;
  this.styring();
  this.visSteg(0, false);
  this.t = 0;
  this.siste = performance.now();
  const loop = (now) => {
    if (this.stoppet) return;
    const dt = Math.min(0.1, Math.max(0, (now - this.siste) / 1000));
    this.siste = now;
    this.dt = dt;
    this.tikk(dt);
    this.tegn();
    this.raf = requestAnimationFrame(loop);
  };
  this.raf = requestAnimationFrame(loop);
  if (this.valg.auto) this.spill();
};

Avspiller.prototype.oppdaterLydKnapp = function () {
  this.lydKnapp.innerHTML = (this.lyd ? IK.lyd : IK.uten) + '<span>' + (this.lyd ? 'Stemme' : 'Uten lyd') + '</span>';
  this.lydKnapp.setAttribute('aria-pressed', String(this.lyd));
  if (Stemme.norsk === false && this.lyd && !this.lydfil) this.merkEl.textContent = 'Fant ingen norsk stemme på enheten. Teksten står på skjermen.';
  else this.merkEl.textContent = '';
};

Avspiller.prototype.knapp = function (k) {
  Stemme.lasOpp();
  if (k === 'spill') { if (this.spiller) this.pause(); else this.spill(); }
  else if (k === 'forrige') this.hopp(Math.max(0, this.idx - (this.t < 1 ? 1 : 0)), true);
  else if (k === 'neste') this.hopp(Math.min(this.komp.steg.length - 1, this.idx + 1), true);
  else if (k === 'lyd') {
    this.lyd = !this.lyd;
    if (this.lydfil) { if (this.lyd && this.spiller) this.lydfil.spill(); else this.lydfil.pause(); }
    if (!this.lyd) { Stemme.stopp(); this.snakker = false; }
    this.oppdaterLydKnapp();
  } else if (k === 'fart') {
    this.fart = this.fart === 1 ? 0.4 : 1;
    this.fartKnapp.innerHTML = IK.sakte + '<span>' + (this.fart === 1 ? 'Sakte' : 'Normal fart') + '</span>';
    this.fartKnapp.setAttribute('aria-pressed', String(this.fart !== 1));
  } else if (k === 'kamera') {
    this.ovenfra = !this.ovenfra;
    this.brukerKamera = false;
    this.kamKnapp.innerHTML = (this.ovenfra ? IK.tredje : IK.ovenfra) + '<span>' + (this.ovenfra ? '3D' : 'Ovenfra') + '</span>';
    this.kam = this.malKamera(this.idx);
  }
};

Avspiller.prototype.spill = function () {
  if (this.ferdig) { this.ferdig = false; this.hopp(0, true); }
  this.spiller = true;
  this.startEl.hidden = true;
  this.spillKnapp.innerHTML = IK.pause;
  this.spillKnapp.setAttribute('aria-label', 'Pause');
  if (!this.snakket) this.siTekst();
  if (this.lydfil && this.lyd) this.lydfil.spill();
};

Avspiller.prototype.pause = function () {
  this.spiller = false;
  this.spillKnapp.innerHTML = IK.spill;
  this.spillKnapp.setAttribute('aria-label', 'Spill av');
  Stemme.stopp();
  if (this.lydfil) this.lydfil.pause();
  this.snakker = false;
};

Avspiller.prototype.siTekst = function () {
  const s = this.komp.steg[this.idx];
  this.snakket = true;
  this.lesetid = 1.2 + s.text.split(/\s+/).length * 0.3;
  if (this.lyd && s.say && !this.lydfil) {
    this.snakker = true;
    const id = (this.taleId = (this.taleId || 0) + 1);
    const ord = s.say.split(/\s+/).length;
    this.taleFrist = this.klokke + 4 + ord * 0.75;
    Stemme.si(s.say, () => { if (this.taleId === id) this.snakker = false; });
  } else {
    this.snakker = false;
  }
};

Avspiller.prototype.visSteg = function (i) {
  /* Hopper figurene, glir de over i den nye stillingen (eller scenen tones inn på nytt) */
  if (this.sisteFr) this.overgang = { fra: this.sisteFr, baller: this.sisteBaller, tid: 0, ny: true };
  this.idx = i;
  const s = this.komp.steg[i];
  this.tekstEl.innerHTML = '<span class="d3d-nr">' + (i + 1) + '/' + this.komp.steg.length + '</span>' + escTekst(s.text);
  [...this.stegEl.children].forEach((li, j) => li.classList.toggle('naa', j === i));
  if (!this.brukerKamera) this.kam = this.malKamera(i);
};

Avspiller.prototype.oppdaterFremdrift = function () {
  const s = this.komp.steg[this.idx];
  const u = clamp(this.t / Math.max(s.dur, 0.01), 0, 1);
  this.fremDeler.forEach((i, j) => {
    const v = j < this.idx ? 1 : j > this.idx ? 0 : Math.round(u * 500) / 500;
    if (i.verdi !== v) {
      i.verdi = v;
      i.style.transform = 'scaleX(' + v + ')';
    }
  });
};

Avspiller.prototype.hopp = function (i, spill) {
  Stemme.stopp();
  this.snakker = false;
  this.snakket = false;
  this.ferdig = false;
  this.t = 0;
  this.klokke = 0;
  this.visSteg(i);
  if (spill && !this.spiller) this.spill();
  else if (this.spiller) this.siTekst();
};

Avspiller.prototype.tikk = function (dt) {
  if (!this.spiller) return;
  const s = this.komp.steg[this.idx];
  this.klokke += dt;
  this.t += dt * this.fart;
  if (this.snakker && this.klokke > this.taleFrist) this.snakker = false;
  const lest = this.lyd && s.say && !this.lydfil ? !this.snakker && this.klokke >= this.lesetid * 0.6 : this.klokke >= this.lesetid / Math.max(this.fart, 0.6);
  if (this.t >= s.dur) {
    if (lest && this.klokke > 0.4) {
      if (this.idx < this.komp.steg.length - 1) {
        this.hoppNeste();
      } else {
        this.t = s.dur;
        this.ferdigSpilt();
      }
    } else if (s.loop) {
      this.t = this.t % s.dur;
    } else {
      this.t = s.dur;
    }
  }
};

Avspiller.prototype.hoppNeste = function () {
  this.t = 0;
  this.klokke = 0;
  this.snakket = false;
  this.visSteg(this.idx + 1);
  this.siTekst();
};

Avspiller.prototype.ferdigSpilt = function () {
  this.spiller = false;
  if (this.lydfil) { this.lydfil.pause(); this.lydfil.hopp(0); }
  this.ferdig = true;
  this.spillKnapp.innerHTML = IK.igjen;
  this.spillKnapp.setAttribute('aria-label', 'Spill igjen');
  this.startEl.innerHTML = IK.igjen + '<span>Spill igjen</span>';
  this.startEl.hidden = false;
};

/* ---------- Kamera ---------- */

Avspiller.prototype.malKamera = function (i) {
  const b = this.bakke;
  const s = this.komp.steg[i] || {};
  const base = Object.assign({}, this.spec.cam || {});
  const c = Object.assign({}, base, s.cam || {});
  const cx = (b.x0 + b.x1) / 2, cy = (b.y0 + b.y1) / 2;
  const span = Math.max(b.x1 - b.x0 - 4, (b.y1 - b.y0 - 4) * 1.3, 5);
  const k = {
    t: c.t ? [c.t[0], c.t.length > 2 ? c.t[1] : 0.6, c.t[c.t.length - 1]] : [cx, 0.6, cy],
    d: c.d || span * 0.85 + 3,
    az: c.az != null ? c.az : 0,
    el: c.el != null ? c.el : 30,
    follow: c.follow || null
  };
  if (this.ovenfra) {
    k.t = [cx, 0, cy];
    k.el = 89;
    k.az = 0;
    const asp = this.gl.clientWidth / Math.max(1, this.gl.clientHeight);
    k.d = Math.max((b.x1 - b.x0 - 2) / asp, b.y1 - b.y0 - 2) * 1.05 + 1;
    k.follow = null;
  }
  return k;
};

Avspiller.prototype.styring = function () {
  const c = this.ov;
  const pek = new Map();
  let start = null;
  const ned = (e) => {
    pek.set(e.pointerId, [e.clientX, e.clientY]);
    c.setPointerCapture && c.setPointerCapture(e.pointerId);
    start = { kam: Object.assign({}, this.kamNaa), p: [...pek.values()].map((p) => p.slice()) };
  };
  const flytt = (e) => {
    if (!pek.has(e.pointerId) || !start) return;
    pek.set(e.pointerId, [e.clientX, e.clientY]);
    const p = [...pek.values()];
    this.brukerKamera = true;
    this.kamV = null;
    if (p.length === 1 && start.p.length === 1) {
      const dx = p[0][0] - start.p[0][0], dy = p[0][1] - start.p[0][1];
      this.kam = Object.assign({}, this.kamNaa, {
        az: start.kam.az - dx * 0.35,
        el: clamp(start.kam.el + dy * 0.3, 6, 89),
        follow: start.kam.follow
      });
      this.kamNaa.az = this.kam.az; this.kamNaa.el = this.kam.el;
    } else if (p.length >= 2 && start.p.length >= 2) {
      const d0 = Math.hypot(start.p[0][0] - start.p[1][0], start.p[0][1] - start.p[1][1]);
      const d1 = Math.hypot(p[0][0] - p[1][0], p[0][1] - p[1][1]);
      this.kam = Object.assign({}, this.kamNaa, { d: clamp((start.kam.d * d0) / Math.max(d1, 1), 2.5, 120) });
      this.kamNaa.d = this.kam.d;
    }
  };
  const opp = (e) => {
    pek.delete(e.pointerId);
    start = pek.size ? { kam: Object.assign({}, this.kamNaa), p: [...pek.values()].map((p) => p.slice()) } : null;
  };
  c.addEventListener('pointerdown', ned);
  c.addEventListener('pointermove', flytt);
  c.addEventListener('pointerup', opp);
  c.addEventListener('pointercancel', opp);
  c.addEventListener('wheel', (e) => {
    e.preventDefault();
    this.brukerKamera = true;
    this.kamV = null;
    this.kam = Object.assign({}, this.kamNaa, { d: clamp(this.kamNaa.d * Math.exp(e.deltaY * 0.0012), 2.5, 120) });
    this.kamNaa.d = this.kam.d;
  }, { passive: false });
  c.addEventListener('dblclick', () => { this.brukerKamera = false; this.kam = this.malKamera(this.idx); });
};

/* ---------- Tegning ---------- */

Avspiller.prototype.tegn = function () {
  const G = this.G;
  if (!G) return;
  const gl = G.gl;
  const cv = this.gl;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const W = Math.max(1, Math.round(cv.clientWidth * dpr)), H = Math.max(1, Math.round(cv.clientHeight * dpr));
  if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; this.ov.width = W; this.ov.height = H; }
  const dt = this.dt || 1 / 60;
  const step = this.komp.steg[this.idx];
  const t = this.t;
  const lys = this.lys;
  /* Figurer og ball */
  const figurer = [];
  let brett = null;
  for (const id in this.komp.aktorer) {
    if (step.skjult && step.skjult.includes(id)) continue;
    const akt = this.komp.aktorer[id];
    const fr = aktorVed(step, akt, t);
    if (fr.board) brett = fr.board;
    figurer.push({ akt, fr });
  }
  const ballPos = {};
  for (const id in this.komp.baller) ballPos[id] = ballVed(step, id, t);
  /* Overgang mellom steg: små flytt glir, store flytt tones inn */
  const ov = this.overgang;
  if (ov) {
    if (ov.ny) {
      ov.ny = false;
      let maks = 0, endret = false;
      for (const f of figurer) {
        const a = ov.fra[f.akt.id];
        if (!a) { endret = true; continue; }
        maks = Math.max(maks, Math.hypot(f.fr.x - a.x, f.fr.y - a.y));
      }
      for (const id in ov.fra) if (!figurer.some((f) => f.akt.id === id)) endret = true;
      ov.tone = endret || maks > 2.5;
      if (ov.tone) this.toning = 0;
    }
    ov.tid += dt;
    const u = EASE.io(clamp(ov.tid / 0.42, 0, 1));
    if (!ov.tone && u < 1) {
      for (const f of figurer) {
        const a = ov.fra[f.akt.id], fr = f.fr;
        if (!a) continue;
        f.fr = Object.assign({}, fr, {
          x: lerp(a.x, fr.x, u), y: lerp(a.y, fr.y, u), h: a.h + vinkelDiff(a.h, fr.h) * u,
          floor: lerp(a.floor || 0, fr.floor || 0, u), pose: blandFull(a.pose, fr.pose, u)
        });
      }
      for (const id in ballPos) {
        const a = ov.baller && ov.baller[id], b = ballPos[id];
        if (a && Math.hypot(a[0] - b[0], a[2] - b[2]) < 2.5) ballPos[id] = [lerp(a[0], b[0], u), lerp(a[1], b[1], u), lerp(a[2], b[2], u)];
      }
    }
    if (u >= 1) this.overgang = null;
  }
  this.sisteFr = {};
  for (const f of figurer) {
    this.sisteFr[f.akt.id] = f.fr;
    f.bygd = byggFigur({ x: f.fr.x, z: -f.fr.y, yaw: Math.PI - f.fr.h, floor: f.fr.floor || 0 }, f.fr.pose, this.fig);
  }
  this.sisteBaller = ballPos;
  const baller = Object.keys(ballPos).map((id) => ballPos[id]);
  /* Ballen ruller: snurr etter hvor langt den har flyttet seg, litt bakspinn i lufta */
  const rot = this.ballRot || (this.ballRot = {});
  for (const id in ballPos) {
    const p = ballPos[id], r = rot[id];
    if (!r) { rot[id] = { q: [0, 0, 0, 1], p: p.slice() }; continue; }
    const dx = p[0] - r.p[0], dz = -(p[2] - r.p[2]), dist = Math.hypot(dx, dz);
    if (dist > 1e-4 && dist < 1.2) {
      const ang = (dist / 0.11) * (p[1] > 0.2 ? -0.45 : 1) / 2, sn = Math.sin(ang) / dist;
      const q = qMul([dz * sn, 0, -dx * sn, Math.cos(ang)], r.q), l = Math.hypot(q[0], q[1], q[2], q[3]);
      r.q = [q[0] / l, q[1] / l, q[2] / l, q[3] / l];
    }
    r.p = p.slice();
  }
  /* Kamera: myk fjær mot målet, raskere når det følger en løper */
  const k = this.kam;
  let tgt = k.t;
  if (k.follow) {
    const f = figurer.find((x) => x.akt.id === k.follow);
    if (f) tgt = [f.fr.x, 0.9, f.fr.y];
  }
  const kn = this.kamNaa;
  if (this.kamSnapp || !kn.t) {
    kn.t = tgt.slice(); kn.d = k.d; kn.az = k.az; kn.el = k.el;
    this.kamV = null;
    this.kamSnapp = false;
  } else {
    const v = this.kamV || (this.kamV = { t: [0, 0, 0], d: 0, az: 0, el: 0 });
    const tt = k.follow ? 0.3 : 0.5, tr = 0.6;
    kn.t = kn.t.slice();
    for (let i = 0; i < 3; i++) { const r = demp(kn.t[i], tgt[i], v.t[i], tt, dt); kn.t[i] = r[0]; v.t[i] = r[1]; }
    let r = demp(kn.d, k.d, v.d, tr, dt); kn.d = r[0]; v.d = r[1];
    r = demp(kn.az, kn.az + vinkelDiff(kn.az * D2R, k.az * D2R) / D2R, v.az, tr, dt); kn.az = r[0]; v.az = r[1];
    r = demp(kn.el, k.el, v.el, tr, dt); kn.el = r[0]; v.el = r[1];
  }
  const el2 = kn.el * D2R, az = kn.az * D2R;
  const tw = [kn.t[0], kn.t[1], -kn.t[2]];
  const eye = [tw[0] - Math.sin(az) * Math.cos(el2) * kn.d, tw[1] + Math.sin(el2) * kn.d, tw[2] + Math.cos(az) * Math.cos(el2) * kn.d];
  const up = kn.el > 80 ? [Math.sin(az), 0, -Math.cos(az)] : [0, 1, 0];
  const V = lookAt(eye, tw, up);
  const fovy = Math.max(40 * D2R, 2 * Math.atan(Math.tan(23.75 * D2R) / (W / H)));
  this.fovy = fovy;
  const Pm = persp(fovy, W / H, 0.1, 400);
  const VP = mul(Pm, V);
  this.VP = VP;
  const fogR = [Math.max(28, kn.d * 2.4), Math.max(115, kn.d * 6.5)];
  /* GL */
  gl.viewport(0, 0, W, H);
  gl.clearColor(lys.hor[0], lys.hor[1], lys.hor[2], 1);
  gl.clearStencil(0);
  gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT | gl.STENCIL_BUFFER_BIT);
  gl.disable(gl.CULL_FACE);
  /* Himmelen */
  gl.disable(gl.DEPTH_TEST);
  gl.depthMask(false);
  const sp = G.sky;
  gl.useProgram(sp.p);
  const fw = norm3([tw[0] - eye[0], tw[1] - eye[1], tw[2] - eye[2]]);
  const rt = norm3(cross(fw, up));
  const uv = cross(rt, fw);
  const ty = Math.tan(fovy / 2), tx = ty * (W / H);
  gl.uniform3fv(sp.u.uF, fw);
  gl.uniform3f(sp.u.uR, rt[0] * tx, rt[1] * tx, rt[2] * tx);
  gl.uniform3f(sp.u.uU, uv[0] * ty, uv[1] * ty, uv[2] * ty);
  gl.uniform3fv(sp.u.uZen, lys.zen);
  gl.uniform3fv(sp.u.uHor, lys.hor);
  gl.uniform3fv(sp.u.uGlow, lys.glow);
  const lamper = new Float32Array(16);
  lys.lamper.forEach((l, i) => {
    const d = norm3([l.p[0] - eye[0], l.p[1] - eye[1], l.p[2] - eye[2]]);
    lamper.set([d[0], d[1], d[2], 1], i * 4);
  });
  gl.uniform4fv(sp.u.uLamp, lamper);
  this.tegnMesh(sp, G.skjerm);
  gl.enable(gl.DEPTH_TEST);
  gl.depthMask(true);
  /* Bakken, med kontaktskygger under føtter, hofter og ball */
  const blob = new Float32Array(48);
  let nb = 0;
  const flekk = (x, z, r, s) => { if (nb < 12 && s > 0.01) { blob.set([x, z, r, s], nb * 4); nb++; } };
  for (const f of figurer) {
    const pk = f.bygd.pkt, gulv = f.fr.floor || 0;
    const ph = pk.pelvis[1] - gulv;
    flekk(pk.pelvis[0], pk.pelvis[2], 0.4 + ph * 0.25, 0.4 * clamp(1.25 - ph * 0.65, 0.2, 1));
    for (const s of ['l', 'r']) {
      const q = pk[s + 'Foot'];
      flekk(q[0], q[2], 0.17, 0.5 * clamp(1 - (q[1] - gulv) / 0.3, 0, 1));
    }
    for (const s of ['l', 'r']) {
      const q = pk[s + 'Hand'];
      flekk(q[0], q[2], 0.12, 0.4 * clamp(1 - (q[1] - gulv) / 0.2, 0, 1));
    }
  }
  for (const p of baller) flekk(p[0], -p[2], 0.13 + p[1] * 0.2, 0.55 * clamp(1 - (p[1] - 0.11) / 0.9, 0, 1));
  const gp = G.ground;
  gl.useProgram(gp.p);
  gl.uniformMatrix4fv(gp.u.uVP, false, VP);
  gl.uniform3fv(gp.u.uE, eye);
  gl.uniform3fv(gp.u.uFog, lys.hor);
  gl.uniform2fv(gp.u.uFR, fogR);
  gl.uniform1f(gp.u.uIndoor, this.spec.indoor ? 1 : 0);
  gl.uniform3fv(gp.u.uKey, lys.key);
  gl.uniform3fv(gp.u.uSky, lys.sky);
  gl.uniform3fv(gp.u.uL, lys.L);
  gl.uniform4fv(gp.u.uPool, lys.pool);
  gl.uniform4fv(gp.u.uBlob, blob);
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, this.tex);
  gl.uniform1i(gp.u.uD, 0);
  const b = this.bakke;
  gl.uniform4f(gp.u.uDB, b.x0, -b.y1, b.x1, -b.y0);
  gl.uniform1f(gp.u.uHD, 1);
  this.tegnMesh(gp, this.u.ground);
  /* Alt som kaster skygge: [form, matrise, farge, skygge, figur] */
  const deler = [];
  for (const f of figurer) {
    const farge = f.akt.farge;
    for (const [navn, m] of f.bygd.deler) deler.push([this.fig[navn], m, farge, true, true]);
  }
  for (const d of utstyrDeler(this.spec, this.u, brett, this.idx)) deler.push(d);
  for (const id in ballPos) {
    const p = ballPos[id];
    deler.push([this.u.ball, mul(T(p[0], p[1], -p[2]), qMat(rot[id].q)), 'ball', true, false, true]);
  }
  const lp = G.lit;
  gl.useProgram(lp.p);
  gl.uniformMatrix4fv(lp.u.uVP, false, VP);
  gl.uniform3fv(lp.u.uL, lys.L);
  gl.uniform3fv(lp.u.uL2, lys.L2);
  gl.uniform3fv(lp.u.uE, eye);
  gl.uniform3fv(lp.u.uFog, lys.hor);
  gl.uniform2fv(lp.u.uFR, fogR);
  gl.uniform3fv(lp.u.uKey, lys.key);
  gl.uniform3fv(lp.u.uFill, lys.fill);
  gl.uniform3fv(lp.u.uSky, lys.sky);
  gl.uniform3fv(lp.u.uBounce, lys.bounce);
  gl.uniform3fv(lp.u.uRim, lys.rim);
  gl.uniform4fv(lp.u.uPool, lys.pool);
  gl.uniform1f(lp.u.uEmit, 0);
  /* Myke skygger: flere lag med litt ulik lysretning, hvert lag bare én gang per piksel (stencil) */
  gl.uniform1f(lp.u.uShadow, 1);
  gl.uniform3fv(lp.u.uC, lys.skygge);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
  gl.enable(gl.STENCIL_TEST);
  gl.stencilFunc(gl.EQUAL, 0, 0xff);
  gl.stencilOp(gl.KEEP, gl.KEEP, gl.INCR);
  gl.depthMask(false);
  for (const [L, a] of lys.pass) {
    gl.clear(gl.STENCIL_BUFFER_BIT);
    gl.uniformMatrix4fv(lp.u.uS, false, skyggeMatrise(L, this.skyggeH));
    gl.uniform1f(lp.u.uA, a);
    for (const d of deler) if (d[3]) { gl.uniformMatrix4fv(lp.u.uM, false, d[1]); this.tegnMesh(lp, d[0]); }
  }
  gl.depthMask(true);
  gl.disable(gl.STENCIL_TEST);
  gl.disable(gl.BLEND);
  gl.uniformMatrix4fv(lp.u.uS, false, M4());
  gl.uniform1f(lp.u.uShadow, 0);
  gl.uniform1f(lp.u.uA, 1);
  for (const d of deler) {
    gl.uniform3fv(lp.u.uC, rgb(d[2]));
    gl.uniform1f(lp.u.uAO, d[4] ? 1 : 0);
    gl.uniform1f(lp.u.uBall, d[5] ? 1 : 0);
    gl.uniformMatrix4fv(lp.u.uM, false, d[1]);
    this.tegnMesh(lp, d[0]);
  }
  gl.uniform1f(lp.u.uBall, 0);
  /* Lysmastene langt ute, og lampene som lyser */
  gl.uniform1f(lp.u.uAO, 0);
  for (const [m, farge] of lys.master) {
    gl.uniform3fv(lp.u.uC, rgb(farge));
    gl.uniformMatrix4fv(lp.u.uM, false, m);
    this.tegnMesh(lp, this.u.box);
  }
  gl.uniform1f(lp.u.uEmit, 1);
  gl.uniform3f(lp.u.uC, 1, 0.97, 0.9);
  for (const l of lys.lamper) {
    gl.uniformMatrix4fv(lp.u.uM, false, l.m);
    this.tegnMesh(lp, this.u.box);
  }
  gl.uniform1f(lp.u.uEmit, 0);
  this.oppdaterFremdrift();
  this.tegnOverlegg(W, H, dpr, step, t, figurer, dt);
};

Avspiller.prototype.tegnMesh = function (pr, m) {
  const gl = this.G.gl;
  gl.bindBuffer(gl.ARRAY_BUFFER, m.pb);
  gl.enableVertexAttribArray(pr.aP);
  gl.vertexAttribPointer(pr.aP, 3, gl.FLOAT, false, 0, 0);
  if (pr.aN >= 0) {
    gl.bindBuffer(gl.ARRAY_BUFFER, m.nb);
    gl.enableVertexAttribArray(pr.aN);
    gl.vertexAttribPointer(pr.aN, 3, gl.FLOAT, false, 0, 0);
  }
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, m.ib);
  gl.drawElements(gl.TRIANGLES, m.n, gl.UNSIGNED_SHORT, 0);
};

Avspiller.prototype.proj = function (p, W, H) {
  const m = this.VP;
  const x = p[0], y = p[1], z = -p[2];
  const cx = m[0] * x + m[4] * y + m[8] * z + m[12];
  const cy = m[1] * x + m[5] * y + m[9] * z + m[13];
  const cw = m[3] * x + m[7] * y + m[11] * z + m[15];
  if (cw <= 0.05) return null;
  return [((cx / cw) * 0.5 + 0.5) * W, (1 - ((cy / cw) * 0.5 + 0.5)) * H, cw];
};

/* Merkelapper i scenen. Mørkt glass som resten av appen; fargerop beholder fargen sin. */
const MERK = { mork: 'rgba(6, 14, 26, 0.86)', kant: 'rgba(124, 196, 255, 0.36)', lys: '#A6D6FF', tekst: '#EAF2FB', is: '#7CC4FF', natt: '#04101C' };
const FONT_TEKST = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
const FONT_TALL = '"Barlow Condensed", "Arial Narrow", system-ui, sans-serif';

function rundRekt(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.lineTo(x + w - r, y);
  g.arcTo(x + w, y, x + w, y + r, r);
  g.lineTo(x + w, y + h - r);
  g.arcTo(x + w, y + h, x + w - r, y + h, r);
  g.lineTo(x + r, y + h);
  g.arcTo(x, y + h, x, y + h - r, r);
  g.lineTo(x, y + r);
  g.arcTo(x, y, x + r, y, r);
  g.closePath();
}

function pille(g, x, y, tekst, bg, fg, dpr, stor, kant) {
  const fs = (stor ? 20 : 12.5) * dpr;
  const t = stor ? String(tekst).toUpperCase() : String(tekst);
  g.font = stor ? '700 ' + fs + 'px ' + FONT_TALL : '600 ' + fs + 'px ' + FONT_TEKST;
  const w = g.measureText(t).width + (stor ? 24 : 14) * dpr, h = fs + (stor ? 12 : 9) * dpr;
  rundRekt(g, x - w / 2, y - h / 2, w, h, h / 2);
  g.fillStyle = bg;
  g.fill();
  if (kant) {
    g.strokeStyle = kant;
    g.lineWidth = dpr;
    g.stroke();
  }
  g.fillStyle = fg;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(t, x, y + (stor ? 1.2 : 0.5) * dpr);
}

/* Fargepille: lys tekst på mørke farger, mørk tekst på lyse. */
function fargePille(g, x, y, tekst, farge, dpr, stor) {
  const lysFarge = farge === 'gul' || farge === 'hvit' || farge === 'oransje';
  pille(g, x, y, tekst, farge ? css(farge) : '#F4F9FF', !farge || lysFarge ? MERK.natt : '#FFFFFF', dpr, stor, farge === 'svart' ? 'rgba(255, 255, 255, 0.45)' : null);
}

/* Tall som på en resultattavle: liten etikett, stort tall og en enhet. */
function tavleTall(g, x, y, etikett, tall, enhet, dpr, hoyre) {
  const fStor = 40 * dpr, fLiten = 17 * dpr, fEtikett = 12 * dpr, pad = 13 * dpr;
  g.font = '700 ' + fStor + 'px ' + FONT_TALL;
  const wt = g.measureText(tall).width;
  g.font = '700 ' + fLiten + 'px ' + FONT_TALL;
  const we = enhet ? g.measureText(enhet).width + 5 * dpr : 0;
  g.font = '700 ' + fEtikett + 'px ' + FONT_TALL;
  const wl = g.measureText(etikett).width;
  const w = Math.max(wt + we, wl) + pad * 2, h = fStor + fEtikett + 18 * dpr;
  const x0 = hoyre ? x - w : x, y0 = y - h;
  rundRekt(g, x0, y0, w, h, 14 * dpr);
  g.fillStyle = MERK.mork;
  g.fill();
  g.strokeStyle = MERK.kant;
  g.lineWidth = dpr;
  g.stroke();
  g.textAlign = 'left';
  g.textBaseline = 'alphabetic';
  g.fillStyle = MERK.is;
  g.font = '700 ' + fEtikett + 'px ' + FONT_TALL;
  g.fillText(etikett, x0 + pad, y0 + 9 * dpr + fEtikett * 0.8);
  g.fillStyle = MERK.tekst;
  g.font = '700 ' + fStor + 'px ' + FONT_TALL;
  g.fillText(tall, x0 + pad, y0 + h - 10 * dpr);
  if (enhet) {
    g.fillStyle = '#7890A8';
    g.font = '700 ' + fLiten + 'px ' + FONT_TALL;
    g.fillText(enhet, x0 + pad + wt + 5 * dpr, y0 + h - 10 * dpr);
  }
}

Avspiller.prototype.tegnOverlegg = function (W, H, dpr, step, t, figurer, dt) {
  const g = this.ov.getContext('2d');
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.clearRect(0, 0, W, H);
  /* Når scenen hopper (nytt steg eller spill igjen), tones den inn fra mørkt */
  if (this.toning != null) {
    this.toning += dt || 0;
    const a = 1 - EASE.out(clamp(this.toning / 0.38, 0, 1));
    if (a <= 0) this.toning = null;
    else {
      g.fillStyle = 'rgba(3, 8, 15, ' + (a * 0.94).toFixed(3) + ')';
      g.fillRect(0, 0, W, H);
    }
  }
  /* Spor etter ballen i pasninger og skudd, som på TV: en smal kile som blekner bakover */
  for (const id in this.komp.baller) {
    const a = ballVed(step, id, t), b = ballVed(step, id, Math.max(0, t - 0.05));
    const fart = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) / 0.05;
    if (fart < 5) continue;
    const pts = [];
    for (let k = 0; k <= 14; k++) {
      const q = this.proj(ballVed(step, id, Math.max(0, t - k * 0.022)), W, H);
      if (!q) break;
      pts.push(q);
    }
    if (pts.length < 3) continue;
    const n = pts.length - 1, venstre = [], hoyre = [];
    pts.forEach((q, i) => {
      const f = pts[Math.max(0, i - 1)], e = pts[Math.min(n, i + 1)];
      let tx = e[0] - f[0], ty = e[1] - f[1];
      const l = Math.hypot(tx, ty) || 1;
      tx /= l; ty /= l;
      const w = (2.8 - 2.5 * (i / n)) * dpr;
      venstre.push([q[0] - ty * w, q[1] + tx * w]);
      hoyre.push([q[0] + ty * w, q[1] - tx * w]);
    });
    const styrke = 0.55 * clamp((fart - 5) / 4, 0, 1);
    const grad = g.createLinearGradient(pts[0][0], pts[0][1], pts[n][0], pts[n][1]);
    grad.addColorStop(0, 'rgba(234, 242, 251, ' + styrke.toFixed(3) + ')');
    grad.addColorStop(1, 'rgba(234, 242, 251, 0)');
    g.fillStyle = grad;
    g.beginPath();
    venstre.forEach((q, i) => (i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1])));
    for (let i = hoyre.length - 1; i >= 0; i--) g.lineTo(hoyre[i][0], hoyre[i][1]);
    g.closePath();
    g.fill();
  }
  for (const l of this.bakke.labels) {
    const p = this.proj([l.p[0], l.p[1], l.p[2]], W, H);
    if (!p) continue;
    if (l.kind === 'dim') pille(g, p[0], p[1], l.text, MERK.mork, MERK.lys, dpr, false, MERK.kant);
    else if (l.kind === 'farge') fargePille(g, p[0], p[1] - 14 * dpr, l.text, l.color, dpr);
    else pille(g, p[0], p[1], l.text, MERK.mork, MERK.tekst, dpr, false, MERK.kant);
  }
  for (const f of figurer) {
    if (f.akt.navn) {
      const p = this.proj([f.bygd.pkt.headTop[0], f.bygd.pkt.headTop[1] + 0.3, -f.bygd.pkt.headTop[2]], W, H);
      if (p) pille(g, p[0], p[1], f.akt.navn, MERK.is, MERK.natt, dpr);
    }
  }
  let hold = null;
  for (const e of step.events) {
    if (e.type === 'call' && t >= e.t && t <= e.t + (e.dur || 1.6)) {
      const f = figurer.find((x) => x.akt.id === e.a);
      if (!f) continue;
      const q = f.bygd.pkt.headTop;
      const p = this.proj([q[0], q[1] + 0.6, -q[2]], W, H);
      if (p) fargePille(g, p[0], p[1], e.text, e.color, dpr, true);
      if (!e.sagt && this.lyd && !this.lydfil && this.spiller) {
        e.sagt = true;
        if (!this.snakker) Stemme.si(e.text);
      }
    }
    if (e.type === 'call' && t < e.t) e.sagt = false;
    if (e.type === 'pop' && t >= e.t && t <= e.t1) {
      const p = this.proj([e.p[0], 0.9, e.p[1]], W, H);
      if (p) fargePille(g, p[0], p[1], e.text, e.color, dpr, true);
    }
    if (e.type === 'hold' && t >= e.t && t <= e.t1) hold = e;
    if (e.type === 'tag' && t >= e.t && t <= (e.t1 || 1e9)) {
      const f = figurer.find((x) => x.akt.id === (e.a || 'A'));
      if (f) {
        const q = f.bygd.pkt.headTop;
        const p = this.proj([q[0], q[1] + 0.32, -q[2]], W, H);
        if (p) pille(g, p[0], p[1], e.text, MERK.mork, MERK.tekst, dpr, false, MERK.kant);
      }
    }
  }
  const tell = step.events.filter((e) => e.type === 'count' && e.t <= t).pop();
  const marg = 16 * dpr;
  if (tell) tavleTall(g, marg, H - marg, 'ANTALL', String(tell.n), '/ ' + tell.of, dpr, false);
  if (hold) tavleTall(g, tell ? W - marg : marg, H - marg, 'HOLD', String(Math.max(0, Math.ceil(hold.t1 - t))), 'SEK', dpr, !!tell);
};

Avspiller.prototype.stopp = function () {
  this.stoppet = true;
  cancelAnimationFrame(this.raf);
  Stemme.stopp();
  if (this.lydfil) this.lydfil.stopp();
  if (this.G) {
    const lose = this.G.gl.getExtension('WEBGL_lose_context');
    if (lose) lose.loseContext();
  }
};

function escTekst(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

/* ---------- Fargerop: appen roper farger mens du spiller mot vegg ---------- */

function Fargerop(rot, valg) {
  valg = valg || {};
  const farger = valg.farger || ['gul', 'oransje', 'hvit', 'svart'];
  rot.classList.add('d3d', 'd3d-rop');
  rot.innerHTML = '';
  const flate = el('div', 'd3d-ropflate');
  const ord = el('div', 'd3d-ropord', 'Klar?');
  flate.appendChild(ord);
  rot.appendChild(flate);
  const kontroll = el('div', 'd3d-kontroll');
  const start = el('button', 'd3d-k d3d-k-spill', IK.spill + '<span>Start</span>');
  start.type = 'button';
  const tempo = el('button', 'd3d-k', '<span>Tempo: middels</span>');
  tempo.type = 'button';
  kontroll.appendChild(start);
  kontroll.appendChild(tempo);
  if (valg.lukk) {
    const lukk = el('button', 'd3d-k d3d-k-lukk', IK.lukk);
    lukk.type = 'button';
    lukk.setAttribute('aria-label', 'Lukk');
    lukk.addEventListener('click', () => { stopp(); valg.lukk(); });
    kontroll.appendChild(lukk);
  }
  rot.appendChild(kontroll);
  const tempi = [['rolig', 4, 6], ['middels', 2.8, 4.5], ['raskt', 1.8, 3]];
  let ti = 1, tid = null, gaar = false, forrige = null;
  const neste = () => {
    let f;
    do { f = farger[Math.floor(Math.random() * farger.length)]; } while (farger.length > 1 && f === forrige);
    forrige = f;
    flate.style.background = css(f);
    ord.textContent = FARGE_NAVN[f] || f;
    ord.style.color = f === 'gul' || f === 'hvit' ? '#111' : '#fff';
    Stemme.stopp();
    Stemme.si(FARGE_NAVN[f] || f);
    const [, a, b] = tempi[ti];
    tid = setTimeout(neste, (a + Math.random() * (b - a)) * 1000);
  };
  const stopp = () => {
    gaar = false;
    clearTimeout(tid);
    start.innerHTML = IK.spill + '<span>Start</span>';
    flate.style.background = '';
    ord.textContent = 'Klar?';
    ord.style.color = '';
  };
  start.addEventListener('click', () => {
    if (gaar) { stopp(); return; }
    Stemme.lasOpp();
    gaar = true;
    start.innerHTML = IK.pause + '<span>Stopp</span>';
    ord.textContent = 'Spill mot veggen …';
    tid = setTimeout(neste, 2500);
  });
  tempo.addEventListener('click', () => {
    ti = (ti + 1) % tempi.length;
    tempo.innerHTML = '<span>Tempo: ' + tempi[ti][0] + '</span>';
  });
  return { stopp };
}

/* ---------- Offentlig grensesnitt ---------- */

const Demo3D = {
  versjon: '1',
  vis(rot, spec, valg) {
    Stemme.init();
    if (spec && spec.tool === 'fargerop') return Fargerop(rot, Object.assign({}, valg, { farger: spec.colors }));
    return new Avspiller(rot, spec, valg);
  },
  _test: { kompiler, byggFigur, lesPose, ik2, lagSti, segLop, B, aktorVed, ballVed }
};

global.Demo3D = Demo3D;
})(typeof window !== 'undefined' ? window : globalThis);
