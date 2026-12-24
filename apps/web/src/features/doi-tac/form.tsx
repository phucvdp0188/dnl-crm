'use client';

/** Form tạo, sửa đối tác và người giới thiệu. */
import { useState } from 'react';
import { Form, Nhom, O, OChon, OVan, XungDotPhienBan } from '../../components/ui';
import { api, khop, lay } from '../../lib/api';
import { luaChon } from '../../lib/dinh-dang';
import { useGhi } from '../../lib/hooks';
import type { S } from '../../lib/kieu';
import {
  bodySuaDoiTac,
  bodySuaNguoiGt,
  bodyTaoDoiTac,
  bodyTaoNguoiGt,
  canMuc,
  kiemDoiTac,
  kiemNguoiGt,
  mucLaTien,
  tuDoiTac,
  tuNguoiGt,
  type NhapDoiTac,
  type NhapNguoiGt,
} from './quy-tac';

export function FormDoiTac({ d, xong }: { d?: S['Partner']; xong: (d: S['Partner']) => void }) {
  const [goc] = useState(() => tuDoiTac(d));
  const [version, setVersion] = useState(d?.version ?? 0);
  const [v, setV] = useState(goc);
  const [loiWeb, setLoiWeb] = useState<Error | null>(null);
  const dat = (k: keyof NhapDoiTac) => (e: { target: { value: string } }) =>
    setV((x) => ({ ...x, [k]: e.target.value }));
  const m = useGhi(
    (body: S['PartnerWrite'], khoa) =>
      d
        ? lay(
            api.PATCH('/v1/partners/{id}', {
              params: { path: { id: d.id }, header: { 'If-Match': khop(version) } },
              body,
            }),
          )
        : lay(api.POST('/v1/partners', { params: { header: { 'Idempotency-Key': khoa } }, body })),
    xong,
  );
  function gui() {
    const l = kiemDoiTac(v);
    setLoiWeb(l ? new Error(l) : null);
    if (l) return;
    if (!d) return m.mutate(bodyTaoDoiTac(v));
    const body = bodySuaDoiTac(v, goc);
    if (!Object.keys(body).length) return xong(d);
    m.mutate(body);
  }
  return (
    <Form
      nut={d ? 'Lưu đối tác' : 'Thêm đối tác'}
      dangGui={m.isPending}
      loi={loiWeb ?? m.error}
      onGui={gui}
      phu={
        d ? (
          <XungDotPhienBan
            loi={m.error}
            moi={d.version}
            dangDung={version}
            dung={() => {
              setVersion(d.version);
              m.reset();
            }}
          />
        ) : null
      }
    >
      <Nhom ten="Thông tin">
        <O ten="Tên đối tác" required maxLength={300} value={v.ten_dt} onChange={dat('ten_dt')} />
        <O ten="Mã số thuế" maxLength={40} value={v.mst} onChange={dat('mst')} />
        <O ten="Địa chỉ" maxLength={500} value={v.dia_chi} onChange={dat('dia_chi')} />
        <O
          ten="Người đại diện"
          maxLength={200}
          value={v.nguoi_dai_dien}
          onChange={dat('nguoi_dai_dien')}
        />
        <O
          ten="Số điện thoại"
          inputMode="tel"
          maxLength={100}
          value={v.sdt}
          onChange={dat('sdt')}
        />
        <O ten="Email" type="email" maxLength={300} value={v.email} onChange={dat('email')} />
        <OChon
          ten="Trạng thái"
          trong="—"
          luaChon={luaChon('TT_DT')}
          value={v.trang_thai}
          onChange={dat('trang_thai')}
        />
      </Nhom>
      <Nhom ten="Thanh toán và công nợ">
        <O ten="Ngân hàng" maxLength={200} value={v.ngan_hang} onChange={dat('ngan_hang')} />
        <O ten="Số tài khoản" maxLength={40} value={v.so_tk} onChange={dat('so_tk')} />
        <O ten="Chủ tài khoản" maxLength={200} value={v.chu_tk} onChange={dat('chu_tk')} />
        <O
          ten="Công nợ đầu kỳ (₫)"
          inputMode="numeric"
          value={v.cong_no_dau_ky}
          onChange={dat('cong_no_dau_ky')}
          goiY="Số âm nếu đối tác đang nợ công ty."
        />
        <O ten="Ngày đầu kỳ" type="date" value={v.ngay_dau_ky} onChange={dat('ngay_dau_ky')} />
        <O
          ten="Hoa hồng giới thiệu mặc định"
          maxLength={40}
          value={v.hh_gioi_thieu}
          onChange={dat('hh_gioi_thieu')}
          goiY='"10%" hoặc số tiền; đối tác trả công ty.'
        />
        <OVan ten="Ghi chú" maxLength={2000} value={v.ghi_chu} onChange={dat('ghi_chu')} />
      </Nhom>
    </Form>
  );
}

