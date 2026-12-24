'use client';

/** Người giới thiệu (`/v1/referrers`, quyền `HH_QL`). */
import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import {
  Bang,
  CacTruong,
  LocNhanh,
  LoiHop,
  Nhan,
  NutHop,
  O,
  OChon,
  SoChinh,
  Tai,
  ThanhLoc,
  The,
  TieuDe,
  TrangThai,
  Truong,
} from '../../components/ui';
import { api, khop, lay } from '../../lib/api';
import { luaChon, ngay, nhan, tien } from '../../lib/dinh-dang';
import { useGhi, useTre } from '../../lib/hooks';
import type { S } from '../../lib/kieu';
import { NutXoa } from '../gia-han-dich-vu/chung';
import { FormNguoiGt } from './form';
import { FormChot, BangHoaHong } from './hoa-hong';
import { mucLaTien } from './quy-tac';

type TtDt = NonNullable<S['Referrer']['trang_thai']>;

const phanTram = (v: number | null) =>
  v === null ? '—' : `${v.toLocaleString('vi-VN', { maximumFractionDigits: 2 })}%`;

export function DanhSachNguoiGt() {
  const router = useRouter();
  const [tim, setTim] = useState('');
  const q = useTre(tim.trim());
  const [tt, setTt] = useState('');
  const [cho, setCho] = useState('');
  const [ky, setKy] = useState({ tu: '', den: '' });
  const ds = useQuery({
    queryKey: ['referrers', q, tt, cho, ky],
    queryFn: () =>
      lay(
        api.GET('/v1/referrers', {
          params: {
            query: {
              q: q || undefined,
              trang_thai: (tt || undefined) as TtDt | undefined,
              cho_duyet: cho ? 'true' : undefined,
              tu: ky.tu || undefined,
              den: ky.den || undefined,
            },
          },
        }),
      ),
  });
  return (
    <>
      <TieuDe ten="Người giới thiệu" phu="Người giới thiệu khách và hoa hồng phải trả cho họ.">
        <Link className="nut" href="/commissions">
          Bảng hoa hồng
        </Link>
        <NutHop nut="Thêm người giới thiệu" chinh>
          {(dong) => (
            <FormNguoiGt
              xong={(n) => {
                dong();
                router.push(`/referrers/${n.id}`);
              }}
            />
          )}
        </NutHop>
      </TieuDe>
      <LocNhanh
        ten="Tỷ lệ"
        luaChon={[{ ma: 'cho', nhan: 'Chờ duyệt tỷ lệ' }]}
        value={cho}
        doi={setCho}
      />
      <ThanhLoc
        dang={[tt, ky.tu, ky.den].filter(Boolean).length}
        tim={
          <O
            ten="Tìm người giới thiệu"
            type="search"
            placeholder="Mã, tên, SĐT"
            value={tim}
            onChange={(e) => setTim(e.target.value)}
          />
        }
      >
        <OChon
          ten="Trạng thái"
          trong="Tất cả"
          luaChon={luaChon('TT_DT')}
          value={tt}
          onChange={(e) => setTt(e.target.value)}
        />
        <O
          ten="Đơn từ ngày"
          type="date"
          value={ky.tu}
          onChange={(e) => setKy((x) => ({ ...x, tu: e.target.value }))}
        />
        <O
          ten="Đến ngày"
          type="date"
          value={ky.den}
          onChange={(e) => setKy((x) => ({ ...x, den: e.target.value }))}
        />
      </ThanhLoc>
      <Tai q={ds}>
        {(d) => (
          <>
            <SoChinh
              ds={[
                { ten: 'Doanh thu', gia_tri: tien(d.tong.doanh_thu) },
                { ten: 'Hoa hồng tính', gia_tri: tien(d.tong.hoa_hong_tinh) },
                { ten: 'Chưa chốt', gia_tri: tien(d.tong.chua_chot) },
                { ten: 'Chờ chi', gia_tri: tien(d.tong.cho_chi) },
              ]}
            />
            <The>
              <Bang
                moTa="Danh sách người giới thiệu"
                rows={d.rows}
                rong="Chưa có người giới thiệu."
                cot={[
                  { ten: 'Mã', o: (r) => <Link href={`/referrers/${r.id}`}>{r.code}</Link> },
                  { ten: 'Họ tên', o: (r) => r.ho_ten },
                  { ten: 'SĐT', o: (r) => r.sdt ?? '—' },
                  {
                    ten: 'Tỷ lệ',
                    o: (r) =>
                      r.cho_duyet ? <Nhan mau="canh">Chờ duyệt</Nhan> : phanTram(r.ty_le_hh),
                  },
                  { ten: 'Khách', so: true, o: (r) => r.so_khach },
                  { ten: 'Đơn', so: true, o: (r) => r.so_don },
                  { ten: 'Doanh thu', so: true, o: (r) => tien(r.doanh_thu) },
                  { ten: 'Chưa chốt', so: true, o: (r) => tien(r.chua_chot) },
                  { ten: 'Chờ chi', so: true, o: (r) => tien(r.cho_chi) },
                  { ten: 'Đã chi', so: true, o: (r) => tien(r.da_chi) },
                ]}
              />
            </The>
          </>
        )}
      </Tai>
    </>
  );
}

