/** Máy SMTP giả tối thiểu (mặc định 127.0.0.1), không STARTTLS: nhận thư vào bộ nhớ, không chuyển đi đâu. */
import { createServer, type AddressInfo, type Socket } from 'node:net';

export interface ThuNhan {
  from: string;
  rcpt: string[];
  /** Toàn bộ phần DATA (header và thân, còn nguyên mã hóa). */
  data: string;
}

export interface SmtpGia {
  port: number;
  thu: ThuNhan[];
  /** Đặt để máy chủ từ chối người nhận; message cố ý chứa địa chỉ như máy chủ thật. */
  tuChoi: boolean;
  dong(): Promise<void>;
}

/** Giải mã `=?UTF-8?Q|B?…?=` của một header đã nối dòng. */
export function tieuDeCua(data: string): string {
  const dau = data.split('\r\n\r\n')[0]!.replace(/\r\n[ \t]+/g, ' ');
  const s = /^Subject: (.*)$/im.exec(dau)?.[1] ?? '';
  return s
    .replace(/\?=\s+=\?/g, '?==?')
    .replace(/=\?UTF-8\?([QB])\?(.*?)\?=/gi, (_, kieu: string, than: string) =>
      kieu.toUpperCase() === 'B'
        ? Buffer.from(than, 'base64').toString('utf8')
        : Buffer.from(
            than
              .replace(/_/g, ' ')
              .replace(/=([0-9A-F]{2})/gi, (_m, h: string) => String.fromCharCode(parseInt(h, 16))),
            'latin1',
          ).toString('utf8'),
    );
}

export async function taoSmtpGia(host = '127.0.0.1'): Promise<SmtpGia> {
  const sockets = new Set<Socket>();
  const gia: SmtpGia = {
    port: 0,
    thu: [],
    tuChoi: false,
    async dong() {
      for (const s of sockets) s.destroy();
      await new Promise<void>((xong) => server.close(() => xong()));
    },
  };
  const server = createServer((socket) => {
    sockets.add(socket);
    socket.on('close', () => sockets.delete(socket));
    socket.on('error', () => {});
    let dem = '';
    let trongData = false;
    let thu: ThuNhan = { from: '', rcpt: [], data: '' };
    const tra = (dong: string) => socket.write(`${dong}\r\n`);
    const diaChi = (dong: string) => /<([^>]*)>/.exec(dong)?.[1] ?? '';
    socket.setEncoding('utf8');
    socket.on('data', (khuc: string) => {
      dem += khuc;
      for (;;) {
        if (trongData) {
          const het = dem.indexOf('\r\n.\r\n');
          if (het < 0) return;
          gia.thu.push({ ...thu, data: dem.slice(0, het) });
          dem = dem.slice(het + 5);
          trongData = false;
          thu = { from: '', rcpt: [], data: '' };
          tra('250 OK');
          continue;
        }
        const i = dem.indexOf('\r\n');
        if (i < 0) return;
        const dong = dem.slice(0, i);
        dem = dem.slice(i + 2);
        const lenh = dong.slice(0, 4).toUpperCase();
        if (lenh === 'MAIL') {
          thu.from = diaChi(dong);
          tra('250 OK');
        } else if (lenh === 'RCPT') {
          if (gia.tuChoi) tra(`550 khong co hop thu ${diaChi(dong)}`);
          else {
            thu.rcpt.push(diaChi(dong));
            tra('250 OK');
          }
        } else if (lenh === 'DATA') {
          trongData = true;
          tra('354 gui noi dung');
        } else if (lenh === 'STAR') {
          tra('502 khong ho tro STARTTLS');
        } else if (lenh === 'QUIT') {
          tra('221 tam biet');
          socket.end();
        } else tra('250 OK');
      }
    });
    tra('220 smtp-gia');
  });
  await new Promise<void>((xong) => server.listen(0, host, () => xong()));
  gia.port = (server.address() as AddressInfo).port;
  return gia;
}
