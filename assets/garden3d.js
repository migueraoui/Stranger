/* 3D chapters: lilies opening in the snow, and a garden in every colour.
   Everything here is built from code with three.js (assets/three.module.min.js, MIT). */
import * as THREE from './three.module.min.js';

const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const clamp01 = t => t < 0 ? 0 : t > 1 ? 1 : t;
const sstep = (a, b, t) => { t = clamp01((t - a) / (b - a)); return t * t * (3 - 2 * t); };
const ease = t => { t = clamp01(t); return t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; };
const lerp = (a, b, t) => a + (b - a) * t;
const rng = seed => () => (seed = seed * 16807 % 2147483647) / 2147483647;
const lin = hex => { const c = new THREE.Color(hex); return [c.r, c.g, c.b]; };
const UP = new THREE.Vector3(0, 1, 0);

/* ---------- petal maths, shared by every flower ----------
   A petal is a sheet that leaves the flower centre, bends outward along its length (a0 + curl),
   can turn its tip back in (tipIn, for buds), and cups across its width. */
const prof = {
  lily: v => .12 * (1 - v) + Math.pow(Math.sin(Math.PI * Math.pow(v, .7)), .9),
  rose: v => Math.sqrt(Math.sin(Math.PI * (.08 + .84 * v))),
  tulip: v => Math.pow(Math.sin(Math.PI * (.1 + .8 * v)), .6),
  daisy: v => Math.pow(Math.sin(Math.PI * (.04 + .92 * v)), .35),
  leaf: v => .06 + Math.pow(Math.sin(Math.PI * v), .8)
};
function petalSheet(P, nu, nv, out) {
  const { L, W, a0, curl, tipIn = 0, cup = 0, ruff = 0, phi = 0, r0 = 0, y0 = 0, shape } = P;
  const cp = Math.cos(phi), sp = Math.sin(phi), dl = L / nv;
  const th = v => a0 + curl * Math.pow(v, 1.7) - tipIn * v * v;
  let r = r0, y = y0, k = 0;
  for (let j = 0; j <= nv; j++) {
    const v = j / nv;
    if (j) { const m = th(v - .5 / nv); r += dl * Math.sin(m); y += dl * Math.cos(m); }
    const a = th(v), w = W * shape(v), nr = -Math.cos(a), ny = Math.sin(a);
    for (let i = 0; i <= nu; i++) {
      const u = i / nu * 2 - 1, s = u * w;
      const off = cup * W * u * u * (.35 + .65 * Math.sin(Math.PI * v))
        - .05 * W * Math.exp(-u * u * 25) * (1 - v)
        + ruff * W * Math.abs(u) ** 3 * Math.sin(v * 26 + phi * 3);
      const R = r + off * nr, Y = y + off * ny;
      out[k++] = R * cp - s * sp; out[k++] = Y; out[k++] = R * sp + s * cp;
    }
  }
  return out;
}
function gridIndex(nu, nv, base = 0, out = []) {
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    const a = base + j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1;
    out.push(a, c, b, b, c, d);
  }
  return out;
}

/* a small mesh builder: positions, vertex colours and a tint mask (0 keeps its own colour, 1 takes the instance colour) */
class Build {
  constructor() { this.p = []; this.c = []; this.m = []; this.i = []; }
  sheet(nu, nv, pts, col, mask) {
    const s = this.p.length / 3;
    for (let j = 0, k = 0; j <= nv; j++) for (let i = 0; i <= nu; i++, k += 3) {
      const c = col(i / nu, j / nv);
      this.p.push(pts[k], pts[k + 1], pts[k + 2]); this.c.push(c[0], c[1], c[2]); this.m.push(mask);
    }
    gridIndex(nu, nv, s, this.i);
    return this;
  }
  petal(P, nu, nv, col, mask = 1) { return this.sheet(nu, nv, petalSheet(P, nu, nv, new Float32Array((nu + 1) * (nv + 1) * 3)), col, mask); }
  tube(path, r0, r1, seg, nv, col, mask = 0) {
    const pts = [];
    for (let j = 0; j <= nv; j++) {
      const v = j / nv, q = path(v), r = lerp(r0, r1, v);
      for (let i = 0; i <= seg; i++) { const a = i / seg * Math.PI * 2; pts.push(q[0] + Math.cos(a) * r, q[1], q[2] + Math.sin(a) * r); }
    }
    return this.sheet(seg, nv, pts, col, mask);
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.setAttribute('aMask', new THREE.Float32BufferAttribute(this.m, 1));
    g.setIndex(this.i);
    g.computeVertexNormals();
    return g;
  }
}

