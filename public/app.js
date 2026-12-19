// Front do "Quem foi hoje?" — JS puro, sem build.
const $app = document.getElementById('app');
const TIPOS = ['Perna', 'Peito', 'Costas', 'Braço', 'Ombro', 'Cardio', 'Funcional'];
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const SEM_CURTA = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const SEM_LONGA = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];

const estado = {
  me: null, hoje: null, usuarios: null, painel: null,
  mes: null,
  reg: null, instalarEvento: null,
};

// ---------- Utilidades ----------

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const dt = (iso) => new Date(iso + 'T12:00:00Z');
const somarDias = (iso, n) => { const d = dt(iso); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const diaSemana = (iso) => dt(iso).getUTCDay();
const nomeMes = (mm) => `${MESES[Number(mm.slice(5, 7)) - 1]} ${mm.slice(0, 4)}`;
const somarMes = (mm, n) => { const d = new Date(Date.UTC(+mm.slice(0, 4), +mm.slice(5, 7) - 1 + n, 1)); return d.toISOString().slice(0, 7); };
const usuario = (id) => (estado.painel?.usuarios || estado.usuarios || []).find((u) => u.id === id);

function toast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.classList.add('visivel');
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => t.classList.remove('visivel'), 2500);
}

async function api(caminho, { method = 'GET', body } = {}) {
  const r = await fetch(caminho, {
    method,
    credentials: 'same-origin',
    headers: body ? { 'content-type': 'application/json' } : {},
    body: body ? JSON.stringify(body) : undefined,
  });
  const dados = await r.json().catch(() => ({}));
  if (r.status === 401 && caminho !== '/api/login') {
    estado.me = null;
    renderLogin();
    throw new Error('sessao');
  }
  if (!r.ok) throw new Error(dados.erro || 'Algo deu errado');
  return dados;
}

const icone = {
  check: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12l5 5L20 7"/></svg>',
  trofeu: (cor) => `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="${cor}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0V4z"/><path d="M17 5h3v2a3 3 0 0 1-3 3M7 5H4v2a3 3 0 0 0 3 3"/></svg>`,
  fogo: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#BE185D" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 22c4 0 7-3 7-7 0-4-3-6-4-10-2 2-3 4-3 6-1-1-2-2-2-4-2 2-5 5-5 8 0 4 3 7 7 7z"/></svg>',
  esq: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 18l-6-6 6-6"/></svg>',
  dir: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 18l6-6-6-6"/></svg>',
  inicio: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/></svg>',
  mais: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 8v8M8 12h8"/></svg>',
  graf: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/></svg>',
};

function nav(ativa) {
  const item = (rota, rotulo, svg) =>
    `<a href="#/${rota}" ${ativa === rota ? 'aria-current="page"' : ''}>${svg}${rotulo}</a>`;
  return `<nav class="nav"><div class="nav-interno">
    ${item('inicio', 'Início', icone.inicio)}
    ${item('registrar', 'Registrar', icone.mais)}
    ${item('estatisticas', 'Estatísticas', icone.graf)}
  </div></nav>`;
}

const tela = (html, ativa) => { $app.innerHTML = `<main class="conteudo">${html}</main>${nav(ativa)}`; };

// ---------- Rotas ----------

window.addEventListener('hashchange', rotear);

async function rotear() {
  if (!estado.me) return renderLogin();
  const [rota, qs] = (location.hash.replace('#/', '') || 'inicio').split('?');
  const params = new URLSearchParams(qs || '');
  try {
    if (rota === 'registrar') await abrirRegistrar(params.get('data'));
    else if (rota === 'estatisticas') await abrirEstatisticas();
    else await abrirInicio();
  } catch (e) {
    if (e.message !== 'sessao') toast(e.message);
  }
}

async function iniciar() {
  try {
    const me = await api('/api/me');
    estado.me = me.usuario_id;
    estado.hoje = me.hoje;
    rotear();
  } catch (e) {
    if (e.message !== 'sessao') $app.innerHTML = `<p class="carregando">Não consegui conectar. Tente de novo.</p>`;
  }
}

// ---------- Login ----------

