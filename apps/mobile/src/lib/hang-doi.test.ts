import { describe, expect, it } from 'vitest';
import {
  doiTuong,
  khoHangDoiBoNho,
  lichThuLai,
  sinhKhoaMoi,
  taoHangDoi,
  type KetQuaGui,
  type Muc,
  type ThaoTac,
} from './hang-doi';

let dem = 0; // dùng chung giữa các lần dựng để id không trùng như UUID thật

function dung(tuyChon: { nguoi?: string | null; kho?: ReturnType<typeof khoHangDoiBoNho> } = {}) {
  const kho = tuyChon.kho ?? khoHangDoiBoNho();
  const nguoi = { v: tuyChon.nguoi === undefined ? 'u1' : tuyChon.nguoi };
  const gio = { v: 1000 };
  const khoLucGui: (string | null)[] = [];
  const daGui: Muc[] = [];
  const traLoi: KetQuaGui[] = [];
  const hq = taoHangDoi({
    kho,
    nguoiHienTai: () => nguoi.v,
    sinhKhoa: () => `khoa-${++dem}-xxxxxxxx`,
    bayGio: () => gio.v,
    gui: async (m) => {
      daGui.push(structuredClone(m));
      khoLucGui.push(kho.gia_tri());
      return traLoi.shift() ?? { kq: 'xong' };
    },
  });
  return { hq, kho, nguoi, daGui, traLoi, gio, khoLucGui };
}

const tick = (id = 'v1', item_id = 'i1', xong = true): ThaoTac => ({
  loai: 'tick_checklist',
  id,
  item_id,
  xong,
});
const trangThai = (id = 'v1', t = 'dang_lam'): ThaoTac => ({
  loai: 'doi_trang_thai_viec',
  id,
  trang_thai: t,
});

