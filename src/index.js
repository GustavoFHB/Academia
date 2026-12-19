// API do "Quem foi hoje?" — Cloudflare Worker + D1.
// Tudo que não é /api/* é servido direto da pasta public/ (assets).

const TZ = 'America/Sao_Paulo';
const COOKIE = 'qfh_sessao';
const DIAS_RETROATIVOS = 7;
const SESSAO_DIAS = 180;

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(req);
    try {
      return await rotear(req, env, url);
    } catch (e) {
      if (e instanceof HttpError) return json({ erro: e.message }, e.status);
      console.error(e);
      return json({ erro: 'Erro interno' }, 500);
    }
  },
};

async function rotear(req, env, url) {
  const p = url.pathname;
  const m = req.method;

  if (p === '/api/usuarios' && m === 'GET') return json(await listarUsuarios(env));
  if (p === '/api/login' && m === 'POST') return login(req, env);
  if (p === '/api/logout' && m === 'POST') return json({ ok: true }, 200, { 'set-cookie': cookie('', 0) });

  const uid = await lerSessao(req, env);
  if (!uid) throw new HttpError(401, 'Faça login');

  if (p === '/api/me' && m === 'GET') return json({ usuario_id: uid, hoje: hojeSP() });
  if (p === '/api/painel' && m === 'GET') return painel(env, url, uid);
  if (p === '/api/checkins' && m === 'POST') return marcar(req, env, uid);
  const del = p.match(/^\/api\/checkins\/(\d{4}-\d{2}-\d{2})$/);
  if (del && m === 'DELETE') return desmarcar(env, uid, del[1]);
  if (p === '/api/estatisticas' && m === 'GET') return estatisticas(env, url);

  throw new HttpError(404, 'Rota não encontrada');
}

// ---------- Rotas ----------

async function listarUsuarios(env) {
  const { results } = await env.DB.prepare('SELECT id, nome, cor, meta_semanal FROM usuarios ORDER BY id').all();
  return results;
}

async function login(req, env) {
  const { usuario_id, pin } = await req.json().catch(() => ({}));
  const u = await env.DB.prepare('SELECT id, pin_hash, pin_salt FROM usuarios WHERE id = ?')
    .bind(Number(usuario_id) || 0).first();
  if (!u || typeof pin !== 'string') throw new HttpError(400, 'Dados inválidos');

  const desde = new Date(Date.now() - 15 * 60e3).toISOString();
  const { n } = await env.DB.prepare('SELECT COUNT(*) AS n FROM tentativas_login WHERE usuario_id = ? AND quando > ?')
    .bind(u.id, desde).first();
  if (n >= 5) throw new HttpError(429, 'Muitas tentativas. Espere 15 minutos.');

  if (!igual(await hashPin(pin, u.pin_salt), u.pin_hash)) {
    await env.DB.prepare('INSERT INTO tentativas_login (usuario_id, quando) VALUES (?, ?)')
      .bind(u.id, new Date().toISOString()).run();
    throw new HttpError(401, 'PIN incorreto');
  }

  await env.DB.prepare('DELETE FROM tentativas_login WHERE usuario_id = ?').bind(u.id).run();
  const token = await criarToken(env, u.id);
  return json({ ok: true }, 200, { 'set-cookie': cookie(token, SESSAO_DIAS * 86400) });
}

async function painel(env, url, uid) {
  const hoje = hojeSP();
  const mesParam = url.searchParams.get('mes') || '';
  const mes = /^\d{4}-\d{2}$/.test(mesParam) ? mesParam : hoje.slice(0, 7);

  const usuarios = await listarUsuarios(env);
  const { results: todos } = await env.DB.prepare(
    'SELECT usuario_id, data, tipo_treino, nota FROM checkins ORDER BY data'
  ).all();

  const semanaAtual = inicioSemana(hoje);
  const doMes = todos.filter((c) => c.data.startsWith(mes));
  const seq = sequencias(usuarios, todos, hoje);

  return json({
    hoje,
    mes,
    usuario_id: uid,
    marcado_hoje: todos.some((c) => c.usuario_id === uid && c.data === hoje),
    sequencia_dupla: seq.dupla,
    usuarios: usuarios.map((u) => ({
      ...u,
      dias_mes: doMes.filter((c) => c.usuario_id === u.id).length,
      dias_semana: todos.filter((c) => c.usuario_id === u.id && c.data >= semanaAtual && c.data <= hoje).length,
      sequencia: seq[u.id],
    })),
    checkins: doMes.map(formatarCheckin),
    meus_recentes: todos
      .filter((c) => c.usuario_id === uid && c.data >= somarDias(hoje, -DIAS_RETROATIVOS))
      .map(formatarCheckin),
  });
}

