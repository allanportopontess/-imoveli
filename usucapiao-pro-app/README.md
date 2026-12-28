# Usucapião Pro App — v1

App de apoio para arquitetos, engenheiros, peritos e técnicos:
1. **Checklist de usucapião**: cria um caso por cliente, lê PDF, foto ou texto colado, marca o que está presente, ausente ou a conferir, mostra a prontidão em % e gera relatório em PDF.
2. **Calculadora de honorários**: faixa mínima, sugerida e premium, com detalhamento do cálculo, proposta pronta para WhatsApp e simulações salvas.

Tudo funciona no celular e no computador, sem instalar nada.

---

## 1. Como abrir agora (sem terminal)

1. Baixe a pasta `usucapiao-pro-app` inteira.
2. Dê dois cliques em `index.html`. O app abre no navegador.
3. Para instalar no celular, abra o link publicado (passo 3) no Chrome ou Safari e escolha **Adicionar à tela de início**.

## 2. Testar as regras de cálculo (opcional, para o desenvolvedor)

1. Instale o Node.js (versão 18 ou mais nova).
2. Abra o terminal na pasta do app.
3. Rode `node --test`. São 12 testes; todos devem passar.

## 3. Publicar no ar (gratuito e sem terminal)

1. Abra https://app.netlify.com/drop
2. Arraste a pasta `usucapiao-pro-app` para a área indicada.
3. Em alguns segundos você recebe um link público (ex.: `nome-aleatorio.netlify.app`).
4. Para usar seu domínio (ex.: `app.allanportoarquiteto.com.br`): em **Domain management**, adicione o domínio e crie o registro CNAME que o Netlify mostrar no seu provedor de DNS.

## 4. Antes de divulgar

1. Não precisa alterar código: o link do Kit já está configurado, e o Pro de demonstração só funciona no seu computador (arquivo aberto ou localhost). No site publicado, todo mundo é Grátis.
2. O app fica em `/index.html` e a página de venda em `/vendas.html`. Use o endereço da página de venda na bio e nos anúncios.
3. Para testar o Pro: abra `index.html` no computador, vá em **Planos** e ative a demonstração.
4. A leitura de PDF e foto precisa de internet (baixa a biblioteca na hora). O documento não sai do aparelho.

## 5. Variáveis de ambiente

A v1 **não precisa de nenhuma chave ou variável**: tudo fica no aparelho do usuário.

Quando for para a produção com contas de usuário e cobrança, serão necessárias:

- `SUPABASE_URL` e `SUPABASE_ANON_KEY`: banco e login por e-mail/Google.
- `MERCADOPAGO_ACCESS_TOKEN` (ou chaves do Stripe): assinatura mensal do plano Pro.
- `MERCADOPAGO_WEBHOOK_SECRET`: confirma que o pagamento veio de verdade antes de liberar o Pro.

Nunca coloque essas chaves dentro dos arquivos do app. Elas vão em painel seguro do provedor de hospedagem.

## 6. Como o app guarda os dados

- Casos, simulações e valores-base ficam salvos **neste navegador e neste aparelho**.
- Se o usuário limpar os dados do navegador ou trocar de celular, perde tudo. Por isso existe o botão **Baixar meus dados (JSON)** em Ajustes.
- O botão **Apagar todos os dados** atende o direito de exclusão da LGPD.

## 7. Valores de honorários

- Os valores iniciais em `rules.js` (`BASE_PADRAO`) são **ponto de partida**, não tabela oficial.
- Ajuste em **Ajustes → Valores-base** e baixe a **planilha (CSV)** para conferir no Excel ou Google Sheets.
- Antes de vender para clientes, compare com os valores praticados na sua cidade e com a tabela do seu conselho.

## 8. Estrutura dos arquivos

| Arquivo | Função |
|---|---|
| `index.html` | Estrutura da página e menu inferior |
| `styles.css` | Visual escuro com laranja e impressão em PDF |
| `app.js` | Telas, botões e salvamento (edite aqui os textos e constantes do produto) |
| `leitor.js` | Leitura de PDF e foto (OCR) no aparelho |
| `vendas.html` | Página de venda |
| `rules.js` | Regras: checklist, classificação do documento e cálculo dos honorários |
| `rules.test.js` | Testes das regras |
| `manifest.webmanifest`, `sw.js`, `icon.svg` | Instalação no celular e uso offline |

## 9. Aviso obrigatório

Ferramenta de apoio. A validação técnica e jurídica do processo é de responsabilidade do profissional habilitado (CAU/CREA). O app não substitui laudo, projeto nem parecer jurídico.

---

## 10. O que ainda falta

| Item | O que depende de você |
|---|---|
| Login por e-mail/Google | Conta no Supabase |
| Cobrança do Pro (R$ 29,90/mês) | Conta no Mercado Pago ou Stripe |
| Medição de eventos e pixel no app | Escolher o pixel/ferramenta |
| Validar valores de honorários | Sua conferência com o mercado local e a tabela do CAU |

A stack é HTML/JS sem servidor, em vez de Next.js + Postgres. A migração acompanha a entrada de login e cobrança.