describe('hàng đợi ghi', () => {
  it('trực tuyến: gửi ngay, xong thì hàng đợi rỗng', async () => {
    const { hq, daGui } = dung();
    expect(await hq.xepHang(tick())).toEqual({ kq: 'xong' });
    expect(daGui).toHaveLength(1);
    expect(hq.doc().muc).toHaveLength(0);
  });

  it('mất mạng: giữ mục, lưu xuống kho, gửi lại cùng Idempotency-Key và không trùng', async () => {
    const { hq, kho, daGui, traLoi } = dung();
    traLoi.push({ kq: 'mang' });
    expect(await hq.xepHang(tick())).toEqual({ kq: 'cho' });
    expect(hq.doc().muc).toHaveLength(1);
    expect(kho.gia_tri()).toContain('tick_checklist');
    await hq.xa();
    expect(daGui).toHaveLength(2);
    expect(daGui[1]!.khoa).toBe(daGui[0]!.khoa);
    expect(hq.doc().muc).toHaveLength(0);
  });

  it('khởi động lại giữa chừng: nạp từ kho, vẫn cùng key, chỉ gửi mục của người đang đăng nhập', async () => {
    const a = dung();
    a.traLoi.push({ kq: 'mang' });
    await a.hq.xepHang(tick());
    const khoa = a.hq.doc().muc[0]!.khoa;

    const b = dung({ kho: a.kho });
    await b.hq.nap();
    expect(b.hq.doc().muc).toHaveLength(1);
    await b.hq.xa();
    expect(b.daGui[0]!.khoa).toBe(khoa);
    expect(b.hq.doc().muc).toHaveLength(0);
  });

  it('mục của người khác không bị gửi và còn nguyên sau khi người này thêm mục', async () => {
    const a = dung({ nguoi: 'u1' });
    a.traLoi.push({ kq: 'mang' });
    await a.hq.xepHang(tick());
    const d = dung({ kho: khoHangDoiBoNho(a.kho.gia_tri()), nguoi: 'u2' });
    await d.hq.nap();
    await d.hq.xepHang(tick('v2'));
    expect(d.daGui.map((m) => m.user_id)).toEqual(['u2']);
    expect(d.hq.doc().muc.filter((m) => m.user_id === 'u1')).toHaveLength(1);
  });

  it('dừng ở mục mất mạng và giữ thứ tự: không gửi mục sau khi mục trước chưa tới', async () => {
    const { hq, daGui, traLoi } = dung();
    const itemDaGui = () => daGui.map((m) => (m.thao_tac as { item_id: string }).item_id);
    traLoi.push({ kq: 'mang' }, { kq: 'mang' });
    await hq.xepHang(tick('v1', 'i1'));
    await hq.xepHang(tick('v1', 'i2'));
    expect(itemDaGui()).toEqual(['i1', 'i1']);
    expect(hq.doc().muc).toHaveLength(2);
    await hq.xa();
    expect(itemDaGui()).toEqual(['i1', 'i1', 'i1', 'i2']);
    expect(hq.doc().muc).toHaveLength(0);
  });

  it('server nhận rồi nhưng response mất: gửi lại cùng key, replay vẫn là thành công', async () => {
    const { hq, daGui, traLoi } = dung();
    traLoi.push({ kq: 'mang' }, { kq: 'xong' });
    await hq.xepHang(trangThai(), 3);
    await hq.xa();
    expect(daGui.map((m) => m.khoa)).toEqual([daGui[0]!.khoa, daGui[0]!.khoa]);
    expect(hq.doc().muc).toHaveLength(0);
  });

  it('lần gửi đầu bị từ chối ngay: báo lỗi tại chỗ, không giữ lại', async () => {
    const { hq, traLoi } = dung();
    traLoi.push({ kq: 'loi', status: 422, thong_diep: 'Cần xong checklist.' });
    expect(await hq.xepHang(trangThai('v1', 'hoan_thanh'), 2)).toEqual({
      kq: 'loi',
      thong_diep: 'Cần xong checklist.',
      xung_dot: false,
    });
    expect(hq.doc().muc).toHaveLength(0);
  });

  it('409/428 ngay khi đang xem: báo xung đột', async () => {
    const { hq, traLoi } = dung();
    traLoi.push({ kq: 'loi', status: 409, thong_diep: 'Đã có người sửa.' });
    expect(await hq.xepHang(trangThai(), 2)).toMatchObject({ kq: 'loi', xung_dot: true });
  });

  it('bị từ chối khi gửi nền: giữ lại ở trạng thái lỗi/xung đột, không xóa im lặng', async () => {
    const { hq, daGui, traLoi } = dung();
    traLoi.push({ kq: 'mang' });
    await hq.xepHang(trangThai('v1'), 5);
    traLoi.push({ kq: 'loi', status: 409, thong_diep: 'Đã có người sửa.' });
    await hq.xa();
    const m = hq.doc().muc[0]!;
    expect(m.trang_thai).toBe('xung_dot');
    expect(m.thong_diep).toBe('Đã có người sửa.');
    // Không tự gửi lại.
    await hq.xa();
    expect(daGui).toHaveLength(2);
  });

  it('áp lại sau xung đột: lấy phiên bản mới nhất, cùng key, rồi xong', async () => {
    const { hq, daGui, traLoi } = dung();
    traLoi.push({ kq: 'mang' });
    await hq.xepHang(trangThai('v1'), 5);
    traLoi.push({ kq: 'loi', status: 428, thong_diep: 'x' });
    await hq.xa();
    const id = hq.doc().muc[0]!.id;
    await hq.apLai(id);
    expect(daGui.at(-1)!.if_match).toBe('moi_nhat');
    expect(daGui.at(-1)!.khoa).toBe(daGui[0]!.khoa);
    expect(hq.doc().muc).toHaveLength(0);
  });

  it('bỏ một mục chỉ khi người dùng chọn', async () => {
    const { hq, traLoi } = dung();
    traLoi.push({ kq: 'mang' });
    await hq.xepHang(tick());
    await hq.bo(hq.doc().muc[0]!.id);
    expect(hq.doc().muc).toHaveLength(0);
  });

  it('mục lỗi không chặn mục sau; thành công cập nhật If-Match của mục chờ cùng việc', async () => {
    const { hq, daGui, traLoi } = dung();
    traLoi.push({ kq: 'mang' });
    await hq.xepHang(tick('v1', 'i1'), null);
    traLoi.push({ kq: 'mang' });
    await hq.xepHang(trangThai('v1', 'dang_lam'), 4);
    traLoi.length = 0;
    traLoi.push({ kq: 'xong', version: 5 }, { kq: 'xong', version: 6 });
    await hq.xa();
    const gui = daGui.filter((m) => m.thao_tac.loai === 'doi_trang_thai_viec').at(-1)!;
    expect(gui.if_match).toBe(5);
    expect(hq.doc().muc).toHaveLength(0);
  });

  it('không lưu được xuống máy: từ chối thao tác, không giả vờ đã nhận', async () => {
    const kho = khoHangDoiBoNho();
    kho.ghi = async () => {
      throw new Error('đầy');
    };
    const { hq, daGui } = dung({ kho });
    expect((await hq.xepHang(tick())).kq).toBe('khong_luu');
    expect(daGui).toHaveLength(0);
    expect(hq.doc().muc).toHaveLength(0);
  });

  it('gửi ném lỗi bất ngờ: coi là mất mạng, giữ mục', async () => {
    const kho = khoHangDoiBoNho();
    const hq = taoHangDoi({
      kho,
      nguoiHienTai: () => 'u1',
      sinhKhoa: sinhKhoaMoi,
      gui: async () => {
        throw new Error('boom');
      },
    });
    expect(await hq.xepHang(tick())).toEqual({ kq: 'cho' });
    expect(hq.doc().muc).toHaveLength(1);
  });

  it('chưa đăng nhập: không nhận thao tác', async () => {
    const { hq } = dung({ nguoi: null });
    expect((await hq.xepHang(tick())).kq).toBe('khong_luu');
  });

  it('xoaCuaToi chỉ xóa mục của người đang đăng nhập', async () => {
    const a = dung({ nguoi: 'u1' });
    a.traLoi.push({ kq: 'mang' });
    await a.hq.xepHang(tick());
    const d = dung({ kho: khoHangDoiBoNho(a.kho.gia_tri()), nguoi: 'u2' });
    await d.hq.nap();
    d.traLoi.push({ kq: 'mang' });
    await d.hq.xepHang(tick('v2'));
    await d.hq.xoaCuaToi();
    expect(d.hq.doc().muc.map((m) => m.user_id)).toEqual(['u1']);
  });

  it('kho hỏng: bắt đầu với hàng đợi rỗng', async () => {
    const { hq } = dung({ kho: khoHangDoiBoNho('{không phải json') });
    await hq.nap();
    expect(hq.doc().muc).toEqual([]);
  });
});

