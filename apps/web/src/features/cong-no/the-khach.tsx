'use client';

import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { Bang, LoiHop, NutHop, The } from '../../components/ui';
import { api, lay } from '../../lib/api';
import { ngay, tien } from '../../lib/dinh-dang';
import { useQuyen } from '../../lib/hooks';
import { FormDeNghiTT } from './de-nghi-thanh-toan';
import { FormLapDoiChieu } from './doi-chieu';
import { FormGiaHan } from './gia-han';
import { NhanCongNo, NhanTuoiNo } from './index';
import { useBiGioiHanMang } from './chung';
import { TheNhacNo } from './nhac-no';
import { NutMoHoSo } from './rui-ro';
import { FormLapPhi, FormTinhLai } from './form-lap-phi';
import { FormThu } from './form-thu';
import { conNo } from './quy-tac';

/** Phần "Công nợ" của khách 360: dòng còn nợ, thu, lập, đối chiếu, gia hạn, rủi ro, nhắc nợ, hóa đơn tháng. */
export function CongNoKhach({ khachId }: { khachId: string }) {
  const coQuyen = useQuyen();
  const xem = coQuyen('CN_XEM');
  const gioiHan = useBiGioiHanMang();
  return (
    <>
      {xem ? <TheCongNo khachId={khachId} /> : null}
      {xem && !gioiHan ? <TheNhacNo khachId={khachId} /> : null}
    </>
  );
}

function TheCongNo({ khachId }: { khachId: string }) {
  const coQuyen = useQuyen();
  const gioiHan = useBiGioiHanMang();
  const q = useQuery({
    queryKey: ['receivables', 'khach', khachId],
    queryFn: () =>
      lay(
        api.GET('/v1/receivables', {
          params: { query: { khach_hang_id: khachId, con_no: 'true', limit: 100 } },
        }),
      ),
  });
  const rows = q.data?.rows.filter(conNo) ?? [];
  return (
    <The ten="Công nợ">
      <LoiHop loi={q.error} />
      {q.data ? (
        <p>
          Còn nợ <strong>{tien(q.data.tong.con_lai)}</strong> trên {q.data.tong.so_dong} dòng.{' '}
          <Link href={`/receivables?khach_hang_id=${khachId}`}>Xem tất cả</Link>
        </p>
      ) : null}
      {q.data && q.data.tong.so_dong > q.data.rows.length ? (
        <p className="mo" role="note">
          Hiển thị {q.data.rows.length}/{q.data.tong.so_dong} dòng; xem đủ ở danh sách công nợ.
        </p>
      ) : null}
      <div className="nhom-nut">
        {coQuyen('CN_THU') && rows.length ? (
          <NutHop nut="Thu nhanh" ten="Thu nhanh công nợ" chinh>
            {(dong) => <FormThu khachId={khachId} dong={rows} xong={dong} />}
          </NutHop>
        ) : null}
        {rows.length ? (
          <NutHop nut="Đề nghị thanh toán">
            {() => <FormDeNghiTT khachId={khachId} dong={rows} />}
          </NutHop>
        ) : null}
        {coQuyen('CN_LAP', 'CN_XEM') ? (
          <>
            <NutHop nut="Lập phí cho khách" ten="Lập phí cho khách này">
              {(dong) => <FormLapPhi khachId={khachId} xong={dong} />}
            </NutHop>
            <NutHop nut="Tính lại" ten="Tính lại công nợ của khách">
              {(dong) => <FormTinhLai khachId={khachId} xong={dong} />}
            </NutHop>
          </>
        ) : null}
        {coQuyen('CN_LAP') && !gioiHan ? (
          <NutHop nut="Lập biên bản đối chiếu" ten="Lập biên bản đối chiếu">
            {() => <FormLapDoiChieu khachId={khachId} />}
          </NutHop>
        ) : null}
        {rows.length ? (
          <NutHop nut="Đề nghị gia hạn" ten="Đề nghị gia hạn thanh toán">
            {() => <FormGiaHan khachId={khachId} dong={rows} />}
          </NutHop>
        ) : null}
        {coQuyen('CN_THU') && !gioiHan ? <NutMoHoSo khachId={khachId} /> : null}
        {gioiHan ? null : (
          <Link href={`/reconciliations?khach_hang_id=${khachId}`}>Biên bản đã lập</Link>
        )}
      </div>
      <Bang
        toiDa={5}
        moTa="Công nợ còn lại của khách"
        rows={rows}
        rong="Khách không còn nợ."
        cot={[
          { ten: 'Mã', o: (r) => <Link href={`/receivables/${r.id}`}>{r.code}</Link> },
          { ten: 'Dịch vụ', o: (r) => r.ma_dv ?? '—' },
          { ten: 'Kỳ', o: (r) => r.ky },
          { ten: 'Còn lại', so: true, o: (r) => tien(r.con_lai) },
          { ten: 'Hạn TT', o: (r) => ngay(r.han_hieu_luc) },
          { ten: 'Tuổi nợ', o: (r) => <NhanTuoiNo r={r} /> },
          { ten: 'Trạng thái', o: (r) => <NhanCongNo r={r} /> },
        ]}
      />
    </The>
  );
}
