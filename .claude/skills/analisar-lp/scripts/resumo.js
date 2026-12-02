#!/usr/bin/env node
// Compara várias pastas geradas por capturar.js numa tabela.
// Uso: node resumo.js pastaA pastaB pastaC ...
const fs = require('fs'); const path = require('path');
const pastas = process.argv.slice(2);
if (!pastas.length) { console.error('Uso: node resumo.js <pasta> [<pasta> ...]'); process.exit(1); }
const linhas = pastas.map(p => {
  const d = JSON.parse(fs.readFileSync(path.join(p, 'dados.json'), 'utf8')); const m = d.mobile;
  return {
    pagina: d.url.replace(/^https?:\/\//, '').slice(0, 38),
    telas: m.telas, mb_total: m.peso.total_mb, mb_1a_tela: m.peso.primeira_tela_mb, palavras: m.palavras,
    '1o_botao_compra_tela': m.primeiro_botao_de_compra_tela, '1o_valor_R$_tela': m.primeiro_valor_em_reais_tela, secoes_h2: m.headings.filter(h => h.tag === 'H2').length,
    video: m.video.video + m.video.iframe_video, depoimentos: m.sinais_de_confianca.depoimentos ? 'sim' : 'não',
    garantia: m.sinais_de_confianca.garantia ? 'sim' : 'não', registro: m.sinais_de_confianca.registro_profissional ? 'sim' : 'não',
    pixel: m.rastreamento.fbq ? 'sim' : 'não', risco: m.risco_de_politica.map(r => r.tipo).join(', ') || '-',
  };
});
const cols = Object.keys(linhas[0]);
console.log('| ' + cols.join(' | ') + ' |'); console.log('|' + cols.map(() => '---').join('|') + '|');
linhas.forEach(l => console.log('| ' + cols.map(c => l[c]).join(' | ') + ' |'));
console.log('\nSeções (H2) por página, com a tela em que aparecem:');
pastas.forEach(p => { const d = JSON.parse(fs.readFileSync(path.join(p, 'dados.json'), 'utf8'));
  console.log('\n## ' + d.url); d.mobile.headings.filter(h => h.tag !== 'H3').forEach(h => console.log(`  tela ${h.tela}\t${h.texto.slice(0, 90)}`)); });