/* ---------- shared scenery ---------- */
function skyDome(top, mid, low, glow, dir, gs = 1) {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false,
    uniforms: { t: { value: new THREE.Color(top) }, m: { value: new THREE.Color(mid) }, b: { value: new THREE.Color(low) }, g: { value: new THREE.Color(glow).multiplyScalar(gs) }, d: { value: dir.clone().normalize() } },
    vertexShader: 'varying vec3 vd;void main(){vd=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: 'uniform vec3 t,m,b,g,d;varying vec3 vd;void main(){float h=vd.y;vec3 c=h>0.?mix(m,t,pow(smoothstep(0.,.62,h),.75)):mix(m,b,smoothstep(0.,-.25,h));float s=max(dot(normalize(vd),d),0.);c+=g*(pow(s,5.)*.5+pow(s,48.)*.8);gl_FragColor=vec4(c,1.);\n#include <colorspace_fragment>\n}'
  });
  const m = new THREE.Mesh(new THREE.SphereGeometry(150, 32, 16), mat);
  m.renderOrder = -1;
  return m;
}
/* soft round particles moved on the GPU: falling snow, ground glints and floating sparkles */
function particles(n, box, opt) {
  const r = rng(opt.seed || 7), pos = new Float32Array(n * 3), size = new Float32Array(n), ph = new Float32Array(n), sp = new Float32Array(n);
  for (let k = 0; k < n; k++) {
    pos[k * 3] = lerp(box[0], box[1], r()); pos[k * 3 + 1] = lerp(box[2], box[3], r()); pos[k * 3 + 2] = lerp(box[4], box[5], r());
    size[k] = lerp(opt.size[0], opt.size[1], r() ** 2); ph[k] = r() * 100; sp[k] = lerp(opt.speed[0], opt.speed[1], r());
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
  g.setAttribute('aPhase', new THREE.BufferAttribute(ph, 1));
  g.setAttribute('aSpeed', new THREE.BufferAttribute(sp, 1));
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: opt.add ? THREE.AdditiveBlending : THREE.NormalBlending,
    uniforms: { uTime: { value: 0 }, uScale: { value: 400 }, uCol: { value: new THREE.Color(opt.color || '#ffffff') }, uLo: { value: box[2] }, uH: { value: box[3] - box[2] } },
    vertexShader: `uniform float uTime,uScale,uLo,uH;attribute float aSize,aPhase,aSpeed;varying float vA;
void main(){vec3 p=position;float t=uTime;
${opt.mode === 'fall' ? 'p.y=uLo+mod(p.y-uLo-t*aSpeed,uH);p.x+=sin(t*.7+aPhase)*.35;p.z+=cos(t*.5+aPhase*1.3)*.25;vA=smoothstep(uLo,uLo+.4,p.y);'
    : opt.mode === 'rise' ? 'p.y=uLo+mod(p.y-uLo+t*aSpeed,uH);p.x+=sin(t*.4+aPhase)*.3;vA=sin(3.1416*(p.y-uLo)/uH)*(.55+.45*sin(t*2.3+aPhase));'
    : 'vA=pow(max(0.,sin(t*1.7+aPhase*7.)),14.);'}
vec4 mv=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*mv;gl_PointSize=aSize*uScale/-mv.z;}`,
    fragmentShader: 'uniform vec3 uCol;varying float vA;void main(){float d=length(gl_PointCoord-.5);float a=smoothstep(.5,.1,d);gl_FragColor=vec4(uCol,a*vA);\n#include <colorspace_fragment>\n}'
  });
  const pts = new THREE.Points(g, mat);
  pts.frustumCulled = false;
  return pts;
}
const clay = (color, rough = .55) => new THREE.MeshStandardMaterial({ color, roughness: rough });
function part(geo, mat, x = 0, y = 0, z = 0, parent) {
  const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true;
  if (parent) parent.add(m);
  return m;
}
const ball = (r, sx = 1, sy = 1, sz = 1, d = 24) => new THREE.SphereGeometry(r, d, Math.round(d * .7)).scale(sx, sy, sz);

