'use client';

/**
 * Tổng quan (menu 01) dùng `GET /v1/overview` (K10): bốn bộ lọc trên URL, thẻ tức thời bấm mở danh sách đúng bộ lọc,
 * kết quả theo kỳ so kỳ trước, khách quản lý, đề xuất hoàn thành dịch vụ, cảnh báo hồ sơ, tìm toàn hệ thống.
 * Khối hay thẻ thiếu quyền do API bỏ vắng; màn hình chỉ ẩn, không báo lỗi. Định nghĩa chỉ số: docs/handover/S50.md.
 */
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { KetQua as TimKiem } from '../../components/tim-nhanh';
import { LoiHop, The, TieuDe } from '../../components/ui';
import { api, lay } from '../../lib/api';
import { homNay, ngay } from '../../lib/dinh-dang';
import { useMe, useQuyen } from '../../lib/hooks';
import { mangRieng } from '../viec-dinh-ky/quy-tac';
import { BanHang } from './ban-hang';
import { ThanhBoLoc } from './thanh-bo-loc';
import { chuoiBoLoc, docBoLoc, doiNv, thamSoApi, type BoLoc } from './bo-loc';
import { CanhBaoHoSo, HopDongSapHet, ViecGap } from './canh-bao';
import { KhoiDeXuat } from './de-xuat';
import { KetQuaKy } from './ket-qua';
import { KhachQuanLy } from './khach-quan-ly';
import { KhoiPhiTheoKy, KhoiThaoTac, KhoiTuoiNo } from './khoi';
import { TheChiSo } from './the-chi-so';

export function TongQuan() {
  const me = useMe();
  const coQuyen = useQuyen();
  const router = useRouter();
  const duong = usePathname();
  const sp = useSearchParams();
  const loc = docBoLoc(sp);
  const quanLy = coQuyen('BV_XEMCTY') || coQuyen('BV_XEMNHOM');
  const doiLoc = (l: BoLoc) => {
    const s = chuoiBoLoc(l);
    router.replace(s ? `${duong}?${s}` : duong, { scroll: false });
  };
  const q = useQuery({
    queryKey: ['overview', loc],
    queryFn: () => lay(api.GET('/v1/overview', { params: { query: thamSoApi(loc) } })),
    placeholderData: keepPreviousData,
    enabled: me.actor_type === 'staff',
  });
  const d = q.data;
  const nvDangXem = d?.loc.ten_nv;

  return (
    <div className="tong-quan">
      <div className="dau-tong-quan">
        <TieuDe
          ten="Tổng quan"
          phu={`Xin chào, ${me.ho_ten}. Hôm nay ${ngay(homNay())}.${nvDangXem ? ` Đang xem: ${nvDangXem}.` : ''}`}
        />
      </div>
      <ThanhBoLoc loc={loc} doi={doiLoc} coTheChonNv={quanLy} hienMang={mangRieng(me) === null} />
      <LoiHop loi={q.error} />
      {!d && !q.error ? (
        <p className="mo" role="status">
          Đang tải…
        </p>
      ) : null}
      {d ? (
        <>
          <The ten="Tìm toàn hệ thống">
            <TimKiem dong={() => undefined} tuFocus={false} />
          </The>
          <TheChiSo the={d.the} />
          <KetQuaKy kq={d.ket_qua} />
          <KhachQuanLy
            k={d.khach_quan_ly}
            coTheChon={quanLy}
            doiNv={(id) => doiLoc(doiNv(loc, id))}
          />
          <KhoiDeXuat
            so={d.khach_quan_ly.de_xuat_hoan_thanh}
            soNgay={d.khach_quan_ly.so_ngay_hoan_thanh}
          />
          <CanhBaoHoSo canh_bao={d.canh_bao_ho_so} />
          <HopDongSapHet rows={d.hop_dong_sap_het_han} />
          <ViecGap
            rows={d.viec_gap}
            theoNv={d.theo_nhan_vien}
            nvChon={loc.nv}
            doiNv={(id) => doiLoc(doiNv(loc, id))}
          />
        </>
      ) : null}
      <BanHang coHoi={d?.bieu_do.co_hoi_theo_giai_doan ?? null} />
      {d && (d.bieu_do.phi_theo_ky || d.bieu_do.tuoi_no) ? (
        <div className="hang-hai">
          {d.bieu_do.phi_theo_ky ? <KhoiPhiTheoKy ds={d.bieu_do.phi_theo_ky} /> : null}
          {d.bieu_do.tuoi_no ? <KhoiTuoiNo no={d.bieu_do.tuoi_no} /> : null}
        </div>
      ) : null}
      <KhoiThaoTac />
    </div>
  );
}
