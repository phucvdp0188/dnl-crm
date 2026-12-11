/**
 * `check-storage`: thử kho file thật bằng một file giả. Kiểm đúng những điều API dựa vào, vì R2 và S3 giả
 * có thể khác nhau: chữ ký chặn sai cỡ, `If-None-Match: *` chặn ghi đè, không ký thì không đọc được.
 */
import { randomUUID } from 'node:crypto';
import { diaChi, khachS3, thongTinObject, urlKy, type CauHinhKho } from './kho-file.js';

export async function kiemKho(c: CauHinhKho, log: (dong: string) => void): Promise<boolean> {
  const khoa = `kiem-tra/${randomUUID()}.txt`;
  const noiDung = 'du lieu gia de kiem kho file';
  const headers = { 'content-type': 'text/plain; charset=utf-8', 'if-none-match': '*' };
  const put = await urlKy(c, 'PUT', khoa, 60, {
    ...headers,
    'content-length': String(Buffer.byteLength(noiDung)),
  });
  const gui = (body: string) => fetch(put, { method: 'PUT', headers, body });
  let dat = true;
  const kiem = (ten: string, ok: boolean, status: number) => {
    log(`${ok ? 'ĐẠT' : 'LỖI'}  ${ten} (HTTP ${status})`);
    dat &&= ok;
  };

  const lon = await gui(`${noiDung} dai hon`);
  kiem('từ chối nội dung khác cỡ đã ký', lon.status === 403, lon.status);
  const dung = await gui(noiDung);
  kiem('tải lên bằng URL ký sẵn', dung.ok, dung.status);
  const lai = await gui(noiDung);
  kiem('từ chối ghi đè cùng khóa', lai.status === 412, lai.status);
  const info = await thongTinObject(c, khoa);
  kiem(
    'đọc được kích thước và loại',
    info?.kich_thuoc === Buffer.byteLength(noiDung) &&
      info.content_type === headers['content-type'],
    info ? 200 : 404,
  );
  const get = await fetch(await urlKy(c, 'GET', khoa, 60));
  kiem('tải về đúng nội dung', get.ok && (await get.text()) === noiDung, get.status);
  const khongKy = await fetch(diaChi(c, khoa));
  kiem('không ký thì không đọc được (bucket private)', !khongKy.ok, khongKy.status);

  // URL tải lên không được dùng để chép object khác bằng header thêm ngoài chữ ký.
  const dich = `kiem-tra/${randomUUID()}.txt`;
  const gia = 'x'.repeat(Buffer.byteLength(noiDung));
  const chep = await fetch(
    await urlKy(c, 'PUT', dich, 60, { ...headers, 'content-length': String(gia.length) }),
    {
      method: 'PUT',
      headers: { ...headers, 'x-amz-copy-source': `/${c.bucket}/${khoa}` },
      body: gia,
    },
  );
  const saoChep = await fetch(await urlKy(c, 'GET', dich, 60));
  kiem(
    'không chép được object khác qua URL tải lên',
    !saoChep.ok || (await saoChep.text()) !== noiDung,
    chep.status,
  );

  // Chỉ xóa object kiểm tra do chính lệnh này tạo.
  for (const k of [khoa, dich]) {
    await khachS3(c)
      .fetch(diaChi(c, k), { method: 'DELETE' })
      .catch(() => undefined);
  }
  return dat;
}
