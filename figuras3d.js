/* GM – Terra dos Dinos · figuras 3D: fotografa os modelos (modelos3d.js) e entrega a imagem para o desenho 2D do jogo. */
'use strict';
const R3 = (() => {
  if (!M3) return null;
  const T = THREE, { lin } = M3; let R;
  try { R = new T.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'high-performance' }); } catch (e) { return null; }
  const LADO = 768; let bw = LADO, bh = LADO;
  R.setPixelRatio(1); R.setSize(bw, bh, false); R.outputEncoding = T.sRGBEncoding; R.toneMapping = T.ACESFilmicToneMapping; R.toneMappingExposure = .74; R.shadowMap.enabled = true; R.shadowMap.type = T.PCFSoftShadowMap; R.setClearColor(0, 0);
  const gl = R.domElement;

  /* reflexos do céu para a tinta, os olhos e o metal */
  function ambiente(alto, meio, chao) {
    const s = new T.Scene(), k = M3.tela(64, 256), g = k.getContext('2d'), q = g.createLinearGradient(0, 0, 0, 256); q.addColorStop(0, alto); q.addColorStop(.46, meio); q.addColorStop(.52, chao); q.addColorStop(1, chao); g.fillStyle = q; g.fillRect(0, 0, 64, 256);
    s.add(new T.Mesh(new T.SphereGeometry(50, 24, 16), new T.MeshBasicMaterial({ map: M3.textura(k), side: T.BackSide })));
    for (const [x, y, z, t] of [[20, 30, 20, 9], [-25, 22, 10, 6]]) { const l = new T.Mesh(new T.SphereGeometry(t, 12, 8), new T.MeshBasicMaterial({ color: new T.Color(5, 4.8, 4.3) })); l.position.set(x, y, z); s.add(l); }
    const p = new T.PMREMGenerator(R), r = p.fromScene(s, .03).texture; p.dispose(); return r;
  }
  const env = ambiente('#5b9be0', '#e4f1fb', '#7d7a62');
  const cena = new T.Scene(); cena.environment = env;
  const sol = new T.DirectionalLight('#fff1da', 2.0); sol.position.set(2.2, 4.5, 4); cena.add(sol, new T.HemisphereLight('#dcecff', '#8a7a5c', .22)); const contra = new T.DirectionalLight('#cfe4ff', .9); contra.position.set(-3, 3, -4); cena.add(contra);
  const persp = new T.PerspectiveCamera(20, 1, .1, 60), orto = new T.OrthographicCamera(-1, 1, 1, -1, .1, 60), v = new T.Vector3();
  let atual = null; const palco = o => { if (atual !== o) { if (atual) cena.remove(atual); atual = o; if (o) cena.add(o); } };

  /* Fotografa o palco: janela de l × a unidades, centrada em (cx, cy); devolve onde ficou a origem (0..1) */
  function foto(cam, pw, ph) { R.setViewport(0, 0, pw, ph); R.setScissor(0, 0, pw, ph); R.setScissorTest(true); R.setClearColor(0, 0); R.render(cena, cam); R.setScissorTest(false); }
  function mira(l, a, cx, cy, alto, D = 9) { persp.fov = 2 * Math.atan(a / 2 / D) * 180 / Math.PI; persp.aspect = l / a; persp.position.set(cx, cy + alto, D); persp.lookAt(cx, cy, 0); persp.updateProjectionMatrix(); persp.updateMatrixWorld(true); return persp; }
  const escala = c => { const m = c.getTransform(); return Math.hypot(m.a, m.b); };
  function cola(c, cam, l, a, x, y, s, pe) {      // desenha a foto com o ponto pe do modelo em (x, y); s = pixels por unidade
    const k = Math.min(escala(c) * s, bw / l, bh / a), pw = Math.max(8, Math.round(l * k)), ph = Math.max(8, Math.round(a * k)); foto(cam, pw, ph); v.copy(pe).project(cam); const ox = (v.x + 1) / 2, oy = (1 - v.y) / 2;
    c.drawImage(gl, 1, bh - ph + 1, pw - 2, ph - 2, x - ox * l * s + l * s / pw, y - oy * a * s + a * s / ph, l * s * (1 - 2 / pw), a * s * (1 - 2 / ph));
  }
  const ZERO = new T.Vector3();

  /* ---------- dinos ---------- */
  const dinos = new Map(), boca = {}, GIRO = -.5;
  function pegaDino(tipo, cor) { const ch = tipo + (cor || ''); let d = dinos.get(ch); if (!d) { d = M3.novoDino(tipo, cor); dinos.set(ch, d); if (dinos.size > 18) dinos.delete(dinos.keys().next().value); } return d; }
  const JAN = { l: 3.2, a: 2.5, cx: -.1, cy: .85, alto: 1.7 };
  function dino(c, x, y, s, tipo, cor, t, o) {
    const d = pegaDino(tipo, cor); d.pose(t, o); d.g.rotation.y = o.giro != null ? o.giro : GIRO; palco(d.g); const sobe = d.E.voa ? 0 : 0;
    cola(c, mira(JAN.l, JAN.a, JAN.cx, JAN.cy + sobe, JAN.alto), JAN.l, JAN.a, x, y, s, ZERO);
  }
  function bocaDe(tipo) {      // onde fica a boca, em unidades do dino, a partir dos pés
    if (boca[tipo]) return boca[tipo]; const d = pegaDino(tipo), cam = mira(JAN.l, JAN.a, JAN.cx, JAN.cy, JAN.alto); v.set(d.bocaP[0], d.bocaP[1], 0).applyAxisAngle(new T.Vector3(0, 1, 0), GIRO).project(cam); const p = [v.x * JAN.l / 2, v.y * JAN.a / 2]; v.copy(ZERO).project(cam); return boca[tipo] = [p[0] - v.x * JAN.l / 2, -(p[1] - v.y * JAN.a / 2)];
  }

  /* ---------- crianças e carros ---------- */
  const gente = new Map(), carros = new Map();
  function pegaCrianca(vis, uso = '') { const ch = uso + JSON.stringify(vis); let k = gente.get(ch); if (!k) { k = M3.novaCrianca(vis); gente.set(ch, k); if (gente.size > 14) gente.delete(gente.keys().next().value); } return k; }
  function crianca(c, x, y, s, vis, t, o = {}) { const k = pegaCrianca(vis); k.pose(t, o); k.g.position.set(0, 0, 0); k.g.scale.setScalar(1); k.g.rotation.set(0, (o.giro != null ? o.giro : 0) - Math.PI / 2, 0); palco(k.g); if (o.busto) cola(c, mira(.52, .52, 0, .9, .02, 5), .52, .52, x, y, s, new T.Vector3(0, .9, 0)); else cola(c, mira(1.1, 1.35, 0, .58, .35, 6), 1.1, 1.35, x, y, s, ZERO); }
  function pegaCarro(mod, cor, vis) { const ch = mod + cor + JSON.stringify(vis); let k = carros.get(ch); if (!k) { k = M3.novoCarro3(mod, cor, vis ? M3.novaCrianca(vis) : null); carros.set(ch, k); if (carros.size > 16) carros.delete(carros.keys().next().value); } return k; }
  function carro(c, x, y, L, mod, cor, vis, t, giro, o = {}) {
    const k = pegaCarro(mod, cor, vis); k.pose(t, giro); k.mostraRodas(!o.semRodas); k.g.position.set(0, 0, 0); k.g.rotation.set(0, o.lado ? 0 : o.giro != null ? o.giro : -.42, 0); palco(k.g); let cam;
    if (o.lado) { orto.left = -.75; orto.right = .75; orto.top = 1.05; orto.bottom = -.15; orto.position.set(0, 0, 9); orto.rotation.set(0, 0, 0); orto.updateProjectionMatrix(); orto.updateMatrixWorld(true); cam = orto; cola(c, cam, 1.5, 1.2, x, y, L, ZERO); } else cola(c, mira(1.5, 1.2, 0, .4, .9, 6), 1.5, 1.2, x, y, L, ZERO);
    k.mostraRodas(true);
  }
  function carroTopo(c, x, y, L, mod, cor, vis, t) { const k = pegaCarro(mod, cor, vis); k.pose(t, t * 8); k.g.position.set(0, 0, 0); k.g.rotation.set(0, Math.PI / 2, 0); palco(k.g); orto.left = -.4; orto.right = .4; orto.top = .7; orto.bottom = -.7; orto.position.set(0, 8, 3.2); orto.up.set(0, 1, 0); orto.lookAt(0, .15, 0); orto.updateProjectionMatrix(); orto.updateMatrixWorld(true); cola(c, orto, .8, 1.4, x, y, L, ZERO); }

  /* ---------- objetos: foto única, guardada ---------- */
  const figs = {};
  function guarda(ch, px, faz) { if (figs[ch]) return figs[ch]; const k = M3.tela(px), g = k.getContext('2d'); faz(g, px); return figs[ch] = k; }
  const cx = new T.Box3(), tam = new T.Vector3(), meio = new T.Vector3();
  function figura(nome) {
    return guarda(nome, 320, (g, px) => {
      if (nome[0] === '#') { const tp = +nome.slice(1); g.scale(px / 100, px / 100); const b = bocaDe(tp); dino(g, 46, tp === 1 ? 92 : 84, tp === 1 ? 50 : 58, tp, null, 1, { boca: .3 }); return; }
      const e = nome === 'roda' ? M3.roda3(.5, .34, '#d9dde2') : M3.coisa(nome); let o = e; if (nome === 'roda') { const f = new T.Group(); f.add(e); o = f; } o.rotation.y = ['casa', 'predio', 'predio2', 'predio3', 'presente'].includes(nome) ? .5 : 0; palco(o); o.updateMatrixWorld(true); cx.setFromObject(o); cx.getSize(tam); cx.getCenter(meio); const m = Math.max(Math.hypot(tam.x, tam.z) * .94, tam.y) * 1.03, plano = nome === 'roda';
      const D = m * 4, cam = mira(m, m, meio.x, meio.y, plano ? 0 : m * .55, D); cam.far = D * 3; cam.near = D * .2; cam.updateProjectionMatrix(); foto(cam, px, px); cam.far = 60; cam.near = .1; g.drawImage(gl, 0, bh - px, px, px, 0, 0, px, px);
    });
  }
  function sombra(nome) { return guarda('s' + nome, 320, (g, px) => { g.drawImage(figura(nome), 0, 0); g.globalCompositeOperation = 'source-in'; g.fillStyle = '#1d2b45'; g.fillRect(0, 0, px, px); }); }
  function nuvem() { return guarda('nuvem', 320, (g, px) => { M3.semear(5); for (let i = 0; i < 70; i++) { const x = 60 + M3.rnd() * 200, h = 70 * Math.sin((x - 40) / 240 * Math.PI), y = 200 - M3.rnd() * h, r = 22 + M3.rnd() * 26, q = g.createRadialGradient(x, y - 6, 0, x, y, r); q.addColorStop(0, 'rgba(255,255,255,.55)'); q.addColorStop(.6, 'rgba(248,251,255,.25)'); q.addColorStop(1, 'rgba(235,243,252,0)'); g.fillStyle = q; g.fillRect(0, 0, px, px); } }); }

  function tamanho(w, h) { if (w !== bw || h !== bh) { bw = w; bh = h; R.setSize(w, h, false); } }
  return { R, gl, env, ambiente, dino, bocaDe, crianca, carro, carroTopo, figura, sombra, nuvem, tamanho, padrao: () => tamanho(LADO, LADO), pegaDino };
})();
