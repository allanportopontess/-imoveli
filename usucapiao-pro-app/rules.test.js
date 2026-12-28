// Testes das regras de negócio. Rodar com: node --test
const test = require('node:test');
const assert = require('node:assert/strict');
const R = require('./rules.js');

test('checklist tem 18 itens do material base', () => {
  assert.equal(R.CHECKLIST.length, 18);
});

test('texto com termos fortes marca presente e traz trecho', () => {
  const c = R.classificarTexto('Planta baixa do imóvel. Memorial descritivo anexo. Posse mansa e pacífica há 12 anos.');
  assert.equal(c.planta_baixa.status, 'presente');
  assert.equal(c.memorial.status, 'presente');
  assert.equal(c.posse.status, 'presente');
  assert.ok(c.posse.trecho.includes('posse mansa'));
});

test('termo fraco marca a conferir e texto vazio marca tudo ausente', () => {
  const c = R.classificarTexto('Foto da fachada frontal.');
  assert.equal(c.fachadas.status, 'a conferir');
  const vazio = R.classificarTexto('');
  R.CHECKLIST.forEach((item) => assert.equal(vazio[item.id].status, 'ausente'));
});

test('marcação manual vence a leitura automática', () => {
  const c = R.classificarTexto('planta baixa');
  const marcacoes = { planta_baixa: { status: 'ausente' } };
  assert.equal(R.statusEfetivo('planta_baixa', c, marcacoes), 'ausente');
});

test('prontidão: presente = 100%, a conferir = 50%, ausente = 0%', () => {
  const todosPresentes = {};
  R.CHECKLIST.forEach((i) => { todosPresentes[i.id] = { status: 'presente' }; });
  assert.equal(R.resumoChecklist({}, todosPresentes).percentual, 100);

  const metade = {};
  R.CHECKLIST.forEach((i, idx) => { metade[i.id] = { status: idx < 9 ? 'presente' : 'ausente' }; });
  assert.equal(R.resumoChecklist({}, metade).percentual, 50);

  const r = R.resumoChecklist(R.classificarTexto(''), {});
  assert.equal(r.percentual, 0);
  assert.equal(r.ausentes, 18);
});

test('calculadora: faixas mínima < sugerida < premium e valores redondos a 10', () => {
  const r = R.calcularHonorarios({ profissao: 'arquiteto', servico: 'usucapiao', area: 120,
    complexidade: 'media', urgencia: 'normal', km: 10, docsInclusos: true, revisoes: 1 });
  assert.ok(r.minimo < r.sugerida && r.sugerida < r.premium);
  [r.minimo, r.sugerida, r.premium].forEach((v) => assert.equal(v % 10, 0));
  // Base: 1500 + 4*120 = 1980; média ×1.25 = 2475; arquiteto ×1 → subtotal 2475 → sugerida 2480
  assert.equal(r.sugerida, 2480);
});

test('calculadora: deslocamento só cobra o que passa do km incluso (ida e volta)', () => {
  const sem = R.calcularHonorarios({ profissao: 'arquiteto', servico: 'vistoria', area: 0, complexidade: 'baixa', urgencia: 'normal', km: 30, revisoes: 0 });
  const com = R.calcularHonorarios({ profissao: 'arquiteto', servico: 'vistoria', area: 0, complexidade: 'baixa', urgencia: 'normal', km: 50, revisoes: 0 });
  // 20 km excedentes × 2 × R$1,20 = R$48
  assert.equal(com.subtotal - sem.subtotal, 48);
});

test('calculadora: revisões até o incluído não cobram; extras cobram', () => {
  const base = { profissao: 'arquiteto', servico: 'laudo', area: 80, complexidade: 'baixa', urgencia: 'normal', km: 0 };
  const dentro = R.calcularHonorarios({ ...base, revisoes: 2 });
  const fora = R.calcularHonorarios({ ...base, revisoes: 4 });
  assert.equal(fora.subtotal - dentro.subtotal, 500);
});

test('calculadora: documentos incompletos aumentam 10%', () => {
  const ok = R.calcularHonorarios({ profissao: 'arquiteto', servico: 'projeto', area: 100, complexidade: 'baixa', urgencia: 'normal', km: 0, revisoes: 0, docsInclusos: true });
  const nao = R.calcularHonorarios({ profissao: 'arquiteto', servico: 'projeto', area: 100, complexidade: 'baixa', urgencia: 'normal', km: 0, revisoes: 0, docsInclusos: false });
  assert.ok(Math.abs(nao.subtotal - ok.subtotal * 1.1) < 0.01);
});

test('calculadora: configuração salva altera o valor-base', () => {
  const cfg = { servicos: { vistoria: { base: 800, porM2: 0.5 } } };
  const r = R.calcularHonorarios({ profissao: 'arquiteto', servico: 'vistoria', area: 0, complexidade: 'baixa', urgencia: 'normal', km: 0, revisoes: 0 }, cfg);
  assert.equal(r.sugerida, 800);
});

test('calculadora: serviço ou profissão inválidos lançam erro', () => {
  assert.throws(() => R.calcularHonorarios({ profissao: 'arquiteto', servico: 'x' }));
  assert.throws(() => R.calcularHonorarios({ profissao: 'x', servico: 'laudo' }));
});

test('termo negado não conta como presente', () => {
  assert.equal(R.classificarTexto('Falta a planta baixa.').planta_baixa.status, 'a conferir');
  assert.equal(R.classificarTexto('Imóvel sem memorial descritivo.').memorial.status, 'a conferir');
  assert.equal(R.classificarTexto('Falta planta baixa. Segue planta baixa atualizada.').planta_baixa.status, 'presente');
  assert.equal(R.classificarTexto('Posse mansa e pacífica, sem oposição.').posse.status, 'presente');
});
