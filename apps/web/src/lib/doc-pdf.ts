/** Lấy chữ kèm tọa độ từ PDF ngay trên trình duyệt (pdf.js nạp khi cần, worker đóng gói cùng web). */
import type { ManhChu } from '@dnl/domain';

export async function docPdf(file: File): Promise<ManhChu[][]> {
  const pdfjs = await import('pdfjs-dist');
  pdfjs.GlobalWorkerOptions.workerSrc = new URL(
    'pdfjs-dist/build/pdf.worker.min.mjs',
    import.meta.url,
  ).toString();
  const nap = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) });
  const doc = await nap.promise;
  try {
    const trang: ManhChu[][] = [];
    // C12 chỉ vài trang; chặn file lạ quá dài.
    for (let i = 1; i <= Math.min(doc.numPages, 10); i++) {
      const nd = await (await doc.getPage(i)).getTextContent();
      trang.push(
        nd.items.flatMap((it) =>
          'str' in it
            ? [
                {
                  s: it.str,
                  x: it.transform[4] as number,
                  y: it.transform[5] as number,
                  w: it.width,
                },
              ]
            : [],
        ),
      );
    }
    return trang;
  } finally {
    await nap.destroy();
  }
}