/* ---------- characters ---------- */
function penguin() {
  const g = new THREE.Group(), body = new THREE.Group(); g.add(body);
  const black = clay('#1b2232', .45), white = clay('#f7f6f2', .6), orange = clay('#ff8f2e', .5), gold = clay('#ffc24a', .5);
  part(ball(.2, 1, 1.35, .95), black, 0, .28, 0, body);
  part(ball(.17, .84, 1.18, .62), white, 0, .26, .095, body);
  const head = new THREE.Group(); head.position.y = .55; body.add(head);
  part(ball(.135), black, 0, 0, 0, head);
  part(ball(.06, 1, .8, .5), gold, -.085, -.03, .07, head);
  part(ball(.06, 1, .8, .5), gold, .085, -.03, .07, head);
  for (const s of [-1, 1]) { part(ball(.026), white, s * .05, .03, .112, head); part(ball(.014), clay('#111', .2), s * .05, .032, .135, head); }
  const beak = part(new THREE.ConeGeometry(.032, .1, 16), orange, 0, -.015, .16, head); beak.rotation.x = Math.PI / 2;
  const fl = [-1, 1].map(s => { const f = new THREE.Group(); f.position.set(s * .19, .4, 0); body.add(f); const m = part(ball(.06, .42, 1.7, 1), black, 0, -.1, 0, f); m.rotation.z = s * .2; return f; });
  for (const s of [-1, 1]) part(ball(.05, 1.2, .35, 1.7), orange, s * .075, .02, .06, g);
  return { g, body, head, fl };
}
function cat() {
  const g = new THREE.Group();
  const fur = clay('#251820', .62), pink = clay('#f2a3bf', .5), eye = clay('#fbe4ec', .25), mint = clay('#58e0b5', .35);
  part(ball(.16, 1, 1.22, .95), fur, 0, .19, 0, g);
  for (const s of [-1, 1]) part(ball(.05, 1, .6, 1.3), fur, s * .07, .03, .1, g);
  const head = new THREE.Group(); head.position.set(0, .44, .02); g.add(head);
  part(ball(.12, 1.06, .95, 1), fur, 0, 0, 0, head);
  for (const s of [-1, 1]) {
    const ear = part(new THREE.ConeGeometry(.048, .1, 16), fur, s * .065, .105, 0, head); ear.rotation.z = -s * .28;
    const inn = part(new THREE.ConeGeometry(.026, .06, 12), pink, s * .064, .1, .018, head); inn.rotation.z = -s * .28;
    part(ball(.022, .85, 1.1, .6), eye, s * .045, .01, .108, head);
    part(ball(.007, .8, 2.2, .6), clay('#111', .2), s * .045, .01, .121, head);
  }
  part(ball(.012, 1.3, .8, .8), pink, 0, -.03, .118, head);
  const st = part(new THREE.TorusGeometry(.1, .011, 10, 40, Math.PI * 1.15), mint, 0, .33, .02, g);
  st.rotation.set(Math.PI / 2 + .25, 0, Math.PI * .92);
  part(new THREE.CylinderGeometry(.03, .03, .014, 24).rotateX(Math.PI / 2), mint, .03, .23, .145, g);
  const tail = new THREE.Group(); tail.position.set(0, .06, -.12); g.add(tail);
  const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0, 0), new THREE.Vector3(.1, .02, -.1), new THREE.Vector3(.2, .12, -.08), new THREE.Vector3(.22, .26, .0)]);
  part(new THREE.TubeGeometry(curve, 24, .026, 10), fur, 0, 0, 0, tail);
  return { g, head, tail };
}
function cow() {
  const g = new THREE.Group();
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = 128;
  const x = cv.getContext('2d'), r = rng(31); x.fillStyle = '#fbfaf6'; x.fillRect(0, 0, 256, 128); x.fillStyle = '#1d1a1c';
  for (let k = 0; k < 9; k++) { x.beginPath(); x.ellipse(r() * 256, r() * 128, 14 + r() * 22, 10 + r() * 16, r() * 3, 0, 7); x.fill(); }
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  const hide = new THREE.MeshStandardMaterial({ map: tex, roughness: .7 }), white = clay('#fbfaf6', .7), dark = clay('#2b2426', .6), pink = clay('#f6b3c4', .5), horn = clay('#efe3c4', .45);
  part(new THREE.CapsuleGeometry(.23, .46, 8, 20).rotateZ(Math.PI / 2), hide, 0, .52, 0, g);
  for (const [lx, lz] of [[-.27, -.12], [-.27, .12], [.27, -.12], [.27, .12]]) { part(new THREE.CylinderGeometry(.055, .05, .34, 14), white, lx, .2, lz, g); part(new THREE.CylinderGeometry(.056, .06, .06, 14), dark, lx, .03, lz, g); }
  part(ball(.09, 1.2, .8, 1), pink, -.02, .3, 0, g);
  const head = new THREE.Group(); head.position.set(.45, .66, 0); g.add(head);
  part(ball(.15, 1.15, .95, .9), white, .06, 0, 0, head);
  part(ball(.07, .5, .9, .8), dark, .1, .05, .095, head);
  part(ball(.11, .8, .72, 1.05), pink, .2, -.06, 0, head);
  for (const s of [-1, 1]) {
    part(ball(.016), dark, .29, -.05, s * .04, head);
    part(ball(.02), clay('#111', .2), .14, .05, s * .11, head);
    const ear = part(ball(.06, .5, .35, 1), white, .0, .06, s * .16, head); ear.rotation.x = s * .5;
    const h = part(new THREE.ConeGeometry(.022, .08, 12), horn, .04, .14, s * .08, head); h.rotation.x = s * .5;
  }
  const tail = new THREE.Group(); tail.position.set(-.45, .62, 0); g.add(tail);
  part(new THREE.CylinderGeometry(.012, .012, .32, 8), white, 0, -.16, 0, tail);
  part(ball(.04, .8, 1.4, .8), dark, 0, -.34, 0, tail);
  return { g, head, tail };
}

