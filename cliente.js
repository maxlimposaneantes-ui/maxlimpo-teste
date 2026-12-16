/* MAXLIMPO · Assinaturas · PAINEL DO CLIENTE (frontend)
 * Página estática (GitHub Pages). Nenhum dado de cliente fica no repositório:
 * o Apps Script só devolve os pedidos de quem fez o login. */
(function () {
  'use strict';

  /* ======================= CONFIGURAÇÃO ======================= */
  const CONFIG = {
    API_URL: 'https://script.google.com/macros/s/AKfycbxso9J2Als7wP1N-1y4Qg-l_bFR5tOfsPNEOnfCbF8kAP6WRG-XEh38ntdE0we1pRFP/exec', // termina em /exec
    WHATSAPP: '556531900277'                               // usado antes do login
  };

  const S = { token: null, d: null };
  const $ = (s, r) => (r || document).querySelector(s);
  const app = () => $('#app');
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const brl = n => Number(n || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  const round2 = n => Math.round(Number(n) * 100) / 100;
  const semAcento = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const fmtData = iso => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || ''); return m ? m[3] + '/' + m[2] + '/' + m[1] : '—'; };
  const nomeMes = m => { const [a, n] = String(m).split('-'); return ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'][Number(n) - 1] + ' de ' + a; };
  const pct = () => Number(String(S.d.config.desconto_pct || 0).replace(',', '.')) || 0;
  const minimo = () => Number(String(S.d.config.valor_minimo || 0).replace(',', '.')) || 0;

  let tAviso;
  function aviso(msg, erro) {
    const el = $('#aviso'); el.textContent = msg; el.className = 'on' + (erro ? ' erro' : '');
    clearTimeout(tAviso); tAviso = setTimeout(() => { el.className = ''; }, erro ? 6000 : 4000);
  }
  const guardar = v => { try { v == null ? sessionStorage.removeItem('mx_tok_cli') : sessionStorage.setItem('mx_tok_cli', v); } catch (e) { /* ignora */ } };
  const lido = () => { try { return sessionStorage.getItem('mx_tok_cli'); } catch (e) { return null; } };

  async function api(action, dados) {
    if (/COLE_AQUI/.test(CONFIG.API_URL)) throw new Error('Painel ainda não configurado (API_URL).');
    let r;
    try { r = await fetch(CONFIG.API_URL, { method: 'POST', body: JSON.stringify(Object.assign({ action, token: S.token }, dados || {})) }); }
    catch (e) { throw new Error('Sem conexão com o servidor. Tente novamente.'); }
    let j;
    try { j = await r.json(); } catch (e) { throw new Error('Resposta inválida do servidor.'); }
    if (!j.ok) {
      if (/Sessão expirada/.test(j.erro || '')) sair(true);
      throw new Error(j.erro || 'Erro desconhecido.');
    }
    return j;
  }

  /* ======================= WHATSAPP ======================= */
  function zap(msg) {
    const n = String((S.d && S.d.config.whatsapp_loja) || CONFIG.WHATSAPP).replace(/\D/g, '');
    return 'https://wa.me/' + n + '?text=' + encodeURIComponent(msg);
  }
  const botaoZap = (msg, rotulo, peq) => `<a class="btn zap${peq ? ' peq' : ''}" style="text-decoration:none;margin:0" href="${esc(zap(msg))}" target="_blank" rel="noopener">${esc(rotulo)}</a>`;
  const quem = () => 'Olá, MAXLIMPO! Sou ' + S.d.cliente.nome + ' (assinatura ' + S.d.cliente.id + ').';

  /* ======================= LOGIN E SENHA ======================= */
  function telaLogin(msg) {
    app().innerHTML = `<div class="card login">
      <img src="logo-recortado.webp" alt="MAXLIMPO">
      <h1 style="text-align:center">Meus pedidos</h1>
      ${msg ? `<p class="chip vermelho">${esc(msg)}</p>` : ''}
      <form id="fLogin">
        <label for="em">E-mail</label><input id="em" type="email" autocomplete="username" autocapitalize="none" required>
        <label for="sn">Senha</label><input id="sn" type="password" autocomplete="current-password" required>
        <button class="btn" style="width:100%" type="submit">Entrar</button>
      </form>
      <p style="text-align:center;margin-top:10px"><button type="button" class="btn claro peq" id="esq">Primeiro acesso / esqueci a senha</button></p>
      <p style="text-align:center;margin-top:10px">${botaoZap('Olá, MAXLIMPO! Preciso de ajuda para acessar meus pedidos.', 'Falar no WhatsApp', true)}</p></div>`;
    $('#esq').onclick = telaCodigo;
    $('#fLogin').onsubmit = async ev => {
      ev.preventDefault();
      const b = $('button', ev.target); b.disabled = true; b.textContent = 'Entrando…';
      try {
        const r = await api('clienteLogin', { email: $('#em').value, senha: $('#sn').value });
        S.token = r.token; S.d = r; guardar(r.token); painel();
      } catch (e) { b.disabled = false; b.textContent = 'Entrar'; aviso(e.message, true); }
    };
  }

  function telaCodigo() {
    const email = ($('#em') || {}).value || '';
    app().innerHTML = `<div class="card login">
      <h1 style="text-align:center">Criar ou recuperar senha</h1>
      <p class="emb-meta">Use o mesmo e-mail da assinatura. O acesso é liberado depois que a assinatura é aprovada.</p>
      <form id="fCod"><label for="re">E-mail</label><input id="re" type="email" autocapitalize="none" required value="${esc(email)}">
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
      const b = $('button', ev.target); b.disabled = true;
      try { const r = await api('pedirCodigo', { tipo: 'cliente', email: $('#re').value }); aviso(r.msg); $('#fNova').hidden = false; $('#rc').focus(); }
      catch (e) { aviso(e.message, true); }
      b.disabled = false;
    };
    $('#fNova').onsubmit = async ev => {
      ev.preventDefault();
      if ($('#rn').value !== $('#rr').value) return aviso('As senhas não conferem.', true);
      const b = $('button', ev.target); b.disabled = true;
      try { await api('definirSenha', { tipo: 'cliente', email: $('#re').value, codigo: $('#rc').value, nova: $('#rn').value }); telaLogin(); aviso('Senha salva. Entre com ela.'); }
      catch (e) { b.disabled = false; aviso(e.message, true); }
    };
  }

  function sair(expirou) {
    if (S.token && !expirou) api('clienteSair').catch(() => { });
    S.token = null; S.d = null; guardar(null);
    telaLogin(expirou ? 'Sessão expirada. Entre novamente.' : '');
  }

  /* ======================= PEDIDOS POR MÊS ======================= */
  const itensHtml = p => `<ul class="env-itens">${p.linhas.map(l => `<li>${l.qtd}x ${esc(l.nome)}${l.volume ? ' ' + esc(l.volume) : ''}</li>`).join('')}</ul>`;

  function cardPedido(p) {
    return `<article class="env-card ${p.editavel ? '' : 'fim'}">
      <div class="emb-topo"><b>${esc(nomeMes(p.mes))}</b><span><span class="chip azul">${esc(p.status === 'Pulou o mês' ? 'Sem entrega' : p.status)}</span> <span class="chip ${p.pago === 'SIM' ? 'pg-sim' : 'pg-nao'}">Pix ${p.pago === 'SIM' ? 'pago' : 'pendente'}</span></span></div>
      <div class="emb-meta">Entrega prevista: <b>${fmtData(p.data_prevista)}</b></div>
      <div class="env-valor"><span class="vt">${brl(p.total)}</span><span class="vd">produtos ${brl(p.valor)} + entrega ${p.taxa_entrega > 0 ? brl(p.taxa_entrega) : 'a confirmar'}</span></div>
      ${itensHtml(p)}
      <div class="emb-meta">${p.editavel ? 'Você pode alterar até ' + fmtData(p.prazo) + '.' : esc(p.motivo)}</div>
      <div class="env-acoes">
        ${p.editavel ? `<button class="btn peq" style="margin:0" data-ed="${esc(p.id)}">Alterar pedido</button>` : ''}
        ${botaoZap(quem() + ' Quero falar sobre o pedido de ' + nomeMes(p.mes).toLowerCase() + '.', 'Falar sobre este pedido', true)}
      </div></article>`;
  }

  function painel() {
    const c = S.d.cliente, l = S.d.pedidos;
    window.scrollTo(0, 0);
    app().innerHTML = `
      <section class="hero"><img src="logo-recortado.webp" alt="MAXLIMPO">
        <h1>Olá, ${esc(String(c.nome).split(/\s+/)[0])}!</h1>
        <p>Assinatura ${esc(c.id)} · ${esc(c.status)} · entrega todo dia ${esc(c.dia_envio)}${c.fidelidade_ate ? ' · fidelidade até ' + fmtData(c.fidelidade_ate) : ''}</p>
        <p>${esc(c.endereco)}</p></section>
      <div class="linha-btn">${botaoZap(quem(), 'Falar com a MAXLIMPO no WhatsApp')}<button class="btn claro" style="margin:0" id="sair">Sair</button></div>
      <h2>Meus pedidos</h2>
      ${l.length ? l.map(cardPedido).join('') : '<p class="vazio">Ainda não há pedidos programados.</p>'}`;
    $('#sair').onclick = () => sair(false);
    app().querySelectorAll('button[data-ed]').forEach(b => { b.onclick = () => editar(b.dataset.ed); });
  }

  /* ======================= ALTERAR O PEDIDO DO MÊS ======================= */
  function editar(id) {
    const p = S.d.pedidos.find(x => x.id === id);
    if (!p || !p.editavel) return painel();
    let lista = p.linhas.map(l => ({ cod: String(l.cod), qtd: l.qtd }));
    const ativo = cod => S.d.produtos.find(x => String(x.cod) === String(cod));
    // produto que saiu do catálogo, mas já está no pedido, continua aparecendo
    const prod = cod => ativo(cod) || (l => l && { cod: l.cod, nome: l.nome, volume: l.volume, preco: l.unit_desc })(p.linhas.find(l => String(l.cod) === String(cod)));
    const totais = () => {
      let bruto = 0, total = 0;
      lista.forEach(i => { const x = prod(i.cod); if (x) bruto += Number(x.preco) * i.qtd; });
      const f = round2(bruto) >= minimo() ? 1 - pct() / 100 : 1;
      lista.forEach(i => { const x = prod(i.cod); if (x) total += round2(Number(x.preco) * f) * i.qtd; });
      return { bruto: round2(bruto), total: round2(total) };
    };
    window.scrollTo(0, 0);
    app().innerHTML = `<p><button class="btn claro peq" id="volta">← Meus pedidos</button></p>
      <h1>Pedido de ${esc(nomeMes(p.mes).toLowerCase())}</h1>
      <p class="emb-meta">A alteração vale só para este mês. Os valores seguem a tabela de preços de hoje. Pedido mínimo: ${brl(minimo())} em produtos.</p>
      <input id="pq" type="search" placeholder="Buscar produto para adicionar…" autocomplete="off">
      <div id="pres" class="sel-prod" style="margin-top:8px" hidden></div>
      <div id="pesc" style="margin-top:10px"></div>
      <div id="tot" class="env-total"></div>
      <div class="linha-btn"><button class="btn verde" id="salvar" type="button">Salvar alteração</button></div>`;
    const pinta = () => {
      $('#pesc').innerHTML = lista.map(i => { const x = prod(i.cod); if (!x) return '';
        return `<div class="prod sel"><div class="nm"><b>${esc(x.nome)}${x.volume ? ' ' + esc(x.volume) : ''}</b><small>${brl(x.preco)} cada</small></div>
          <div class="qtd"><button type="button" data-q="-1" data-c="${esc(i.cod)}">−</button><output>${i.qtd}</output><button type="button" data-q="1" data-c="${esc(i.cod)}">+</button></div>
          <button type="button" class="btn perigo peq" style="margin:0" data-q="x" data-c="${esc(i.cod)}">Remover</button></div>`; }).join('') || '<p class="vazio">Nenhum produto. Adicione ao menos um.</p>';
      const t = totais(), falta = round2(minimo() - t.bruto);
      $('#tot').innerHTML = `<table class="resumo"><tbody><tr><td>Produtos</td><td>${brl(t.total)}</td></tr>
        ${t.bruto > t.total ? `<tr><td>Desconto de assinante incluído</td><td>${brl(t.bruto - t.total)}</td></tr>` : ''}
        <tr><td>Taxa de entrega</td><td>${p.taxa_entrega > 0 ? brl(p.taxa_entrega) : 'a confirmar'}</td></tr>
        <tr class="tot"><td>Total</td><td>${brl(t.total + p.taxa_entrega)}</td></tr></tbody></table>
        ${falta > 0 ? `<p style="text-align:right;color:var(--erro)"><b>Faltam ${brl(falta)} para o mínimo de ${brl(minimo())}.</b></p>` : ''}`;
      $('#salvar').disabled = falta > 0 || !lista.length;
    };
    $('#volta').onclick = painel;
    $('#pesc').onclick = ev => {
      const b = ev.target.closest('button[data-q]'); if (!b) return;
      const i = lista.find(x => x.cod === b.dataset.c);
      if (b.dataset.q === 'x' || i.qtd + Number(b.dataset.q) < 1) lista = lista.filter(x => x !== i); else i.qtd = Math.min(20, i.qtd + Number(b.dataset.q));
      pinta();
    };
    $('#pq').oninput = ev => {
      const q = semAcento(ev.target.value).trim(), box = $('#pres');
      if (q.length < 2) { box.hidden = true; return; }
      const l = S.d.produtos.filter(x => semAcento(x.nome + ' ' + x.volume + ' ' + x.categoria).indexOf(q) >= 0).slice(0, 12);
      box.hidden = false;
      box.innerHTML = l.length ? l.map(x => `<div class="prod"><div class="nm"><b>${esc(x.nome)}${x.volume ? ' ' + esc(x.volume) : ''}</b><small>${esc(x.categoria)}</small></div><div class="preco"><b>${brl(x.preco)}</b></div><button type="button" class="btn claro peq" style="margin:0" data-add="${esc(x.cod)}">Adicionar</button></div>`).join('') : '<p class="vazio">Nada encontrado.</p>';
    };
    $('#pres').onclick = ev => {
      const b = ev.target.closest('button[data-add]'); if (!b) return;
      const i = lista.find(x => x.cod === b.dataset.add);
      if (i) i.qtd = Math.min(20, i.qtd + 1); else lista.push({ cod: b.dataset.add, qtd: 1 });
      pinta();
      aviso('Produto adicionado.');
    };
    $('#salvar').onclick = async ev => {
      const bt = ev.currentTarget; bt.disabled = true; bt.textContent = 'Salvando…';
      try { S.d = await api('clienteEditar', { id: p.id, lista }); painel(); aviso('Pedido alterado. A MAXLIMPO foi avisada.'); }
      catch (e) { if (S.d) { bt.disabled = false; bt.textContent = 'Salvar alteração'; } aviso(e.message, true); }
    };
    pinta();
  }

  /* ======================= INÍCIO ======================= */
  (async function boot() {
    S.token = lido();
    if (!S.token) return telaLogin();
    try { S.d = await api('clientePainel'); painel(); }
    catch (e) { S.token = null; guardar(null); telaLogin(); aviso(e.message, true); }
  })();
})();