async function renderLogin(selecionado) {
  try {
    estado.usuarios = estado.usuarios || await api('/api/usuarios');
  } catch (e) {
    $app.innerHTML = `<p class="carregando">${esc(e.message)}</p>`;
    return;
  }
  const sel = estado.usuarios.find((u) => u.id === selecionado);
  $app.innerHTML = `<main class="conteudo login">
    <h1 class="titulo">Quem foi hoje?</h1>
    <p class="dica" style="font-size:15px">Quem está entrando?</p>
    <div class="lista-usuarios">
      ${estado.usuarios.map((u) => `
        <button type="button" class="usuario-btn ${u.id === selecionado ? 'ativo' : ''}" data-uid="${u.id}">
          <span class="avatar" style="background:${esc(u.cor)}">${esc(u.nome[0])}</span>${esc(u.nome)}
        </button>`).join('')}
    </div>
    ${sel ? `
      <form id="form-pin" class="card">
        <label for="pin" class="campo-titulo">PIN de ${esc(sel.nome)}</label>
        <input id="pin" type="password" inputmode="numeric" pattern="[0-9]*" maxlength="8" autocomplete="current-password" required>
        <button class="btn-principal" type="submit">Entrar</button>
        <p class="erro" id="erro"></p>
      </form>` : ''}
  </main>`;

  $app.querySelectorAll('.usuario-btn').forEach((b) => {
    b.onclick = () => renderLogin(Number(b.dataset.uid));
  });
  const form = document.getElementById('form-pin');
  if (form) {
    document.getElementById('pin').focus();
    form.onsubmit = async (ev) => {
      ev.preventDefault();
      const erro = document.getElementById('erro');
      erro.textContent = '';
      try {
        await api('/api/login', { method: 'POST', body: { usuario_id: sel.id, pin: document.getElementById('pin').value } });
        location.hash = '#/inicio';
        iniciar();
      } catch (e) {
        erro.textContent = e.message;
      }
    };
  }
}

// ---------- Início ----------

async function carregarPainel(mes) {
  estado.painel = await api('/api/painel?mes=' + (mes || ''));
  estado.hoje = estado.painel.hoje;
  estado.mes = estado.painel.mes;
}

async function abrirInicio() {
  if (!estado.painel) tela('<p class="carregando">Carregando…</p>', 'inicio');
  await carregarPainel(estado.mes);
  renderInicio();
}

function textoLideranca(p) {
  const ord = [...p.usuarios].sort((a, b) => b.dias_mes - a.dias_mes);
  if (ord.length < 2) return '';
  const diff = ord[0].dias_mes - ord[1].dias_mes;
  const passado = p.mes < p.hoje.slice(0, 7);
  if (diff === 0) return passado ? 'Mês empatado' : 'Empate';
  return passado ? `${ord[0].nome} venceu o mês` : `${ord[0].nome} na frente por ${diff}`;
}

