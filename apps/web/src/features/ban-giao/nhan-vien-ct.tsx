'use client';

/** Một biên bản nhân viên nghỉ: Nháp (sửa được) → Đã chốt → Đã chuyển giao. */
import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { ChonNhanVien } from '../../components/chon';
import {
  CacTruong,
  Form,
  Nhan,
  O,
  OVan,
  SoChinh,
  Tai,
  The,
  ThongBaoTot,
  TieuDe,
  Truong,
  XungDotPhienBan,
} from '../../components/ui';
import { api, khop, lay } from '../../lib/api';
import { useBanNhap } from '../../lib/ban-nhap';
import { hoacNull, ngay, nhan, thoiDiem, tien } from '../../lib/dinh-dang';
import { useGhi, useQuyen } from '../../lib/hooks';
import type { S } from '../../lib/kieu';
import { MAU_TRANG_THAI, NutPdf, NutXacNhan, TheFileKy } from './chung';
import { DsGap, SoLieu } from './so-lieu';

type BienBan = S['StaffHandover'];

const tu = (b: BienBan) => ({
  nguoi_nhan: b.nguoi_nhan ?? '',
  nguoi_xac_nhan: b.nguoi_xac_nhan ?? '',
  ly_do: b.ly_do ?? '',
  ngay_ban_giao: b.ngay_ban_giao ?? '',
  tu_ngay: b.tu_ngay,
  tinh_den_ngay: b.tinh_den_ngay,
  noi_dung_khac: b.noi_dung_khac ?? '',
});

function than(doi: Partial<ReturnType<typeof tu>>): S['StaffHandoverUpdate'] {
  const ra: S['StaffHandoverUpdate'] = {};
  if (doi.nguoi_nhan) ra.nguoi_nhan = doi.nguoi_nhan;
  if (doi.nguoi_xac_nhan !== undefined) ra.nguoi_xac_nhan = doi.nguoi_xac_nhan || null;
  if (doi.ly_do !== undefined) ra.ly_do = hoacNull(doi.ly_do);
  if (doi.ngay_ban_giao !== undefined) ra.ngay_ban_giao = doi.ngay_ban_giao || null;
  if (doi.tu_ngay) ra.tu_ngay = doi.tu_ngay;
  if (doi.tinh_den_ngay) ra.tinh_den_ngay = doi.tinh_den_ngay;
  if (doi.noi_dung_khac !== undefined) ra.noi_dung_khac = hoacNull(doi.noi_dung_khac);
  return ra;
}

const tham = (b: BienBan, version: number, khoa: string) => ({
  path: { id: b.id },
  header: { 'If-Match': khop(version), 'Idempotency-Key': khoa },
});

function SuaNhap({ b }: { b: BienBan }) {
  const router = useRouter();
  const f = useBanNhap(b, tu);
  const [daLuu, setDaLuu] = useState(false);
  const luu = useGhi(
    (body: S['StaffHandoverUpdate'], khoa) =>
      lay(api.PATCH('/v1/staff-handovers/{id}', { params: tham(b, f.goc.version, khoa), body })),
    (kq) => {
      f.nhan(kq);
      setDaLuu(true);
    },
  );
  const chot = useGhi((_: void, khoa) =>
    lay(api.POST('/v1/staff-handovers/{id}:lock', { params: tham(b, b.version, khoa) })),
  );
  const xoa = useGhi(
    (_: void, khoa) =>
      lay(api.DELETE('/v1/staff-handovers/{id}', { params: tham(b, b.version, khoa) })),
    () => router.push('/handovers'),
  );
  const dat = (k: keyof ReturnType<typeof tu>) => (e: { target: { value: string } }) => {
    setDaLuu(false);
    f.dat(k, e.target.value);
  };
  return (
    <The ten="Nội dung biên bản">
      <Form
        nut="Lưu và tính lại số liệu"
        dangGui={luu.isPending}
        loi={luu.error}
        onGui={() => {
          setDaLuu(false);
          luu.mutate(than(f.doi));
        }}
        phu={daLuu ? <ThongBaoTot>Đã cập nhật số liệu.</ThongBaoTot> : null}
      >
        <ChonNhanVien
          ten="Người nhận"
          required
          trong="— Chưa chọn —"
          giaTri={f.v.nguoi_nhan}
          doi={(v) => f.dat('nguoi_nhan', v)}
        />
        <ChonNhanVien
          ten="Quản lý xác nhận"
          trong="— Chưa chọn —"
          giaTri={f.v.nguoi_xac_nhan}
          doi={(v) => f.dat('nguoi_xac_nhan', v)}
        />
        <O ten="Lý do" maxLength={200} value={f.v.ly_do} onChange={dat('ly_do')} />
        <O
          ten="Ngày bàn giao"
          type="date"
          value={f.v.ngay_ban_giao}
          onChange={dat('ngay_ban_giao')}
        />
        <O ten="Thống kê từ ngày" type="date" value={f.v.tu_ngay} onChange={dat('tu_ngay')} />
        <O
          ten="Tính đến ngày"
          type="date"
          value={f.v.tinh_den_ngay}
          onChange={dat('tinh_den_ngay')}
        />
        <OVan
          ten="Nội dung bàn giao khác"
          maxLength={4000}
          value={f.v.noi_dung_khac}
          onChange={dat('noi_dung_khac')}
        />
        <XungDotPhienBan
          loi={luu.error}
          moi={b.version}
          dangDung={f.goc.version}
          dung={() => {
            luu.reset();
            f.giuPhanDaNhap();
          }}
        />
      </Form>
      {f.daDoi ? <p className="mo">Lưu thay đổi trước khi chốt biên bản.</p> : null}
      <div className="nhom-nut">
        {f.daDoi ? null : (
          <NutXacNhan
            nut="Chốt biên bản"
            ten="Chốt biên bản"
            xacNhan="Chốt"
            chinh
            dangGui={chot.isPending}
            loi={chot.error}
            gui={(dong) => chot.mutate(undefined, { onSuccess: dong })}
          >
            <p>
              Số liệu được tính lại lần cuối rồi đóng băng. Sau khi chốt chỉ sửa được file đã ký.
            </p>
          </NutXacNhan>
        )}
        <NutXacNhan
          nut="Xóa"
          ten="Xóa biên bản nháp"
          xacNhan="Xóa biên bản"
          nguyHiem
          dangGui={xoa.isPending}
          loi={xoa.error}
          gui={() => xoa.mutate()}
        >
          <p>Xóa biên bản nháp {b.code}.</p>
        </NutXacNhan>
      </div>
    </The>
  );
}

