'use client';

/** Số liệu của một biên bản đối chiếu; dùng cho cả trang nội bộ lẫn trang công khai (không cần phiên). */
import { Bang, CacTruong, Truong } from '../../components/ui';
import { ngay, tien } from '../../lib/dinh-dang';
import type { S } from '../../lib/kieu';

export function BangSo({
  so,
}: {
  so: {
    dau_ky: number;
    phat_sinh: number;
    da_thu: number;
    cuoi_ky: number;
    ps: S['LedgerLine'][];
    tt: S['LedgerLine'][];
    bi_cat: boolean;
  };
}) {
  return (
    <>
      <CacTruong>
        <Truong ten="Số dư đầu kỳ">{tien(so.dau_ky)}</Truong>
        <Truong ten="Phát sinh trong kỳ">{tien(so.phat_sinh)}</Truong>
        <Truong ten="Đã thanh toán / giảm trừ">{tien(so.da_thu)}</Truong>
        <Truong ten="Số dư cuối kỳ">
          <strong>{tien(so.cuoi_ky)}</strong>
        </Truong>
      </CacTruong>
      <h3>Phát sinh</h3>
      <DongSo moTa="Các khoản phát sinh" rows={so.ps} rong="Không có phát sinh trong kỳ." />
      <h3>Thanh toán và giảm trừ</h3>
      <DongSo moTa="Các khoản thanh toán" rows={so.tt} rong="Không có thanh toán trong kỳ." />
      {so.bi_cat ? (
        <p className="mo" role="note">
          Danh sách quá dài nên chỉ hiện một phần; các tổng ở trên vẫn tính đủ.
        </p>
      ) : null}
    </>
  );
}

export function DongSo({
  moTa,
  rows,
  rong,
}: {
  moTa: string;
  rows: S['LedgerLine'][];
  rong: string;
}) {
  return (
    <Bang
      moTa={moTa}
      rows={rows.map((d, i) => ({ ...d, id: `${i}-${d.ma}` }))}
      rong={rong}
      cot={[
        { ten: 'Ngày', o: (d) => ngay(d.ngay) },
        { ten: 'Chứng từ', o: (d) => d.so_hd ?? d.ma },
        { ten: 'Diễn giải', o: (d) => d.dien_giai },
        { ten: 'Kỳ', o: (d) => d.ky ?? '—' },
        { ten: 'Số tiền', so: true, o: (d) => tien(d.tien) },
      ]}
    />
  );
}
