// ============================================================
// BOX DAS PERUANA · servidor da loja
// Firebase (Firestore + Authentication, plano Spark gratuito) ou,
// sem configuração, MODO DEMONSTRAÇÃO com tudo salvo no navegador.
// O site chama window.BDP_BACKEND.chamar(acao, dados).
// Fotos e comprovantes ficam no próprio Firestore (sem Firebase Storage,
// que exige plano pago).
// ============================================================
import { FIREBASE, EMAIL_PAINEL, SENHA_DEMO } from "./firebase-config.js";

const configurado = !!(FIREBASE && FIREBASE.apiKey && !/^COLE/i.test(FIREBASE.apiKey));
const PARTE = 900000;             // caracteres por pedaço de comprovante (doc do Firestore tem limite de 1 MB)
const MAX_COMP = 8 * 1024 * 1024; // 8 MB, como antes

const erro = (msg, status = 400) => { const e = new Error(msg); e.status = status; return e; };
const novoId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const chaveAleatoria = () => { const a = new Uint8Array(18); crypto.getRandomValues(a); return [...a].map(b => b.toString(16).padStart(2, "0")).join(""); };

// ---------- imagens ----------
function carregarImagem(src) {
  return new Promise((ok, falha) => { const i = new Image(); i.onload = () => ok(i); i.onerror = falha; i.src = src; });
}
async function reduzir(src, max, q) {
  const im = await carregarImagem(src);
  const sc = Math.min(1, max / Math.max(im.naturalWidth, im.naturalHeight));
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(im.naturalWidth * sc)); c.height = Math.max(1, Math.round(im.naturalHeight * sc));
  const x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); x.drawImage(im, 0, 0, c.width, c.height);
  return c.toDataURL("image/jpeg", q);
}
const lerComoDataURL = (blob) => new Promise((ok, falha) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = falha; r.readAsDataURL(blob); });

