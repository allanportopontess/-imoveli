// Rodar com: node --experimental-strip-types --test
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { aplicar, temPro, assinaturaValida } from './supabase/functions/_shared/regras.ts';

const futuro = new Date(Date.now() + 864e5).toISOString();

test('pendente não libera; autorizada libera', () => {
  assert.equal(temPro(aplicar(null, { id: 'a', status: 'pending', next_payment_date: futuro })), false);
  assert.equal(temPro(aplicar(null, { id: 'a', status: 'authorized', next_payment_date: futuro })), true);
});
test('cancelada mantém o Pro só até o fim do período pago', () => {
  const l = aplicar({ preapproval_id: 'a', status: 'authorized', pago_ate: futuro }, { id: 'a', status: 'cancelled' });
  assert.equal(temPro(l), true);
  assert.equal(temPro(l, new Date(Date.now() + 2 * 864e5)), false);
});
test('aviso de assinatura antiga não derruba a atual', () => {
  assert.equal(aplicar({ preapproval_id: 'b', status: 'authorized', pago_ate: null }, { id: 'a', status: 'cancelled' }), null);
});
test('assinatura do webhook: aceita a correta e recusa a adulterada', async () => {
  const v1 = createHmac('sha256', 'segredo').update('id:abc;request-id:r1;ts:10;').digest('hex');
  assert.equal(await assinaturaValida('segredo', `ts=10,v1=${v1}`, 'r1', 'ABC'), true);
  assert.equal(await assinaturaValida('segredo', `ts=10,v1=${v1}`, 'r1', 'outro'), false);
  assert.equal(await assinaturaValida('', `ts=10,v1=${v1}`, 'r1', 'abc'), false);
});