function renderInicio() {
  const p = estado.painel;
  const hoje = p.hoje;
  const eu = usuario(estado.me);
  const ord = [...p.usuarios].sort((a, b) => b.dias_mes - a.dias_mes);
  const corLider = ord.length > 1 && ord[0].dias_mes > ord[1].dias_mes ? ord[0].cor : '#8F8D87';
  const dataLonga = `${SEM_LONGA[diaSemana(hoje)]}, ${Number(hoje.slice(8))} de ${MESES[Number(hoje.slice(5, 7)) - 1]}`;

  const placar = p.usuarios.map((u) => {
    const pct = Math.min(100, (u.dias_semana / u.meta_semanal) * 100);
    const bateu = u.dias_semana >= u.meta_semanal;
    return `<div class="placar-col">
      <span class="nome"><span class="ponto" style="background:${esc(u.cor)}"></span>${esc(u.nome)}</span>
      <span class="numero">${u.dias_mes} <small>${u.dias_mes === 1 ? 'dia' : 'dias'}</small></span>
      <div class="barra"><div style="width:${pct}%;background:${esc(u.cor)}"></div></div>
      <span class="meta">Semana: ${u.dias_semana} de ${u.meta_semanal}${bateu ? ' · meta batida' : ''}</span>
    </div>`;
  }).join('');

  const seq = p.sequencia_dupla;
  const textoSeq = seq > 0
    ? `<strong>${seq} ${seq === 1 ? 'semana' : 'semanas seguidas'}</strong> com os dois na meta`
    : 'Batam a meta juntos essa semana pra começar uma sequência';

  $app.innerHTML = `<main class="conteudo">
    <div class="topo">
      <div>
        <div class="data">${dataLonga}</div>
        <h1 class="titulo">Quem foi hoje?</h1>
      </div>
      <span class="avatar" role="img" aria-label="${esc(eu?.nome)}" style="background:${esc(eu?.cor)}">${esc(eu?.nome?.[0])}</span>
    </div>
    ${bannerInstalar()}
    <section class="card" aria-label="Placar">
      <div class="linha-entre">
        <span class="card-titulo">Placar de ${MESES[Number(p.mes.slice(5, 7)) - 1]}</span>
        <span class="pilula" style="background:${esc(corLider)}22">${icone.trofeu(esc(corLider))}${esc(textoLideranca(p))}</span>
      </div>
      <div class="placar">${placar}</div>
      <div class="sequencia">${icone.fogo}<span>${textoSeq}</span></div>
    </section>
    <div style="display:flex;flex-direction:column;gap:6px">
      <a href="#/registrar" class="btn-principal" style="text-decoration:none;background:${p.marcado_hoje ? esc(eu?.cor) : ''}">
        ${icone.check}${p.marcado_hoje ? 'Treino de hoje marcado' : 'Marcar treino de hoje'}
      </a>
      <span class="dica" style="text-align:center">Toque num dia do calendário para ver ou alterar.</span>
    </div>
    ${calendario(p)}
  </main>${nav('inicio')}`;

  document.getElementById('mes-ant').onclick = () => trocarMes(-1);
  document.getElementById('mes-prox').onclick = () => trocarMes(1);
  $app.querySelectorAll('.dia[data-data]').forEach((b) => {
    b.onclick = () => { location.hash = '#/registrar?data=' + b.dataset.data; };
  });
  ligarBannerInstalar();
}

function calendario(p) {
  const hoje = p.hoje;
  const primeiro = `${p.mes}-01`;
  const vazios = diaSemana(primeiro);
  const totalDias = new Date(Date.UTC(+p.mes.slice(0, 4), +p.mes.slice(5, 7), 0)).getUTCDate();
  const porData = {};
  p.checkins.forEach((c) => { (porData[c.data] = porData[c.data] || []).push(c); });

  let celulas = '<span></span>'.repeat(vazios);
  for (let d = 1; d <= totalDias; d++) {
    const iso = `${p.mes}-${String(d).padStart(2, '0')}`;
    const lista = porData[iso] || [];
    const classes = ['dia'];
    if (lista.length) classes.push('treinou');
    if (iso === hoje) classes.push('hoje');
    if (iso > hoje) classes.push('futuro');
    const pontos = p.usuarios.filter((u) => lista.some((c) => c.usuario_id === u.id))
      .map((u) => `<span style="background:${esc(u.cor)}"></span>`).join('');
    const quem = p.usuarios.filter((u) => lista.some((c) => c.usuario_id === u.id)).map((u) => u.nome).join(' e ');
    const rotulo = `${d} de ${MESES[Number(p.mes.slice(5, 7)) - 1]}${quem ? ': ' + quem + ' treinou' : ''}`;
    celulas += iso > hoje
      ? `<span class="${classes.join(' ')}">${d}<span class="pontos"></span></span>`
      : `<button type="button" class="${classes.join(' ')}" data-data="${iso}" aria-label="${esc(rotulo)}">${d}<span class="pontos">${pontos}</span></button>`;
  }

  const legenda = p.usuarios.map((u) => `<span><i style="background:${esc(u.cor)}"></i>${esc(u.nome)}</span>`).join('');
  return `<section class="card" aria-label="Calendário">
    <div class="cal-cab">
      <button type="button" class="btn-icone" id="mes-ant" aria-label="Mês anterior">${icone.esq}</button>
      <span class="cal-mes">${nomeMes(p.mes)}</span>
      <button type="button" class="btn-icone" id="mes-prox" aria-label="Próximo mês" ${p.mes >= hoje.slice(0, 7) ? 'disabled' : ''}>${icone.dir}</button>
    </div>
    <div class="cal-semana" aria-hidden="true"><span>D</span><span>S</span><span>T</span><span>Q</span><span>Q</span><span>S</span><span>S</span></div>
    <div class="cal-grade">${celulas}</div>
    <div class="legenda">${legenda}<span><i style="border:2px solid #17171A;width:10px;height:10px;border-radius:3px;box-sizing:border-box"></i>Hoje</span></div>
  </section>`;
}

