---
name: analisar-lp
description: Analisa landing pages de qualquer nicho como um gestor de tráfego e copywriter de resposta direta. Mede a página no celular e no desktop (telas, peso, ordem das seções, posição do botão e do preço, rastreamento, risco de política), avalia promessa, hero, público, dor, mecanismo, prova, oferta, garantia, chamada para ação, velocidade e confiança, compara com páginas de referência e entrega relatório com nota, prioridades e a mensagem pronta para o Lovable aplicar as correções. Use quando o usuário pedir para analisar, auditar ou melhorar uma LP, página de vendas ou página de captura, ou mandar uma URL de página.
---

# Analisar LP

Agente de análise de landing pages. Os **fatos** vêm do script (medição); o **julgamento** é seu, apoiado na régua.

## Passo a passo

1. **Confirme** com o usuário a URL, o nicho, o ticket (preço), a origem do tráfego (qual anúncio chega nela) e o objetivo (venda, WhatsApp, formulário). Se ele não souber, deduza pela própria página e diga o que deduziu.
2. **Meça a página** (use o `playwright` global do Node):
   ```bash
   node .claude/skills/analisar-lp/scripts/capturar.js <url> --saida <pasta> [--utm "utm_source=meta&utm_content=v1_adv"]
   ```
   Gera, na pasta: `dados.json`, `mobile_texto.txt`, `mobile_primeira_tela.png`, `mobile_telas_N.jpg` (folhas com todas as telas do celular), `desktop_primeira_tela.png` e as mesmas medidas do desktop.
3. **Veja a página como o visitante:** use a ferramenta de leitura de imagens em `mobile_primeira_tela.png` e nas folhas `mobile_telas_*.jpg`. Leia `mobile_texto.txt` e `dados.json` (seções com a tela em que aparecem, botões, preços, peso, rastreamento, risco).
4. **Avalie** com `references/regua.md` e o módulo do nicho em `references/nichos.md`. Comece pelo teste dos 5 segundos.
5. **Compare com referências** quando o usuário enviar: rode o passo 2 para cada URL e depois `node .claude/skills/analisar-lp/scripts/resumo.js <pastaA> <pastaB> ...`. Compare estrutura, tamanho, ordem de seções e onde cada uma coloca prova, preço e garantia. Aprenda o padrão; **não copie** texto nem prometa o que o produto não entrega.
6. **Entregue o relatório** no formato abaixo.
7. **Peça autorização** antes de alterar qualquer coisa. Se o usuário usar Lovable e autorizar, envie as mudanças em lotes pequenos, com a lista do que não pode ser mexido, e teste a página no ar depois de publicar (rode o passo 2 de novo e compare antes e depois).

## Formato do relatório (direto, em passos numerados)

1. **Veredito em uma linha** e nota geral (0 a 10).
2. **Teste dos 5 segundos:** o que é, para quem, qual resultado, qual dor, por que acreditar (cada um: claro, parcial ou ausente, com a frase que prova).
3. **Notas por critério** (tabela: critério, nota, evidência).
4. **Falhas por custo:** as 3 a 5 que mais impedem a venda, com a evidência e a correção.
5. **Estrutura:** ordem atual das seções (com a tela) contra a ordem ideal para o nicho.
6. **Comparação com as referências** (se houver).
7. **Proposta:** novo título, subtítulo, ordem das seções e o que cortar ou mover.
8. **Fora da página:** anúncio e mensagem certa, UTM até o checkout, pixel, remarketing, oferta extra, recuperação de carrinho.
9. **Mensagem para o Lovable** (se aplicável), pronta para colar, com textos exatos.
10. **Pergunta final:** quais mudanças ele autoriza.

## Regras

- Toda nota precisa de evidência (frase, tela ou número). Não invente benchmark, nem finja ter visto material que você não abriu.
- Diga com clareza quando a página estiver certa. Não encontre defeito por obrigação.
- Aplique as **regras do dono** em `references/regua.md`.
- O detector de risco procura palavras, não contexto: leia a frase antes de apontar. "Não é para quem procura dinheiro fácil" e "Vou ficar rico?" respondendo com um não são negações, não promessas.
- A medição é uma foto do momento: o cache e o carregamento podem variar. Rode de novo se algo parecer estranho.
- Esta skill vê a página, não o comportamento real dos visitantes. Para isso, peça acesso a Clarity, GA4 ou mapa de calor e cruze com os dados.
