/* GM – Terra dos Dinos · modelos 3D (dinos, crianças, carros, plantas e comidas), todos montados por código.
   Convenção: a frente é +X, o alto é +Y, os pés/rodas ficam em y = 0.
   Dinos usam a mesma medida "s" do desenho antigo; carros têm comprimento 1; crianças têm altura 1. */
'use strict';
const M3 = (() => {
  if (!window.THREE) return null;
  const T = THREE, PI = Math.PI;
  const lim = (v, a, b) => Math.max(a, Math.min(b, v));
  const suave = (a, b, v) => { v = lim((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); };
  const lin = h => new T.Color(h).convertSRGBToLinear();
  let semente = 7;
  const rnd = () => { semente = (semente * 16807) % 2147483647; return semente / 2147483647; };
  const semear = n => { semente = n; };

  /* ---------- ruído e texturas ---------- */
  const hash = (x, y, z = 0) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); };
  function ruido3(x, y, z = 0) {
    const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), f = x - i, g = y - j, h = z - k, s = t => t * t * (3 - 2 * t), u = s(f), v = s(g), w = s(h);
    const m = (a, b, t) => a + (b - a) * t, q = (a, b, c) => hash(i + a, j + b, k + c);
    return m(m(m(q(0, 0, 0), q(1, 0, 0), u), m(q(0, 1, 0), q(1, 1, 0), u), v), m(m(q(0, 0, 1), q(1, 0, 1), u), m(q(0, 1, 1), q(1, 1, 1), u), v), w);
  }
  const fbm = (x, y, z = 0) => ruido3(x, y, z) * .55 + ruido3(x * 2.1, y * 2.1, z * 2.1) * .3 + ruido3(x * 4.3, y * 4.3, z * 4.3) * .15;
  const tela = (w, h = w) => { const k = document.createElement('canvas'); k.width = w; k.height = h; return k; };
  function textura(k, cor = true, rep = true) {
    const t = new T.CanvasTexture(k); if (rep) t.wrapS = t.wrapT = T.RepeatWrapping;
    if (cor) t.encoding = T.sRGBEncoding; t.anisotropy = 4; return t;
  }
  /* Mapa de relevo a partir de uma função de altura que se repete nas bordas */
  function relevo(n, alt, forca) {
    const a = new Float32Array(n * n); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) a[y * n + x] = alt(x / n, y / n);
    const k = tela(n), g = k.getContext('2d'), im = g.createImageData(n, n);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const dx = (a[y * n + (x + 1) % n] - a[y * n + (x + n - 1) % n]) * forca, dy = (a[((y + 1) % n) * n + x] - a[((y + n - 1) % n) * n + x]) * forca, m = 1 / Math.hypot(dx, dy, 1), p = (y * n + x) * 4;
      im.data[p] = (-dx * m * .5 + .5) * 255; im.data[p + 1] = (dy * m * .5 + .5) * 255; im.data[p + 2] = (m * .5 + .5) * 255; im.data[p + 3] = 255;
    }
    g.putImageData(im, 0, 0); return textura(k, false);
  }
  /* Escamas: células irregulares que encaixam nas bordas */
  function celulas(q) {
    const pts = []; for (let j = 0; j < q; j++) for (let i = 0; i < q; i++) pts.push([(i + .15 + hash(i, j) * .7) / q, (j + .15 + hash(j, i, 3) * .7) / q]);
    return (x, y) => {
      const ci = Math.floor(x * q), cj = Math.floor(y * q); let a = 9, b = 9;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        const i = ci + di, j = cj + dj, p = pts[((j + q) % q) * q + (i + q) % q];
        const d = Math.hypot(p[0] + Math.floor(i / q) - x, p[1] + Math.floor(j / q) - y) * q; if (d < a) { b = a; a = d; } else if (d < b) b = d;
      }
      return [a, b];
    };
  }
  let _escamas = null, _agua = null;
  const escamas = () => { if (!_escamas) { const f = celulas(20); _escamas = relevo(256, (x, y) => { const [a, b] = f(x, y); return Math.min(.35, b - a) * 1.5 - a * .25; }, 1.5); } return _escamas; };
  const ondas = () => _agua || (_agua = relevo(128, (x, y) => { let s = 0; for (const [a, b, f] of [[1, 2, 0], [3, -1, 1], [-2, 3, 2], [4, 3, 4], [-5, 2, 5], [2, -6, 3]]) s += Math.sin((x * a + y * b) * 2 * PI + f) / (1 + Math.hypot(a, b) * .5); return s; }, 1.6));

  /* ---------- materiais ---------- */
  const MT = {};
  function mat(cor, tipo = '') {
    const ch = cor + tipo; if (MT[ch]) return MT[ch];
    const o = { color: lin(cor), roughness: .65, metalness: 0, envMapIntensity: .55 };
    let C = T.MeshStandardMaterial;
    if (tipo === 'tinta') { C = T.MeshPhysicalMaterial; Object.assign(o, { roughness: .35, metalness: .15, clearcoat: 1, clearcoatRoughness: .06, envMapIntensity: 1 }); }
    if (tipo === 'metal') Object.assign(o, { roughness: .22, metalness: 1, envMapIntensity: 1.1 });
    if (tipo === 'fosco') Object.assign(o, { roughness: .95, envMapIntensity: .3 });
    if (tipo === 'brilho') Object.assign(o, { roughness: .12, envMapIntensity: 1 });
    if (tipo === 'vidro') Object.assign(o, { roughness: .05, transparent: true, opacity: .32, envMapIntensity: 1.6, depthWrite: false });
    if (tipo === 'luz') Object.assign(o, { emissive: lin(cor), emissiveIntensity: .8 });
    return MT[ch] = new C(o);
  }

  /* ---------- geometria: juntar e suavizar ---------- */
  function suaviza(geo, ang = .75) {       // normais lisas nas curvas, quinas nas dobras fortes
    const g = geo.index ? geo.toNonIndexed() : geo, p = g.attributes.position, n = p.count, fn = [], mapa = new Map(), lim_ = Math.cos(ang);
    const a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3();
    for (let i = 0; i < n; i += 3) { a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1).sub(a); c.fromBufferAttribute(p, i + 2).sub(a); fn.push(b.clone().cross(c)); }
    const ch = i => Math.round(p.getX(i) * 4000) + ',' + Math.round(p.getY(i) * 4000) + ',' + Math.round(p.getZ(i) * 4000);
    for (let i = 0; i < n; i++) { const k = ch(i); if (!mapa.has(k)) mapa.set(k, []); mapa.get(k).push(i / 3 | 0); }
    const nor = new Float32Array(n * 3), un = fn.map(f => f.clone().normalize());
    for (let i = 0; i < n; i++) { const m = un[i / 3 | 0]; a.set(0, 0, 0); for (const f of mapa.get(ch(i))) if (un[f].dot(m) > lim_) a.add(fn[f]); a.normalize(); nor.set([a.x, a.y, a.z], i * 3); }
    g.setAttribute('normal', new T.BufferAttribute(nor, 3)); return g;
  }
  /* Junta todas as peças de um grupo que usam o mesmo material (menos desenhos por quadro). Grupos com userData.move ficam separados. */
  function junta(raiz) {
    raiz.updateMatrixWorld(true); const inv = new T.Matrix4().copy(raiz.matrixWorld).invert(), por = new Map(), fora = [];
    (function anda(o) {
      for (const f of o.children.slice()) {
        if (f.userData.move) { if (o !== raiz) fora.push([f, inv.clone().multiply(f.matrixWorld)]); junta(f); continue; }
        if (f.isMesh) { const l = por.get(f.material) || []; l.push([f.geometry, inv.clone().multiply(f.matrixWorld)]); por.set(f.material, l); }
        anda(f);
      }
    })(raiz);
    for (const f of raiz.children.slice()) if (!f.userData.move) raiz.remove(f);
    for (const [f, m] of fora) { raiz.add(f); m.decompose(f.position, f.quaternion, f.scale); }
    for (const [m, l] of por) {
      const P = [], N = [], V = [], q = new T.Matrix3(), a = new T.Vector3();
      for (const [g0, mx] of l) {
        const g = g0.index ? g0.toNonIndexed() : g0, p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv; q.getNormalMatrix(mx);
        const vira = mx.determinant() < 0;
        for (let i0 = 0; i0 < p.count; i0++) {
          const i = vira ? i0 - i0 % 3 + 2 - i0 % 3 : i0;
          a.fromBufferAttribute(p, i).applyMatrix4(mx); P.push(a.x, a.y, a.z); a.fromBufferAttribute(n, i).applyMatrix3(q).normalize(); N.push(a.x, a.y, a.z); V.push(u ? u.getX(i) : 0, u ? u.getY(i) : 0);
        }
      }
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(V, 2));
      const o = new T.Mesh(g, m); o.castShadow = !m.transparent; o.receiveShadow = true; raiz.add(o);
    }
    return raiz;
  }
  const esf = new T.SphereGeometry(1, 20, 14), esfP = new T.SphereGeometry(1, 10, 7), cone = new T.ConeGeometry(1, 1, 10), cil = new T.CylinderGeometry(1, 1, 1, 20), cubo = new T.BoxGeometry(1, 1, 1);
  function peca(g, m, x, y, z, sx = 1, sy = sx, sz = sx, rx = 0, ry = 0, rz = 0) { const o = new T.Mesh(g, m); o.position.set(x, y, z); o.scale.set(sx, sy, sz); o.rotation.set(rx, ry, rz); return o; }
  const YY = new T.Vector3(0, 1, 0);
  function entre(a, b, r, m, g = cil) { const A = new T.Vector3(...a), B = new T.Vector3(...b), d = B.clone().sub(A), o = new T.Mesh(g, m); o.position.copy(A).add(B).multiplyScalar(.5); o.quaternion.setFromUnitVectors(YY, d.clone().normalize()); o.scale.set(r, d.length(), r); return o; }

  /* Curva suave que passa pelas estações [x, y, meiaLargura, meiaAltura, z] */
  function curva(est, n) {
    const m = est.length - 1, out = [], L = 5;
    for (let i = 0; i <= n; i++) {
      const t = i / n * m, k = Math.min(Math.floor(t), m - 1), f = t - k, a = est[Math.max(0, k - 1)], b = est[k], c = est[k + 1], d = est[Math.min(m, k + 2)], v = [];
      for (let q = 0; q < L; q++) { const [A, B, C, D] = [a[q] || 0, b[q] || 0, c[q] || 0, d[q] || 0]; v.push(.5 * (2 * B + (C - A) * f + (2 * A - 5 * B + 4 * C - D) * f * f + (3 * B - A - 3 * C + D) * f * f * f)); }
      v[2] = Math.max(.002, v[2]); v[3] = Math.max(.002, v[3]); out.push({ t, v });
    }
    return out;
  }
  const naCurva = (est, t) => { const c = curva(est, 60 * (est.length - 1)); return c[Math.round(t * 60)].v; };

  /* ================= DINOS ================= */
  class Malha {      // junta pedaços presos aos ossos
    constructor() { this.p = []; this.n = []; this.u = []; this.c = []; this.si = []; this.sw = []; this.i = []; }
    tubo(est, o) {
      const n = o.n || est.length * 7, seg = o.seg || 24, cs = curva(est, n), base = this.p.length / 3, an = [], G = new T.Vector3();
      const aneis = [cs[0], ...cs, cs[n]]; let comp = 0, raio = 0; cs.forEach(c => raio += (c.v[2] + c.v[3]) / 2); raio /= cs.length;
      const ru = Math.max(1, Math.round(raio * 2 * PI * (o.uv || 4.2)));
      for (let r = 0; r < aneis.length; r++) {
        const q = lim(r - 1, 0, n), A = cs[Math.max(0, q - 1)].v, B = cs[Math.min(n, q + 1)].v, { t, v } = aneis[r], ponta = r === 0 || r === aneis.length - 1;
        let tx = B[0] - A[0], ty = B[1] - A[1]; const m = Math.hypot(tx, ty) || 1; tx /= m; ty /= m;
        if (r > 1 && !ponta) comp += Math.hypot(v[0] - cs[q - 1].v[0], v[1] - cs[q - 1].v[1]);
        for (let j = 0; j <= seg; j++) {
          const a = -PI / 2 + j / seg * 2 * PI, up = Math.sin(a), la = Math.cos(a), k = ponta ? 0 : 1;
          let h = v[3] * up * k; if (up < 0) h *= o.baixo == null ? 1 : o.baixo; else h *= o.cima == null ? 1 : o.cima;
          const w = v[2] * Math.sign(la) * Math.pow(Math.abs(la), o.quad || 1) * k;
          const x = v[0] - ty * h, y = v[1] + tx * h, z = (o.z || 0) + v[4] * (o.z < 0 ? -1 : 1) + w;
          this.p.push(x, y, z); this.u.push(j / seg * ru, comp * (o.uv || 4.2));
          const cor = o.cor(t / (est.length - 1), up, x, y, z); this.c.push(cor.r, cor.g, cor.b); this.peso(o.ossos, t); an.push(0);
        }
      }
      const S = seg + 1; for (let r = 0; r < aneis.length - 1; r++) for (let j = 0; j < seg; j++) { const a = base + r * S + j, b = a + S; this.i.push(a, b, a + 1, a + 1, b, b + 1); }
      this.normais(base, S, aneis.length);
    }
    normais(base, S, aneis) {
      const P = this.p, N = new Float32Array(S * aneis * 3), a = new T.Vector3(), b = new T.Vector3(), g = i => new T.Vector3(P[(base + i) * 3], P[(base + i) * 3 + 1], P[(base + i) * 3 + 2]);
      const V = []; for (let i = 0; i < S * aneis; i++) V.push(g(i));
      const soma = (i, v) => { N[i * 3] += v.x; N[i * 3 + 1] += v.y; N[i * 3 + 2] += v.z; };
      const tri = (i, j, k) => { a.subVectors(V[j], V[i]); b.subVectors(V[k], V[i]); a.cross(b); soma(i, a); soma(j, a); soma(k, a); };
      for (let r = 0; r < aneis - 1; r++) for (let j = 0; j < S - 1; j++) { const x = r * S + j, y = x + S; tri(x, y, x + 1); tri(x + 1, y, y + 1); }
      for (let r = 0; r < aneis; r++) { const x = r * S, y = x + S - 1; for (let q = 0; q < 3; q++) N[x * 3 + q] = N[y * 3 + q] = N[x * 3 + q] + N[y * 3 + q]; }
      for (let i = 0; i < S * aneis; i++) { a.set(N[i * 3], N[i * 3 + 1], N[i * 3 + 2]).normalize(); this.n.push(a.x, a.y, a.z); }
    }
    peso(ossos, t) {      // ossos: [[índice, tInício, tFim]...] em ordem; mistura perto das juntas
      let k = ossos.findIndex(o => t < o[2]); if (k < 0) k = ossos.length - 1;
      const o = ossos[k], b = .42; let j = k, w = 1;
      if (k < ossos.length - 1 && o[2] - t < b) { j = k + 1; w = .5 + .5 * (o[2] - t) / b; } else if (k > 0 && t - o[1] < b) { j = k - 1; w = .5 + .5 * (t - o[1]) / b; }
      this.si.push(o[0], ossos[j][0], 0, 0); this.sw.push(j === k ? 1 : w, j === k ? 0 : 1 - w, 0, 0);
    }
    dura(g, mx, cor, osso, uv = 1) {
      const base = this.p.length / 3, p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv, v = new T.Vector3(), q = new T.Matrix3().getNormalMatrix(mx), f = typeof cor === 'function';
      for (let i = 0; i < p.count; i++) {
        v.fromBufferAttribute(p, i); const k = f ? cor(v.x, v.y, v.z) : cor; v.applyMatrix4(mx); this.p.push(v.x, v.y, v.z); v.fromBufferAttribute(n, i).applyMatrix3(q).normalize(); this.n.push(v.x, v.y, v.z);
        this.u.push((u ? u.getX(i) : 0) * uv, (u ? u.getY(i) : 0) * uv); this.c.push(k.r, k.g, k.b); this.si.push(osso, 0, 0, 0); this.sw.push(1, 0, 0, 0);
      }
      if (g.index) for (let i = 0; i < g.index.count; i++) this.i.push(base + g.index.getX(i)); else for (let i = 0; i < p.count; i++) this.i.push(base + i);
    }
    geo() {
      const g = new T.BufferGeometry(), f = (k, a, n) => g.setAttribute(k, new T.Float32BufferAttribute(a, n));
      f('position', this.p, 3); f('normal', this.n, 3); f('uv', this.u, 2); f('color', this.c, 3); f('skinWeight', this.sw, 4); g.setAttribute('skinIndex', new T.Uint16BufferAttribute(this.si, 4)); g.setIndex(this.i); return g;
    }
  }
  const mtx = (x, y, z, sx, sy, sz, rx = 0, ry = 0, rz = 0) => new T.Matrix4().compose(new T.Vector3(x, y, z), new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz)), new T.Vector3(sx, sy, sz));
  /* cone apontado de a para b */
  const ponta = (a, b, r) => { const A = new T.Vector3(...a), B = new T.Vector3(...b), d = B.clone().sub(A); return new T.Matrix4().compose(A.clone().add(B).multiplyScalar(.5), new T.Quaternion().setFromUnitVectors(YY, d.clone().normalize()), new T.Vector3(r, d.length(), r)); };

  const CRANIO = {
    teropode: { c: [[-.22, 0, .17, .2], [0, .05, .26, .29], [.2, .09, .24, .28], [.42, .07, .18, .25], [.65, .04, .165, .22], [.86, 0, .145, .175], [.97, -.05, .09, .1], [1, -.07, .03, .03]], m: [[-.1, -.09, .17, .17], [.15, -.1, .215, .2], [.5, -.095, .16, .15], [.8, -.095, .135, .12], [.95, -.09, .07, .06]], olho: [.22, .2, .205, .06], dentes: 11 },
    raptor: { c: [[-.25, 0, .14, .16], [0, .05, .2, .23], [.22, .07, .18, .2], [.5, .01, .11, .13], [.8, -.02, .085, .1], [.95, -.04, .07, .075], [1.02, -.06, .03, .03]], m: [[-.1, -.07, .13, .12], [.15, -.07, .16, .13], [.5, -.07, .1, .085], [.8, -.07, .07, .065], [.97, -.07, .03, .03]], olho: [.17, .13, .165, .062], dentes: 9 },
    croco: { c: [[-.15, 0, .11, .13], [.03, .04, .15, .16], [.2, .05, .13, .14], [.45, 0, .08, .085], [.75, -.02, .07, .07], [.92, -.03, .08, .075], [1, -.05, .03, .03]], m: [[-.08, -.05, .11, .1], [.1, -.055, .13, .11], [.45, -.06, .07, .07], [.75, -.065, .06, .055], [.9, -.065, .065, .05], [.97, -.06, .03, .03]], olho: [.13, .11, .12, .042], dentes: 14 },
    pesco: { c: [[-.3, -.03, .2, .22], [0, .08, .27, .3], [.25, .11, .25, .27], [.5, .02, .21, .19], [.8, -.02, .21, .16], [1, -.05, .11, .08]], m: [[-.1, -.07, .2, .15], [.2, -.08, .23, .17], [.6, -.09, .19, .12], [.95, -.09, .1, .06]], olho: [.18, .15, .225, .075] },
    tri: { c: [[-.2, .05, .2, .25], [.1, .05, .24, .25], [.4, 0, .19, .2], [.7, -.05, .11, .16], [.92, -.11, .055, .1], [1.02, -.2, .02, .035]], m: [[-.1, -.1, .18, .14], [.2, -.12, .19, .14], [.6, -.14, .11, .1], [.88, -.17, .05, .05]], olho: [.24, .12, .185, .05] },
    estego: { c: [[-.35, 0, .2, .2], [0, .04, .25, .24], [.3, .03, .2, .19], [.65, -.02, .14, .14], [.95, -.06, .09, .08], [1.03, -.09, .03, .03]], m: [[-.1, -.06, .18, .14], [.3, -.07, .17, .13], [.7, -.09, .11, .08], [.95, -.09, .06, .04]], olho: [.16, .11, .205, .07] },
    anqui: { c: [[-.2, 0, .27, .2], [.05, .05, .35, .27], [.35, .05, .3, .23], [.7, 0, .22, .16], [.95, -.06, .14, .1], [1.02, -.09, .05, .04]], m: [[-.1, -.06, .25, .15], [.3, -.07, .25, .14], [.7, -.09, .17, .09], [.93, -.09, .09, .05]], olho: [.28, .11, .285, .06] },
    pato: { c: [[-.2, 0, .15, .19], [.05, .06, .18, .22], [.3, .02, .15, .16], [.6, -.04, .125, .11], [.85, -.06, .18, .075], [1, -.09, .13, .03]], m: [[-.08, -.07, .14, .14], [.25, -.08, .14, .12], [.6, -.09, .11, .075], [.85, -.09, .15, .045], [.96, -.09, .1, .02]], olho: [.15, .11, .155, .05] },
    ptera: { c: [[-.12, 0, .07, .08], [.02, .02, .1, .11], [.18, .01, .08, .09], [.45, -.02, .045, .05], [.8, -.04, .025, .028], [1.05, -.06, .006, .006]], m: [[-.05, -.03, .07, .06], [.12, -.04, .075, .06], [.5, -.05, .035, .03], [.98, -.065, .005, .006]], olho: [.08, .05, .083, .032] }
  };
  /* corpo: estações da cauda ao pescoço · jun: onde ficam as juntas · pat: [frente?, x, alturaQuadril, grossura, z] */
  const ESP = [
    { cr: 'teropode', k: .43, cor: '#8d6238', bar: '#dcc59a', esp: '#4a2f1c', pad: 'tigre', corpo: [[-1.15, .74, .012, .012], [-.95, .71, .035, .042], [-.7, .67, .065, .085], [-.45, .645, .105, .14], [-.22, .635, .15, .205], [0, .65, .175, .23], [.18, .7, .16, .21], [.32, .78, .13, .165], [.42, .88, .105, .135], [.5, .97, .095, .12]], jun: [1.5, 2.5, 3.6, 6.4, 7.6], bip: [-.06, .64, .115, .1], braco: [.27, .64, .11, .55], sela: [.0, .86], cai: -.75 },
    { cr: 'pesco', k: .25, cor: '#6f8f63', bar: '#d9dcb8', esp: '#3f5a3a', pad: 'manchas', corpo: [[-1.3, .4, .01, .01], [-1.02, .43, .028, .03], [-.76, .49, .052, .06], [-.5, .57, .095, .115], [-.25, .64, .165, .2], [0, .68, .205, .25], [.22, .74, .185, .23], [.36, .92, .11, .14], [.46, 1.14, .078, .09], [.55, 1.35, .06, .07], [.62, 1.49, .054, .062]], jun: [1.5, 2.6, 3.6, 6.4, 8.3], quad: [[-.2, .62, .1, .12], [.19, .68, .092, .12]], sela: [.02, .92], cai: -1.15 },
    { cr: 'tri', k: .44, cor: '#7c7466', bar: '#d8cdb4', esp: '#a85f3c', pad: 'manchas', corpo: [[-.85, .3, .01, .01], [-.68, .36, .035, .04], [-.5, .44, .08, .09], [-.3, .5, .155, .19], [-.08, .535, .205, .25], [.14, .53, .195, .235], [.3, .54, .145, .18], [.4, .55, .115, .14]], jun: [1, 1.7, 2.4, 5.4, 6.2], quad: [[-.2, .46, .098, .12], [.2, .44, .085, .13]], sela: [-.06, .77], cai: -.35 },
    { cr: 'estego', k: .27, cor: '#6d7a45', bar: '#cfcf9d', esp: '#c2622d', pad: 'manchas', corpo: [[-1.0, .47, .01, .01], [-.8, .47, .034, .04], [-.6, .49, .058, .07], [-.38, .53, .105, .15], [-.15, .56, .155, .23], [.08, .5, .15, .21], [.27, .4, .098, .13], [.4, .345, .066, .078], [.5, .33, .056, .064]], jun: [1.3, 2.2, 3, 5.7, 6.9], quad: [[-.2, .54, .09, .1], [.17, .36, .075, .1]], sela: [.12, .7], cai: -.25 },
    { cr: 'anqui', k: .31, cor: '#8a7a55', bar: '#d8c79b', esp: '#5c4a32', pad: 'liso', corpo: [[-.95, .27, .03, .025], [-.75, .275, .038, .036], [-.55, .3, .068, .062], [-.35, .335, .16, .125], [-.1, .35, .26, .175], [.15, .345, .25, .17], [.33, .32, .155, .12], [.45, .31, .11, .1]], jun: [1, 1.7, 2.5, 5.4, 6.2], quad: [[-.22, .28, .075, .17], [.2, .27, .07, .17]], sela: [0, .54], cai: -.2 },
    { cr: 'raptor', k: .29, cor: '#5f7a86', bar: '#e3dcc8', esp: '#27343b', pad: 'tigre', corpo: [[-.98, .63, .008, .008], [-.75, .6, .018, .021], [-.5, .565, .034, .043], [-.28, .54, .062, .09], [-.08, .54, .088, .13], [.1, .57, .088, .122], [.23, .64, .062, .085], [.32, .75, .049, .06], [.38, .84, .046, .055]], jun: [1.4, 2.3, 3, 5.6, 6.8], bip: [-.04, .53, .075, .062], braco: [.17, .54, .065, .95], sela: [0, .66], cai: -.8 },
    { cr: 'pato', k: .4, cor: '#a07a3a', bar: '#ecdcae', esp: '#b8452e', pad: 'tigre', corpo: [[-1.05, .5, .01, .012], [-.82, .505, .028, .055], [-.58, .515, .05, .1], [-.34, .54, .1, .16], [-.1, .58, .15, .215], [.12, .58, .142, .195], [.3, .65, .092, .13], [.43, .79, .06, .08], [.52, .92, .054, .066]], jun: [1.4, 2.3, 3, 5.6, 6.9], bip: [-.1, .56, .105, .09], braco: [.2, .55, .085, 1.25], sela: [0, .79], cai: -.75 },
    { cr: 'croco', k: .52, cor: '#5e6f5c', bar: '#d6cda2', esp: '#b04a2c', pad: 'tigre', corpo: [[-1.2, .57, .012, .014], [-.95, .565, .032, .052], [-.7, .56, .055, .085], [-.42, .565, .095, .14], [-.15, .575, .14, .19], [.1, .59, .135, .18], [.28, .66, .095, .13], [.42, .79, .068, .09], [.52, .9, .06, .072]], jun: [1.5, 2.4, 3.2, 5.6, 6.8], bip: [-.08, .57, .1, .085], braco: [.2, .56, .09, 1.05], sela: [.3, .84], cai: -.8 },
    { cr: 'ptera', k: .62, cor: '#a5683f', bar: '#f0dcb4', esp: '#d8412f', pad: 'liso', voa: 1, corpo: [[-.42, .8, .008, .008], [-.32, .8, .035, .035], [-.15, .81, .075, .08], [.05, .83, .09, .1], [.2, .87, .065, .075], [.32, .95, .045, .05], [.4, 1.02, .042, .046]], jun: [.4, .8, 1.2, 3.6, 4.6], sela: [0, .92], cai: -.8 }
  ];

  const moldes = {};
  function moldeDino(tipo, corU) {
    const ch = tipo + (corU || ''); if (moldes[ch]) return moldes[ch];
    const E = ESP[tipo], pele = new Malha(), duro = new Malha(), OS = [], ix = {};
    const osso = (nome, pai, x, y, z = 0) => { ix[nome] = OS.length; OS.push({ nome, pai: pai == null ? -1 : ix[pai], p: [x, y, z] }); return ix[nome]; };
    const base = lin(corU || E.cor), bar = lin(E.bar), esp = lin(E.esp), esc = base.clone().multiplyScalar(.32), K = new T.Color();
    if (corU) base.lerp(lin('#6d6250'), .12);
    const pinta = (up, x, y, z, forte = 1) => {
      const n = fbm(x * 9 + 3, y * 9, z * 9 + 5), f = fbm(x * 30, y * 30, z * 30);
      K.copy(bar).lerp(base, suave(-.75, -.05, up + (n - .5) * .5));
      let p = 0;
      if (E.pad === 'tigre') p = suave(.35, .7, Math.sin(x * 34 + n * 7 + y * 6)) * suave(-.15, .5, up) * .75;
      if (E.pad === 'manchas') p = suave(.52, .6, fbm(x * 7 + 11, y * 7, z * 7)) * suave(-.3, .3, up) * .55;
      K.lerp(esc, Math.min(1, (p + suave(.5, 1.1, up) * .35) * forte)); K.multiplyScalar(.78 + f * .45); return K;
    };
    /* ossos do corpo */
    const C = E.corpo, J = E.jun, P = t => naCurva(C, t), fimT = C.length - 1, r0 = P((J[2] + J[3]) / 2);
    osso('raiz', null, r0[0], r0[1]);
    for (const [nome, pai, t] of [['c1', 'raiz', J[2]], ['c2', 'c1', J[1]], ['c3', 'c2', J[0]], ['n1', 'raiz', J[3]], ['n2', 'n1', J[4]], ['cab', 'n2', fimT]]) { const p = P(t); osso(nome, pai, p[0], p[1]); }
    pele.tubo(C, { n: C.length * 9, seg: 32, cor: (t, up, x, y, z) => pinta(up, x, y, z), ossos: [[ix.c3, 0, J[0]], [ix.c2, J[0], J[1]], [ix.c1, J[1], J[2]], [ix.raiz, J[2], J[3]], [ix.n1, J[3], J[4]], [ix.n2, J[4], fimT + 1]] });
    /* cabeça */
    const H = CRANIO[E.cr], k = E.k, [hx, hy] = P(fimT), loc = l => l.map(e => [hx + e[0] * k, hy + e[1] * k, e[2] * k, e[3] * k]);
    osso('mand', 'cab', hx + .02 * k, hy - .05 * k);
    const boca = lin('#7a2430'), lingua = lin('#d5707c');
    const bico = E.cr === 'tri' || E.cr === 'ptera' ? lin(E.cr === 'tri' ? '#4b4238' : '#e0a13c') : null;
    pele.tubo(loc(H.c), { n: 40, seg: 28, baixo: .3, uv: 6, cor: (t, up, x, y, z) => { if (up < -.55 && t > .22) return boca; const q = pinta(Math.max(up, .15), x, y, z, .7); return bico && t > (E.cr === 'ptera' ? .5 : .74) ? q.lerp(bico, .85) : q; }, ossos: [[ix.cab, 0, 99]] });
    pele.tubo(loc(H.m), { n: 30, seg: 24, cima: .3, uv: 6, cor: (t, up, x, y, z) => { if (up > .55) return boca; const q = pinta(-.45, x, y, z, .5); return bico && t > .6 ? q.lerp(bico, .8) : q; }, ossos: [[ix.mand, 0, 99]] });
    const mf = H.m[H.m.length - 2]; duro.dura(esfP, mtx(hx + k * mf[0] * .55, hy + (mf[1] + .02) * k, 0, k * mf[0] * .36, k * .035, k * mf[2] * .62), lingua, ix.mand);
    const claro = lin('#f3ead2'), osso_ = lin('#cdbf9f'), garra = lin('#2e2620');
    const alt = (l, x) => { let a = l[0], b = l[l.length - 1]; for (let i = 0; i < l.length - 1; i++) if (x >= l[i][0] && x <= l[i + 1][0]) { a = l[i]; b = l[i + 1]; } const f = lim((x - a[0]) / (b[0] - a[0] || 1), 0, 1); return a.map((v, i) => v + (b[i] - v) * f); };
    if (H.dentes) for (let i = 0; i < H.dentes; i++) for (const s of [-1, 1]) {
      const x = .3 + i / (H.dentes - 1) * .62, a = alt(H.c, x), g = alt(H.m, Math.min(x, .9)), tam = (.05 + .035 * hash(i, 3)) * (E.cr === 'croco' ? .7 : 1);
      duro.dura(cone, ponta([hx + x * k, hy + (a[1] - a[3] * .22) * k, s * a[2] * .86 * k], [hx + (x - .01) * k, hy + (a[1] - a[3] * .22 - tam) * k, s * a[2] * .84 * k], .014 * k), claro, ix.cab);
      if (i % 2) duro.dura(cone, ponta([hx + (x - .03) * k, hy + (g[1] + g[3] * .1) * k, s * g[2] * .8 * k], [hx + (x - .02) * k, hy + (g[1] + g[3] * .1 + tam * .8) * k, s * g[2] * .78 * k], .012 * k), claro, ix.mand);
    }
    for (const s of [-1, 1]) {      // narinas e sobrancelha
      const a = alt(H.c, .88); if (E.cr !== 'ptera') duro.dura(esfP, mtx(hx + .88 * k, hy + (a[1] + a[3] * .55) * k, s * a[2] * .72 * k, .022 * k, .016 * k, .014 * k), garra, ix.cab);
      const o = H.olho; pele.dura(esfP, mtx(hx + (o[0] - .01) * k, hy + (o[1] + o[3] * 1.35) * k, s * (o[2] + .0) * k, o[3] * 1.6 * k, o[3] * .42 * k, o[3] * .6 * k, 0, 0, .1), base.clone().multiplyScalar(.45), ix.cab);
    }
    /* patas */
    const perna = (nome, x, h, g, z, bip) => {
      for (const s of [-1, 1]) {
        const q = h / .6, l = bip ? [[x, 1.08 * h, .35 * g, .45 * g, -.2 * g], [x + .05 * q, .86 * h, .8 * g, 1.2 * g], [x + .13 * q, .58 * h, .56 * g, .8 * g], [x + .02 * q, .36 * h, .34 * g, .42 * g], [x - .06 * q, .21 * h, .26 * g, .29 * g], [x - .03 * q, .1 * h, .27 * g, .27 * g], [x + .0 * q, .02 * h, .3 * g, .32 * g]]
          : [[x, 1.05 * h, .4 * g, .5 * g, -.25 * g], [x + .02, .78 * h, .8 * g, .95 * g], [x + .03, .5 * h, .62 * g, .66 * g], [x + .0, .3 * h, .52 * g, .52 * g], [x - .01, .12 * h, .54 * g, .56 * g], [x, .015, .6 * g, .66 * g]];
        const n = nome + (s > 0 ? 'e' : 'd'), a = l[1], b = l[2], c = l[4]; osso(n, 'raiz', a[0], a[1], s * z); osso(n + '2', n, b[0], b[1], s * z); osso(n + '3', n + '2', c[0], c[1], s * z);
        pele.tubo(l, { n: 34, seg: 18, z: s * z, cor: (t, up, X, Y, Z) => pinta(.35 - t * .3 + (s * (Z - s * z) < 0 ? -.35 : .1), X, Y, Z, 1 - t * .5), ossos: [[ix[n], 0, 2], [ix[n + '2'], 2, 4], [ix[n + '3'], 4, 99]] });
        const fx = l[l.length - 1][0];
        if (bip) for (const d of [-1, 0, 1]) { const an = d * .42, L = (d ? .125 : .155) * q * (g / .115 * .4 + .6), ex = fx + Math.cos(an) * L, ez = s * z + Math.sin(an) * L; pele.dura(esfP, mtx(fx + Math.cos(an) * L * .5, .02, s * z + Math.sin(an) * L * .5, L * .62, .024 * q, .2 * g + .008, 0, -an, 0), base.clone().multiplyScalar(.6), ix[n + '3']); duro.dura(cone, ponta([ex - .01, .024, ez], [ex + .045 * q, .004, ez + Math.sin(an) * .03], .014 * q), garra, ix[n + '3']); }
        else for (const d of [-1, 0, 1]) duro.dura(esfP, mtx(fx + .56 * g * Math.cos(d * .7), .016, s * z + .5 * g * Math.sin(d * .7), .2 * g, .2 * g, .2 * g), osso_, ix[n + '3']);
      }
    };
    if (E.bip) { perna('t', E.bip[0], E.bip[1], E.bip[2], E.bip[3], 1); }
    if (E.quad) { perna('t', ...E.quad[0]); perna('f', ...E.quad[1]); }
    if (E.braco) for (const s of [-1, 1]) {
      const [x, y, z, f] = E.braco, n = 'b' + (s > 0 ? 'e' : 'd'), g = .04 * (.6 + f * .4), l = [[x - .02, y + .04, g * .8, g * 1.2, -.02], [x + .02 * f, y - .05 * f, g, g * 1.1], [x - .0 * f, y - .14 * f, g * .62, g * .66], [x + .08 * f, y - .2 * f, g * .5, g * .5], [x + .12 * f, y - .23 * f, g * .45, g * .4]];
      osso(n, 'raiz', x, y, s * z); pele.tubo(l, { n: 22, seg: 12, z: s * z, cor: (t, up, X, Y, Z) => pinta(.2, X, Y, Z, .7), ossos: [[ix[n], 0, 99]] });
      for (const d of [-1, 0, 1]) duro.dura(cone, ponta([x + .12 * f, y - .23 * f, s * z + d * .016], [x + .17 * f, y - .28 * f, s * z + d * .03], .009), garra, ix[n]);
    }
    /* enfeites de cada espécie */
    const dorso = x => { let m = null; for (const c of curva(C, 120)) if (!m || Math.abs(c.v[0] - x) < Math.abs(m.v[0] - x)) m = c; return m; };
    const deT = t => t < J[0] ? ix.c3 : t < J[1] ? ix.c2 : t < J[2] ? ix.c1 : t < J[3] ? ix.raiz : t < J[4] ? ix.n1 : ix.n2;
    if (tipo === 0 || tipo === 7) for (let i = 0; i < 26; i++) { const d = dorso(-1 + i * .055), v = d.v; if (tipo === 7 && v[0] > -.45) break; duro.dura(cone, ponta([v[0], v[1] + v[3] * .93, 0], [v[0] - .02, v[1] + v[3] + .03, 0], .014), esc.clone().multiplyScalar(1.3), deT(d.t)); }
    if (tipo === 2) {
      const cx = hx - .02, cy = hy + .13, inc = -.62, fr = (x, y, z) => { const r = Math.hypot(y, z), a = Math.atan2(z, y); K.copy(base).lerp(esp, suave(.45, .75, r) * (.55 + .45 * Math.sin(a * 9))); return K.multiplyScalar(.75 + .5 * fbm(y * 6, z * 6, 2)); };
      pele.dura(new T.SphereGeometry(1, 36, 24), mtx(cx - .1, cy + .1, 0, .035, .27, .27, 0, 0, -inc), fr, ix.cab, 6);
      for (let i = 0; i < 15; i++) { const a = (i / 14 - .5) * 4.1, m = mtx(cx - .1, cy + .1, 0, 1, 1, 1, 0, 0, -inc), A = new T.Vector3(0, Math.cos(a) * .255, Math.sin(a) * .255).applyMatrix4(m), B = new T.Vector3(-.01, Math.cos(a) * .305, Math.sin(a) * .305).applyMatrix4(m); duro.dura(cone, ponta(A.toArray(), B.toArray(), .026), osso_, ix.cab); }
      const chifre = (l, z, r) => { for (let s = 0; s < 1; s++) duro.tubo(l, { n: 20, seg: 12, z, cor: t => K.copy(osso_).lerp(garra, suave(.75, 1, t) * .7), ossos: [[ix.cab, 0, 99]] }); };
      for (const s of [-1, 1]) chifre([[hx + .09, hy + .07, .036, .036], [hx + .16, hy + .17, .03, .03, .012], [hx + .27, hy + .25, .018, .018, .02], [hx + .38, hy + .28, .003, .003, .02]], s * .06);
      chifre([[hx + .3, hy + .03, .026, .032], [hx + .32, hy + .08, .017, .02], [hx + .345, hy + .125, .003, .003]], 0);
    }
    if (tipo === 3) {
      const f = new T.Shape(); f.moveTo(-.3, 0); f.quadraticCurveTo(-.62, .42, -.12, 1); f.quadraticCurveTo(.02, 1.1, .1, .98); f.quadraticCurveTo(.6, .45, .32, 0); f.closePath();
      const pl = suaviza(new T.ExtrudeGeometry(f, { depth: .02, bevelEnabled: true, bevelSize: .06, bevelThickness: .05, bevelSegments: 2, curveSegments: 8 }), 1), n = 15;
      for (let i = 0; i < n; i++) { const d = dorso(-.78 + i * .083), v = d.v, h = .05 + .19 * Math.sin(lim((i + 1) / (n + 1), 0, 1) * PI), s = i % 2 ? 1 : -1; pele.dura(pl, mtx(v[0], v[1] + v[3] * .9, s * .028, h * 1.05, h, h * .5, s * .16, 0, .05 - v[0] * .25), (x, y) => { K.copy(base).lerp(esp, suave(.0, .7, y)); return K.multiplyScalar(.75 + .45 * fbm(x * 8, y * 8)); }, deT(d.t), 1.5); }
      for (const [x, s] of [[-.93, 1], [-.93, -1], [-.84, 1], [-.84, -1]]) duro.dura(cone, ponta([x, .48, s * .02], [x - .1, .56, s * .17], .017), claro, ix.c3);
    }
    if (tipo === 4) {
      duro.dura(esf, mtx(-1.0, .27, .05, .1, .07, .085), esp, ix.c3); duro.dura(esf, mtx(-1.0, .27, -.05, .1, .07, .085), esp, ix.c3);
      for (let i = 0; i < 9; i++) for (let j = -2; j <= 2; j++) { const d = dorso(-.5 + i * .1), v = d.v, a = j * .52, r = (.022 + .02 * Math.sin((i + .5) / 9 * PI)) * (j % 2 ? .85 : 1); duro.dura(cone, mtx(v[0] + (j % 2 ? .045 : 0), v[1] + v[3] * Math.cos(a) * .98, v[2] * Math.sin(a), r * 1.35, r * 1.5, r * 1.15, a, 0, 0), K.copy(osso_).lerp(esp, .45).clone(), deT(d.t)); }
      for (let i = 0; i < 7; i++) for (const s of [-1, 1]) { const d = dorso(-.42 + i * .12), v = d.v; duro.dura(cone, ponta([v[0], v[1] - .01, s * v[2] * .93], [v[0] - .035, v[1] + .015, s * (v[2] + .08)], .034), osso_, deT(d.t)); }
      for (const s of [-1, 1]) { duro.dura(cone, ponta([hx - .0, hy + .05, s * .085], [hx - .07, hy + .1, s * .15], .03), osso_, ix.cab); duro.dura(cone, ponta([hx + .02, hy - .03, s * .09], [hx - .03, hy - .07, s * .145], .025), osso_, ix.cab); }
    }
    if (tipo === 5) for (let i = 0; i < 9; i++) { const v = P(fimT - i * .22); for (const z of [-.012, .012]) duro.dura(cone, ponta([v[0] - .01, v[1] + v[3] * .85, z], [v[0] - .1, v[1] + v[3] + .06 - i * .004, z * 2], .013), i % 2 ? lin('#c2452e') : esp, deT(fimT - i * .22)); }
    if (tipo === 6) pele.tubo([[hx + .15, hy + .03, .03, .035], [hx + .05, hy + .12, .036, .046], [hx - .1, hy + .21, .034, .044], [hx - .26, hy + .26, .03, .038], [hx - .36, hy + .25, .008, .01]], { n: 28, seg: 16, uv: 6, cor: (t, up, x, y, z) => pinta(.4, x, y, z, .4).lerp(esp, .25 + .5 * suave(.4, .5, Math.sin(t * 16) * .5 + .5)), ossos: [[ix.cab, 0, 99]] });
    if (tipo === 7) {      // vela do Espino
      const g = new T.BufferGeometry(), p = [], id = [], N = 34, Q = 8; for (const s of [-1, 1]) for (let i = 0; i <= N; i++) for (let j = 0; j <= Q; j++) { const x = -.42 + i / N * .74, v = dorso(x).v, f = Math.pow(Math.sin(lim(i / N, .001, .999) * PI), .55), h = .46 * f * (1 + .02 * Math.sin(i * 2.3)); p.push(v[0], v[1] + v[3] * .75 + j / Q * h, s * (.022 * (1 - j / Q * .85) + .006 * Math.cos(i * PI))); }
      const S = (N + 1) * (Q + 1); for (let l = 0; l < 2; l++) for (let i = 0; i < N; i++) for (let j = 0; j < Q; j++) { const a = l * S + i * (Q + 1) + j, b = a + Q + 1; l ? id.push(a, b, a + 1, a + 1, b, b + 1) : id.push(a, a + 1, b, a + 1, b + 1, b); }
      g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setIndex(id); g.computeVertexNormals();
      duro.dura(g, new T.Matrix4(), (x, y) => { const h = suave(.75, 1.15, y); K.copy(base).lerp(esp, .25 + .6 * h); return K.multiplyScalar(.7 + .5 * Math.pow(Math.abs(Math.sin((x + .42) / .74 * 17 * PI)), .5)); }, ix.raiz);
    }
    if (tipo === 8) {      // crista, asas e pezinhos do Ptera
      pele.tubo([[hx + .06, hy + .05, .02, .035], [hx - .08, hy + .13, .014, .04], [hx - .28, hy + .2, .005, .008]], { n: 16, seg: 12, cor: () => K.copy(esp).multiplyScalar(.9), ossos: [[ix.cab, 0, 99]] });
      for (const s of [-1, 1]) {
        const n = 'a' + (s > 0 ? 'e' : 'd'); osso(n, 'raiz', .08, .85, s * .07); osso(n + '2', n, .16, .86, s * .52);
        const A = [[.12, .07], [.2, .3], [.17, .52], [.0, .85], [-.28, 1.22]], F = [[-.3, .06], [-.3, .3], [-.3, .52], [-.3, .85], [-.29, 1.23]], g = new T.BufferGeometry(), p = [], id = [], cr = (l, t) => { const c = curva(l.map(e => [e[0], e[1], 0, 0]), 24)[t].v; return [c[0], c[1]]; };
        for (let i = 0; i <= 24; i++) { const a = cr(A, i), b = cr(F, i), con = .09 * Math.abs(Math.sin(i / 24 * PI * 2)); for (let j = 0; j <= 6; j++) { const f = j / 6; p.push(a[0] + (b[0] + con - a[0]) * f, .85 + .03 * Math.sin(f * PI), s * (a[1] + (b[1] - a[1]) * f)); } }
        for (let i = 0; i < 24; i++) for (let j = 0; j < 6; j++) { const a = i * 7 + j, b = a + 7; s > 0 ? id.push(a, a + 1, b, a + 1, b + 1, b) : id.push(a, b, a + 1, a + 1, b, b + 1); }
        g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setIndex(id); g.computeVertexNormals();
        const b0 = duro.p.length / 3; duro.dura(g, new T.Matrix4(), (x, y, z) => K.copy(base).lerp(bar, .35 + .3 * Math.abs(z)).multiplyScalar(.75 + .4 * fbm(x * 8, z * 8)), ix[n]);
        for (let i = b0; i < duro.p.length / 3; i++) { const z = Math.abs(duro.p[i * 3 + 2]), w = suave(.42, .62, z); duro.si[i * 4 + 1] = ix[n + '2']; duro.sw[i * 4] = 1 - w; duro.sw[i * 4 + 1] = w; }
        const bz = A.map((e, i) => [e[0], .86, .02 - i * .0036, .02 - i * .0036]);      // osso da asa
        for (let i = 0; i < 4; i++) { const mm = ponta([A[i][0], .855, s * A[i][1]], [A[i + 1][0], .855, s * A[i + 1][1]], bz[i][2]); pele.dura(cil, mm, base.clone().multiplyScalar(.6), i < 2 ? ix[n] : ix[n + '2']); }
        for (const d of [-1, 0, 1]) duro.dura(cone, ponta([.17, .855, s * (.52 + d * .015)], [.24, .83, s * (.52 + d * .03)], .008), garra, ix[n + '2']);
        duro.dura(cone, ponta([-.25, .77, s * .035], [-.42, .68, s * .05], .02), base.clone().multiplyScalar(.6), ix.raiz);
      }
    }
    return moldes[ch] = { pele: pele.geo(), duro: duro.geo(), ossos: OS, ix, E, tipo, olho: [H.olho[0] * k, H.olho[1] * k, H.olho[2] * k, H.olho[3] * k], pal: base.clone().multiplyScalar(.6), bocaP: [hx + k * .8, hy - .06 * k] };
  }
  let _pele = null, _duro = null; const _olho = {};
  const matPele = () => _pele || (_pele = new T.MeshStandardMaterial({ vertexColors: true, skinning: true, roughness: .62, normalMap: escamas(), normalScale: new T.Vector2(.75, .75), envMapIntensity: .5 }));
  const matDuro = () => _duro || (_duro = new T.MeshStandardMaterial({ vertexColors: true, skinning: true, roughness: .42, side: T.DoubleSide, envMapIntensity: .6 }));
  function matOlho(cor, fenda) {
    const ch = cor + fenda; if (_olho[ch]) return _olho[ch];
    const k = tela(256, 128), g = k.getContext('2d'), x = 64, y = 64; g.fillStyle = fenda ? '#efe3c0' : '#f7f4ee'; g.fillRect(0, 0, 256, 128);
    const R = fenda ? 27 : 19, q = g.createRadialGradient(x, y, 3, x, y, R); q.addColorStop(0, '#fff3b0'); q.addColorStop(.35, cor); q.addColorStop(.85, cor); q.addColorStop(1, '#1b120a'); g.fillStyle = q; g.beginPath(); g.arc(x, y, R, 0, 7); g.fill();
    g.strokeStyle = 'rgba(40,20,0,.35)'; for (let i = 0; i < 30; i++) { const a = i / 30 * 2 * PI; g.beginPath(); g.moveTo(x + Math.cos(a) * R * .4, y + Math.sin(a) * R * .4); g.lineTo(x + Math.cos(a) * R * .9, y + Math.sin(a) * R * .9); g.stroke(); }
    g.fillStyle = '#080504'; g.beginPath(); g.ellipse(x, y, fenda ? 8.5 : 9, fenda ? 17 : 9, 0, 0, 7); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(x + 6, y - 9, 4, 0, 7); g.fill();
    return _olho[ch] = new T.MeshStandardMaterial({ map: textura(k, true, false), roughness: .06, envMapIntensity: 1.1 });
  }
  const globo = new T.SphereGeometry(1, 20, 14), palp = new T.SphereGeometry(1.1, 18, 10, 0, 2 * PI, 0, PI * .5);
  function novoDino(tipo, cor) {
    const Mo = moldeDino(tipo, cor), g = new T.Group(), B = Mo.ossos.map(() => new T.Bone());
    Mo.ossos.forEach((o, i) => { const pai = o.pai >= 0 ? Mo.ossos[o.pai].p : [0, 0, 0]; B[i].position.set(o.p[0] - pai[0], o.p[1] - pai[1], o.p[2] - pai[2]); (o.pai >= 0 ? B[o.pai] : g).add(B[i]); });
    g.updateMatrixWorld(true); const sk = new T.Skeleton(B);
    for (const [ge, m] of [[Mo.pele, matPele()], [Mo.duro, matDuro()]]) { const s = new T.SkinnedMesh(ge, m); s.bind(sk, new T.Matrix4()); s.frustumCulled = false; s.castShadow = true; s.receiveShadow = true; g.add(s); }
    const b = n => B[Mo.ix[n]], cab = b('cab'), o = Mo.olho, pals = [], mp = new T.MeshStandardMaterial({ color: Mo.pal, roughness: .7 });
    for (const s of [-1, 1]) {
      const e = new T.Mesh(globo, matOlho(tipo === 1 || tipo === 2 || tipo === 4 ? '#7a4a1c' : '#e0941b', 1)); e.scale.setScalar(o[3] * 1.3); e.position.set(o[0], o[1], s * o[2] * .93); e.rotation.y = s > 0 ? .32 : PI - .32; cab.add(e);      // a íris olha para o lado e um pouco à frente
      const p = new T.Mesh(palp, mp); e.add(p); pals.push(p);
    }
    const y0 = b('raiz').position.y, E = Mo.E, barriga = Math.max(...E.corpo.map(c => c[3])), quad = !!E.quad;
    const d = { g, tipo, E, osso: b, bocaP: Mo.bocaP };
    /* Pose: t = tempo; o = { anda 0..1, boca 0..1, dorme 0..1, olha (vira a cabeça), corre } */
    d.pose = (t, o = {}) => {
      const an = +(o.anda || 0), bo = o.boca || 0, dr = o.dorme || 0, ph = o.fase != null ? o.fase : t * 9, f = tipo * 1.7;
      const r = b('raiz'), resp = Math.sin(t * (dr > .5 ? 1.4 : 2.2) + f);
      r.position.y = y0 * (1 + .008 * resp) + an * Math.abs(Math.sin(ph)) * .025 - dr * Math.max(0, y0 - barriga - .03); r.scale.set(1, 1 + .012 * resp, 1 + .02 * resp); r.rotation.set(an * Math.sin(ph) * .03, 0, (quad ? 0 : -.03 * an) + (o.pula || 0) * .25);
      for (const [n, k] of [['c1', 1], ['c2', 1.5], ['c3', 2]]) b(n).rotation.set(0, (Math.sin(t * (dr > .5 ? .6 : 1.6) + f - k) * .1 + an * Math.sin(ph - k) * .07) * k * .8 + dr * .35, -dr * .06 * k + (E.voa ? 0 : .03 * Math.sin(t * 1.1 + k)));
      const ol = (o.olha || 0) + Math.sin(t * .55 + f) * .12 * (1 - dr), cai = E.cai * dr;
      b('n1').rotation.set(0, ol * .5, cai * .55 + an * Math.sin(ph * 2) * .025 + bo * .05); b('n2').rotation.set(0, ol * .5, cai * .55 + (tipo === 1 ? Math.sin(t * .8) * .04 : 0));
      cab.rotation.set(0, ol * .5, -cai * .8 + bo * .16 - an * Math.sin(ph * 2) * .02); b('mand').rotation.z = .085 - bo * .62 - .015 * resp;
      const anda2 = (n, fz, s) => { const a = Math.sin(ph + fz), c = Math.max(0, Math.cos(ph + fz)); let h = a * .5 * an, j = -c * .75 * an; if (!quad) h *= 1.1; h += dr * (quad ? 1.0 : .9); j -= dr * (quad ? 2.1 : 1.75); b(n).rotation.set(0, 0, h); b(n + '2').rotation.z = j; b(n + '3').rotation.z = -(h + j) * (dr > .1 ? 1 : .8); };
      if (E.bip) { anda2('te', 0); anda2('td', PI); }
      if (quad) { anda2('te', 0); anda2('td', PI); anda2('fe', PI * .55); anda2('fd', PI * 1.55); }
      if (E.braco) for (const [n, k] of [['be', 0], ['bd', 1]]) b(n).rotation.z = Math.sin(t * 2.3 + k * 2) * .12 + (o.braco || 0) + bo * .3;
      if (E.voa) { const q = o.plana ? .35 : 1, w = Math.sin(t * 7) * .55 * q * (1 - dr), w2 = Math.sin(t * 7 - .9) * .5 * q * (1 - dr); r.position.y += -Math.sin(t * 7) * .035 * q; for (const [n, s] of [['ae', -1], ['ad', 1]]) { b(n).rotation.x = s * (w + .12); b(n + '2').rotation.x = s * w2; } }
      const pisca = dr > .5 ? 1 : ((t + f) % 3.7 < .16 ? 1 : 0); for (const p of pals) p.rotation.x = 0, p.rotation.z = 0, p.scale.set(1, pisca ? 1 : .5, 1), p.position.y = pisca ? -.35 : .42, p.visible = true, p.scale.y = pisca ? 1.35 : .55;
    };
    d.pose(0); return d;
  }

  /* ================= CRIANÇAS ================= */
  /* pilha de elipses na vertical: [y, rx, rz, cz] */
  function pilha(est, seg = 20) {
    const p = [], id = [], cs = curva(est.map(e => [e[0], e[3] || 0, e[1], e[2]]), est.length * 5), n = cs.length;
    const an = [[cs[0].v, 0], ...cs.map(c => [c.v, 1]), [cs[n - 1].v, 0]];
    for (const [v, k] of an) for (let j = 0; j <= seg; j++) { const a = j / seg * 2 * PI; p.push(Math.cos(a) * v[2] * k, v[0], v[1] + Math.sin(a) * v[3] * k); }
    for (let r = 0; r < an.length - 1; r++) for (let j = 0; j < seg; j++) { const a = r * (seg + 1) + j, b = a + seg + 1; id.push(a, b, a + 1, a + 1, b, b + 1); }
    const sobe = est[est.length - 1][0] > est[0][0]; if (!sobe) for (let i = 0; i < id.length; i += 3) [id[i], id[i + 1]] = [id[i + 1], id[i]];
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setIndex(id); return suaviza(g, 1.2);
  }
  const gau = (v, x, y, z, r) => Math.exp(-((v.x - x) ** 2 + (v.y - y) ** 2 + (v.z - z) ** 2) / (r * r));
  function formaCabeca(v) {       // v = direção; devolve o ponto na superfície da cabeça de criança
    const s = v.clone(); let x = s.x * .87, y = s.y * 1.02, z = s.z * .95; const b = suave(.1, -1, s.y);
    x *= 1 - .13 * b; z *= 1 - .1 * b; y *= 1 - .07 * b; if (s.z > 0) z *= 1 - .05 * suave(.7, 1, s.z);
    const ch = gau(s, .48, -.32, .8, .34) + gau(s, -.48, -.32, .8, .34), na = gau(s, 0, -.19, .98, .13), na2 = gau(s, .1, -.24, .97, .08) + gau(s, -.1, -.24, .97, .08), so = gau(s, .36, .0, .93, .19) + gau(s, -.36, .0, .93, .19), qx = gau(s, 0, -.8, .6, .25), la = gau(s, 0, -.5, .87, .16);
    x += s.x * .1 * ch; z += .07 * ch + .1 * na + .03 * na2 - .035 * so + .04 * qx + .04 * la + .02 * gau(s, 0, .3, .95, .4); return new T.Vector3(x, y, z);
  }
  function rostoTex(pele, cab) {
    const k = tela(1024, 512), g = k.getContext('2d'); g.fillStyle = pele; g.fillRect(0, 0, 1024, 512);
    const X = u => 256 + u * 163, Y = y => Math.acos(lim(y, -1, 1)) / PI * 512;
    const man = (x, y, r, cor) => { const q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, cor); q.addColorStop(1, 'rgba(255,120,100,0)'); g.fillStyle = q; g.fillRect(x - r, y - r, r * 2, r * 2); };
    for (const s of [-1, 1]) { man(X(s * .58), Y(-.3), 46, 'rgba(238,95,80,.42)'); man(X(s * .38), Y(-.02), 40, 'rgba(150,75,50,.14)'); }
    man(X(0), Y(-.24), 20, 'rgba(235,100,85,.28)');
    const by = Y(-.47); g.lineCap = 'round';      // boca sorrindo
    g.fillStyle = '#7c2a2c'; g.beginPath(); g.moveTo(X(-.36), by - 9); g.quadraticCurveTo(X(0), by + 5, X(.36), by - 9); g.quadraticCurveTo(X(0), by + 50, X(-.36), by - 9); g.fill();
    g.fillStyle = '#fffaf2'; g.beginPath(); g.moveTo(X(-.25), by - 4); g.quadraticCurveTo(X(0), by + 5, X(.25), by - 4); g.quadraticCurveTo(X(0), by + 20, X(-.25), by - 4); g.fill();
    g.strokeStyle = 'rgba(120,60,50,.22)'; g.lineWidth = 1.5; for (let i = -3; i <= 3; i++) { g.beginPath(); g.moveTo(X(i * .065), by); g.lineTo(X(i * .065), by + 10); g.stroke(); }
    g.strokeStyle = '#cf7f70'; g.lineWidth = 4; g.beginPath(); g.moveTo(X(-.36), by - 9); g.quadraticCurveTo(X(0), by + 50, X(.36), by - 9); g.stroke(); g.lineWidth = 3; g.strokeStyle = '#c97a6a'; g.beginPath(); g.moveTo(X(-.36), by - 9); g.quadraticCurveTo(X(0), by + 4, X(.36), by - 9); g.stroke();
    g.strokeStyle = cab; g.lineWidth = 2;      // sobrancelhas, fio a fio
    for (const s of [-1, 1]) for (let i = 0; i < 26; i++) { const f = i / 25, x = X(s * (.2 + f * .36)), y = Y(.3 + .06 * Math.sin(f * 2.9)); g.globalAlpha = .5; g.beginPath(); g.moveTo(x, y + 4); g.lineTo(x + s * 8, y - 5); g.stroke(); }
    g.globalAlpha = 1; const t = textura(k, true, false); return t;
  }
  function fiosTex(cor) {
    const k = tela(256), g = k.getContext('2d'); g.fillStyle = cor; g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 900; i++) { g.strokeStyle = i % 3 ? `rgba(0,0,0,${.05 + rnd() * .1})` : `rgba(255,225,180,${.02 + rnd() * .06})`; g.lineWidth = .7 + rnd() * 1.4; const x = rnd() * 256; g.beginPath(); g.moveTo(x, 0); g.bezierCurveTo(x + 6, 80, x - 6, 170, x + 3, 256); g.stroke(); }
    const t = textura(k); t.repeat.set(3, 1); return t;
  }
  function letraTex(l, fundo, cor) { const k = tela(128), g = k.getContext('2d'); g.fillStyle = fundo; g.fillRect(0, 0, 128, 128); g.fillStyle = '#fff'; g.beginPath(); g.arc(64, 64, 54, 0, 7); g.fill(); g.fillStyle = cor; g.font = '900 84px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(l, 64, 69); return textura(k, true, false); }
  function tecidoTex(cor, listra) { const k = tela(128), g = k.getContext('2d'); g.fillStyle = cor; g.fillRect(0, 0, 128, 128); if (listra) { g.fillStyle = 'rgba(255,255,255,.9)'; g.fillRect(0, 54, 128, 14); g.fillRect(0, 78, 128, 6); } for (let i = 0; i < 128; i += 3) { g.fillStyle = 'rgba(0,0,0,.05)'; g.fillRect(i, 0, 1, 128); g.fillRect(0, i, 128, 1); } return textura(k); }
  /* v = { pele, cabelo, penteado: 'ponta'|'cachos'|'liso'|'espetado', camisa, chapeu: 0 boné, 1 capacete, 2 dino, 3 explorador, 4 nada, letra } */
  function novaCrianca(v) {
    semear(v.letra === 'M' ? 77 : 41);
    const g = new T.Group(), dentro = new T.Group(); dentro.rotation.y = PI / 2; g.add(dentro);
    const pele = new T.MeshStandardMaterial({ color: lin(v.pele), roughness: .58, envMapIntensity: .45 }), rosto = new T.MeshStandardMaterial({ map: rostoTex(v.pele, v.cabelo), roughness: .55, envMapIntensity: .45 });
    const fios = new T.MeshStandardMaterial({ map: fiosTex(v.cabelo), roughness: .5, envMapIntensity: .7 }), cam = new T.MeshStandardMaterial({ map: tecidoTex(v.camisa, 1), roughness: .9, envMapIntensity: .3 }), jeans = new T.MeshStandardMaterial({ map: tecidoTex('#3d5a80'), roughness: .92, envMapIntensity: .3 });
    const tenis = mat('#f2f2f2'), sola = mat(v.camisa), meia = mat('#ffffff', 'fosco');
    const junt = (x, y, z, pai = dentro) => { const j = new T.Group(); j.position.set(x, y, z); j.userData.move = 1; pai.add(j); return j; };
    const corpo = junt(0, .4, 0), cabeca = junt(0, .345, 0, corpo);
    const tr = new T.Mesh(pilha([[-.03, .085, .066], [.04, .092, .072, .006], [.14, .09, .068, .008], [.23, .1, .062, .002], [.29, .094, .052, -.004], [.325, .05, .042, -.004], [.335, .036, .034, -.002]]), cam); { const u = tr.geometry.attributes.position, w = []; for (let i = 0; i < u.count; i++) w.push(Math.atan2(u.getZ(i), u.getX(i)) / PI * 2, u.getY(i) * 3.2); tr.geometry.setAttribute('uv', new T.Float32BufferAttribute(w, 2)); } corpo.add(tr);
    corpo.add(new T.Mesh(pilha([[.31, .033, .032], [.36, .03, .03], [.4, .034, .034]]), pele)); corpo.add(new T.Mesh(pilha([[-.075, .08, .066], [-.03, .092, .073], [.0, .091, .072]]), jeans));
    const memb = [];
    for (const s of [-1, 1]) {
      const br = junt(s * .1, .285, 0, corpo), an = junt(0, -.125, 0, br); br.add(new T.Mesh(pilha([[.02, .022, .03], [0, .037, .04], [-.05, .038, .04], [-.085, .04, .041]]), cam)); br.add(new T.Mesh(pilha([[-.06, .027, .028], [-.12, .023, .024], [-.14, .022, .022]]), pele));
      an.add(new T.Mesh(pilha([[.015, .021, .021], [-.04, .023, .023], [-.1, .016, .017]]), pele)); an.add(peca(esf, pele, 0, -.125, .004, .021, .03, .026)); for (let d = 0; d < 4; d++) an.add(peca(esfP, pele, 0, -.15, -.015 + d * .0115, .0075, .02, .0068)); an.add(peca(esfP, pele, 0, -.12, .028, .0075, .017, .0075, -.7));
      const pe = junt(s * .046, .375, 0), ca = junt(0, -.17, 0, pe); pe.add(new T.Mesh(pilha([[.03, .042, .056], [-.03, .05, .056], [-.1, .046, .052], [-.15, .05, .054], [-.155, .046, .05]]), jeans)); pe.add(new T.Mesh(pilha([[-.13, .032, .034], [-.18, .029, .03]]), pele));
      ca.add(new T.Mesh(pilha([[.01, .029, .03], [-.05, .031, .033, -.004], [-.12, .021, .022]]), pele)); ca.add(new T.Mesh(pilha([[-.11, .025, .026], [-.155, .024, .025]]), meia));
      ca.add(peca(esf, tenis, 0, -.172, .018, .032, .027, .058)); ca.add(peca(esf, tenis, 0, -.16, -.012, .028, .03, .03)); ca.add(peca(esf, sola, 0, -.192, .018, .035, .012, .063)); for (let i = 0; i < 3; i++) ca.add(peca(cubo, sola, 0, -.15 - i * .006, .02 + i * .013, .03, .004, .005, .4)); memb.push({ s, br, an, pe, ca });
    }
    /* cabeça */
    cabeca.scale.setScalar(1.26); const R = .128, cy = .135, gc = new T.SphereGeometry(1, 72, 54); { const p = gc.attributes.position, w = new T.Vector3(); for (let i = 0; i < p.count; i++) { w.fromBufferAttribute(p, i).normalize(); const q = formaCabeca(w).multiplyScalar(R); p.setXYZ(i, q.x, q.y + cy, q.z); } const uv = gc.attributes.uv.array.slice(), ng = gc.toNonIndexed(), u2 = ng.attributes.uv; const s = suaviza(ng, 2); s.setAttribute('uv', u2); cabeca.add(new T.Mesh(s, rosto)); }
    const sup = (x, y, z, k = 1) => { const q = formaCabeca(new T.Vector3(x, y, z).normalize()).multiplyScalar(R * k); q.y += cy; return q; };
    const olhos = [];
    for (const s of [-1, 1]) {
      const q = sup(s * .37, -.03, .93, .9), e = junt(q.x, q.y, q.z, cabeca), b = peca(globo, matOlho(v.letra === 'M' ? '#5b3517' : '#6e4420', 0), 0, 0, 0, .029); b.rotation.y = s * .1; e.add(b);
      const lp = junt(0, 0, 0, e); lp.add(peca(new T.SphereGeometry(1, 18, 10, 0, 2 * PI, 0, PI * .36), pele, 0, 0, 0, .0306)); olhos.push(lp); lp.rotation.x = -.35;
      e.add(peca(new T.SphereGeometry(1, 16, 8, 0, 2 * PI, PI * .76, PI * .24), pele, 0, 0, 0, .0302));
      const o = sup(s, -.08, -.08, .98); cabeca.add(peca(esf, pele, o.x + s * .006, o.y, o.z, .011, .03, .02, .1, s * .35, 0)); cabeca.add(peca(esfP, mat('#c98f78', 'fosco'), o.x + s * .013, o.y, o.z + .004, .006, .017, .01, .1, s * .35, 0));
    }
    /* cabelo */
    const nada = v.chapeu === 4, linha = (x, y, z) => { const f = suave(-.1, .6, z), l = suave(.45, .8, Math.abs(x)); let h = -.5 + f * (v.penteado === 'liso' ? .82 : .98); h = h * (1 - l * f) + l * f * .12; return y - h; };
    const gh = new T.SphereGeometry(1, 72, 48); { const p = gh.attributes.position, w = new T.Vector3(); for (let i = 0; i < p.count; i++) { w.fromBufferAttribute(p, i).normalize(); const d = linha(w.x, w.y, w.z), a = Math.atan2(w.z, w.x), vol = (v.penteado === 'cachos' ? .1 : .085) + .022 * Math.sin(a * 23 + w.y * 5) * (v.penteado === 'cachos' ? 0 : 1) + .03 * ruido3(w.x * 6 + 9, w.y * 6, w.z * 6), k = d > 0 ? 1 + vol * suave(0, .16, d) * (nada ? 1.15 : .8) : .93, q = formaCabeca(w).multiplyScalar(R * k); p.setXYZ(i, q.x, q.y + cy, q.z); } cabeca.add(new T.Mesh(suaviza(gh.toNonIndexed(), 1.4), fios)); const u = gh.toNonIndexed().attributes.uv; cabeca.children[cabeca.children.length - 1].geometry.setAttribute('uv', u); }
    const mecha = (x, y, z, dx, dy, dz, r) => { const a = sup(x, y, z, 1.02), b = a.clone().add(new T.Vector3(dx, dy, dz)); cabeca.add(entre(a.toArray(), b.toArray(), r, fios, cone)); };
    const topoLivre = y => nada || y < .3;
    if (v.penteado === 'cachos') for (let i = 0; i < 230; i++) { const y = 1 - 1.55 * (i + .5) / 230, r = Math.sqrt(1 - y * y), a = i * 2.39996, x = Math.cos(a) * r, z = Math.sin(a) * r; if (linha(x, y, z) < .06 || !topoLivre(y)) continue; const q = sup(x, y, z, 1.1), t = .013 + .008 * rnd(); cabeca.add(peca(esfP, fios, q.x, q.y, q.z, t * 1.25, t, t * 1.25, rnd() * 3, rnd() * 3)); }
    else if (nada) for (let i = 0; i < (v.penteado === 'liso' ? 0 : 60); i++) { const a = rnd() * 2 * PI, y = .45 + rnd() * .55, r = Math.sqrt(1 - y * y), x = Math.cos(a) * r, z = Math.sin(a) * r; if (linha(x, y, z) < .05) continue; const e = v.penteado === 'espetado' ? .06 : v.penteado === 'ponta' ? .035 : .015; mecha(x, y, z, x * .02 + (v.penteado === 'ponta' ? .02 : 0), e * (.6 + rnd() * .6) * y, z * .02 + (v.penteado === 'ponta' ? .025 : 0), .016); }
    if (!nada) for (let i = 0; i < 9; i++) { const x = (i - 4) * .12; mecha(x, .5, .85, .006 * (i % 3 - 1), -.03 - .008 * (i % 2), .008, .0105); }      // franjinha embaixo do boné
    /* chapéu */
    const corC = v.corChapeu || v.camisa, tc = new T.MeshStandardMaterial({ color: lin(corC), roughness: .85, envMapIntensity: .35 }), topo = (r, th, m, y = .012) => { const o = new T.Mesh(new T.SphereGeometry(r, 36, 18, 0, 2 * PI, 0, th), m); o.position.y = cy + y; o.scale.set(.97, 1, 1.04); cabeca.add(o); return o; };
    if (v.chapeu === 0 || v.chapeu === 2) { topo(.147, PI * .44, tc); }
    if (v.chapeu === 0) {
      const s = new T.Shape(); s.moveTo(-.118, 0); s.bezierCurveTo(-.12, .13, .12, .13, .118, 0); s.quadraticCurveTo(0, .06, -.118, 0); const ab = suaviza(new T.ExtrudeGeometry(s, { depth: .004, bevelEnabled: true, bevelSize: .003, bevelThickness: .003, bevelSegments: 2, curveSegments: 16 }), 1), p = ab.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) - p.getX(i) ** 2 * -2.2); const o = new T.Mesh(suaviza(ab, 1), tc); o.rotation.x = PI / 2 + .12; o.position.set(0, cy + .062, .088); cabeca.add(o); cabeca.add(peca(esfP, tc, 0, cy + .16, 0, .012, .006, .012));
      const l = new T.Mesh(new T.CircleGeometry(.036, 24), new T.MeshStandardMaterial({ map: letraTex(v.letra, corC, corC), roughness: .8 })); l.position.set(0, cy + .094, .1345); l.rotation.x = -.62; cabeca.add(l);
    }
    if (v.chapeu === 1) { const m = new T.MeshPhysicalMaterial({ color: lin(corC), roughness: .3, clearcoat: 1, clearcoatRoughness: .05, envMapIntensity: 1 }), h = new T.Mesh(new T.SphereGeometry(.163, 40, 28, PI * .5 + .95, 2 * PI - 1.9, 0, PI * .7), m); h.position.y = cy; cabeca.add(h); topo(.163, PI * .32, m, 0).scale.set(1, 1, 1); const vi = new T.Mesh(new T.SphereGeometry(.166, 30, 12, PI * .5 - 1.0, 2.0, PI * .24, PI * .12), mat('#223', 'brilho')); vi.rotation.y = PI; vi.rotation.y = 0; vi.position.y = cy; cabeca.add(vi); for (const x of [-.03, .03]) cabeca.add(peca(cubo, mat('#ffffff', 'brilho'), x, cy + .146, .0, .012, .042, .17)); }
    if (v.chapeu === 2) { const es = mat('#f6c945'); for (let i = 0; i < 6; i++) { const a = -.5 + i * .42, y = Math.cos(a), z = -Math.sin(a); cabeca.add(entre([0, cy + .012 + y * .14, z * .145], [0, cy + .012 + y * .195, z * .2], .022, es, cone)); } for (const s of [-1, 1]) { cabeca.add(peca(globo, matOlho('#e0941b', 1), s * .055, cy + .13, .085, .022).rotateY(-PI / 2 + PI / 2)); cabeca.add(peca(cone, mat('#ffffff'), s * .03, cy + .045, .135, .009, -.028, .009)); cabeca.add(peca(cone, mat('#ffffff'), s * .075, cy + .045, .112, .009, -.028, .009)); } }
    if (v.chapeu === 3) { const ca = new T.MeshStandardMaterial({ color: lin('#a07c4c'), roughness: .9, envMapIntensity: .3 }); topo(.146, PI * .42, ca, .02).scale.set(.95, 1.02, 1.02); const ab = new T.Mesh(new T.TorusGeometry(.18, .042, 10, 40), ca); ab.rotation.x = PI / 2; ab.scale.z = .16; ab.position.y = cy + .058; cabeca.add(ab); const f = new T.Mesh(new T.TorusGeometry(.139, .009, 8, 36), mat('#4a2f1a')); f.rotation.x = PI / 2; f.scale.z = 1.5; f.position.y = cy + .072; cabeca.add(f); }
    junta(dentro);
    const c = { g, cabeca, corpo };
    /* o = { anda 0..1, senta, acena, pula, olha } */
    c.pose = (t, o = {}) => {
      const an = +(o.anda || 0), ph = o.fase != null ? o.fase : t * 9, S = o.senta ? 1 : 0;
      for (const m of memb) {
        const q = m.s > 0 ? 0 : PI, a = Math.sin(ph + q); m.pe.rotation.set(-a * .65 * an - S * 1.45, 0, S ? m.s * (o.monta ? .75 : .1) : 0); m.pe.visible = !(S && !o.monta); m.ca.rotation.x = Math.max(0, Math.cos(ph + q)) * .9 * an + S * 1.35;
        m.br.rotation.set(a * .6 * an - S * (o.monta ? .8 : 1.05) - (o.alto || 0) * 2.7, 0, m.s * (.12 + .05 * Math.sin(t * 2) + (o.alto || 0) * .25)); m.an.rotation.x = -.25 - .5 * an - S * .25;
        if (o.acena && m.s > 0) { m.br.rotation.set(-.2, 0, 2.5 + Math.sin(t * 9) * .25); m.an.rotation.set(-.1, 0, Math.sin(t * 9) * .3); } else m.an.rotation.z = 0;
      }
      corpo.position.y = .4 + an * Math.abs(Math.sin(ph)) * .015 + .003 * Math.sin(t * 2.4); corpo.rotation.x = an * .1; corpo.rotation.y = an * Math.sin(ph) * .08;
      cabeca.rotation.set(-an * .06 + .03 * Math.sin(t * 1.3), (o.olha || 0) + Math.sin(t * .7) * .1, .04 * Math.sin(t * 1.1));
      const p = (t + (v.letra === 'M' ? 1.3 : 0)) % 3.4 < .13; for (const l of olhos) l.rotation.x = p ? .75 : -.35;
    };
    c.pose(0); return c;
  }

  /* ================= CARROS (comprimento 1) ================= */
  function arred(pts) {       // [x, y, raio] → contorno com cantos redondos; ['arco', cx, cy, r] faz o para-lama
    const out = [], n = pts.length, lista = [];
    for (const p of pts) if (p[0] === 'arco') { for (let i = 0; i <= 12; i++) { const a = PI - i / 12 * PI; lista.push([p[1] - Math.cos(PI - a) * p[3] * -1 * -1, p[2] + Math.sin(a) * p[3], 0]); } } else lista.push(p);
    const m = lista.length;
    lista.forEach((p, i) => { const r = p[2] || 0; if (!r) { out.push([p[0], p[1]]); return; } const a = lista[(i + m - 1) % m], b = lista[(i + 1) % m], da = Math.hypot(a[0] - p[0], a[1] - p[1]), db = Math.hypot(b[0] - p[0], b[1] - p[1]), ra = Math.min(r, da * .48), rb = Math.min(r, db * .48), A = [p[0] + (a[0] - p[0]) / da * ra, p[1] + (a[1] - p[1]) / da * ra], B = [p[0] + (b[0] - p[0]) / db * rb, p[1] + (b[1] - p[1]) / db * rb]; for (let k = 0; k <= 5; k++) { const f = k / 5, q = 1 - f; out.push([q * q * A[0] + 2 * q * f * p[0] + f * f * B[0], q * q * A[1] + 2 * q * f * p[1] + f * f * B[1]]); } });
    return out;
  }
  function chapa(pts, larg, m, o = {}) {      // perfil de lado com volume e cantos arredondados
    const l = arred(pts), s = new T.Shape(l.map(p => new T.Vector2(p[0], p[1]))), b = o.b == null ? .02 : o.b;
    const g = new T.ExtrudeGeometry(s, { depth: larg - 2 * b, bevelEnabled: b > 0, bevelSize: b * .8, bevelThickness: b, bevelOffset: -b * .8, bevelSegments: 4, steps: o.passos || 4 }); g.translate(0, 0, -larg / 2 + b);
    const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i); let k = 1 - (o.afina || 0) * Math.pow(Math.abs(x - (o.cx || 0)) * 2, 4); if (o.teto) k -= o.teto * Math.max(0, y - (o.y0 || 0)); p.setZ(i, p.getZ(i) * k + (o.z || 0)); }
    return new T.Mesh(suaviza(g, .6), m);
  }
  const pneuM = () => mat('#1a1c1f', 'fosco');
  function roda3(r, w, cor = '#d9dde2', off = 0) {
    const g = new T.Group(); g.userData.move = 1; const pf = [[.58, -.5], [.8, -.52], [.95, -.46], [1, -.3], [1, .3], [.95, .46], [.8, .52], [.58, .5]].map(p => new T.Vector2(p[0] * r, p[1] * w)), lt = new T.Mesh(new T.LatheGeometry(pf, 40), pneuM()); lt.rotation.x = PI / 2; g.add(lt);
    const n = off ? 16 : 28; for (let i = 0; i < n; i++) for (const s of [-1, 1]) { const a = (i + (s > 0 ? .5 : 0)) / n * 2 * PI; g.add(peca(cubo, pneuM(), Math.cos(a) * r * (off ? 1.02 : .995), Math.sin(a) * r * (off ? 1.02 : .995), s * w * .23, r * (off ? .1 : .035), r * (off ? .13 : .1), w * .4, 0, 0, a)); }
    const me = mat(cor, 'metal'), aro = new T.Mesh(new T.TorusGeometry(r * .58, r * .05, 8, 36), me); for (const s of [-1, 1]) { const a = aro.clone(); a.position.z = s * w * .42; g.add(a); g.add(peca(cil, mat('#30343a', 'metal'), 0, 0, s * w * .12, r * .57, w * .1, r * .57, PI / 2)); for (let i = 0; i < 5; i++) { const q = i / 5 * 2 * PI; g.add(peca(cubo, me, Math.cos(q) * r * .3, Math.sin(q) * r * .3, s * w * .34, r * .56, r * .13, w * .12, 0, 0, q)); } g.add(peca(cil, me, 0, 0, s * w * .4, r * .13, w * .16, r * .13, PI / 2)); }
    return g;
  }
  const RODAS3 = [[[-.28, .11], [.28, .11]], [[-.3, .14], [.3, .14]], [[-.32, .1], [.3, .1]], [[-.32, .11], [-.08, .11], [.3, .11]], [[-.3, .2], [.3, .2]], [[-.29, .1], [.29, .1]], [[-.2, .2], [.3, .115]], [[-.32, .115], [-.08, .115], [.31, .115]]];
  function novoCarro3(mod, cor, crianca) {
    const g = new T.Group(), t = mat(cor, 'tinta'), pr = mat('#22262b'), cr = mat('#e8ecf0', 'metal'), vi = mat('#bfe3f2', 'vidro'), far = mat('#fff6d0', 'luz'), ver = mat('#e01f1a', 'luz'), br = mat('#f4f6f8', 'tinta'), banco = mat('#5b4334', 'fosco');
    const R = RODAS3[mod], ad = (...o) => o.forEach(q => g.add(q)), par = (f) => { for (const s of [-1, 1]) ad(f(s)); };
    const L = [.4, .44, .44, .38, .46, .42, .3, .4][mod]; let lugar = [-.05, .2], esc = .5, bz = 0;
    const fundo = (y, e, d, folga = .025) => [[-.5 + e, y, .02], ...R.flatMap(([x, r]) => [['arco', x, r, r + folga]]), [.5 - d, y, .02]];
    const arco = (y, e, d, f) => { const l = [[-.5 + e, y, .015]]; for (const [x, r] of R) { const q = r + (f || .02), h = y - r, c = Math.sqrt(Math.max(0, q * q - h * h)), a0 = Math.atan2(h, -c), a1 = Math.atan2(h, c); for (let i = 0; i <= 14; i++) { const a = a0 < 0 ? (a0 + 2 * PI) + (a1 - a0 - 2 * PI) * i / 14 : a0 + (a1 - a0) * i / 14; l.push([x + Math.cos(a) * q, r + Math.sin(a) * q, 0]); } } l.push([.5 - d, y, .015]); return l; };
    const assentos = (x, y, n = 1) => par(s => { const q = new T.Group(); q.add(peca(cubo, banco, x, y, s * .09, .12, .035, .13)); q.add(peca(cubo, banco, x - .065, y + .07, s * .09, .03, .15, .13, 0, 0, .15)); return q; });
    const volante = (x, y, z) => { const v = new T.Mesh(new T.TorusGeometry(.042, .007, 8, 24), pr); v.position.set(x, y, z); v.rotation.set(0, PI / 2, 0); v.rotation.z = 0; v.rotateX(-.35); ad(v); };
    const placa = () => ad(peca(cubo, br, -.497, .15, 0, .008, .03, .11));
    if (mod === 0) {      // conversível bem redondinho
      ad(chapa([...arco(.075, .0, .0), [.5, .17, .05], [.47, .235, .06], [.24, .275, .06], [.16, .285, .02], [.14, .2, .02], [-.2, .2, .02], [-.22, .3, .03], [-.4, .285, .08], [-.5, .2, .06]], L, t, { afina: .13, b: .03 }));
      par(s => chapa([[-.24, .19], [.18, .19], [.17, .285, .02], [-.05, .27, .04], [-.22, .3, .02]], .035, t, { z: s * (L / 2 - .02), b: .01 }));
      ad(chapa([[.13, .27], [.17, .27], [.085, .4, .01], [.07, .4, .01]], L * .84, vi, { b: .003 })); par(s => entre([.155, .275, s * L * .42], [.075, .405, s * L * .4], .008, cr)); ad(entre([.076, .405, -L * .4], [.076, .405, L * .4], .008, cr));
      assentos(-.06, .175); volante(.075, .27, 0); ad(peca(cubo, pr, .1, .25, 0, .06, .05, L * .8));
      par(s => peca(esf, cr, .452, .2, s * .125, .035, .042, .042)); par(s => peca(esf, far, .463, .2, s * .125, .032, .034, .034)); ad(chapa([[.485, .095, .01], [.515, .095, .01], [.515, .125, .01], [.485, .125, .01]], L * .86, cr, { b: .01 }), chapa([[-.515, .1, .01], [-.485, .1, .01], [-.485, .13, .01], [-.515, .13, .01]], L * .86, cr, { b: .01 }));
      for (let i = 0; i < 3; i++) ad(peca(cubo, cr, .492, .15 + i * .013, 0, .01, .005, .14)); par(s => peca(esf, ver, -.478, .21, s * .13, .02, .028, .028)); par(s => peca(cubo, cr, -.08, .245, s * (L / 2 + .002), .04, .009, .012));
      lugar = [-.05, .165]; esc = .56;
    } else if (mod === 1) {      // jipe
      ad(chapa([...arco(.13, .0, .02, .03), [.48, .3, .02], [.16, .325, .02], [.13, .21, .01], [-.27, .21, .01], [-.29, .33, .02], [-.5, .33, .02]], L * .8, t, { b: .014 })); par(s => chapa([[-.28, .2], [.15, .2], [.15, .32, .01], [.03, .32, .02], [-.02, .27, .02], [-.12, .27, .02], [-.17, .33, .02], [-.28, .33, .01]], .025, t, { z: s * L * .385, b: .008 }));
      for (const [x, r] of R) par(s => chapa([[x - r - .05, r + .045, .01], [x - r * .6, r * 2 + .035, .03], [x + r * .6, r * 2 + .035, .03], [x + r + .05, r + .045, .01], [x + r + .035, r + .035, .01], [x + r * .55, r * 2 + .02, .03], [x - r * .55, r * 2 + .02, .03], [x - r - .035, r + .035, .01]], .1, pr, { z: s * L * .44, b: .006 }));
      ad(chapa([[.13, .32], [.155, .32], [.135, .47, .005], [.12, .47, .005]], L * .72, vi, { b: .002 })); par(s => entre([.145, .32, s * .165], [.128, .475, s * .165], .009, pr)); ad(entre([.128, .475, -.165], [.128, .475, .165], .009, pr)); for (const x of [-.27]) { par(s => entre([x, .3, s * .155], [x, .52, s * .155], .013, pr)); ad(entre([x, .52, -.155], [x, .52, .155], .013, pr)); } par(s => entre([-.27, .52, s * .155], [.128, .475, s * .155], .011, pr));
      par(s => peca(cil, cr, .485, .25, s * .12, .038, .015, .038, 0, 0, PI / 2)); par(s => peca(esf, far, .487, .25, s * .12, .012, .033, .033)); for (let i = -3; i <= 3; i++) ad(peca(cubo, pr, .488, .245, i * .022, .012, .085, .01)); ad(chapa([[.49, .12, .01], [.54, .12, .01], [.54, .165, .01], [.49, .165, .01]], L * .85, pr, { b: .008 }));
      const es = roda3(.12, .075, '#d9dde2', 1); es.userData.move = 0; es.rotation.y = PI / 2; es.position.set(-.535, .29, 0); ad(es); par(s => peca(cubo, ver, -.502, .27, s * .155, .012, .045, .03)); assentos(-.07, .2); volante(.07, .31, 0); ad(peca(cubo, pr, .1, .29, 0, .05, .06, L * .72)); lugar = [-.06, .195]; esc = .54;
    } else if (mod === 2) {      // corrida
      ad(chapa([[-.5, .055, .01], [.52, .045, .01], [.54, .07, .02], [.42, .13, .06], [.2, .175, .05], [.06, .19, .02], [.03, .13, .01], [-.16, .13, .01], [-.19, .215, .03], [-.42, .19, .05], [-.52, .15, .03]], L * .5, t, { b: .03, afina: .12 })); par(s => chapa([[-.2, .05, .01], [.18, .05, .01], [.13, .14, .04], [-.17, .17, .04]], L * .24, t, { z: s * L * .33, b: .02 })); par(s => peca(cubo, pr, .135, .1, s * L * .33, .05, .055, L * .16));
      ad(chapa([[.44, .035, .005], [.57, .035, .005], [.57, .05, .005], [.44, .055, .005]], L * .98, br, { b: .004 })); par(s => peca(cubo, t, .51, .06, s * L * .49, .13, .055, .01)); ad(chapa([[-.56, .29, .005], [-.42, .27, .005], [-.42, .282, .005], [-.56, .31, .005]], L * .86, t, { b: .004 })); par(s => peca(cubo, pr, -.485, .25, s * L * .43, .15, .11, .01)); par(s => peca(cubo, pr, -.47, .23, s * .05, .05, .1, .01));
      for (const [x, r] of R) par(s => entre([x, r, 0], [x, r, s * L * .4], .012, pr)); ad(entre([-.18, .2, 0], [-.18, .33, 0], .02, pr)); ad(chapa([[.04, .185], [.07, .185], [.03, .24, .01], [.02, .24, .01]], .15, vi, { b: .003 })); volante(.02, .2, 0); par(s => peca(cubo, br, .05, .07, s * L * .456, .3, .02, .003)); const n = peca(cil, br, .27, .165, 0, .05, .006, .05, 0, 0, -.24); ad(n); par(s => entre([-.4, .14, s * .08], [-.55, .15, s * .08], .014, cr)); ad(peca(cubo, ver, -.525, .13, 0, .01, .03, .04)); lugar = [-.075, .09]; esc = .5;
    } else if (mod === 3) {      // bombeiro
      ad(chapa([...arco(.13, .0, .0), [.5, .2, .02], [.48, .34, .03], [.42, .47, .03], [.18, .47, .02], [.17, .09, .0]].map(p => p), L, t, { b: .02 })); ad(chapa([[-.5, .16, .02], [.15, .24, .01], [.15, .4, .015], [-.5, .4, .015]], L, t, { b: .012 }));
      ad(peca(cubo, vi, .43, .385, 0, .05, .105, L * .86, 0, 0, .42)); par(s => peca(cubo, mat('#9cc7d8', 'brilho'), .3, .39, s * (L / 2), .15, .1, .006)); par(s => peca(cubo, br, -.17, .235, s * (L / 2 + .001), .62, .028, .006)); par(s => peca(cubo, br, .33, .235, s * (L / 2 + .001), .29, .028, .006));
      for (let i = 0; i < 3; i++) par(s => { const q = new T.Group(); q.add(peca(cubo, mat('#aeb6bf', 'metal'), -.39 + i * .19, .325, s * (L / 2 + .001), .165, .1, .008)); for (let j = 0; j < 5; j++) q.add(peca(cubo, mat('#7d858e', 'metal'), -.39 + i * .19, .29 + j * .018, s * (L / 2 + .005), .16, .003, .006)); return q; });
      for (const z of [-.07, .07]) ad(entre([-.52, .455, z], [.2, .5, z], .009, cr)); for (let i = 0; i < 10; i++) ad(entre([-.49 + i * .072, .457 + i * .0045, -.07], [-.49 + i * .072, .457 + i * .0045, .07], .006, cr)); ad(peca(cil, pr, -.05, .42, 0, .06, .05, .06));
      ad(peca(cubo, pr, .33, .478, 0, .06, .014, L * .7)); par(s => peca(cubo, mat(s > 0 ? '#ff2a1f' : '#2a6bff', 'luz'), .33, .5, s * .08, .05, .035, .11)); par(s => peca(cubo, far, .497, .2, s * .14, .012, .045, .06)); ad(chapa([[.49, .08, .01], [.535, .08, .01], [.535, .14, .01], [.49, .14, .01]], L * 1.02, cr, { b: .01 })); for (let i = 0; i < 4; i++) ad(peca(cubo, cr, .497, .18 + i * .018, 0, .01, .007, .16)); par(s => peca(cubo, ver, -.502, .2, s * .15, .01, .05, .03)); lugar = [.3, .2]; esc = .4;
    } else if (mod === 4) {      // carro gigante
      ad(chapa([[-.46, .4, .03], [.46, .4, .03], [.48, .47, .03], [.44, .54, .04], [.16, .56, .02], [.13, .47, .01], [-.15, .47, .01], [-.17, .56, .02], [-.46, .56, .03], [-.48, .47, .02]], L * .66, t, { b: .025, afina: .05 })); par(s => chapa([[-.16, .46], [.14, .46], [.14, .555, .01], [-.16, .555, .01]], .025, t, { z: s * L * .315, b: .008 }));
      ad(chapa([[.12, .55], [.15, .55], [.06, .69, .005], [.045, .69, .005]], L * .56, vi, { b: .002 })); par(s => entre([.135, .55, s * .13], [.052, .7, s * .125], .009, cr)); par(s => entre([-.16, .55, s * .13], [-.13, .71, s * .125], .012, cr)); ad(entre([-.13, .71, -.125], [-.13, .71, .125], .012, cr)); par(s => entre([-.13, .71, s * .125], [.052, .7, s * .125], .009, cr)); for (let i = -1; i <= 1; i++) ad(peca(esf, far, -.1, .735, i * .08, .02, .028, .028));
      for (let i = 0; i < 6; i++) par(s => { const q = chapa([[-.4 + i * .05, .42, .01], [-.37 + i * .05, .42, .01], [-.3 + i * .045, .53, .02], [-.33 + i * .045, .5, .02]], .004, mat(i % 2 ? '#ffd23a' : '#ff8a1f', 'tinta'), { z: s * L * .332, b: .001 }); return q; });
      ad(chapa([[-.38, .34, .01], [.38, .34, .01], [.38, .375, .01], [-.38, .375, .01]], .16, mat('#4a5058', 'metal'), { b: .008 })); for (const [x, r] of R) { ad(entre([x, r, -L * .4], [x, r, L * .4], .024, mat('#4a5058', 'metal'))); par(s => entre([x, r, s * .12], [x * .75, .39, s * .1], .012, mat('#ffd23a', 'tinta'))); par(s => entre([x * 1.02, r + .02, s * .1], [x * 1.02, .4, s * .1], .016, cr)); } par(s => peca(esf, far, .468, .49, s * .1, .014, .026, .035)); for (let i = 0; i < 4; i++) ad(peca(cubo, cr, .475, .46 + i * .015, 0, .012, .006, .11)); par(s => entre([-.2, .52, s * .165], [-.24, .66, s * .165], .013, cr)); assentos(-.03, .44); volante(.075, .54, 0); lugar = [-.03, .435]; esc = .5;
    } else if (mod === 5) {      // polícia
      ad(chapa([...arco(.07, .0, .0), [.5, .15, .03], [.47, .2, .05], [.22, .235, .05], [-.32, .24, .05], [-.48, .225, .04], [-.505, .16, .03]], L, br, { b: .03, afina: .09 })); ad(chapa([[-.35, .23], [.23, .23], [.1, .355, .04], [-.21, .36, .05]], L * .86, vi, { b: .02, teto: .9, y0: .23 })); ad(chapa([[-.2, .35, .01], [.09, .345, .01], [.07, .368, .01], [-.18, .37, .02]], L * .74, br, { b: .012 })); par(s => entre([.21, .235, s * L * .42], [.09, .355, s * L * .365], .009, br)); par(s => entre([-.33, .235, s * L * .42], [-.2, .355, s * L * .365], .012, br)); par(s => entre([-.05, .235, s * L * .425], [-.05, .355, s * L * .37], .008, br));
      par(s => chapa([[-.15, .075, .005], [.17, .075, .005], [.17, .225, .01], [-.15, .228, .01]], .008, mat(cor === '#ffffff' ? '#1e2f6b' : cor, 'tinta'), { z: s * (L / 2), b: .002 })); par(s => { const e = new T.Mesh(estrelaG(), mat('#ffd23a', 'metal')); e.scale.setScalar(.04); e.position.set(.02, .155, s * (L / 2 + .008)); return e; });
      ad(peca(cubo, pr, -.05, .377, 0, .06, .012, L * .62)); par(s => peca(cubo, mat(s > 0 ? '#ff2a1f' : '#2a6bff', 'luz'), -.05, .398, s * .065, .055, .032, .115)); par(s => peca(cubo, far, .478, .165, s * .14, .03, .035, .075)); ad(peca(cubo, pr, .495, .125, 0, .012, .04, .15)); par(s => peca(cubo, ver, -.492, .175, s * .14, .015, .035, .08)); par(s => peca(esf, br, .15, .255, s * (L / 2 + .015), .018, .018, .024)); placa(); par(s => peca(cubo, cr, -.09, .19, s * (L / 2 + .008), .045, .009, .008)); lugar = [-.02, .1]; esc = .36;
    } else if (mod === 6) {      // trator
      ad(chapa([[-.05, .17, .02], [.44, .17, .02], [.45, .33, .04], [.02, .37, .03], [-.05, .34, .02]], .16, t, { b: .02 })); ad(chapa([[-.32, .14, .02], [.42, .13, .02], [.42, .19, .01], [-.32, .22, .02]], .11, mat('#3a3f46', 'metal'), { b: .01 })); for (let i = 0; i < 5; i++) par(s => peca(cubo, pr, .18 + i * .035, .26, s * .081, .018, .07, .004)); for (let i = 0; i < 5; i++) ad(peca(cubo, pr, .452, .21 + i * .022, 0, .006, .01, .11));
      par(s => chapa([[-.43, .26, .02], [-.38, .4, .06], [-.2, .44, .06], [-.02, .38, .05], [-.03, .35, .02], [-.2, .41, .06], [-.36, .37, .05], [-.41, .26, .01]], .12, t, { z: s * .15, b: .008 })); ad(entre([.28, .33, .045], [.28, .5, .045], .012, cr), peca(cil, pr, .28, .44, .045, .018, .07, .018));
      ad(peca(cubo, banco, -.22, .33, 0, .13, .035, .15), peca(cubo, banco, -.3, .4, 0, .03, .14, .15)); volante(-.06, .43, 0); ad(entre([-.03, .34, 0], [-.06, .43, 0], .007, pr)); par(s => peca(esf, far, .435, .3, s * .055, .02, .024, .024)); for (const x of [-.36, -.02]) par(s => entre([x, .38, s * .12], [x + .01, .72, s * .12], .009, pr)); ad(chapa([[-.4, .715, .01], [.03, .715, .01], [.02, .74, .02], [-.39, .74, .02]], .3, t, { b: .01 })); ad(entre([.3, .115, -.13], [.3, .115, .13], .015, pr), entre([-.2, .2, -.14], [-.2, .2, .14], .03, pr)); lugar = [-.21, .335]; esc = .52;
    } else {      // caminhão caçamba
      ad(chapa([...arco(.14, .0, .0), [.5, .19, .02], [.5, .26, .03], [.44, .29, .04], [.4, .45, .03], [.2, .45, .02], [.19, .1, 0]], L * .92, t, { b: .02 })); ad(peca(cubo, vi, .415, .36, 0, .02, .12, L * .78, 0, 0, .2)); par(s => peca(cubo, mat('#9cc7d8', 'brilho'), .3, .37, s * L * .46, .13, .1, .006)); ad(chapa([[-.48, .19, .01], [.16, .19, .01], [.16, .225, .01], [-.48, .225, .01]], .2, pr, { b: .006 }));
      const am = mat('#f5b81f', 'tinta'); par(s => chapa([[-.54, .47, .01], [-.47, .24, .02], [.15, .24, .01], [.17, .5, .01]], .02, am, { z: s * L * .47, b: .005 })); ad(chapa([[-.47, .235, .01], [.15, .235, .01], [.15, .255, .01], [-.47, .255, .01]], L * .94, am, { b: .005 })); ad(chapa([[.14, .25], [.165, .25], [.18, .5, .005], [.38, .5, .01], [.38, .515, .01], [.155, .515, .01]], L * .94, am, { b: .004 })); for (let i = 0; i < 5; i++) par(s => peca(cubo, mat('#d99a0c', 'tinta'), -.4 + i * .125, .355, s * L * .487, .018, .22, .014));
      semear(5); for (let i = 0; i < 46; i++) { const x = -.42 + rnd() * .5, z = (rnd() - .5) * L * .78; ad(peca(pedraG(), mat(['#8b7a66', '#9c8a74', '#75675a'][i % 3], 'fosco'), x, .38 + rnd() * .06 + .07 * Math.cos((x + .17) * 5), z, .035 + rnd() * .03, .03 + rnd() * .02, .035 + rnd() * .03, rnd() * 3, rnd() * 3)); } ad(peca(cubo, mat('#7c6d5c', 'fosco'), -.16, .32, 0, .58, .13, L * .86));
      par(s => peca(cubo, far, .503, .2, s * .14, .012, .04, .055)); ad(chapa([[.49, .09, .01], [.53, .09, .01], [.53, .145, .01], [.49, .145, .01]], L * .95, cr, { b: .01 })); for (let i = 0; i < 4; i++) ad(peca(cubo, cr, .502, .185 + i * .02, 0, .01, .008, .16)); par(s => entre([.2, .28, s * .17], [.2, .56, s * .17], .012, cr)); par(s => peca(cubo, ver, -.485, .205, s * .08, .012, .03, .03)); ad(peca(esf, mat('#ff9d1f', 'luz'), .3, .465, 0, .025)); lugar = [.29, .19]; esc = .46;
    }
    const rodas = []; for (const [x, r] of R) for (const s of [-1, 1]) { const w = mod === 4 ? .17 : mod === 6 ? (r > .15 ? .12 : .08) : mod === 1 ? .11 : mod === 2 ? .12 : .085, q = roda3(r, w, mod === 6 ? '#f5c21f' : mod === 7 || mod === 3 ? '#c9ced4' : '#d9dde2', mod === 4 || mod === 1 || mod === 6); q.position.set(x, r, s * (mod === 6 ? (r > .15 ? .2 : .15) : L / 2 - (mod === 4 ? .03 : mod === 2 ? .035 : w * .5))); g.add(q); rodas.push(q); }
    junta(g);
    if (crianca) { crianca.g.scale.setScalar(esc); crianca.g.position.set(lugar[0], lugar[1] - .385 * esc, bz); crianca.g.userData.move = 1; g.add(crianca.g); crianca.pose(0, { senta: 1 }); }
    return { g, rodas, crianca, raios: rodas.map(r => r.position.y), mostraRodas: v => rodas.forEach(r => r.visible = v), pose(t, giro) { rodas.forEach((r, i) => r.rotation.z = -giro * (.11 / r.position.y)); if (crianca) crianca.pose(t, { senta: 1, olha: .25 * Math.sin(t * .6) }); } };
  }
  let _estG = null, _pedG = null;
  function estrelaG() { if (_estG) return _estG; const s = new T.Shape(); for (let i = 0; i < 10; i++) { const a = PI / 2 + i * PI / 5, r = i % 2 ? .48 : 1; i ? s.lineTo(Math.cos(a) * r, Math.sin(a) * r) : s.moveTo(Math.cos(a) * r, Math.sin(a) * r); } s.closePath(); const g = new T.ExtrudeGeometry(s, { depth: .1, bevelEnabled: true, bevelSize: .1, bevelThickness: .16, bevelSegments: 4 }); g.translate(0, 0, -.05); return _estG = suaviza(g, .5); }
  function pedraG() { if (_pedG) return _pedG; const g = new T.IcosahedronGeometry(1, 4), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = .72 + .55 * fbm(x * 1.6 + 5, y * 1.6, z * 1.6 + 2); p.setXYZ(i, x * k, y * k, z * k); } return _pedG = suaviza(g, 1.3); }

  /* ================= PLANTAS E OBJETOS ================= */
  function folhaMat(cor, tipo) {
    const ch = 'f' + cor + tipo; if (MT[ch]) return MT[ch];
    const k = tela(256), g = k.getContext('2d'); semear(tipo.length * 31 + 9); const c0 = new T.Color(cor);
    const tom = f => '#' + c0.clone().offsetHSL((rnd() - .5) * .04, 0, (rnd() - .5) * .16 + f).getHexString();
    if (tipo === 'larga') for (let i = 0; i < 95; i++) { const a = rnd() * 7, r = Math.sqrt(rnd()) * 98, x = 128 + Math.cos(a) * r, y = 128 + Math.sin(a) * r; g.save(); g.translate(x, y); g.rotate(rnd() * 7); g.fillStyle = tom(i / 95 * .1 - .06); g.beginPath(); g.moveTo(0, -17); g.quadraticCurveTo(12, 0, 0, 17); g.quadraticCurveTo(-12, 0, 0, -17); g.fill(); g.strokeStyle = 'rgba(255,255,200,.22)'; g.beginPath(); g.moveTo(0, -15); g.lineTo(0, 15); g.stroke(); g.restore(); }
    if (tipo === 'agulha' || tipo === 'agulhaneve') { g.lineCap = 'round'; g.strokeStyle = '#4a3524'; g.lineWidth = 5; g.beginPath(); g.moveTo(128, 256); g.lineTo(128, 20); g.stroke(); for (let i = 0; i < 520; i++) { const y = 250 - rnd() * 236, l = (250 - y) / 240, s = i % 2 ? 1 : -1, c = 100 * (1 - l * .75) * (.55 + rnd() * .5); g.strokeStyle = tom(-.02); g.lineWidth = 2.6; g.beginPath(); g.moveTo(128, y); g.lineTo(128 + s * c, y - 26 - rnd() * 22 + (rnd() * 26)); g.stroke(); } if (tipo === 'agulhaneve') for (let i = 0; i < 210; i++) { const y = 240 - rnd() * 215, l = (250 - y) / 240, s = i % 2 ? 1 : -1; g.fillStyle = 'rgba(248,252,255,.95)'; g.beginPath(); g.ellipse(128 + s * rnd() * 78 * (1 - l * .7), y - 12, 9, 5, 0, 0, 7); g.fill(); } }
    if (tipo === 'palma') { g.strokeStyle = '#a5a04a'; g.lineWidth = 7; g.beginPath(); g.moveTo(128, 256); g.lineTo(128, 4); g.stroke(); for (let i = 0; i < 72; i++) { const y = 246 - i * 3.35, c = 112 * Math.pow(Math.sin((i + 5) / 80 * PI), .6); for (const s of [-1, 1]) { g.strokeStyle = tom(0); g.lineWidth = 3.6; g.beginPath(); g.moveTo(128, y); g.quadraticCurveTo(128 + s * c * .6, y - 18, 128 + s * c, y - 12 + rnd() * 8); g.stroke(); } } }
    if (tipo === 'grama') for (let i = 0; i < 90; i++) { const x = 20 + rnd() * 216, h = 110 + rnd() * 135, d = (rnd() - .5) * 80; g.fillStyle = tom(0); g.beginPath(); g.moveTo(x - 4, 256); g.quadraticCurveTo(x + d * .2, 256 - h * .6, x + d, 256 - h); g.quadraticCurveTo(x + d * .3 + 6, 256 - h * .5, x + 5, 256); g.fill(); }
    const m = new T.MeshStandardMaterial({ map: textura(k, true, false), alphaTest: .42, side: T.DoubleSide, roughness: .85, envMapIntensity: .35 });
    m.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', 'float faceDirection = 1.0; vec3 normal = normalize( vNormal ); vec3 geometryNormal = normal;'); };
    return MT[ch] = m;
  }
  /* carta (quadrado) com normais "de volume" apontando para fora de um centro */
  function carta(P, V, N, I, c, r, u, w, cen, d = 1) { const b = P.length / 3; for (const [a, q] of [[-1, 0], [1, 0], [1, 1], [-1, 1]]) { const x = c.x + u.x * a * r + w.x * q * r * 2 * d, y = c.y + u.y * a * r + w.y * q * r * 2 * d, z = c.z + u.z * a * r + w.z * q * r * 2 * d; P.push(x, y, z); V.push((a + 1) / 2, q); const n = new T.Vector3(x - cen.x, y - cen.y, z - cen.z).normalize(); n.y += .35; n.normalize(); N.push(n.x, n.y, n.z); } I.push(b, b + 1, b + 2, b, b + 2, b + 3); }
  const geoC = (P, V, N, I) => { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(V, 2)); g.setIndex(I); return g; };
  function troncoG(est) { return pilha(est.map(e => [e[0], e[1], e[1], e[2] || 0]), 10); }
  const COISAS = {
    arvore(g) {
      semear(12); const casca = mat('#6b4e36', 'fosco'), P = [], V = [], N = [], I = [], cs = [[0, 2.7, 0, .95], [.75, 2.25, .2, .7], [-.7, 2.35, -.25, .72], [.1, 2.2, .8, .66], [-.1, 2.3, -.8, .66], [.35, 3.2, -.2, .66], [-.35, 3.15, .25, .62]];
      g.add(new T.Mesh(troncoG([[-.1, .32], [.1, .22], [.7, .16], [1.5, .14, .05], [2.3, .09, .02]]), casca)); for (const c of cs) g.add(entre([0, 1.3, 0], [c[0] * .8, c[1], c[2] * .8], .055, casca));
      const cen = new T.Vector3(0, 2.4, 0); for (const c of cs) for (let i = 0; i < 34; i++) { const d = new T.Vector3(rnd() - .5, rnd() - .5, rnd() - .5).normalize(), p = d.clone().multiplyScalar(c[3] * (.55 + .45 * rnd())).add(new T.Vector3(c[0], c[1], c[2])), u = new T.Vector3(rnd() - .5, rnd() - .5, rnd() - .5).normalize(), w = u.clone().cross(d).normalize(); p.addScaledVector(w, -.36); carta(P, V, N, I, p, .36, u, w, cen); }
      g.add(new T.Mesh(geoC(P, V, N, I), folhaMat('#4d8a2f', 'larga')));
    },
    moita(g) { semear(9); const P = [], V = [], N = [], I = [], cen = new T.Vector3(0, .2, 0); for (const k of [[0, .75, 0, .75], [.75, .5, .1, .6], [-.75, .5, .1, .6], [.35, .55, .5, .6], [-.35, .55, .5, .6]]) for (let i = 0; i < 40; i++) { const d = new T.Vector3(rnd() - .5, rnd() - .4, rnd() - .5).normalize(), p = d.clone().multiplyScalar(k[3] * (.5 + .5 * rnd())).add(new T.Vector3(k[0], k[1], k[2])), u = new T.Vector3(rnd() - .5, rnd() - .5, rnd() - .5).normalize(), w = u.clone().cross(d).normalize(); p.addScaledVector(w, -.3); carta(P, V, N, I, p, .3, u, w, cen); } for (const [x, y, z, q] of [[0, .6, 0, .6], [.75, .4, .1, .48], [-.75, .4, .1, .48], [.35, .42, .4, .45], [-.35, .42, .4, .45]]) g.add(peca(esf, mat('#3b7a31', 'fosco'), x, y, z, q)); g.add(new T.Mesh(geoC(P, V, N, I), folhaMat('#3f8a34', 'larga'))); },
    pinheiro(g, neve) {
      semear(4); g.add(new T.Mesh(troncoG([[-.1, .2], [.1, .14], [1.5, .09], [3.6, .02]]), mat('#5d4431', 'fosco'))); const P = [], V = [], N = [], I = [];
      for (let k = 0; k < 13; k++) { const y = .75 + k * .225, r = 1.05 * (1 - k / 13.5) + .12, n = Math.max(6, 13 - k * .5 | 0); for (let i = 0; i < n; i++) { const a = i / n * 2 * PI + k * 1.3, d = new T.Vector3(Math.cos(a), -.32 + k * .02, Math.sin(a)).normalize(), u = new T.Vector3(-Math.sin(a), 0, Math.cos(a)); carta(P, V, N, I, new T.Vector3(0, y + .1, 0), r * .42, u, d, new T.Vector3(0, y - .5, 0), 1.2); } }
      for (let i = 0; i < 4; i++) { const a = i * PI / 4; carta(P, V, N, I, new T.Vector3(0, 3.2, 0), .22, new T.Vector3(Math.cos(a), 0, Math.sin(a)), YY, new T.Vector3(0, 3, 0), 1.5); }
      g.add(new T.Mesh(geoC(P, V, N, I), folhaMat('#2f6a3a', neve ? 'agulhaneve' : 'agulha')));
    },
    pinheiroNeve(g) { COISAS.pinheiro(g, 1); },
    palmeira(g) {
      semear(3); g.add(new T.Mesh(troncoG([[-.1, .2], [.15, .15], [1.2, .1, .12], [2.4, .085, .36], [3.3, .08, .7]]), mat('#8a6b48', 'fosco'))); for (let i = 0; i < 16; i++) { const f = i / 16, y = .2 + f * 3, z = .7 * Math.pow(f, 1.7); g.add(peca(cil, mat('#6f5437', 'fosco'), 0, y, z, .135 - f * .045, .03, .135 - f * .045, .25 * f)); }
      const P = [], V = [], N = [], I = [], c = new T.Vector3(0, 3.35, .72); for (let i = 0; i < 13; i++) { const a = i / 13 * 2 * PI + rnd() * .2, up = i % 2 ? .75 : .35, q = 7; const L = 1.75, b = P.length / 3; for (let j = 0; j <= q; j++) { const f = j / q, x = L * f * (1 - .12 * f), y = up * f * 1.3 - 1.75 * f * f, wd = .36; for (const s of [-1, 0, 1]) { const px = Math.cos(a) * x - Math.sin(a) * s * wd, pz = Math.sin(a) * x + Math.cos(a) * s * wd; P.push(c.x + px, c.y + y - Math.abs(s) * .12, c.z + pz); V.push((s + 1) / 2, f); const n = new T.Vector3(Math.cos(a) * f * .7 - Math.sin(a) * s * .3, .8, Math.sin(a) * f * .7 + Math.cos(a) * s * .3).normalize(); N.push(n.x, n.y, n.z); } } for (let j = 0; j < q; j++) for (let s = 0; s < 2; s++) { const o = b + j * 3 + s; I.push(o, o + 3, o + 1, o + 1, o + 3, o + 4); } }
      g.add(new T.Mesh(geoC(P, V, N, I), folhaMat('#5a9a35', 'palma'))); for (let i = 0; i < 5; i++) { const a = i * 1.3; g.add(peca(esf, mat('#6d4526'), Math.cos(a) * .15, 3.17, .72 + Math.sin(a) * .15, .11)); }
    },
    cacto(g) { const m = mat('#4f8a4a', 'fosco'), sv = (e, x, z, r) => { const q = pilha(e, 40), p = q.attributes.position; for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getZ(i), p.getX(i)), k = 1 + .07 * Math.cos(a * 12); p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); } const o = new T.Mesh(suaviza(q, 1), m); o.position.set(x, 0, z); g.add(o); }; sv([[0, .22, .22], [.8, .25, .25], [1.7, .23, .23], [2.05, .13, .13], [2.1, .02, .02]], 0, 0); sv([[.95, .1, .1], [1.1, .14, .14], [1.5, .14, .14], [1.72, .02, .02]], .5, 0); sv([[.7, .1, .1], [.85, .13, .13], [1.2, .13, .13], [1.42, .02, .02]], -.47, 0); g.add(entre([0, .95, 0], [.5, 1.05, 0], .11, m), entre([0, .7, 0], [-.47, .82, 0], .1, m)); semear(2); for (let i = 0; i < 120; i++) { const a = Math.round(rnd() * 12) / 12 * 2 * PI, y = .1 + rnd() * 1.8; g.add(entre([Math.cos(a) * .24, y, Math.sin(a) * .24], [Math.cos(a) * .31, y + .02, Math.sin(a) * .31], .006, mat('#f2ead0'), cone)); } g.add(peca(esf, mat('#f06a9b'), 0, 2.13, 0, .09, .07, .09)); },
    pedra(g) { g.add(peca(pedraG(), mat('#8d8a84', 'fosco'), 0, .35, 0, .9, .75, .8)); g.add(peca(pedraG(), mat('#7a7772', 'fosco'), .7, .15, .3, .42, .36, .4, 1, 2)); },
    pedraEscura(g) { g.add(peca(pedraG(), mat('#4b413d', 'fosco'), 0, .35, 0, .95, .9, .8)); g.add(peca(pedraG(), mat('#3b3230', 'fosco'), .7, .15, .3, .42, .4, .4, 1, 2)); },
    cogumelo(g) { g.add(new T.Mesh(pilha([[-.05, .16, .16], [.2, .12, .12], [.5, .1, .1], [.6, .13, .13]]), mat('#f3e7d0'))); const c = new T.Mesh(pilha([[.5, .1, .1], [.52, .42, .42], [.6, .46, .46], [.8, .34, .34], [.93, .02, .02]], 14), mat('#c9281e', 'brilho')); g.add(c); semear(8); for (let i = 0; i < 14; i++) { const a = i * 2.4, h = rnd(), r = .43 - h * .3; g.add(peca(esfP, mat('#fff7ea'), Math.cos(a) * r, .63 + h * .26, Math.sin(a) * r, .05, .025, .05, Math.sin(a) * .7, 0, -Math.cos(a) * .7)); } },
    casa(g) { const p = mat('#f1dfc0'), te = mat('#b0492f', 'fosco'), ma = mat('#6b4327'); g.add(peca(cubo, p, 0, .75, 0, 2, 1.5, 1.8)); const s = new T.Shape([new T.Vector2(-1.25, 1.42), new T.Vector2(1.25, 1.42), new T.Vector2(0, 2.4)]), o = new T.ExtrudeGeometry(s, { depth: 2.1, bevelEnabled: false }); o.translate(0, 0, -1.05); g.add(new T.Mesh(suaviza(o, .3), te)); for (let i = 0; i < 9; i++) for (const s2 of [-1, 1]) g.add(entre([s2 * 1.28 * (1 - i / 9), 1.43 + i * .108, -1.07], [s2 * 1.28 * (1 - i / 9), 1.43 + i * .108, 1.07], .022, mat('#8c3722', 'fosco'))); g.add(peca(cubo, ma, 0, .5, .91, .45, 1, .05), peca(esfP, mat('#e8c55a', 'metal'), .15, .5, .95, .03)); for (const x of [-.65, .65]) { g.add(peca(cubo, mat('#ffffff'), x, .85, .905, .5, .55, .04), peca(cubo, mat('#8fc4dc', 'brilho'), x, .85, .92, .42, .47, .04), peca(cubo, mat('#ffffff'), x, .85, .945, .03, .47, .01), peca(cubo, mat('#ffffff'), x, .85, .945, .42, .03, .01), peca(cubo, mat('#c65a7a'), x, .53, .97, .5, .09, .13)); } g.add(peca(cubo, te, .6, 2.1, -.3, .25, .7, .25)); },
    predio(g) { predio(g, 9, '#a8917a', 3); }, predio2(g) { predio(g, 13, '#7f94a6', 7); }, predio3(g) { predio(g, 7, '#b86f55', 11); },
    boneco(g) { const n = new T.MeshStandardMaterial({ color: lin('#f4f9ff'), roughness: .8 }); for (const [y, r] of [[.5, .58], [1.25, .42], [1.82, .3]]) { const q = new T.SphereGeometry(1, 28, 20), p = q.attributes.position; for (let i = 0; i < p.count; i++) { const k = 1 + .05 * (ruido3(p.getX(i) * 5, p.getY(i) * 5, p.getZ(i) * 5) - .5); p.setXYZ(i, p.getX(i) * k, p.getY(i) * k, p.getZ(i) * k); } q.computeVertexNormals(); g.add(peca(q, n, 0, y, 0, r)); } const pr = mat('#1c1c1e'); g.add(entre([0, 1.82, .27], [0, 1.78, .62], .055, mat('#ef7a1a'), cone)); for (const s of [-1, 1]) { g.add(peca(esfP, pr, s * .11, 1.92, .265, .04)); g.add(entre([s * .35, 1.35, 0], [s * 1, 1.75, .1], .025, mat('#5d4431', 'fosco')), entre([s * .8, 1.62, .06], [s * .95, 1.48, .1], .015, mat('#5d4431', 'fosco'))); } for (let i = -2; i <= 2; i++) g.add(peca(esfP, pr, i * .06, 1.71 + Math.abs(i) * .018, .275, .02)); for (let i = 0; i < 3; i++) g.add(peca(esfP, pr, 0, 1.08 + i * .16, .415 - Math.abs(i - 1) * .015, .035)); const ca = new T.Mesh(new T.TorusGeometry(.28, .07, 10, 28), mat('#d6322c', 'fosco')); ca.rotation.x = PI / 2; ca.position.y = 1.58; g.add(ca, peca(cubo, mat('#d6322c', 'fosco'), .15, 1.35, .36, .12, .4, .05, -.2)); g.add(peca(cil, pr, 0, 2.08, 0, .36, .03, .36), peca(cil, pr, 0, 2.26, 0, .23, .36, .23), peca(cil, mat('#d6322c', 'fosco'), 0, 2.13, 0, .235, .07, .235)); },
    guardasol(g) { g.add(entre([0, 0, 0], [.15, 2.3, 0], .035, mat('#f0f0f0'))); const cs = ['#e8432f', '#fff4e0']; for (let i = 0; i < 12; i++) { const o = new T.Mesh(new T.SphereGeometry(1.35, 4, 8, i / 12 * 2 * PI, PI / 6, 0, PI * .36), new T.MeshStandardMaterial({ color: lin(cs[i % 2]), side: T.DoubleSide, roughness: .8 })); o.position.set(.08, 1.3, 0); o.scale.y = .8; o.rotation.z = -.07; g.add(o); } g.add(peca(cubo, mat('#3f9bd1', 'fosco'), 1.1, .03, .3, .6, .03, 1.5, 0, .3)); },
    vulcao(g) { const pf = [[-.1, 5], [.1, 4.6], [1, 3.4], [2, 2.45], [3, 1.7], [3.8, 1.25], [4.1, 1.05], [3.95, .8], [3.6, .6], [3.5, .01]], q = new T.LatheGeometry(pf.map(p => new T.Vector2(p[1], p[0])), 60), p = q.attributes.position, c = []; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(z, x), k = 1 + .16 * (fbm(Math.cos(a) * 4 + 5, y * 1.5, Math.sin(a) * 4 + 5) - .5) * 2; if (Math.hypot(x, z) > .7) { p.setX(i, x * k); p.setZ(i, z * k); } const lava = Math.max(suave(.93, .985, Math.sin(a * 3 + Math.sin(y * 2.2) * .4)) * suave(.5, 1.6, y), Math.hypot(x, z) < .75 ? 1 : 0), co = lin('#54443c').lerp(lin('#2d2523'), suave(1, 4, y) * .7).multiplyScalar(.8 + .5 * fbm(x * 2, y * 2, z * 2)).lerp(new T.Color(3.2, .55, .04), lava); c.push(co.r, co.g, co.b); } q.setAttribute('color', new T.Float32BufferAttribute(c, 3)); q.computeVertexNormals(); const o = new T.Mesh(q, new T.MeshStandardMaterial({ vertexColors: true, roughness: .95, side: T.DoubleSide })); o.userData.move = 1; g.add(o); },
    montanha(g) { const q = new T.PlaneGeometry(10, 8, 60, 48); q.rotateX(-PI / 2); const p = q.attributes.position, c = []; for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), r = Math.max(0, 1 - Math.hypot(x / 5, z / 4)), h = Math.pow(r, 1.25) * 5.2 * (.72 + .6 * fbm(x * .7 + 3, z * .7 + 8)); p.setY(i, h); const co = lin('#6f7682').lerp(lin('#f6faff'), suave(1.3, 2.3, h + 1.2 * fbm(x * 2, z * 2))); c.push(co.r, co.g, co.b); } q.setAttribute('color', new T.Float32BufferAttribute(c, 3)); q.computeVertexNormals(); const o = new T.Mesh(q, new T.MeshStandardMaterial({ vertexColors: true, roughness: .9 })); o.userData.move = 1; g.add(o); },
    maca(g) { const o = new T.Mesh(pilha([[.1, .01, .01], [.02, .2, .2], [.12, .42, .42], [.45, .56, .56], [.75, .5, .5], [.9, .25, .25], [.8, .02, .02]], 32), mat('#c81e1e', 'brilho')); g.add(o, entre([0, .78, 0], [.06, 1.1, 0], .025, mat('#5b3a1e'))); g.add(peca(esf, mat('#57a033'), .2, 1.02, 0, .17, .02, .08, 0, 0, .35)); },
    pera(g) { g.add(new T.Mesh(pilha([[.06, .01, .01], [.02, .2, .2], [.15, .42, .42], [.4, .5, .5], [.7, .36, .36], [1, .22, .22], [1.15, .15, .15], [1.16, .01, .01]], 32), mat('#b9c63a', 'brilho')), entre([0, 1.12, 0], [.05, 1.36, 0], .025, mat('#5b3a1e'))); g.add(peca(esf, mat('#57a033'), .18, 1.25, 0, .16, .02, .07, 0, 0, .35)); },
    banana(g) { const am = mat('#f2c81e'); for (const z of [-.16, .02, .2]) { const M = new Malha(), l = []; for (let i = 0; i <= 6; i++) { const a = -2.75 + i * .4, r = i === 0 || i === 6 ? .04 : .13; l.push([Math.cos(a) * .85, Math.sin(a) * .85 + .9, r, r]); } M.tubo(l, { n: 26, seg: 12, z, quad: .8, cor: t => t < .07 || t > .95 ? lin('#5a4215') : lin('#f0c418'), ossos: [[0, 0, 99]] }); const o = new T.Mesh(M.geo(), bananaM()); g.add(o); } },
    melancia(g) { const s = new T.Shape(); s.absarc(0, 0, 1, PI, 2 * PI); s.closePath(); const f = (r, cor, d) => { const q = new T.Shape(); q.absarc(0, 0, r, PI, 2 * PI); q.closePath(); const e = new T.ExtrudeGeometry(q, { depth: d, bevelEnabled: false, curveSegments: 28 }); e.translate(0, .8, -d / 2); return new T.Mesh(e, mat(cor, 'brilho')); }; g.add(f(1, '#2f7d32', .34), f(.94, '#d9efb0', .36), f(.86, '#e23b3f', .38)); for (let i = 0; i < 9; i++) { const a = PI + .35 + (i % 5) * .6, r = i < 5 ? .62 : .33; for (const z of [-.195, .195]) g.add(peca(esfP, mat('#1c120c'), Math.cos(a) * r, .8 + Math.sin(a) * r, z, .03, .05, .015)); } },
    uva(g) { const m = mat('#6b2f8f', 'brilho'); semear(6); for (let k = 0; k < 6; k++) { const n = [6, 7, 6, 4, 3, 1][k], r = [.32, .36, .3, .2, .12, 0][k]; for (let i = 0; i < n; i++) { const a = i / n * 2 * PI + k; g.add(peca(esf, m, Math.cos(a) * r, .95 - k * .19, Math.sin(a) * r, .155)); } } g.add(entre([0, .95, 0], [.04, 1.35, 0], .03, mat('#6b4a24')), peca(esf, mat('#5fa03a'), .2, 1.2, 0, .24, .03, .18, .3, 0, .3)); },
    cenoura(g) { const q = pilha([[0, .02, .02], [.2, .1, .1], [.6, .19, .19], [1, .25, .25], [1.12, .16, .16], [1.12, .01, .01]], 24), p = q.attributes.position; for (let i = 0; i < p.count; i++) { const k = 1 + .035 * Math.sin(p.getY(i) * 60); p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); } g.add(new T.Mesh(q, mat('#ef7d1a'))); for (let i = 0; i < 9; i++) { const a = i * .7; g.add(entre([0, 1.1, 0], [Math.cos(a) * .24, 1.6 + .1 * (i % 3), Math.sin(a) * .24], .035, mat('#4b9a35'), cone)); } g.rotation.z = -.5; },
    morango(g) { g.add(new T.Mesh(pilha([[0, .02, .02], [.15, .22, .22], [.45, .42, .42], [.75, .45, .45], [.92, .25, .25], [.93, .01, .01]], 28), mat('#d9202c', 'brilho'))); for (let i = 0; i < 70; i++) { const y = .1 + (i / 70) * .72, a = i * 2.4, r = y < .45 ? .12 + y * .68 : .44; g.add(peca(esfP, mat('#f3d35c'), Math.cos(a) * r, y, Math.sin(a) * r, .016, .026, .016)); } for (let i = 0; i < 7; i++) { const a = i / 7 * 2 * PI; g.add(entre([0, .95, 0], [Math.cos(a) * .4, .88, Math.sin(a) * .4], .07, mat('#4b9a35'), cone)); } },
    brocolis(g) { g.add(new T.Mesh(pilha([[0, .16, .16], [.4, .15, .15], [.6, .25, .25]]), mat('#9ccc65'))); semear(5); for (let i = 0; i < 80; i++) { const a = i * 2.4, y = 1 - 1.1 * i / 80, r = Math.sqrt(Math.max(0, 1 - y * y)); g.add(peca(pedraG(), mat(i % 3 ? '#3b8a35' : '#4d9e3f', 'fosco'), Math.cos(a) * r * .42, .8 + y * .33, Math.sin(a) * r * .42, .13, .13, .13, i, i)); } },
    ovo(g) { const q = pilha([[0, .02, .02], [.08, .26, .26], [.4, .45, .45], [.8, .36, .36], [1.08, .16, .16], [1.15, .02, .02]], 32); g.add(new T.Mesh(q, mat('#f3e6c8'))); semear(21); for (let i = 0; i < 26; i++) { const a = rnd() * 7, y = .1 + rnd() * .95, r = (y < .4 ? .28 + y * .42 : .45 * Math.sqrt(Math.max(0, 1 - ((y - .4) / .77) ** 2))) * .93, s = .06 + rnd() * .05; g.add(peca(esfP, mat(i % 2 ? '#4f8fc0' : '#d98a3a'), Math.cos(a) * r, y, Math.sin(a) * r, s, s, s)); } },
    estrela(g) { const e = new T.Mesh(estrelaG(), new T.MeshStandardMaterial({ color: lin('#ffc21a'), roughness: .25, metalness: .55, emissive: lin('#a06a00'), emissiveIntensity: .55, envMapIntensity: 1.2 })); e.position.y = 1; g.add(e); },
    presente(g) { const l = mat('#ffd23a', 'brilho'); g.add(peca(cubo, mat('#d92b3a', 'brilho'), 0, .5, 0, 1, 1, 1), peca(cubo, mat('#c21f2e', 'brilho'), 0, 1.02, 0, 1.1, .2, 1.1), peca(cubo, l, 0, .56, 0, .18, 1.13, 1.12), peca(cubo, l, 0, .56, 0, 1.12, 1.13, .18)); for (const s of [-1, 1]) { const t = new T.Mesh(new T.TorusGeometry(.18, .06, 8, 20), l); t.position.set(s * .18, 1.28, 0); t.rotation.z = s * .4; t.scale.set(1.2, .8, 1); g.add(t); } },
    gema(g) { const o = new T.Mesh(new T.CylinderGeometry(.42, .7, .3, 8), mat('#35c4e8', 'brilho')), p = new T.Mesh(new T.ConeGeometry(.7, .8, 8), mat('#28a9d6', 'brilho')); o.geometry = suaviza(o.geometry, .1); p.geometry = suaviza(p.geometry, .1); o.position.y = .95; p.position.y = .4; p.rotation.x = PI; g.add(o, p); },
    concha(g) { const m = mat('#f2b8a0', 'brilho'), m2 = mat('#e08f7a', 'brilho'); for (let i = 0; i < 11; i++) { const a = .35 + i / 10 * (PI - .7); g.add(entre([0, .1, 0], [Math.cos(a) * .95, .1 + Math.sin(a) * .95, 0], .11, i % 2 ? m : m2, new T.ConeGeometry(1, 1, 10).rotateX(PI))); } g.add(peca(esf, m2, 0, .1, 0, .28, .13, .14)); },
    ninho(g) { semear(4); for (let i = 0; i < 420; i++) { const a = rnd() * 7, r = 1 + (rnd() - .5) * .35, b = a + (rnd() - .3) * 1.1; g.add(entre([Math.cos(a) * r, .05 + rnd() * .35, Math.sin(a) * r], [Math.cos(b) * r, .05 + rnd() * .4, Math.sin(b) * r], .012, mat(['#8a6a3e', '#a5834f', '#6d5230'][i % 3], 'fosco'))); } g.add(peca(cil, mat('#7a5f3a', 'fosco'), 0, .08, 0, 1, .14, 1)); },
    grama(g) { const P = [], V = [], N = [], I = []; for (let i = 0; i < 3; i++) { const a = i * PI / 3; carta(P, V, N, I, new T.Vector3(0, -.03, 0), .5, new T.Vector3(Math.cos(a), 0, Math.sin(a)), new T.Vector3(0, 1, 0), new T.Vector3(0, -2, 0), .62); } g.add(new T.Mesh(geoC(P, V, N, I), folhaMat('#4a7a2a', 'grama'))); },
    bomba(g) { const p = mat('#23262c', 'brilho'), b = mat('#ffffff', 'brilho'); g.add(peca(esf, p, 0, .5, 0, .5), peca(cil, mat('#9aa2ab', 'metal'), 0, 1, 0, .15, .16, .15), entre([0, 1.05, 0], [.12, 1.3, 0], .03, mat('#d9b27a', 'fosco')), peca(esfP, mat('#ff8a1f', 'luz'), .13, 1.34, 0, .09)); for (const s of [-1, 1]) g.add(peca(esf, b, s * .17, .6, .4, .12, .15, .1), peca(esfP, mat('#111111', 'brilho'), s * .16, .6, .49, .055, .07, .04)); const m = new T.Mesh(new T.TorusGeometry(.14, .025, 6, 16, PI), b); m.position.set(0, .4, .475); m.rotation.z = PI; m.rotation.x = .2; g.add(m); },
    rampa(g) { const s = new T.Shape([new T.Vector2(-2, 0), new T.Vector2(2, 0), new T.Vector2(2, 1.05)]), e = new T.ExtrudeGeometry(s, { depth: 6, bevelEnabled: false }); e.translate(0, 0, -3); g.add(new T.Mesh(suaviza(e, .2), mat('#e8432f', 'brilho'))); for (let i = 0; i < 4; i++) g.add(peca(cubo, mat(i % 2 ? '#ffffff' : '#ffd23a', 'brilho'), -1.5 + i, .16 + i * .262, 0, .42, .03, 5.6, 0, 0, .257)); },
    poste(g) { const m = mat('#3b4148', 'metal'); g.add(entre([0, 0, 0], [0, 4.2, 0], .06, m), entre([0, 4.2, 0], [.8, 4.5, 0], .04, m), peca(esf, mat('#fff2c0', 'luz'), .85, 4.43, 0, .2, .09, .13)); }
  };
  let _bm = null; const bananaM = () => _bm || (_bm = new T.MeshStandardMaterial({ vertexColors: false, color: lin('#f0c418'), roughness: .4 }));
  function predio(g, and, cor, sem) {
    const k = tela(256, 512), c = k.getContext('2d'); semear(sem); c.fillStyle = cor; c.fillRect(0, 0, 256, 512); for (let i = 0; i < 900; i++) { c.fillStyle = `rgba(${rnd() < .5 ? '0,0,0' : '255,255,255'},.05)`; c.fillRect(rnd() * 256, rnd() * 512, 20, 3); }
    for (let y = 0; y < 8; y++) for (let x = 0; x < 4; x++) { c.fillStyle = 'rgba(0,0,0,.25)'; c.fillRect(x * 64 + 10, y * 64 + 11, 46, 46); const q = c.createLinearGradient(0, y * 64 + 10, 0, y * 64 + 54); q.addColorStop(0, rnd() < .2 ? '#ffe9a8' : '#a9d2e6'); q.addColorStop(1, '#4b7088'); c.fillStyle = q; c.fillRect(x * 64 + 13, y * 64 + 10, 40, 42); c.fillStyle = '#f0ece4'; c.fillRect(x * 64 + 32, y * 64 + 10, 3, 42); c.fillRect(x * 64 + 9, y * 64 + 52, 48, 5); }
    const h = and * .9, m = new T.MeshStandardMaterial({ map: textura(k), roughness: .7, envMapIntensity: .6 }), b = new T.BoxGeometry(3.2, h, 3.2), u = b.attributes.uv; for (let i = 0; i < u.count; i++) { const f = Math.floor(i / 4); if (f === 2 || f === 3) u.setXY(i, .01, .02); else u.setY(i, u.getY(i) * and / 8); } g.add(peca(b, m, 0, h / 2, 0)); g.add(peca(cubo, mat('#8c8c8c', 'fosco'), 0, h + .05, 0, 3.4, .2, 3.4), peca(cubo, mat('#9aa3ab', 'fosco'), .6, h + .45, .4, .9, .7, .8), peca(cubo, mat('#4a5058'), 0, .5, 1.61, 1, 1, .05), peca(cubo, mat(['#c8452f', '#2f7dc8', '#2f9a5a'][sem % 3], 'fosco'), 0, 1.15, 1.85, 2.6, .07, .6, .25));
  }
  const _co = {};
  function coisa(nome) { if (!_co[nome]) { const g = new T.Group(); COISAS[nome](g); const f = new T.Group(); f.add(g); const mv = []; g.traverse(o => { if (o.userData.move) mv.push(o); }); _co[nome] = mv.length ? f : junta(f); f.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } }); } return _co[nome]; }

  return { T, lin, mat, rnd, semear, fbm, ruido3, suave, lim, tela, textura, relevo, ondas, novoDino, novaCrianca, novoCarro3, RODAS3, coisa, COISAS, folhaMat, ESP, junta, roda3, suaviza, peca, esf, cubo, cil, entre };
})();
