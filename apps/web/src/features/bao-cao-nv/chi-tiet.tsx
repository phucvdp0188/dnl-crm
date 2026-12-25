'use client';

/** Một báo cáo công việc: số liệu, nội dung, gửi, nhận xét. Nút hiện theo `quyen` của API. */
import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { ChonNhanVien } from '../../components/chon';
import {
  CacTruong,
  Form,
  LoiHop,
  Nhan,
  OVan,
  Tai,
  The,
  ThongBaoTot,
  TieuDe,
  Truong,
  XungDotPhienBan,
} from '../../components/ui';
import { api, khop, lay } from '../../lib/api';
import { useBanNhap } from '../../lib/ban-nhap';
import { hoacNull, ngay, nhan, thoiDiem } from '../../lib/dinh-dang';
import { useGhi, useNhanVien } from '../../lib/hooks';
import type { S } from '../../lib/kieu';
import { MAU_TRANG_THAI, NutPdf, NutXacNhan } from '../ban-giao/chung';
import { SoLieu } from '../ban-giao/so-lieu';

type BaoCao = S['StaffReport'];

const tu = (b: BaoCao) => ({
  ket_qua: b.ket_qua ?? '',
  kho_khan: b.kho_khan ?? '',
  ke_hoach: b.ke_hoach ?? '',
  de_xuat: b.de_xuat ?? '',
  nguoi_nhan: b.nguoi_nhan ?? '',
});

const than = (doi: Partial<ReturnType<typeof tu>>): S['StaffReportUpdate'] =>
  Object.fromEntries(Object.entries(doi).map(([k, v]) => [k, hoacNull(v ?? '')]));

const tham = (b: BaoCao, version: number, khoa: string) => ({
  path: { id: b.id },
  header: { 'If-Match': khop(version), 'Idempotency-Key': khoa },
});

const O_NOI_DUNG = [
  ['ket_qua', 'Kết quả công việc nổi bật'],
  ['kho_khan', 'Khó khăn, vướng mắc'],
  ['ke_hoach', 'Kế hoạch kỳ tới'],
  ['de_xuat', 'Đề xuất'],
] as const;

function SoanNhap({ b }: { b: BaoCao }) {
  const router = useRouter();
  const f = useBanNhap(b, tu);
  const nguoi = useNhanVien();
  const [daLuu, setDaLuu] = useState('');
  const luu = useGhi(
    (body: S['StaffReportUpdate'], khoa) =>
      lay(api.PATCH('/v1/staff-reports/{id}', { params: tham(b, f.goc.version, khoa), body })),
    (kq) => {
      f.nhan(kq);
      setDaLuu('Đã lưu nháp.');
    },
  );
  const gui = useGhi(
    (body: S['StaffReportUpdate'], khoa) =>
      lay(api.POST('/v1/staff-reports/{id}:send', { params: tham(b, f.goc.version, khoa), body })),
    (kq) => f.nhan(kq),
  );
  const lamMoi = useGhi(
    (_: void, khoa) =>
      lay(api.POST('/v1/staff-reports/{id}:refresh', { params: tham(b, b.version, khoa) })),
    (kq) => {
      // Lệnh này không đụng nội dung: giữ phần đang gõ.
      if (!f.daDoi) f.nhan(kq);
      setDaLuu('Đã tính lại số liệu.');
    },
  );
  const xoa = useGhi(
    (_: void, khoa) =>
      lay(api.DELETE('/v1/staff-reports/{id}', { params: tham(b, b.version, khoa) })),
    () => router.push('/staff-reports'),
  );
  const tenNhan = nguoi.find((u) => u.id === f.v.nguoi_nhan)?.ho_ten ?? 'người nhận đã chọn';

  return (
    <The ten="Nội dung báo cáo">
      <Form
        nut="Lưu nháp"
        dangGui={luu.isPending}
        voHieu={!f.daDoi}
        loi={luu.error}
        onGui={() => {
          setDaLuu('');
          luu.mutate(than(f.doi));
        }}
      >
        {O_NOI_DUNG.map(([k, ten]) => (
          <OVan
            key={k}
            ten={ten}
            required={k === 'ket_qua'}
            maxLength={4000}
            value={f.v[k]}
            onChange={(e) => {
              setDaLuu('');
              f.dat(k, e.target.value);
            }}
          />
        ))}
        <ChonNhanVien
          ten="Gửi tới (quản lý)"
          trong="— Chưa chọn —"
          giaTri={f.v.nguoi_nhan}
          doi={(v) => f.dat('nguoi_nhan', v)}
        />
        <XungDotPhienBan
          loi={luu.error ?? gui.error}
          moi={b.version}
          dangDung={f.goc.version}
          dung={() => {
            luu.reset();
            gui.reset();
            f.giuPhanDaNhap();
          }}
        />
      </Form>
      {daLuu ? <ThongBaoTot>{daLuu}</ThongBaoTot> : null}
      <LoiHop loi={lamMoi.error} />
      <div className="nhom-nut">
        {b.quyen.gui ? (
          <NutXacNhan
            nut="Gửi quản lý"
            ten="Gửi báo cáo"
            xacNhan="Gửi"
            chinh
            dangGui={gui.isPending}
            loi={gui.error}
            gui={(dong) => gui.mutate(than(f.doi), { onSuccess: dong })}
          >
            <p>Gửi báo cáo cho {tenNhan}. Sau khi gửi không sửa được nội dung và số liệu.</p>
          </NutXacNhan>
        ) : null}
        <button type="button" disabled={lamMoi.isPending} onClick={() => lamMoi.mutate()}>
          Làm mới số liệu
        </button>
        {b.quyen.xoa ? (
          <NutXacNhan
            nut="Xóa"
            ten="Xóa báo cáo nháp"
            xacNhan="Xóa báo cáo"
            nguyHiem
            dangGui={xoa.isPending}
            loi={xoa.error}
            gui={() => xoa.mutate()}
          >
            <p>Xóa bản nháp {b.code}. Sau đó có thể lập lại báo cáo cho kỳ này.</p>
          </NutXacNhan>
        ) : null}
      </div>
    </The>
  );
}

