/* Entrada única da área restrita MAXLIMPO.
 * Cliente entra com e-mail e vai direto aos pedidos.
 * Equipe entra com usuário e vê apenas os sistemas em que tem cadastro (fretes e/ou assinaturas). */
(function () {
  'use strict';

  const CONFIG = {
    API_FRETES: 'https://script.google.com/macros/s/AKfycbxzD4DknjFRQAVcs0ZxGdfZ9eKQN70ngAcHMmt_nFevU94Jw3WC9w_BQ48i2pqobvSaEQ/exec', // mesma do acompanhamento.js
    API_ASSINATURAS: 'https://script.google.com/macros/s/AKfycbxso9J2Als7wP1N-1y4Qg-l_bFR5tOfsPNEOnfCbF8kAP6WRG-XEh38ntdE0we1pRFP/exec' // mesma do assinaturas.js e do cliente.js
  };

  const EQUIPE = [
    { chave: 'mx_tok', url: CONFIG.API_FRETES, titulo: 'Fretes', texto: 'Acompanhamento de embarques', pagina: 'acompanhamento.html' },
    { chave: 'mx_tok_ass', url: CONFIG.API_ASSINATURAS, titulo: 'Gestão de assinaturas', texto: 'Assinantes, envios e produtos', pagina: 'assinaturas.html' }
  ];
  const CLIENTE = 'mx_tok_cli';

  const $ = s => document.querySelector(s);
  const app = () => $('#app');
  const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const ativo = url => !/COLE_AQUI/.test(url);
  const guardar = (k, v) => { try { v == null ? sessionStorage.removeItem(k) : sessionStorage.setItem(k, v); } catch (e) { /* ignora */ } };
  const ler = k => { try { return sessionStorage.getItem(k); } catch (e) { return null; } };

  let tAviso;
  function aviso(msg, erro) {
    const el = $('#aviso'); el.textContent = msg; el.className = 'on' + (erro ? ' erro' : '');
    clearTimeout(tAviso); tAviso = setTimeout(() => { el.className = ''; }, erro ? 6000 : 4000);
  }

  async function api(url, action, dados) {
    let r, j;
    try { r = await fetch(url, { method: 'POST', body: JSON.stringify(Object.assign({ action }, dados || {})) }); }
    catch (e) { throw new Error('Sem conexão com o servidor. Tente novamente.'); }
    try { j = await r.json(); } catch (e) { throw new Error('Resposta inválida do servidor.'); }
    if (!j.ok) throw new Error(j.erro || 'Erro desconhecido.');
    return j;
  }

  async function sairDeTudo() {
    const pedidos = EQUIPE.map(s => [s.chave, s.url, 'sair']).concat([[CLIENTE, CONFIG.API_ASSINATURAS, 'clienteSair']]);
    await Promise.all(pedidos.map(([chave, url, action]) => {
      const token = ler(chave); guardar(chave, null);
      return token && ativo(url) ? api(url, action, { token }).catch(() => { }) : null;
    }));
  }

  function telaLogin(msg) {
    app().innerHTML = `<div class="card login">
      <img src="logo-recortado.webp" alt="MAXLIMPO">
      <h1 style="text-align:center">Área restrita</h1>
      ${msg ? `<p class="chip vermelho">${esc(msg)}</p>` : ''}
      <form id="fLogin" autocomplete="on">
        <label for="lg">E-mail (cliente) ou usuário (equipe)</label><input id="lg" name="username" autocomplete="username" autocapitalize="none" required>
        <label for="sn">Senha</label><input id="sn" name="password" type="password" autocomplete="current-password" required>
        <button class="btn" style="width:100%" type="submit">Entrar</button>
      </form>
      <p style="text-align:center;margin-top:10px"><button type="button" class="btn claro peq" id="esq">Primeiro acesso / esqueci a senha</button></p>
      <p style="text-align:center;margin-top:14px"><a href="index.html" style="color:var(--suave);font-size:.85rem">← Voltar ao site</a></p></div>`;
    $('#esq').onclick = telaCodigo;
    $('#fLogin').onsubmit = async ev => {
      ev.preventDefault();
      const b = $('#fLogin button'); b.disabled = true; b.textContent = 'Entrando…';
      try { await entrar($('#lg').value.trim(), $('#sn').value); }
      catch (e) { b.disabled = false; b.textContent = 'Entrar'; aviso(e.message, true); }
    };
  }

  async function entrar(quem, senha) {
    await sairDeTudo();
    if (quem.includes('@')) {
      if (!ativo(CONFIG.API_ASSINATURAS)) throw new Error('O acesso de clientes ainda não está disponível.');
      const r = await api(CONFIG.API_ASSINATURAS, 'clienteLogin', { email: quem, senha });
      guardar(CLIENTE, r.token); location.href = 'cliente.html';
      return;
    }
    const sistemas = EQUIPE.filter(s => ativo(s.url));
    const res = await Promise.all(sistemas.map(s => api(s.url, 'login', { login: quem, senha })
      .then(r => ({ s, r }), erro => ({ s, erro }))));
    const ok = res.filter(x => x.r);
    if (!ok.length) {
      // bloqueio ou falta de conexão explicam mais que "usuário ou senha inválidos"
      const e = res.find(x => !/inválidos/.test(x.erro.message)) || res[0];
      throw e.erro;
    }
    ok.forEach(x => guardar(x.s.chave, x.r.token));
    painelEquipe(ok.map(x => ({ s: x.s, usuario: x.r.usuario })));
  }

  function painelEquipe(acessos) {
    app().innerHTML = `<div class="card login">
      <img src="logo-recortado.webp" alt="MAXLIMPO">
      <h1 style="text-align:center">Olá, ${esc(acessos[0].usuario.nome)}</h1>
      ${acessos.map(a => `<a class="btn opcao" href="${a.s.pagina}"><b>${esc(a.s.titulo)}</b><small>${esc(a.s.texto)} · perfil ${esc(a.usuario.perfil)}</small></a>`).join('')}
      <p class="emb-meta" style="text-align:center;margin-top:14px">Falta alguma opção? Cada sistema tem o seu cadastro: use o mesmo usuário e a mesma senha nos dois.</p>
      <p style="text-align:center;margin-top:10px"><button type="button" class="btn claro peq" id="sai">Sair</button></p></div>`;
    $('#sai').onclick = async () => { await sairDeTudo(); telaLogin(); };
  }

  /* cliente recupera pelo e-mail; equipe de assinaturas, pelo usuário */
  function telaCodigo() {
    const inicial = ($('#lg') || {}).value || '';
    app().innerHTML = `<div class="card login">
      <h1 style="text-align:center">Criar ou recuperar senha</h1>
      <p class="emb-meta">Cliente: informe o e-mail da assinatura (liberado depois da aprovação). Equipe: informe o usuário. A senha de Fretes é redefinida por um administrador.</p>
      <form id="fCod"><label for="re">E-mail (cliente) ou usuário (equipe)</label><input id="re" autocapitalize="none" required value="${esc(inicial)}">
        <button class="btn" style="width:100%" type="submit">Enviar código por e-mail</button></form>
      <form id="fNova" hidden>
        <label for="rc">Código recebido</label><input id="rc" inputmode="numeric" maxlength="6" required>
        <label for="rn">Nova senha (mín. 6 caracteres)</label><input id="rn" type="password" autocomplete="new-password" minlength="6" required>
        <label for="rr">Repita a nova senha</label><input id="rr" type="password" autocomplete="new-password" minlength="6" required>
        <button class="btn verde" style="width:100%" type="submit">Salvar senha</button></form>
      <p style="text-align:center;margin-top:14px"><button type="button" class="btn claro peq" id="volta">← Voltar</button></p></div>`;
    const dados = () => { const v = $('#re').value.trim(); return { tipo: v.includes('@') ? 'cliente' : 'admin', email: v }; };
    $('#volta').onclick = () => telaLogin();
    $('#fCod').onsubmit = async ev => {
      ev.preventDefault();
      const b = $('#fCod button'); b.disabled = true;
      try {
        if (!ativo(CONFIG.API_ASSINATURAS)) throw new Error('Recuperação ainda não disponível. Fale com a MAXLIMPO.');
        const r = await api(CONFIG.API_ASSINATURAS, 'pedirCodigo', dados()); aviso(r.msg); $('#fNova').hidden = false; $('#rc').focus();
      } catch (e) { aviso(e.message, true); }
      b.disabled = false;
    };
    $('#fNova').onsubmit = async ev => {
      ev.preventDefault();
      if ($('#rn').value !== $('#rr').value) return aviso('As senhas não conferem.', true);
      const b = $('#fNova button'); b.disabled = true;
      try { await api(CONFIG.API_ASSINATURAS, 'definirSenha', Object.assign(dados(), { codigo: $('#rc').value, nova: $('#rn').value })); telaLogin(); aviso('Senha salva. Entre com ela.'); }
      catch (e) { b.disabled = false; aviso(e.message, true); }
    };
  }

  (async function boot() {
    const q = new URLSearchParams(location.search);
    if (q.has('sair') || q.has('expirou')) history.replaceState(null, '', location.pathname);
    if (q.has('sair')) { await sairDeTudo(); return telaLogin(); }
    if (ler(CLIENTE)) { location.replace('cliente.html'); return; }
    const acessos = (await Promise.all(EQUIPE.map(s => {
      const token = ler(s.chave);
      if (!token || !ativo(s.url)) return null;
      return api(s.url, 'me', { token }).then(r => ({ s, usuario: r.usuario }), () => { guardar(s.chave, null); return null; });
    }))).filter(Boolean);
    if (acessos.length) return painelEquipe(acessos);
    telaLogin(q.has('expirou') ? 'Sessão expirada. Entre novamente.' : '');
  })();
})();
