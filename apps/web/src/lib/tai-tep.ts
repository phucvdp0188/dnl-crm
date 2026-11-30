import { LoiApi, thanhLoi } from './api';

export const LOI_NHAN_PDF =
  'Không nhận được file PDF. Kiểm tra mạng rồi thử lại. Nếu máy có trình tải file (ví dụ Internet Download Manager), hãy tắt tính năng bắt file của nó cho trang này.';

/**
 * Tải PDF, mọi lỗi đều ra câu tiếng Việt. Trình tải file có thể giành lấy phản hồi: lệnh gọi bị
 * ngắt, hoặc trả về phản hồi 204 / rỗng.
 */
export async function docPdf(goi: () => Promise<Response>): Promise<Blob> {
  const loiNhan = () => new LoiApi(0, 'khong_nhan_pdf', LOI_NHAN_PDF);
  let res: Response;
  let tep: Blob | undefined;
  try {
    res = await goi();
    if (res.ok) tep = await res.blob();
  } catch {
    throw loiNhan();
  }
  if (!res.ok) throw thanhLoi(await res.json().catch(() => null), res.status);
  if (!tep?.size) throw loiNhan();
  return tep;
}

/**
 * PDF nội bộ cần Bearer nên không mở thẳng bằng link. Cửa sổ được mở ngay trong lúc bấm (trình
 * duyệt chặn nếu mở sau khi chờ tải); bị chặn thì tải file xuống.
 */
export async function moPdf(tai: () => Promise<Blob>, ten: string): Promise<void> {
  const cuaSo = window.open('', '_blank');
  try {
    const url = URL.createObjectURL(await tai());
    if (cuaSo) {
      cuaSo.opener = null;
      cuaSo.location.href = url;
    } else {
      const a = document.createElement('a');
      a.href = url;
      a.download = ten;
      a.click();
    }
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  } catch (e) {
    cuaSo?.close();
    throw e;
  }
}
