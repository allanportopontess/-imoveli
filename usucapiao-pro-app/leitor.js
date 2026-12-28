/*
 * Extrai texto de PDF e de foto (OCR) dentro do próprio navegador.
 * O documento do cliente não é enviado a nenhum servidor; só as bibliotecas são baixadas.
 */
(function () {
  'use strict';

  const CDN = 'https://cdn.jsdelivr.net/npm/';
  const PDFJS = CDN + 'pdfjs-dist@4.10.38/build/pdf.min.mjs';
  const PDFJS_WORKER = CDN + 'pdfjs-dist@4.10.38/build/pdf.worker.min.mjs';
  const TESSERACT = CDN + 'tesseract.js@5.1.1/dist/tesseract.min.js';
  const MAX_PAGINAS = 30;
  const MAX_MB = 25;

  function carregarScript(src) {
    return new Promise((ok, erro) => {
      const s = document.createElement('script');
      s.src = src;
      s.onload = ok;
      s.onerror = () => { s.remove(); erro(new Error('Sem internet para baixar o leitor. Tente novamente.')); };
      document.head.appendChild(s);
    });
  }

  async function criarOcr(avisar) {
    if (!window.Tesseract) await carregarScript(TESSERACT);
    avisar('Preparando leitura em português (a primeira vez demora mais)…');
    return window.Tesseract.createWorker('por');
  }

  async function lerPdf(arquivo, avisar) {
    const pdfjs = await import(PDFJS);
    // O worker vem de outro domínio: é carregado por um arquivo local temporário.
    const blob = new Blob([`import "${PDFJS_WORKER}";`], { type: 'text/javascript' });
    pdfjs.GlobalWorkerOptions.workerSrc = URL.createObjectURL(blob);
    const doc = await pdfjs.getDocument({ data: await arquivo.arrayBuffer() }).promise;
    const total = Math.min(doc.numPages, MAX_PAGINAS);
    const textos = [];
    let ocr = null;
    try {
      for (let n = 1; n <= total; n++) {
        avisar(`Lendo página ${n} de ${total}…`);
        const pagina = await doc.getPage(n);
        const conteudo = await pagina.getTextContent();
        let texto = conteudo.items.map((i) => i.str + (i.hasEOL ? '\n' : ' ')).join('').trim();
        if (texto.length < 30) { // página escaneada: usa OCR
          const vista = pagina.getViewport({ scale: 2 });
          const tela = document.createElement('canvas');
          tela.width = vista.width;
          tela.height = vista.height;
          await pagina.render({ canvasContext: tela.getContext('2d'), viewport: vista }).promise;
          ocr = ocr || await criarOcr(avisar);
          avisar(`Lendo imagem da página ${n} de ${total}…`);
          texto = (await ocr.recognize(tela)).data.text;
        }
        textos.push(texto);
      }
    } finally {
      if (ocr) await ocr.terminate();
    }
    return { texto: textos.join('\n'), cortado: doc.numPages > MAX_PAGINAS ? MAX_PAGINAS : 0 };
  }

  async function lerImagem(arquivo, avisar) {
    const ocr = await criarOcr(avisar);
    try {
      avisar('Lendo a imagem…');
      return { texto: (await ocr.recognize(arquivo)).data.text, cortado: 0 };
    } finally {
      await ocr.terminate();
    }
  }

  /** Recebe um File e devolve { texto, cortado }. */
  async function lerArquivo(arquivo, avisar) {
    if (arquivo.size > MAX_MB * 1024 * 1024) throw new Error(`Arquivo maior que ${MAX_MB} MB.`);
    const nome = arquivo.name.toLowerCase();
    if (arquivo.type === 'application/pdf' || nome.endsWith('.pdf')) return lerPdf(arquivo, avisar);
    if (arquivo.type.startsWith('image/')) return lerImagem(arquivo, avisar);
    if (arquivo.type.startsWith('text/') || nome.endsWith('.txt')) return { texto: await arquivo.text(), cortado: 0 };
    throw new Error('Formato não aceito. Envie PDF, foto (JPG/PNG) ou texto.');
  }

  window.Leitor = { lerArquivo };
})();
