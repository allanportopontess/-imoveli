/* Login (Supabase) e assinatura (Mercado Pago, via função no servidor). */
(function () {
  'use strict';
  const cfg = window.CONFIG || {};
  const CACHE = 'usucapiao-pro-assinatura';
  const ativo = !!(cfg.SUPABASE_URL && cfg.SUPABASE_ANON_KEY);
  let cliente = null, usuario = null, linha = null, avisar = () => {};

  function lerCache() {
    try { return JSON.parse(localStorage.getItem(CACHE)); } catch (e) { return null; }
  }
  async function atualizar() {
    if (!usuario) { linha = null; localStorage.removeItem(CACHE); return; }
    const { data, error } = await cliente.from('assinaturas').select('status,pago_ate').eq('user_id', usuario.id).maybeSingle();
    if (error) { // sem internet: usa a última situação conhecida deste usuário
      const c = lerCache();
      linha = c && c.uid === usuario.id ? c : null;
      return;
    }
    linha = data;
    if (data) localStorage.setItem(CACHE, JSON.stringify({ uid: usuario.id, ...data }));
    else localStorage.removeItem(CACHE);
  }
  async function chamar(acao, extra) {
    const { data, error } = await cliente.functions.invoke('assinatura', { body: { acao, ...extra } });
    if (error) {
      const corpo = await (error.context && error.context.json ? error.context.json().catch(() => null) : null);
      throw new Error((corpo && corpo.erro) || 'Não foi possível concluir. Verifique sua internet.');
    }
    return data;
  }
  const traduzir = (m) => /already registered/i.test(m) ? 'Este e-mail já tem conta. Use Entrar.'
    : /invalid login/i.test(m) ? 'E-mail ou senha incorretos.'
    : /password/i.test(m) ? 'A senha precisa ter pelo menos 6 caracteres.' : 'Não foi possível concluir. Tente novamente.';

  async function iniciar(aoMudar) {
    avisar = aoMudar;
    if (!ativo) return;
    if (!window.supabase) {
      await new Promise((ok, erro) => {
        const s = document.createElement('script');
        s.src = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/dist/umd/supabase.js';
        s.onload = ok; s.onerror = erro; document.head.appendChild(s);
      }).catch(() => {});
    }
    if (!window.supabase) { // offline: não derruba quem já é Pro
      const c = lerCache();
      if (c) { linha = c; usuario = { id: c.uid, email: '' }; avisar(); }
      return;
    }
    cliente = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY);
    usuario = (await cliente.auth.getSession()).data.session?.user || null;
    if (usuario && location.search.includes('assinatura=retorno')) await chamar('sincronizar').catch(() => {});
    await atualizar();
    avisar();
  }

  async function autenticar(metodo, email, senha) {
    if (!cliente) throw new Error('Sem conexão. Recarregue a página.');
    const { data, error } = await cliente.auth[metodo]({ email, password: senha });
    if (error) throw new Error(traduzir(error.message));
    if (!data.session) throw new Error('Confirme seu e-mail e depois clique em Entrar.');
    usuario = data.user;
    await atualizar();
    avisar();
  }

  window.Conta = {
    ativo, iniciar,
    usuario: () => usuario,
    pro: () => !!usuario && !!linha && (linha.status === 'authorized' || (!!linha.pago_ate && new Date(linha.pago_ate) > new Date())),
    renova: () => linha && linha.status === 'authorized',
    pagoAte: () => linha && linha.pago_ate,
    entrar: (e, s) => autenticar('signInWithPassword', e, s),
    cadastrar: (e, s) => autenticar('signUp', e, s),
    async sair() { await cliente.auth.signOut(); usuario = null; await atualizar(); avisar(); },
    async assinar(email) { const r = await chamar('criar', { email }); location.href = r.url; },
    async sincronizar() { await chamar('sincronizar'); await atualizar(); avisar(); },
    async cancelar() { await chamar('cancelar'); await atualizar(); avisar(); },
    async excluir() { await chamar('excluir'); await cliente.auth.signOut(); usuario = null; await atualizar(); avisar(); }
  };
})();