async function marcar(req, env, uid) {
  const b = await req.json().catch(() => ({}));
  const hoje = hojeSP();
  const data = b.data || hoje;
  if (!dataNaJanela(data, hoje)) {
    throw new HttpError(400, `Só dá pra marcar de hoje até ${DIAS_RETROATIVOS} dias atrás`);
  }
  const tipos = Array.isArray(b.tipos)
    ? b.tipos.filter((t) => typeof t === 'string').slice(0, 10).map((t) => t.slice(0, 30))
    : [];
  const nota = typeof b.nota === 'string' ? b.nota.trim().slice(0, 280) : '';

  await env.DB.prepare(
    `INSERT INTO checkins (usuario_id, data, tipo_treino, nota) VALUES (?, ?, ?, ?)
     ON CONFLICT (usuario_id, data) DO UPDATE SET tipo_treino = excluded.tipo_treino, nota = excluded.nota`
  ).bind(uid, data, tipos.length ? JSON.stringify(tipos) : null, nota || null).run();

  return json({ ok: true, data });
}

async function desmarcar(env, uid, data) {
  if (!dataNaJanela(data, hojeSP())) {
    throw new HttpError(400, `Só dá pra desmarcar até ${DIAS_RETROATIVOS} dias atrás`);
  }
  await env.DB.prepare('DELETE FROM checkins WHERE usuario_id = ? AND data = ?').bind(uid, data).run();
  return json({ ok: true });
}

async function estatisticas(env, url) {
  const hoje = hojeSP();
  const anoParam = url.searchParams.get('ano') || '';
  const ano = /^\d{4}$/.test(anoParam) ? anoParam : hoje.slice(0, 4);

  const usuarios = await listarUsuarios(env);
  const { results: todos } = await env.DB.prepare('SELECT usuario_id, data FROM checkins ORDER BY data').all();
  const doAno = todos.filter((c) => c.data.startsWith(ano));

  const porUsuario = usuarios.map((u) => {
    const meus = doAno.filter((c) => c.usuario_id === u.id);
    const porDia = [0, 0, 0, 0, 0, 0, 0]; // 0 = domingo
    meus.forEach((c) => porDia[diaSemana(c.data)]++);
    return {
      ...u,
      total: meus.length,
      por_dia_semana: porDia,
      maior_sequencia: maiorSequencia(u, todos.filter((c) => c.usuario_id === u.id), hoje),
    };
  });

  const meses = [];
  const mesAtual = hoje.slice(0, 7);
  for (let i = 1; i <= 12; i++) {
    const mm = `${ano}-${String(i).padStart(2, '0')}`;
    if (mm > mesAtual) break;
    const contagem = usuarios.map((u) => ({
      id: u.id,
      dias: doAno.filter((c) => c.usuario_id === u.id && c.data.startsWith(mm)).length,
    }));
    if (contagem.every((c) => c.dias === 0)) continue;
    const max = Math.max(...contagem.map((c) => c.dias));
    const lideres = contagem.filter((c) => c.dias === max);
    meses.push({
      mes: mm,
      contagem,
      vencedor: lideres.length === 1 ? lideres[0].id : null,
      em_andamento: mm === mesAtual,
    });
  }

  return json({ ano, usuarios: porUsuario, meses: meses.reverse() });
}

// ---------- Regras da competição ----------