// Comprovante: imagem vira JPEG leve; PDF vai como está (até 8 MB)
async function prepararComprovante(arquivo) {
  if (!arquivo) throw erro("Escolha o arquivo do comprovante.");
  if (arquivo.size > MAX_COMP) throw erro("Arquivo grande demais (máximo 8 MB). Tire um print do comprovante e envie a imagem.");
  const pdf = arquivo.type === "application/pdf" || /\.pdf$/i.test(arquivo.name || "");
  if (pdf) return { mime: "application/pdf", data: await lerComoDataURL(arquivo), nome: arquivo.name || "comprovante.pdf" };
  if (!/^image\//.test(arquivo.type || "image/")) throw erro("Envie uma foto ou um PDF do comprovante.");
  const url = URL.createObjectURL(arquivo);
  try { return { mime: "image/jpeg", data: await reduzir(url, 1600, 0.82), nome: (arquivo.name || "comprovante").replace(/\.\w+$/, "") + ".jpg" }; }
  catch (e) { throw erro("Não consegui ler essa imagem. Tente um print do comprovante."); }
  finally { URL.revokeObjectURL(url); }
}
function dataURLparaBlob(d) {
  const [cab, b64] = d.split(",");
  const mime = (cab.match(/data:([^;]+)/) || [])[1] || "application/octet-stream";
  const bin = atob(b64); const u = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
  return new Blob([u], { type: mime });
}
// Itens do pedido (com a foto de cada peça) para a aba Pedidos do painel
const limparItens = (L) => (Array.isArray(L) ? L : []).slice(0, 60).map((i) => ({
  id: String(i.id || "").slice(0, 60), n: String(i.n || "").slice(0, 100), c: String(i.c || "").slice(0, 40),
  s: String(i.s || "").slice(0, 20), q: Math.max(0, Math.min(9999, parseInt(i.q, 10) || 0)), v: Number(i.v) || 0,
  img: /^(fs:[a-z0-9_]+|[a-z0-9-]+\.(webp|jpe?g|png))$/i.test(i.img || "") ? i.img : ""
}));
// Estoque: ao marcar o pedido como pago (ou enviado/entregue) as peças saem do estoque;
// ao cancelar (ou voltar para novo) elas voltam. Só mexe em produtos com estoque controlado.
const CONTA = ["pago", "enviado", "entregue"];
function decidirEstoque(o, st) {
  const feita = !!o.baixa;
  if (CONTA.includes(st) && !feita) return -1;
  if (!CONTA.includes(st) && feita) return 1;
  return 0;
}
function mexerEstoque(prod, itens, sinal) {
  if (!prod || !prod.ctrl) return null;
  const est = { ...(prod.est || {}) };
  let mudou = false;
  for (const i of itens) {
    if (String(i.id) !== String(prod.id)) continue;
    const k = `${i.s}|${i.c}`;
    est[k] = Math.max(0, (Number(est[k]) || 0) + sinal * (Number(i.q) || 0));
    mudou = true;
  }
  return mudou ? est : null;
}
const ordenarProdutos = (L) => L.sort((a, b) => (Number(a.ord) || 0) - (Number(b.ord) || 0));
const resumoPedido = (id, o, comp) => ({
  id, no: o.no, nome: o.nome, tel: o.tel || "", total: o.total, mode: o.mode, vend: o.vend || "", msg: o.msg, st: (o.st || "novo") === "novo" && comp ? "comprovante enviado" : (o.st || "novo"),
  t: Math.floor((o.t?.toMillis ? o.t.toMillis() : Number(o.t) || Date.now()) / 1000),
  temComp: !!comp, compMime: comp?.mime || "", itens: Array.isArray(o.itens) ? o.itens : [], baixa: !!o.baixa
});

// =================================================================
// FIREBASE
// =================================================================
async function criarFirebase() {
  const V = "10.12.2", B = `https://www.gstatic.com/firebasejs/${V}/`;
  const [{ initializeApp }, fs, au] = await Promise.all([import(B + "firebase-app.js"), import(B + "firebase-firestore.js"), import(B + "firebase-auth.js")]);
  const { initializeFirestore, persistentLocalCache, persistentMultipleTabManager, getFirestore, doc, getDoc, getDocs, setDoc, deleteDoc, updateDoc, collection, query, where, orderBy, serverTimestamp, writeBatch, runTransaction } = fs;
  const { getAuth, signInWithEmailAndPassword, signOut, onAuthStateChanged, setPersistence, browserSessionPersistence, reauthenticateWithCredential, EmailAuthProvider, updatePassword } = au;

  const app = initializeApp(FIREBASE);
  let db;
  try { db = initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) }); } catch (e) { db = getFirestore(app); }
  const auth = getAuth(app);
  try { await setPersistence(auth, browserSessionPersistence); } catch (e) { }
  let usuario = null;
  const pronto = new Promise((ok) => onAuthStateChanged(auth, (u) => { usuario = u; ok(); }));

  const salvos = new Map(); // produto id -> JSON salvo (para gravar só o que mudou)
  const fotos = new Map();

  const traduzir = (e) => {
    const c = e?.code || "";
    if (/permission-denied|unauthenticated/.test(c)) return erro("Sua sessão expirou. Entre de novo.", 401);
    if (/unavailable|network/.test(c)) return erro("Sem conexão com a internet. Tente de novo.", 503);
    return e?.status ? e : erro(e?.message || "Erro inesperado.");
  };
  const comoPainel = () => { if (!usuario) throw erro("Entre com a senha da loja.", 401); };

  const acoes = {
    async dados() {
      const [st, pr] = await Promise.all([getDoc(doc(db, "store", "main")), getDocs(collection(db, "products"))]);
      const products = ordenarProdutos(pr.docs.map((d) => d.data()));
      salvos.clear(); products.forEach((p) => salvos.set(String(p.id), JSON.stringify(p)));
      return { ok: true, store: st.exists() ? st.data() : null, products };
    },
    async entrar({ senha }) {
      if (!senha) throw erro("Digite a senha.");
      try { const r = await signInWithEmailAndPassword(auth, EMAIL_PAINEL, senha); usuario = r.user; }
      catch (e) {
        const c = e.code || "";
        if (/too-many-requests/.test(c)) throw erro("Muitas tentativas erradas. Aguarde alguns minutos e tente de novo.", 429);
        if (/network/.test(c)) throw erro("Sem conexão com a internet.", 503);
        throw erro("Senha incorreta.", 401);
      }
      return { ok: true, token: "firebase", trocar: false };
    },
    async sair() { await signOut(auth); usuario = null; return { ok: true }; },
    async senha({ atual, nova }) {
      comoPainel();
      if (!nova || nova.length < 8) throw erro("A senha nova precisa ter pelo menos 8 caracteres.");
      try { await reauthenticateWithCredential(usuario, EmailAuthProvider.credential(EMAIL_PAINEL, atual || "")); }
      catch (e) { throw erro(/too-many/.test(e.code || "") ? "Muitas tentativas. Aguarde alguns minutos." : "A senha atual está incorreta."); }
      await updatePassword(usuario, nova);
      return { ok: true };
    },
    async salvar({ store, products }) {
      comoPainel();
      const ops = [{ tipo: "set", ref: doc(db, "store", "main"), data: store }];
      const novos = new Set();
      for (const p of products) {
        const id = String(p.id); novos.add(id);
        const j = JSON.stringify(p);
        if (salvos.get(id) !== j) ops.push({ tipo: "set", ref: doc(db, "products", id), data: p, id, j });
      }
      for (const id of salvos.keys()) if (!novos.has(id)) ops.push({ tipo: "del", ref: doc(db, "products", id), id });
      for (let i = 0; i < ops.length; i += 400) {
        const b = writeBatch(db);
        ops.slice(i, i + 400).forEach((o) => o.tipo === "set" ? b.set(o.ref, o.data) : b.delete(o.ref));
        await b.commit();
      }
      ops.forEach((o) => { if (o.tipo === "set" && o.id) salvos.set(o.id, o.j); if (o.tipo === "del") salvos.delete(o.id); });
      return { ok: true };
    },
    async foto({ data }) {
      comoPainel();
      const id = novoId(), mini = await reduzir(data, 420, 0.74);
      const b = writeBatch(db);
      b.set(doc(db, "fotos", id), { d: data });
      b.set(doc(db, "fotos", id + "_t"), { d: mini });
      await b.commit();
      fotos.set(id, data); fotos.set(id + "_t", mini);
      return { ok: true, arquivo: "fs:" + id };
    },
    async obterFoto({ id }) {
      if (fotos.has(id)) return fotos.get(id);
      const s = await getDoc(doc(db, "fotos", id));
      let d = s.exists() ? s.data().d : "";
      if (!d && id.endsWith("_t")) return acoes.obterFoto({ id: id.slice(0, -2) });
      fotos.set(id, d); return d;
    },
    async pedido(b) {
      const id = novoId(), chave = chaveAleatoria();
      await setDoc(doc(db, "pedidos", id), {
        no: String(b.no || "").slice(0, 12), mode: b.mode === "atacado" ? "atacado" : "varejo",
        total: Number(b.total) || 0, nome: String(b.nome || "").slice(0, 80), tel: String(b.tel || "").slice(0, 30),
        vend: String(b.vend || "").slice(0, 60), msg: String(b.msg || "").slice(0, 15000),
        itens: limparItens(b.itens), st: "novo", chave, t: serverTimestamp()
      });
      return { ok: true, id, chave };
    },
    async comprovante({ id, chave, arquivo }) {
      const c = await prepararComprovante(arquivo);
      const partes = Math.ceil(c.data.length / PARTE);
      if (partes > 12) throw erro("Arquivo grande demais. Envie um print do comprovante.");
      const cid = id + "_" + Date.now();
      await setDoc(doc(db, "comprovantes", cid), { pedido: id, chave, mime: c.mime, nome: c.nome.slice(0, 80), partes, t: serverTimestamp() });
      for (let i = 0; i < partes; i++) await setDoc(doc(db, "comprovantes", cid, "partes", String(i)), { chave, d: c.data.slice(i * PARTE, (i + 1) * PARTE) });
      return { ok: true };
    },
    async pedidos() {
      comoPainel();
      const [ps, cs] = await Promise.all([getDocs(query(collection(db, "pedidos"), orderBy("t", "desc"))), getDocs(collection(db, "comprovantes"))]);
      const ultimo = new Map();
      cs.docs.forEach((d) => { const c = d.data(); const t = c.t?.toMillis ? c.t.toMillis() : 0; const u = ultimo.get(c.pedido); if (!u || t > u.t) ultimo.set(c.pedido, { ...c, t, cid: d.id }); });
      return { ok: true, pedidos: ps.docs.map((d) => resumoPedido(d.id, d.data(), ultimo.get(d.id))) };
    },
    async status({ id, st }) {
      comoPainel();
      st = String(st).slice(0, 30);
      return runTransaction(db, async (tx) => {
        const pref = doc(db, "pedidos", id);
        const ps = await tx.get(pref);
        if (!ps.exists()) throw erro("Pedido não encontrado.", 404);
        const o = ps.data(), sinal = decidirEstoque(o, st), itens = Array.isArray(o.itens) ? o.itens : [];
        const mudados = [];
        if (sinal && itens.length) {
          const ids = [...new Set(itens.map((i) => String(i.id)).filter(Boolean))];
          const docs = await Promise.all(ids.map((pid) => tx.get(doc(db, "products", pid))));
          docs.forEach((d) => { if (!d.exists()) return; const est = mexerEstoque(d.data(), itens, sinal); if (est) mudados.push({ ref: d.ref, id: d.id, est }); });
          mudados.forEach((m) => tx.update(m.ref, { est: m.est }));
        }
        const baixa = sinal ? sinal < 0 : !!o.baixa;
        tx.update(pref, { st, baixa });
        mudados.forEach((m) => salvos.delete(m.id)); // força regravar o produto inteiro no próximo "Salvar no site"
        return { ok: true, baixa, estoque: sinal < 0 ? "baixa" : sinal > 0 ? "devolvido" : null, products: mudados.map((m) => ({ id: m.id, est: m.est })) };
      });
    },
    async apagar({ id }) {
      comoPainel();
      const cs = await getDocs(query(collection(db, "comprovantes"), where("pedido", "==", id)));
      for (const c of cs.docs) {
        const n = c.data().partes || 0;
        for (let i = 0; i < n; i++) await deleteDoc(doc(db, "comprovantes", c.id, "partes", String(i)));
        await deleteDoc(c.ref);
      }
      await deleteDoc(doc(db, "pedidos", id));
      return { ok: true };
    },
    async arquivo({ id }) {
      comoPainel();
      const cs = await getDocs(query(collection(db, "comprovantes"), where("pedido", "==", id)));
      if (cs.empty) throw erro("Este pedido não tem comprovante.", 404);
      const c = cs.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => (b.t?.toMillis?.() || 0) - (a.t?.toMillis?.() || 0))[0];
      let d = "";
      for (let i = 0; i < c.partes; i++) { const p = await getDoc(doc(db, "comprovantes", c.id, "partes", String(i))); d += p.exists() ? p.data().d : ""; }
      return dataURLparaBlob(d);
    }
  };

  return {
    demo: false,
    async logado() { await pronto; return !!usuario; },
    async chamar(acao, dados = {}) {
      const f = acoes[acao]; if (!f) throw erro("Ação desconhecida: " + acao);
      if (acao !== "entrar" && acao !== "dados" && acao !== "pedido" && acao !== "comprovante" && acao !== "obterFoto") await pronto;
      try { return await f(dados); } catch (e) { throw traduzir(e); }
    }
  };
}