/* ---------- a lily that grows and opens ---------- */
const LILY = {
  stargazer: { edge: '#ffffff', mid: '#f25f9a', spot: '#b0124f', throat: '#e2f0a8' },
  pink: { edge: '#fff0f6', mid: '#ff9cc4', spot: '#d63c7c', throat: '#eef5b0' },
  white: { edge: '#ffffff', mid: '#fff3e8', spot: null, throat: '#e6f09a' },
  peach: { edge: '#ffe9d8', mid: '#ff9a6c', spot: '#c4462a', throat: '#f2e59a' }
};
const rgba = (hex, a) => { const c = new THREE.Color(hex); return `rgba(${c.r * 255 | 0},${c.g * 255 | 0},${c.b * 255 | 0},${a})`; };
function lilyTexture(c, seed) {
  /* canvas top is the petal tip, bottom is the base */
  const cv = document.createElement('canvas'); cv.width = 128; cv.height = 256;
  const x = cv.getContext('2d'), r = rng(seed);
  {
    x.fillStyle = c.edge; x.fillRect(0, 0, 128, 256);
    const h = x.createLinearGradient(0, 0, 128, 0);
    h.addColorStop(0, rgba(c.mid, 0)); h.addColorStop(.22, rgba(c.mid, .25)); h.addColorStop(.42, rgba(c.mid, .9)); h.addColorStop(.58, rgba(c.mid, .9)); h.addColorStop(.78, rgba(c.mid, .25)); h.addColorStop(1, rgba(c.mid, 0));
    x.fillStyle = h; x.fillRect(0, 0, 128, 256);
    const tip = x.createLinearGradient(0, 0, 0, 256);
    tip.addColorStop(0, rgba(c.edge, .9)); tip.addColorStop(.42, rgba(c.edge, .15)); tip.addColorStop(.6, rgba(c.edge, 0)); tip.addColorStop(1, rgba(c.edge, 0));
    x.fillStyle = tip; x.fillRect(0, 0, 128, 256);
  }
  x.strokeStyle = 'rgba(255,255,255,.22)'; x.lineWidth = 1;
  for (let k = -5; k <= 5; k++) { x.beginPath(); x.moveTo(64, 256); x.quadraticCurveTo(64 + k * 9, 140, 64 + k * 6, 10); x.stroke(); }
  const th = x.createLinearGradient(0, 256, 0, 180);
  th.addColorStop(0, c.throat); th.addColorStop(1, rgba(c.throat, 0));
  x.fillStyle = th; x.beginPath(); x.ellipse(64, 256, 20, 80, 0, 0, 7); x.fill();
  x.strokeStyle = rgba(c.mid === '#fff3e8' ? '#d9e6a0' : c.mid, .9); x.lineWidth = 2.2;
  x.beginPath(); x.moveTo(64, 250); x.lineTo(64, 40); x.stroke();
  if (c.spot) {
    x.fillStyle = c.spot;
    for (let k = 0; k < 46; k++) {
      const v = lerp(.12, .55, r() ** .8), sx = 64 + (r() - .5) * 70 * (1 - v * .6);
      x.beginPath(); x.ellipse(sx, 256 - v * 256, lerp(1.2, 3, r()), lerp(1.6, 4, r()), 0, 0, 7); x.fill();
    }
  }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
function makeLily(kind, L, seed) {
  const r = rng(seed), head = new THREE.Group(), c = LILY[kind];
  const mat = new THREE.MeshPhysicalMaterial({ map: lilyTexture(c, seed), side: THREE.DoubleSide, roughness: .42, sheen: .6, sheenRoughness: .4, sheenColor: new THREE.Color('#ffffff'), emissive: new THREE.Color(c.mid), emissiveIntensity: .07 });
  const NU = 8, NV = 16, uv = [];
  for (let j = 0; j <= NV; j++) for (let i = 0; i <= NU; i++) uv.push(i / NU, j / NV);
  const idx = gridIndex(NU, NV);
  const petals = [];
  for (let k = 0; k < 6; k++) {
    const inner = k % 2 === 0, pos = new Float32Array((NU + 1) * (NV + 1) * 3), geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx);
    part(geo, mat, 0, 0, 0, head);
    petals.push({ geo, pos, phi: k * Math.PI / 3 + (r() - .5) * .14, L: L * (inner ? 1 : .95) * lerp(.96, 1.04, r()), W: L * (inner ? .3 : .22), lag: inner ? .12 : 0, a: lerp(.5, .62, r()), cu: lerp(1.8, 2.15, r()) });
  }
  const fil = clay('#e9f1c8', .6), ant = clay('#b4471c', .85), sty = clay('#dbe8b4', .55), stg = clay('#86a43c', .6);
  const stam = [];
  for (let k = 0; k < 7; k++) {
    const pistil = k === 6, len = L * (pistil ? .9 : .78);
    const root = new THREE.Group(), tilt = new THREE.Group(); root.add(tilt); head.add(root);
    root.rotation.y = -(k * Math.PI / 3 + .5);
    part(new THREE.CylinderGeometry(L * (pistil ? .022 : .012), L * .016, len, 8).translate(0, len / 2, 0), pistil ? sty : fil, 0, 0, 0, tilt);
    if (pistil) part(ball(L * .05, 1, .8, 1, 16), stg, 0, len, 0, tilt);
    else part(ball(L * .028, 1, 1, 3.2, 12), ant, 0, len, 0, tilt);
    stam.push({ root, tilt, ang: pistil ? .12 : lerp(.32, .46, r()) });
  }
  return {
    head,
    set(o) {
      for (const P of petals) {
        const e = ease((o - P.lag) / (1 - P.lag));
        petalSheet({ L: P.L, W: P.W, a0: lerp(.1, P.a, e), curl: lerp(0, P.cu, e), tipIn: lerp(.5, 0, e), cup: lerp(.8, .3, e), ruff: .06 * e, phi: P.phi, r0: L * .02, shape: prof.lily }, NU, NV, P.pos);
        P.geo.attributes.position.needsUpdate = true;
        P.geo.computeVertexNormals();
      }
      mat.color.setRGB(lerp(.72, 1, o), lerp(.9, 1, o), lerp(.62, 1, o));
      const se = sstep(.3, 1, o);
      for (const s of stam) { s.root.visible = o > .25; s.tilt.rotation.z = -lerp(.02, s.ang, se); s.root.scale.setScalar(lerp(.6, 1, se)); }
    }
  };
}
function lilyPlant(scene, o) {
  const r = rng(o.seed), green = lin('#3f7d2c');
  const tx = o.lean[0], tz = o.lean[1], H = o.h;
  const path = v => [tx * v * v, H * v, tz * v * v];
  const SEG = 7, NV = 30;
  const stemGeo = new Build().tube(path, .02, .013, SEG, NV, () => green).geometry();
  const stemMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .55 });
  const stem = part(stemGeo, stemMat); scene.add(stem); stem.position.set(o.x, 0, o.z);
  const leafB = new Build().petal({ L: .3, W: .032, a0: .45, curl: 1.15, cup: .3, shape: prof.leaf }, 2, 8, (u, v) => green.map(c => c * (.7 + .4 * v)), 0);
  const leafGeo = leafB.geometry();
  const leaves = [];
  for (let k = 0; k < 7; k++) {
    const at = .1 + k * .1, q = path(at), lf = part(leafGeo, stemMat);
    lf.position.set(o.x + q[0], q[1], o.z + q[2]); lf.rotation.y = k * 2.4 + r(); lf.scale.setScalar(lerp(.7, 1.1, r()) * (1 - at * .4));
    scene.add(lf); leaves.push({ m: lf, at, s: lf.scale.x });
  }
  const mound = new THREE.Mesh(ball(.22, 1, .22, 1, 20), clay('#f4f6ff', .95)); mound.position.set(o.x, 0, o.z); mound.receiveShadow = true; scene.add(mound);
  const lily = makeLily(o.kind, o.L, o.seed + 3); scene.add(lily.head);
  const face = new THREE.Vector3(o.face[0], o.face[1], o.face[2]).normalize();
  const tip = new THREE.Vector3(2 * tx, H, 2 * tz).normalize();
  const dir = new THREE.Vector3(), q = new THREE.Quaternion();
  return {
    update(t) {
      const g = ease((t - o.at) / 2.6), op = (t - o.at - 2.3) / 3.2;
      stemGeo.setDrawRange(0, Math.max(1, Math.round(g * NV)) * SEG * 6);
      stem.visible = g > 0;
      for (const l of leaves) { const k = sstep(l.at, l.at + .25, g); l.m.visible = k > 0; l.m.scale.setScalar(Math.max(.001, l.s * k)); }
      const p = path(Math.max(g, .02)), sway = Math.sin(t * .9 + o.seed) * .03 * sstep(0, 1, g);
      lily.head.position.set(o.x + p[0] + sway, p[1], o.z + p[2]);
      dir.copy(tip).lerp(face, sstep(.6, 1, g) * .7).normalize(); dir.x += sway;
      q.setFromUnitVectors(UP, dir.normalize()); lily.head.quaternion.copy(q);
      lily.head.visible = g > .05;
      lily.head.scale.setScalar(lerp(.3, 1, sstep(.2, 1, g)));
      lily.set(clamp01(op));
    }
  };
}