async function trocarMes(n) {
  try {
    await carregarPainel(somarMes(estado.mes, n));
    renderInicio();
  } catch (e) { if (e.message !== 'sessao') toast(e.message); }
}

// ---------- Registrar ----------

const editavel = (iso) => iso <= estado.hoje && iso >= somarDias(estado.hoje, -7);

async function abrirRegistrar(dataParam) {
  if (!estado.painel) {
    tela('<p class="carregando">Carregando…</p>', 'registrar');
    await carregarPainel();
  }
  const valida = /^\d{4}-\d{2}-\d{2}$/.test(dataParam || '') && dataParam <= estado.hoje;
  const data = valida ? dataParam : estado.hoje;
  // garante que o mês desse dia está carregado (para ver a nota e o treino da outra pessoa)
  if (data.slice(0, 7) !== estado.painel.mes) await carregarPainel(data.slice(0, 7));
  estado.reg = { data };
  carregarRegistroDoDia();
  renderRegistrar();
}

function checkinsDoDia(iso) {
  const p = estado.painel;
  const lista = p.checkins.filter((c) => c.data === iso);
  // dias da janela de 7 dias que caem em outro mês vêm de meus_recentes
  p.meus_recentes.forEach((c) => {
    if (c.data === iso && !lista.some((x) => x.usuario_id === c.usuario_id)) lista.push(c);
  });
  return lista;
}

function carregarRegistroDoDia() {
  const ex = checkinsDoDia(estado.reg.data).find((c) => c.usuario_id === estado.me);
  estado.reg.existente = !!ex;
  estado.reg.tipos = ex ? [...ex.tipos] : [];
  estado.reg.nota = ex ? ex.nota : '';
}

