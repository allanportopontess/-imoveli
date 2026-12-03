#!/usr/bin/env node
// Mede uma landing page no celular e no desktop e grava capturas + dados.json.
// Uso: node capturar.js <url> [--saida pasta] [--utm "utm_source=meta&utm_content=v1_adv"]
const { chromium, devices } = require('playwright');
const fs = require('fs');
const path = require('path');

const args = process.argv.slice(2);
const url0 = args.find(a => /^https?:/.test(a));
if (!url0) { console.error('Uso: node capturar.js <url> [--saida pasta] [--utm "a=b&c=d"]'); process.exit(1); }
const opt = (n, d) => { const i = args.indexOf('--' + n); return i >= 0 ? args[i + 1] : d; };
const utm = opt('utm', '');
const url = utm ? url0 + (url0.includes('?') ? '&' : '?') + utm : url0;
const saida = path.resolve(opt('saida', 'analise-lp'));
fs.mkdirSync(saida, { recursive: true });

const VH = 844;
const RISCO = [
  ['promessa de renda', /\b(ganhe|ganhar|fature|faturar|faturou|faturamento|renda extra|lucro|lucre|enriquec|milion[aá]ri|ficar rico|dinheiro f[aá]cil|sem esfor[cç]o|renda passiva)\b/gi],
  ['garantia de resultado', /\b(garantido|garantimos|resultado garantido|100% garantid|certeza de)\b/gi],
  ['saúde/estética', /\b(emagre[cç]|cura|curar|tratamento milagroso|perca \d+ ?kg|rejuvenesc)\b/gi],
  ['urgência/escassez', /\b(últimas vagas|últimas unidades|só hoje|termina hoje|acaba hoje|prorrogad|vagas limitadas|esgotando)\b/gi],
  ['atributo pessoal', /\b(você (está|tá) (endividad|obes|gord|depress|sozinh|desempregad))/gi],
];

