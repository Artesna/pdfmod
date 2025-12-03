import { PDFDocument, rgb, StandardFonts } from 'pdf-lib';
import * as pdfjsLib from 'pdfjs-dist';
import { Annotation } from '../types';

// Configure worker. relying on CDN for the worker to avoid bundler complexity in this environment
pdfjsLib.GlobalWorkerOptions.workerSrc = `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/${pdfjsLib.version}/pdf.worker.min.js`;

export const getPDFDocument = async (data: ArrayBuffer) => {
  return await pdfjsLib.getDocument({ data }).promise;
};

export const renderPageToCanvas = async (
  pdfDoc: pdfjsLib.PDFDocumentProxy,
  pageNumber: number,
  canvas: HTMLCanvasElement,
  scale: number
) => {
  const page = await pdfDoc.getPage(pageNumber);
  const viewport = page.getViewport({ scale });

  canvas.height = viewport.height;
  canvas.width = viewport.width;

  const renderContext = {
    canvasContext: canvas.getContext('2d')!,
    viewport: viewport,
  };

  await page.render(renderContext as any).promise;
  return viewport; // Return viewport to get dimensions
};

export const extractTextFromPDF = async (pdfDoc: pdfjsLib.PDFDocumentProxy): Promise<string> => {
  let fullText = "";
  for (let i = 1; i <= pdfDoc.numPages; i++) {
    const page = await pdfDoc.getPage(i);
    const textContent = await page.getTextContent();
    const pageText = textContent.items.map((item: any) => item.str).join(' ');
    fullText += pageText + "\n\n";
  }
  return fullText;
};

const hexToRgb = (hex: string) => {
  const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
  return result ? rgb(
    parseInt(result[1], 16) / 255,
    parseInt(result[2], 16) / 255,
    parseInt(result[3], 16) / 255
  ) : rgb(0, 0, 0);
}

export const saveEditedPDF = async (
  originalPdfBytes: ArrayBuffer,
  annotations: Annotation[]
): Promise<Uint8Array> => {
  // Load the original PDF
  const pdfDoc = await PDFDocument.load(originalPdfBytes);
  
  const pages = pdfDoc.getPages();

  // Draw annotations
  for (const ann of annotations) {
    if (ann.page > pages.length) continue;
    
    const pageIndex = ann.page - 1;
    const page = pages[pageIndex];
    const { height } = page.getSize();
    
    // Select font
    let fontToEmbed;
    if (ann.fontFamily === 'Courier') fontToEmbed = StandardFonts.Courier;
    else if (ann.fontFamily === 'Times-Roman') fontToEmbed = StandardFonts.TimesRoman;
    else fontToEmbed = StandardFonts.Helvetica;

    const font = await pdfDoc.embedFont(fontToEmbed);

    // pdf-lib uses a coordinate system where (0,0) is bottom-left.
    // HTML/Canvas usually uses top-left.
    // We assume ann.y is from top-left.
    
    page.drawText(ann.text, {
      x: ann.x,
      y: height - ann.y - (ann.fontSize), // Adjust y to flip coordinate system and baseline
      size: ann.fontSize,
      font: font,
      color: hexToRgb(ann.color),
      maxWidth: page.getWidth() - ann.x - 20, // Simple wrap prevention
    });
  }

  return await pdfDoc.save();
};