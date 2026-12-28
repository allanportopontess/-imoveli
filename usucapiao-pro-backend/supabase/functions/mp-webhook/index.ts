// Aviso do Mercado Pago. O conteúdo do aviso não é confiável: a situação é consultada na API.
import { sincronizar } from '../_shared/servidor.ts';
import { assinaturaValida } from '../_shared/regras.ts';

Deno.serve(async (req) => {
  const url = new URL(req.url);
  const corpo = await req.json().catch(() => ({}));
  const dataId = url.searchParams.get('data.id') ?? corpo?.data?.id ?? '';
  const tipo = url.searchParams.get('type') ?? corpo?.type ?? '';
  const ok = await assinaturaValida(Deno.env.get('MP_WEBHOOK_SECRET') ?? '', req.headers.get('x-signature') ?? '',
    req.headers.get('x-request-id') ?? '', String(dataId));
  if (!ok) return new Response('assinatura inválida', { status: 401 });
  if (tipo !== 'subscription_preapproval') return new Response('ignorado');
  try {
    await sincronizar(String(dataId));
    return new Response('ok');
  } catch (e) {
    console.error(e);
    return new Response('erro', { status: 500 }); // o Mercado Pago tenta de novo
  }
});