/* ---------- world plumbing ---------- */
function world(el, build) {
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' }); }
  catch (e) { el.closest('.scene')?.classList.add('no3d'); return { play() {}, pause() {} }; }
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  el.appendChild(renderer.domElement);
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(50, 1, .05, 400);
  const api = build(scene, camera, renderer);
  const size = () => {
    const w = el.clientWidth || innerWidth, h = el.clientHeight || innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.fov = camera.aspect < .8 ? 54 : 40; camera.updateProjectionMatrix();
    const s = renderer.getDrawingBufferSize(new THREE.Vector2()).y / 2 / Math.tan(camera.fov * Math.PI / 360);
    scene.traverse(o => { if (o.material?.uniforms?.uScale) o.material.uniforms.uScale.value = s; });
    if (!raf) { api.update(shown, 0); renderer.render(scene, camera); }
  };
  let raf = 0, t0 = 0, last = 0, shown = 30;
  const ro = new ResizeObserver(size); ro.observe(el);
  const frame = now => {
    raf = requestAnimationFrame(frame);
    if (now - last < 15) return;
    const dt = last ? Math.min(.05, (now - last) / 1000) : 0;
    last = now; shown = (now - t0) / 1000;
    api.update(shown, dt);
    renderer.render(scene, camera);
  };
  size();
  return {
    play() {
      cancelAnimationFrame(raf); raf = 0;
      if (still) { shown = 30; api.update(30, 0); renderer.render(scene, camera); return; }
      t0 = performance.now(); last = 0; raf = requestAnimationFrame(frame);
    },
    pause() { cancelAnimationFrame(raf); raf = 0; },
    seek(t) { cancelAnimationFrame(raf); raf = 0; shown = t; api.update(t, .016); renderer.render(scene, camera); },
    get time() { return shown; }
  };
}

