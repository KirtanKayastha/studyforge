import { PDFParse } from 'pdf-parse';
import { MAX_PDF_PAGES, type Source } from './study';

export async function extractPdf(data: Uint8Array): Promise<Source[]> {
  const parser = new PDFParse({ data, isEvalSupported: false, stopAtErrors: true });
  try {
    const info = await parser.getInfo();
    if (info.total > MAX_PDF_PAGES) throw new Error('Use a PDF with 120 pages or fewer.');
    const result = await parser.getText();
    const pages = result.pages
      .map(({ num, text }) => ({ id: 'p' + num, label: 'Page ' + num, text: text.trim() }))
      .filter((p) => p.text);
    if (pages.reduce((sum, page) => sum + page.text.length, 0) < 20) {
      throw new Error(
        'This PDF has very little selectable text. Paste your notes to use a scan or image-only PDF.',
      );
    }
    if (pages.reduce((sum, page) => sum + page.text.length, 0) > 270_000)
      throw new Error('This PDF has too much text to process at once. Upload a shorter excerpt.');
    return pages;
  } finally {
    await parser.destroy();
  }
}