function renderRegistrar() {
  const r = estado.reg;
  const hoje = estado.hoje;
  const eu = usuario(estado.me);
  const pode = editavel(r.data);
  const marcados = new Set(estado.painel.meus_recentes.map((c) => c.data));
  const diaLongo = `${r.data === hoje ? 'Hoje' : SEM_LONGA[diaSemana(r.data)]}, ${Number(r.data.slice(8))} de ${MESES[Number(r.data.slice(5, 7)) - 1]}`;

  let chips = '';
  for (let i = 0; i <= 7; i++) {
    const iso = somarDias(hoje, -i);
    chips += `<button type="button" class="chip-dia" data-data="${iso}" aria-pressed="${iso === r.data}">
      ${marcados.has(iso) ? `<span class="marcado" style="background:${esc(eu?.cor)}" aria-label="já marcado"></span>` : ''}
      <small>${i === 0 ? 'Hoje' : SEM_CURTA[diaSemana(iso)]}</small><strong>${Number(iso.slice(8))}</strong>
    </button>`;
  }

  const outros = checkinsDoDia(r.data).filter((c) => c.usuario_id !== estado.me);
  const blocoOutros = outros.map((c) => {
    const u = usuario(c.usuario_id);
    const extra = [c.tipos.join(', '), c.nota].filter(Boolean).map(esc).join(' — ');
    return `<div class="detalhe-item"><span class="ponto" style="background:${esc(u?.cor)}"></span><span><strong>${esc(u?.nome)}</strong> treinou${extra ? ': ' + extra : ''}</span></div>`;
  }).join('');

  const meuResumo = r.existente
    ? `<div class="detalhe-item"><span class="ponto" style="background:${esc(eu?.cor)}"></span><span><strong>Você</strong> treinou${[r.tipos.join(', '), r.nota].filter(Boolean).length ? ': ' + [r.tipos.join(', '), r.nota].filter(Boolean).map(esc).join(' — ') : ''}</span></div>`
    : '<span class="vazio">Você não registrou treino nesse dia.</span>';

  const tipos = TIPOS.map((t) =>
    `<button type="button" class="chip-tipo" data-tipo="${esc(t)}" aria-pressed="${r.tipos.includes(t)}">${esc(t)}</button>`
  ).join('');

  const formulario = pode ? `
    <div class="campo">
      <span class="campo-titulo">O que você treinou? <span>(opcional)</span></span>
      <div class="tipos">${tipos}</div>
    </div>
    <div class="campo">
      <label for="nota" class="campo-titulo">Nota <span>(opcional)</span></label>
      <textarea id="nota" rows="3" maxlength="280" placeholder="Ex.: bati recorde no agachamento">${esc(r.nota)}</textarea>
    </div>
    <button type="button" class="btn-principal" id="salvar">${icone.check}${r.existente ? 'Salvar alterações' : 'Marcar treino nesse dia'}</button>
    ${r.existente ? '<button type="button" class="btn-secundario" id="remover">Tirar treino desse dia</button>' : ''}
  ` : `
    <section class="card">${meuResumo}</section>
    <p class="dica">Esse dia passou do limite de 7 dias, então não dá mais pra alterar.</p>
  `;

  tela(`
    <div class="topo">
      <a href="#/inicio" class="btn-icone" aria-label="Voltar" style="color:inherit;margin-left:-10px">${icone.esq}</a>
      <div style="flex:1">
        <div class="data">${r.existente ? 'Treino registrado' : 'Sem treino registrado'}</div>
        <h1 class="titulo" style="font-size:24px">${diaLongo}</h1>
      </div>
    </div>
    ${pode ? `<div class="campo">
      <span class="campo-titulo">Dia</span>
      <div class="dias-chips">${chips}</div>
      <p class="dica">Dá pra marcar ou alterar até 7 dias para trás.</p>
    </div>` : ''}
    ${outros.length ? `<section class="card"><span class="card-titulo">Também nesse dia</span>${blocoOutros}</section>` : ''}
    ${formulario}
  `, 'registrar');

  $app.querySelectorAll('.chip-dia').forEach((b) => {
    b.onclick = async () => {
      if (b.dataset.data.slice(0, 7) !== estado.painel.mes) await carregarPainel(b.dataset.data.slice(0, 7));
      r.data = b.dataset.data; carregarRegistroDoDia(); renderRegistrar();
    };
  });
  if (!pode) return;

  const nota = document.getElementById('nota');
  nota.oninput = () => { r.nota = nota.value; };
  $app.querySelectorAll('.chip-tipo').forEach((b) => {
    b.onclick = () => {
      const t = b.dataset.tipo;
      r.tipos = r.tipos.includes(t) ? r.tipos.filter((x) => x !== t) : [...r.tipos, t];
      b.setAttribute('aria-pressed', r.tipos.includes(t));
    };
  });
  document.getElementById('salvar').onclick = async (ev) => {
    const btn = ev.currentTarget;
    btn.disabled = true;
    try {
      await api('/api/checkins', { method: 'POST', body: { data: r.data, tipos: r.tipos, nota: r.nota } });
      toast(r.existente ? 'Treino atualizado' : 'Boa! Treino marcado 💪');
      estado.mes = r.data.slice(0, 7);
      location.hash = '#/inicio';
    } catch (e) { btn.disabled = false; if (e.message !== 'sessao') toast(e.message); }
  };
  const remover = document.getElementById('remover');
  if (remover) remover.onclick = async () => {
    remover.disabled = true;
    try {
      await api('/api/checkins/' + r.data, { method: 'DELETE' });
      toast('Treino removido desse dia');
      estado.mes = r.data.slice(0, 7);
      location.hash = '#/inicio';
    } catch (e) { remover.disabled = false; if (e.message !== 'sessao') toast(e.message); }
  };
}

// ---------- Estatísticas ----------

