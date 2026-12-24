'use client';

/** Chốt và chi hoa hồng người giới thiệu (`/v1/commissions`, quyền `HH_QL`). */
import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useState } from 'react';
import {
  Bang,
  Form,
  LocNhanh,
  NutHop,
  O,
  OChon,
  OVan,
  SoChinh,
  Tai,
  ThanhLoc,
  The,
  TieuDe,
  TrangThai,
  ThongBaoTot,
} from '../../components/ui';
import { api, khop, lay } from '../../lib/api';
import { homNay, luaChon, ngay, nhan, tien } from '../../lib/dinh-dang';
import { useGhi, useTre } from '../../lib/hooks';
import type { S } from '../../lib/kieu';
import { docTienCoDau, kiemChot, thanhChot, type NhapChot } from './quy-tac';

type Hh = S['Commission'];
/** Dòng bảng ở chi tiết người giới thiệu không kèm hai trường tên. */
type DongHh = Omit<Hh, 'ten_ngt' | 'ten_nguoi_chot'> & { ten_ngt: string | null };

/**
 * Hợp đồng ghi nhầm hai dấu `::` (K18) còn máy chủ nhận một dấu. Sửa `openapi.yaml` xong thì dòng này
 * báo lỗi kiểu: gọi thẳng đường dẫn rồi bỏ hằng này.
 */
const DUONG_CHOT = '/v1/commissions:close' as '/v1/commissions::close';

const useNguoiGt = () =>
  useQuery({
    queryKey: ['referrers', 'options'],
    queryFn: () => lay(api.GET('/v1/referrers/options')),
  }).data?.rows.map((n) => ({ ma: n.code, nhan: `${n.code} · ${n.ho_ten}` })) ?? [];

export function FormChot({ ngtCode, xong }: { ngtCode?: string; xong: () => void }) {
  const ds = useNguoiGt();
  const [v, setV] = useState<NhapChot>({
    tu_ngay: '',
    den_ngay: homNay(),
    ngt_code: ngtCode ?? '',
    dieu_chinh: '',
    ghi_chu: '',
  });
  const [loiWeb, setLoiWeb] = useState<Error | null>(null);
  const dat = (k: keyof NhapChot) => (e: { target: { value: string } }) =>
    setV((x) => ({ ...x, [k]: e.target.value }));
  const m = useGhi(
    (body: S['CommissionClose'], khoa) =>
      lay(
        api.POST(DUONG_CHOT, {
          params: { header: { 'Idempotency-Key': khoa } },
          body,
        }),
      ),
    xong,
  );
  return (
    <Form
      nut="Chốt hoa hồng"
      dangGui={m.isPending}
      loi={loiWeb ?? m.error}
      onGui={() => {
        const l = kiemChot(v);
        setLoiWeb(l ? new Error(l) : null);
        if (!l) m.mutate(thanhChot(v));
      }}
    >
      <p className="mo">
        Chốt các khoản đã thu chưa chốt trong khoảng ngày. Khoản đã chốt không tính lại.
      </p>
      <O ten="Từ ngày" type="date" value={v.tu_ngay} onChange={dat('tu_ngay')} />
      <O ten="Đến ngày" type="date" required value={v.den_ngay} onChange={dat('den_ngay')} />
      {ngtCode ? null : (
        <OChon
          ten="Người giới thiệu"
          trong="Tất cả người có khoản chưa chốt"
          luaChon={ds}
          value={v.ngt_code}
          onChange={dat('ngt_code')}
        />
      )}
      {v.ngt_code ? (
        <O
          ten="Điều chỉnh (₫)"
          value={v.dieu_chinh}
          onChange={dat('dieu_chinh')}
          goiY="Cộng thêm; gõ dấu trừ để giảm."
        />
      ) : null}
      <OVan ten="Ghi chú" maxLength={1000} value={v.ghi_chu} onChange={dat('ghi_chu')} />
    </Form>
  );
}