function DaLap({ b }: { b: BaoCao }) {
  return (
    <The ten="Nội dung báo cáo">
      <CacTruong>
        {O_NOI_DUNG.map(([k, ten]) => (
          <Truong key={k} ten={ten}>
            {b[k] ? <span className="nhieu-dong">{b[k]}</span> : '—'}
          </Truong>
        ))}
        <Truong ten="Gửi tới">{b.ten_nguoi_nhan ?? '—'}</Truong>
        <Truong ten="Ngày gửi">{thoiDiem(b.ngay_gui)}</Truong>
      </CacTruong>
    </The>
  );
}

function NhanXet({ b }: { b: BaoCao }) {
  const [gt, setGt] = useState(b.nhan_xet ?? '');
  const [daLuu, setDaLuu] = useState(false);
  const m = useGhi(
    (body: S['StaffReportReview'], khoa) =>
      lay(api.POST('/v1/staff-reports/{id}:review', { params: tham(b, b.version, khoa), body })),
    () => setDaLuu(true),
  );
  if (!b.quyen.nhan_xet && !b.ngay_xem) return null;
  return (
    <The ten="Nhận xét của quản lý">
      {b.ngay_xem ? (
        <p className="mo">
          {b.ten_nguoi_xem ?? '—'} đã xem lúc {thoiDiem(b.ngay_xem)}
        </p>
      ) : null}
      {b.quyen.nhan_xet ? (
        <Form
          nut="Đã xem và nhận xét"
          dangGui={m.isPending}
          loi={m.error}
          onGui={() => {
            setDaLuu(false);
            m.mutate({ nhan_xet: hoacNull(gt) });
          }}
          phu={daLuu ? <ThongBaoTot>Đã lưu nhận xét.</ThongBaoTot> : null}
        >
          <OVan
            ten="Nhận xét"
            maxLength={4000}
            value={gt}
            onChange={(e) => setGt(e.target.value)}
          />
        </Form>
      ) : (
        <p className="nhieu-dong">{b.nhan_xet ?? 'Không có nhận xét.'}</p>
      )}
    </The>
  );
}

export function ChiTietBaoCaoNv({ id }: { id: string }) {
  const q = useQuery({
    queryKey: ['staff-reports', id],
    queryFn: () => lay(api.GET('/v1/staff-reports/{id}', { params: { path: { id } } })),
  });
  return (
    <Tai q={q}>
      {(b) => (
        <>
          <TieuDe
            ten={`Báo cáo ${b.ky_text}`}
            phu={`${b.ten_nhan_vien ?? '—'} · ${ngay(b.tu_ngay)} – ${ngay(b.den_ngay)} · ${b.code}`}
            ve={{ href: '/staff-reports', nhan: 'Báo cáo công việc' }}
          >
            <Nhan mau={MAU_TRANG_THAI[b.trang_thai]}>{nhan('TT_BCNV', b.trang_thai)}</Nhan>
            <NutPdf duong={`/v1/staff-reports/${b.id}/pdf`} ten={b.code} />
          </TieuDe>
          <SoLieu s={b.so_lieu} />
          {b.quyen.sua ? <SoanNhap b={b} /> : <DaLap b={b} />}
          <NhanXet b={b} />
        </>
      )}
    </Tai>
  );
}
