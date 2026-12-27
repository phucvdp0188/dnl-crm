'use client';

/** Khảo sát hài lòng: số tổng hợp, lọc, danh sách phiếu (`/v1/surveys`). */
import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { ChonKhach } from '../../components/chon';
import {
  Bang,
  LocNhanh,
  LoiHop,
  Nhan,
  O,
  SoChinh,
  TaiThem,
  The,
  ThanhLoc,
  TieuDe,
} from '../../components/ui';
import { api, lay } from '../../lib/api';
import { luaChon, nhan, thoiDiem } from '../../lib/dinh-dang';
import { useDanhSach, useQuyen } from '../../lib/hooks';
import type { S } from '../../lib/kieu';
import { KhongCoQuyen } from '../bang-viec/chung';
import { NutGuiKhaoSat } from './gui';
import { MAU_KS, sao, trangThaiTuUrl } from './quy-tac';

function TongHop({ khach, tuNgay }: { khach: string; tuNgay: string }) {
  const q = useQuery({
    queryKey: ['surveys', 'tong-hop', khach, tuNgay],
    queryFn: () =>
      lay(
        api.GET('/v1/surveys/summary', {
          params: { query: { khach_hang_id: khach || undefined, tu_ngay: tuNgay || undefined } },
        }),
      ),
  });
  const t = q.data;
  if (!t) return <LoiHop loi={q.error} />;
  return (
    <>
      <SoChinh
        ds={[
          { ten: 'Đã gửi / trả lời', gia_tri: `${t.gui} / ${t.tra_loi} (${t.ty_le_tra_loi}%)` },
          { ten: 'Điểm hài lòng TB', gia_tri: t.diem_tb === null ? '—' : `${t.diem_tb}★` },
          { ten: 'NPS (giới thiệu)', gia_tri: t.nps === null ? '—' : t.nps },
          { ten: 'Cần xử lý', gia_tri: t.can_xu_ly, mau: t.can_xu_ly ? 'xau' : undefined },
        ]}
      />
      {t.tieu_chi.length ? (
        <p className="mo">
          Theo tiêu chí: {t.tieu_chi.map((c) => `${c.ten} ${c.diem}★`).join(' · ')}
        </p>
      ) : null}
    </>
  );
}

function NoiDung() {
  const coQuyen = useQuyen();
  const url = useSearchParams();
  const [trangThai, setTrangThai] = useState(() => trangThaiTuUrl(url.get('trang_thai')));
  const [khach, setKhach] = useState(url.get('khach_hang_id') ?? '');
  const [tuNgay, setTuNgay] = useState('');
  const ds = useDanhSach<S['Survey']>(['surveys', 'ds', trangThai, khach, tuNgay], (cursor) =>
    lay(
      api.GET('/v1/surveys', {
        params: {
          query: {
            trang_thai: trangThai || undefined,
            khach_hang_id: khach || undefined,
            tu_ngay: tuNgay || undefined,
            cursor,
          },
        },
      }),
    ).then((t) => ({ rows: t.data, next_cursor: t.next_cursor })),
  );
  return (
    <>
      <TieuDe ten="Khảo sát hài lòng" phu="Phiếu đã gửi khách và đánh giá nhận được.">
        {coQuyen('CAIDAT') ? (
          <Link className="nut" href="/settings/surveys">
            Cài đặt
          </Link>
        ) : null}
        <NutGuiKhaoSat chinh />
      </TieuDe>
      <TongHop khach={khach} tuNgay={tuNgay} />
      <LocNhanh
        ten="Trạng thái phiếu"
        luaChon={luaChon('TT_KS')}
        value={trangThai}
        doi={(ma) => setTrangThai(trangThaiTuUrl(ma))}
      />
      <ThanhLoc dang={[khach, tuNgay].filter(Boolean).length}>
        <ChonKhach giaTri={khach} doi={setKhach} />
        <O ten="Từ ngày" type="date" value={tuNgay} onChange={(e) => setTuNgay(e.target.value)} />
      </ThanhLoc>
      <LoiHop loi={ds.error} />
      <The>
        {ds.isPending ? (
          <p className="mo" role="status">
            Đang tải…
          </p>
        ) : ds.data ? (
          <>
            <Bang
              moTa="Danh sách phiếu khảo sát"
              rows={ds.rows}
              rong="Chưa có khảo sát."
              cot={[
                { ten: 'Mã', o: (r) => <Link href={`/surveys/${r.id}`}>{r.code}</Link> },
                { ten: 'Khách hàng', o: (r) => r.ten_khach ?? r.khach_hang_code },
                {
                  ten: 'Loại',
                  o: (r) =>
                    [nhan('LOAI_KS', r.loai), r.loai === 'sau_ho_so' ? r.nguon : null]
                      .filter(Boolean)
                      .join(' · '),
                },
                {
                  ten: 'Gửi',
                  // Kênh và người gửi hiện ngay: điểm khảo sát cộng vào Bảng việc của người phụ trách.
                  o: (r) =>
                    [
                      thoiDiem(r.ngay_gui),
                      nhan('KENH_KS', r.kenh),
                      r.tu_dong ? 'tự động' : r.ten_nguoi_gui,
                    ]
                      .filter(Boolean)
                      .join(' · '),
                },
                {
                  ten: 'Trạng thái',
                  o: (r) => <Nhan mau={MAU_KS[r.trang_thai]}>{nhan('TT_KS', r.trang_thai)}</Nhan>,
                },
                { ten: 'Điểm', so: true, o: (r) => sao(r.diem) },
                { ten: 'NPS', so: true, o: (r) => r.nps ?? '—' },
                { ten: 'Người phụ trách', o: (r) => r.ten_nv ?? '—' },
              ]}
            />
            <TaiThem q={ds} />
          </>
        ) : null}
      </The>
    </>
  );
}

export function DanhSachKhaoSat() {
  const coQuyen = useQuyen();
  if (!coQuyen('KH_XEM')) return <KhongCoQuyen viec="xem khảo sát khách hàng" />;
  return <NoiDung />;
}
