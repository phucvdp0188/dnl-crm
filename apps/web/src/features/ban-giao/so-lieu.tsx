'use client';

/** Số liệu chụp của một nhân viên (báo cáo công việc và biên bản nhân viên nghỉ dùng chung). */
import type { ReactNode } from 'react';
import { Bang, SoChinh, The, type Cot } from '../../components/ui';
import { ngay, nhan, thoiDiem, tien } from '../../lib/dinh-dang';
import type { S } from '../../lib/kieu';

/** Danh sách gấp được, mặc định đóng. */
export function DsGap<T extends object>({
  ten,
  rows,
  cot,
  khoa,
}: {
  ten: string;
  rows: T[];
  cot: Cot<T & { id: string }>[];
  khoa: (r: T) => string;
}) {
  return (
    <details className="gap-o">
      <summary>
        <span>
          {ten} ({rows.length})
        </span>
      </summary>
      <Bang
        moTa={ten}
        rows={rows.map((r, i) => ({ ...r, id: `${i}-${khoa(r)}` }))}
        cot={cot}
        rong="Không có dòng nào."
      />
    </details>
  );
}

const han = (v: string | null, quaHan: boolean): ReactNode =>
  quaHan ? <span className="nhan xau">{ngay(v)}</span> : ngay(v);

export function SoLieu({ s, them }: { s: S['StaffStats']; them?: ReactNode }) {
  const cv = s.cong_viec;
  const viec: Cot<S['StaffStatsTask'] & { id: string }>[] = [
    { ten: 'Mã', o: (r) => r.ma },
    { ten: 'Khách hàng', o: (r) => r.ten_kh ?? '—' },
    { ten: 'Công việc', o: (r) => r.tieu_de ?? '—' },
    { ten: 'Hạn', o: (r) => han(r.han_xu_ly, r.qua_han) },
    { ten: 'Trạng thái', o: (r) => nhan('TT_CV', r.trang_thai) },
  ];
  const danhMuc = Object.entries(cv.theo_danh_muc);
  return (
    <The ten="Số liệu trong kỳ">
      <p className="mo">
        {ngay(s.tu)} – {ngay(s.den)} · tính lúc {thoiDiem(s.tinh_luc)}
      </p>
      <SoChinh
        ds={[
          { ten: 'Việc hoàn thành', gia_tri: cv.hoan_thanh },
          {
            ten: 'Đúng hạn',
            gia_tri: cv.ty_le_dung_han === null ? '—' : `${cv.ty_le_dung_han}%`,
          },
          { ten: 'Việc mới nhận', gia_tri: cv.moi_giao },
          { ten: 'Còn mở cuối kỳ', gia_tri: cv.dang_mo },
          { ten: 'Quá hạn', gia_tri: cv.qua_han, mau: cv.qua_han ? 'xau' : undefined },
          { ten: 'Phối hợp', gia_tri: cv.phoi_hop },
          { ten: 'BC đã nộp cơ quan', gia_tri: s.bao_cao.da_nop },
          { ten: 'BC đang xử lý', gia_tri: s.bao_cao.dang_xu_ly },
          { ten: 'Đã thu phí', gia_tri: tien(s.tai_chinh.da_thu) },
          { ten: 'Công nợ khách', gia_tri: tien(s.tai_chinh.cong_no_con_lai) },
          { ten: 'Chứng từ thiếu', gia_tri: s.chung_tu_thieu },
          { ten: 'Khách phụ trách', gia_tri: s.khach.tong },
        ]}
      />
      {danhMuc.length ? (
        <p>Hoàn thành theo danh mục: {danhMuc.map(([ten, n]) => `${ten} (${n})`).join(', ')}</p>
      ) : null}
      {them}
      <DsGap
        ten="Việc chưa hoàn thành"
        rows={s.ds_dang_mo}
        khoa={(r) => r.ma}
        cot={[...viec, { ten: 'Tiến độ', so: true, o: (r) => `${r.tien_do}%` }]}
      />
      <DsGap
        ten="Việc đã hoàn thành"
        rows={s.ds_hoan_thanh}
        khoa={(r) => r.ma}
        cot={[...viec, { ten: 'Ngày xong', o: (r) => ngay(r.ngay_hoan_thanh) }]}
      />
      <DsGap
        ten="Phiếu báo cáo đang xử lý"
        rows={s.ds_bao_cao_dang}
        khoa={(r) => r.ma}
        cot={[
          { ten: 'Mã', o: (r) => r.ma },
          { ten: 'Khách hàng', o: (r) => r.ten_kh ?? '—' },
          { ten: 'Loại', o: (r) => r.loai_bc ?? '—' },
          { ten: 'Kỳ', o: (r) => r.ky ?? '—' },
          { ten: 'Hạn nộp', o: (r) => ngay(r.han_nop) },
          { ten: 'Trạng thái', o: (r) => nhan('TT_BC', r.trang_thai) },
        ]}
      />
    </The>
  );
}