function DaChot({ b }: { b: BienBan }) {
  return (
    <The ten="Nội dung biên bản">
      <CacTruong>
        <Truong ten="Quản lý xác nhận">{b.ten_nguoi_xac_nhan ?? '—'}</Truong>
        <Truong ten="Lý do">{b.ly_do ?? '—'}</Truong>
        <Truong ten="Ngày bàn giao">{ngay(b.ngay_ban_giao)}</Truong>
        <Truong ten="Người lập">{b.ten_nguoi_lap ?? '—'}</Truong>
        <Truong ten="Nội dung bàn giao khác">
          {b.noi_dung_khac ? <span className="nhieu-dong">{b.noi_dung_khac}</span> : '—'}
        </Truong>
      </CacTruong>
    </The>
  );
}

function ChuyenGiao({ b }: { b: BienBan }) {
  const coQuyen = useQuyen();
  const [khoaTk, setKhoaTk] = useState(b.khoa_tai_khoan);
  const m = useGhi((body: S['StaffHandoverTransfer'], khoa) =>
    lay(api.POST('/v1/staff-handovers/{id}:transfer', { params: tham(b, b.version, khoa), body })),
  );
  return (
    <The ten="Chuyển giao">
      <p>
        Biên bản đã chốt. Chuyển khách hàng, công việc chưa xong, phiếu báo cáo đang xử lý và vai
        trò phối hợp, giám sát của {b.ten_nguoi_giao ?? '—'} sang {b.ten_nguoi_nhan ?? '—'}.
      </p>
      {coQuyen('CV_GIAO') ? (
        <div className="nhom-nut">
          <NutXacNhan
            nut="Thực hiện chuyển giao"
            ten="Thực hiện chuyển giao"
            xacNhan="Xác nhận chuyển giao"
            chinh
            dangGui={m.isPending}
            loi={m.error}
            gui={(dong) =>
              // Luôn gửi rõ: không gửi thì API lấy cờ của biên bản, người thiếu `ND_QL` sẽ bị 403.
              m.mutate({ khoa_tai_khoan: coQuyen('ND_QL') && khoaTk }, { onSuccess: dong })
            }
          >
            <p>
              Chuyển toàn bộ từ <strong>{b.ten_nguoi_giao}</strong> sang{' '}
              <strong>{b.ten_nguoi_nhan}</strong>. Không hoàn tác được bằng một lệnh.
            </p>
            {coQuyen('ND_QL') ? (
              <label className="o-tick">
                <input
                  type="checkbox"
                  checked={khoaTk}
                  onChange={(e) => setKhoaTk(e.target.checked)}
                />{' '}
                Khóa tài khoản đăng nhập của {b.ten_nguoi_giao}
              </label>
            ) : (
              <p className="mo">Khóa tài khoản người nghỉ: nhờ Admin làm ở mục Người dùng.</p>
            )}
          </NutXacNhan>
        </div>
      ) : (
        <p className="mo">Cần người có quyền giao việc thực hiện chuyển giao.</p>
      )}
    </The>
  );
}

const LOAI_CON_GAN = {
  nv_phap_ly: 'Nhân viên pháp lý của khách',
  truong_nhom: 'Trưởng nhóm của khách',
  du_an: 'Dự án',
} as const;

