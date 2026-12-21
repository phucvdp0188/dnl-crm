'use client';

/** Kết quả theo kỳ đã chọn, so với kỳ liền trước cùng độ dài. Chỉ số thiếu quyền (null) thì ẩn. */
import { The } from '../../components/ui';
import { ngay, tien } from '../../lib/dinh-dang';
import type { S } from '../../lib/kieu';
import { huongDoi, nhanPhanTram } from './bo-loc';

type Ky = S['OverviewKetQuaKy'];

const CHI_SO: { khoa: keyof Ky; ten: string; tien?: boolean; phu?: keyof Ky }[] = [
  { khoa: 'doanh_thu', ten: 'Doanh thu (chưa VAT)', tien: true },
  { khoa: 'tien_thu', ten: 'Tiền đã thu', tien: true },
  { khoa: 'don_moi', ten: 'Đơn mới' },
  { khoa: 'gia_tri_don', ten: 'Giá trị đơn mới (chưa VAT)', tien: true },
  { khoa: 'kh_moi', ten: 'Khách mới' },
  { khoa: 'viec_xong', ten: 'Việc hoàn thành', phu: 'viec_dung_han' },
  { khoa: 'bc_nop', ten: 'Báo cáo đã nộp', phu: 'bc_dung_han' },
];

const MUI_TEN = { len: '▲', xuong: '▼', giu: '■' } as const;

export function KetQuaKy({ kq }: { kq: S['OverviewKetQua'] }) {
  const co = CHI_SO.filter((c) => kq[c.khoa] !== null && kq[c.khoa] !== undefined);
  return (
    <The ten="Kết quả theo kỳ">
      <p className="mo">
        {ngay(kq.tu)} – {ngay(kq.den)}, so với {ngay(kq.truoc.tu)} – {ngay(kq.truoc.den)}.
      </p>
      <div className="so-lieu so-chinh">
        {co.map((c) => {
          const v = kq[c.khoa] as number;
          const pt = kq.so_voi_ky_truoc[c.khoa];
          const h = huongDoi(pt);
          const truoc = kq.truoc[c.khoa] as number | null;
          return (
            <div key={c.khoa} className="the">
              <span className="mo">{c.ten}</span>
              <b>{c.tien ? tien(v) : v}</b>
              {c.phu ? <small className="mo">{kq[c.phu] as number} đúng hạn</small> : null}
              <small className={h === 'len' ? 'doi-len' : h === 'xuong' ? 'doi-xuong' : 'mo'}>
                <span aria-hidden="true">{MUI_TEN[h]} </span>
                {nhanPhanTram(pt)} so với kỳ trước
                {truoc !== null && truoc !== undefined ? ` (${c.tien ? tien(truoc) : truoc})` : ''}
              </small>
            </div>
          );
        })}
      </div>
    </The>
  );
}
