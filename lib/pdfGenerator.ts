import { chromium } from 'playwright';
import { renderResourcePdfHtml, type PDFContent } from './resourcePdfHtml';

export type { PDFContent };
export { convertMarkdownToHTML, renderResourcePdfHtml } from './resourcePdfHtml';

export async function generateResourcePDF(
  resource: PDFContent
): Promise<Buffer> {
  const browser = await chromium.launch();
  try {
    // No script execution and no network requests: the PDF is static HTML.
    const page = await browser.newPage({ javaScriptEnabled: false });
    await page.route('**/*', (route) => route.abort());
    await page.setContent(renderResourcePdfHtml(resource));

    const pdfBuffer = await page.pdf({
      format: 'A4',
      margin: {
        top: '20mm',
        right: '15mm',
        bottom: '30mm',
        left: '15mm',
      },
      printBackground: true,
      displayHeaderFooter: true,
      headerTemplate: '<div></div>',
      footerTemplate: `
        <div style="font-size: 10px; color: #888; text-align: center; width: 100%; border-top: 1px solid #ddd; padding-top: 5px;">
          Gerado em ${new Date().toLocaleDateString('pt-BR')} | Almanaque da Fala | www.almanaquedafala.com.br
        </div>
      `,
    });

    return Buffer.from(pdfBuffer);
  } finally {
    await browser.close();
  }
}