function ChiTietKhoan({ id }: { id: string }) {
  const q = useQuery({
    queryKey: ['commissions', id],
    queryFn: () => lay(api.GET('/v1/commissions/{id}', { params: { path: { id } } })),
  });
  return (
    <Tai q={q}>
      {(d) => (
        <>
          <p>
            Tính {tien(d.so_tien_tinh)} · điều chỉnh {tien(d.dieu_chinh)} · phải chi{' '}
            <strong>{tien(d.so_tien)}</strong>
          </p>
          {d.ghi_chu ? <p className="mo">{d.ghi_chu}</p> : null}
          <Bang
            moTa="Khoản trong bảng hoa hồng"
            rows={d.khoan.map((k, i) => ({ ...k, id: `${k.phieu}-${i}` }))}
            cot={[
              { ten: 'Phiếu', o: (k) => k.phieu },
              { ten: 'Đơn', o: (k) => k.don ?? '—' },
              { ten: 'Cơ sở', so: true, o: (k) => tien(k.co_so) },
              { ten: 'Tỷ lệ (%)', so: true, o: (k) => k.ty_le },
              { ten: 'Hoa hồng', so: true, o: (k) => tien(k.hoa_hong) },
            ]}
          />
        </>
      )}
    </Tai>
  );
}

function FormDieuChinh({ h, xong }: { h: DongHh; xong: () => void }) {
  const [version] = useState(h.version);
  const [so, setSo] = useState(h.dieu_chinh ? String(h.dieu_chinh) : '');
  const [ghiChu, setGhiChu] = useState(h.ghi_chu ?? '');
  const [loiWeb, setLoiWeb] = useState<Error | null>(null);
  const m = useGhi(
    (body: S['CommissionAdjust']) =>
      lay(
        api.PATCH('/v1/commissions/{id}', {
          params: { path: { id: h.id }, header: { 'If-Match': khop(version) } },
          body,
        }),
      ),
    xong,
  );
  return (
    <Form
      nut="Lưu điều chỉnh"
      dangGui={m.isPending}
      loi={loiWeb ?? m.error}
      onGui={() => {
        const dc = docTienCoDau(so);
        setLoiWeb(dc === undefined ? new Error('Số điều chỉnh phải là số nguyên (VND).') : null);
        if (dc !== undefined) m.mutate({ dieu_chinh: dc ?? 0, ghi_chu: ghiChu.trim() || null });
      }}
    >
      <p className="mo">Số tính {tien(h.so_tien_tinh)}.</p>
      <O
        ten="Điều chỉnh (₫)"
        value={so}
        onChange={(e) => setSo(e.target.value)}
        goiY="Cộng thêm; gõ dấu trừ để giảm."
      />
      <OVan
        ten="Ghi chú"
        maxLength={1000}
        value={ghiChu}
        onChange={(e) => setGhiChu(e.target.value)}
      />
    </Form>
  );
}

function FormChi({ h, xong }: { h: DongHh; xong: () => void }) {
  // Giữ version lúc mở hộp thoại: người khác điều chỉnh trong lúc này thì API trả 409.
  const [goc] = useState(h);
  const [ngayChi, setNgay] = useState('');
  const [hinhThuc, setHinhThuc] = useState('chuyen_khoan');
  const m = useGhi(
    (body: S['CommissionPay'], khoa) =>
      lay(
        api.POST('/v1/commissions/{id}:pay', {
          params: {
            path: { id: goc.id },
            header: { 'Idempotency-Key': khoa, 'If-Match': khop(goc.version) },
          },
          body,
        }),
      ),
    xong,
  );
  return (
    <Form
      nut="Lập phiếu chi"
      dangGui={m.isPending}
      loi={m.error}
      onGui={() =>
        m.mutate({
          ...(ngayChi ? { ngay: ngayChi } : {}),
          hinh_thuc: hinhThuc as S['CommissionPay']['hinh_thuc'],
        })
      }
    >
      <p className="rong">
        Chi <strong>{tien(goc.so_tien)}</strong> cho {goc.ten_ngt ?? goc.ngt_code} (kỳ {goc.ky}).
      </p>
      <O
        ten="Ngày chi"
        type="date"
        max={homNay()}
        value={ngayChi}
        onChange={(e) => setNgay(e.target.value)}
        goiY="Để trống là hôm nay."
      />
      <OChon
        ten="Hình thức"
        luaChon={luaChon('HINH_THUC_TT')}
        value={hinhThuc}
        onChange={(e) => setHinhThuc(e.target.value)}
      />
    </Form>
  );
}

function FormHuy({ h, xong }: { h: DongHh; xong: () => void }) {
  const [goc] = useState(h);
  const m = useGhi(
    () =>
      lay(
        api.DELETE('/v1/commissions/{id}', {
          params: { path: { id: goc.id }, header: { 'If-Match': khop(goc.version) } },
        }),
      ),
    xong,
  );
  return (
    <Form nut="Hủy chốt" dangGui={m.isPending} loi={m.error} onGui={() => m.mutate()}>
      <p className="rong">
        Hủy bảng {goc.code}? Các khoản thu trong bảng quay lại &quot;chưa chốt&quot;.
      </p>
    </Form>
  );
}

