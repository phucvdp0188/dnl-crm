'use client';

/** Đối tác và công nợ phải trả (`/v1/partners`, quyền `DT_QL`). */
import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { NutXuat } from '../../components/nut-xuat';
import {
  Bang,
  CacTruong,
  Form,
  LocNhanh,
  LoiHop,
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
import { homNay, luaChon, ngay, nhan, tien } from '../../lib/dinh-dang';
import { useGhi, useTre } from '../../lib/hooks';
import type { S } from '../../lib/kieu';
import { tenTepXuat } from '../../lib/xuat';
import { NutXoa } from '../gia-han-dich-vu/chung';
import { FormDoiTac } from './form';
import { kiemPhieu, thanhPhieu, type NhapPhieu } from './quy-tac';
import { bangXuatDoiTac, trangXuatDoiChieu } from './xuat';

type TtDt = NonNullable<S['Partner']['trang_thai']>;

export function DanhSachDoiTac() {
  const router = useRouter();
  const [tim, setTim] = useState('');
  const q = useTre(tim.trim());
  const [tt, setTt] = useState('');
  const [no, setNo] = useState('');
  const [ky, setKy] = useState({ tu: '', den: '' });
  const ds = useQuery({
    queryKey: ['partners', q, tt, no, ky],
    queryFn: () =>
      lay(
        api.GET('/v1/partners', {
          params: {
            query: {
              q: q || undefined,
              trang_thai: (tt || undefined) as TtDt | undefined,
              con_no: no === 'no' ? 'true' : undefined,
              con_hoa_hong: no === 'hh' ? 'true' : undefined,
              tu: ky.tu || undefined,
              den: ky.den || undefined,
            },
          },
        }),
      ),
  });
  return (
    <>
      <TieuDe ten="Đối tác" phu="Nhà cung cấp: công nợ phải trả và hoa hồng giới thiệu phải thu.">
        {ds.data ? (
          <NutXuat
            dung={async () => ({
              tep: tenTepXuat('doi-tac'),
              trang: [bangXuatDoiTac(ds.data)],
            })}
          />
        ) : null}
        <NutHop nut="Thêm đối tác" chinh>
          {(dong) => (
            <FormDoiTac
              xong={(d) => {
                dong();
                router.push(`/partners/${d.id}`);
              }}
            />
          )}
        </NutHop>
      </TieuDe>
      <LocNhanh
        ten="Còn số dư"
        luaChon={[
          { ma: 'no', nhan: 'Còn phải trả' },
          { ma: 'hh', nhan: 'Còn hoa hồng' },
        ]}
        value={no}
        doi={setNo}
      />
      <ThanhLoc
        dang={[tt, ky.tu, ky.den].filter(Boolean).length}
        tim={
          <O
            ten="Tìm đối tác"
            type="search"
            placeholder="Mã, tên, MST, SĐT"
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
          ten="Phát sinh từ ngày"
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
                { ten: 'Phát sinh', gia_tri: tien(d.tong.phat_sinh) },
                { ten: 'Đã trả', gia_tri: tien(d.tong.da_tra) },
                {
                  ten: 'Còn phải trả',
                  gia_tri: tien(d.tong.con_lai),
                  mau: d.tong.con_lai > 0 ? 'xau' : undefined,
                },
                { ten: 'Hoa hồng còn thu', gia_tri: tien(d.tong.hh_con_lai) },
              ]}
            />
            <The>
              <Bang
                moTa="Danh sách đối tác"
                rows={d.rows}
                rong="Chưa có đối tác."
                cot={[
                  { ten: 'Mã', o: (r) => <Link href={`/partners/${r.id}`}>{r.code}</Link> },
                  { ten: 'Tên', o: (r) => r.ten_dt },
                  { ten: 'SĐT', o: (r) => r.sdt ?? '—' },
                  {
                    ten: 'Trạng thái',
                    o: (r) => <TrangThai ma={r.trang_thai} nhan={nhan('TT_DT', r.trang_thai)} />,
                  },
                  { ten: 'Đầu kỳ', so: true, o: (r) => tien(r.dau_ky) },
                  { ten: 'Phát sinh', so: true, o: (r) => tien(r.phat_sinh) },
                  { ten: 'Đã trả', so: true, o: (r) => tien(r.da_tra) },
                  { ten: 'Còn phải trả', so: true, o: (r) => tien(r.con_lai) },
                  { ten: 'Hoa hồng còn thu', so: true, o: (r) => tien(r.hh_con_lai) },
                ]}
              />
            </The>
          </>
        )}
      </Tai>
    </>
  );
}