/** Nhập tỷ lệ là duyệt: gửi lại đúng tỷ lệ đang chờ. */
function NutDuyetTyLe({ n }: { n: S['ReferrerDetail'] }) {
  const m = useGhi((v: { version: number; ty_le_hh: number }) =>
    lay(
      api.PATCH('/v1/referrers/{id}', {
        params: { path: { id: n.id }, header: { 'If-Match': khop(v.version) } },
        body: { ty_le_hh: v.ty_le_hh },
      }),
    ),
  );
  if (!n.cho_duyet || n.ty_le_hh === null) return null;
  return (
    <>
      <button
        type="button"
        disabled={m.isPending}
        onClick={() => m.mutate({ version: n.version, ty_le_hh: n.ty_le_hh! })}
      >
        Duyệt tỷ lệ {phanTram(n.ty_le_hh)}
      </button>
      <LoiHop loi={m.error} />
    </>
  );
}

export function ChiTietNguoiGt({ id }: { id: string }) {
  const q = useQuery({
    queryKey: ['referrers', id],
    queryFn: () => lay(api.GET('/v1/referrers/{id}', { params: { path: { id } } })),
  });
  return (
    <Tai q={q}>
      {(d) => (
        <>
          <TieuDe
            ten={d.ho_ten}
            phu={d.code}
            ve={{ href: '/referrers', nhan: 'Danh sách người giới thiệu' }}
          >
            <NutDuyetTyLe n={d} />
            <NutHop nut="Sửa" ten="Sửa người giới thiệu">
              {(dong) => <FormNguoiGt n={d} xong={dong} />}
            </NutHop>
            <NutHop nut="Chốt hoa hồng" ten={`Chốt hoa hồng ${d.ho_ten}`} chinh>
              {(dong) => <FormChot ngtCode={d.code} xong={dong} />}
            </NutHop>
            <NutXoa
              ten="Xóa người giới thiệu"
              cau={`Xóa ${d.code}? Chỉ xóa được người chưa gắn đơn, khách, bảng hoa hồng.`}
              ve="/referrers"
              xoa={() =>
                lay(
                  api.DELETE('/v1/referrers/{id}', {
                    params: { path: { id: d.id }, header: { 'If-Match': khop(d.version) } },
                  }),
                )
              }
            />
          </TieuDe>
          <SoChinh
            ds={[
              { ten: 'Chưa chốt', gia_tri: tien(d.chua_chot) },
              { ten: 'Khách', gia_tri: d.khach_hang.length },
              { ten: 'Đơn', gia_tri: d.don_hang.length },
            ]}
          />
          <The ten="Thông tin">
            <p>
              <TrangThai ma={d.trang_thai} nhan={nhan('TT_DT', d.trang_thai)} />{' '}
              {d.cho_duyet ? <Nhan mau="canh">Tỷ lệ chờ duyệt</Nhan> : null}
            </p>
            <CacTruong>
              <Truong ten="Số điện thoại">{d.sdt}</Truong>
              <Truong ten="Email">{d.email}</Truong>
              <Truong ten="Nghề nghiệp, quan hệ">{d.quan_he}</Truong>
              <Truong ten="Tỷ lệ hoa hồng">
                {d.ty_le_hh === null ? null : phanTram(d.ty_le_hh)}
              </Truong>
              <Truong ten="Khi NCC thu trực tiếp">
                {d.hhgt_kieu
                  ? [
                      nhan('HHGT_KIEU', d.hhgt_kieu),
                      d.hhgt_muc === null
                        ? null
                        : mucLaTien(d.hhgt_kieu)
                          ? tien(d.hhgt_muc)
                          : phanTram(d.hhgt_muc),
                    ]
                      .filter(Boolean)
                      .join(': ')
                  : 'Theo tỷ lệ của đơn'}
              </Truong>
              <Truong ten="Ngân hàng">{d.ngan_hang}</Truong>
              <Truong ten="Số tài khoản">{d.so_tk}</Truong>
              <Truong ten="Chủ tài khoản">{d.chu_tk}</Truong>
              <Truong ten="Ghi chú">{d.ghi_chu}</Truong>
            </CacTruong>
          </The>
          <The ten="Bảng hoa hồng đã chốt">
            <BangHoaHong rows={d.hoa_hong.map((h) => ({ ...h, ten_ngt: d.ho_ten }))} />
          </The>
          <The ten="Khoản đã thu">
            <Bang
              moTa="Khoản thu tính hoa hồng"
              rows={d.khoan_thu.map((k, i) => ({ ...k, id: `${k.phieu}-${i}` }))}
              toiDa={10}
              rong="Chưa có khoản thu."
              cot={[
                { ten: 'Phiếu', o: (k) => k.phieu },
                { ten: 'Đơn', o: (k) => k.don },
                { ten: 'Khách', o: (k) => k.khach ?? '—' },
                { ten: 'Ngày', o: (k) => ngay(k.ngay) },
                { ten: 'Cơ sở', so: true, o: (k) => tien(k.co_so) },
                { ten: 'Tỷ lệ', so: true, o: (k) => phanTram(k.ty_le) },
                { ten: 'Hoa hồng', so: true, o: (k) => tien(k.hoa_hong) },
                { ten: 'Đã chốt ở', o: (k) => k.da_chot ?? 'Chưa chốt' },
              ]}
            />
          </The>
          <The ten="Đơn hàng">
            <Bang
              moTa="Đơn hàng của người giới thiệu"
              rows={d.don_hang}
              toiDa={10}
              cot={[
                { ten: 'Đơn', o: (r) => <Link href={`/orders/${r.id}`}>{r.code}</Link> },
                { ten: 'Ngày', o: (r) => ngay(r.ngay_dang_ky) },
                { ten: 'Khách', o: (r) => r.ten_khach_hang ?? '—' },
                { ten: 'Trạng thái', o: (r) => nhan('TT_DON', r.trang_thai) },
                { ten: 'Tổng tiền', so: true, o: (r) => tien(r.tong_tien) },
                { ten: 'Đã thu', so: true, o: (r) => tien(r.da_thu) },
                { ten: 'Tỷ lệ', so: true, o: (r) => phanTram(r.ty_le_hh) },
              ]}
            />
          </The>
          <The ten="Khách đã giới thiệu">
            <Bang
              moTa="Khách đã giới thiệu"
              rows={d.khach_hang}
              toiDa={10}
              cot={[
                { ten: 'Khách', o: (r) => <Link href={`/customers/${r.id}`}>{r.ten_dn}</Link> },
                { ten: 'Bắt đầu', o: (r) => ngay(r.ngay_bat_dau) },
                { ten: 'Phụ trách', o: (r) => r.ten_nv_phu_trach ?? '—' },
                { ten: 'Doanh thu', so: true, o: (r) => tien(r.doanh_thu) },
              ]}
            />
          </The>
        </>
      )}
    </Tai>
  );
}