function KetQua({ b }: { b: BienBan }) {
  const k = b.ket_qua;
  return (
    <The ten="Kết quả chuyển giao">
      <p className="mo">
        Chuyển lúc {thoiDiem(b.ngay_chuyen_giao)}
        {b.khoa_tai_khoan ? ' · đã khóa tài khoản người nghỉ' : ''}
      </p>
      {k ? (
        <>
          <SoChinh
            ds={[
              { ten: 'Khách hàng', gia_tri: k.khach_hang },
              { ten: 'Công việc', gia_tri: k.cong_viec },
              { ten: 'Phiếu báo cáo', gia_tri: k.bao_cao },
              { ten: 'Vai phối hợp', gia_tri: k.phoi_hop },
              { ten: 'Vai giám sát', gia_tri: k.giam_sat },
            ]}
          />
          {k.con_gan.length ? (
            <>
              <p role="note">
                <strong>Còn gắn với người nghỉ, cần sửa tay:</strong>
              </p>
              <ul className="ds" aria-label="Còn gắn với người nghỉ">
                {k.con_gan.map((c, i) => (
                  <li key={i}>
                    {LOAI_CON_GAN[c.loai]}: {c.ma} {c.ten ?? ''}
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <p className="mo">Không còn mục nào gắn với người nghỉ.</p>
          )}
        </>
      ) : null}
    </The>
  );
}

function KhachVaPhoiHop({ b }: { b: BienBan }) {
  return (
    <>
      <DsGap
        ten="Khách hàng đang quản lý"
        rows={b.so_lieu.ds_khach}
        khoa={(r) => r.ma}
        cot={[
          { ten: 'Mã', o: (r) => r.ma },
          { ten: 'Khách hàng', o: (r) => r.ten ?? '—' },
          { ten: 'Trạng thái', o: (r) => nhan('TT_KH', r.trang_thai) },
          { ten: 'Việc mở', so: true, o: (r) => r.viec_mo },
          { ten: 'BC đang làm', so: true, o: (r) => r.bao_cao_dang },
          { ten: 'Công nợ', so: true, o: (r) => tien(r.cong_no) },
          { ten: 'CT thiếu', so: true, o: (r) => r.chung_tu_thieu },
          { ten: 'Token VP', so: true, o: (r) => r.token_vp },
        ]}
      />
      <DsGap
        ten="Việc đang phối hợp, giám sát"
        rows={b.so_lieu.ds_phoi_hop}
        khoa={(r) => r.ma}
        cot={[
          { ten: 'Mã', o: (r) => r.ma },
          { ten: 'Khách hàng', o: (r) => r.ten_kh ?? '—' },
          { ten: 'Công việc', o: (r) => r.tieu_de ?? '—' },
          { ten: 'Vai trò', o: (r) => r.vai_tro },
          { ten: 'Người thực hiện', o: (r) => r.nguoi_thuc_hien ?? '—' },
          { ten: 'Hạn', o: (r) => ngay(r.han_xu_ly) },
        ]}
      />
    </>
  );
}

export function ChiTietBanGiaoNv({ id }: { id: string }) {
  const q = useQuery({
    queryKey: ['staff-handovers', id],
    queryFn: () => lay(api.GET('/v1/staff-handovers/{id}', { params: { path: { id } } })),
  });
  return <Tai q={q}>{(b) => <NoiDung b={b} />}</Tai>;
}

function NoiDung({ b }: { b: BienBan }) {
  const fileKy = useGhi((body: S['StaffHandoverUpdate'], khoa) =>
    lay(api.PATCH('/v1/staff-handovers/{id}', { params: tham(b, b.version, khoa), body })),
  );
  return (
    <>
      <TieuDe
        ten={`Bàn giao ${b.code}`}
        phu={`${b.ten_nguoi_giao ?? '—'} → ${b.ten_nguoi_nhan ?? '—'}`}
        ve={{ href: '/handovers', nhan: 'Bàn giao' }}
      >
        <Nhan mau={MAU_TRANG_THAI[b.trang_thai]}>{nhan('TT_BGNV', b.trang_thai)}</Nhan>
        <NutPdf duong={`/v1/staff-handovers/${b.id}/pdf`} ten={b.code} />
      </TieuDe>
      <SoLieu s={b.so_lieu} them={<KhachVaPhoiHop b={b} />} />
      {b.trang_thai === 'nhap' ? <SuaNhap b={b} /> : <DaChot b={b} />}
      {b.trang_thai === 'da_chot' ? <ChuyenGiao b={b} /> : null}
      {b.trang_thai === 'da_chuyen_giao' ? <KetQua b={b} /> : null}
      <TheFileKy
        loai="ban_giao_nv"
        id={b.id}
        hienTai={b.file_ky}
        duocSua
        dangGui={fileKy.isPending}
        loi={fileKy.error}
        luu={(file_ky) => fileKy.mutateAsync({ file_ky })}
      />
    </>
  );
}
