'use client';

import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useState } from 'react';
import { Bang, LoiHop, O, OChon, SoChinh, Tai, The, TieuDe } from '../../components/ui';
import { api, lay } from '../../lib/api';
import { ngay, tien } from '../../lib/dinh-dang';
import { useQuyen } from '../../lib/hooks';
import type { S } from '../../lib/kieu';
import { KY_TQ } from '../dashboard/bo-loc';
import { chuChenhLech, locKy, tyLeThu } from './quy-tac';

type Hang = S['SalesRank'];

/** Tổng quan bán hàng (menu 11): số liệu do `/v1/sales/overview`; giá vốn, lợi nhuận chỉ khi có GIA_NHAP. */
export function TongQuanBanHang() {
  const coQuyen = useQuyen();
  const [ky, setKy] = useState('m0');
  const [tu, setTu] = useState('');
  const [den, setDen] = useState('');
  const loc = locKy(ky, tu, den);
  const q = useQuery({
    queryKey: ['sales-overview', loc],
    enabled: !!loc,
    queryFn: () =>
      lay(
        api.GET('/v1/sales/overview', {
          params: { query: loc as { ky: 'm0'; tu?: string; den?: string } },
        }),
      ),
  });
  return (
    <>
      <TieuDe
        ten="Tổng quan bán hàng"
        phu="Doanh thu tính theo ngày đăng ký đơn (chưa VAT); đã thu theo ngày thu thực tế."
      >
        {coQuyen('DH_SUA') ? (
          <Link className="nut chinh" href="/orders">
            Tạo đơn
          </Link>
        ) : null}
      </TieuDe>
      <div className="loc">
        <OChon ten="Kỳ" luaChon={KY_TQ} value={ky} onChange={(e) => setKy(e.target.value)} />
        {ky === 'tuy' ? (
          <>
            <O ten="Từ ngày" type="date" value={tu} onChange={(e) => setTu(e.target.value)} />
            <O ten="Đến ngày" type="date" value={den} onChange={(e) => setDen(e.target.value)} />
          </>
        ) : null}
      </div>
      {loc ? null : (
        <LoiHop loi={new Error('Chọn đủ hai ngày, ngày kết thúc không trước ngày bắt đầu.')} />
      )}
      {loc ? (
        <Tai q={q}>
          {(d) => (
            <>
              <p className="mo">
                Từ {ngay(d.tu)} đến {ngay(d.den)} · so với {ngay(d.truoc_tu)} – {ngay(d.truoc_den)}
              </p>
              <SoChinh
                ds={[
                  { ten: 'Doanh thu (chưa VAT)', gia_tri: tien(d.doanh_thu) },
                  { ten: 'Tổng tiền (có VAT)', gia_tri: tien(d.tong_tien) },
                  { ten: 'Đã thu (trừ hoàn)', gia_tri: tien(d.da_thu) },
                  {
                    ten: 'Còn phải thu',
                    gia_tri: tien(d.con_phai_thu),
                    mau: d.con_phai_thu > 0 ? 'xau' : 'tot',
                  },
                  { ten: 'Đơn mới', gia_tri: d.don_moi },
                  { ten: 'Đơn hủy', gia_tri: d.don_huy },
                  ...(d.gia_von !== null ? [{ ten: 'Giá vốn', gia_tri: tien(d.gia_von) }] : []),
                  ...(d.loi_nhuan !== null
                    ? [{ ten: 'Lợi nhuận', gia_tri: tien(d.loi_nhuan) }]
                    : []),
                ]}
              />
              <p className="mo">
                Doanh thu: {chuChenhLech(d.doanh_thu, d.so_ky_truoc.doanh_thu)}. Đã thu:{' '}
                {chuChenhLech(d.da_thu, d.so_ky_truoc.da_thu)}. Đơn mới:{' '}
                {chuChenhLech(d.don_moi, d.so_ky_truoc.don_moi)}.
                {tyLeThu(d.da_thu, d.tong_tien) !== null
                  ? ` Tỷ lệ thu ${tyLeThu(d.da_thu, d.tong_tien)}% tổng tiền.`
                  : ''}
              </p>

              <The ten="Theo nhóm dịch vụ">
                <Bang
                  moTa="Doanh thu theo nhóm dịch vụ"
                  rong="Không có đơn trong kỳ."
                  rows={d.theo_nhom_dv.map((r) => ({ ...r, id: r.nhom_dv ?? '—' }))}
                  cot={[
                    { ten: 'Nhóm dịch vụ', o: (r) => r.nhom_dv ?? 'Chưa phân nhóm' },
                    { ten: 'Doanh thu', so: true, o: (r) => tien(r.doanh_thu) },
                  ]}
                />
              </The>
              <Xep ten="Khách mua nhiều" rows={d.top_khach} dau="Khách" />
              <Xep ten="Theo nhân viên" rows={d.theo_nhan_vien} dau="Nhân viên" />
              <Xep ten="Theo nguồn" rows={d.theo_nguon} dau="Nguồn" />
              <The ten="Khách nợ lớn">
                <Bang
                  moTa="Khách còn nợ nhiều nhất"
                  rong="Không có khách nợ."
                  rows={d.khach_no_lon.map((r) => ({ ...r, id: r.khach_hang_id ?? r.ten ?? '—' }))}
                  cot={[
                    {
                      ten: 'Khách',
                      o: (r) =>
                        r.khach_hang_id ? (
                          <Link href={`/customers/${r.khach_hang_id}`}>{r.ten ?? '—'}</Link>
                        ) : (
                          (r.ten ?? '—')
                        ),
                    },
                    { ten: 'Số đơn', so: true, o: (r) => r.so_don },
                    { ten: 'Còn nợ', so: true, o: (r) => tien(r.con_lai) },
                  ]}
                />
              </The>
              <The ten="Đơn giao trễ">
                <Bang
                  moTa="Đơn quá hạn giao"
                  rong="Không có đơn giao trễ."
                  rows={d.don_giao_tre}
                  cot={[
                    { ten: 'Đơn', o: (r) => <Link href={`/orders/${r.id}`}>{r.code}</Link> },
                    { ten: 'Khách', o: (r) => r.ten_khach ?? '—' },
                    { ten: 'Hẹn giao', o: (r) => ngay(r.ngay_giao) },
                    { ten: 'Trễ (ngày)', so: true, o: (r) => r.so_ngay_tre },
                  ]}
                />
              </The>
              <The ten="Dịch vụ sắp hết hạn">
                <Bang
                  moTa="Dịch vụ sắp hoặc đã hết hạn"
                  rong="Không có dịch vụ sắp hết hạn."
                  rows={d.dich_vu_sap_het_han.map((r) => ({
                    ...r,
                    id: `${r.don_hang_id}-${r.ten_dv ?? ''}-${r.ngay_het_han}`,
                  }))}
                  cot={[
                    {
                      ten: 'Đơn',
                      o: (r) => <Link href={`/orders/${r.don_hang_id}`}>{r.ma_don}</Link>,
                    },
                    { ten: 'Khách', o: (r) => r.ten_khach ?? '—' },
                    { ten: 'Dịch vụ', o: (r) => r.ten_dv ?? '—' },
                    { ten: 'Hết hạn', o: (r) => ngay(r.ngay_het_han) },
                    {
                      ten: 'Còn',
                      so: true,
                      o: (r) => (r.con_ngay < 0 ? `Quá ${-r.con_ngay} ngày` : `${r.con_ngay} ngày`),
                    },
                  ]}
                />
              </The>
            </>
          )}
        </Tai>
      ) : null}
    </>
  );
}

function Xep({ ten, rows, dau }: { ten: string; rows: Hang[]; dau: string }) {
  return (
    <The ten={ten}>
      <Bang
        moTa={ten}
        rong="Không có dữ liệu trong kỳ."
        rows={rows.map((r) => ({ ...r, id: r.khoa ?? r.ten ?? '—' }))}
        cot={[
          { ten: dau, o: (r) => r.ten ?? 'Chưa rõ' },
          { ten: 'Số đơn', so: true, o: (r) => r.so_don },
          { ten: 'Doanh thu', so: true, o: (r) => tien(r.doanh_thu) },
        ]}
      />
    </The>
  );
}
