'use client';

import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { ChonKhach } from '../../components/chon';
import { DsTep, PhienBan } from '../../components/tep';
import {
  Bang,
  CacTruong,
  LoiHop,
  NutHop,
  O,
  Tai,
  TaiThem,
  The,
  TieuDe,
  TrangThai,
  Truong,
  LocNhanh,
  ThanhLoc,
  SoChinh,
  OChon,
} from '../../components/ui';
import { BuocTrangThai } from '../../components/buoc-trang-thai';
import { api, lay } from '../../lib/api';
import { luaChon, ngay, nhan, tien } from '../../lib/dinh-dang';
import { useDanhSach, useQuyen, useTre } from '../../lib/hooks';
import type { S } from '../../lib/kieu';
import { NutXuatCsv } from '../../components/nut-xuat-csv';
import { FormSuaHopDong, FormThanhLy, XacNhanKichHoat } from './hanh-dong';
import { FormTaoHopDong } from './tao-truc-tiep';
import { TabPhuLuc, TabVanBan } from './van-ban';
import { CACH_TINH_GIA, coTheKichHoat, coTheSua, coTheThanhLy, nhanCachTinhGia } from './quy-tac';

type TtHd = NonNullable<S['Contract']['trang_thai']>;

/** Danh sách hợp đồng (HD_XEM). Hợp đồng tạo từ báo giá hoặc đơn, nên không có nút thêm. */
export function DanhSachHopDong() {
  const coQuyen = useQuyen();
  const router = useRouter();
  const sp = useSearchParams();
  // Thẻ Tổng quan truyền thêm `khach_tt`; chỉ đọc từ URL, không có ô lọc riêng.
  const khachTtUrl = sp.get('khach_tt');
  const khachTt =
    khachTtUrl === 'dang_hop_tac' || khachTtUrl === 'tam_dung' || khachTtUrl === 'tat_ca'
      ? khachTtUrl
      : undefined;
  const [tim, setTim] = useState('');
  const q = useTre(tim.trim());
  const [tt, setTt] = useState(sp.get('trang_thai') ?? '');
  const [khach, setKhach] = useState('');
  const [loai, setLoai] = useState('');
  const [cach, setCach] = useState('');
  const ds = useDanhSach(['contracts', q, tt, khach, khachTt, loai, cach], (cursor) =>
    lay(
      api.GET('/v1/contracts', {
        params: {
          query: {
            q: q || undefined,
            trang_thai: (tt || undefined) as TtHd | undefined,
            khach_hang_id: khach || undefined,
            khach_tt: khachTt,
            loai_hd: (loai || undefined) as S['ContractCreate']['loai_hd'],
            cach_tinh_gia: (cach || undefined) as S['ContractCreate']['cach_tinh_gia'],
            cursor,
          },
        },
      }),
    ),
  );
  return (
    <>
      <TieuDe ten="Hợp đồng" phu="Tạo từ báo giá đã chấp nhận, từ đơn hàng, hoặc tạo trực tiếp.">
        <NutXuatCsv
          duong="/v1/contracts:export"
          tep="hop-dong"
          loc={{
            q: q || undefined,
            trang_thai: tt,
            khach_hang_id: khach,
            loai_hd: loai,
            cach_tinh_gia: cach,
          }}
        />
        {coQuyen('HD_SUA') ? (
          <NutHop nut="Tạo hợp đồng" ten="Tạo hợp đồng trực tiếp" chinh>
            {(dong) => (
              <FormTaoHopDong
                xong={(h) => {
                  dong();
                  router.push(`/contracts/${h.id}`);
                }}
              />
            )}
          </NutHop>
        ) : null}
      </TieuDe>
      <LocNhanh ten="Trạng thái" luaChon={luaChon('TT_HD')} value={tt} doi={setTt} />
      <ThanhLoc
        dang={(khach ? 1 : 0) + (loai ? 1 : 0) + (cach ? 1 : 0)}
        tim={
          <O
            ten="Tìm hợp đồng"
            type="search"
            placeholder="Mã hoặc số hợp đồng"
            value={tim}
            onChange={(e) => setTim(e.target.value)}
          />
        }
      >
        <ChonKhach giaTri={khach} doi={setKhach} />
        <OChon
          ten="Loại hợp đồng"
          trong="Tất cả"
          luaChon={luaChon('LOAI_HD')}
          value={loai}
          onChange={(e) => setLoai(e.target.value)}
        />
        <OChon
          ten="Cách tính giá"
          trong="Tất cả"
          luaChon={CACH_TINH_GIA}
          value={cach}
          onChange={(e) => setCach(e.target.value)}
        />
      </ThanhLoc>
      <The>
        <LoiHop loi={ds.error} />
        {ds.isPending ? (
          <p role="status">Đang tải…</p>
        ) : (
          <Bang
            moTa="Danh sách hợp đồng"
            rong="Không có hợp đồng."
            rows={ds.rows}
            cot={[
              {
                ten: 'Hợp đồng',
                o: (r) => <Link href={`/contracts/${r.id}`}>{r.so_hd ?? r.code}</Link>,
              },
              { ten: 'Khách', o: (r) => r.ten_khach_hang ?? '—' },
              { ten: 'Loại', o: (r) => nhan('LOAI_HD', r.loai_hd) },
              { ten: 'Ngày ký', o: (r) => ngay(r.ngay_ky) },
              { ten: 'Từ ngày', o: (r) => ngay(r.tu_ngay) },
              { ten: 'Đến ngày', o: (r) => ngay(r.den_ngay) },
              { ten: 'Giá trị', so: true, o: (r) => tien(r.gia_tri) },
              { ten: 'Cách tính', o: (r) => nhanCachTinhGia(r.cach_tinh_gia) },
              {
                ten: 'Trạng thái',
                o: (r) => <TrangThai ma={r.trang_thai} nhan={nhan('TT_HD', r.trang_thai)} />,
              },
            ]}
          />
        )}
        <TaiThem q={ds} />
      </The>
    </>
  );
}