/* ---------- chapter: lilies in the snow ---------- */
function snowWorld(scene, camera, renderer) {
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const sunDir = new THREE.Vector3(-.35, .1, -1);
  scene.add(skyDome('#2b2558', '#f4b6cf', '#f7d7e4', '#ffd7a6', sunDir));
  scene.fog = new THREE.Fog('#f4b6cf', 9, 40);
  scene.add(new THREE.HemisphereLight('#e6dcff', '#ffffff', 1.9));
  const key = new THREE.DirectionalLight('#fff0f5', 2.8);
  key.position.set(-2.5, 6, 6); key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024); key.shadow.camera.left = -4; key.shadow.camera.right = 4; key.shadow.camera.top = 4; key.shadow.camera.bottom = -4;
  key.shadow.camera.far = 20; key.shadow.bias = -.0006; key.shadow.normalBias = .02; key.shadow.radius = 4;
  scene.add(key);
  const rim = new THREE.DirectionalLight('#ffc6a0', 1.3); rim.position.set(1.5, 2, -6); scene.add(rim);

  const ground = new THREE.PlaneGeometry(160, 160, 180, 180).rotateX(-Math.PI / 2), gp = ground.attributes.position;
  for (let k = 0; k < gp.count; k++) {
    const x = gp.getX(k), z = gp.getZ(k), d = Math.hypot(x, z);
    gp.setY(k, sstep(4, 18, d) * (1.1 * Math.sin(x * .16 + 1) * Math.cos(z * .12) + .7 * Math.sin(x * .3 + z * .2) + .6) + .025 * Math.sin(x * 3.1) * Math.cos(z * 2.7));
  }
  ground.computeVertexNormals();
  const snow = new THREE.Mesh(ground, new THREE.MeshStandardMaterial({ color: '#f3f5ff', roughness: .92 }));
  snow.receiveShadow = true; scene.add(snow);

  /* far pines */
  const r = rng(11), pine = clay('#284a3c', .9), cap = clay('#eef2ff', .9);
  for (let k = 0; k < 34; k++) {
    const a = lerp(-1.1, 1.1, r()) + Math.PI, d = lerp(20, 40, r()), x = Math.sin(a) * d, z = Math.cos(a) * d, s = lerp(1.6, 3.4, r());
    const t = new THREE.Group(); t.position.set(x, sstep(4, 18, d) * .6 - .2, z); t.scale.setScalar(s); scene.add(t);
    for (let j = 0; j < 3; j++) {
      part(new THREE.ConeGeometry(.55 - j * .14, .8, 10), pine, 0, .5 + j * .45, 0, t);
      part(new THREE.ConeGeometry(.3 - j * .07, .3, 10), cap, 0, .78 + j * .45, 0, t);
    }
  }

  const plan = [
    { x: 0, z: 0, h: 1.18, L: .4, kind: 'stargazer', at: .3, lean: [.06, .08], face: [0, .9, 1] },
    { x: -1.0, z: -.15, h: .95, L: .34, kind: 'white', at: 1.1, lean: [-.1, .05], face: [-.2, .8, 1] },
    { x: .82, z: -.3, h: 1.0, L: .34, kind: 'pink', at: .8, lean: [.12, .06], face: [.3, .8, 1] },
    { x: -.3, z: -1.35, h: 1.45, L: .36, kind: 'stargazer', at: 1.7, lean: [-.05, .1], face: [-.1, .7, 1] },
    { x: 1.5, z: -1.55, h: 1.3, L: .35, kind: 'white', at: 2.3, lean: [.1, .1], face: [.2, .7, 1] },
    { x: -1.6, z: -1.7, h: 1.25, L: .34, kind: 'pink', at: 2, lean: [-.12, .1], face: [-.3, .7, 1] },
    { x: .55, z: -2.7, h: 1.6, L: .36, kind: 'peach', at: 2.8, lean: [.05, .1], face: [0, .7, 1] },
    { x: -1.05, z: -3.3, h: 1.5, L: .34, kind: 'white', at: 3.2, lean: [0, .1], face: [0, .7, 1] },
    { x: 2.3, z: -3.6, h: 1.45, L: .34, kind: 'stargazer', at: 3.5, lean: [.1, .1], face: [-.2, .7, 1] }
  ];
  const plants = plan.map((p, k) => lilyPlant(scene, { ...p, seed: 101 + k * 17 }));

  const pg = penguin(); pg.g.scale.setScalar(.8); scene.add(pg.g);
  const A = new THREE.Vector3(-2.6, 0, -2.2), B = new THREE.Vector3(-.5, 0, -.8);
  const walkYaw = Math.atan2(B.x - A.x, B.z - A.z), lookYaw = Math.atan2(.3 - B.x, 4 - B.z);

  const fall = particles(1800, [-7, 7, -.2, 7, -9, 5], { mode: 'fall', size: [.018, .05], speed: [.35, .8], seed: 3 });
  const glint = particles(500, [-4, 4, .03, .05, -5, 3], { mode: 'glint', size: [.01, .024], speed: [0, 0], seed: 5, add: true });
  const motes = particles(140, [-2.4, 2.4, .5, 2.4, -3.5, .8], { mode: 'rise', size: [.012, .03], speed: [.05, .12], seed: 9, add: true, color: '#ffc2dc' });
  scene.add(fall, glint, motes);

  const cam0 = new THREE.Vector3(0, 1.15, 6.4), cam1 = new THREE.Vector3(.3, 1.25, 3.7), look = new THREE.Vector3(), camP = new THREE.Vector3();
  return {
    update(t) {
      for (const p of plants) p.update(t);
      for (const m of [fall, glint, motes]) m.material.uniforms.uTime.value = t;
      const w = sstep(3, 9.5, t), walking = t > 3 && t < 9.5;
      pg.g.position.lerpVectors(A, B, w);
      pg.body.rotation.z = walking ? Math.sin(t * 9) * .13 : Math.sin(t * 1.3) * .02;
      pg.g.position.y = walking ? Math.abs(Math.sin(t * 9)) * .012 : 0;
      pg.g.rotation.y = lerp(walkYaw, lookYaw + Math.sin(t * .5) * .25, sstep(9.3, 10.6, t));
      pg.head.rotation.x = -sstep(10, 11, t) * .25 + Math.sin(t * .9) * .03;
      const flap = t > 11 && Math.sin(t * .9) > .55 ? Math.sin(t * 16) * .45 : 0;
      pg.fl[0].rotation.z = -.05 - flap; pg.fl[1].rotation.z = .05 + flap;
      const c = ease(t / 11);
      camP.lerpVectors(cam0, cam1, c); camP.x += Math.sin(t * .22) * .35 * sstep(8, 14, t); camP.y += Math.sin(t * .31) * .05;
      camera.position.copy(camP);
      look.set(Math.sin(t * .22) * .1, lerp(.82, .9, c), 0);
      camera.lookAt(look);
    }
  };
}

