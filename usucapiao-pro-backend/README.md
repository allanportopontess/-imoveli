# Login e assinatura (Supabase + Mercado Pago)

## Peças
- `supabase/migrations`: tabela de assinaturas (usuário só lê a própria linha).
- `supabase/functions/assinatura`: criar, sincronizar, cancelar e excluir conta.
- `supabase/functions/mp-webhook`: recebe os avisos do Mercado Pago e confere a assinatura deles.

## Ativação
1. Publicar o app e anotar o endereço.
2. Aplicar a migração e publicar as duas funções (`mp-webhook` sem verificação de JWT).
3. Supabase > Authentication: Site URL = endereço do app; "Confirm email" desligado no lançamento.
4. Supabase > Edge Functions > Secrets: `SITE_URL`, `MP_ACCESS_TOKEN`, `MP_WEBHOOK_SECRET`.
5. Mercado Pago > Suas integrações > Webhooks: URL `https://SEU-PROJETO.supabase.co/functions/v1/mp-webhook`,
   evento "Planos e assinaturas". Copiar a chave secreta para `MP_WEBHOOK_SECRET`.
6. Preencher `usucapiao-pro-app/config.js` com a URL e a chave pública (anon) e publicar de novo.
7. Testar com credenciais de teste do Mercado Pago antes de usar as de produção.

## Limites conhecidos
- A recuperação de senha exige um serviço de e-mail próprio (SMTP) configurado no Supabase.
- Os casos continuam salvos no aparelho; não há sincronização na nuvem.
- O bloqueio do Pro é feito no navegador: um usuário técnico consegue contorná-lo.
