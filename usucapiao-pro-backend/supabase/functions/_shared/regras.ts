// Regras puras da assinatura (testadas com Node).
export type Linha = { preapproval_id: string; status: string; pago_ate: string | null };
export type Preapproval = { id: string; status: string; next_payment_date?: string };

export function temPro(linha: Linha | null, agora = new Date()): boolean {
  if (!linha) return false;
  return linha.status === 'authorized' || (!!linha.pago_ate && new Date(linha.pago_ate) > agora);
}

/** Devolve a nova linha, ou null quando o aviso é de uma assinatura antiga e deve ser ignorado. */
export function aplicar(linha: Linha | null, mp: Preapproval): Linha | null {
  if (linha && linha.preapproval_id !== mp.id && mp.status !== 'authorized') return null;
  const pago_ate = mp.status === 'authorized' && mp.next_payment_date ? mp.next_payment_date : linha?.pago_ate ?? null;
  return { preapproval_id: mp.id, status: mp.status, pago_ate };
}

/** Confere o cabeçalho x-signature enviado pelo Mercado Pago (HMAC-SHA256). */
export async function assinaturaValida(segredo: string, xSignature: string, xRequestId: string, dataId: string): Promise<boolean> {
  const partes = Object.fromEntries(xSignature.split(',').map((p) => p.trim().split('=')));
  if (!segredo || !partes.ts || !partes.v1) return false;
  const manifesto = `id:${dataId.toLowerCase()};request-id:${xRequestId};ts:${partes.ts};`;
  const enc = new TextEncoder();
  const chave = await crypto.subtle.importKey('raw', enc.encode(segredo), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const mac = await crypto.subtle.sign('HMAC', chave, enc.encode(manifesto));
  const hex = [...new Uint8Array(mac)].map((b) => b.toString(16).padStart(2, '0')).join('');
  if (hex.length !== partes.v1.length) return false;
  let dif = 0;
  for (let i = 0; i < hex.length; i++) dif |= hex.charCodeAt(i) ^ partes.v1.charCodeAt(i);
  return dif === 0;
}
