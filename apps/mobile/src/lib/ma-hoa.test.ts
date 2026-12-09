import { describe, expect, it } from 'vitest';
import { khoHangDoiBoNho } from './hang-doi';
import { khoMaHoa, laFileMaHoa, sangBase64, taoMaHoa, tuBase64 } from './ma-hoa';

const randomBytes = (n: number) => globalThis.crypto.getRandomValues(new Uint8Array(n));
const khoa = () => new Uint8Array(randomBytes(32));
const dung = (k = khoa()) =>
  taoMaHoa({ layKhoa: async () => k, ngauNhien: (n) => new Uint8Array(randomBytes(n)) });

describe('base64', () => {
  it('khứ hồi mọi độ dài', () => {
    for (let n = 0; n < 40; n++) {
      const b = new Uint8Array(randomBytes(n));
      expect([...tuBase64(sangBase64(b))!]).toEqual([...b]);
    }
    expect(sangBase64(new TextEncoder().encode('Man'))).toBe('TWFu');
  });
  it('chuỗi sai trả null', () => {
    expect(tuBase64('abc')).toBeNull();
    expect(tuBase64('@@@@')).toBeNull();
  });
});

describe('mã hóa file', () => {
  it('khứ hồi tiếng Việt và JSON, bản mã không chứa bản rõ', async () => {
    const mh = dung();
    const ro = JSON.stringify({ ten: 'Nguyễn Văn Á', sdt: '0901234567' });
    const ma = await mh.ma(ro);
    expect(ma).not.toContain('0901234567');
    expect(ma).not.toContain('Nguy');
    expect(await mh.giai(ma)).toBe(ro);
  });
  it('mỗi lần mã hóa dùng nonce mới', async () => {
    const mh = dung();
    expect(await mh.ma('a')).not.toBe(await mh.ma('a'));
  });
  it('sai khóa, bị sửa, hoặc quá ngắn thì null', async () => {
    const ma = await dung().ma('bí mật');
    expect(await dung().giai(ma)).toBeNull();
    const k = khoa();
    const mh = dung(k);
    const m = await mh.ma('bí mật');
    const b = tuBase64(m)!;
    b[b.length - 1]! ^= 1;
    expect(await mh.giai(sangBase64(b))).toBeNull();
    expect(await mh.giai('QQ==')).toBeNull();
    expect(await mh.giai('không phải base64')).toBeNull();
  });
});

describe('kho mã hóa', () => {
  it('ghi rồi đọc; file bên dưới không đọc được; rỗng giữ nguyên rỗng', async () => {
    const goc = khoHangDoiBoNho();
    const kho = khoMaHoa(goc, dung());
    expect(await kho.doc()).toBeNull();
    await kho.ghi('{"khach":"A"}');
    expect(goc.gia_tri()).not.toContain('khach');
    expect(await kho.doc()).toBe('{"khach":"A"}');
    await kho.ghi('');
    expect(goc.gia_tri()).toBe('');
    expect(await kho.doc()).toBe('');
  });
  it('file cũ chưa mã hóa hoặc khác khóa đọc ra null', async () => {
    const goc = khoHangDoiBoNho('{"v":1,"muc":[]}');
    expect(await khoMaHoa(goc, dung()).doc()).toBeNull();
    const a = khoMaHoa(khoHangDoiBoNho(), dung());
    await a.ghi('x');
  });
});

describe('lỗi lấy khóa khác với không giải được', () => {
  const khoaLoi = () =>
    taoMaHoa({
      layKhoa: async () => {
        throw new Error('SecureStore tạm thời không đọc được');
      },
      ngauNhien: (n) => new Uint8Array(randomBytes(n)),
    });

  it('giai và ma ném lỗi lấy khóa, không trả null', async () => {
    const ma = await dung().ma('x');
    await expect(khoaLoi().giai(ma)).rejects.toThrow('SecureStore');
    await expect(khoaLoi().ma('x')).rejects.toThrow('SecureStore');
  });

  it('kho: file thật + lỗi khóa → doc ném (người gọi không được coi là kho trống)', async () => {
    const goc = khoHangDoiBoNho();
    await khoMaHoa(goc, dung()).ghi('{"muc":[1]}');
    await expect(khoMaHoa(goc, khoaLoi()).doc()).rejects.toThrow();
    expect(goc.gia_tri()).not.toBe('');
  });

  it('chuỗi sai định dạng thì null mà không cần khóa', async () => {
    expect(await khoaLoi().giai('không phải base64')).toBeNull();
  });
});

describe('nhận diện file mã hóa', () => {
  it('file mã hóa của app: đúng; JSON thường của PR #32, rỗng, hỏng: sai', async () => {
    expect(laFileMaHoa(await dung().ma('{"v":1,"muc":[]}'))).toBe(true);
    expect(laFileMaHoa('{"v":1,"muc":[{"id":"a"}]}')).toBe(false);
    expect(laFileMaHoa('')).toBe(false);
    expect(laFileMaHoa('QQ==')).toBe(false);
    expect(laFileMaHoa(sangBase64(new Uint8Array(80).fill(7)))).toBe(false); // sai byte phiên bản
  });
});
