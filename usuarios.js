/* Cadastro único de usuários: só para quem tem "Administrador de usuários". */
(function () {
  'use strict';

  const CONFIG = {
    API_URL: 'https://script.google.com/macros/s/AKfycbxso9J2Als7wP1N-1y4Qg-l_bFR5tOfsPNEOnfCbF8kAP6WRG-XEh38ntdE0we1pRFP/exec' // termina em /exec (sistema único: o mesmo em todas as telas)
  };

  const $ = s => document.querySelector(s);
  const app = () => $('#app');
  const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const token = () => { try { return sessionStorage.getItem('mx_tok'); } catch (e) { return null; } };
  const S = { usuarios: [], assinantes: [], q: '' };

  let tAviso;
  function aviso(msg, erro) {
    const el = $('#aviso'); el.textContent = msg; el.className = 'on' + (erro ? ' erro' : '');
    clearTimeout(tAviso); tAviso = setTimeout(() => { el.className = ''; }, erro ? 6000 : 3500);
  }

  async function api(action, dados) {
    let r, j;
    try { r = await fetch(CONFIG.API_URL, { method: 'POST', body: JSON.stringify(Object.assign({ action, token: token() }, dados || {})) }); }
    catch (e) { throw new Error('Sem conexão com o servidor.'); }
    try { j = await r.json(); } catch (e) { throw new Error('Resposta inválida do servidor.'); }
    if (!j.ok) {
      if (/Sessão expirada/.test(j.erro || '')) location.replace('entrar.html?expirou=1');
      throw new Error(j.erro || 'Erro desconhecido.');
    }
    return j;
  }
  const aplica = r => { S.usuarios = r.usuarios; S.assinantes = r.assinantes; };

  const NIVEL = { '': 'Sem acesso', consulta: 'Só consulta', admin: 'Consulta e edita' };
  const chips = u => [
    u.frete && `<span class="chip azul">Fretes: ${u.frete === 'admin' ? 'edita' : 'consulta'}</span>`,
    u.assinatura && `<span class="chip azul">Gestão assinaturas: ${u.assinatura === 'admin' ? 'edita' : 'consulta'}</span>`,
    u.cliente === 'SIM' && `<span class="chip pg-sim">Cliente ${esc(u.assinante_id)}</span>`,
    u.sistema === 'SIM' && '<span class="chip">Administrador de usuários</span>',
    u.ativo !== 'SIM' && '<span class="chip vermelho">Desativado</span>',
    u.sem_senha === 'SIM' && '<span class="chip">Ainda sem senha</span>'
  ].filter(Boolean).join(' ') || '<span class="chip vermelho">Sem permissões</span>';

  const FILTROS = { '': 'Todos', frete: 'Fretes', assinatura: 'Gestão de assinaturas', cliente: 'Clientes', sistema: 'Administradores' };
  let filtro = '';

  function lista() {
    const q = S.q.toLowerCase();
    const l = S.usuarios.filter(u => (!filtro || u[filtro]) && (!q || (u.nome + ' ' + u.login + ' ' + u.email).toLowerCase().includes(q)));
    $('#res').innerHTML = l.map(u => `<article class="env-card ${u.ativo === 'SIM' ? '' : 'fim'}">
      <div class="emb-topo"><b>${esc(u.nome)}</b></div>
      <div class="emb-meta">${esc(u.login)}${u.email && u.email !== u.login ? ' · ' + esc(u.email) : ''}</div>
      <p>${chips(u)}</p>
      <div class="env-acoes"><button class="btn claro peq" style="margin:0" data-ed="${esc(u.login)}">Editar permissões</button>
        <button class="btn claro peq" style="margin:0" data-senha="${esc(u.login)}">Senha provisória</button></div></article>`).join('') || '<p class="vazio">Ninguém encontrado.</p>';
  }

  function telaLista() {
    window.scrollTo(0, 0);
    app().innerHTML = `<p><a class="btn claro peq" style="text-decoration:none" href="entrar.html">← Início</a></p>
      <h1>Usuários e permissões</h1>
      <div class="abas">${Object.keys(FILTROS).map(k => `<button data-f="${k}" class="${filtro === k ? 'on' : ''}">${FILTROS[k]}</button>`).join('')}</div>
      <input id="busca" placeholder="Buscar por nome, usuário ou e-mail" value="${esc(S.q)}">
      <p><button class="btn verde" id="novo">+ Novo usuário</button></p>
      <div id="res"></div>`;
    $('#busca').oninput = ev => { S.q = ev.target.value; lista(); };
    $('#novo').onclick = () => telaForm(null);
    lista();
  }

  function telaForm(u) {
    window.scrollTo(0, 0);
    const d = u || { ativo: 'SIM' };
    const opc = v => Object.keys(NIVEL).map(k => `<option value="${k}" ${String(v || '') === k ? 'selected' : ''}>${NIVEL[k]}</option>`).join('');
    const livres = S.assinantes.filter(a => !S.usuarios.some(x => x !== u && x.assinante_id === a.id));
    app().innerHTML = `<h1>${u ? 'Editar usuário' : 'Novo usuário'}</h1>
      <form id="f" class="card" style="max-width:520px">
        <label for="nome">Nome</label><input id="nome" required maxlength="80" value="${esc(d.nome)}">
        <label for="login">Usuário para entrar ${u ? '' : '(em branco = usar o e-mail)'}</label><input id="login" autocapitalize="none" ${u ? 'readonly' : ''} value="${esc(d.login)}">
        <label for="email">E-mail (para entrar e recuperar a senha)</label><input id="email" type="email" autocapitalize="none" value="${esc(d.email)}">
        ${u ? '' : '<label for="senha">Senha provisória (mín. 6; será trocada no 1º acesso)</label><input id="senha" required minlength="6" autocomplete="off">'}
        <p class="passo">O que esta pessoa pode fazer</p>
        <label for="frete">Fretes</label><select id="frete">${opc(d.frete)}</select>
        <label for="assinatura">Gestão de assinaturas (equipe)</label><select id="assinatura">${opc(d.assinatura)}</select>
        <label for="assinante">Cliente assinante (vê só os próprios pedidos)</label><select id="assinante"><option value="">Não é cliente</option>
          ${livres.map(a => `<option value="${esc(a.id)}" ${d.cliente === 'SIM' && d.assinante_id === a.id ? 'selected' : ''}>${esc(a.id)} · ${esc(a.nome)} (${esc(a.status)})</option>`).join('')}</select>
        <label class="chk"><input id="sistema" type="checkbox" ${d.sistema === 'SIM' ? 'checked' : ''}> Administrador de usuários (cadastra pessoas e define permissões)</label>
        <label class="chk"><input id="ativo" type="checkbox" ${d.ativo === 'SIM' ? 'checked' : ''}> Cadastro ativo (desmarque para bloquear o acesso)</label>
        <p><button class="btn verde" type="submit">Salvar</button> <button class="btn claro" type="button" id="volta">Cancelar</button></p></form>`;
    $('#volta').onclick = telaLista;
    $('#f').onsubmit = async ev => {
      ev.preventDefault();
      const b = $('#f button[type=submit]'); b.disabled = true;
      const assinante = $('#assinante').value;
      try {
        aplica(await api('salvarUsuario', { dados: {
          novo: !u, login: $('#login').value, nome: $('#nome').value, email: $('#email').value,
          senha: u ? '' : $('#senha').value, frete: $('#frete').value, assinatura: $('#assinatura').value,
          cliente: assinante ? 'SIM' : '', assinante_id: assinante || d.assinante_id || '',
          sistema: $('#sistema').checked ? 'SIM' : '', ativo: $('#ativo').checked ? 'SIM' : 'NAO'
        } }));
        aviso('Salvo.'); telaLista();
      } catch (e) { b.disabled = false; aviso(e.message, true); }
    };
  }

  document.addEventListener('click', async ev => {
    const el = ev.target.closest('[data-ed],[data-senha],[data-f]'); if (!el) return;
    if (el.dataset.f !== undefined) { filtro = el.dataset.f; return telaLista(); }
    if (el.dataset.ed) return telaForm(S.usuarios.find(u => u.login === el.dataset.ed));
    const nova = prompt('Nova senha provisória para ' + el.dataset.senha + ' (mín. 6 caracteres):');
    if (!nova) return;
    try { await api('redefinirSenha', { login: el.dataset.senha, nova }); aviso('Senha redefinida. Será trocada no próximo acesso.'); }
    catch (e) { aviso(e.message, true); }
  });

  (async function boot() {
    if (!token()) { location.replace('entrar.html'); return; }
    try { aplica(await api('usuarios')); telaLista(); }
    catch (e) { app().innerHTML = `<div class="card login"><p>${esc(e.message)}</p><a class="btn" href="entrar.html">Voltar</a></div>`; }
  })();
})();