export function FormNguoiGt({ n, xong }: { n?: S['Referrer']; xong: (n: S['Referrer']) => void }) {
  const [goc] = useState(() => tuNguoiGt(n));
  const [version, setVersion] = useState(n?.version ?? 0);
  const [v, setV] = useState(goc);
  const [themLienHe, setThemLienHe] = useState(!n);
  const [loiWeb, setLoiWeb] = useState<Error | null>(null);
  const dat = (k: keyof NhapNguoiGt) => (e: { target: { value: string } }) =>
    setV((x) => ({ ...x, [k]: e.target.value }));
  const m = useGhi(
    (body: S['ReferrerWrite'], khoa) =>
      n
        ? lay(
            api.PATCH('/v1/referrers/{id}', {
              params: { path: { id: n.id }, header: { 'If-Match': khop(version) } },
              body,
            }),
          )
        : lay(api.POST('/v1/referrers', { params: { header: { 'Idempotency-Key': khoa } }, body })),
    xong,
  );
  function gui() {
    const l = kiemNguoiGt(v);
    setLoiWeb(l ? new Error(l) : null);
    if (l) return;
    if (!n) return m.mutate(bodyTaoNguoiGt(v, themLienHe));
    const body = bodySuaNguoiGt(v, goc);
    if (themLienHe) body.them_lien_he = true;
    if (!Object.keys(body).length) return xong(n);
    m.mutate(body);
  }
  return (
    <Form
      nut={n ? 'Lưu người giới thiệu' : 'Thêm người giới thiệu'}
      dangGui={m.isPending}
      loi={loiWeb ?? m.error}
      onGui={gui}
      phu={
        n ? (
          <XungDotPhienBan
            loi={m.error}
            moi={n.version}
            dangDung={version}
            dung={() => {
              setVersion(n.version);
              m.reset();
            }}
          />
        ) : null
      }
    >
      <Nhom ten="Thông tin">
        <O ten="Họ tên" required maxLength={200} value={v.ho_ten} onChange={dat('ho_ten')} />
        <O
          ten="Số điện thoại"
          inputMode="tel"
          maxLength={100}
          value={v.sdt}
          onChange={dat('sdt')}
        />
        <O ten="Email" type="email" maxLength={300} value={v.email} onChange={dat('email')} />
        <O ten="Nghề nghiệp, quan hệ" maxLength={200} value={v.quan_he} onChange={dat('quan_he')} />
        <OChon
          ten="Trạng thái"
          trong="—"
          luaChon={luaChon('TT_DT')}
          value={v.trang_thai}
          onChange={dat('trang_thai')}
        />
        <label>
          <input
            type="checkbox"
            checked={themLienHe}
            onChange={(e) => setThemLienHe(e.target.checked)}
          />{' '}
          Thêm vào danh bạ người liên hệ
        </label>
      </Nhom>
      <Nhom ten="Hoa hồng">
        <O
          ten="Tỷ lệ hoa hồng (%)"
          inputMode="decimal"
          value={v.ty_le_hh}
          onChange={dat('ty_le_hh')}
          goiY="Áp cho đơn mới; nhập tỷ lệ là duyệt."
        />
        <OChon
          ten="Cách tính khi NCC thu trực tiếp"
          trong="Theo tỷ lệ của đơn"
          luaChon={luaChon('HHGT_KIEU')}
          value={v.hhgt_kieu}
          onChange={dat('hhgt_kieu')}
        />
        {canMuc(v.hhgt_kieu) ? (
          <O
            ten={mucLaTien(v.hhgt_kieu) ? 'Số tiền mỗi đơn (₫)' : 'Mức (%)'}
            inputMode="decimal"
            value={v.hhgt_muc}
            onChange={dat('hhgt_muc')}
          />
        ) : null}
      </Nhom>
      <Nhom ten="Tài khoản nhận tiền">
        <O ten="Ngân hàng" maxLength={200} value={v.ngan_hang} onChange={dat('ngan_hang')} />
        <O ten="Số tài khoản" maxLength={40} value={v.so_tk} onChange={dat('so_tk')} />
        <O ten="Chủ tài khoản" maxLength={200} value={v.chu_tk} onChange={dat('chu_tk')} />
        <OVan ten="Ghi chú" maxLength={2000} value={v.ghi_chu} onChange={dat('ghi_chu')} />
      </Nhom>
    </Form>
  );
}
