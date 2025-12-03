import { PDFDocument, rgb, StandardFonts } from 'pdf-lib';
import * as pdfjsLib from 'pdfjs-dist';
import { Annotation } from '../types';

// Configure worker. 
const pdfjsVersion = pdfjsLib.version || '4.8.69';
pdfjsLib.GlobalWorkerOptions.workerSrc = `https://unpkg.com/pdfjs-dist@${pdfjsVersion}/build/pdf.worker.min.mjs`;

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
  return viewport; 
};

export const renderTextLayer = async (
  pdfDoc: pdfjsLib.PDFDocumentProxy,
  pageNumber: number,
  container: HTMLElement,
  scale: number
) => {
  const page = await pdfDoc.getPage(pageNumber);
  const viewport = page.getViewport({ scale });
  const textContent = await page.getTextContent();
  
  // Clear previous text layer
  container.innerHTML = '';
  
  // Set dimensions to match viewport
  container.style.width = `${viewport.width}px`;
  container.style.height = `${viewport.height}px`;
  container.style.setProperty('--scale-factor', `${scale}`);

  const lib = pdfjsLib as any;
  const TextLayerClass = lib.TextLayer || lib.default?.TextLayer;

  if (TextLayerClass) {
    const textLayer = new TextLayerClass({
      textContentSource: textContent,
      container: container,
      viewport: viewport,
    });
    await textLayer.render();
  } else if (typeof lib.renderTextLayer === 'function') {
    await lib.renderTextLayer({
      textContentSource: textContent,
      container: container,
      viewport: viewport,
    }).promise;
  }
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

    // If overlay, draw a white rectangle background to cover original text
    if (ann.isOverlay) {
        // Use annotation width/height if set (resizing), otherwise fallback to text width
        // We add small padding to ensuring complete coverage
        const bgWidth = ann.width ?? (font.widthOfTextAtSize(ann.text, ann.fontSize) + 4);
        const bgHeight = ann.height ?? (ann.fontSize + 4);
        
        // PDF-lib coordinates are from bottom-left. 
        // ann.y is distance from top.
        // If ann.x, ann.y is the top-left corner of the box:
        // rectY (bottom-left) = pageHeight - ann.y - bgHeight
        
        page.drawRectangle({
            x: ann.x,
            y: height - ann.y - bgHeight,
            width: bgWidth,
            height: bgHeight,
            color: rgb(1, 1, 1), // White redaction
        });
    }

    // Draw text
    // Adjust y to be the baseline.
    // Text starts at top-left of the box (ann.x, ann.y)
    // Baseline is roughly ann.y + fontSize (from top)
    // In PDF coords (from bottom): height - (ann.y + fontSize)
    
    page.drawText(ann.text, {
      x: ann.x + 2, // Slight padding
      y: height - ann.y - (ann.fontSize) - 2, 
      size: ann.fontSize,
      font: font,
      color: hexToRgb(ann.color),
      maxWidth: ann.width ? ann.width - 4 : undefined, // Wrap text if width is defined
      lineHeight: ann.fontSize * 1.2,
    });
  }

  return await pdfDoc.save();
};