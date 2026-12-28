// Ações do usuário logado: criar, sincronizar, cancelar assinatura e excluir a conta.
import { admin, gravar, lerLinha, mp, sincronizar } from '../_shared/servidor.ts';
import { temPro } from '../_shared/regras.ts';

const PRECO = 29.9;
const SITE = (Deno.env.get('SITE_URL') ?? '').replace(/\/$/, '');
const CORS = {
  'Access-Control-Allow-Origin': SITE || '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};
const responder = (corpo: unknown, status = 200) => Response.json(corpo, { status, headers: CORS });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  try {
    const token = (req.headers.get('Authorization') ?? '').replace('Bearer ', '');
    const { data } = await admin.auth.getUser(token);
    const user = data?.user;
    if (!user) return responder({ erro: 'Entre na sua conta.' }, 401);
    const { acao, email } = await req.json();
    const linha = await lerLinha(user.id);

    if (acao === 'criar') {
      if (!SITE) return responder({ erro: 'Endereço do site ainda não configurado.' }, 500);
      if (linha?.status === 'authorized') return responder({ erro: 'Você já tem assinatura ativa.' }, 409);
      const nova = await mp('/preapproval', 'POST', {
        reason: 'Usucapião Pro App - plano Pro',
        external_reference: user.id,
        payer_email: email || user.email,
        back_url: SITE + '/index.html?assinatura=retorno',
        auto_recurring: { frequency: 1, frequency_type: 'months', transaction_amount: PRECO, currency_id: 'BRL' },
        status: 'pending',
      });
      await gravar(user.id, { preapproval_id: nova.id, status: 'pending', pago_ate: linha?.pago_ate ?? null });
      return responder({ url: nova.init_point });
    }
    if (acao === 'sincronizar') {
      if (linha) await sincronizar(linha.preapproval_id);
      return responder({ ok: true });
    }
    if (acao === 'cancelar') {
      if (!linha) return responder({ erro: 'Nenhuma assinatura encontrada.' }, 404);
      await mp('/preapproval/' + linha.preapproval_id, 'PUT', { status: 'cancelled' });
      await sincronizar(linha.preapproval_id);
      return responder({ ok: true });
    }
    if (acao === 'excluir') {
      if (linha && linha.status !== 'cancelled') {
        try {
          await mp('/preapproval/' + linha.preapproval_id, 'PUT', { status: 'cancelled' });
        } catch (e) {
          // Não apaga a conta se ainda houver cobrança ativa.
          if (temPro(linha)) throw e;
        }
      }
      const { error } = await admin.auth.admin.deleteUser(user.id);
      if (error) throw error;
      return responder({ ok: true });
    }
    return responder({ erro: 'Ação inválida.' }, 400);
  } catch (e) {
    console.error(e);
    return responder({ erro: 'Não foi possível concluir. Tente novamente.' }, 500);
  }
});
