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
