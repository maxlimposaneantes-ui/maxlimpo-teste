/* MAXLIMPO · Assinaturas · PAINEL DE CONTROLE (frontend)
 * Página estática (GitHub Pages). NENHUM dado de cliente e nenhum segredo ficam aqui:
 * login, senhas e dados ficam no Apps Script/Planilha. Só a URL pública do web app é configurada abaixo. */
(function () {
  'use strict';

  /* ======================= CONFIGURAÇÃO ======================= */
  const CONFIG = {
    API_URL: 'https://script.google.com/macros/s/AKfycbxso9J2Als7wP1N-1y4Qg-l_bFR5tOfsPNEOnfCbF8kAP6WRG-XEh38ntdE0we1pRFP/exec' // termina em /exec
  };
  const FIM = ['Entregue', 'Pulou o mês'];

  /* ======================= ESTADO E UTILITÁRIOS ======================= */
  const S = { token: null, user: null, K: { status_assinante: [], status_envio: [] }, d: null, view: 'hoje', f: {}, mes: '', resumo: null };
  const $ = (s, r) => (r || document).querySelector(s);
  const app = () => $('#app');
  const admin = () => S.user && S.user.perfil === 'admin';
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const p2 = n => ('0' + n).slice(-2);
  const brl = n => Number(n || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  const fmtData = iso => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || ''); return m ? m[3] + '/' + m[2] + '/' + m[1] : '—'; };
  const fmtDH = iso => { const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(iso || ''); return m ? m[3] + '/' + m[2] + ' ' + m[4] + ':' + m[5] : fmtData(iso); };
  const fmtTel = t => { t = String(t || ''); return t.length === 11 ? `(${t.slice(0, 2)}) ${t.slice(2, 7)}-${t.slice(7)}` : t.length === 10 ? `(${t.slice(0, 2)}) ${t.slice(2, 6)}-${t.slice(6)}` : t; };
  const semAcento = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const hoje = () => (S.d && S.d.hoje) || (() => { const d = new Date(); return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()); })();
  const soma = (iso, n) => { const d = new Date(iso + 'T12:00:00'); d.setDate(d.getDate() + n); return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()); };
  const mesDe = iso => iso.slice(0, 7);
  const nomeMes = m => { const [a, n] = m.split('-'); return ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'][Number(n) - 1] + '/' + a; };
  const pct = () => Number(String((S.d && S.d.config.desconto_pct) || 0).replace(',', '.')) || 0;
  const round2 = n => Math.round(n * 100) / 100;
  const minimo = () => Number(String((S.d && S.d.config.valor_minimo) || 0).replace(',', '.')) || 0;
  /* mesma regra do servidor: 10% em tudo quando o total em produtos atinge o mínimo */
  function totaisDe(lista) {
    const prod = c => S.d.produtos.find(p => String(p.cod) === String(c));
    let bruto = 0, total = 0;
    lista.forEach(i => { const p = prod(i.cod); if (p) bruto += Number(p.preco) * i.qtd; });
    const f = round2(bruto) >= minimo() ? 1 - pct() / 100 : 1;
    lista.forEach(i => { const p = prod(i.cod); if (p) total += round2(Number(p.preco) * f) * i.qtd; });
    return { bruto: round2(bruto), total: round2(total) };
  }
  const avisoMin = t => t.bruto < minimo() ? `<p style="text-align:right;color:var(--erro)"><b>Faltam ${brl(minimo() - t.bruto)} para o mínimo de ${brl(minimo())}.</b></p>` : '';

  let tAviso;
  function aviso(msg, erro) {
    const el = $('#aviso'); el.textContent = msg; el.className = 'on' + (erro ? ' erro' : '');
    clearTimeout(tAviso); tAviso = setTimeout(() => { el.className = ''; }, erro ? 5000 : 2600);
  }
  const guardar = (k, v) => { try { v == null ? sessionStorage.removeItem(k) : sessionStorage.setItem(k, v); } catch (e) { /* ignora */ } };
  const ler = k => { try { return sessionStorage.getItem(k); } catch (e) { return null; } };

  async function api(action, dados) {
    if (/COLE_AQUI/.test(CONFIG.API_URL)) throw new Error('Configure a API_URL no início do assinaturas.js.');
    let r;
    try { r = await fetch(CONFIG.API_URL, { method: 'POST', body: JSON.stringify(Object.assign({ action, token: S.token }, dados || {})) }); }
    catch (e) { throw new Error('Sem conexão com o servidor.'); }
    let j;
    try { j = await r.json(); } catch (e) { throw new Error('Resposta inválida do servidor.'); }
    if (!j.ok) {
      if (/Sessão expirada/.test(j.erro || '')) sair(true);
      throw new Error(j.erro || 'Erro desconhecido.');
    }
    return j;
  }
  const aplica = r => { if (r && r.assinantes) { S.d = r; S.K = r.constantes || S.K; } return r; };
  async function carregar() { aplica(await api('painel')); }

  /* ======================= LOGIN / SESSÃO ======================= */
  function telaLogin(msg) {
    $('#topo').hidden = true;
    app().innerHTML = `<div class="card login">
      <img src="logo-recortado.webp" alt="MAXLIMPO">
      <h1 style="text-align:center">Assinaturas</h1>
      ${msg ? `<p class="chip vermelho">${esc(msg)}</p>` : ''}
      <form id="fLogin" autocomplete="on">
        <label for="lg">Usuário</label><input id="lg" name="username" autocomplete="username" autocapitalize="none" required>
        <label for="sn">Senha</label><input id="sn" name="password" type="password" autocomplete="current-password" required>
        <button class="btn" style="width:100%" type="submit">Entrar</button>
      </form>
      <p style="text-align:center;margin-top:10px"><button type="button" class="btn claro peq" data-act="esqueci">Esqueci a senha</button></p>
      <p style="text-align:center;margin-top:14px"><a href="index.html" style="color:var(--suave);font-size:.85rem">← Voltar ao site</a></p></div>`;
    $('#fLogin').onsubmit = async ev => {
      ev.preventDefault();
      const b = $('button', ev.target); b.disabled = true; b.textContent = 'Entrando…';
      try {
        const r = await api('login', { login: $('#lg').value, senha: $('#sn').value });
        S.token = r.token; S.user = r.usuario; S.K = r.constantes; guardar('mx_tok_ass', r.token);
        iniciarApp();
      } catch (e) { b.disabled = false; b.textContent = 'Entrar'; aviso(e.message, true); }
    };
  }

  /* recuperação por código enviado ao e-mail cadastrado no usuário */
  function telaRecuperar() {
    app().innerHTML = `<div class="card login">
      <h1 style="text-align:center">Recuperar senha</h1>
      <form id="fCod"><label for="re">Usuário ou e-mail</label><input id="re" autocapitalize="none" required value="${esc(($('#lg') || {}).value || '')}">
        <button class="btn" style="width:100%" type="submit">Enviar código por e-mail</button></form>
      <form id="fNova" hidden>
        <label for="rc">Código recebido</label><input id="rc" inputmode="numeric" maxlength="6" required>
        <label for="rn">Nova senha (mín. 6 caracteres)</label><input id="rn" type="password" autocomplete="new-password" minlength="6" required>
        <button class="btn verde" style="width:100%" type="submit">Salvar nova senha</button></form>
      <p style="text-align:center;margin-top:14px"><button type="button" class="btn claro peq" data-act="voltar-login">← Voltar</button></p></div>`;
    $('#fCod').onsubmit = async ev => {
      ev.preventDefault();
      const b = $('button', ev.target); b.disabled = true;
      try { const r = await api('pedirCodigo', { tipo: 'admin', email: $('#re').value }); aviso(r.msg); $('#fNova').hidden = false; $('#rc').focus(); }
      catch (e) { aviso(e.message, true); }
      b.disabled = false;
    };
    $('#fNova').onsubmit = async ev => {
      ev.preventDefault();
      const b = $('button', ev.target); b.disabled = true;
      try { await api('definirSenha', { tipo: 'admin', email: $('#re').value, codigo: $('#rc').value, nova: $('#rn').value }); telaLogin(); aviso('Senha alterada. Entre com a nova senha.'); }
      catch (e) { b.disabled = false; aviso(e.message, true); }
    };
  }

  async function iniciarApp() {
    if (S.user.trocar_senha === 'SIM') return telaSenha(true);
    app().innerHTML = '<p class="carregando">Carregando…</p>'; renderTopo(false);
    try { await carregar(); } catch (e) { return aviso(e.message, true); }
    go('hoje');
  }

  function sair(expirou) {
    if (S.token && !expirou) api('sair').catch(() => { });
    S.token = null; S.user = null; S.d = null; guardar('mx_tok_ass', null);
    telaLogin(expirou ? 'Sessão expirada. Entre novamente.' : '');
  }

  function telaSenha(forcada) {
    renderTopo(forcada);
    app().innerHTML = `<h1>${forcada ? 'Defina uma nova senha' : 'Alterar minha senha'}</h1>
      <div class="card" style="max-width:420px">
        ${forcada ? '<p class="chip">Primeiro acesso: troque a senha provisória para continuar.</p>' : ''}
        <form id="fSenha">
          <label>Senha atual</label><input id="sa" type="password" autocomplete="current-password" required>
          <label>Nova senha (mín. 6 caracteres)</label><input id="sb" type="password" autocomplete="new-password" required minlength="6">
          <label>Repita a nova senha</label><input id="sc" type="password" autocomplete="new-password" required minlength="6">
          <button class="btn verde" type="submit">Salvar senha</button>
        </form></div>
      ${forcada ? '' : `<div class="card" style="max-width:420px"><h2 style="margin-top:0">E-mail para recuperar a senha</h2>
        <form id="fMail"><label>E-mail</label><input id="me" type="email" autocapitalize="none" maxlength="120" required value="${esc(S.user.email || '')}">
          <label>Senha atual</label><input id="ms" type="password" autocomplete="current-password" required>
          <button class="btn verde" type="submit">Salvar e-mail</button></form></div>`}`;
    if ($('#fMail')) $('#fMail').onsubmit = async ev => {
      ev.preventDefault();
      const b = $('button', ev.target); b.disabled = true;
      try { const r = await api('meuEmail', { email: $('#me').value, atual: $('#ms').value }); S.user = r.usuario; aviso('E-mail salvo.'); $('#ms').value = ''; }
      catch (e) { aviso(e.message, true); }
      b.disabled = false;
    };
    $('#fSenha').onsubmit = async ev => {
      ev.preventDefault();
      if ($('#sb').value !== $('#sc').value) return aviso('As senhas novas não conferem.', true);
      const b = $('button', ev.target); b.disabled = true;
      try { const r = await api('trocarSenha', { atual: $('#sa').value, nova: $('#sb').value }); S.user = r.usuario; aviso('Senha alterada.'); iniciarApp(); }
      catch (e) { b.disabled = false; aviso(e.message, true); }
    };
  }

  /* ======================= TOPO / NAVEGAÇÃO ======================= */
  function renderTopo(travado) {
    const t = $('#topo'); t.hidden = false;
    const itens = travado ? [] : [['hoje', 'Hoje'], ['envios', 'Envios'], ['assinantes', 'Assinantes'], ['produtos', 'Produtos']]
      .concat(admin() ? [['config', 'Configurações'], ['usuarios', 'Usuários']] : []).concat([['senha', 'Minha conta']]);
    const ativa = { assinante: 'assinantes', produto: 'produtos', envio: 'envios' }[S.view] || S.view;
    t.innerHTML = `<div class="topo-in">
      <img src="logo-recortado.webp" alt="MAXLIMPO"><span class="tt">Assinaturas</span>
      <span class="quem">${esc(S.user.nome)} · ${esc(S.user.perfil)}</span>
      <button class="btn claro peq" data-act="sair">Sair</button>
      ${itens.length ? '<nav class="menu">' + itens.map(i => `<button data-act="go" data-v="${i[0]}" class="${ativa === i[0] ? 'on' : ''}">${i[1]}</button>`).join('') + '</nav>' : ''}
    </div>`;
  }

  function go(view, param) {
    S.view = view; renderTopo(false); window.scrollTo(0, 0);
    ({ hoje: vHoje, envios: vEnvios, envio: vFormEnvio, assinantes: vAssinantes, assinante: vFormAss, produtos: vProdutos, produto: vFormProd, config: vConfig, usuarios: vUsuarios, senha: () => telaSenha(false) })[view](param);
  }

  /* ======================= ENVIOS: CARTÃO ======================= */
  const stIdx = s => Math.max(0, S.K.status_envio.indexOf(s));
  const aberto = e => FIM.indexOf(e.status) < 0;

  function cardEnvio(e) {
    const pago = e.pago === 'SIM';
    return `<article class="env-card ${aberto(e) ? '' : 'fim'}">
      <div class="emb-topo"><b>${esc(e.nome || e.assinante_id)}</b>
        <span><span class="badge env-st-${stIdx(e.status)}">${esc(e.status)}</span> <span class="chip ${pago ? 'pg-sim' : 'pg-nao'}">Pix ${pago ? 'pago' : 'pendente'}</span></span></div>
      <div class="emb-meta"><b>${fmtData(e.data_prevista)}</b> · ${esc(e.bairro || '')} · ${esc(fmtTel(e.telefone))}</div>
      <div class="env-valor"><span class="vt">${brl(e.total)}</span><span class="vd">produtos ${brl(e.valor)} + entrega ${brl(e.taxa_entrega)}</span>${e.editado === 'SIM' ? '<span class="chip">pedido editado</span>' : ''}${(e.comprovantes || []).length ? `<span class="chip pg-sim">📎 ${e.comprovantes.length} comprovante(s)</span>` : ''}</div>
      <div class="emb-meta">${esc(e.endereco || '')}</div>
      ${e.alterado_cliente ? `<div class="emb-meta"><span class="chip azul">Alterado pelo cliente em ${fmtDH(e.alterado_cliente)}</span></div>` : ''}
      <ul class="env-itens">${(e.linhas || []).map(l => `<li>${l.qtd}x ${esc(l.nome)}${l.volume ? ' ' + esc(l.volume) : ''}</li>`).join('')}</ul>
      ${e.observacoes ? `<div class="emb-meta">Obs.: ${esc(e.observacoes)}</div>` : ''}
      <div class="env-acoes">
        ${e.wa ? `<a class="btn zap peq" style="text-decoration:none" href="${esc(e.wa)}" target="_blank" rel="noopener">Confirmar no WhatsApp</a>` : ''}
        <button class="btn claro peq" data-act="recibo" data-id="${esc(e.id)}">🧾 Recibo 80 mm</button>
        ${admin() ? `<select data-ch="envst" data-id="${esc(e.id)}" aria-label="Situação do envio">${S.K.status_envio.map(s => `<option ${s === e.status ? 'selected' : ''}>${esc(s)}</option>`).join('')}</select>
          <button class="btn peq" data-act="ed-env" data-id="${esc(e.id)}">Editar pedido / comprovante</button>
          <button class="btn claro peq" data-act="pago" data-id="${esc(e.id)}" data-p="${pago ? 'NAO' : 'SIM'}">${pago ? 'Desmarcar Pix' : 'Marcar Pix pago'}</button>
          <button class="btn claro peq" data-act="mover" data-id="${esc(e.id)}" data-d="${esc(e.data_prevista)}">Mudar data</button>` : ''}
      </div></article>`;
  }

  /* ======================= HOJE ======================= */
  function vHoje() {
    const h = hoje(), am = soma(h, 1), E = S.d.envios, A = S.d.assinantes;
    const ativosHoje = E.filter(e => e.data_prevista === h && e.status !== 'Pulou o mês');
    const ativosAm = E.filter(e => e.data_prevista === am && e.status !== 'Pulou o mês');
    const novos = A.filter(a => a.status === 'Novo');
    const kpi = (esp, n, rot, cls) => `<button class="kpi ${cls || ''}" data-act="kpi" data-k="${esp}"><b>${n}</b><span>${rot}</span></button>`;
    const F = filtrosEsp();
    app().innerHTML = `<h1>Hoje · ${fmtData(h)}</h1>
      <div class="kpis">
        ${kpi('hoje', ativosHoje.length, 'Envios hoje')}
        ${kpi('confirmar', E.filter(F.confirmar).length, 'Falta confirmar (hoje e amanhã)', 'alerta')}
        ${kpi('enviar', E.filter(F.enviar).length, 'Confirmados, a separar/enviar')}
        ${kpi('pix', E.filter(F.pix).length, 'Pix pendente', 'alerta')}
        ${kpi('atrasados', E.filter(F.atrasados).length, 'Atrasados', 'alerta')}
        <button class="kpi ${novos.length ? 'alerta' : ''}" data-act="novos"><b>${novos.length}</b><span>Novas inscrições para ativar</span></button>
      </div>
      <div class="linha-btn" style="margin-top:12px">
        <button class="btn verde peq" data-act="resumo" data-d="${h}" style="margin:0">Resumo de hoje para o grupo</button>
        <button class="btn claro peq" data-act="resumo" data-d="${am}" style="margin:0">Resumo de amanhã</button>
        ${admin() ? '<button class="btn claro peq" data-act="sync" style="margin:0">Sincronizar agenda</button>' : ''}
      </div>
      <div id="boxResumo"></div>
      ${novos.length ? `<h2>Novas inscrições</h2>${novos.map(cardAssinante).join('')}` : ''}
      <h2>Envios de hoje (${ativosHoje.length})</h2>
      ${ativosHoje.length ? ativosHoje.map(cardEnvio).join('') : '<p class="vazio">Nenhum envio programado para hoje.</p>'}
      <h2>Envios de amanhã (${ativosAm.length})</h2>
      ${ativosAm.length ? ativosAm.map(cardEnvio).join('') : '<p class="vazio">Nenhum envio programado para amanhã.</p>'}`;
    pintaResumo();
  }

  function pintaResumo() {
    const box = $('#boxResumo'); if (!box || !S.resumo) return;
    box.innerHTML = `<div class="card" style="margin-top:12px"><h2 style="margin-top:0">Resumo para o grupo da MAXLIMPO</h2>
      <textarea id="txtResumo" class="resumo-txt" readonly>${esc(S.resumo)}</textarea>
      <div class="linha-btn"><button class="btn zap" data-act="cp-resumo" style="margin-top:10px">Copiar</button>
      <button class="btn zap" data-act="zap-resumo" style="margin-top:10px">Abrir WhatsApp e escolher o grupo</button></div>
      <p class="emb-meta" style="margin-top:8px">No WhatsApp, escolha o grupo da MAXLIMPO e toque em enviar.</p></div>`;
  }

  /* ======================= ENVIOS: LISTA ======================= */
  function filtrosEsp() {
    const h = hoje(), am = soma(h, 1);
    return {
      hoje: e => e.data_prevista === h && e.status !== 'Pulou o mês',
      confirmar: e => e.status === 'Pendente' && e.data_prevista >= h && e.data_prevista <= am,
      enviar: e => ['Cliente confirmou', 'Separado'].indexOf(e.status) >= 0 && e.data_prevista <= am,
      pix: e => e.status !== 'Pulou o mês' && e.pago !== 'SIM' && e.data_prevista <= am,
      atrasados: e => aberto(e) && e.data_prevista < h
    };
  }
  const NOME_ESP = { hoje: 'Envios de hoje', confirmar: 'Falta confirmar', enviar: 'A separar/enviar', pix: 'Pix pendente', atrasados: 'Atrasados' };

  function vEnvios() {
    const F = S.f.envios = S.f.envios || { q: '', status: '', mes: mesDe(hoje()), esp: '' };
    const meses = Array.from(new Set(S.d.envios.map(e => e.mes).concat([mesDe(hoje())]))).sort();
    app().innerHTML = `<h1>Envios</h1>
      <div class="card"><div class="filtros">
        <div><label>Buscar (nome, bairro, telefone)</label><input id="fq" value="${esc(F.q)}"></div>
        <div><label>Mês</label><select id="fm"><option value="">Todos</option>${meses.map(m => `<option value="${m}" ${F.mes === m ? 'selected' : ''}>${nomeMes(m)}</option>`).join('')}</select></div>
        <div><label>Situação</label><select id="fs"><option value="">Todas</option>${S.K.status_envio.map(s => `<option ${F.status === s ? 'selected' : ''}>${esc(s)}</option>`).join('')}</select></div>
      </div>${F.esp ? `<p style="margin-top:10px"><span class="chip azul">Filtro: ${NOME_ESP[F.esp]}</span> <button class="btn claro peq" data-act="limpa-esp">limpar</button></p>` : ''}</div>
      <div id="res"></div>`;
    const pinta = () => {
      const q = semAcento(F.q).trim(), esp = F.esp ? filtrosEsp()[F.esp] : null;
      const l = S.d.envios.filter(e => (!esp || esp(e)) && (!F.mes || F.esp ? true : e.mes === F.mes) && (!F.status || e.status === F.status) &&
        (!q || semAcento([e.nome, e.bairro, e.telefone, e.assinante_id].join(' ')).indexOf(q) >= 0)).sort((a, b) => a.data_prevista.localeCompare(b.data_prevista) || String(a.nome).localeCompare(String(b.nome)));
      $('#res').innerHTML = (l.length ? `<p class="emb-meta">${l.length} envio(s) · ${brl(l.filter(e => e.status !== 'Pulou o mês').reduce((a, e) => a + e.valor, 0))}</p>` + l.map(cardEnvio).join('') : '<p class="vazio">Nenhum envio encontrado.</p>');
    };
    const liga = (id, k) => { $(id).oninput = $(id).onchange = ev => { F[k] = ev.target.value; pinta(); }; };
    liga('#fq', 'q'); liga('#fm', 'mes'); liga('#fs', 'status');
    pinta();
  }

  /* ======================= ASSINANTES ======================= */
  const rotSt = s => s === 'Novo' ? 'Em análise' : s;
  const corSt = { Novo: 'env-st-1', Ativo: 'env-st-4', Pausado: 'env-st-5', Cancelado: 'env-st-0' };

  function cardAssinante(a) {
    return `<article class="env-card">
      <div class="emb-topo"><b>${esc(a.nome)} <small style="color:var(--suave)">${esc(a.id)}</small></b><span class="badge ${corSt[a.status] || ''}">${esc(rotSt(a.status))}</span></div>
      ${a.fidelidade_ate ? `<div class="emb-meta">Fidelidade até ${fmtData(a.fidelidade_ate)}</div>` : ''}${a.bruto < minimo() && a.status !== 'Cancelado' ? `<div class="emb-meta" style="color:var(--erro)">Abaixo do mínimo de ${brl(minimo())} em produtos</div>` : ''}
      ${a.wa_aprovada ? `<p><a class="btn zap peq" style="text-decoration:none" href="${esc(a.wa_aprovada)}" target="_blank" rel="noopener">Avisar aprovação</a></p>` : ''}${a.wa_recusa && admin() ? `<p><a class="btn claro peq" style="text-decoration:none" href="${esc(a.wa_recusa)}" target="_blank" rel="noopener">Mensagem de recusa</a></p>` : ''}
      <div class="emb-meta">${a.email ? esc(a.email) : '<span style="color:var(--erro)">Sem e-mail: o cliente não consegue acessar o painel</span>'}</div>
      <div class="emb-meta">${esc(fmtTel(a.telefone))} · dia ${esc(a.dia_envio)} · ${esc(a.bairro)} · <b>${brl(a.total)}/mês</b></div>
      <div class="emb-meta">${esc(a.endereco)}, ${esc(a.numero)}${a.complemento ? ' (' + esc(a.complemento) + ')' : ''}${a.referencia ? ' · Ref.: ' + esc(a.referencia) : ''}</div>
      <ul class="env-itens">${a.linhas.map(l => `<li>${l.qtd}x ${esc(l.nome)}${l.volume ? ' ' + esc(l.volume) : ''}</li>`).join('')}</ul>
      ${a.observacoes ? `<div class="emb-meta">Obs.: ${esc(a.observacoes)}</div>` : ''}
      <div class="env-acoes">
        <a class="btn zap peq" style="text-decoration:none" href="https://wa.me/55${esc(a.telefone)}" target="_blank" rel="noopener">WhatsApp</a>
        ${admin() ? `<button class="btn claro peq" data-act="ed-ass" data-id="${esc(a.id)}">Editar</button>
          ${a.status !== 'Ativo' && a.status !== 'Cancelado' ? `<button class="btn verde peq" data-act="st-ass" data-id="${esc(a.id)}" data-s="Ativo">${a.status === 'Novo' ? 'Aprovar assinatura' : 'Reativar'}</button>` : ''}
          ${a.status === 'Cancelado' ? `<button class="btn claro peq" data-act="st-ass" data-id="${esc(a.id)}" data-s="Ativo">Reativar</button>` : ''}
          ${a.status === 'Ativo' ? `<button class="btn claro peq" data-act="st-ass" data-id="${esc(a.id)}" data-s="Pausado">Pausar</button>` : ''}
          ${a.status !== 'Cancelado' ? `<button class="btn perigo peq" data-act="st-ass" data-id="${esc(a.id)}" data-s="Cancelado">${a.status === 'Novo' ? 'Recusar' : 'Cancelar'}</button>` : ''}` : ''}
      </div></article>`;
  }

  function vAssinantes() {
    const F = S.f.ass = S.f.ass || { q: '', status: 'Ativo' };
    const cont = s => S.d.assinantes.filter(a => a.status === s).length;
    app().innerHTML = `<h1>Assinantes</h1>
      <div class="kpis" style="grid-template-columns:repeat(2,1fr)">
        <div class="kpi static"><b>${cont('Ativo')}</b><span>Assinaturas ativas</span></div>
        <div class="kpi static"><b>${brl(S.d.assinantes.filter(a => a.status === 'Ativo').reduce((x, a) => x + a.total, 0))}</b><span>Receita mensal prevista</span></div>
      </div>
      <div class="card" style="margin-top:12px"><div class="filtros">
        <div><label>Buscar (nome, telefone, bairro)</label><input id="aq" value="${esc(F.q)}"></div>
        <div><label>Situação</label><select id="as"><option value="">Todas</option>${S.K.status_assinante.map(s => `<option ${F.status === s ? 'selected' : ''}>${s} (${cont(s)})</option>`).join('')}</select></div>
      </div></div>
      ${admin() ? '<div class="linha-btn"><button class="btn verde peq" data-act="novo-ass">+ Novo assinante</button></div><br>' : ''}
      <div id="res"></div>`;
    const pinta = () => {
      const q = semAcento(F.q).trim();
      const l = S.d.assinantes.filter(a => (!F.status || a.status === F.status) && (!q || semAcento([a.nome, a.telefone, a.bairro, a.id].join(' ')).indexOf(q) >= 0)).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
      $('#res').innerHTML = l.length ? l.map(cardAssinante).join('') : '<p class="vazio">Nenhum assinante encontrado.</p>';
    };
    $('#aq').oninput = ev => { F.q = ev.target.value; pinta(); };
    $('#as').onchange = ev => { F.status = ev.target.value.replace(/ \(\d+\)$/, ''); pinta(); };
    pinta();
  }

  /* ---- formulário de assinante ---- */
  function vFormAss(id) {
    if (!admin()) return go('assinantes');
    const a = id ? S.d.assinantes.find(x => x.id === id) : { dia_envio: 10, lista: [] };
    const F = S.f.form = { lista: (a.lista || []).map(i => ({ cod: i.cod, qtd: i.qtd })), q: '' };
    const campo = (k, rot, extra) => `<div><label>${rot}</label><input name="${k}" value="${esc(a[k] == null ? '' : a[k])}" ${extra || ''}></div>`;
    app().innerHTML = `<p><button class="btn claro peq" data-act="go" data-v="assinantes">← Assinantes</button></p>
      <h1>${id ? 'Editar ' + esc(a.nome) : 'Novo assinante'}</h1>
      <form id="fAss" class="card"><div class="grid2">
        ${campo('nome', 'Nome completo *', 'required maxlength="80"')}${campo('telefone', 'Telefone com DDD *', 'required maxlength="20" inputmode="tel"')}
        ${campo('email', 'E-mail (acesso ao painel do cliente)', 'type="email" maxlength="120"')}
        ${campo('endereco', 'Rua / avenida *', 'required maxlength="120"')}${campo('numero', 'Número *', 'required maxlength="15"')}
        ${campo('bairro', 'Bairro *', 'required maxlength="60"')}${campo('complemento', 'Complemento', 'maxlength="60"')}
        ${campo('referencia', 'Ponto de referência', 'maxlength="120"')}
        <div><label>Dia do mês para envio *</label><input name="dia_envio" type="number" min="1" max="31" required value="${esc(a.dia_envio)}"></div>
      </div>
      <label>Observações internas</label><textarea name="observacoes" maxlength="1000">${esc(a.observacoes || '')}</textarea>
      <h2>Produtos da assinatura</h2>
      <input id="pq" type="search" placeholder="Buscar produto para adicionar…" autocomplete="off">
      <div id="pres" class="sel-prod" style="margin-top:8px" hidden></div>
      <div id="pesc" style="margin-top:10px"></div>
      <div class="linha-btn"><button class="btn verde" type="submit">Salvar</button></div></form>`;
    const prod = cod => S.d.produtos.find(p => String(p.cod) === String(cod));
    const pintaEsc = () => {
      const tt = totaisDe(F.lista);
      const l = F.lista.map(i => { const p = prod(i.cod); if (!p) return ''; return `<div class="prod sel"><div class="nm"><b>${esc(p.nome)}${p.volume ? ' ' + esc(p.volume) : ''}</b><small>${brl(p.preco)} cada</small></div>
        <div class="qtd"><button type="button" data-q="-1" data-c="${esc(i.cod)}">−</button><output>${i.qtd}</output><button type="button" data-q="1" data-c="${esc(i.cod)}">+</button></div>
        <button type="button" class="btn perigo peq" style="margin:0" data-q="x" data-c="${esc(i.cod)}">Remover</button></div>`; }).join('');
      $('#pesc').innerHTML = (l || '<p class="vazio">Nenhum produto escolhido.</p>') + (F.lista.length ? `<p style="text-align:right"><b>Total mensal: ${brl(tt.total)}</b>${tt.bruto > tt.total ? ` <small>(desconto de ${brl(tt.bruto - tt.total)})</small>` : ''}</p>` + avisoMin(tt) : '');
    };
    $('#pesc').onclick = ev => {
      const b = ev.target.closest('button[data-q]'); if (!b) return;
      const i = F.lista.find(x => String(x.cod) === b.dataset.c);
      if (b.dataset.q === 'x' || (i.qtd + Number(b.dataset.q)) < 1) F.lista = F.lista.filter(x => x !== i); else i.qtd = Math.min(20, i.qtd + Number(b.dataset.q));
      pintaEsc();
    };
    $('#pq').oninput = ev => {
      const q = semAcento(ev.target.value).trim(), box = $('#pres');
      if (q.length < 2) { box.hidden = true; return; }
      const l = S.d.produtos.filter(p => p.ativo === 'SIM' && semAcento(p.nome + ' ' + p.volume + ' ' + p.categoria).indexOf(q) >= 0).slice(0, 12);
      box.hidden = false;
      box.innerHTML = l.length ? l.map(p => `<div class="prod"><div class="nm"><b>${esc(p.nome)}${p.volume ? ' ' + esc(p.volume) : ''}</b><small>${esc(p.categoria)}</small></div><div class="preco"><b>${brl(p.preco)}</b></div><button type="button" class="btn claro peq" style="margin:0" data-add="${esc(p.cod)}">Adicionar</button></div>`).join('') : '<p class="vazio">Nada encontrado.</p>';
    };
    $('#pres').onclick = ev => {
      const b = ev.target.closest('button[data-add]'); if (!b) return;
      const i = F.lista.find(x => String(x.cod) === b.dataset.add);
      if (i) i.qtd = Math.min(20, i.qtd + 1); else F.lista.push({ cod: b.dataset.add, qtd: 1 });
      pintaEsc();
    };
    pintaEsc();
    $('#fAss').onsubmit = async ev => {
      ev.preventDefault();
      const bt = $('button[type=submit]', ev.target); bt.disabled = true;
      const d = { id: id || '', lista: F.lista }; new FormData(ev.target).forEach((v, k) => { d[k] = v; });
      try { aplica(await api('salvarAssinante', { assinante: d })); aviso('Assinante salvo.'); go('assinantes'); }
      catch (er) { bt.disabled = false; aviso(er.message, true); }
    };
  }

  /* ======================= PEDIDO DE UM ENVIO: EDITAR, TAXA E COMPROVANTE ======================= */
  const EXT_OK = ['pdf', 'png', 'jpg', 'jpeg', 'webp', 'gif', 'txt', 'csv', 'doc', 'docx', 'xls', 'xlsx', 'odt'];
  const tamTxt = n => n > 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB';
  const lerArquivo = f => new Promise((ok, er) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1] || ''); r.onerror = () => er(new Error('Não consegui ler o arquivo.')); r.readAsDataURL(f); });

  function vFormEnvio(id) {
    if (!admin()) { aviso('Somente administradores editam pedidos.', true); return go('envios'); }
    const e = S.d.envios.find(x => x.id === id);
    if (!e) return go('envios');
    const prod = cod => S.d.produtos.find(p => String(p.cod) === String(cod));
    const F = S.f.fenv = { lista: (e.linhas || []).map(i => ({ cod: i.cod, qtd: i.qtd })) };
    app().innerHTML = `<p><button class="btn claro peq" data-act="go" data-v="envios">← Envios</button></p>
      <h1>Pedido de ${esc(e.nome || e.assinante_id)}</h1>
      <p class="emb-meta">Entrega em <b>${fmtData(e.data_prevista)}</b> · ${esc(e.endereco || '')} · ${esc(fmtTel(e.telefone))} · <span class="badge env-st-${stIdx(e.status)}">${esc(e.status)}</span></p>
      <div class="card"><h2 style="margin-top:0">Produtos deste envio</h2>
        <p class="emb-meta">A alteração vale só para este envio (a assinatura continua igual).</p>
        <input id="pq" type="search" placeholder="Buscar produto para adicionar…" autocomplete="off">
        <div id="pres" class="sel-prod" style="margin-top:8px" hidden></div>
        <div id="pesc" style="margin-top:10px"></div>
        <label>Taxa de entrega (R$) — bairro ${esc(e.bairro || '')}</label><input id="taxa" type="number" step="0.01" min="0" max="500" value="${esc(e.taxa_entrega)}" style="max-width:180px">
        <p class="emb-meta">Taxa cadastrada para este bairro: <b>${brl(e.taxa_bairro)}</b> <button type="button" class="btn claro peq" id="usaTaxa" style="margin:0 0 0 6px">Usar</button> · ajuste à mão se o parceiro cobrar outro valor.</p>
        <label>Observação do envio</label><input id="obs" maxlength="500" value="${esc(e.observacoes || '')}">
        <div id="tot" class="env-total"></div>
        <div class="linha-btn"><button class="btn verde" id="salvEnv" type="button">Salvar pedido</button>
          ${e.wa ? `<a class="btn zap" style="text-decoration:none" href="${esc(e.wa)}" target="_blank" rel="noopener">Confirmar no WhatsApp</a>` : ''}
          <button class="btn claro" type="button" data-act="recibo" data-id="${esc(e.id)}">🧾 Imprimir recibo 80 mm</button></div>
        <p class="emb-meta">Dica: salve antes de abrir o WhatsApp — a mensagem usa o último valor salvo.</p></div>
      <div class="card"><h2 style="margin-top:0">Pix deste pedido · ${brl(e.total)}</h2>
        <div class="pix"><code id="pixcod">${esc(e.pix)}</code>
          <button class="btn claro peq" data-act="cp-pix" type="button" style="margin:0">Copiar Pix copia e cola</button></div></div>
      <div class="card"><h2 style="margin-top:0">Comprovante de pagamento</h2>
        <div id="lcomp">${(e.comprovantes || []).map(c => `<div class="prod"><div class="nm"><b>📎 ${esc(c.nome)}</b><small>${tamTxt(c.tam)} · ${fmtDH(c.data)} · ${esc(c.por || '')}</small></div>
          <button class="btn claro peq" style="margin:0" data-act="ver-comp" data-i="${c.i}">Abrir</button>
          <button class="btn perigo peq" style="margin:0" data-act="del-comp" data-i="${c.i}">Remover</button></div>`).join('') || '<p class="vazio">Nenhum comprovante anexado.</p>'}</div>
        <div id="zona" class="zona" tabindex="0">Clique aqui e cole o print (Ctrl+V), arraste um arquivo ou escolha abaixo<br>
          <input id="arq" type="file" multiple accept="image/*,.pdf,.doc,.docx,.txt,.csv,.xls,.xlsx,.odt"></div>
        <p class="emb-meta">Aceita imagem, PDF, DOC/DOCX, TXT, XLS/XLSX e CSV (até 6 MB cada). Fica guardado no Drive da MAXLIMPO e só abre por aqui.</p>
        <button class="btn claro peq" data-act="pago" data-id="${esc(e.id)}" data-p="${e.pago === 'SIM' ? 'NAO' : 'SIM'}">${e.pago === 'SIM' ? 'Desmarcar Pix pago' : 'Marcar Pix como pago'}</button>
      </div>`;

    const pintaTot = () => {
      const { bruto, total: sub } = totaisDe(F.lista);
      const linhas = F.lista.map(i => { const p = prod(i.cod); if (!p) return '';
        return `<div class="prod sel"><div class="nm"><b>${esc(p.nome)}${p.volume ? ' ' + esc(p.volume) : ''}</b><small>${brl(p.preco)} cada</small></div>
        <div class="qtd"><button type="button" data-q="-1" data-c="${esc(i.cod)}">−</button><output>${i.qtd}</output><button type="button" data-q="1" data-c="${esc(i.cod)}">+</button></div>
        <button type="button" class="btn perigo peq" style="margin:0" data-q="x" data-c="${esc(i.cod)}">Remover</button></div>`; }).join('');
      $('#pesc').innerHTML = linhas || '<p class="vazio">Nenhum produto. Adicione ao menos um.</p>';
      const taxa = Math.max(0, Number($('#taxa').value) || 0);
      $('#tot').innerHTML = `<table class="resumo"><tbody><tr><td>Produtos (já com desconto)</td><td>${brl(sub)}</td></tr>
        ${bruto > sub ? `<tr><td>Desconto de assinante incluído</td><td>${brl(bruto - sub)}</td></tr>` : ''}
        <tr><td>Taxa de entrega</td><td>${brl(taxa)}</td></tr>
        <tr class="tot"><td>Total do Pix</td><td>${brl(sub + taxa)}</td></tr></tbody></table>` + avisoMin({ bruto });
    };
    $('#taxa').oninput = pintaTot;
    $('#usaTaxa').onclick = () => { $('#taxa').value = e.taxa_bairro; pintaTot(); };
    $('#pesc').onclick = ev => {
      const b = ev.target.closest('button[data-q]'); if (!b) return;
      const i = F.lista.find(x => String(x.cod) === b.dataset.c);
      if (b.dataset.q === 'x' || (i.qtd + Number(b.dataset.q)) < 1) F.lista = F.lista.filter(x => x !== i); else i.qtd = Math.min(20, i.qtd + Number(b.dataset.q));
      pintaTot();
    };
    $('#pq').oninput = ev => {
      const q = semAcento(ev.target.value).trim(), box = $('#pres');
      if (q.length < 2) { box.hidden = true; return; }
      const l = S.d.produtos.filter(p => p.ativo === 'SIM' && semAcento(p.nome + ' ' + p.volume + ' ' + p.categoria).indexOf(q) >= 0).slice(0, 12);
      box.hidden = false;
      box.innerHTML = l.length ? l.map(p => `<div class="prod"><div class="nm"><b>${esc(p.nome)}${p.volume ? ' ' + esc(p.volume) : ''}</b><small>${esc(p.categoria)}</small></div><div class="preco"><b>${brl(p.preco)}</b></div><button type="button" class="btn claro peq" style="margin:0" data-add="${esc(p.cod)}">Adicionar</button></div>`).join('') : '<p class="vazio">Nada encontrado.</p>';
    };
    $('#pres').onclick = ev => {
      const b = ev.target.closest('button[data-add]'); if (!b) return;
      const i = F.lista.find(x => String(x.cod) === b.dataset.add);
      if (i) i.qtd = Math.min(20, i.qtd + 1); else F.lista.push({ cod: b.dataset.add, qtd: 1 });
      pintaTot();
    };
    $('#salvEnv').onclick = async ev => {
      const bt = ev.currentTarget; bt.disabled = true;
      try { aplica(await api('editarEnvio', { id: e.id, lista: F.lista, taxa_entrega: $('#taxa').value || 0, obs: $('#obs').value })); aviso('Pedido salvo.'); vFormEnvio(e.id); }
      catch (er) { bt.disabled = false; aviso(er.message, true); }
    };

    /* comprovante: colar print, arrastar ou escolher */
    async function enviarArquivos(files) {
      for (const f of files) {
        const ext = (/\.([A-Za-z0-9]+)$/.exec(f.name) || [])[1];
        const nome = ext ? f.name : (f.type === 'image/png' || !f.type ? 'print.png' : f.name);
        const ex = (/\.([A-Za-z0-9]+)$/.exec(nome) || [])[1];
        if (!ex || EXT_OK.indexOf(ex.toLowerCase()) < 0) { aviso('Tipo de arquivo não aceito: ' + f.name, true); continue; }
        if (f.size > 6 * 1048576) { aviso(f.name + ' passa de 6 MB.', true); continue; }
        aviso('Enviando ' + nome + '…');
        try { aplica(await api('anexarComprovante', { id: e.id, nome: nome, dados: await lerArquivo(f) })); aviso('Comprovante anexado.'); }
        catch (er) { aviso(er.message, true); return vFormEnvio(e.id); }
      }
      vFormEnvio(e.id);
    }
    $('#arq').onchange = ev => enviarArquivos(Array.from(ev.target.files));
    const zona = $('#zona');
    zona.onpaste = ev => { const fs = Array.from((ev.clipboardData || {}).files || []); if (fs.length) { ev.preventDefault(); enviarArquivos(fs); } };
    zona.ondragover = ev => { ev.preventDefault(); zona.classList.add('on'); };
    zona.ondragleave = () => zona.classList.remove('on');
    zona.ondrop = ev => { ev.preventDefault(); zona.classList.remove('on'); enviarArquivos(Array.from(ev.dataTransfer.files)); };
    document.onpaste = ev => { if (S.view === 'envio' && !/INPUT|TEXTAREA/.test((ev.target || {}).tagName || '')) { const fs = Array.from((ev.clipboardData || {}).files || []); if (fs.length) { ev.preventDefault(); enviarArquivos(fs); } } };
    S.f.envAtual = e.id;
    pintaTot();
  }

  async function abrirComprovante(id, i) {
    const r = await api('baixarComprovante', { id, i });
    const bin = atob(r.dados), arr = new Uint8Array(bin.length);
    for (let k = 0; k < bin.length; k++) arr[k] = bin.charCodeAt(k);
    const url = URL.createObjectURL(new Blob([arr], { type: r.mime }));
    if (/^image\/|^application\/pdf|^text\/plain/.test(r.mime)) window.open(url, '_blank', 'noopener');
    else { const a = document.createElement('a'); a.href = url; a.download = r.nome; document.body.appendChild(a); a.click(); a.remove(); }
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  }

  /* ======================= RECIBO (cupom 80 mm, sem valor fiscal) ======================= */
  const cx = n => Number(n || 0).toFixed(2).replace('.', ',');
  const cortaNome = (t, n) => { t = String(t); return t.length > n ? t.slice(0, n - 1) + '…' : t; };
  function imprimirRecibo(id) {
    const e = S.d.envios.find(x => x.id === id);
    if (!e) return aviso('Envio não encontrado.', true);
    const w = window.open('', '_blank');             // abre já no clique, antes de qualquer espera (evita bloqueio de pop-up)
    if (!w) return aviso('O navegador bloqueou a janela de impressão. Libere pop-ups para este site.', true);
    const c = S.d.config, agora = new Date();
    let bruto = 0, sub = 0, nIt = 0;
    const itens = (e.linhas || []).map(l => {
      const p = S.d.produtos.find(x => String(x.cod) === String(l.cod));
      const unit = Number(l.unit_desc), sb = round2(unit * l.qtd);
      sub += sb; nIt += l.qtd; bruto += Math.max(unit, p ? Number(p.preco) : unit) * l.qtd;
      return `<div class="it"><div>${esc(l.nome)}${l.volume ? ' ' + esc(l.volume) : ''}</div><div class="r"><span>${l.qtd} x ${cx(unit)}</span><span>${cx(sb)}</span></div></div>`;
    }).join('');
    const desc = round2(bruto - sub), pago = e.pago === 'SIM';
    const doc = `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><title>Recibo ${esc(e.id)}</title>
<style>
@page{size:80mm auto;margin:0}
*{box-sizing:border-box}
body{margin:0;background:#eee}
.cupom{width:72mm;margin:0 auto;padding:4mm 2mm 8mm;background:#fff;color:#000;font:12px/1.35 "Courier New",Courier,monospace}
.c{text-align:center}.b{font-weight:700}.g{font-size:15px}
hr{border:0;border-top:1px dashed #000;margin:5px 0}
.r{display:flex;justify-content:space-between;gap:6px}
.it{margin:3px 0}.it>div:first-child{word-break:break-word}
.tot{font-size:15px;font-weight:700}
.ass{margin-top:22px;border-top:1px solid #000;text-align:center;padding-top:2px;font-size:11px}
@media print{body{background:#fff}.cupom{margin:0;width:72mm}.nao{display:none}}
.nao{width:72mm;margin:8px auto;text-align:center;font:13px sans-serif}.nao button{font:inherit;padding:8px 14px;cursor:pointer}
</style></head><body>
<div class="nao"><button onclick="window.print()">Imprimir</button> <span>Papel 80 mm, sem margens.</span></div>
<div class="cupom">
<div class="c b g">MAXLIMPO</div>
<div class="c">Produtos de limpeza · Cáceres-MT</div>
<div class="c">CNPJ ${esc(String(c.pix_chave).replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5'))}</div>
<div class="c">WhatsApp ${esc(fmtTel(String(c.whatsapp_loja || '').replace(/^55/, '')))}</div>
<hr><div class="c b">RECIBO DE ENTREGA</div><div class="c">*** SEM VALOR FISCAL ***</div><hr>
<div class="r"><span>Pedido</span><span>${esc(e.id)}</span></div>
<div class="r"><span>Entrega prevista</span><span>${fmtData(e.data_prevista)}</span></div>
<div class="r"><span>Emissão</span><span>${p2(agora.getDate())}/${p2(agora.getMonth() + 1)}/${agora.getFullYear()} ${p2(agora.getHours())}:${p2(agora.getMinutes())}</span></div>
<hr><div class="b">CLIENTE</div>
<div>${esc(e.nome || '')}</div><div>${esc(fmtTel(e.telefone))}</div><div>${esc(e.endereco || '')}</div>
<hr><div class="r b"><span>ITEM</span><span>QTD x UNIT   TOTAL</span></div>
${itens}
<hr>
<div class="r"><span>Itens (${nIt})</span><span>R$ ${cx(sub)}</span></div>
${desc > 0 ? `<div class="r"><span>Desc. assinante já incluído</span><span>R$ ${cx(desc)}</span></div>` : ''}
<div class="r"><span>Taxa de entrega</span><span>R$ ${cx(e.taxa_entrega)}</span></div>
<hr><div class="r tot"><span>TOTAL</span><span>R$ ${cx(e.total)}</span></div><hr>
<div class="r"><span>Pagamento</span><span>Pix</span></div>
<div class="r"><span>Situação</span><span class="b">${pago ? 'PAGO' : 'A PAGAR'}</span></div>
${e.observacoes ? `<div>Obs.: ${esc(cortaNome(e.observacoes, 120))}</div>` : ''}
<div class="ass">Assinatura de quem recebeu</div>
<div class="c" style="margin-top:10px">Obrigado pela preferência!</div>
<div class="c">www.maxlimpo.com.br</div>
</div></body></html>`;
    w.document.open(); w.document.write(doc); w.document.close();
    w.onload = () => setTimeout(() => { try { w.focus(); w.print(); } catch (x) { /* o botão Imprimir fica na página */ } }, 250);
  }

  /* ======================= PRODUTOS ======================= */
  function vProdutos() {
    const F = S.f.prod = S.f.prod || { q: '', tipo: '' };
    app().innerHTML = `<h1>Produtos da assinatura</h1>
      <p class="emb-meta">Carga inicial: tabela de preços de 12/10/2026. O desconto de ${pct()}% vale para todos os produtos em pedidos a partir de ${brl(minimo())}. Produtos inativos não aparecem no formulário do site.</p>
      <div class="card"><div class="filtros">
        <div><label>Buscar (nome, código, categoria)</label><input id="pq" value="${esc(F.q)}"></div>
        <div><label>Tipo</label><select id="pt"><option value="">Todos</option><option value="SIM" ${F.tipo === 'SIM' ? 'selected' : ''}>Fabricação própria</option><option value="NAO" ${F.tipo === 'NAO' ? 'selected' : ''}>Revenda</option><option value="INATIVO" ${F.tipo === 'INATIVO' ? 'selected' : ''}>Inativos</option></select></div>
      </div></div>
      ${admin() ? '<div class="linha-btn"><button class="btn verde peq" data-act="novo-prod">+ Novo produto</button></div><br>' : ''}
      <div class="rolavel"><table class="tab"><thead><tr><th>Cód.</th><th>Produto</th><th>Categoria</th><th>Preço</th><th>Tipo</th><th></th></tr></thead><tbody id="res"></tbody></table></div>`;
    const pinta = () => {
      const q = semAcento(F.q).trim();
      const l = S.d.produtos.filter(p => (!F.tipo || (F.tipo === 'INATIVO' ? p.ativo !== 'SIM' : p.propria === F.tipo)) &&
        (!q || semAcento([p.cod, p.nome, p.volume, p.categoria].join(' ')).indexOf(q) >= 0)).slice(0, 300);
      $('#res').innerHTML = l.length ? l.map(p => `<tr><td>${esc(p.cod)}</td><td>${esc(p.nome)}${p.volume ? ' ' + esc(p.volume) : ''}${p.ativo !== 'SIM' ? ' <span class="chip vermelho">inativo</span>' : ''}</td><td>${esc(p.categoria)}</td>
        <td>${brl(p.preco)}<br><small>assinante: ${brl(round2(Number(p.preco) * (1 - pct() / 100)))}</small></td><td>${p.propria === 'SIM' ? 'Própria' : 'Revenda'}</td>
        <td>${admin() ? `<button class="btn claro peq" data-act="ed-prod" data-c="${esc(p.cod)}">Editar</button>` : ''}</td></tr>`).join('') : '<tr><td colspan="6" class="vazio">Nenhum produto.</td></tr>';
    };
    $('#pq').oninput = ev => { F.q = ev.target.value; pinta(); };
    $('#pt').onchange = ev => { F.tipo = ev.target.value; pinta(); };
    pinta();
  }

  function vFormProd(cod) {
    if (!admin()) return go('produtos');
    const p = cod ? S.d.produtos.find(x => String(x.cod) === String(cod)) : { propria: 'NAO', ativo: 'SIM' };
    const sel = (k, a, b) => `<select name="${k}"><option value="${a[0]}" ${p[k] === a[0] ? 'selected' : ''}>${a[1]}</option><option value="${b[0]}" ${p[k] === b[0] ? 'selected' : ''}>${b[1]}</option></select>`;
    app().innerHTML = `<p><button class="btn claro peq" data-act="go" data-v="produtos">← Produtos</button></p>
      <h1>${cod ? 'Editar produto ' + esc(cod) : 'Novo produto'}</h1>
      <form id="fProd" class="card"><div class="grid2">
        <div><label>Código *</label><input name="cod" value="${esc(p.cod || '')}" ${cod ? 'readonly' : ''} required maxlength="12"></div>
        <div><label>Nome *</label><input name="nome" value="${esc(p.nome || '')}" required maxlength="120"></div>
        <div><label>Categoria</label><input name="categoria" value="${esc(p.categoria || '')}" maxlength="60"></div>
        <div><label>Volume (ex.: 5 L)</label><input name="volume" value="${esc(p.volume || '')}" maxlength="20"></div>
        <div><label>Preço (R$) *</label><input name="preco" type="number" step="0.01" min="0.01" value="${esc(p.preco || '')}" required></div>
        <div><label>Tipo</label>${sel('propria', ['SIM', 'Fabricação própria'], ['NAO', 'Revenda'])}</div>
        <div><label>Aparece no site?</label>${sel('ativo', ['SIM', 'Sim, ativo'], ['NAO', 'Não, inativo'])}</div>
      </div><div class="linha-btn"><button class="btn verde" type="submit">Salvar</button></div></form>`;
    $('#fProd').onsubmit = async ev => {
      ev.preventDefault();
      const bt = $('button[type=submit]', ev.target); bt.disabled = true;
      const d = {}; new FormData(ev.target).forEach((v, k) => { d[k] = v; });
      d.cod = d.cod || p.cod;
      try { const r = await api('salvarProduto', { produto: d }); S.d.produtos = r.produtos; aviso('Produto salvo.'); go('produtos'); }
      catch (er) { bt.disabled = false; aviso(er.message, true); }
    };
  }

  /* ======================= CONFIGURAÇÕES ======================= */
  const CAMPOS_CFG = [
    ['desconto_pct', 'Desconto em todos os produtos para pedidos a partir do mínimo (%)', 'number'],
    ['pix_chave', 'Chave Pix (CNPJ, somente números)', 'text'], ['pix_nome', 'Nome no Pix (até 25 letras)', 'text'], ['pix_cidade', 'Cidade no Pix (sem acento)', 'text'],
    ['cidade_atendida', 'Cidade atendida pela entrega', 'text'], ['uf', 'UF', 'text'],
    ['whatsapp_loja', 'WhatsApp da loja (55 + DDD + número)', 'text'],
    ['url_painel_cliente', 'Endereço do painel do cliente (vai na mensagem de aprovação)', 'text'],
    ['hora_envio', 'Hora do evento na agenda (0 a 23)', 'number'],
    ['alertas_min', 'Alertas da agenda, em minutos antes (1020 = véspera às 16h · 120 = no dia às 7h)', 'text'],
    ['emails_equipe', 'E-mails da equipe (resumo diário às 6h e aviso de nova inscrição), separados por vírgula', 'text'],
    ['valor_minimo', 'Pedido mensal mínimo em produtos (R$, antes do desconto)', 'number'],
    ['fidelidade_meses', 'Fidelidade (meses)', 'number'],
    ['taxa_entrega', 'Taxa de entrega para bairro que NÃO está na tabela abaixo (R$)', 'number'],
    ['taxas_bairro', 'Taxa de entrega por bairro — uma linha por bairro, no formato: Centro = 8,00 (valor cobrado pelo parceiro)', 'area']
  ];
  function vConfig() {
    if (!admin()) return go('hoje');
    const c = S.d.config;
    app().innerHTML = `<h1>Configurações</h1>
      <form id="fCfg" class="card">${CAMPOS_CFG.map(([k, r, t]) => t === 'area' ? `<label>${r}</label><textarea name="${k}" rows="8" style="font-family:ui-monospace,Consolas,monospace">${esc(c[k] || '')}</textarea>` : `<label>${r}</label><input name="${k}" type="${t}" ${t === 'number' ? 'step="any" min="0"' : ''} value="${esc(c[k] || '')}">`).join('')}
        <p class="emb-meta" style="margin-top:10px">Mudar os alertas ou a hora vale para os próximos envios criados. Para refazer a agenda de envios já criados, apague os eventos e use "Sincronizar agenda" na tela Hoje.</p>
        <button class="btn verde" type="submit">Salvar configurações</button></form>`;
    $('#fCfg').onsubmit = async ev => {
      ev.preventDefault();
      const bt = $('button[type=submit]', ev.target); bt.disabled = true;
      const d = {}; new FormData(ev.target).forEach((v, k) => { d[k] = v; });
      try { const r = await api('salvarConfig', { config: d }); S.d.config = r.config; aviso('Configurações salvas.'); bt.disabled = false; }
      catch (er) { bt.disabled = false; aviso(er.message, true); }
    };
  }

  /* ======================= USUÁRIOS (admin) ======================= */
  async function vUsuarios() {
    if (!admin()) return go('hoje');
    app().innerHTML = '<p class="carregando">Carregando…</p>';
    let r;
    try { r = await api('usuarios'); } catch (e) { aviso(e.message, true); return go('hoje'); }
    app().innerHTML = `<h1>Usuários</h1>
      <div class="rolavel"><table class="tab"><thead><tr><th>Login</th><th>Nome</th><th>E-mail</th><th>Perfil</th><th>Situação</th><th></th></tr></thead><tbody>
      ${r.usuarios.map(u => `<tr><td>${esc(u.login)}</td><td>${esc(u.nome)}</td><td>${esc(u.email) || '—'}</td><td>${esc(u.perfil)}</td>
        <td>${u.ativo === 'SIM' ? 'Ativo' : 'Inativo'}${u.trocar_senha === 'SIM' ? ' · trocar senha' : ''}</td>
        <td class="linha-btn">
          <button class="btn claro peq" data-act="u-perfil" data-l="${esc(u.login)}" data-n="${esc(u.nome)}" data-p="${esc(u.perfil)}" data-a="${esc(u.ativo)}">${u.perfil === 'admin' ? 'Tornar consulta' : 'Tornar admin'}</button>
          <button class="btn claro peq" data-act="u-ativo" data-l="${esc(u.login)}" data-n="${esc(u.nome)}" data-p="${esc(u.perfil)}" data-a="${esc(u.ativo)}">${u.ativo === 'SIM' ? 'Desativar' : 'Reativar'}</button>
          <button class="btn claro peq" data-act="u-email" data-l="${esc(u.login)}" data-n="${esc(u.nome)}" data-p="${esc(u.perfil)}" data-a="${esc(u.ativo)}" data-e="${esc(u.email)}">E-mail</button>
          <button class="btn claro peq" data-act="u-senha" data-l="${esc(u.login)}">Redefinir senha</button></td></tr>`).join('')}
      </tbody></table></div>
      <h2>Novo usuário</h2>
      <form id="fUsr" class="card" style="max-width:520px">
        <label>Login (sem espaços)</label><input id="ul" required pattern="[a-zA-Z0-9._-]{3,30}" autocapitalize="none">
        <label>Nome</label><input id="un" required maxlength="80">
        <label>E-mail (para recuperar a senha)</label><input id="ue" type="email" maxlength="120" required autocapitalize="none">
        <label>Perfil</label><select id="up"><option value="consulta">consulta (só visualiza)</option><option value="admin">admin (edita tudo)</option></select>
        <label>Senha provisória (mín. 6; será trocada no 1º acesso)</label><input id="us" type="text" required minlength="6" autocomplete="off">
        <button class="btn verde" type="submit">Criar usuário</button></form>`;
    $('#fUsr').onsubmit = async ev => {
      ev.preventDefault();
      try { await api('salvarUsuario', { login: $('#ul').value, nome: $('#un').value, email: $('#ue').value, perfil: $('#up').value, senha: $('#us').value, ativo: 'SIM' }); aviso('Usuário criado.'); vUsuarios(); }
      catch (er) { aviso(er.message, true); }
    };
  }

  /* ======================= EVENTOS (delegação) ======================= */
  function lerData(txt) {
    txt = String(txt || '').trim();
    let m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(txt); if (m) return txt;
    m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(txt); if (m) return m[3] + '-' + p2(m[2]) + '-' + p2(m[1]);
    return '';
  }
  const refresh = () => go(S.view === 'assinante' || S.view === 'produto' ? 'hoje' : S.view === 'envio' ? 'envios' : S.view);

  document.addEventListener('click', async ev => {
    const el = ev.target.closest('[data-act]'); if (!el) return;
    const d = el.dataset;
    try {
      switch (d.act) {
        case 'sair': return sair(false);
        case 'esqueci': return telaRecuperar();
        case 'voltar-login': return telaLogin();
        case 'u-email': {
          const email = prompt('E-mail de ' + d.l + ' (para recuperar a senha):', d.e);
          if (email === null) return;
          await api('salvarUsuario', { login: d.l, nome: d.n, perfil: d.p, ativo: d.a, email }); return vUsuarios();
        }
        case 'go': return go(d.v);
        case 'kpi': S.f.envios = { q: '', status: '', mes: '', esp: d.k }; return go('envios');
        case 'limpa-esp': S.f.envios.esp = ''; S.f.envios.mes = mesDe(hoje()); return go('envios');
        case 'novos': S.f.ass = { q: '', status: 'Novo' }; return go('assinantes');
        case 'resumo': { const r = await api('resumo', { data: d.d }); S.resumo = r.resumo; return pintaResumo(); }
        case 'cp-resumo': try { await navigator.clipboard.writeText(S.resumo); return void aviso('Resumo copiado.'); } catch (e) { $('#txtResumo').select(); return void aviso('Selecione e copie o texto.', true); }
        case 'zap-resumo': return void window.open('https://wa.me/?text=' + encodeURIComponent(S.resumo), '_blank', 'noopener');
        case 'sync': el.disabled = true; try { aplica(await api('sincronizar')); aviso('Agenda e envios sincronizados.'); } finally { el.disabled = false; } return go('hoje');
        case 'pago': aplica(await api('statusEnvio', { id: d.id, pago: d.p })); aviso(d.p === 'SIM' ? 'Pix marcado como pago.' : 'Pix marcado como pendente.'); return S.view === 'envio' ? go('envio', d.id) : refresh();
        case 'mover': {
          const n = lerData(prompt('Nova data do envio (DD/MM/AAAA):', fmtData(d.d)));
          if (!n) return;
          aplica(await api('moverEnvio', { id: d.id, data: n })); aviso('Data alterada.'); return refresh();
        }
        case 'ed-env': return go('envio', d.id);
        case 'recibo': return void imprimirRecibo(d.id);
        case 'cp-pix': { const t = $('#pixcod').textContent; try { await navigator.clipboard.writeText(t); return void aviso('Pix copia e cola copiado.'); } catch (x) { return void aviso('Selecione o código e copie.', true); } }
        case 'ver-comp': return void await abrirComprovante(S.f.envAtual, Number(d.i));
        case 'del-comp': if (!confirm('Remover este comprovante? O arquivo vai para a lixeira do Drive.')) return; aplica(await api('removerComprovante', { id: S.f.envAtual, i: Number(d.i) })); aviso('Comprovante removido.'); return go('envio', S.f.envAtual);
        case 'novo-ass': return go('assinante');
        case 'ed-ass': return go('assinante', d.id);
        case 'st-ass': {
          const msg = { Cancelado: 'Cancelar esta assinatura? Os envios futuros em aberto serão pulados.', Pausado: 'Pausar esta assinatura? Os envios futuros em aberto serão pulados.', Ativo: 'Aprovar/ativar esta assinatura? Confira antes a logística e o estoque. Os envios serão criados na agenda.' }[d.s];
          const as = S.d.assinantes.find(x => x.id === d.id) || {};
          const fid = d.s !== 'Ativo' && as.fidelidade_ate && as.fidelidade_ate > hoje() ? '\n\nATENÇÃO: o cliente está em fidelidade até ' + fmtData(as.fidelidade_ate) + '.' : '';
          if (!confirm(msg + fid)) return;
          aplica(await api('statusAssinante', { id: d.id, status: d.s })); aviso('Situação atualizada.'); return refresh();
        }
        case 'novo-prod': return go('produto');
        case 'ed-prod': return go('produto', d.c);
        case 'u-perfil': await api('salvarUsuario', { login: d.l, nome: d.n, perfil: d.p === 'admin' ? 'consulta' : 'admin', ativo: d.a }); return vUsuarios();
        case 'u-ativo': await api('salvarUsuario', { login: d.l, nome: d.n, perfil: d.p, ativo: d.a === 'SIM' ? 'NAO' : 'SIM' }); return vUsuarios();
        case 'u-senha': {
          const nova = prompt('Nova senha provisória para ' + d.l + ' (mín. 6 caracteres):');
          if (!nova) return;
          await api('redefinirSenha', { login: d.l, nova }); return void aviso('Senha redefinida. O usuário deverá trocá-la no próximo acesso.');
        }
      }
    } catch (e) { aviso(e.message, true); }
  });

  document.addEventListener('change', async ev => {
    const el = ev.target.closest('[data-ch="envst"]'); if (!el) return;
    try { aplica(await api('statusEnvio', { id: el.dataset.id, status: el.value })); aviso('Situação do envio atualizada.'); refresh(); }
    catch (e) { aviso(e.message, true); refresh(); }
  });

  /* ======================= INÍCIO ======================= */
  (async function boot() {
    S.token = ler('mx_tok_ass');
    if (!S.token) return telaLogin();
    try {
      const r = await api('me');
      S.user = r.usuario; S.K = r.constantes;
      iniciarApp();
    } catch (e) { S.token = null; guardar('mx_tok_ass', null); telaLogin(); }
  })();
})();