describe('hạn nhớ Idempotency-Key của máy chủ (24 giờ)', () => {
  const GIO = 3600 * 1000;

  it('da_gui_luc được lưu xuống kho TRƯỚC khi gửi', async () => {
    const { hq, khoLucGui } = dung();
    await hq.xepHang(tick());
    expect(khoLucGui[0]).toContain('"da_gui_luc":1000');
    expect(hq.doc().muc).toHaveLength(0);
  });

  it('đã gửi chưa phản hồi quá hạn: không tự gửi lại, chuyển can_xem, nêu rủi ro trùng', async () => {
    const { hq, daGui, traLoi, gio } = dung();
    traLoi.push({ kq: 'mang' });
    await hq.xepHang(tick());
    gio.v += 24 * GIO;
    await hq.xa();
    await hq.xa();
    expect(daGui).toHaveLength(1);
    const m = hq.doc().muc[0]!;
    expect(m.trang_thai).toBe('can_xem');
    expect(m.thong_diep).toContain('trùng');
  });

  it('chưa quá hạn thì vẫn tự gửi lại cùng key', async () => {
    const { hq, daGui, traLoi, gio } = dung();
    traLoi.push({ kq: 'mang' });
    await hq.xepHang(tick());
    gio.v += 22 * GIO;
    await hq.xa();
    expect(daGui).toHaveLength(2);
    expect(daGui[1]!.khoa).toBe(daGui[0]!.khoa);
    expect(hq.doc().muc).toHaveLength(0);
  });

  it('người dùng chọn gửi lại một mục can_xem: gửi, xong thì rời hàng đợi', async () => {
    const { hq, daGui, traLoi, gio } = dung();
    traLoi.push({ kq: 'mang' });
    await hq.xepHang(tick());
    gio.v += 30 * GIO;
    await hq.xa();
    await hq.apLai(hq.doc().muc[0]!.id);
    expect(daGui).toHaveLength(2);
    expect(hq.doc().muc).toHaveLength(0);
  });

  it('mục can_xem không chặn mục của việc khác; mục chưa từng gửi vẫn đi dù tạo từ lâu', async () => {
    const { hq, daGui, traLoi, gio } = dung();
    traLoi.push({ kq: 'mang' });
    await hq.xepHang(tick('v1', 'i1'));
    gio.v += 30 * GIO;
    await hq.xepHang(tick('v2', 'i2'));
    expect(daGui.map((m) => (m.thao_tac as { item_id: string }).item_id)).toEqual(['i1', 'i2']);
    expect(hq.doc().muc.map((m) => m.trang_thai)).toEqual(['can_xem']);
  });
});