export function BangHoaHong({ rows }: { rows: DongHh[] }) {
  return (
    <Bang
      moTa="Bảng hoa hồng"
      rows={rows}
      rong="Chưa chốt kỳ nào."
      cot={[
        { ten: 'Mã', o: (h) => h.code },
        { ten: 'Kỳ', o: (h) => h.ky ?? '—' },
        { ten: 'Người giới thiệu', o: (h) => h.ten_ngt ?? h.ngt_code },
        { ten: 'Đơn', so: true, o: (h) => h.so_don ?? 0 },
        { ten: 'Doanh thu đã thu', so: true, o: (h) => tien(h.doanh_thu_da_thu) },
        { ten: 'Phải chi', so: true, o: (h) => tien(h.so_tien) },
        {
          ten: 'Trạng thái',
          o: (h) => (
            <>
              <TrangThai ma={h.trang_thai} nhan={nhan('TT_HH', h.trang_thai)} />
              {h.ngay_chi ? ` ${ngay(h.ngay_chi)}` : ''}
            </>
          ),
        },
        {
          ten: 'Thao tác',
          o: (h) => (
            <div className="nhom-nut">
              <NutHop nut="Xem khoản" ten={`Bảng ${h.code}`}>
                {() => <ChiTietKhoan id={h.id} />}
              </NutHop>
              {h.trang_thai === 'da_chi' ? null : (
                <>
                  <NutHop nut="Chi" ten={`Chi hoa hồng ${h.code}`} chinh>
                    {(dong) => <FormChi h={h} xong={dong} />}
                  </NutHop>
                  <NutHop nut="Điều chỉnh" ten={`Điều chỉnh ${h.code}`}>
                    {(dong) => <FormDieuChinh h={h} xong={dong} />}
                  </NutHop>
                  <NutHop nut="Hủy chốt" ten={`Hủy chốt ${h.code}`} nguyHiem>
                    {(dong) => <FormHuy h={h} xong={dong} />}
                  </NutHop>
                </>
              )}
            </div>
          ),
        },
      ]}
    />
  );
}

export function TrangHoaHong() {
  const [ngt, setNgt] = useState(useSearchParams().get('ngt_code') ?? '');
  const [tt, setTt] = useState('');
  const [ky, setKy] = useState('');
  const kyTre = useTre(ky.trim());
  const nguoi = useNguoiGt();
  const [daChot, setDaChot] = useState(false);
  const ds = useQuery({
    queryKey: ['commissions', ngt, tt, kyTre],
    queryFn: () =>
      lay(
        api.GET('/v1/commissions', {
          params: {
            query: {
              ngt_code: ngt || undefined,
              trang_thai: (tt || undefined) as NonNullable<Hh['trang_thai']> | undefined,
              ky: kyTre || undefined,
            },
          },
        }),
      ),
  });
  return (
    <>
      <TieuDe ten="Hoa hồng" phu="Chốt kỳ, điều chỉnh và chi hoa hồng người giới thiệu.">
        <Link className="nut" href="/referrers">
          Người giới thiệu
        </Link>
        <NutHop nut="Chốt kỳ" ten="Chốt hoa hồng" chinh>
          {(dong) => (
            <FormChot
              xong={() => {
                dong();
                setDaChot(true);
              }}
            />
          )}
        </NutHop>
      </TieuDe>
      {daChot ? <ThongBaoTot>Đã chốt hoa hồng.</ThongBaoTot> : null}
      <LocNhanh ten="Trạng thái" luaChon={luaChon('TT_HH')} value={tt} doi={setTt} />
      <ThanhLoc dang={[ngt, ky].filter(Boolean).length}>
        <OChon
          ten="Người giới thiệu"
          trong="Tất cả"
          luaChon={nguoi}
          value={ngt}
          onChange={(e) => setNgt(e.target.value)}
        />
        <O ten="Kỳ" placeholder="2026-12" value={ky} onChange={(e) => setKy(e.target.value)} />
      </ThanhLoc>
      <Tai q={ds}>
        {(d) => (
          <>
            <SoChinh
              ds={[
                { ten: 'Chưa chi', gia_tri: tien(d.tong.chua_chi) },
                { ten: 'Đã chi', gia_tri: tien(d.tong.da_chi) },
              ]}
            />
            <The>
              <BangHoaHong rows={d.rows} />
            </The>
          </>
        )}
      </Tai>
    </>
  );
}
