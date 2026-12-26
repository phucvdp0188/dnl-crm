'use client';

import { useQuery } from '@tanstack/react-query';
import { Tai } from '../../components/ui';
import { api, lay } from '../../lib/api';
import { homNay, ngay, thoiDiem, tien } from '../../lib/dinh-dang';
import { NhanBang, useMetaLuong } from './chung';
import { PhieuCongDoan, Phieu3P } from './noi-dung';
import { ThaoTacPhieu } from './thao-tac';
import { thangVn } from './quy-tac';

/** Một phiếu lương (người, tháng). */
export function PhieuLuong({ nv, ky }: { nv: string; ky: string }) {
  const meta = useMetaLuong();
  const q = useQuery({
    queryKey: ['pay-sheets', 'phieu', nv, ky],
    queryFn: () => lay(api.GET('/v1/pay-sheets/{nv}/{ky}', { params: { path: { nv, ky } } })),
  });
  return (
    <Tai q={q}>
      {(p) => (
        <>
          <h2>
            {p.nhan_vien.ho_ten} · tháng {thangVn(p.ky)}
          </h2>
          <p>
            <NhanBang tt={p.chot?.trang_thai ?? 'chua_chot'} />{' '}
            <span className="mo">
              {p.chot
                ? [
                    p.chot.nguoi_chot ? `Người chốt: ${p.chot.nguoi_chot}` : '',
                    p.chot.ngay_chot ? `lúc ${thoiDiem(p.chot.ngay_chot)}` : '',
                    p.chot.ngay_xac_nhan ? `· NV xác nhận ${ngay(p.chot.ngay_xac_nhan)}` : '',
                    p.chot.ma_tt1 ? `· phiếu chi đợt 1: ${p.chot.ma_tt1}` : '',
                    p.chot.ma_tt2 ? `· phiếu chi đợt 2: ${p.chot.ma_tt2}` : '',
                  ].join(' ')
                : 'Số tạm tính, chưa chốt.'}
            </span>
          </p>
          {p.chot?.ghi_chu ? <p>Ghi chú xác nhận: {p.chot.ghi_chu}</p> : null}
          <ThaoTacPhieu p={p} homNayApi={meta.data?.hom_nay ?? homNay()} />
          {p.phieu.phuong_phap === '3p' ? (
            <Phieu3P p={p.phieu} ten={p.ten_nguoi} />
          ) : (
            <PhieuCongDoan p={p.phieu} ten={p.ten_nguoi} />
          )}
          <p className="mo">Quỹ Tết lũy kế: {tien(p.quy_tet_luy_ke)}.</p>
        </>
      )}
    </Tai>
  );
}