describe('lỗi đọc kho không được dẫn tới ghi đè', () => {
  it('nap lỗi: từ chối ghi, file nguyên vẹn; nạp lại được thì dùng bình thường và còn đủ mục cũ', async () => {
    const a = dung();
    a.traLoi.push({ kq: 'mang' });
    await a.hq.xepHang(tick('v1', 'i1'));
    const truoc = a.kho.gia_tri();

    let hong = true;
    let soGhi = 0;
    const kho = {
      doc: async () => {
        if (hong) throw new Error('khóa tạm thời không đọc được');
        return truoc;
      },
      ghi: async () => {
        soGhi++;
      },
      gia_tri: () => null,
    };
    const b = dung({ kho: kho as never });
    expect(await b.hq.nap()).toBe(false);
    expect(b.hq.sanSang()).toBe(false);
    expect((await b.hq.xepHang(tick('v2'))).kq).toBe('khong_luu');
    await b.hq.xoaTatCa();
    expect(soGhi).toBe(0);
    expect(b.daGui).toHaveLength(0);

    hong = false;
    expect(await b.hq.nap()).toBe(true);
    expect(b.hq.doc().muc).toHaveLength(1);
    const r2 = await b.hq.xepHang(tick('v2'));
    expect(r2.kq).toBe('xong');
    expect(soGhi).toBeGreaterThan(0);
  });
});

describe('da_gui_luc chỉ tính khi yêu cầu có thể đã tới máy chủ', () => {
  const GIO = 3600 * 1000;
  it('lỗi mạng tức thì (offline): không có da_gui_luc, quá 24 giờ vẫn tự gửi lại', async () => {
    const { hq, daGui, traLoi, gio } = dung();
    traLoi.push({ kq: 'mang', chua_ra_may: true });
    await hq.xepHang(tick());
    expect(hq.doc().muc[0]!.da_gui_luc).toBeUndefined();
    gio.v += 30 * GIO;
    await hq.xa();
    expect(daGui).toHaveLength(2);
    expect(daGui[1]!.khoa).toBe(daGui[0]!.khoa);
    expect(hq.doc().muc).toHaveLength(0);
  });

  it('lỗi mạng sau khi có thể đã gửi (không đánh dấu chua_ra_may): đồng hồ vẫn chạy', async () => {
    const { hq, daGui, traLoi, gio } = dung();
    traLoi.push({ kq: 'mang' });
    await hq.xepHang(tick());
    expect(hq.doc().muc[0]!.da_gui_luc).toBe(1000);
    gio.v += 30 * GIO;
    await hq.xa();
    expect(daGui).toHaveLength(1);
    expect(hq.doc().muc[0]!.trang_thai).toBe('can_xem');
  });
});