// Semanas seguidas batendo a meta. A semana atual só conta se já bateu,
// mas não quebra a sequência enquanto ainda não terminou.
function sequencias(usuarios, todos, hoje) {
  const porSemana = contarPorSemana(todos);
  const semanaAtual = inicioSemana(hoje);
  const bateu = (u, s) => ((porSemana[u.id] || {})[s] || 0) >= u.meta_semanal;

  const contar = (teste) => {
    let n = teste(semanaAtual) ? 1 : 0;
    let s = somarDias(semanaAtual, -7);
    while (teste(s)) { n++; s = somarDias(s, -7); }
    return n;
  };

  const r = { dupla: usuarios.length ? contar((s) => usuarios.every((u) => bateu(u, s))) : 0 };
  usuarios.forEach((u) => { r[u.id] = contar((s) => bateu(u, s)); });
  return r;
}

function maiorSequencia(u, meus, hoje) {
  if (!meus.length) return 0;
  const cont = contarPorSemana(meus)[u.id] || {};
  const fim = inicioSemana(hoje);
  let s = inicioSemana(meus[0].data);
  let atual = 0, max = 0;
  while (s <= fim) {
    if ((cont[s] || 0) >= u.meta_semanal) { atual++; max = Math.max(max, atual); }
    else if (s !== fim) atual = 0;
    s = somarDias(s, 7);
  }
  return max;
}

function contarPorSemana(checkins) {
  const r = {};
  for (const c of checkins) {
    const s = inicioSemana(c.data);
    r[c.usuario_id] = r[c.usuario_id] || {};
    r[c.usuario_id][s] = (r[c.usuario_id][s] || 0) + 1;
  }
  return r;
}

function formatarCheckin(c) {
  return {
    usuario_id: c.usuario_id,
    data: c.data,
    tipos: c.tipo_treino ? JSON.parse(c.tipo_treino) : [],
    nota: c.nota || '',
  };
}

// ---------- Datas (sempre no fuso de São Paulo) ----------

function hojeSP() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' })
    .format(new Date());
}
function somarDias(iso, n) {
  const d = new Date(iso + 'T12:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
function diaSemana(iso) { return new Date(iso + 'T12:00:00Z').getUTCDay(); }
function inicioSemana(iso) { return somarDias(iso, -diaSemana(iso)); } // semana começa no domingo
function dataNaJanela(data, hoje) {
  return /^\d{4}-\d{2}-\d{2}$/.test(data) && data <= hoje && data >= somarDias(hoje, -DIAS_RETROATIVOS);
}

// ---------- Sessão e PIN ----------

const enc = new TextEncoder();
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
const deHex = (h) => new Uint8Array(h.match(/../g).map((x) => parseInt(x, 16)));

async function hashPin(pin, saltHex) {
  const chave = await crypto.subtle.importKey('raw', enc.encode(pin), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: deHex(saltHex), iterations: 100000, hash: 'SHA-256' }, chave, 256
  );
  return hex(bits);
}

function igual(a, b) {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

async function hmac(env, msg) {
  if (!env.SESSION_SECRET) throw new Error('SESSION_SECRET não configurado');
  const chave = await crypto.subtle.importKey('raw', enc.encode(env.SESSION_SECRET), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return hex(await crypto.subtle.sign('HMAC', chave, enc.encode(msg)));
}

async function criarToken(env, uid) {
  const payload = `${uid}.${Date.now() + SESSAO_DIAS * 864e5}`;
  return `${payload}.${await hmac(env, payload)}`;
}

async function lerSessao(req, env) {
  const m = (req.headers.get('cookie') || '').match(new RegExp(`(?:^|;\\s*)${COOKIE}=([^;]+)`));
  if (!m) return null;
  const [uid, exp, sig] = m[1].split('.');
  if (!sig || Number(exp) < Date.now()) return null;
  if (!igual(sig, await hmac(env, `${uid}.${exp}`))) return null;
  return Number(uid);
}

function cookie(valor, maxAge) {
  return `${COOKIE}=${valor}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`;
}

// ---------- Utilidades ----------

class HttpError extends Error {
  constructor(status, msg) { super(msg); this.status = status; }
}

function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers },
  });
}