async function abrirEstatisticas() {
  tela('<h1 class="titulo">Estatísticas</h1><p class="carregando">Carregando…</p>', 'estatisticas');
  const s = await api('/api/estatisticas');
  const us = s.usuarios;
  const nomeDe = (id) => us.find((u) => u.id === id);

  const totais = us.map((u) => `<div class="placar-col">
    <span class="nome"><span class="ponto" style="background:${esc(u.cor)}"></span>${esc(u.nome)}</span>
    <span class="numero" style="font-size:36px">${u.total}</span>
    <span class="meta">Maior sequência: ${u.maior_sequencia} ${u.maior_sequencia === 1 ? 'semana' : 'semanas'}</span>
  </div>`).join('');

  const ordemDias = [1, 2, 3, 4, 5, 6, 0];
  const max = Math.max(1, ...us.flatMap((u) => u.por_dia_semana));
  const barras = ordemDias.map((d) => `<div class="grupo">${us.map((u) =>
    `<div style="height:${(u.por_dia_semana[d] / max) * 100}%;background:${esc(u.cor)}" title="${esc(u.nome)}: ${u.por_dia_semana[d]}"></div>`
  ).join('')}</div>`).join('');

  const fechados = s.meses.filter((m) => !m.em_andamento);
  const vitorias = us.map((u) => `${esc(u.nome)} ${fechados.filter((m) => m.vencedor === u.id).length}`).join(' × ');
  const trofeus = s.meses.length ? s.meses.map((m) => {
    const v = nomeDe(m.vencedor);
    const placar = m.contagem.map((c) => c.dias).join(' × ') + ' dias';
    const quem = m.em_andamento ? 'Em andamento' : v ? v.nome : 'Empate';
    const cor = v && !m.em_andamento ? v.cor : '#8F8D87';
    return `<div class="trofeu">
      <span class="trofeu-icone" style="background:${esc(cor)}22">${icone.trofeu(esc(cor))}</span>
      <span class="trofeu-info"><strong>${MESES[Number(m.mes.slice(5, 7)) - 1]}</strong><span>${placar}</span></span>
      <strong style="font-size:13px">${esc(quem)}</strong>
    </div>`;
  }).join('') : '<p class="vazio">Ainda não tem nenhum mês registrado.</p>';

  tela(`
    <h1 class="titulo">Estatísticas</h1>
    <section class="card"><span class="card-titulo">Total em ${s.ano}</span><div class="placar">${totais}</div></section>
    <section class="card">
      <span class="card-titulo">Dias da semana que mais vão</span>
      <div class="barras">${barras}</div>
      <div class="cal-semana"><span>Seg</span><span>Ter</span><span>Qua</span><span>Qui</span><span>Sex</span><span>Sáb</span><span>Dom</span></div>
    </section>
    <section class="card">
      <div class="linha-entre"><span class="card-titulo">Troféus do mês</span><strong style="font-size:13px">${vitorias}</strong></div>
      ${trofeus}
    </section>
    <button type="button" class="btn-secundario" id="sair">Sair</button>
  `, 'estatisticas');

  document.getElementById('sair').onclick = async () => {
    await api('/api/logout', { method: 'POST' }).catch(() => {});
    estado.me = null; estado.painel = null; estado.mes = null;
    location.hash = '';
    renderLogin();
  };
}

// ---------- Instalar como app (PWA) ----------

const ehStandalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const ehIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent);
const bannerFechado = () => { try { return localStorage.getItem('qfh_banner') === '1'; } catch { return false; } };

window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  estado.instalarEvento = e;
  const rota = location.hash.replace('#/', '').split('?')[0] || 'inicio';
  if (estado.painel && rota === 'inicio') renderInicio();
});

function bannerInstalar() {
  if (ehStandalone() || bannerFechado()) return '';
  if (estado.instalarEvento) {
    return `<div class="instalar"><p>Instale o app na tela inicial pra marcar mais rápido.</p>
      <button type="button" id="instalar">Instalar</button>
      <button type="button" class="fechar" id="fechar-banner" aria-label="Fechar">✕</button></div>`;
  }
  if (ehIOS()) {
    return `<div class="instalar"><p>No iPhone: toque em <strong>Compartilhar</strong> e depois em <strong>Adicionar à Tela de Início</strong>.</p>
      <button type="button" class="fechar" id="fechar-banner" aria-label="Fechar">✕</button></div>`;
  }
  return '';
}

function ligarBannerInstalar() {
  const fechar = document.getElementById('fechar-banner');
  if (fechar) fechar.onclick = () => { try { localStorage.setItem('qfh_banner', '1'); } catch {} renderInicio(); };
  const instalar = document.getElementById('instalar');
  if (instalar) instalar.onclick = async () => {
    estado.instalarEvento.prompt();
    await estado.instalarEvento.userChoice;
    estado.instalarEvento = null;
    renderInicio();
  };
}

// Atualização automática: quando sai versão nova, o app recarrega sozinho.
if ('serviceWorker' in navigator) {
  const tinhaControle = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.register('/sw.js').then((reg) => {
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') reg.update().catch(() => {});
    });
  }).catch(() => {});
  let recarregando = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!tinhaControle || recarregando) return;
    recarregando = true;
    location.reload();
  });
}

iniciar();