/** Xem, sửa, kích hoạt, thanh lý (HD_SUA). Hợp đồng tạo từ báo giá hoặc đơn, không tạo tay. */
export function ChiTietHopDong({ id }: { id: string }) {
  const coQuyen = useQuyen();
  const q = useQuery({
    queryKey: ['contracts', id],
    queryFn: () => lay(api.GET('/v1/contracts/{id}', { params: { path: { id } } })),
  });
  return (
    <Tai q={q}>
      {(h) => (
        <>
          <TieuDe
            ten={`Hợp đồng ${h.so_hd ?? h.code}`}
            phu={h.code}
            ve={{ href: '/contracts', nhan: 'Danh sách hợp đồng' }}
          >
            {coQuyen('HD_SUA') && coTheSua(h.trang_thai) ? (
              <NutHop nut="Sửa" ten="Sửa hợp đồng">
                {(dong) => <FormSuaHopDong h={h} xong={dong} />}
              </NutHop>
            ) : null}
            {coQuyen('HD_SUA') && coTheKichHoat(h.trang_thai) ? (
              <NutHop nut="Kích hoạt" ten="Kích hoạt hợp đồng" chinh>
                {(dong) => <XacNhanKichHoat h={h} xong={dong} />}
              </NutHop>
            ) : null}
            {coQuyen('HD_SUA') && coTheThanhLy(h.trang_thai) ? (
              <NutHop nut="Thanh lý" ten="Thanh lý hợp đồng" nguyHiem>
                {(dong) => <FormThanhLy h={h} xong={dong} />}
              </NutHop>
            ) : null}
          </TieuDe>
          <BuocTrangThai loai="hop_dong" ma={h.trang_thai} />
          <SoChinh
            ds={[
              { ten: 'Giá trị', gia_tri: tien(h.gia_tri) },
              { ten: 'Từ ngày', gia_tri: ngay(h.tu_ngay) },
              { ten: 'Đến ngày', gia_tri: ngay(h.den_ngay) },
            ]}
          />
          <The ten="Thông tin">
            <p>
              <TrangThai ma={h.trang_thai} nhan={nhan('TT_HD', h.trang_thai)} />
            </p>
            <CacTruong>
              <Truong ten="Khách hàng">
                {h.khach_hang_id ? (
                  <Link href={`/customers/${h.khach_hang_id}`}>{h.ten_khach_hang}</Link>
                ) : null}
              </Truong>
              <Truong ten="Loại">{nhan('LOAI_HD', h.loai_hd)}</Truong>
              <Truong ten="Ngày ký">{ngay(h.ngay_ky)}</Truong>
              <Truong ten="Cách tính giá">{nhanCachTinhGia(h.cach_tinh_gia)}</Truong>
              {h.bao_gia_id ? (
                <Truong ten="Báo giá">
                  <Link href={`/quotes/${h.bao_gia_id}`}>Xem báo giá</Link>
                </Truong>
              ) : null}
              {h.don_hang_id ? (
                <Truong ten="Đơn hàng">
                  <Link href={`/orders/${h.don_hang_id}`}>Xem đơn hàng</Link>
                </Truong>
              ) : null}
              <Truong ten="Link file">
                {h.link_file ? (
                  <DsTep loai="hop_dong" doiTuongId={h.id} ds={[h.link_file]} />
                ) : null}
              </Truong>
              <Truong ten="Link bản đã ký">
                {h.link_ban_ky ? (
                  <DsTep loai="hop_dong" doiTuongId={h.id} ds={[h.link_ban_ky]} />
                ) : null}
              </Truong>
              <Truong ten="File đã tải lên">
                <PhienBan
                  ten={h.so_hd ?? h.code}
                  loai="hop_dong"
                  doiTuongId={h.id}
                  dangDung={h.link_ban_ky ? [h.link_ban_ky] : []}
                />
              </Truong>
              {h.trang_thai === 'thanh_ly' ? (
                <>
                  <Truong ten="Ngày thanh lý">{ngay(h.ngay_thanh_ly)}</Truong>
                  <Truong ten="Lý do thanh lý">{h.ly_do_thanh_ly}</Truong>
                </>
              ) : null}
              <Truong ten="Ghi chú">{h.ghi_chu}</Truong>
            </CacTruong>
          </The>
          {h.trang_thai !== 'nhap' ? null : (
            <p className="mo" role="note">
              Kích hoạt hợp đồng trước khi lập phụ lục.
            </p>
          )}
          <TabVanBan h={h} />
          <TabPhuLuc h={h} />
        </>
      )}
    </Tai>
  );
}