/* ---------- chapter: a garden in every colour ---------- */
function flowerGeos() {
  const G = {}, stemC = lin('#3b7a2b'), leafC = lin('#4a8a33');
  const stemCol = (u, v) => stemC.map(c => c * (.5 + .5 * Math.min(1, v * 3)));
  const leaves = (b, h, n, L, W) => { for (let k = 0; k < n; k++) b.petal({ L, W, a0: .7, curl: 1, cup: .3, phi: k * 2.6 + .4, y0: h * (.15 + k * .22), r0: .005, shape: prof.leaf }, 2, 5, (u, v) => leafC.map(c => c * (.6 + .4 * v)), 0); };
  { // rose
    const h = .5, b = new Build().tube(v => [Math.sin(v * 2) * .02, v * h, 0], .009, .007, 6, 6, stemCol);
    leaves(b, h, 2, .1, .03);
    for (let k = 0; k < 5; k++) b.petal({ L: .05, W: .018, a0: 1.6, curl: .6, cup: .2, phi: k * 1.256, y0: h - .005, r0: .01, shape: prof.leaf }, 2, 3, () => leafC, 0);
    for (let k = 0; k < 13; k++) {
      const t = k / 12;
      b.petal({ L: .045 + .055 * t, W: .03 + .03 * t, a0: .06 + .7 * t, curl: .1 + 1.1 * t, cup: .9 - .4 * t, phi: k * 2.4, y0: h - .012 * t, r0: .004 + .016 * t, shape: prof.rose }, 4, 4, (u, v) => { const s = (.74 + .26 * v) * (.84 + .16 * t); return [s, s, s]; }, 1);
    }
    G.rose = b.geometry();
  }
  { // tulip
    const h = .42, b = new Build().tube(v => [0, v * h, 0], .008, .007, 6, 6, stemCol);
    for (let k = 0; k < 2; k++) b.petal({ L: .22, W: .05, a0: .25, curl: .5, cup: .5, phi: k * 3.1 + .6, y0: 0, shape: prof.leaf }, 2, 6, (u, v) => leafC.map(c => c * (.55 + .45 * v)), 0);
    for (let k = 0; k < 6; k++) b.petal({ L: k % 2 ? .12 : .13, W: .07, a0: .32, curl: -.6, cup: .55, phi: k * 1.047, y0: h - .01, r0: .006, shape: prof.tulip }, 4, 5, (u, v) => { const s = .78 + .22 * v; return [s, s, s]; }, 1);
    G.tulip = b.geometry();
  }
  { // daisy
    const h = .36, b = new Build().tube(v => [Math.sin(v * 3) * .015, v * h, 0], .006, .005, 5, 5, stemCol);
    leaves(b, h, 2, .08, .022);
    for (let k = 0; k < 16; k++) b.petal({ L: .085, W: .017, a0: 1.3, curl: .35, cup: .12, phi: k * .3927, y0: h, r0: .018, shape: prof.daisy }, 2, 4, (u, v) => { const s = .8 + .2 * v; return [s, s, s]; }, 1);
    const yel = lin('#ffbf1f'), pts = [];
    for (let j = 0; j <= 4; j++) for (let i = 0; i <= 10; i++) { const a = i / 10 * Math.PI * 2, p = j / 4 * Math.PI / 2; pts.push(Math.sin(p) * .024 * Math.cos(a), h + Math.cos(p) * .016, Math.sin(p) * .024 * Math.sin(a)); }
    b.sheet(10, 4, pts, (u, v) => yel.map(c => c * (1 - .35 * v)), 0);
    G.daisy = b.geometry();
  }
  { // lily
    const h = .62, b = new Build().tube(v => [0, v * h, Math.sin(v * 2) * .02], .009, .007, 6, 6, stemCol);
    leaves(b, h, 3, .11, .02);
    for (let k = 0; k < 6; k++) b.petal({ L: k % 2 ? .15 : .16, W: k % 2 ? .036 : .048, a0: .58, curl: 1.9, cup: .3, phi: k * 1.047, y0: h, r0: .006, shape: prof.lily }, 4, 7, (u, v) => { const s = 1 - .32 * Math.exp(-(((u - .5) * 3) ** 2)) * (1 - v * .6); return [s, s, s * .98]; }, 1);
    G.lily = b.geometry();
  }
  { // grass blade
    const b = new Build(), pts = [];
    for (let j = 0; j <= 3; j++) for (let i = 0; i <= 1; i++) { const v = j / 3; pts.push((i - .5) * .026 * (1 - v), v * .2, v * v * .06); }
    b.sheet(1, 3, pts, (u, v) => { const s = .35 + .65 * v; return [s, s, s]; }, 1);
    G.grass = b.geometry();
  }
  return G;
}
function gardenMaterial(uTime) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: .62 });
  m.onBeforeCompile = sh => {
    sh.uniforms.uTime = uTime;
    sh.vertexShader = 'uniform float uTime;\nattribute vec3 aTint;\nattribute float aMask;\nvarying vec3 vTint;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
vTint=mix(vec3(1.),aTint,aMask);
#ifdef USE_INSTANCING
vec2 ip=vec2(instanceMatrix[3][0],instanceMatrix[3][2]);
float hh=max(transformed.y,0.);
transformed.x+=(sin(uTime*1.3+ip.x*.5+ip.y*.35)+.5*sin(uTime*2.1+ip.y*.9))*hh*hh*.16;
transformed.z+=cos(uTime*1.1+ip.x*.7)*hh*hh*.09;
#endif`);
    sh.fragmentShader = 'varying vec3 vTint;\n' + sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb*=vTint;');
  };
  return m;
}
function gardenWorld(scene, camera) {
  const sunDir = new THREE.Vector3(-.3, .07, -1);
  scene.add(skyDome('#6fa6ee', '#ffd6e6', '#ffd6e6', '#fff0c8', sunDir, .45));
  scene.fog = new THREE.Fog('#ffd3e2', 10, 48);
  scene.add(new THREE.HemisphereLight('#fff1f7', '#577a33', 1.35));
  const sun = new THREE.DirectionalLight('#ffe3bd', 2.5); sun.position.set(-4, 7, 6); scene.add(sun);
  const back = new THREE.DirectionalLight('#ffc6dd', 1.1); back.position.set(2, 3, -8); scene.add(back);

  const hill = (x, z) => sstep(9, 32, Math.hypot(x, z * .8)) * (2.4 * Math.sin(x * .07 + .5) * Math.cos(z * .055) + 1.6) + .02 * Math.sin(x * 2.3 + z * 1.7);
  const ground = new THREE.PlaneGeometry(200, 200, 200, 200).rotateX(-Math.PI / 2), gp = ground.attributes.position, gc = [];
  const r0 = rng(17), g1 = lin('#4f8a31'), g2 = lin('#7aa83d');
  for (let k = 0; k < gp.count; k++) { const x = gp.getX(k), z = gp.getZ(k); gp.setY(k, hill(x, z)); const m = .5 + .5 * Math.sin(x * .9 + z * .6) * Math.cos(z * .4), q = r0() * .12; gc.push(lerp(g1[0], g2[0], m) + q * .02, lerp(g1[1], g2[1], m) - q * .05, lerp(g1[2], g2[2], m)); }
  ground.setAttribute('color', new THREE.Float32BufferAttribute(gc, 3)); ground.computeVertexNormals();
  scene.add(new THREE.Mesh(ground, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 })));

  const uTime = { value: 0 }, mat = gardenMaterial(uTime), G = flowerGeos();
  const stripes = ['#e8233a', '#ff7b22', '#ffd23a', '#ffb38a', '#fff4ec', '#ff8fbf', '#e8358a', '#c74fd8', '#7a5cf0', '#4f8ff0', '#ff6f91', '#ffc2d9'];
  const types = ['rose', 'tulip', 'daisy', 'lily'], bins = { rose: [], tulip: [], daisy: [], lily: [] };
  const r = rng(23), cowAt = new THREE.Vector3(-1.2, 0, -4.6);
  stripes.forEach((hex, si) => {
    const cx = (si - 5.5) * 1.15 + (si < 6 ? -.12 : .12);
    for (let z = 4.5; z > -34;) {
      const step = .27 + Math.abs(z) * .012;
      for (let a = 0; a < 3; a++) {
        const x = cx + (a - 1) * .27 + (r() - .5) * .14, zz = z + (r() - .5) * step * .8;
        if (Math.hypot(x - cowAt.x, zz - cowAt.z) < 1.05) continue;
        const ty = types[Math.min(3, Math.floor(r() * 4.3))], c = new THREE.Color(hex);
        if (r() < .08) c.set(['#ffffff', '#ff5fa2', '#ffe066'][Math.floor(r() * 3)]);
        c.offsetHSL((r() - .5) * .03, (r() - .5) * .1, (r() - .5) * .1);
        if (ty === 'daisy' && r() < .35) c.set('#ffffff');
        bins[ty].push([x, hill(x, zz), zz, r() * 6.28, lerp(.82, 1.18, r()), c]);
      }
      z -= step;
    }
  });
  const dummy = new THREE.Object3D();
  const inst = (geo, list) => {
    const m = new THREE.InstancedMesh(geo, mat, list.length), tint = new Float32Array(list.length * 3);
    list.forEach((p, k) => {
      dummy.position.set(p[0], p[1], p[2]); dummy.rotation.set((r() - .5) * .12, p[3], (r() - .5) * .12); dummy.scale.setScalar(p[4]); dummy.updateMatrix();
      m.setMatrixAt(k, dummy.matrix); tint.set([p[5].r, p[5].g, p[5].b], k * 3);
    });
    geo.setAttribute('aTint', new THREE.InstancedBufferAttribute(tint, 3));
    m.instanceMatrix.needsUpdate = true; m.frustumCulled = false; scene.add(m);
    return m;
  };
  for (const ty of types) inst(G[ty], bins[ty]);
  const grass = [], greens = ['#3f7d2a', '#5b9a35', '#7bb043', '#4c8a2e', '#93be4f'];
  for (let k = 0; k < 7000; k++) {
    const x = (r() - .5) * 19, z = lerp(5.5, -16, r() ** .8);
    grass.push([x, hill(x, z) - .01, z, r() * 6.28, lerp(.55, 1.15, r()), new THREE.Color(greens[k % 5])]);
  }
  inst(G.grass, grass);

  /* blossoms drifting through the air */
  const blossoms = particles(170, [-5, 5, 0, 3.4, -9, 4], { mode: 'fall', size: [.03, .065], speed: [.12, .3], seed: 43, color: '#ffc6dc' });
  scene.add(blossoms);
  const pollen = particles(220, [-4, 4, .2, 2.6, -8, 4], { mode: 'rise', size: [.01, .028], speed: [.04, .1], seed: 41, add: true, color: '#fff1b8' });
  scene.add(pollen);

  const kitty = cat(); kitty.g.position.set(.12, 0, -.9); kitty.g.rotation.y = .35; kitty.g.scale.setScalar(.9); scene.add(kitty.g);
  const moo = cow(); moo.g.position.copy(cowAt); moo.g.rotation.y = -.5; moo.g.scale.setScalar(.78); scene.add(moo.g);

  const cam0 = new THREE.Vector3(0, 2.2, 7.8), cam1 = new THREE.Vector3(.15, 1.75, 3.5), look = new THREE.Vector3(), camP = new THREE.Vector3();
  return {
    update(t) {
      uTime.value = t; pollen.material.uniforms.uTime.value = t;
      blossoms.material.uniforms.uTime.value = t;
      kitty.tail.rotation.y = Math.sin(t * 1.6) * .35; kitty.head.rotation.y = Math.sin(t * .45) * .35;
      const graze = (Math.sin(t * .5) + 1) / 2;
      moo.head.rotation.z = -graze * .7; moo.head.position.y = .66 - graze * .14;
      moo.tail.rotation.x = Math.sin(t * 2.2) * .35;
      const c = ease(t / 12);
      camP.lerpVectors(cam0, cam1, c); camP.x += Math.sin(t * .2) * .25 * sstep(10, 16, t); camP.y += Math.sin(t * .27) * .04;
      camera.position.copy(camP);
      look.set(Math.sin(t * .2) * .2, lerp(.05, .2, c), lerp(-3.6, -2.8, c));
      camera.lookAt(look);
    }
  };
}

const worlds = {};
const builders = { lilies: snowWorld, garden: gardenWorld };
export function prepare(kind, el) { return worlds[kind] || (worlds[kind] = world(el, builders[kind])); }
export function play(kind, el) { prepare(kind, el).play(); }
export function pauseAll() { for (const k in worlds) worlds[k].pause(); }
export function time(kind) { return worlds[kind]?.time; }
export function seek(kind, t) { worlds[kind]?.seek(t); }
