/* MAXLIMPO · Assinatura mensal · FORMULÁRIO PÚBLICO
 * Página estática (GitHub Pages). Nenhum dado de cliente fica no repositório:
 * a inscrição é enviada ao Apps Script, que grava na planilha. */
(function () {
  'use strict';

  /* ======================= CONFIGURAÇÃO ======================= */
  const CONFIG = {
    API_URL: 'https://script.google.com/macros/s/AKfycbxso9J2Als7wP1N-1y4Qg-l_bFR5tOfsPNEOnfCbF8kAP6WRG-XEh38ntdE0we1pRFP/exec' // termina em /exec
  };

  const S = { produtos: [], cfg: {}, qtd: {}, cat: '__todos', q: '', cats: [] };
  const $ = (s, r) => (r || document).querySelector(s);
  const app = () => $('#app');
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const brl = n => Number(n || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  const round2 = n => Math.round(Number(n) * 100) / 100;
  const semAcento = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

  let tAviso;
  function aviso(msg, erro) {
    const el = $('#aviso'); el.textContent = msg; el.className = 'on' + (erro ? ' erro' : '');
    clearTimeout(tAviso); tAviso = setTimeout(() => { el.className = ''; }, erro ? 5000 : 2600);
  }

  async function api(action, dados) {
    if (/COLE_AQUI/.test(CONFIG.API_URL)) throw new Error('Formulário ainda não configurado (API_URL).');
    let r;
    try { r = await fetch(CONFIG.API_URL, { method: 'POST', body: JSON.stringify(Object.assign({ action }, dados || {})) }); }
    catch (e) { throw new Error('Sem conexão com o servidor. Tente novamente.'); }
    let j;
    try { j = await r.json(); } catch (e) { throw new Error('Resposta inválida do servidor.'); }
    if (!j.ok) throw new Error(j.erro || 'Erro desconhecido.');
    return j;
  }

  /* ======================= PREÇOS ======================= */
  const pct = () => Number(String(S.cfg.desconto_pct || 0).replace(',', '.')) || 0;
  const minimo = () => Number(String(S.cfg.valor_minimo || 0).replace(',', '.')) || 0;
  const meses = () => Number(S.cfg.fidelidade_meses) || 0;
  const chaveB = b => String(b || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
  const taxaPara = bairro => {
    const k = chaveB(bairro);
    for (const l of String(S.cfg.taxas_bairro || '').split(/\r?\n/)) {
      const i = l.lastIndexOf('='); if (i < 1) continue;
      if (chaveB(l.slice(0, i)) === k) { const v = Number(l.slice(i + 1).replace(/[^\d,.-]/g, '').replace(',', '.')); if (!isNaN(v)) return v; }
    }
    return Number(String(S.cfg.taxa_entrega || 0).replace(',', '.')) || 0;
  };
  const taxa = () => { const b = document.getElementById('bairro'); return taxaPara(b ? b.value : ''); };
  const itensEscolhidos = () => S.produtos.filter(p => S.qtd[p.cod] > 0);
  const totais = () => {
    let bruto = 0, total = 0, n = 0;
    itensEscolhidos().forEach(p => { bruto += p.preco * S.qtd[p.cod]; n += S.qtd[p.cod]; });
    const f = round2(bruto) >= minimo() ? 1 - pct() / 100 : 1;
    itensEscolhidos().forEach(p => { total += round2(p.preco * f) * S.qtd[p.cod]; });
    return { bruto: round2(bruto), total: round2(total), n };
  };

  /* ======================= PIX (BR Code estático) ======================= */
  function tlv(id, v) { v = String(v); return id + ('0' + v.length).slice(-2) + v; }
  function crc16(s) {
    let c = 0xFFFF;
    for (let i = 0; i < s.length; i++) {
      c ^= s.charCodeAt(i) << 8;
      for (let k = 0; k < 8; k++) c = (c & 0x8000) ? ((c << 1) ^ 0x1021) & 0xFFFF : (c << 1) & 0xFFFF;
    }
    return ('0000' + c.toString(16).toUpperCase()).slice(-4);
  }
  function pixCopiaCola(chave, nome, cidade, valor) {
    const limpa = t => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9 ]/g, '').toUpperCase();
    let p = tlv('00', '01') + tlv('01', '12') +
      tlv('26', tlv('00', 'br.gov.bcb.pix') + tlv('01', chave)) +
      tlv('52', '0000') + tlv('53', '986') + (valor > 0 ? tlv('54', Number(valor).toFixed(2)) : '') +
      tlv('58', 'BR') + tlv('59', limpa(nome).slice(0, 25) || 'MAXLIMPO') + tlv('60', limpa(cidade).slice(0, 15) || 'CACERES') +
      tlv('62', tlv('05', '***')) + '6304';
    return p + crc16(p);
  }
  const fmtChave = c => /^\d{14}$/.test(c) ? c.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5') : c;

  /* ======================= TELA PRINCIPAL ======================= */
  function categorias() {
    const set = {};
    S.produtos.forEach(p => { set[p.categoria] = 1; });
    return Object.keys(set).sort((a, b) => a.localeCompare(b, 'pt-BR'));
  }

  function tela() {
    S.cats = categorias();
    const dias = Array.from({ length: 31 }, (_, i) => `<option value="${i + 1}">${i + 1}</option>`).join('');
    app().innerHTML = `
      <section class="hero">
        <img src="logo-recortado.webp" alt="MAXLIMPO">
        <h1>Assinatura mensal de produtos de limpeza</h1>
        <p>Escolha seus produtos, o dia do mês e receba em casa. A gente confirma com você pelo WhatsApp antes de cada entrega.</p>
        <ul>
          <li><b>${esc(S.cfg.desconto_pct)}% de desconto em todos os produtos</b>, para assinaturas a partir de ${brl(minimo())} por mês, com fidelidade de ${meses()} meses</li>
          <li>Durante o mês você pode acrescentar produtos; o pedido não fica abaixo de ${brl(minimo())}</li>
          <li>Entrega somente em <b>${esc(S.cfg.cidade_atendida)}-${esc(S.cfg.uf)}</b>, feita por parceiro da MAXLIMPO</li>
          <li>Pagamento por <b>Pix</b>, sem cartão e sem taxa de adesão</li>
        </ul>
      </section>
      <p style="text-align:center;margin-bottom:6px"><a href="cliente.html">Já é assinante? Veja seus pedidos</a></p>

      <form id="fAss" novalidate>
        <h2 class="passo"><span>1</span>Escolha os produtos</h2>
        <input id="busca" type="search" placeholder="Buscar produto (ex.: amaciante, vassoura, papel)…" autocomplete="off">
        <div class="chips-cat" id="chips"></div>
        <div id="lista"></div>

        <h2 class="passo"><span>2</span>Seus dados e endereço de entrega</h2>
        <div class="card">
          <label for="nome">Nome completo</label><input id="nome" autocomplete="name" maxlength="80" required>
          <label for="tel">Telefone / WhatsApp (com DDD)</label><input id="tel" type="tel" inputmode="tel" autocomplete="tel" placeholder="(65) 99999-9999" maxlength="20" required>
          <label for="email">E-mail (para acessar seus pedidos e recuperar a senha)</label><input id="email" type="email" autocomplete="email" autocapitalize="none" maxlength="120" required>
          <div class="grid2">
            <div><label for="rua">Rua / avenida</label><input id="rua" autocomplete="address-line1" maxlength="120" required></div>
            <div><label for="num">Número</label><input id="num" maxlength="15" required></div>
            <div><label for="bairro">Bairro</label><input id="bairro" maxlength="60" required></div>
            <div><label for="comp">Complemento (opcional)</label><input id="comp" maxlength="60"></div>
          </div>
          <label for="ref">Ponto de referência (opcional)</label><input id="ref" maxlength="120">
          <label>Cidade</label><input value="${esc(S.cfg.cidade_atendida)} - ${esc(S.cfg.uf)}" readonly>
          <label for="dia">Dia do mês para receber</label>
          <select id="dia" required><option value="">Escolha o dia</option>${dias}</select>
          <p class="emb-meta" style="margin-top:6px">Nos meses mais curtos, a entrega acontece no último dia do mês (por exemplo, dia 31 em abril vira dia 30).</p>
          <div class="isca" aria-hidden="true"><label>Não preencha<input id="site" tabindex="-1" autocomplete="off"></label></div>
          <label class="chk"><input id="fid" type="checkbox"><span>Concordo com a <b>fidelidade de ${meses()} meses</b> e com o pedido mensal mínimo de ${brl(minimo())}.</span></label>
          <label class="chk"><input id="lgpd" type="checkbox">
            <span>Concordo que a MAXLIMPO use meu nome, telefone, e-mail e endereço apenas para entregar e atender minha assinatura, e entre em contato pelo WhatsApp (LGPD).</span></label>
        </div>

        <div class="barra">
          <div><b id="totTxt">${brl(0)}</b><small id="totSub">Nenhum produto escolhido</small></div>
          <button class="btn verde" type="submit" style="margin:0">Solicitar assinatura</button>
        </div>
      </form>`;

    chips(); pintaLista(); resumoBarra(); $('#bairro').addEventListener('input', resumoBarra);
    $('#busca').oninput = ev => { S.q = ev.target.value; if (S.q) S.cat = '__todos'; chips(); pintaLista(); };
    $('#fAss').onsubmit = enviar;
    $('#tel').oninput = ev => {
      let d = ev.target.value.replace(/\D/g, '').slice(0, 11);
      ev.target.value = d.length > 6 ? `(${d.slice(0, 2)}) ${d.slice(2, d.length > 10 ? 7 : 6)}-${d.slice(d.length > 10 ? 7 : 6)}` : d.length > 2 ? `(${d.slice(0, 2)}) ${d.slice(2)}` : d;
    };
  }

  function chips() {
    const lista = [['__todos', 'Todos', '']].concat(S.cats.map(c => [c, c, '']));
    $('#chips').innerHTML = lista.map(c => `<button type="button" class="${c[2]} ${S.cat === c[0] ? 'on' : ''}" data-c="${esc(c[0])}">${esc(c[1])}</button>`).join('');
    $('#chips').querySelectorAll('button').forEach(b => { b.onclick = () => { S.cat = b.dataset.c; chips(); pintaLista(); }; });
  }

  function visiveis() {
    const q = semAcento(S.q).trim();
    return S.produtos.filter(p => {
      if (S.cat !== '__todos' && p.categoria !== S.cat) return false;
      if (q && semAcento(p.nome + ' ' + p.volume + ' ' + p.categoria).indexOf(q) < 0) return false;
      return true;
    });
  }

  function linhaProd(p) {
    const q = S.qtd[p.cod] || 0;
    return `<div class="prod ${q ? 'sel' : ''}" data-cod="${esc(p.cod)}">
      <div class="nm"><b>${esc(p.nome)}${p.volume ? ' ' + esc(p.volume) : ''}</b><small>${esc(p.categoria)}</small></div>
      <div class="preco"><b>${brl(p.preco)}</b></div>
      <div class="qtd"><button type="button" data-d="-1" aria-label="Diminuir" ${q ? '' : 'disabled'}>−</button><output>${q}</output><button type="button" data-d="1" aria-label="Aumentar">+</button></div>
    </div>`;
  }

  function pintaLista() {
    const l = visiveis();
    const box = $('#lista');
    box.innerHTML = l.length ? l.map(linhaProd).join('') : '<p class="vazio">Nenhum produto encontrado.</p>';
    box.onclick = ev => {
      const b = ev.target.closest('button[data-d]'); if (!b) return;
      const row = b.closest('.prod'), cod = row.dataset.cod;
      const q = Math.max(0, Math.min(20, (S.qtd[cod] || 0) + Number(b.dataset.d)));
      if (q) S.qtd[cod] = q; else delete S.qtd[cod];
      const p = S.produtos.find(x => x.cod === cod);
      row.outerHTML = linhaProd(p);
      resumoBarra();
    };
  }

  function resumoBarra() {
    const t = totais();
    $('#totTxt').textContent = brl(t.total) + ' por mês';
    $('#totSub').textContent = t.n ? t.n + (t.n === 1 ? ' item' : ' itens') + (t.bruto < minimo() ? ' · faltam ' + brl(minimo() - t.bruto) + ' para o mínimo' : t.bruto > t.total ? ' · você economiza ' + brl(t.bruto - t.total) : '') : 'Nenhum produto escolhido';
    const tx = taxa(); if (t.n) $('#totSub').textContent += tx > 0 ? ' · + entrega ' + brl(tx) + ' (bairro informado)' : ' · entrega: informe o bairro';
  }

  /* ======================= ENVIO ======================= */
  async function enviar(ev) {
    ev.preventDefault();
    const itens = itensEscolhidos().map(p => ({ cod: p.cod, qtd: S.qtd[p.cod] }));
    const v = id => $(id).value.trim();
    const falta = !itens.length ? 'Escolha pelo menos um produto.' :
      !v('#nome') || v('#nome').indexOf(' ') < 0 ? 'Informe seu nome completo.' :
      v('#tel').replace(/\D/g, '').length < 10 ? 'Informe o telefone com DDD.' :
      !/^[^\s@]+@[^\s@]+\.[A-Za-z]{2,}$/.test(v('#email')) ? 'Informe um e-mail válido.' :
      (!v('#rua') || !v('#num') || !v('#bairro')) ? 'Informe rua, número e bairro.' :
      !v('#dia') ? 'Escolha o dia do mês para receber.' :
      !$('#fid').checked ? 'Marque a concordância com a fidelidade para continuar.' :
      !$('#lgpd').checked ? 'Marque a concordância com o uso dos dados para continuar.' : '';
    if (falta) return aviso(falta, true);
    if (totais().bruto < minimo()) return aviso('O pedido mínimo da assinatura é ' + brl(minimo()) + ' em produtos.', true);

    const b = $('button[type=submit]'); b.disabled = true; b.textContent = 'Enviando…';
    try {
      const r = await api('inscrever', {
        nome: v('#nome'), telefone: v('#tel'), email: v('#email'), endereco: v('#rua'), numero: v('#num'), bairro: v('#bairro'),
        complemento: v('#comp'), referencia: v('#ref'), dia_envio: Number(v('#dia')), itens: itens,
        aceite: true, aceite_fidelidade: $('#fid').checked, site: v('#site')
      });
      sucesso(r);
    } catch (e) { b.disabled = false; b.textContent = 'Solicitar assinatura'; aviso(e.message, true); }
  }

  function sucesso(r) {
    window.scrollTo(0, 0);
    const c = S.cfg, tx = Number(r.taxa_entrega) || 0;
    const zap = 'https://wa.me/' + String(c.whatsapp_loja || '').replace(/\D/g, '') + '?text=' + encodeURIComponent('Olá! Enviei a solicitação de assinatura mensal pelo site (protocolo ' + r.protocolo + ').');
    app().innerHTML = `
      <section class="hero"><img src="logo-recortado.webp" alt="MAXLIMPO">
        <h1>Solicitação recebida!</h1>
        <p>Protocolo <b>${esc(r.protocolo)}</b>.</p></section>
      <div class="card">
        <div class="aviso-caixa">Sua assinatura ainda <b>não está confirmada</b>. Ela será avaliada pela MAXLIMPO por questões de <b>logística e programação de estoque</b>. Você receberá a resposta pelo WhatsApp. Não faça nenhum pagamento antes da aprovação.</div>
        <h2>Resumo da solicitação</h2>
        <table class="resumo"><tbody>
          ${(r.linhas || []).map(l => `<tr><td>${l.qtd}x ${esc(l.nome)}${l.volume ? ' ' + esc(l.volume) : ''}</td><td>${brl(l.subtotal)}</td></tr>`).join('')}
          ${r.desconto > 0 ? `<tr><td>Desconto de assinante já incluído</td><td>${brl(r.desconto)}</td></tr>` : ''}
          <tr><td>Produtos por mês</td><td>${brl(r.total)}</td></tr>
          <tr><td>Taxa de entrega</td><td>${tx > 0 ? brl(tx) : 'a confirmar'}</td></tr>
          <tr class="tot"><td>Total previsto por mês</td><td>${brl(r.total + tx)}</td></tr>
        </tbody></table>
        <p class="emb-meta">Dia escolhido para a entrega: <b>${esc(r.dia_envio)}</b> (nos meses curtos, no último dia).${meses() ? ' Fidelidade de ' + meses() + ' meses, a contar da aprovação.' : ''}</p>
        <div class="linha-btn" style="margin-top:14px"><a class="btn verde" style="text-decoration:none;margin:0" href="${zap}" target="_blank" rel="noopener">Falar com a MAXLIMPO</a>
        <a class="btn claro" style="text-decoration:none;margin:0" href="index.html">Voltar ao site</a></div>
      </div>`;
  }

  /* ======================= INÍCIO ======================= */
  (async function boot() {
    try {
      const r = await api('catalogo');
      S.cfg = r.config; S.produtos = r.produtos;
      tela();
    } catch (e) {
      app().innerHTML = `<div class="card login"><img src="logo-recortado.webp" alt="MAXLIMPO"><h1 style="text-align:center">Assinatura mensal</h1>
        <p class="vazio">${esc(e.message)}</p><p style="text-align:center"><a href="index.html" style="color:var(--suave)">← Voltar ao site</a></p></div>`;
    }
  })();
})();