const PHIEU_TRONG: NhapPhieu = { so_tien: '', ngay: '', hinh_thuc: 'chuyen_khoan', ghi_chu: '' };

function OPhieu({ v, dat }: { v: NhapPhieu; dat: (v: NhapPhieu) => void }) {
  const doi = (k: keyof NhapPhieu) => (e: { target: { value: string } }) =>
    dat({ ...v, [k]: e.target.value });
  return (
    <>
      <O
        ten="Số tiền (₫)"
        required
        inputMode="numeric"
        value={v.so_tien}
        onChange={doi('so_tien')}
      />
      <O ten="Ngày" type="date" max={homNay()} value={v.ngay} onChange={doi('ngay')} />
      <OChon
        ten="Hình thức"
        luaChon={luaChon('HINH_THUC_TT')}
        value={v.hinh_thuc}
        onChange={doi('hinh_thuc')}
      />
      <O ten="Ghi chú" maxLength={1000} value={v.ghi_chu} onChange={doi('ghi_chu')} />
    </>
  );
}

function FormChiTra({ d, xong }: { d: S['PartnerDetail']; xong: () => void }) {
  const [v, setV] = useState(PHIEU_TRONG);
  const [loai, setLoai] = useState<'chi' | 'thu'>('chi');
  const [loiWeb, setLoiWeb] = useState<Error | null>(null);
  const m = useGhi(
    (body: S['PartnerPayCreate'], khoa) =>
      lay(
        api.POST('/v1/partners/{id}:pay', {
          params: { path: { id: d.id }, header: { 'Idempotency-Key': khoa } },
          body,
        }),
      ),
    xong,
  );
  return (
    <Form
      nut="Lập phiếu"
      dangGui={m.isPending}
      loi={loiWeb ?? m.error}
      onGui={() => {
        const l = kiemPhieu(v, homNay());
        setLoiWeb(l ? new Error(l) : null);
        if (!l) m.mutate({ ...thanhPhieu(v), loai });
      }}
    >
      <p className="mo">Còn phải trả {tien(d.cong_no.con_lai)}.</p>
      <OChon
        ten="Loại phiếu"
        luaChon={[
          { ma: 'chi', nhan: 'Công ty trả đối tác' },
          { ma: 'thu', nhan: 'Đối tác hoàn tiền cho công ty' },
        ]}
        value={loai}
        onChange={(e) => setLoai(e.target.value as 'chi' | 'thu')}
      />
      <OPhieu v={v} dat={setV} />
    </Form>
  );
}

function FormNhanHoaHong({ d, xong }: { d: S['PartnerDetail']; xong: () => void }) {
  const [v, setV] = useState(PHIEU_TRONG);
  const [don, setDon] = useState('');
  const [du, setDu] = useState(false);
  const [loiWeb, setLoiWeb] = useState<Error | null>(null);
  const m = useGhi(
    (body: S['ReceiveCommissionCreate'], khoa) =>
      lay(
        api.POST('/v1/partners/{id}:receive-commission', {
          params: { path: { id: d.id }, header: { 'Idempotency-Key': khoa } },
          body,
        }),
      ),
    xong,
  );
  const cho = d.cho_hoa_hong.filter((c) => c.con_lai > 0);
  return (
    <Form
      nut="Ghi nhận"
      dangGui={m.isPending}
      loi={loiWeb ?? m.error}
      onGui={() => {
        const l = kiemPhieu(v, homNay());
        setLoiWeb(l ? new Error(l) : null);
        if (!l) {
          m.mutate({ ...thanhPhieu(v), ...(don ? { ma_don: don } : {}), cho_phep_du: du });
        }
      }}
    >
      <p className="mo">Tiền được ghi cho đơn cũ trước, trừ khi chọn một đơn.</p>
      <OChon
        ten="Chỉ ghi cho đơn"
        trong="Mọi đơn đang chờ"
        luaChon={cho.map((c) => ({ ma: c.don, nhan: `${c.don} · còn ${tien(c.con_lai)}` }))}
        value={don}
        onChange={(e) => setDon(e.target.value)}
      />
      <OPhieu v={v} dat={setV} />
      <label>
        <input type="checkbox" checked={du} onChange={(e) => setDu(e.target.checked)} /> Cho phép
        phần dư thành khoản nhận trước
      </label>
    </Form>
  );
}

