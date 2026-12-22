/** Vẽ ảnh QR (SVG) từ chuỗi nội dung; chạy tại chỗ, không gọi dịch vụ ngoài (như `Qr.js`, cùng thư viện). */
import qrcode from 'qrcode-generator';

/** SVG thuần (không thuộc tính script), mức sửa lỗi M như hệ cũ; nền trắng để máy quét đọc được. */
export function veQrSvg(payload: string, o: { cell?: number; le?: number } = {}): string {
  const q = qrcode(0, 'M');
  q.addData(payload, 'Byte');
  q.make();
  const n = q.getModuleCount();
  const cell = o.cell ?? 4;
  const le = o.le ?? 4;
  const kich = (n + 2 * le) * cell;
  let d = '';
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (q.isDark(r, c)) d += `M${(c + le) * cell} ${(r + le) * cell}h${cell}v${cell}h-${cell}z`;
    }
  }
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${kich} ${kich}" width="${kich}" height="${kich}" shape-rendering="crispEdges">` +
    `<rect width="100%" height="100%" fill="#fff"/><path d="${d}" fill="#000"/></svg>`
  );
}