(async () => {
  const browser = await chromium.launch();
  const dados = { url, data: new Date().toISOString() };

  async function medir(label, ctxOpts, vh) {
    const ctx = await browser.newContext(ctxOpts);
    const page = await ctx.newPage();
    const cdp = await ctx.newCDPSession(page);
    await cdp.send('Network.enable');
    const reqs = {}; const fin = [];
    cdp.on('Network.responseReceived', e => { reqs[e.requestId] = { url: e.response.url, type: e.type, status: e.response.status }; });
    cdp.on('Network.loadingFinished', e => { const r = reqs[e.requestId]; if (r) fin.push({ ...r, bytes: e.encodedDataLength }); });
    const scripts = [];
    page.on('request', r => { if (r.resourceType() === 'script') scripts.push(r.url()); });
    const t0 = Date.now();
    await page.goto(url, { waitUntil: 'networkidle', timeout: 60000 }).catch(() => {});
    const carregou = Date.now() - t0;
    await page.waitForTimeout(1200);
    const bytesPrimeira = fin.reduce((s, r) => s + r.bytes, 0);

    // fecha banner de cookies (recusa primeiro) sem sair da página
    let banner = false;
    for (const rx of [/^\s*(recusar|rejeitar|negar|n[aã]o aceitar)/i, /^\s*(aceitar|concordo|entendi|ok|fechar)\b/i]) {
      const b = page.getByRole('button', { name: rx });
      if (await b.count()) { banner = true; await b.first().click().catch(() => {}); await page.waitForTimeout(400); break; }
    }
    await page.screenshot({ path: path.join(saida, `${label}_primeira_tela.png`), timeout: 90000, animations: 'disabled' }).catch(e => console.error('aviso: captura da primeira tela falhou:', e.message.split('\n')[0]));

    // rola a página inteira (lazy load) e mede
    await page.evaluate(async () => {
      for (let y = 0; y < document.body.scrollHeight; y += 700) { window.scrollTo(0, y); await new Promise(r => setTimeout(r, 140)); }
      window.scrollTo(0, 0);
    });
    await page.waitForTimeout(800);
    const bytesTotal = fin.reduce((s, r) => s + r.bytes, 0);
    const tipos = {};
    fin.forEach(r => { tipos[r.type] = (tipos[r.type] || 0) + r.bytes; });
    const maiores = [...fin].sort((a, b) => b.bytes - a.bytes).slice(0, 5).map(r => ({ url: r.url.slice(0, 110), tipo: r.type, kb: Math.round(r.bytes / 1024) }));

    const info = await page.evaluate((vh) => {
      const abs = el => { const r = el.getBoundingClientRect(); return { y: Math.round(r.top + scrollY), h: Math.round(r.height), top: r.top, bottom: r.bottom }; };
      const vis = el => { const s = getComputedStyle(el); const r = el.getBoundingClientRect(); return s.display !== 'none' && s.visibility !== 'hidden' && r.width > 0 && r.height > 0; };
      const H = document.documentElement.scrollHeight;
      const heads = [...document.querySelectorAll('h1,h2,h3')].filter(h => vis(h) && h.innerText.trim())
        .map(h => ({ tag: h.tagName, tela: +(abs(h).y / vh).toFixed(1), texto: h.innerText.replace(/\s+/g, ' ').trim().slice(0, 120) }));
      const verbos = /(quero|comprar|compre|garantir|garanta|acessar|acesse|come[cç]ar|comece|assinar|inscrever|reservar|falar|chamar|solicitar|or[cç]amento|baixar|receber|agendar|cadastr|enviar|whatsapp|clique)/i;
      const ctas = [...document.querySelectorAll('a,button,[role=button],input[type=submit]')]
        .filter(e => vis(e)).map(e => ({ e, t: (e.innerText || e.value || '').replace(/\s+/g, ' ').trim() }))
        .filter(x => x.t.length > 2 && x.t.length < 70 && (verbos.test(x.t) || /btn|button|cta/i.test(x.e.className || '')))
        .map(x => { const href = (x.e.href || ''); const compra = /hotmart|kiwify|eduzz|monetizze|stripe|mercadopago|ticto|cakto|yampi|pay\./i.test(href) || /(quero|comprar|compre|garantir|garanta|assinar|inscrev|adquirir|acessar agora)/i.test(x.t);
          return { tela: +(abs(x.e).y / vh).toFixed(1), texto: x.t, href: href.slice(0, 90), tipo: compra ? 'compra' : 'navegacao' }; });
      const texto = document.body.innerText;
      const precos = [];
      document.querySelectorAll('body *').forEach(n => {
        if (n.children.length === 0 && vis(n) && /R\$\s?\d|\b\d+\s?x\s?de\s?R?\$?\s?\d|por apenas|\bUS\$/i.test(n.innerText || '')) precos.push({ tela: +(abs(n).y / vh).toFixed(1), texto: n.innerText.replace(/\s+/g, ' ').trim().slice(0, 60) });
      });
      // texto visível na primeira tela
      const acima = [...document.querySelectorAll('h1,h2,p,li,span,a,button')].filter(e => {
        if (!vis(e) || e.children.length > 0) return false; const r = e.getBoundingClientRect();
        return r.top >= 0 && r.bottom <= vh && (e.innerText || '').trim().length > 2; }).map(e => e.innerText.trim());
      const imgs = [...document.images];
      const meta = n => (document.querySelector(`meta[name="${n}"],meta[property="${n}"]`) || {}).content || null;
      const g = window;
      return {
        altura_px: H, telas: +(H / vh).toFixed(1),
        h1: (document.querySelector('h1') || {}).innerText || null,
        titulo_aba: document.title, meta_description: meta('description'), og_image: !!meta('og:image'), viewport: meta('viewport'),
        headings: heads, ctas, precos,
        primeira_tela_texto: [...new Set(acima)].join(' | ').slice(0, 700),
        imagens: { total: imgs.length, sem_alt: imgs.filter(i => !i.alt).length, sem_lazy_abaixo_da_dobra: imgs.filter(i => i.loading !== 'lazy' && i.getBoundingClientRect().top > vh * 1.5).length },
        video: { video: document.querySelectorAll('video').length, iframe_video: [...document.querySelectorAll('iframe')].filter(f => /youtube|vimeo|wistia|vturb|panda|player/i.test(f.src)).length },
        formularios: { forms: document.forms.length, campos: document.querySelectorAll('form input:not([type=hidden]),form select,form textarea').length },
        rolagem_lateral: document.documentElement.scrollWidth > innerWidth,
        sinais_de_confianca: {
          registro_profissional: /\b(CAU|CREA|CRM|CRP|OAB|CRO|CRN)\s?[A-Z]?\d/.test(texto), cnpj: /\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2}/.test(texto),
          garantia: /garantia|reembolso|devolu[cç][aã]o/i.test(texto), depoimentos: /depoimento|avalia[cç][oõ]es|o que (dizem|falam)|alunos|clientes/i.test(texto),
          politica_privacidade: /privacidade/i.test(texto), termos: /termos de uso/i.test(texto), whatsapp: !!document.querySelector('a[href*="wa.me"],a[href*="whatsapp"]'),
          aviso_de_resultados: /resultados? (podem )?variar|n[aã]o (garante|garantimos)|sem promessa/i.test(texto) },
        urgencia: { contagem_regressiva: /\d+\s*(dias?|d)\b.*\d+\s*(h|horas?)\b.*\d+\s*(min|m)\b/is.test(texto.slice(0, 600)) || /termina em/i.test(texto), escassez: /vagas|últimas|restam/i.test(texto) },
        rastreamento: { fbq: typeof g.fbq === 'function', gtag: typeof g.gtag === 'function', gtm: !!g.google_tag_manager, clarity: typeof g.clarity === 'function', hotjar: typeof g.hj === 'function', tiktok: typeof g.ttq === 'object' },
        links_checkout: [...new Set([...document.querySelectorAll('a')].map(a => a.href).filter(h => /hotmart|kiwify|eduzz|monetizze|stripe|mercadopago|pagar\.me|ticto|cakto|yampi|wa\.me/i.test(h)))].slice(0, 5),
        texto_completo: texto,
      };
    }, vh);

    const texto = info.texto_completo; delete info.texto_completo;
    fs.writeFileSync(path.join(saida, `${label}_texto.txt`), texto);
    const palavras = texto.split(/\s+/).filter(Boolean).length;
    const risco = [];
    for (const [nome, rx] of RISCO) { const m = texto.match(rx); if (m) risco.push({ tipo: nome, ocorrencias: [...new Set(m.map(x => x.toLowerCase()))].slice(0, 6) }); }
    const compra = info.ctas.filter(c => c.tipo === 'compra');
    const primeiroCta = compra.length ? Math.min(...compra.map(c => c.tela)) : null;
    const primeiroNav = info.ctas.length ? Math.min(...info.ctas.map(c => c.tela)) : null;
    const primeiroPreco = info.precos.length ? Math.min(...info.precos.map(p => p.tela)) : null;
    const utmNoCheckout = info.links_checkout.filter(l => /utm_|src=|sck=/.test(l)).length;

    // contact sheet: telas de 844px lado a lado (8 por folha), em HTML renderizado
    const tiles = [];
    const n = Math.min(Math.ceil(info.altura_px / vh), 40);
    for (let i = 0; i < n; i++) {
      await page.evaluate(y => window.scrollTo(0, y), i * vh); await page.waitForTimeout(220);
      try { tiles.push((await page.screenshot({ type: 'jpeg', quality: 55, timeout: 90000, animations: 'disabled' })).toString('base64')); } catch (e) { console.error('aviso: tela', i + 1, 'não capturada'); }
    }
    const w = ctxOpts.viewport.width;
    for (let s = 0; s * 8 < tiles.length; s++) {
      const grupo = tiles.slice(s * 8, s * 8 + 8);
      const html = `<body style="margin:0;background:#333;display:flex;gap:6px;padding:6px;font:12px sans-serif;color:#fff">` +
        grupo.map((b, i) => `<div><div style="padding:2px">tela ${s * 8 + i + 1}</div><img style="width:${Math.round(w * 0.55)}px;display:block" src="data:image/jpeg;base64,${b}"></div>`).join('') + '</body>';
      const p2 = await ctx.newPage(); await p2.setViewport?.call(p2, { width: 10, height: 10 }).catch(() => {});
      await p2.setViewportSize({ width: Math.round((w * 0.55 + 6) * grupo.length + 12), height: Math.round(vh * 0.55 + 40) });
      await p2.setContent(html); await p2.waitForTimeout(300);
      await p2.screenshot({ path: path.join(saida, `${label}_telas_${s + 1}.jpg`), type: 'jpeg', quality: 70 });
      await p2.close();
    }
    await ctx.close();
    return {
      ...info, palavras, tempo_carregamento_ms: carregou, banner_de_cookies: banner,
      peso: { primeira_tela_mb: +(bytesPrimeira / 1048576).toFixed(2), total_mb: +(bytesTotal / 1048576).toFixed(2), por_tipo_kb: Object.fromEntries(Object.entries(tipos).map(([k, v]) => [k, Math.round(v / 1024)])), maiores },
      primeiro_botao_de_compra_tela: primeiroCta, primeiro_link_ou_botao_qualquer_tela: primeiroNav, primeiro_valor_em_reais_tela: primeiroPreco, links_checkout_com_utm: utmNoCheckout,
      risco_de_politica: risco,
    };
  }

  dados.mobile = await medir('mobile', { ...devices['iPhone 13'], viewport: { width: 390, height: VH } }, VH);
  dados.desktop = await medir('desktop', { viewport: { width: 1280, height: 800 } }, 800);
  await browser.close();
  fs.writeFileSync(path.join(saida, 'dados.json'), JSON.stringify(dados, null, 1));
  const m = dados.mobile;
  console.log(`OK ${url}\n  pasta: ${saida}\n  celular: ${m.telas} telas | ${m.peso.total_mb} MB (1ª tela ${m.peso.primeira_tela_mb} MB) | 1º botão de compra na tela ${m.primeiro_botao_de_compra_tela} | 1º valor em R$ na tela ${m.primeiro_valor_em_reais_tela} (pode ser dado de prova, confira)\n  h1: ${m.h1}`);
})().catch(e => { console.error('ERRO', e.message); process.exit(1); });
