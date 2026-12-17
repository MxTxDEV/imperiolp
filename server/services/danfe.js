'use strict';
const U = require('../util');

async function pdfNota({ xml, tipo, chave, situacao, resumo }) {
  if (tipo !== 'NFE') throw U.conflict('O DANFE está disponível apenas para NF-e.');
  if (resumo) throw U.conflict('Aguarde o XML completo ou importe o arquivo do fornecedor para baixar o DANFE.');
  const { danfe, gerarPdf } = await import('@sinete/da/nfe');
  let body;
  try {
    const doc = danfe(xml, { formato: 'retrato' });
    // O evento posterior não altera o XML de autorização. Marque todas as folhas.
    if (situacao === 'Cancelada' || situacao === 'Denegada') {
      for (const pg of doc.paginas) {
        pg.ops.push({ t: 'texto', x: 44, y: 182, s: situacao.toUpperCase(), fonte: 'Times-Bold',
          tamanho: 58, w: 122, cinza: 0.62, rotacao: 30 });
      }
    }
    body = Buffer.from(gerarPdf(doc));
  } catch {
    throw U.bad('Não foi possível gerar o DANFE. Confira se o XML da NF-e está completo e no padrão nacional.');
  }
  return {
    __raw: true, status: 200, body,
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="DANFE-${String(chave).replace(/[^0-9A-Za-z_-]/g, '_')}.pdf"`,
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  };
}
module.exports = { pdfNota };
