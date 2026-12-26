/* MAXLIMPO · Acompanhamento de Fretes · FRONTEND
 * Página estática (GitHub Pages). NENHUM segredo fica aqui: login, senhas e dados
 * ficam no Apps Script/Planilha. Só a URL pública do web app é configurada abaixo. */
(function () {
  'use strict';

  /* ======================= CONFIGURAÇÃO ======================= */
  const CONFIG = {
    API_URL: 'https://script.google.com/macros/s/AKfycbxzD4DknjFRQAVcs0ZxGdfZ9eKQN70ngAcHMmt_nFevU94Jw3WC9w_BQ48i2pqobvSaEQ/exec', // termina em /exec
    DIAS_PARADO: 5,          // alerta: sem atualização há X dias
    PERC_FRETE_ALERTA: 15,   // alerta: frete acima de Y% do valor da mercadoria
    MAX_MB: 20,
    FOTO_MAX_LADO: 1600
  };

  const ST = {
    ENTREGUE: 'Entregue e conferido', OCORRENCIA: 'Ocorrência',
    CAMINHO: ['Coletado, em trânsito', 'Em transbordo / redespacho']
  };

  /* ======================= ESTADO E UTILITÁRIOS ======================= */
  const S = {
    token: null, user: null, status: [], tipos: [], embarques: [], transp: [],
    view: 'painel', filtro: { q: '', status: '', transp: '', de: '', ate: '', especial: '' }
  };
  const $ = (s, r) => (r || document).querySelector(s);
  const app = () => $('#app');
  const admin = () => S.user && S.user.perfil === 'admin';
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const p2 = n => ('0' + n).slice(-2);
  const hojeISO = () => { const d = new Date(); return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()); };
  const fmtData = iso => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || ''); return m ? m[3] + '/' + m[2] + '/' + m[1] : '—'; };
  const fmtDH = iso => { const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(iso || ''); return m ? m[3] + '/' + m[2] + '/' + m[1] + ' ' + m[4] + ':' + m[5] : fmtData(iso); };
  const dias = (a, b) => Math.round((Date.parse(b + 'T12:00:00') - Date.parse(a + 'T12:00:00')) / 864e5);
  const moeda = v => (v === '' || v == null || isNaN(v)) ? '—' : Number(v).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  const num = v => (v === '' || v == null || isNaN(v)) ? '—' : Number(v).toLocaleString('pt-BR');
  const aberto = e => e.status !== ST.ENTREGUE;
  const frete = e => Number(e.frete_cobrado) || Number(e.frete_cotado) || 0;
  const atraso = e => {
    if (!e.previsao_entrega) return 0;
    const ref = e.data_entrega || hojeISO();
    return Math.max(0, dias(e.previsao_entrega, ref));
  };
  const parado = e => aberto(e) && e.atualizado_em ? dias(String(e.atualizado_em).slice(0, 10), hojeISO()) : 0;
  const pctFrete = e => (Number(e.valor_mercadoria) > 0 && frete(e) > 0) ? frete(e) / Number(e.valor_mercadoria) * 100 : 0;
  const stIdx = s => Math.max(0, S.status.indexOf(s));

  let tAviso;
  function aviso(msg, erro) {
    const el = $('#aviso'); el.textContent = msg; el.className = 'on' + (erro ? ' erro' : '');
    clearTimeout(tAviso); tAviso = setTimeout(() => { el.className = ''; }, erro ? 5000 : 2800);
  }
  const guardar = (k, v) => { try { v == null ? sessionStorage.removeItem(k) : sessionStorage.setItem(k, v); } catch (e) { /* ignora */ } };
  const ler = k => { try { return sessionStorage.getItem(k); } catch (e) { return null; } };

  async function api(action, dados) {
    if (/COLE_AQUI/.test(CONFIG.API_URL)) throw new Error('Configure a API_URL no início do acompanhamento.js.');
    let r;
    try {
      // sem cabeçalho Content-Type => "requisição simples" (sem preflight CORS)
      r = await fetch(CONFIG.API_URL, { method: 'POST', body: JSON.stringify(Object.assign({ action, token: S.token }, dados || {})) });
    } catch (e) { throw new Error('Sem conexão com o servidor.'); }
    let j;
    try { j = await r.json(); } catch (e) { throw new Error('Resposta inválida do servidor.'); }
    if (!j.ok) {
      if (/Sessão expirada/.test(j.erro || '')) { sair(true); }
      throw new Error(j.erro || 'Erro desconhecido.');
    }
    return j;
  }

  async function carregar() {
    const r = await api('listar');
    S.embarques = r.embarques; S.transp = r.transportadoras;
  }

  /* ======================= LOGIN / SESSÃO ======================= */
  function telaLogin(msg) {
    $('#topo').hidden = true;
    app().innerHTML = `<div class="card login">
      <img src="logo-recortado.webp" alt="MAXLIMPO">
      <h1 style="text-align:center">Acompanhamento de Fretes</h1>
      ${msg ? `<p class="chip vermelho">${esc(msg)}</p>` : ''}
      <form id="fLogin" autocomplete="on">
        <label for="lg">Usuário</label><input id="lg" name="username" autocomplete="username" autocapitalize="none" required>
        <label for="sn">Senha</label><input id="sn" name="password" type="password" autocomplete="current-password" required>
        <button class="btn" style="width:100%" type="submit">Entrar</button>
      </form>
      <p style="text-align:center;margin-top:14px"><a href="index.html" style="color:var(--suave);font-size:.85rem">← Voltar ao site</a></p></div>`;
    $('#fLogin').onsubmit = async ev => {
      ev.preventDefault();
      const b = $('button', ev.target); b.disabled = true; b.textContent = 'Entrando…';
      try {
        const r = await api('login', { login: $('#lg').value, senha: $('#sn').value });
        S.token = r.token; S.user = r.usuario; S.status = r.status; S.tipos = r.tipos; guardar('mx_tok', r.token);
        iniciarApp();
      } catch (e) { b.disabled = false; b.textContent = 'Entrar'; aviso(e.message, true); }
    };
  }

  async function iniciarApp() {
    if (S.user.trocar_senha === 'SIM') return telaSenha(true);
    try { await carregar(); } catch (e) { return aviso(e.message, true); }
    go('painel');
  }

  function sair(expirou) {
    if (S.token && !expirou) { api('sair').catch(() => { }); }
    S.token = null; S.user = null; guardar('mx_tok', null);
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
        </form></div>`;
    $('#fSenha').onsubmit = async ev => {
      ev.preventDefault();
      if ($('#sb').value !== $('#sc').value) return aviso('As senhas novas não conferem.', true);
      const b = $('button', ev.target); b.disabled = true;
      try {
        const r = await api('trocarSenha', { atual: $('#sa').value, nova: $('#sb').value });
        S.user = r.usuario; aviso('Senha alterada.'); iniciarApp();
      } catch (e) { b.disabled = false; aviso(e.message, true); }
    };
  }

  /* ======================= TOPO / NAVEGAÇÃO ======================= */
  function renderTopo(travado) {
    const t = $('#topo'); t.hidden = false;
    const itens = travado ? [] : [['painel', 'Painel'], ['lista', 'Embarques'], ['relatorio', 'Relatórios']]
      .concat(admin() ? [['usuarios', 'Usuários']] : []).concat([['senha', 'Minha senha']]);
    t.innerHTML = `<div class="topo-in">
      <img src="logo-recortado.webp" alt="MAXLIMPO"><span class="tt">Fretes</span>
      <span class="quem">${esc(S.user.nome)} · ${esc(S.user.perfil)}</span>
      <button class="btn claro peq" data-act="sair">Sair</button>
      ${itens.length ? '<nav class="menu">' + itens.map(i => `<button data-act="go" data-v="${i[0]}" class="${S.view === i[0] ? 'on' : ''}">${i[1]}</button>`).join('') + '</nav>' : ''}
    </div>`;
  }

  function go(view, param) {
    S.view = view; renderTopo(false); window.scrollTo(0, 0);
    ({ painel: vPainel, lista: vLista, detalhe: vDetalhe, form: vForm, relatorio: vRelatorio, usuarios: vUsuarios, senha: () => telaSenha(false) })[view](param);
  }

  /* ======================= PAINEL ======================= */
  function filtrosEspeciais() {
    const hoje = hojeISO();
    return {
      abertos: e => aberto(e),
      transito: e => ST.CAMINHO.indexOf(e.status) >= 0,
      atrasados: e => aberto(e) && atraso(e) > 0,
      semana: e => aberto(e) && e.previsao_entrega && dias(hoje, e.previsao_entrega) >= 0 && dias(hoje, e.previsao_entrega) <= 7,
      ocorrencia: e => e.status === ST.OCORRENCIA
    };
  }
  const NOME_ESPECIAL = { abertos: 'Em aberto', transito: 'Em trânsito', atrasados: 'Atrasados', semana: 'Chegando esta semana', ocorrencia: 'Ocorrências abertas' };

  function vPainel() {
    const f = filtrosEspeciais(), E = S.embarques;
    const mes = hojeISO().slice(0, 7);
    const doMes = E.filter(e => (e.data_pedido || e.criado_em || '').slice(0, 7) === mes);
    const freteMes = doMes.reduce((a, e) => a + frete(e), 0);
    const valorMes = doMes.reduce((a, e) => a + (Number(e.valor_mercadoria) || 0), 0);
    const pct = valorMes > 0 ? freteMes / valorMes * 100 : 0;
    const k = (chave, rotulo, cls) => `<button class="kpi ${cls || ''}" data-act="kpi" data-k="${chave}"><b>${E.filter(f[chave]).length}</b><span>${rotulo}</span></button>`;

    const alertas = [];
    E.filter(aberto).forEach(e => {
      const c = [];
      if (atraso(e) > 0) c.push(`<span class="chip vermelho">Atrasado ${atraso(e)} dia(s)</span>`);
      if (parado(e) >= CONFIG.DIAS_PARADO) c.push(`<span class="chip">Sem atualização há ${parado(e)} dias</span>`);
      if (pctFrete(e) > CONFIG.PERC_FRETE_ALERTA) c.push(`<span class="chip azul">Frete alto: ${pctFrete(e).toFixed(1).replace('.', ',')}% da compra</span>`);
      if (c.length) alertas.push(cartao(e, c.join('')));
    });

    app().innerHTML = `<h1>Painel</h1>
      <div class="kpis">
        ${k('abertos', 'Embarques em aberto')}
        ${k('transito', 'Em trânsito')}
        ${k('atrasados', 'Atrasados', 'alerta')}
        ${k('semana', 'Chegando esta semana')}
        ${k('ocorrencia', 'Ocorrências abertas', 'alerta')}
        <div class="kpi static"><b>${moeda(freteMes)}</b><span>Frete do mês · ${valorMes > 0 ? pct.toFixed(1).replace('.', ',') + '% do valor das compras' : 'sem valor de compras'}</span></div>
      </div>
      <h2>Atenção necessária</h2>
      ${alertas.length ? alertas.join('') : '<p class="vazio">Nenhum alerta no momento. 🎉</p>'}
      ${admin() ? '<div class="linha-btn"><button class="btn verde" data-act="novo">+ Novo embarque</button></div>' : ''}`;
  }

  /* ======================= LISTA ======================= */
  function cartao(e, extra) {
    const al = atraso(e) > 0 && aberto(e) ? `<span class="chip vermelho">Atrasado ${atraso(e)} dia(s)</span>` : '';
    return `<article class="emb" tabindex="0" role="button" data-act="abrir" data-id="${esc(e.id)}">
      <div class="emb-topo"><b>${esc(e.id)}</b><span class="badge st-${stIdx(e.status)}">${esc(e.status)}</span></div>
      <div class="emb-forn">${esc(e.fornecedor)}${e.origem ? ' · ' + esc(e.origem) : ''}</div>
      <div class="emb-meta">${e.nf ? 'NF ' + esc(e.nf) + ' · ' : ''}${esc(e.transportadora || 'sem transportadora')}${e.modalidade ? ' · ' + esc(e.modalidade) : ''}</div>
      <div class="emb-meta">Previsão: ${fmtData(e.previsao_entrega)} · Frete: ${moeda(frete(e) || '')}</div>
      ${extra || al}</article>`;
  }

  function aplicarFiltro(e) {
    const F = S.filtro, q = F.q.trim().toLowerCase();
    if (F.especial && !filtrosEspeciais()[F.especial](e)) return false;
    if (F.status && e.status !== F.status) return false;
    if (F.transp && e.transportadora !== F.transp) return false;
    const d = e.data_pedido || (e.criado_em || '').slice(0, 10);
    if (F.de && (!d || d < F.de)) return false;
    if (F.ate && (!d || d > F.ate)) return false;
    if (q) {
      const txt = [e.id, e.fornecedor, e.origem, e.pedido, e.nf, e.cte, e.rastreio, e.transportadora].join(' ').toLowerCase();
      if (txt.indexOf(q) < 0) return false;
    }
    return true;
  }

  function vLista() {
    const F = S.filtro;
    const transps = Array.from(new Set(S.embarques.map(e => e.transportadora).filter(Boolean))).sort();
    app().innerHTML = `<h1>Embarques</h1>
      <div class="card"><div class="filtros">
        <div><label>Buscar (NF, pedido, fornecedor, rastreio…)</label><input id="fq" value="${esc(F.q)}"></div>
        <div><label>Status</label><select id="fs"><option value="">Todos</option>${S.status.map(s => `<option ${F.status === s ? 'selected' : ''}>${esc(s)}</option>`).join('')}</select></div>
        <div><label>Transportadora</label><select id="ft"><option value="">Todas</option>${transps.map(s => `<option ${F.transp === s ? 'selected' : ''}>${esc(s)}</option>`).join('')}</select></div>
        <div><label>Pedido de</label><input id="fd" type="date" value="${esc(F.de)}"></div>
        <div><label>Pedido até</label><input id="fa" type="date" value="${esc(F.ate)}"></div>
      </div>
      ${F.especial ? `<p style="margin-top:10px"><span class="chip azul">Filtro: ${NOME_ESPECIAL[F.especial]}</span> <button class="btn claro peq" data-act="limpa-esp">limpar</button></p>` : ''}
      </div>
      ${admin() ? '<div class="linha-btn"><button class="btn verde peq" data-act="novo">+ Novo embarque</button></div><br>' : ''}
      <div id="resultado"></div>`;
    const pinta = () => {
      const l = S.embarques.filter(aplicarFiltro).sort((a, b) => String(b.id).localeCompare(String(a.id)));
      $('#resultado').innerHTML = l.length ? l.map(e => cartao(e)).join('') : '<p class="vazio">Nenhum embarque encontrado.</p>';
    };
    const liga = (id, k) => { $(id).oninput = $(id).onchange = ev => { F[k] = ev.target.value; pinta(); }; };
    liga('#fq', 'q'); liga('#fs', 'status'); liga('#ft', 'transp'); liga('#fd', 'de'); liga('#fa', 'ate');
    pinta();
  }

  /* ======================= DETALHE ======================= */
  async function vDetalhe(id) {
    app().innerHTML = '<p class="carregando">Carregando…</p>';
    let r;
    try { r = await api('obter', { id }); } catch (e) { aviso(e.message, true); return go('lista'); }
    const e = r.embarque;
    const dd = (rot, val) => `<div><dt>${rot}</dt><dd>${val === '' || val == null ? '—' : val}</dd></div>`;
    const grupos = {};
    r.anexos.forEach(a => { (grupos[a.tipo] = grupos[a.tipo] || []).push(a); });
    const anexosHtml = Object.keys(grupos).length ? Object.keys(grupos).map(t => `<h2 style="font-size:.9rem">${esc(t)}</h2>` + grupos[t].map(a => `
      <div class="anexo"><span class="nm">${esc(a.nome)} <small style="color:var(--suave)">${fmtDH(a.data_hora)}</small></span>
        <span class="linha-btn">
          <button class="btn claro peq" data-act="abrir-anexo" data-id="${esc(a.arquivo_id)}" data-nome="${esc(a.nome)}" data-mime="${esc(a.mime)}">Abrir</button>
          <button class="btn claro peq" data-act="baixar-anexo" data-id="${esc(a.arquivo_id)}" data-nome="${esc(a.nome)}">Baixar</button>
          ${admin() ? `<button class="btn perigo peq" data-act="del-anexo" data-id="${esc(a.arquivo_id)}" data-emb="${esc(e.id)}">Remover</button>` : ''}
        </span></div>`).join('')).join('') : '<p class="vazio">Nenhum arquivo anexado ainda.</p>';
    const ev = r.eventos.slice().sort((a, b) => String(b.data_hora).localeCompare(String(a.data_hora)));
    const al = [];
    if (aberto(e) && atraso(e) > 0) al.push(`<span class="chip vermelho">Atrasado ${atraso(e)} dia(s)</span>`);
    if (pctFrete(e) > CONFIG.PERC_FRETE_ALERTA) al.push(`<span class="chip azul">Frete alto: ${pctFrete(e).toFixed(1).replace('.', ',')}% da compra</span>`);

    app().innerHTML = `<p><button class="btn claro peq" data-act="go" data-v="lista">← Embarques</button></p>
      <h1>${esc(e.id)} · ${esc(e.fornecedor)}</h1>
      <p><span class="badge st-${stIdx(e.status)}">${esc(e.status)}</span> ${al.join('')}</p>
      <div class="card"><dl class="dados">
        ${dd('Origem', esc(e.origem))}${dd('Nº do pedido', esc(e.pedido))}${dd('Nota fiscal', esc(e.nf))}${dd('Valor da mercadoria', moeda(e.valor_mercadoria))}
        ${dd('Itens', esc(e.itens))}${dd('Volumes', num(e.volumes))}${dd('Peso (kg)', num(e.peso_kg))}${dd('Cubagem (m³)', num(e.cubagem_m3))}
        ${dd('Modalidade', esc(e.modalidade))}${dd('Transportadora', esc(e.transportadora))}${dd('CT-e', esc(e.cte))}${dd('Rastreio', esc(e.rastreio))}
        ${dd('Frete cotado', moeda(e.frete_cotado))}${dd('Frete cobrado', moeda(e.frete_cobrado))}
        ${dd('Data do pedido', fmtData(e.data_pedido))}${dd('Data da coleta', fmtData(e.data_coleta))}
        ${dd('Previsão de entrega', fmtData(e.previsao_entrega))}${dd('Entrega real', fmtData(e.data_entrega))}
        ${dd('Responsável', esc(e.responsavel))}${dd('Observações', esc(e.observacoes))}
      </dl>
      <div class="linha-btn">
        ${e.transportadora || e.rastreio ? `<button class="btn claro peq" data-act="rastrear" data-t="${esc(e.transportadora)}" data-c="${esc(e.rastreio || e.cte)}">Rastrear</button>` : ''}
        ${admin() ? `<button class="btn claro peq" data-act="editar" data-id="${esc(e.id)}">Editar dados</button>` : ''}
      </div></div>

      ${admin() ? `<div class="card"><h2 style="margin-top:0">Atualizar status</h2>
        <form id="fSt"><label>Novo status</label><select id="stN">${S.status.map(s => `<option ${s === e.status ? 'selected' : ''}>${esc(s)}</option>`).join('')}</select>
        <label>Observação (opcional)</label><textarea id="stD" maxlength="500"></textarea>
        <button class="btn verde" type="submit">Salvar status</button></form></div>` : ''}

      <div class="card"><h2 style="margin-top:0">Anexos</h2>${anexosHtml}
        ${admin() ? `<form id="fAx" style="margin-top:12px"><div class="grid2">
          <div><label>Tipo</label><select id="axT">${S.tipos.map(t => `<option>${esc(t)}</option>`).join('')}</select></div>
          <div><label>Arquivo (PDF, XML, JPG, PNG · até ${CONFIG.MAX_MB} MB)</label><input id="axF" type="file" accept=".pdf,.xml,.jpg,.jpeg,.png,image/*" required></div></div>
          <button class="btn verde" type="submit">Anexar</button></form>` : ''}</div>

      <div class="card"><h2 style="margin-top:0">Linha do tempo</h2>
        <ul class="linha-tempo">${ev.map(x => `<li><b>${esc(x.status || '')}</b> ${esc(x.descricao || '')}<small>${fmtDH(x.data_hora)} · ${esc(x.usuario)}</small></li>`).join('')}</ul></div>`;

    const fSt = $('#fSt');
    if (fSt) fSt.onsubmit = async ev2 => {
      ev2.preventDefault(); const b = $('button', fSt); b.disabled = true;
      try { await api('status', { id: e.id, status: $('#stN').value, descricao: $('#stD').value }); await carregar(); aviso('Status atualizado.'); vDetalhe(e.id); }
      catch (er) { b.disabled = false; aviso(er.message, true); }
    };
    const fAx = $('#fAx');
    if (fAx) fAx.onsubmit = async ev2 => {
      ev2.preventDefault(); const b = $('button', fAx); b.disabled = true; b.textContent = 'Enviando…';
      try {
        const arq = await lerArquivo($('#axF').files[0]);
        await api('anexar', { id: e.id, tipo: $('#axT').value, nome: arq.nome, base64: arq.base64 });
        aviso('Arquivo anexado.'); vDetalhe(e.id);
      } catch (er) { b.disabled = false; b.textContent = 'Anexar'; aviso(er.message, true); }
    };
  }

  /* ======================= ARQUIVOS ======================= */
  function lerArquivo(file) {
    return new Promise((res, rej) => {
      if (!file) return rej(new Error('Escolha um arquivo.'));
      const ext = (file.name.split('.').pop() || '').toLowerCase();
      if (['pdf', 'xml', 'jpg', 'jpeg', 'png'].indexOf(ext) < 0) return rej(new Error('Tipo não permitido. Use PDF, XML, JPG ou PNG.'));
      if (/^image\//.test(file.type)) return comprimir(file).then(res, rej);
      if (file.size > CONFIG.MAX_MB * 1048576) return rej(new Error('Arquivo maior que ' + CONFIG.MAX_MB + ' MB.'));
      const fr = new FileReader();
      fr.onload = () => res({ nome: file.name, base64: String(fr.result).split(',')[1] });
      fr.onerror = () => rej(new Error('Falha ao ler o arquivo.'));
      fr.readAsDataURL(file);
    });
  }
  function comprimir(file) {
    return new Promise((res, rej) => {
      const url = URL.createObjectURL(file), img = new Image();
      img.onload = () => {
        URL.revokeObjectURL(url);
        const k = Math.min(1, CONFIG.FOTO_MAX_LADO / Math.max(img.width, img.height));
        const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
        const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height);
        res({ nome: file.name.replace(/\.[^.]+$/, '') + '.jpg', base64: c.toDataURL('image/jpeg', 0.8).split(',')[1] });
      };
      img.onerror = () => rej(new Error('Imagem inválida.'));
      img.src = url;
    });
  }
  async function obterBlob(id) {
    const r = await api('baixar', { arquivo_id: id });
    const bin = atob(r.base64), arr = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    return { blob: new Blob([arr], { type: r.mime }), nome: r.nome };
  }
  async function baixarAnexo(id, nome) {
    const { blob } = await obterBlob(id);
    const url = URL.createObjectURL(blob), a = document.createElement('a');
    a.href = url; a.download = nome; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  }
  async function abrirAnexo(id, nome, mime) {
    const w = window.open('', '_blank');
    try {
      const { blob } = await obterBlob(id);
      const url = URL.createObjectURL(blob);
      if (w && /pdf|image/.test(mime)) { w.location = url; setTimeout(() => URL.revokeObjectURL(url), 120000); }
      else { if (w) w.close(); await baixarAnexo(id, nome); }
    } catch (e) { if (w) w.close(); throw e; }
  }

  /* ======================= FORMULÁRIO ======================= */
  const CAMPOS = [
    ['fornecedor', 'Fornecedor *', 'text'], ['origem', 'Origem (cidade/UF)', 'text'],
    ['pedido', 'Nº do pedido', 'text'], ['nf', 'Nota fiscal', 'text'],
    ['valor_mercadoria', 'Valor da mercadoria (R$)', 'number'], ['itens', 'Itens / descrição', 'text'],
    ['volumes', 'Volumes', 'number'], ['peso_kg', 'Peso (kg)', 'number'], ['cubagem_m3', 'Cubagem (m³)', 'number'],
    ['modalidade', 'Modalidade do frete', 'select'], ['transportadora', 'Transportadora', 'list'],
    ['cte', 'CT-e', 'text'], ['rastreio', 'Código de rastreio', 'text'],
    ['frete_cotado', 'Frete cotado (R$)', 'number'], ['frete_cobrado', 'Frete cobrado (R$)', 'number'],
    ['data_pedido', 'Data do pedido', 'date'], ['data_coleta', 'Data da coleta', 'date'],
    ['previsao_entrega', 'Previsão de entrega', 'date'], ['data_entrega', 'Data real de entrega', 'date'],
    ['responsavel', 'Responsável', 'text'], ['observacoes', 'Observações', 'textarea']
  ];

  function vForm(id) {
    if (!admin()) return go('lista');
    const e = id ? S.embarques.find(x => String(x.id) === String(id)) || {} : { data_pedido: hojeISO() };
    const campo = ([k, rot, tipo]) => {
      const v = e[k] == null ? '' : e[k];
      let inp;
      if (tipo === 'select') inp = `<select name="${k}"><option value="">—</option><option ${v === 'CIF' ? 'selected' : ''}>CIF</option><option ${v === 'FOB' ? 'selected' : ''}>FOB</option></select>`;
      else if (tipo === 'textarea') inp = `<textarea name="${k}" maxlength="2000">${esc(v)}</textarea>`;
      else if (tipo === 'list') inp = `<input name="${k}" list="dlT" value="${esc(v)}" maxlength="120"><datalist id="dlT">${S.transp.map(t => `<option value="${esc(t.nome)}">`).join('')}</datalist>`;
      else if (tipo === 'number') inp = `<input name="${k}" type="number" step="any" min="0" value="${esc(v)}">`;
      else inp = `<input name="${k}" type="${tipo}" value="${esc(v)}" maxlength="300" ${k === 'fornecedor' ? 'required' : ''}>`;
      return `<div><label>${rot}</label>${inp}</div>`;
    };
    app().innerHTML = `<p><button class="btn claro peq" data-act="${id ? 'abrir' : 'go'}" data-id="${esc(id || '')}" data-v="lista">← Voltar</button></p>
      <h1>${id ? 'Editar ' + esc(id) : 'Novo embarque'}</h1>
      <form id="fEmb" class="card"><div class="grid2">${CAMPOS.map(campo).join('')}</div>
        <div class="linha-btn"><button class="btn verde" type="submit">Salvar</button></div></form>`;
    $('#fEmb').onsubmit = async ev => {
      ev.preventDefault(); const b = $('button[type=submit]', ev.target); b.disabled = true;
      const emb = { id: id || '' };
      new FormData(ev.target).forEach((v, k) => { emb[k] = v; });
      try {
        const r = await api('salvar', { emb }); await carregar();
        aviso(id ? 'Embarque atualizado.' : 'Embarque criado: ' + r.embarque.id); go('detalhe', r.embarque.id);
      } catch (er) { b.disabled = false; aviso(er.message, true); }
    };
  }

  /* ======================= RELATÓRIOS ======================= */
  function vRelatorio() {
    const g = {};
    S.embarques.forEach(e => {
      const n = e.transportadora || '(sem transportadora)';
      const x = g[n] = g[n] || { n, total: 0, ent: 0, noPrazo: 0, comPrev: 0, frete: 0, kg: 0, oc: 0 };
      x.total++;
      if (e.status === ST.OCORRENCIA) x.oc++;
      if (e.status === ST.ENTREGUE) {
        x.ent++;
        if (e.previsao_entrega && e.data_entrega) { x.comPrev++; if (e.data_entrega <= e.previsao_entrega) x.noPrazo++; }
      }
      if (frete(e) > 0 && Number(e.peso_kg) > 0) { x.frete += frete(e); x.kg += Number(e.peso_kg); }
    });
    const linhas = Object.keys(g).map(k => g[k]).sort((a, b) => b.total - a.total);
    app().innerHTML = `<h1>Relatórios</h1>
      <h2>Desempenho por transportadora</h2>
      <div class="rolavel"><table class="tab"><thead><tr><th>Transportadora</th><th>Embarques</th><th>Entregues</th><th>No prazo</th><th>Custo por kg</th><th>Ocorrências</th></tr></thead><tbody>
      ${linhas.length ? linhas.map(x => `<tr><td>${esc(x.n)}</td><td>${x.total}</td><td>${x.ent}</td>
        <td>${x.comPrev ? Math.round(x.noPrazo / x.comPrev * 100) + '%' : '—'}</td>
        <td>${x.kg ? moeda(x.frete / x.kg) : '—'}</td><td>${x.oc}</td></tr>`).join('') : '<tr><td colspan="6" class="vazio">Sem dados ainda.</td></tr>'}
      </tbody></table></div>
      <p class="emb-meta" style="margin-top:8px">“No prazo” considera só embarques entregues com previsão informada. “Custo por kg” usa o frete cobrado (ou cotado) dividido pelo peso.</p>
      <div class="linha-btn"><button class="btn verde" data-act="csv">Exportar tudo para Excel (CSV)</button></div>`;
  }

  function exportarCSV() {
    const cols = ['id', 'fornecedor', 'origem', 'pedido', 'nf', 'valor_mercadoria', 'itens', 'volumes', 'peso_kg', 'cubagem_m3', 'modalidade', 'transportadora', 'cte', 'rastreio', 'frete_cotado', 'frete_cobrado', 'data_pedido', 'data_coleta', 'previsao_entrega', 'data_entrega', 'status', 'responsavel', 'observacoes'];
    const q = v => '"' + (typeof v === 'number' ? String(v).replace('.', ',') : String(v == null ? '' : v)).replace(/"/g, '""') + '"';
    const txt = '﻿' + [cols.join(';')].concat(S.embarques.map(e => cols.map(c => q(e[c])).join(';'))).join('\r\n');
    const url = URL.createObjectURL(new Blob([txt], { type: 'text/csv;charset=utf-8' })), a = document.createElement('a');
    a.href = url; a.download = 'fretes-maxlimpo-' + hojeISO() + '.csv'; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  }

  /* ======================= USUÁRIOS (admin) ======================= */
  async function vUsuarios() {
    if (!admin()) return go('painel');
    app().innerHTML = '<p class="carregando">Carregando…</p>';
    let r;
    try { r = await api('usuarios'); } catch (e) { aviso(e.message, true); return go('painel'); }
    app().innerHTML = `<h1>Usuários</h1>
      <div class="rolavel"><table class="tab"><thead><tr><th>Login</th><th>Nome</th><th>Perfil</th><th>Situação</th><th></th></tr></thead><tbody>
      ${r.usuarios.map(u => `<tr><td>${esc(u.login)}</td><td>${esc(u.nome)}</td><td>${esc(u.perfil)}</td>
        <td>${u.ativo === 'SIM' ? 'Ativo' : 'Inativo'}${u.trocar_senha === 'SIM' ? ' · trocar senha' : ''}</td>
        <td class="linha-btn">
          <button class="btn claro peq" data-act="u-perfil" data-l="${esc(u.login)}" data-n="${esc(u.nome)}" data-p="${esc(u.perfil)}" data-a="${esc(u.ativo)}">${u.perfil === 'admin' ? 'Tornar consulta' : 'Tornar admin'}</button>
          <button class="btn claro peq" data-act="u-ativo" data-l="${esc(u.login)}" data-n="${esc(u.nome)}" data-p="${esc(u.perfil)}" data-a="${esc(u.ativo)}">${u.ativo === 'SIM' ? 'Desativar' : 'Reativar'}</button>
          <button class="btn claro peq" data-act="u-senha" data-l="${esc(u.login)}">Redefinir senha</button></td></tr>`).join('')}
      </tbody></table></div>
      <h2>Novo usuário</h2>
      <form id="fUsr" class="card" style="max-width:520px">
        <label>Login (sem espaços)</label><input id="ul" required pattern="[a-zA-Z0-9._-]{3,30}" autocapitalize="none">
        <label>Nome</label><input id="un" required maxlength="80">
        <label>Perfil</label><select id="up"><option value="consulta">consulta (só visualiza)</option><option value="admin">admin (edita tudo)</option></select>
        <label>Senha provisória (mín. 6; será trocada no 1º acesso)</label><input id="us" type="text" required minlength="6" autocomplete="off">
        <button class="btn verde" type="submit">Criar usuário</button></form>`;
    $('#fUsr').onsubmit = async ev => {
      ev.preventDefault();
      try {
        await api('salvarUsuario', { login: $('#ul').value, nome: $('#un').value, perfil: $('#up').value, senha: $('#us').value, ativo: 'SIM' });
        aviso('Usuário criado.'); vUsuarios();
      } catch (er) { aviso(er.message, true); }
    };
  }

  /* ======================= EVENTOS (delegação) ======================= */
  document.addEventListener('click', async ev => {
    const el = ev.target.closest('[data-act]'); if (!el) return;
    const d = el.dataset;
    try {
      switch (d.act) {
        case 'sair': return sair(false);
        case 'go': return go(d.v);
        case 'kpi': S.filtro = { q: '', status: '', transp: '', de: '', ate: '', especial: d.k }; return go('lista');
        case 'limpa-esp': S.filtro.especial = ''; return go('lista');
        case 'abrir': return d.id ? go('detalhe', d.id) : go('lista');
        case 'novo': return go('form');
        case 'editar': return go('form', d.id);
        case 'csv': return exportarCSV();
        case 'rastrear': {
          const cod = d.c || '';
          if (cod && navigator.clipboard) { try { await navigator.clipboard.writeText(cod); aviso('Código copiado: ' + cod); } catch (e) { /* ignora */ } }
          const t = S.transp.find(x => x.nome === d.t);
          const url = t && t.site_rastreio ? t.site_rastreio : 'https://www.google.com/search?q=' + encodeURIComponent('rastrear ' + (d.t || '') + ' ' + cod);
          return void window.open(url, '_blank', 'noopener');
        }
        case 'abrir-anexo': return await abrirAnexo(d.id, d.nome, d.mime);
        case 'baixar-anexo': return await baixarAnexo(d.id, d.nome);
        case 'del-anexo':
          if (!confirm('Remover este anexo?')) return;
          await api('removerAnexo', { arquivo_id: d.id }); aviso('Anexo removido.'); return go('detalhe', d.emb);
        case 'u-perfil':
          await api('salvarUsuario', { login: d.l, nome: d.n, perfil: d.p === 'admin' ? 'consulta' : 'admin', ativo: d.a }); return vUsuarios();
        case 'u-ativo':
          await api('salvarUsuario', { login: d.l, nome: d.n, perfil: d.p, ativo: d.a === 'SIM' ? 'NAO' : 'SIM' }); return vUsuarios();
        case 'u-senha': {
          const nova = prompt('Nova senha provisória para ' + d.l + ' (mín. 6 caracteres):');
          if (!nova) return;
          await api('redefinirSenha', { login: d.l, nova }); return void aviso('Senha redefinida. O usuário deverá trocá-la no próximo acesso.');
        }
      }
    } catch (e) { aviso(e.message, true); }
  });
  document.addEventListener('keydown', ev => {
    if ((ev.key === 'Enter' || ev.key === ' ') && ev.target.matches && ev.target.matches('.emb')) { ev.preventDefault(); ev.target.click(); }
  });

  /* ======================= INÍCIO ======================= */
  (async function boot() {
    S.token = ler('mx_tok');
    if (!S.token) return telaLogin();
    try {
      const r = await api('me');
      S.user = r.usuario; S.status = r.status; S.tipos = r.tipos;
      iniciarApp();
    } catch (e) { S.token = null; guardar('mx_tok', null); telaLogin(); }
  })();
})();