const TINH_TRANG_HH: Record<S['PartnerDetail']['lich_su'][number]['tinh_trang'], string> = {
  cho_ncc_xac_nhan: 'Chờ NCC xác nhận',
  cho_nhan_hoa_hong: 'Chờ nhận hoa hồng',
  nhan_mot_phan: 'Nhận một phần',
  da_nhan: 'Đã nhận',
};

function BangPhieu({ ten, rows }: { ten: string; rows: S['PartnerDetail']['phieu'] }) {
  return (
    <The ten={ten}>
      <Bang
        moTa={ten}
        rows={rows}
        toiDa={10}
        rong="Chưa có phiếu."
        cot={[
          { ten: 'Mã', o: (p) => p.code },
          { ten: 'Loại', o: (p) => nhan('LOAI_TC', p.loai) },
          { ten: 'Ngày', o: (p) => ngay(p.ngay) },
          {
            ten: 'Đơn',
            o: (p) => (p.don_id ? <Link href={`/orders/${p.don_id}`}>{p.don}</Link> : '—'),
          },
          { ten: 'Hình thức', o: (p) => nhan('HINH_THUC_TT', p.hinh_thuc) },
          { ten: 'Người lập', o: (p) => p.ten_nguoi_thu ?? '—' },
          { ten: 'Ghi chú', o: (p) => p.ghi_chu ?? '—' },
          { ten: 'Số tiền', so: true, o: (p) => tien(p.so_tien) },
        ]}
      />
    </The>
  );
}

