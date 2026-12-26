/* Entrada única da área restrita MAXLIMPO.
 * Cliente entra com e-mail e vai direto aos pedidos.
 * Equipe entra com usuário e vê apenas os sistemas em que tem cadastro (fretes e/ou assinaturas). */
(function () {
  'use strict';

  const CONFIG = {
    API_URL: 'https://script.google.com/macros/s/AKfycbxso9J2Als7wP1N-1y4Qg-l_bFR5tOfsPNEOnfCbF8kAP6WRG-XEh38ntdE0we1pRFP/exec' // termina em /exec (sistema único: o mesmo em todas as telas)
  };

  const $ = s => document.querySelector(s);
  const app = () => $('#app');
  const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const guardar = v => { try { v == null ? sessionStorage.removeItem('mx_tok') : sessionStorage.setItem('mx_tok', v); } catch (e) { /* ignora */ } };
  const token = () => { try { return sessionStorage.getItem('mx_tok'); } catch (e) { return null; } };

  let tAviso;
  function aviso(msg, erro) {
    const el = $('#aviso'); el.textContent = msg; el.className = 'on' + (erro ? ' erro' : '');
    clearTimeout(tAviso); tAviso = setTimeout(() => { el.className = ''; }, erro ? 6000 : 4000);
  }

  async function api(action, dados) {
    if (/COLE_AQUI/.test(CONFIG.API_URL)) throw new Error('A área restrita ainda não está configurada.');
    let r, j;
    try { r = await fetch(CONFIG.API_URL, { method: 'POST', body: JSON.stringify(Object.assign({ action, token: token() }, dados || {})) }); }
    catch (e) { throw new Error('Sem conexão com o servidor. Tente novamente.'); }
    try { j = await r.json(); } catch (e) { throw new Error('Resposta inválida do servidor.'); }
    if (!j.ok) throw new Error(j.erro || 'Erro desconhecido.');
    return j;
  }

  async function sair() {
    if (token()) await api('sair').catch(() => { });
    guardar(null);
  }

  function telaLogin(msg) {
    app().innerHTML = `<div class="card login">
      <img src="logo-recortado.webp" alt="MAXLIMPO">
      <h1 style="text-align:center">Área restrita</h1>
      ${msg ? `<p class="chip vermelho">${esc(msg)}</p>` : ''}
      <form id="fLogin" autocomplete="on">
        <label for="lg">Usuário ou e-mail</label><input id="lg" name="username" autocomplete="username" autocapitalize="none" required>
        <label for="sn">Senha</label><input id="sn" name="password" type="password" autocomplete="current-password" required>
        <button class="btn" style="width:100%" type="submit">Entrar</button>
      </form>
      <p style="text-align:center;margin-top:10px"><button type="button" class="btn claro peq" id="esq">Primeiro acesso / esqueci a senha</button></p>
      <p style="text-align:center;margin-top:14px"><a href="index.html" style="color:var(--suave);font-size:.85rem">← Voltar ao site</a></p></div>`;
    $('#esq').onclick = telaCodigo;
    $('#fLogin').onsubmit = async ev => {
      ev.preventDefault();
      const b = $('#fLogin button'); b.disabled = true; b.textContent = 'Entrando…';
      try {
        await sair();
        const r = await api('login', { login: $('#lg').value.trim(), senha: $('#sn').value });
        guardar(r.token); abrir(r.usuario);
      } catch (e) { b.disabled = false; b.textContent = 'Entrar'; aviso(e.message, true); }
    };
  }

  /* quem só é cliente vai direto aos pedidos; os demais escolhem */
  function abrir(u) {
    if (u.trocar_senha === 'SIM') return telaSenha(u, true);
    if (u.cliente === 'SIM' && !u.frete && !u.assinatura && !u.sistema) { location.replace('cliente.html'); return; }
    const nivel = n => n === 'admin' ? 'edita' : 'só consulta';
    const opcoes = [
      u.frete && ['acompanhamento.html', 'Fretes', 'Acompanhamento de embarques · ' + nivel(u.frete)],
      u.assinatura && ['assinaturas.html', 'Gestão de assinaturas', 'Assinantes, envios e produtos · ' + nivel(u.assinatura)],
      u.cliente === 'SIM' && ['cliente.html', 'Meus pedidos', 'Minha assinatura como cliente'],
      u.sistema === 'SIM' && ['usuarios.html', 'Usuários e permissões', 'Cadastro único de todos os acessos']
    ].filter(Boolean);
    app().innerHTML = `<div class="card login">
      <img src="logo-recortado.webp" alt="MAXLIMPO">
      <h1 style="text-align:center">Olá, ${esc(String(u.nome).split(' ')[0])}</h1>
      ${opcoes.map(o => `<a class="btn opcao" href="${o[0]}"><b>${esc(o[1])}</b><small>${esc(o[2])}</small></a>`).join('') || '<p>Seu cadastro ainda não tem acesso liberado. Fale com a MAXLIMPO.</p>'}
      <p style="text-align:center;margin-top:14px"><button type="button" class="btn claro peq" id="senha">Trocar minha senha</button> <button type="button" class="btn claro peq" id="sai">Sair</button></p></div>`;
    $('#senha').onclick = () => telaSenha(u, false);
    $('#sai').onclick = async () => { await sair(); telaLogin(); };
  }

  function telaSenha(u, forcada) {
    app().innerHTML = `<div class="card login">
      <h1 style="text-align:center">${forcada ? 'Defina uma nova senha' : 'Trocar minha senha'}</h1>
      ${forcada ? '<p class="chip">Primeiro acesso: troque a senha provisória para continuar.</p>' : ''}
      <form id="fSenha">
        <label for="sa">Senha atual</label><input id="sa" type="password" autocomplete="current-password" required>
        <label for="sb">Nova senha (mín. 6 caracteres)</label><input id="sb" type="password" autocomplete="new-password" minlength="6" required>
        <label for="sc">Repita a nova senha</label><input id="sc" type="password" autocomplete="new-password" minlength="6" required>
        <button class="btn verde" style="width:100%" type="submit">Salvar senha</button></form>
      <p style="text-align:center;margin-top:14px"><button type="button" class="btn claro peq" id="volta">${forcada ? 'Sair' : '← Voltar'}</button></p></div>`;
    $('#volta').onclick = async () => { if (!forcada) return abrir(u); await sair(); telaLogin(); };
    $('#fSenha').onsubmit = async ev => {
      ev.preventDefault();
      if ($('#sb').value !== $('#sc').value) return aviso('As senhas novas não conferem.', true);
      const b = $('#fSenha button'); b.disabled = true;
      try { const r = await api('trocarSenha', { atual: $('#sa').value, nova: $('#sb').value }); aviso('Senha alterada.'); abrir(r.usuario); }
      catch (e) { b.disabled = false; aviso(e.message, true); }
    };
  }

  function telaCodigo() {
    const inicial = ($('#lg') || {}).value || '';
    app().innerHTML = `<div class="card login">
      <h1 style="text-align:center">Criar ou recuperar senha</h1>
      <p class="emb-meta">O código vai para o e-mail do seu cadastro. Clientes: o acesso é liberado depois que a assinatura é aprovada.</p>
      <form id="fCod"><label for="re">Usuário ou e-mail</label><input id="re" autocapitalize="none" required value="${esc(inicial)}">
        <button class="btn" style="width:100%" type="submit">Enviar código por e-mail</button></form>
      <form id="fNova" hidden>
        <label for="rc">Código recebido</label><input id="rc" inputmode="numeric" maxlength="6" required>
        <label for="rn">Nova senha (mín. 6 caracteres)</label><input id="rn" type="password" autocomplete="new-password" minlength="6" required>
        <label for="rr">Repita a nova senha</label><input id="rr" type="password" autocomplete="new-password" minlength="6" required>
        <button class="btn verde" style="width:100%" type="submit">Salvar senha</button></form>
      <p style="text-align:center;margin-top:14px"><button type="button" class="btn claro peq" id="volta">← Voltar</button></p></div>`;
    $('#volta').onclick = () => telaLogin();
    $('#fCod').onsubmit = async ev => {
      ev.preventDefault();
      const b = $('#fCod button'); b.disabled = true;
      try { const r = await api('pedirCodigo', { email: $('#re').value.trim() }); aviso(r.msg); $('#fNova').hidden = false; $('#rc').focus(); }
      catch (e) { aviso(e.message, true); }
      b.disabled = false;
    };
    $('#fNova').onsubmit = async ev => {
      ev.preventDefault();
      if ($('#rn').value !== $('#rr').value) return aviso('As senhas não conferem.', true);
      const b = $('#fNova button'); b.disabled = true;
      try { await api('definirSenha', { email: $('#re').value.trim(), codigo: $('#rc').value, nova: $('#rn').value }); telaLogin(); aviso('Senha salva. Entre com ela.'); }
      catch (e) { b.disabled = false; aviso(e.message, true); }
    };
  }

  (async function boot() {
    const q = new URLSearchParams(location.search);
    if (q.has('sair') || q.has('expirou')) history.replaceState(null, '', location.pathname);
    if (q.has('sair')) { await sair(); return telaLogin(); }
    if (q.has('expirou')) guardar(null);
    if (!token()) return telaLogin(q.has('expirou') ? 'Sessão expirada. Entre novamente.' : '');
    try { abrir((await api('me')).usuario); }
    catch (err) { guardar(null); telaLogin(err.message); }
  })();
})();
