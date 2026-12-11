import { jsPDF } from 'jspdf';
import html2canvas from 'html2canvas-pro';

async function waitForImages(container: HTMLElement): Promise<void> {
  const images = Array.from(container.querySelectorAll('img'));
  await Promise.all(
    images.map(async (img) => {
      if (!img.complete) {
        await new Promise<void>((resolve) => {
          const done = () => resolve();
          img.addEventListener('load', done, { once: true });
          img.addEventListener('error', done, { once: true });
        });
      }
      if (typeof img.decode === 'function') {
        await img.decode().catch(() => {});
      }
    })
  );
}

export function sanitizePdfFilename(rawName: string): string {
  const cleaned = rawName
    .trim()
    .replace(/[\\/:*?"<>|]+/g, '-')
    .replace(/\s+/g, '_')
    .replace(/-+/g, '-')
    .replace(/^[-_.]+|[-_.]+$/g, '');
  const base = cleaned || 'Embroidery_Quotation_Cost_Summary';
  return base.toLowerCase().endsWith('.pdf') ? base : `${base}.pdf`;
}

export async function exportPdfFromPages(
  container: HTMLElement,
  filename: string
): Promise<void> {
  if (typeof document !== 'undefined' && document.fonts?.ready) {
    await document.fonts.ready;
  }
  await waitForImages(container);

  const pageElements = Array.from(
    container.querySelectorAll<HTMLElement>('[data-pdf-page="true"]')
  );

  if (pageElements.length === 0) {
    throw new Error('ไม่พบหน้าเอกสารสำหรับส่งออก PDF');
  }

  const pdf = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  const pageWidthMm = 297;
  const pageHeightMm = 210;

  for (let i = 0; i < pageElements.length; i++) {
    const pageEl = pageElements[i];
    const canvas = await html2canvas(pageEl, {
      scale: 2,
      useCORS: true,
      allowTaint: true,
      backgroundColor: '#ffffff',
      logging: false,
      width: pageEl.offsetWidth,
      height: pageEl.offsetHeight,
      windowWidth: pageEl.offsetWidth,
      windowHeight: pageEl.offsetHeight,
    });

    const imgData = canvas.toDataURL('image/jpeg', 0.95);
    if (i > 0) {
      pdf.addPage('a4', 'landscape');
    }
    pdf.addImage(imgData, 'JPEG', 0, 0, pageWidthMm, pageHeightMm, undefined, 'FAST');
  }

  pdf.save(sanitizePdfFilename(filename));
}