describe('lỗi tức thì không xóa mốc của lần gửi trước đã ra khỏi máy', () => {
  const GIO = 3600 * 1000;
  it('timeout (mốc T) rồi lỗi tức thì → mốc vẫn T; quá 23 giờ từ T thì can_xem, không gửi lại', async () => {
    const { hq, daGui, traLoi, gio } = dung();
    traLoi.push({ kq: 'mang' }); // lần 1: có thể đã tới máy chủ → mốc T = 1000
    await hq.xepHang(tick());
    expect(hq.doc().muc[0]!.da_gui_luc).toBe(1000);
    gio.v += 1 * GIO;
    traLoi.push({ kq: 'mang', chua_ra_may: true }); // lần 2: offline tức thì
    await hq.xa();
    expect(hq.doc().muc[0]!.da_gui_luc).toBe(1000);
    gio.v += 24 * GIO;
    await hq.xa();
    expect(daGui).toHaveLength(2);
    expect(hq.doc().muc[0]!.trang_thai).toBe('can_xem');
  });
});

describe('mục can_xem chặn các mục sau cùng đối tượng', () => {
  const GIO = 3600 * 1000;
  it('không gửi mục sau trên cùng việc cho tới khi xử lý; việc khác vẫn đi', async () => {
    const { hq, daGui, traLoi, gio } = dung();
    traLoi.push({ kq: 'mang' });
    await hq.xepHang(tick('v1', 'i1'));
    gio.v += 30 * GIO;
    await hq.xa(); // i1 → can_xem
    await hq.xepHang(tick('v1', 'i2')); // cùng việc: bị chặn
    await hq.xepHang(tick('v9', 'i3')); // việc khác: đi
    const gui = daGui.map((m) => (m.thao_tac as { item_id: string }).item_id);
    expect(gui).toEqual(['i1', 'i3']);
    expect(
      hq.doc().muc.map((m) => [(m.thao_tac as { item_id: string }).item_id, m.trang_thai]),
    ).toEqual([
      ['i1', 'can_xem'],
      ['i2', 'cho'],
    ]);
    // Người dùng bỏ mục can_xem: mục sau được gửi.
    await hq.bo(hq.doc().muc[0]!.id);
    await hq.xa();
    expect(daGui.map((m) => (m.thao_tac as { item_id: string }).item_id)).toEqual([
      'i1',
      'i3',
      'i2',
    ]);
    expect(hq.doc().muc).toHaveLength(0);
  });
});

describe('xóa hết khi về màn đăng nhập', () => {
  it('xoaTatCa xóa mọi mục, kể cả của người khác, và lưu xuống kho', async () => {
    const a = dung({ nguoi: 'u1' });
    a.traLoi.push({ kq: 'mang' });
    await a.hq.xepHang(tick());
    await a.hq.xoaTatCa();
    expect(a.hq.doc().muc).toHaveLength(0);
    const b = dung({ kho: a.kho });
    await b.hq.nap();
    expect(b.hq.doc().muc).toHaveLength(0);
  });
});

describe('phụ trợ', () => {
  it('đối tượng gom theo việc, cơ hội, thông báo', () => {
    expect(doiTuong(tick('a'))).toBe('viec:a');
    expect(doiTuong(trangThai('a'))).toBe('viec:a');
    expect(doiTuong({ loai: 'doi_giai_doan', id: 'c', giai_doan: 'moi' })).toBe('co_hoi:c');
    expect(doiTuong({ loai: 'doc_tat_ca' })).toBe('thong_bao');
  });
  it('lịch thử lại tăng dần và có trần', () => {
    expect(lichThuLai(0)).toBe(5000);
    expect(lichThuLai(1)).toBe(15000);
    expect(lichThuLai(10)).toBe(300000);
  });
  it('khóa sinh ra hợp lệ và khác nhau', () => {
    const a = sinhKhoaMoi();
    expect(a).toMatch(/^[A-Za-z0-9._:-]{8,200}$/);
    expect(sinhKhoaMoi()).not.toBe(a);
  });
});
