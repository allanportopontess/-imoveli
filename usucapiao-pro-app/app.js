/*
 * Usucapião Pro App — telas, eventos e armazenamento (localStorage).
 * As regras de negócio estão em rules.js.
 */
(function () {
  'use strict';

  const R = window.Rules;

  // ====== CONFIGURAÇÕES DO PRODUTO (ajuste aqui) ======
  const CHAVE = 'usucapiao-pro-v1';
  // Pro de demonstração só funciona no seu computador (arquivo aberto ou localhost). Publicado, fica bloqueado.
  const DEMO_PRO = location.protocol === 'file:' || ['localhost', '127.0.0.1'].includes(location.hostname);
  const KIT_URL = 'https://pay.hotmart.com/C106999952U?bid=1786569349290';  // link do checkout Hotmart do Kit (R$ 47)
  const LIMITE_GRATIS_CASOS = 1;
  const TIPOS_CASO = ['Usucapião especial urbana (até 250 m²)', 'Usucapião extraordinária', 'Usucapião ordinária', 'Usucapião extrajudicial (cartório)'];

  // ====== ESTADO ======
  const PADRAO = { plano: 'gratis', casos: [], simulacoes: [], config: null };
  let estado = carregar();
  let calcAtual = null;      // { entrada, res } do último cálculo feito na tela
  let calcForm = { profissao: 'arquiteto', servico: 'usucapiao', area: '', complexidade: 'media', urgencia: 'normal', km: '', docsInclusos: true, revisoes: '0' };

  function carregar() {
    try {
      return Object.assign({}, PADRAO, JSON.parse(localStorage.getItem(CHAVE)) || {});
    } catch (e) {
      return Object.assign({}, PADRAO);
    }
  }
  function salvar() {
    localStorage.setItem(CHAVE, JSON.stringify(estado));
  }
  // Com o Supabase configurado, o Pro vem da assinatura; sem ele, só da demonstração local.
  const Conta = window.Conta;
  const isPro = () => Conta.ativo ? Conta.pro() : DEMO_PRO && estado.plano === 'pro';
  const id = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const base = () => R.mesclarBase(estado.config);
  const brl = (v) => 'R$ ' + Number(v).toLocaleString('pt-BR', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
  const data = (iso) => new Date(iso).toLocaleDateString('pt-BR');
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }
  function toast(msg) {
    const t = document.getElementById('toast');
    t.textContent = msg; t.hidden = false;
    clearTimeout(toast._t); toast._t = setTimeout(() => { t.hidden = true; }, 2200);
  }
  function copiar(texto) {
    const ok = () => toast('Copiado! Cole no WhatsApp.');
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(texto).then(ok, () => fallbackCopia(texto, ok));
    } else {
      fallbackCopia(texto, ok);
    }
  }
  function fallbackCopia(texto, ok) {
    const ta = document.createElement('textarea');
    ta.value = texto; document.body.appendChild(ta); ta.select();
    try { document.execCommand('copy'); ok(); } catch (e) { toast('Não consegui copiar. Selecione o texto manualmente.'); }
    ta.remove();
  }
  function baixar(nome, conteudo, tipo) {
    const blob = new Blob([conteudo], { type: tipo });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = nome; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  const trava = (texto) => `
    <div class="trava">
      <strong>Recurso do plano Pro</strong>
      <p class="muted">${texto}</p>
      <div class="acoes"><a class="btn primario" href="#planos">Ver planos</a></div>
    </div>`;

  // ====== TELAS ======
  const telas = {
    inicio() {
      const recentes = estado.casos.slice(-3).reverse();
      return `
        <h1>Olá! 👋</h1>
        <p class="muted">Organize o processo e proponha seus honorários em minutos.</p>
        <div class="grid-2" style="margin-top:14px">
          <a class="atalho" href="#casos"><strong>Checklist</strong><span>Verifique o que falta no processo de usucapião</span></a>
          <a class="atalho" href="#calculadora"><strong>Calculadora</strong><span>Faixa mínima, sugerida e premium</span></a>
        </div>
        <h2>Casos recentes</h2>
        ${recentes.length ? recentes.map(cardCaso).join('') : '<p class="muted">Nenhum caso ainda. Crie o primeiro em “Casos”.</p>'}
        <div class="card destaque">
          <strong>Kit Usucapião Pro</strong>
          <p class="muted">Modelos e passo a passo para o processo completo.</p>
          <div class="acoes"><a class="btn primario" href="${esc(KIT_URL)}" target="_blank" rel="noopener">Conhecer o kit — R$ 47</a></div>
        </div>
        <p class="aviso">Ferramenta de apoio. A validação técnica e jurídica é de responsabilidade do profissional habilitado.</p>`;
    },

    casos() {
      const bloqueado = !isPro() && estado.casos.length >= LIMITE_GRATIS_CASOS;
      return `
        <h1>Casos</h1>
        <p class="muted">Um caso por cliente. ${isPro() ? 'Casos ilimitados.' : `Plano Grátis: ${LIMITE_GRATIS_CASOS} caso.`}</p>
        <div class="card">
          ${bloqueado ? trava('No plano Grátis você tem 1 caso. Assine o Pro para casos ilimitados.') : `
          <form id="form-caso">
            <label for="caso-nome">Nome do cliente</label>
            <input id="caso-nome" required maxlength="120" placeholder="Ex.: Maria Silva">
            <label for="caso-tipo">Tipo de usucapião</label>
            <select id="caso-tipo">${TIPOS_CASO.map((t) => `<option>${esc(t)}</option>`).join('')}</select>
            <div class="acoes"><button class="btn primario" type="submit">Criar caso</button></div>
          </form>`}
        </div>
        <h2>Seus casos</h2>
        ${estado.casos.length ? estado.casos.slice().reverse().map(cardCaso).join('') : '<p class="muted">Nenhum caso cadastrado.</p>'}`;
    },

    caso(casoId) {
      const c = estado.casos.find((x) => x.id === casoId);
      if (!c) return '<p>Caso não encontrado.</p><a href="#casos">Voltar</a>';
      const r = R.resumoChecklist(c.classificacao || {}, c.marcacoes || {});
      const itens = R.CHECKLIST.map((item) => {
        const auto = (c.classificacao || {})[item.id];
        const manual = (c.marcacoes || {})[item.id];
        const st = R.statusEfetivo(item.id, c.classificacao, c.marcacoes);
        const cls = st.replace(' ', '-');
        return `
          <div class="item">
            <div class="item-topo">
              <span class="item-nome">${esc(item.nome)}</span>
              <span class="tag ${cls}">${esc(st)}</span>
            </div>
            ${auto && auto.trecho && !manual ? `<p class="trecho">“${esc(auto.trecho)}”</p>` : ''}
            <label class="muted" for="st-${item.id}">Marcação manual</label>
            <select id="st-${item.id}" data-campo="status" data-item="${item.id}" data-caso="${c.id}">
              <option value="">Automático</option>
              ${['presente', 'a conferir', 'ausente'].map((s) => `<option value="${s}" ${manual && manual.status === s ? 'selected' : ''}>${s}</option>`).join('')}
            </select>
            <textarea placeholder="Observação (ex.: falta assinatura da cônjuge)" data-campo="obs" data-item="${item.id}" data-caso="${c.id}">${esc(manual && manual.obs)}</textarea>
          </div>`;
      }).join('');

      return `
        <a href="#casos" class="muted no-print">← Casos</a>
        <h1 style="margin-top:8px">${esc(c.nome)}</h1>
        <p class="muted">${esc(c.tipo)}</p>
        <div class="card destaque">
          <strong>Prontidão do processo: ${r.percentual}%</strong>
          <div class="barra"><div style="width:${r.percentual}%"></div></div>
          <p class="muted">${r.presentes} presentes · ${r.aConferir} a conferir · ${r.ausentes} ausentes</p>
        </div>

        <h2>Ler documento (Pro)</h2>
        ${isPro() ? `
          <p class="muted">Envie um PDF ou foto (escritura, matrícula, memorial, certidões), ou cole o texto. O arquivo é lido no seu aparelho.</p>
          <label for="arquivo-doc">PDF, foto ou texto</label>
          <input id="arquivo-doc" type="file" accept="application/pdf,image/*,.txt" data-caso="${c.id}">
          <p id="status-leitura" class="muted" role="status"></p>
          <textarea id="texto-doc" placeholder="Cole o texto do documento aqui…">${esc(c.texto || '')}</textarea>
          <div class="acoes"><button class="btn primario" data-action="classificar" data-caso="${c.id}">Classificar documento</button></div>
        ` : trava('A leitura automática do documento é do plano Pro. Você pode marcar os itens manualmente abaixo.')}

        <h2>Checklist</h2>
        <div class="card">${itens}</div>

        <div class="acoes no-print">
          ${isPro() ? `<button class="btn primario" data-action="imprimir">Gerar relatório em PDF</button>` : `<span class="muted">Relatório PDF: plano Pro</span>`}
          <button class="btn perigo" data-action="excluir-caso" data-caso="${c.id}">Excluir caso</button>
        </div>
        <p class="aviso">Ferramenta de apoio. A validação técnica e jurídica é de responsabilidade do profissional habilitado.</p>

        <div class="relatorio">${relatorioCaso(c, r)}</div>`;
    },

    calculadora() {
      const f = calcForm;
      const opts = (obj, sel) => Object.keys(obj).map((k) => `<option value="${k}" ${k === sel ? 'selected' : ''}>${esc(obj[k].nome)}</option>`).join('');
      const B = base();
      return `
        <h1>Calculadora de honorários</h1>
        <p class="muted">Preencha os dados do imóvel e do serviço.</p>
        <form id="form-calc" class="card">
          <label for="c-prof">Profissão</label>
          <select id="c-prof" name="profissao">${opts(B.profissoes, f.profissao)}</select>
          <label for="c-serv">Serviço</label>
          <select id="c-serv" name="servico">${opts(B.servicos, f.servico)}</select>
          <div class="grid-2">
            <div><label for="c-area">Área (m²)</label><input id="c-area" name="area" type="number" min="0" inputmode="decimal" required value="${esc(f.area)}"></div>
            <div><label for="c-km">Deslocamento (km, um sentido)</label><input id="c-km" name="km" type="number" min="0" inputmode="numeric" value="${esc(f.km)}"></div>
          </div>
          <div class="grid-2">
            <div><label for="c-comp">Complexidade</label><select id="c-comp" name="complexidade">${opts(B.complexidade, f.complexidade)}</select></div>
            <div><label for="c-urg">Urgência</label><select id="c-urg" name="urgencia">${opts(B.urgencia, f.urgencia)}</select></div>
          </div>
          <div class="grid-2">
            <div><label for="c-rev">Revisões previstas</label><input id="c-rev" name="revisoes" type="number" min="0" inputmode="numeric" value="${esc(f.revisoes)}"></div>
            <div style="display:flex;align-items:flex-end"><label class="check"><input type="checkbox" name="docsInclusos" ${f.docsInclusos ? 'checked' : ''}> Cliente já reuniu os documentos</label></div>
          </div>
          <div class="acoes"><button class="btn primario largo" type="submit">Calcular</button></div>
        </form>
        <div id="resultado">${calcAtual ? resultadoCalc(calcAtual) : ''}</div>`;
    },

    simulacoes() {
      if (!isPro()) return '<h1>Simulações salvas</h1>' + trava('Salvar simulações e propostas é do plano Pro.');
      return `
        <h1>Simulações salvas</h1>
        ${estado.simulacoes.length ? estado.simulacoes.slice().reverse().map((s) => `
          <div class="card">
            <strong>${esc(s.cliente || 'Sem nome')}</strong>
            <p class="muted">${esc(s.servico)} · ${data(s.criadoEm)}</p>
            <p>Sugerida: <b>${brl(s.res.sugerida)}</b> <span class="muted">(${brl(s.res.minimo)} – ${brl(s.res.premium)})</span></p>
            <div class="acoes">
              <button class="btn pequeno primario" data-action="sim-copiar" data-id="${s.id}">Copiar proposta</button>
              <button class="btn pequeno perigo" data-action="sim-excluir" data-id="${s.id}">Excluir</button>
            </div>
          </div>`).join('') : '<p class="muted">Nenhuma simulação salva ainda.</p>'}`;
    },

    config() {
      const B = base();
      const linhas = Object.keys(B.servicos).map((k) => `
        <div class="grid-2">
          <div><label for="s-${k}-base">${esc(B.servicos[k].nome)}: base (R$)</label><input id="s-${k}-base" type="number" step="1" min="0" value="${B.servicos[k].base}"></div>
          <div><label for="s-${k}-m2">R$ por m²</label><input id="s-${k}-m2" type="number" step="0.1" min="0" value="${B.servicos[k].porM2}"></div>
        </div>`).join('');
      return `
        <h1>Ajustes</h1>
        <div class="card">
          <h2 style="margin-top:0">Valores-base</h2>
          <p class="muted">Ponto de partida, não tabela oficial. Ajuste conforme o mercado da sua cidade. Os valores são salvos neste aparelho.</p>
          ${linhas}
          <div class="grid-2">
            <div><label for="cfg-km">Km inclusos (um sentido)</label><input id="cfg-km" type="number" min="0" value="${B.kmIncluso}"></div>
            <div><label for="cfg-kmp">R$ por km (ida e volta)</label><input id="cfg-kmp" type="number" step="0.1" min="0" value="${B.precoPorKm}"></div>
            <div><label for="cfg-rev">Revisões incluídas</label><input id="cfg-rev" type="number" min="0" value="${B.revisoesIncluidas}"></div>
            <div><label for="cfg-revv">Valor de cada revisão extra (R$)</label><input id="cfg-revv" type="number" min="0" value="${B.valorRevisaoExtra}"></div>
            <div><label for="cfg-docs">Acréscimo sem documentos (%)</label><input id="cfg-docs" type="number" min="0" value="${Math.round(B.docsIncompletosPct * 100)}"></div>
            <div><label for="cfg-min">Faixa mínima (× sugerida)</label><input id="cfg-min" type="number" step="0.05" min="0.1" value="${B.faixaMinimo}"></div>
            <div><label for="cfg-prem">Faixa premium (× sugerida)</label><input id="cfg-prem" type="number" step="0.05" min="1" value="${B.faixaPremium}"></div>
          </div>
          <div class="acoes">
            <button class="btn primario" data-action="cfg-salvar">Salvar valores</button>
            <button class="btn" data-action="cfg-reset">Restaurar padrão</button>
            <button class="btn" data-action="cfg-csv">Baixar planilha (CSV)</button>
          </div>
        </div>
        <div class="card">
          <h2 style="margin-top:0">Meus dados (LGPD)</h2>
          <p class="muted">Os casos e simulações ficam neste aparelho. Você pode baixar uma cópia ou apagar tudo.</p>
          <div class="acoes">
            <button class="btn" data-action="dados-exportar">Baixar meus dados (JSON)</button>
            <button class="btn perigo" data-action="dados-apagar">Apagar todos os dados</button>
          </div>
        </div>`;
    },

    planos() {
      return `
        <h1>Planos</h1>
        <p class="muted">${Conta.ativo ? 'Assinatura mensal. Cancele quando quiser.' : 'Assinatura Pro em breve.'}</p>
        ${Conta.ativo ? blocoConta() : ''}
        <div class="planos">
          <div class="card plano">
            <h3>Grátis</h3>
            <div class="preco">R$ 0</div>
            <ul class="muted"><li>1 caso</li><li>Checklist manual</li><li>Calculadora com resultado resumido</li></ul>
          </div>
          <div class="card plano destaque">
            <h3>Pro</h3>
            <div class="preco">R$ 29,90 <small>/mês</small></div>
            <ul><li>Casos ilimitados</li><li>Leitura automática de documentos</li><li>Relatório em PDF do que falta</li><li>Proposta completa para WhatsApp</li><li>Simulações salvas</li></ul>
            ${botaoPro()}
          </div>
        </div>
        <div class="card" style="margin-top:12px">
          <strong>Quer começar pelo processo completo?</strong>
          <p class="muted">O Kit Usucapião Pro tem modelos e passo a passo.</p>
          <div class="acoes"><a class="btn" href="${esc(KIT_URL)}" target="_blank" rel="noopener">Kit Usucapião Pro — R$ 47</a></div>
        </div>
        <h2>Perguntas frequentes</h2>
        <details><summary>O app substitui o engenheiro ou o advogado?</summary><p class="muted">Não. Ele organiza o que falta. A responsabilidade técnica e jurídica é do profissional.</p></details>
        <details><summary>Meus dados ficam seguros?</summary><p class="muted">Hoje os dados ficam neste aparelho. Você pode baixar uma cópia ou apagar tudo em Ajustes.</p></details>
        <details><summary>Posso cancelar?</summary><p class="muted">Sim, a qualquer momento, sem multa.</p></details>`;
    }
  };

  function botaoPro() {
    if (!Conta.ativo) {
      return DEMO_PRO
        ? `<button class="btn primario largo" data-action="pro-toggle">${isPro() ? 'Desativar' : 'Ativar'} Pro (demonstração)</button>`
        : '<button class="btn primario largo" disabled>Pro em breve</button>';
    }
    if (!Conta.usuario()) return '<p class="muted">Entre ou crie sua conta acima para assinar.</p>';
    if (Conta.renova()) return '<p><b>Sua assinatura está ativa.</b></p><button class="btn perigo largo" data-action="conta-cancelar">Cancelar assinatura</button>';
    return `${Conta.pro() ? `<p class="muted">Cancelada. Pro liberado até ${data(Conta.pagoAte())}.</p>` : ''}
      <label for="mp-email">E-mail da sua conta Mercado Pago</label>
      <input id="mp-email" type="email" value="${esc(Conta.usuario().email)}">
      <div class="acoes"><button class="btn primario largo" data-action="conta-assinar">Assinar Pro — R$ 29,90/mês</button>
      <button class="btn largo" data-action="conta-sincronizar">Já paguei, atualizar</button></div>`;
  }

  function blocoConta() {
    const u = Conta.usuario();
    if (u) {
      return `<div class="card"><p class="muted">Conectado como ${esc(u.email)}</p>
        <div class="acoes"><button class="btn pequeno" data-action="conta-sair">Sair</button>
        <button class="btn pequeno perigo" data-action="conta-excluir">Excluir minha conta</button></div></div>`;
    }
    return `<form id="form-conta" class="card">
      <label for="conta-email">E-mail</label><input id="conta-email" type="email" required autocomplete="email">
      <label for="conta-senha">Senha (mínimo 6 caracteres)</label><input id="conta-senha" type="password" required minlength="6" autocomplete="current-password">
      <label class="check"><input type="checkbox" id="conta-lgpd"> Autorizo o uso do meu e-mail para acesso e cobrança (LGPD)</label>
      <div class="acoes"><button class="btn primario" type="submit" value="entrar">Entrar</button>
      <button class="btn" type="submit" value="cadastrar">Criar conta</button></div>
    </form>`;
  }

  function cardCaso(c) {
    const r = R.resumoChecklist(c.classificacao || {}, c.marcacoes || {});
    return `
      <a class="card" href="#caso/${c.id}" style="display:block;color:var(--texto)">
        <strong>${esc(c.nome)}</strong>
        <p class="muted">${esc(c.tipo)}</p>
        <div class="barra"><div style="width:${r.percentual}%"></div></div>
        <span class="muted">${r.percentual}% pronto</span>
      </a>`;
  }

  function relatorioCaso(c, r) {
    const linhas = R.CHECKLIST.map((item) => {
      const st = R.statusEfetivo(item.id, c.classificacao, c.marcacoes);
      const obs = (c.marcacoes || {})[item.id] && c.marcacoes[item.id].obs;
      return `<tr><td>${esc(item.nome)}</td><td>${esc(st)}</td><td>${esc(obs || '')}</td></tr>`;
    }).join('');
    return `
      <h1>Relatório do processo</h1>
      <p><b>${esc(c.nome)}</b> — ${esc(c.tipo)}</p>
      <p>Prontidão: <b>${r.percentual}%</b> (${r.presentes} presentes, ${r.aConferir} a conferir, ${r.ausentes} ausentes)</p>
      <table><tr><th>Item</th><th>Status</th><th>Observação</th></tr>${linhas}</table>
      <p class="muted" style="margin-top:16px">Ferramenta de apoio. A validação técnica e jurídica é de responsabilidade do profissional habilitado.</p>`;
  }

  function resultadoCalc(a) {
    const { entrada, res } = a;
    const B = base();
    const servico = B.servicos[entrada.servico].nome;
    const faixas = `
      <div class="faixas">
        <div class="faixa"><small>Mínima</small><b>${brl(res.minimo)}</b></div>
        <div class="faixa sugerida"><small>Sugerida</small><b>${brl(res.sugerida)}</b></div>
        <div class="faixa"><small>Premium</small><b>${brl(res.premium)}</b></div>
      </div>`;
    if (!isPro()) {
      return `<div class="card destaque"><strong>${esc(servico)}</strong>${faixas}
        <p class="muted">Resultado resumido. Veja o detalhamento e a proposta pronta no plano Pro.</p>
        <div class="acoes"><a class="btn primario" href="#planos">Ver plano Pro</a></div></div>`;
    }
    const detalhe = res.detalhes.map((d) => `<tr><td>${esc(d.item)}<br><span class="muted">${esc(d.calculo)}</span></td><td class="num">${brl(d.valor)}</td></tr>`).join('');
    return `
      <div class="card destaque">
        <strong>${esc(servico)}</strong>
        ${faixas}
        <h2>Detalhamento</h2>
        <table>${detalhe}<tr><td><b>Subtotal (base da sugerida)</b></td><td class="num"><b>${brl(res.subtotal)}</b></td></tr></table>
        <p class="muted">Faixa mínima e premium são proporcionais ao subtotal. Valores de referência, ajuste em Ajustes.</p>
        <label for="cliente-sim">Nome do cliente (para salvar)</label>
        <input id="cliente-sim" maxlength="120" placeholder="Ex.: Maria Silva">
        <div class="acoes">
          <button class="btn primario" data-action="calc-copiar">Copiar proposta</button>
          <button class="btn" data-action="calc-salvar">Salvar simulação</button>
        </div>
        <h2>Pré-visualização da proposta</h2>
        <pre class="proposta">${esc(textoProposta(entrada, res, servico))}</pre>
      </div>`;
  }

  function textoProposta(entrada, res, servico) {
    const B = base();
    const prof = B.profissoes[entrada.profissao].nome;
    return [
      `*Proposta de honorários – ${servico}*`,
      `Profissional: ${prof}`,
      entrada.area ? `Área aproximada: ${entrada.area} m²` : '',
      '',
      `Valor sugerido: *${brl(res.sugerida)}*`,
      `Faixa de negociação: ${brl(res.minimo)} a ${brl(res.premium)}`,
      entrada.docsInclusos ? '' : 'Obs.: o valor considera acréscimo, pois os documentos ainda não foram reunidos.',
      '',
      'Forma de pagamento a combinar. Proposta válida por 15 dias.',
      '',
      'Ferramenta de apoio. A validação técnica e jurídica é de responsabilidade do profissional habilitado.'
    ].filter((l, i, arr) => !(l === '' && arr[i - 1] === '')).join('\n');
  }

  function csvBase() {
    const B = base();
    const linhas = [['Serviço', 'Base (R$)', 'R$ por m²', 'Ex. 50 m² (R$)', 'Ex. 100 m² (R$)', 'Ex. 200 m² (R$)']];
    Object.keys(B.servicos).forEach((k) => {
      const ex = (area) => R.calcularHonorarios({ profissao: 'arquiteto', servico: k, area, complexidade: 'media', urgencia: 'normal', km: 0, revisoes: 0 }, estado.config).sugerida;
      linhas.push([B.servicos[k].nome, B.servicos[k].base, B.servicos[k].porM2, ex(50), ex(100), ex(200)]);
    });
    linhas.push([]);
    linhas.push(['Premissas: arquiteto, complexidade média, sem deslocamento, documentos completos, 0 revisões extras. Valores de referência, validar com o mercado local.']);
    return linhas.map((l) => l.map((c) => (typeof c === 'string' && c.includes(',') ? `"${c}"` : c)).join(';')).join('\n');
  }

  // ====== RENDERIZAÇÃO E ROTAS ======
  function rota() {
    const [nome, arg] = (location.hash.slice(1) || 'inicio').split('/');
    if (nome === 'caso') return { tela: 'caso', arg };
    return { tela: telas[nome] ? nome : 'inicio' };
  }

  function render() {
    const r = rota();
    const app = document.getElementById('app');
    app.className = 'container';
    app.innerHTML = r.tela === 'caso' ? telas.caso(r.arg) : telas[r.tela]();
    document.querySelectorAll('.tabbar a').forEach((a) => {
      a.classList.toggle('ativo', a.dataset.rota === (r.tela === 'caso' ? 'casos' : r.tela));
    });
    const badge = document.getElementById('badge-plano');
    badge.textContent = isPro() ? 'Pro' : 'Grátis';
    badge.classList.toggle('pro', isPro());
    window.scrollTo(0, 0);
  }

  // ====== EVENTOS ======
  document.addEventListener('submit', (e) => {
    e.preventDefault();
    const f = e.target;
    if (f.id === 'form-conta') {
      const acao = e.submitter && e.submitter.value === 'cadastrar' ? 'cadastrar' : 'entrar';
      if (acao === 'cadastrar' && !document.getElementById('conta-lgpd').checked) return toast('Marque a autorização para criar a conta.');
      Conta[acao](document.getElementById('conta-email').value.trim(), document.getElementById('conta-senha').value)
        .catch((err) => toast(err.message));
    }
    if (f.id === 'form-caso') {
      const nome = document.getElementById('caso-nome').value.trim();
      if (!nome) return toast('Informe o nome do cliente.');
      if (!isPro() && estado.casos.length >= LIMITE_GRATIS_CASOS) return toast('Limite do plano Grátis atingido.');
      const novo = { id: id(), nome, tipo: document.getElementById('caso-tipo').value, criadoEm: new Date().toISOString(), texto: '', classificacao: {}, marcacoes: {} };
      estado.casos.push(novo); salvar();
      location.hash = '#caso/' + novo.id;
      toast('Caso criado.');
    }
    if (f.id === 'form-calc') {
      const fd = new FormData(f);
      calcForm = {
        profissao: fd.get('profissao'), servico: fd.get('servico'), area: fd.get('area'),
        complexidade: fd.get('complexidade'), urgencia: fd.get('urgencia'), km: fd.get('km'),
        docsInclusos: fd.get('docsInclusos') === 'on', revisoes: fd.get('revisoes') || '0'
      };
      try {
        const res = R.calcularHonorarios({ ...calcForm, area: calcForm.area, km: calcForm.km, revisoes: calcForm.revisoes }, estado.config);
        calcAtual = { entrada: calcForm, res };
        render();
        document.getElementById('resultado').scrollIntoView({ behavior: 'smooth' });
      } catch (err) {
        toast(err.message);
      }
    }
  });

  document.addEventListener('click', (e) => {
    const el = e.target.closest('[data-action]');
    if (!el) return;
    const acao = el.dataset.action;
    const c = estado.casos.find((x) => x.id === el.dataset.caso);

    if (acao.startsWith('conta-')) {
      const nome = acao.slice(6);
      if (nome === 'cancelar' && !confirm('Cancelar a assinatura? O Pro vale até o fim do período já pago.')) return;
      if (nome === 'excluir' && !confirm('Excluir sua conta e cancelar a assinatura? Os casos deste aparelho se apagam em Ajustes.')) return;
      const arg = nome === 'assinar' ? document.getElementById('mp-email').value.trim() : undefined;
      el.disabled = true;
      Conta[nome](arg).catch((err) => { toast(err.message); el.disabled = false; });
      return;
    }
    if (acao === 'classificar') {
      const texto = document.getElementById('texto-doc').value;
      if (!texto.trim()) return toast('Cole o texto do documento primeiro.');
      c.texto = texto;
      c.classificacao = R.classificarTexto(texto);
      salvar(); render(); toast('Documento classificado.');
    }
    if (acao === 'imprimir') {
      if (!isPro()) return toast('Relatório em PDF é do plano Pro.');
      window.print();
    }
    if (acao === 'excluir-caso') {
      if (!confirm('Excluir este caso? Isso não pode ser desfeito.')) return;
      estado.casos = estado.casos.filter((x) => x.id !== el.dataset.caso);
      salvar(); location.hash = '#casos'; toast('Caso excluído.');
    }
    if (acao === 'calc-copiar' && calcAtual) {
      copiar(textoProposta(calcAtual.entrada, calcAtual.res, base().servicos[calcAtual.entrada.servico].nome));
    }
    if (acao === 'calc-salvar' && calcAtual) {
      if (!isPro()) return toast('Salvar simulações é do plano Pro.');
      const cliente = (document.getElementById('cliente-sim').value || '').trim();
      estado.simulacoes.push({ id: id(), cliente, servico: base().servicos[calcAtual.entrada.servico].nome, entrada: calcAtual.entrada, res: calcAtual.res, criadoEm: new Date().toISOString() });
      salvar(); toast('Simulação salva.');
    }
    if (acao === 'sim-copiar') {
      const s = estado.simulacoes.find((x) => x.id === el.dataset.id);
      if (s) copiar(textoProposta(s.entrada || { docsInclusos: true, area: '', profissao: 'arquiteto', servico: 'usucapiao' }, s.res, s.servico));
    }
    if (acao === 'sim-excluir') {
      if (!confirm('Excluir esta simulação?')) return;
      estado.simulacoes = estado.simulacoes.filter((x) => x.id !== el.dataset.id);
      salvar(); render();
    }
    if (acao === 'cfg-salvar') {
      const num = (sel, fallback) => { const v = parseFloat(document.querySelector(sel).value); return isNaN(v) ? fallback : v; };
      const B = base();
      const cfg = { servicos: {}, kmIncluso: num('#cfg-km', B.kmIncluso), precoPorKm: num('#cfg-kmp', B.precoPorKm),
        revisoesIncluidas: num('#cfg-rev', B.revisoesIncluidas), valorRevisaoExtra: num('#cfg-revv', B.valorRevisaoExtra),
        docsIncompletosPct: num('#cfg-docs', B.docsIncompletosPct * 100) / 100, faixaMinimo: num('#cfg-min', B.faixaMinimo),
        faixaPremium: num('#cfg-prem', B.faixaPremium) };
      Object.keys(B.servicos).forEach((k) => { cfg.servicos[k] = { base: num('#s-' + k + '-base', B.servicos[k].base), porM2: num('#s-' + k + '-m2', B.servicos[k].porM2) }; });
      estado.config = cfg; salvar(); render(); toast('Valores salvos.');
    }
    if (acao === 'cfg-reset') {
      if (!confirm('Voltar todos os valores ao padrão?')) return;
      estado.config = null; salvar(); render(); toast('Valores restaurados.');
    }
    if (acao === 'cfg-csv') {
      baixar('valores-honorarios.csv', '\ufeff' + csvBase(), 'text/csv;charset=utf-8');
    }
    if (acao === 'dados-exportar') {
      baixar('meus-dados-usucapiao-pro.json', JSON.stringify(estado, null, 2), 'application/json');
    }
    if (acao === 'dados-apagar') {
      if (!confirm('Apagar TODOS os casos, simulações e ajustes deste aparelho? Não dá para desfazer.')) return;
      localStorage.removeItem(CHAVE); estado = carregar(); calcAtual = null; location.hash = '#inicio'; render(); toast('Dados apagados.');
    }
    if (acao === 'pro-toggle') {
      estado.plano = isPro() ? 'gratis' : 'pro'; salvar(); render(); toast(isPro() ? 'Pro ativado (demonstração).' : 'Voltou para o Grátis.');
    }
    if (acao === 'assinar') {
      toast('A assinatura online ainda não está aberta.');
    }
  });

  async function lerDocumento(input) {
    const arquivo = input.files[0];
    if (!arquivo || !isPro()) return;
    const casoId = input.dataset.caso;
    const avisar = (msg) => { const s = document.getElementById('status-leitura'); if (s) s.textContent = msg; };
    input.disabled = true;
    try {
      const { texto, cortado } = await window.Leitor.lerArquivo(arquivo, avisar);
      const c = estado.casos.find((x) => x.id === casoId);
      if (!c) return;
      if (!texto.trim()) throw new Error('Não encontrei texto. Tente uma foto mais nítida.');
      // Vários documentos se somam: cada leitura é acrescentada ao texto do caso.
      c.texto = [c.texto, texto].filter(Boolean).join('\n\n');
      c.classificacao = R.classificarTexto(c.texto);
      salvar();
      if (rota().arg === casoId) render();
      toast(cortado ? `Lidas as primeiras ${cortado} páginas.` : 'Documento lido e classificado.');
    } catch (err) {
      avisar(err.message || 'Não consegui ler o arquivo.');
      input.disabled = false;
      input.value = '';
    }
  }

  document.addEventListener('change', (e) => {
    const el = e.target;
    if (el.id === 'arquivo-doc') return lerDocumento(el);
    if (!el.dataset.campo) return;
    const c = estado.casos.find((x) => x.id === el.dataset.caso);
    if (!c) return;
    c.marcacoes = c.marcacoes || {};
    const atual = c.marcacoes[el.dataset.item] || {};
    if (el.dataset.campo === 'status') atual.status = el.value || undefined;
    if (el.dataset.campo === 'obs') atual.obs = el.value;
    if (!atual.status && !atual.obs) delete c.marcacoes[el.dataset.item];
    else c.marcacoes[el.dataset.item] = atual;
    salvar();
    if (el.dataset.campo === 'status') render();
  });

  window.addEventListener('hashchange', render);
  Conta.iniciar(render);
  window.addEventListener('DOMContentLoaded', () => {
    render();
    if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
  });
})();