export function ChiTietDoiTac({ id }: { id: string }) {
  const [ky, setKy] = useState({ tu: '', den: '' });
  const q = useQuery({
    queryKey: ['partners', id, ky],
    queryFn: () =>
      lay(
        api.GET('/v1/partners/{id}', {
          params: { path: { id }, query: { tu: ky.tu || undefined, den: ky.den || undefined } },
        }),
      ),
    // Đổi kỳ không làm trống trang.
    placeholderData: (cu) => (cu?.id === id ? cu : undefined),
  });
  return (
    <Tai q={q}>
      {(d) => (
        <>
          <TieuDe ten={d.ten_dt} phu={d.code} ve={{ href: '/partners', nhan: 'Danh sách đối tác' }}>
            <NutXuat
              dung={async () => ({
                tep: tenTepXuat('doi-chieu-doi-tac'),
                trang: trangXuatDoiChieu(d),
              })}
            />
            <NutHop nut="Sửa" ten="Sửa đối tác">
              {(dong) => <FormDoiTac d={d} xong={dong} />}
            </NutHop>
            <NutHop nut="Chi trả" ten="Phiếu chi trả đối tác" chinh>
              {(dong) => <FormChiTra d={d} xong={dong} />}
            </NutHop>
            <NutHop nut="Nhận hoa hồng" ten="Nhận hoa hồng đối tác trả">
              {(dong) => <FormNhanHoaHong d={d} xong={dong} />}
            </NutHop>
            <NutXoa
              ten="Xóa đối tác"
              cau={`Xóa ${d.code}? Chỉ xóa được đối tác chưa dùng ở đâu.`}
              ve="/partners"
              xoa={() =>
                lay(
                  api.DELETE('/v1/partners/{id}', {
                    params: { path: { id: d.id }, header: { 'If-Match': khop(d.version) } },
                  }),
                )
              }
            />
          </TieuDe>
          <ThanhLoc dang={[ky.tu, ky.den].filter(Boolean).length}>
            <O
              ten="Từ ngày"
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
          <LoiHop loi={q.error} />
          <SoChinh
            ds={[
              { ten: 'Đầu kỳ', gia_tri: tien(d.cong_no.dau_ky) },
              { ten: 'Phát sinh', gia_tri: tien(d.cong_no.phat_sinh) },
              { ten: 'Đã trả', gia_tri: tien(d.cong_no.da_tra) },
              {
                ten: 'Còn phải trả',
                gia_tri: tien(d.cong_no.con_lai),
                mau: d.cong_no.con_lai > 0 ? 'xau' : undefined,
              },
            ]}
          />
          <SoChinh
            ds={[
              { ten: 'Hoa hồng phát sinh', gia_tri: tien(d.cong_no.hh_phat_sinh) },
              { ten: 'Hoa hồng đã nhận', gia_tri: tien(d.cong_no.hh_da_nhan) },
              { ten: 'Hoa hồng còn thu', gia_tri: tien(d.cong_no.hh_con_lai) },
            ]}
          />
          <The ten="Thông tin">
            <p>
              <TrangThai ma={d.trang_thai} nhan={nhan('TT_DT', d.trang_thai)} />
            </p>
            <CacTruong>
              <Truong ten="Mã số thuế">{d.mst}</Truong>
              <Truong ten="Địa chỉ">{d.dia_chi}</Truong>
              <Truong ten="Người đại diện">{d.nguoi_dai_dien}</Truong>
              <Truong ten="Số điện thoại">{d.sdt}</Truong>
              <Truong ten="Email">{d.email}</Truong>
              <Truong ten="Ngân hàng">{d.ngan_hang}</Truong>
              <Truong ten="Số tài khoản">{d.so_tk}</Truong>
              <Truong ten="Chủ tài khoản">{d.chu_tk}</Truong>
              <Truong ten="Công nợ đầu kỳ">
                {d.cong_no_dau_ky === null ? null : tien(d.cong_no_dau_ky)}
              </Truong>
              <Truong ten="Ngày đầu kỳ">{d.ngay_dau_ky ? ngay(d.ngay_dau_ky) : null}</Truong>
              <Truong ten="Hoa hồng mặc định">{d.hh_gioi_thieu}</Truong>
              <Truong ten="Ghi chú">{d.ghi_chu}</Truong>
            </CacTruong>
          </The>
          <The ten="Dòng đơn đã đặt">
            <Bang
              moTa="Dòng đơn đặt đối tác"
              rows={d.dong}
              toiDa={10}
              rong="Chưa có đơn đặt đối tác này."
              cot={[
                { ten: 'Đơn', o: (l) => <Link href={`/orders/${l.don_id}`}>{l.don}</Link> },
                { ten: 'Ngày', o: (l) => ngay(l.ngay) },
                { ten: 'Khách', o: (l) => l.ten_khach ?? '—' },
                { ten: 'Dịch vụ', o: (l) => l.ten_dv ?? '—' },
                { ten: 'Cách bán', o: (l) => (l.ncc_thu ? 'NCC thu' : 'Công ty bán') },
                { ten: 'Giá thu khách', so: true, o: (l) => tien(l.gia_thu_khach) },
                { ten: 'Tiền nhập', so: true, o: (l) => tien(l.thanh_tien_nhap) },
              ]}
            />
          </The>
          <BangPhieu ten="Phiếu chi trả" rows={d.phieu} />
          <The ten="Phát sinh theo tháng">
            <Bang
              moTa="Phát sinh phải trả theo tháng"
              rows={d.theo_thang.map((t) => ({ ...t, id: t.ky }))}
              toiDa={12}
              cot={[
                { ten: 'Tháng', o: (t) => t.ky },
                { ten: 'Phải trả', so: true, o: (t) => tien(t.gia_tri) },
              ]}
            />
          </The>
          <The ten="Hoa hồng theo dòng đơn">
            <p className="mo">
              {d.lich_su_tong.so_don} đơn · còn thu {tien(d.lich_su_tong.con_lai)} · chờ xác nhận{' '}
              {tien(d.lich_su_tong.cho_xac_nhan)}
            </p>
            <Bang
              moTa="Hoa hồng giới thiệu theo dòng đơn"
              rows={d.lich_su}
              toiDa={10}
              rong="Chưa có dòng nào đối tác thu trực tiếp."
              cot={[
                { ten: 'Đơn', o: (l) => <Link href={`/orders/${l.don_id}`}>{l.don}</Link> },
                { ten: 'Ngày', o: (l) => ngay(l.ngay) },
                { ten: 'Khách', o: (l) => l.ten_khach ?? '—' },
                { ten: 'Dịch vụ', o: (l) => l.ten_dv ?? '—' },
                { ten: 'Khách trả NCC', o: (l) => ngay(l.ncc_da_thu) },
                { ten: 'Tình trạng', o: (l) => TINH_TRANG_HH[l.tinh_trang] },
                { ten: 'Hoa hồng', so: true, o: (l) => tien(l.hhncc) },
                { ten: 'Đã nhận', so: true, o: (l) => tien(l.da_nhan) },
              ]}
            />
          </The>
          <BangPhieu ten="Phiếu hoa hồng" rows={d.phieu_hoa_hong} />
          <p>
            <Link href="/partner-referrals">Xem khách gửi đối tác</Link>
          </p>
        </>
      )}
    </Tai>
  );
}
