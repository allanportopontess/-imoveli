/*
 * Regras de negócio puras (sem tela, sem armazenamento).
 * - Checklist de usucapião: classifica itens a partir do texto do documento.
 * - Calculadora de honorários: faixa mínima, sugerida e premium com detalhamento.
 * Funciona no navegador (window.Rules) e no Node (module.exports), para os testes.
 */
(function (root) {
  'use strict';

  // ---------- Utilidades ----------
  function normalizar(texto) {
    return String(texto || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();
  }

  function trechoEm(textoNorm, indice, tamanho) {
    const ini = Math.max(0, indice - 40);
    const fim = Math.min(textoNorm.length, indice + tamanho + 40);
    return (ini > 0 ? '…' : '') + textoNorm.slice(ini, fim).trim() + (fim < textoNorm.length ? '…' : '');
  }

  // "falta a planta baixa", "sem memorial": o termo aparece, mas o documento não está ali.
  const NEGACAO = /(falta\w*|sem|nao (possui|tem|ha|consta\w*|apresent\w*)|pendente:?)\s+((a|o|as|os|de|da|do)\s+)?$/;

  /** Primeira ocorrência do termo que não esteja negada; senão a primeira negada. */
  function localizar(norm, termo) {
    let negada = -1;
    for (let i = norm.indexOf(termo); i >= 0; i = norm.indexOf(termo, i + 1)) {
      if (!NEGACAO.test(norm.slice(Math.max(0, i - 30), i))) return { i, negada: false };
      if (negada < 0) negada = i;
    }
    return negada < 0 ? null : { i: negada, negada: true };
  }

  function arredondar(valor, passo) {
    return Math.round(valor / passo) * passo;
  }

  // ---------- Checklist de usucapião ----------
  // strong = termo que comprova o item; weak = termo que indica, mas exige conferência humana.
  const CHECKLIST = [
    { id: 'requerente', nome: 'Identificação do requerente e cônjuge',
      strong: ['cpf', 'estado civil', 'nome completo', 'certidao de casamento'], weak: ['requerente', 'conjuge'] },
    { id: 'posse', nome: 'Prova de posse mansa, pacífica e tempo de posse',
      strong: ['posse mansa', 'posse pacifica', 'ininterrupta', 'tempo de posse', 'anos de posse', 'exerce a posse'], weak: ['posse'] },
    { id: 'justo_titulo', nome: 'Justo título ou documentos de posse',
      strong: ['justo titulo', 'escritura', 'compromisso de compra', 'contrato de compra', 'recibo de compra'], weak: ['contrato', 'recibo'] },
    { id: 'planta_baixa', nome: 'Planta baixa',
      strong: ['planta baixa'], weak: ['planta'] },
    { id: 'planta_situacao', nome: 'Planta de situação',
      strong: ['planta de situacao'], weak: ['situacao'] },
    { id: 'planta_locacao', nome: 'Planta de locação',
      strong: ['planta de locacao'], weak: ['locacao'] },
    { id: 'cortes', nome: 'Cortes',
      strong: ['corte aa', 'cortes aa', 'corte bb', 'cortes'], weak: ['corte'] },
    { id: 'fachadas', nome: 'Fachadas',
      strong: ['fachadas'], weak: ['fachada'] },
    { id: 'memorial', nome: 'Memorial descritivo',
      strong: ['memorial descritivo'], weak: ['memorial'] },
    { id: 'confrontantes', nome: 'Rol de confrontantes',
      strong: ['rol de confrontantes'], weak: ['confrontante', 'confrontantes'] },
    { id: 'anuencia', nome: 'Anuência dos confrontantes',
      strong: ['anuencia'], weak: ['assinatura do confrontante', 'de acordo com os limites'] },
    { id: 'certidoes', nome: 'Certidões negativas',
      strong: ['certidoes negativas', 'certidao negativa'], weak: ['certidao'] },
    { id: 'matricula', nome: 'Matrícula do imóvel',
      strong: ['matricula'], weak: ['registro de imoveis'] },
    { id: 'iptu', nome: 'IPTU e contas de consumo',
      strong: ['iptu'], weak: ['conta de luz', 'conta de agua', 'energia', 'saneamento'] },
    { id: 'fotos', nome: 'Fotos do imóvel',
      strong: ['fotos do imovel', 'registro fotografico'], weak: ['foto', 'fotografia'] },
    { id: 'rrt_art', nome: 'RRT / ART',
      strong: ['rrt', 'anotacao de responsabilidade tecnica'], weak: ['art n', 'art:'] },
    { id: 'quadro_areas', nome: 'Quadro de áreas',
      strong: ['quadro de areas'], weak: ['area construida', 'area do terreno'] },
    { id: 'assinaturas', nome: 'Assinaturas',
      strong: ['assinado digitalmente', 'assinatura do requerente'], weak: ['assinatura', 'assinado'] }
  ];

  const STATUS = { PRESENTE: 'presente', AUSENTE: 'ausente', CONFERIR: 'a conferir' };
  const PESO = { [STATUS.PRESENTE]: 1, [STATUS.CONFERIR]: 0.5, [STATUS.AUSENTE]: 0 };

  /** Classifica cada item do checklist a partir do texto colado do documento. */
  function classificarTexto(texto) {
    const norm = normalizar(texto);
    const resultado = {};
    CHECKLIST.forEach((item) => {
      let achado = null;
      let negado = null;
      const tentar = (termos, status) => {
        for (const termo of termos) {
          if (achado) return;
          const r = localizar(norm, termo);
          if (!r) continue;
          const trecho = trechoEm(norm, r.i, termo.length);
          if (r.negada) negado = negado || { status: STATUS.CONFERIR, trecho };
          else achado = { status, trecho };
        }
      };
      tentar(item.strong, STATUS.PRESENTE);
      tentar(item.weak, STATUS.CONFERIR);
      achado = achado || negado;
      resultado[item.id] = achado || { status: STATUS.AUSENTE, trecho: '' };
    });
    return resultado;
  }

  /** Status final: a marcação manual do profissional sempre vence a leitura automática. */
  function statusEfetivo(itemId, classificacao, marcacoes) {
    const manual = marcacoes && marcacoes[itemId] && marcacoes[itemId].status;
    if (manual) return manual;
    return classificacao && classificacao[itemId] ? classificacao[itemId].status : STATUS.AUSENTE;
  }

  /** Percentual de prontidão: presente = 100%, a conferir = 50%, ausente = 0%. */
  function resumoChecklist(classificacao, marcacoes) {
    const contagem = { presente: 0, 'a conferir': 0, ausente: 0 };
    CHECKLIST.forEach((item) => {
      contagem[statusEfetivo(item.id, classificacao, marcacoes)]++;
    });
    const total = CHECKLIST.length;
    const soma = CHECKLIST.reduce((acc, item) => acc + PESO[statusEfetivo(item.id, classificacao, marcacoes)], 0);
    return {
      total,
      presentes: contagem.presente,
      aConferir: contagem['a conferir'],
      ausentes: contagem.ausente,
      percentual: Math.round((soma / total) * 100)
    };
  }

  // ---------- Calculadora de honorários ----------
  // Valores de referência iniciais (R$). São PONTO DE PARTIDA, não tabela oficial:
  // ajuste no painel de Configurações após checar com o mercado local do Nordeste.
  const BASE_PADRAO = {
    servicos: {
      usucapiao:    { nome: 'Usucapião',         base: 1500, porM2: 4 },
      regularizacao:{ nome: 'Regularização',     base: 2000, porM2: 6 },
      laudo:        { nome: 'Laudo / avaliação', base: 1000, porM2: 1.5 },
      projeto:      { nome: 'Projeto',           base: 1500, porM2: 8 },
      vistoria:     { nome: 'Vistoria',          base: 500,  porM2: 0.5 }
    },
    profissoes: {
      arquiteto:    { nome: 'Arquiteto(a)',                fator: 1 },
      engenheiro:   { nome: 'Engenheiro(a) civil',         fator: 1.1 },
      perito:       { nome: 'Perito avaliador de imóvel',  fator: 1.15 },
      tecnico_edif: { nome: 'Técnico em edificações',      fator: 0.85 },
      agrimensor:   { nome: 'Técnico agrimensor',          fator: 0.9 },
      outro:        { nome: 'Outro técnico',               fator: 0.8 }
    },
    complexidade: {
      baixa: { nome: 'Baixa', fator: 1 },
      media: { nome: 'Média', fator: 1.25 },
      alta:  { nome: 'Alta',  fator: 1.6 }
    },
    urgencia: {
      normal:  { nome: 'Normal', fator: 1 },
      urgente: { nome: 'Urgente (até 15 dias)', fator: 1.3 }
    },
    kmIncluso: 30,            // km (um sentido) sem cobrança de deslocamento
    precoPorKm: 1.2,          // R$ por km rodado, ida e volta, acima do incluso
    docsIncompletosPct: 0.10, // acréscimo quando o cliente ainda não reuniu os documentos
    revisoesIncluidas: 2,
    valorRevisaoExtra: 250,
    faixaMinimo: 0.8,
    faixaPremium: 1.3,
    arredondamento: 10
  };

  /** Mescla configurações salvas com o padrão, para que campos novos nunca quebrem. */
  function mesclarBase(salva) {
    const base = JSON.parse(JSON.stringify(BASE_PADRAO));
    if (!salva) return base;
    ['kmIncluso', 'precoPorKm', 'docsIncompletosPct', 'revisoesIncluidas', 'valorRevisaoExtra', 'faixaMinimo', 'faixaPremium']
      .forEach((k) => { if (typeof salva[k] === 'number' && !isNaN(salva[k])) base[k] = salva[k]; });
    Object.keys(base.servicos).forEach((k) => {
      if (salva.servicos && salva.servicos[k]) {
        const s = salva.servicos[k];
        if (typeof s.base === 'number') base.servicos[k].base = s.base;
        if (typeof s.porM2 === 'number') base.servicos[k].porM2 = s.porM2;
      }
    });
    return base;
  }

  /**
   * Calcula a proposta.
   * entrada: { profissao, servico, area, complexidade, urgencia, km, docsInclusos, revisoes }
   */
  function calcularHonorarios(entrada, configSalva) {
    const base = mesclarBase(configSalva);
    const servico = base.servicos[entrada.servico];
    const profissao = base.profissoes[entrada.profissao];
    const complexidade = base.complexidade[entrada.complexidade] || base.complexidade.media;
    const urgencia = base.urgencia[entrada.urgencia] || base.urgencia.normal;
    if (!servico) throw new Error('Tipo de serviço inválido.');
    if (!profissao) throw new Error('Profissão inválida.');

    const area = Math.max(0, Number(entrada.area) || 0);
    const km = Math.max(0, Number(entrada.km) || 0);
    const revisoes = Math.max(0, Math.floor(Number(entrada.revisoes) || 0));
    const docsOk = entrada.docsInclusos !== false;
    const r2 = (n) => Math.round(n * 100) / 100;
    const detalhes = [];

    let valor = servico.base + servico.porM2 * area;
    detalhes.push({ item: `Base de ${servico.nome}`, calculo: `R$ ${servico.base} + R$ ${servico.porM2}/m² × ${area} m²`, valor: r2(valor) });

    const aposProf = valor * profissao.fator;
    detalhes.push({ item: `Fator profissão (${profissao.nome})`, calculo: `× ${profissao.fator}`, valor: r2(aposProf - valor) });
    valor = aposProf;

    const aposComp = valor * complexidade.fator;
    detalhes.push({ item: `Fator complexidade (${complexidade.nome})`, calculo: `× ${complexidade.fator}`, valor: r2(aposComp - valor) });
    valor = aposComp;

    const aposUrg = valor * urgencia.fator;
    detalhes.push({ item: `Fator urgência (${urgencia.nome})`, calculo: `× ${urgencia.fator}`, valor: r2(aposUrg - valor) });
    valor = aposUrg;

    if (!docsOk) {
      const acrescimo = valor * base.docsIncompletosPct;
      detalhes.push({ item: 'Documentos ainda não reunidos', calculo: `+ ${Math.round(base.docsIncompletosPct * 100)}%`, valor: r2(acrescimo) });
      valor += acrescimo;
    }

    const kmCobrado = Math.max(0, km - base.kmIncluso);
    const deslocamento = kmCobrado * 2 * base.precoPorKm;
    if (deslocamento > 0) {
      detalhes.push({ item: 'Deslocamento (ida e volta)', calculo: `(${km} km − ${base.kmIncluso} km inclusos) × 2 × R$ ${base.precoPorKm}`, valor: r2(deslocamento) });
    }

    const revisoesExtra = Math.max(0, revisoes - base.revisoesIncluidas);
    const revisoesValor = revisoesExtra * base.valorRevisaoExtra;
    if (revisoesValor > 0) {
      detalhes.push({ item: 'Revisões extras', calculo: `${revisoesExtra} × R$ ${base.valorRevisaoExtra}`, valor: r2(revisoesValor) });
    }

    const subtotal = valor + deslocamento + revisoesValor;
    const passo = base.arredondamento;
    return {
      minimo: arredondar(subtotal * base.faixaMinimo, passo),
      sugerida: arredondar(subtotal, passo),
      premium: arredondar(subtotal * base.faixaPremium, passo),
      subtotal: r2(subtotal),
      detalhes
    };
  }

  const exportado = {
    CHECKLIST, STATUS, BASE_PADRAO, normalizar, classificarTexto, statusEfetivo,
    resumoChecklist, calcularHonorarios, mesclarBase
  };
  if (typeof module === 'object' && module.exports) module.exports = exportado;
  root.Rules = exportado;
})(typeof window !== 'undefined' ? window : globalThis);
