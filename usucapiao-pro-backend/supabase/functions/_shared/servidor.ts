// Acesso ao banco (chave de serviço) e à API do Mercado Pago. Roda apenas no servidor.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { aplicar, type Linha } from './regras.ts';

export const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);

export async function mp(caminho: string, metodo = 'GET', corpo?: unknown) {
  const r = await fetch('https://api.mercadopago.com' + caminho, {
    method: metodo,
    headers: { Authorization: 'Bearer ' + Deno.env.get('MP_ACCESS_TOKEN'), 'Content-Type': 'application/json' },
    body: corpo ? JSON.stringify(corpo) : undefined,
  });
  const json = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`Mercado Pago ${r.status}: ${json.message ?? 'erro'}`);
  return json;
}

export async function lerLinha(userId: string): Promise<Linha | null> {
  const { data, error } = await admin.from('assinaturas').select('preapproval_id,status,pago_ate').eq('user_id', userId).maybeSingle();
  if (error) throw error;
  return data;
}

export async function gravar(userId: string, linha: Linha) {
  const { error } = await admin.from('assinaturas').upsert({ user_id: userId, ...linha, atualizado_em: new Date().toISOString() });
  if (error) throw error;
}

/** Busca a situação real no Mercado Pago e atualiza o banco. */
export async function sincronizar(preapprovalId: string) {
  const dados = await mp('/preapproval/' + encodeURIComponent(preapprovalId));
  const userId = dados.external_reference;
  if (!userId) return;
  const { data } = await admin.auth.admin.getUserById(userId);
  if (!data?.user) return; // conta já excluída
  const nova = aplicar(await lerLinha(userId), dados);
  if (nova) await gravar(userId, nova);
}