// =================================================================
// MODO DEMONSTRAÇÃO (sem Firebase): tudo no navegador
// =================================================================
function criarDemo() {
  const CHAVE = "bdp_demo_db_v1";
  const ler = () => { try { return JSON.parse(localStorage.getItem(CHAVE)) || {}; } catch (e) { return {}; } };
  const gravar = (b) => {
    try { localStorage.setItem(CHAVE, JSON.stringify(b)); }
    catch (e) { throw erro("O armazenamento deste navegador encheu. Apague pedidos antigos na aba Pedidos ou use fotos menores."); }
  };
  const banco = () => { const b = ler(); b.fotos ||= {}; b.pedidos ||= {}; b.comps ||= {}; return b; };
  let logado = false;
  try { logado = sessionStorage.getItem("bdp_demo_login") === "1"; } catch (e) { }
  const comoPainel = () => { if (!logado) throw erro("Entre com a senha da loja.", 401); };

  const acoes = {
    async dados() { const b = banco(); return { ok: true, store: b.store || null, products: ordenarProdutos(b.products || []) }; },
    async entrar({ senha }) {
      const b = banco();
      if (!senha) throw erro("Digite a senha.");
      if (senha !== (b.senha || SENHA_DEMO)) throw erro("Senha incorreta.", 401);
      logado = true; try { sessionStorage.setItem("bdp_demo_login", "1"); } catch (e) { }
      return { ok: true, token: "demo", trocar: false };
    },
    async sair() { logado = false; try { sessionStorage.removeItem("bdp_demo_login"); } catch (e) { } return { ok: true }; },
    async senha({ atual, nova }) {
      comoPainel(); const b = banco();
      if (atual !== (b.senha || SENHA_DEMO)) throw erro("A senha atual está incorreta.");
      if (!nova || nova.length < 8) throw erro("A senha nova precisa ter pelo menos 8 caracteres.");
      b.senha = nova; gravar(b); return { ok: true };
    },
    async salvar({ store, products }) { comoPainel(); const b = banco(); b.store = store; b.products = products; gravar(b); return { ok: true }; },
    async foto({ data }) {
      comoPainel(); const b = banco(), id = novoId();
      b.fotos[id] = data; b.fotos[id + "_t"] = await reduzir(data, 420, 0.74); gravar(b);
      return { ok: true, arquivo: "fs:" + id };
    },
    async obterFoto({ id }) { const f = banco().fotos; return f[id] || f[id.replace(/_t$/, "")] || ""; },
    async pedido(x) {
      const b = banco(), id = novoId(), chave = chaveAleatoria();
      b.pedidos[id] = { no: x.no, mode: x.mode, total: x.total, nome: x.nome, tel: x.tel, vend: x.vend, msg: x.msg, itens: limparItens(x.itens), st: "novo", chave, t: Date.now() };
      gravar(b); return { ok: true, id, chave };
    },
    async comprovante({ id, chave, arquivo }) {
      const b = banco(), o = b.pedidos[id];
      if (!o || o.chave !== chave) throw erro("Pedido não encontrado.");
      const c = await prepararComprovante(arquivo);
      if (c.data.length > 3500000) throw erro("Na demonstração, envie um arquivo de até 2,5 MB (no site publicado vale até 8 MB).");
      b.comps[id] = { mime: c.mime, nome: c.nome, d: c.data, t: Date.now() }; gravar(b); return { ok: true };
    },
    async pedidos() {
      comoPainel(); const b = banco();
      const L = Object.entries(b.pedidos).sort((x, y) => y[1].t - x[1].t).map(([id, o]) => resumoPedido(id, o, b.comps[id]));
      return { ok: true, pedidos: L };
    },
    async status({ id, st }) {
      comoPainel(); const b = banco(), o = b.pedidos[id];
      if (!o) throw erro("Pedido não encontrado.", 404);
      const sinal = decidirEstoque(o, st), itens = o.itens || [], mudados = [];
      if (sinal && itens.length && Array.isArray(b.products)) {
        b.products.forEach((p) => { const est = mexerEstoque(p, itens, sinal); if (est) { p.est = est; mudados.push({ id: p.id, est }); } });
      }
      if (sinal) o.baixa = sinal < 0;
      o.st = st; gravar(b);
      return { ok: true, baixa: !!o.baixa, estoque: sinal < 0 ? "baixa" : sinal > 0 ? "devolvido" : null, products: mudados };
    },
    async apagar({ id }) { comoPainel(); const b = banco(); delete b.pedidos[id]; delete b.comps[id]; gravar(b); return { ok: true }; },
    async arquivo({ id }) { comoPainel(); const c = banco().comps[id]; if (!c) throw erro("Este pedido não tem comprovante.", 404); return dataURLparaBlob(c.d); }
  };
  return {
    demo: true,
    async logado() { return logado; },
    async chamar(acao, dados = {}) { const f = acoes[acao]; if (!f) throw erro("Ação desconhecida: " + acao); return f(dados); }
  };
}

// ---------- liga o site ----------
let backend;
try { backend = configurado ? await criarFirebase() : criarDemo(); }
catch (e) { console.error("Firebase não carregou", e); backend = null; }
window.BDP_BACKEND = backend;
window.dispatchEvent(new Event("bdp-backend"));
