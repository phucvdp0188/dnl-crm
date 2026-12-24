'use client';

import { useMemo, useState } from 'react';
import { ChonDoiTac, ChonKhach, ChonNguoiGioiThieu, ChonNhanVien } from '../../components/chon';
import { Form, Nhom, O, OChon, OVan, XungDotPhienBan } from '../../components/ui';
import { api, lay } from '../../lib/api';
import { luaChon, phanTichTien, tien } from '../../lib/dinh-dang';
import { useDichVu, useGhi, useMe, useQuyen } from '../../lib/hooks';
import type { S } from '../../lib/kieu';
import {
  bodySua,
  dauKhiTao,
  dongMoi,
  dongTuApi,
  kiemDongDon,
  tamTinhChuaVat,
  thanhDong,
  tuDon,
  type DongNhap,
} from './quy-tac';

/**
 * Tạo đơn thủ công (không `don`) hoặc sửa đầu đơn và dòng (có `don`).
 * Đơn chưa gắn khách (ETL) bị API chặn ghi (409 `don_chua_co_khach`).
 */
export function FormDon({
  don,
  khachHangId = '',
  xong,
}: {
  don?: S['Order'];
  khachHangId?: string;
  xong: (d: S['Order']) => void;
}) {
  const me = useMe();
  const coQuyen = useQuyen();
  const thayNhap = coQuyen('GIA_NHAP');
  const thayHh = coQuyen('GIA_NHAP') || coQuyen('HH_QL');
  const dichVu = useDichVu();
  const [goc] = useState(() => ({
    dau: tuDon(don, me.id),
    dong: don ? don.dong.map(dongTuApi) : [dongMoi()],
  }));
  const [version, setVersion] = useState(don?.version ?? 0);
  const [khach, setKhach] = useState(khachHangId);
  const [v, setV] = useState(goc.dau);
  const [dong, setDong] = useState<DongNhap[]>(goc.dong);
  const [loiWeb, setLoiWeb] = useState<Error | null>(null);
  const dat = (k: keyof typeof v) => (e: { target: { value: string } }) =>
    setV((x) => ({ ...x, [k]: e.target.value }));
  const doiDong = (khoa: string, moi: Partial<DongNhap>) =>
    setDong((ds) => ds.map((d) => (d.khoa === khoa ? { ...d, ...moi } : d)));
  const luaDv = useMemo(() => {
    const theoMa = new Map(dichVu.map((d) => [d.ma_dv, d]));
    return [...theoMa.values()].map((d) => ({
      ma: d.ma_dv,
      nhan: `${d.ma_dv} · ${d.ten_dv ?? ''}`,
    }));
  }, [dichVu]);

  const m = useGhi(
    (body: S['OrderUpdate'], khoa) =>
      don
        ? lay(
            api.PATCH('/v1/orders/{id}', {
              params: { path: { id: don.id }, header: { 'If-Match': `"${version}"` } },
              body,
            }),
          )
        : lay(
            api.POST('/v1/orders', {
              params: { header: { 'Idempotency-Key': khoa } },
              body: body as S['OrderCreate'],
            }),
          ),
    xong,
  );

  function gui() {
    const l =
      (!don && !khach ? 'Chọn khách hàng.' : null) ??
      (phanTichTien(v.hhngt_gt).loi
        ? 'Hoa hồng người giới thiệu phải là số nguyên không âm (VND).'
        : null) ??
      kiemDongDon(dong);
    setLoiWeb(l ? new Error(l) : null);
    if (l) return;
    if (don) {
      const body = bodySua(v, goc.dau, dong, goc.dong);
      if (!Object.keys(body).length) return xong(don);
      return m.mutate(body);
    }
    m.mutate({
      ...dauKhiTao(v),
      khach_hang_id: khach,
      dong: thanhDong(dong, []),
    } as S['OrderUpdate']);
  }

  return (
    <Form
      onGui={gui}
      nut={don ? 'Lưu đơn hàng' : 'Tạo đơn hàng'}
      dangGui={m.isPending}
      loi={loiWeb ?? m.error}
      phu={
        don ? (
          <XungDotPhienBan
            loi={m.error}
            moi={don.version}
            dangDung={version}
            dung={() => {
              setVersion(don.version);
              m.reset();
            }}
          />
        ) : null
      }
    >
      <Nhom ten="Khách và giao hàng" cot={3}>
        {don ? null : <ChonKhach required giaTri={khach} doi={setKhach} />}
        <O ten="Ngày đăng ký" type="date" value={v.ngay_dang_ky} onChange={dat('ngay_dang_ky')} />
        <ChonNhanVien
          ten="Người phụ trách"
          required
          giaTri={v.nguoi_phu_trach}
          doi={(id) => setV((x) => ({ ...x, nguoi_phu_trach: id }))}
        />
        <O ten="Ngày giao" type="date" value={v.ngay_giao} onChange={dat('ngay_giao')} />
        <OChon
          ten="Hình thức giao"
          trong="—"
          luaChon={luaChon('HINH_THUC_GIAO')}
          value={v.hinh_thuc_giao}
          onChange={dat('hinh_thuc_giao')}
        />
        <O ten="Đơn vị vận chuyển" value={v.don_vi_vc} onChange={dat('don_vi_vc')} />
        <O ten="Mã vận đơn" value={v.ma_van_don} onChange={dat('ma_van_don')} />
        {don && thayHh ? (
          <O
            ten="% hoa hồng người giới thiệu"
            inputMode="decimal"
            value={v.ty_le_hh}
            onChange={dat('ty_le_hh')}
            goiY="0–100; đơn phải có người giới thiệu."
          />
        ) : null}
        <ChonNguoiGioiThieu
          giaTri={v.ngt_code}
          doi={(ma) => setV((x) => ({ ...x, ngt_code: ma }))}
          trong={don ? '— Không có —' : '— Theo khách hàng —'}
        />
        {thayHh ? (
          <O
            ten="Hoa hồng người giới thiệu phần NCC thu (₫)"
            inputMode="numeric"
            value={v.hhngt_gt}
            onChange={dat('hhngt_gt')}
            goiY="Để trống là máy tính theo cách cài của người giới thiệu."
          />
        ) : null}
        <OVan ten="Ghi chú" value={v.ghi_chu} onChange={dat('ghi_chu')} />
      </Nhom>

      <fieldset className="nhom-o">
        <legend>Dòng dịch vụ</legend>
        <p className="mo">
          Bỏ một dòng thì dòng đó bị xóa khỏi đơn. Tổng tiền, VAT, hoa hồng do máy chủ tính lại khi
          lưu.
        </p>
        {dong.map((d, i) => (
          <fieldset key={d.khoa} className="dong-bg">
            <legend>Dòng {i + 1}</legend>
            <div className="nhom-luoi c3">
              <OChon
                ten="Dịch vụ"
                required
                trong="— Chọn dịch vụ —"
                luaChon={
                  d.ma_dv && !luaDv.some((l) => l.ma === d.ma_dv)
                    ? [{ ma: d.ma_dv, nhan: d.ma_dv }, ...luaDv]
                    : luaDv
                }
                value={d.ma_dv}
                onChange={(e) => {
                  const dv = dichVu.find((x) => x.ma_dv === e.target.value);
                  doiDong(d.khoa, {
                    ma_dv: e.target.value,
                    // Dòng mới: lấy tên, giá gợi ý của danh mục; dòng cũ giữ nguyên chữ đang có.
                    ...(d.id
                      ? {}
                      : { ten_dv: dv?.ten_dv ?? '', don_gia: dv ? String(dv.don_gia ?? '') : '' }),
                  });
                }}
              />
              <O
                ten="Tên hiển thị"
                value={d.ten_dv}
                onChange={(e) => doiDong(d.khoa, { ten_dv: e.target.value })}
              />
              <O
                ten="Số lượng"
                tien
                inputMode="decimal"
                value={d.so_luong}
                onChange={(e) => doiDong(d.khoa, { so_luong: e.target.value })}
              />
              <O
                ten="Đơn giá (₫)"
                tien
                inputMode="numeric"
                value={d.don_gia}
                onChange={(e) => doiDong(d.khoa, { don_gia: e.target.value })}
                goiY="Để trống thì lấy giá danh mục."
              />
              <OChon
                ten="Thuế VAT"
                trong="Theo danh mục"
                luaChon={luaChon('VAT')}
                value={d.thue_vat}
                onChange={(e) => doiDong(d.khoa, { thue_vat: e.target.value })}
              />
              <O
                ten="Thời hạn (tháng)"
                inputMode="numeric"
                value={d.thoi_han_thang}
                onChange={(e) => doiDong(d.khoa, { thoi_han_thang: e.target.value })}
              />
              <O
                ten="Ngày bắt đầu"
                type="date"
                value={d.ngay_bat_dau}
                onChange={(e) => doiDong(d.khoa, { ngay_bat_dau: e.target.value })}
              />
              <O
                ten="Ghi chú dòng"
                value={d.ghi_chu}
                onChange={(e) => doiDong(d.khoa, { ghi_chu: e.target.value })}
              />
              <O
                ten="Ngày hết hạn"
                type="date"
                value={d.ngay_het_han}
                onChange={(e) => doiDong(d.khoa, { ngay_het_han: e.target.value })}
              />
              <OChon
                ten="Cách bán"
                trong="Công ty bán"
                luaChon={luaChon('CACH_BAN')}
                value={d.cach_ban}
                onChange={(e) => doiDong(d.khoa, { cach_ban: e.target.value })}
              />
              <O
                ten="Số serial"
                value={d.so_serial}
                onChange={(e) => doiDong(d.khoa, { so_serial: e.target.value })}
              />
              <O
                ten="Nhà cung cấp"
                value={d.nha_cung_cap}
                onChange={(e) => doiDong(d.khoa, { nha_cung_cap: e.target.value })}
              />
              <O
                ten="Nhãn kết quả (người dùng cuối)"
                value={d.nhan_ket_qua}
                onChange={(e) => doiDong(d.khoa, { nhan_ket_qua: e.target.value })}
              />
              <O
                ten="Ngày hoàn thành dịch vụ"
                type="date"
                value={d.ngay_htdv}
                onChange={(e) => doiDong(d.khoa, { ngay_htdv: e.target.value })}
              />
              {thayNhap ? (
                <>
                  <O
                    ten="Giá nhập (₫)"
                    inputMode="numeric"
                    value={d.don_gia_nhap}
                    onChange={(e) => doiDong(d.khoa, { don_gia_nhap: e.target.value })}
                  />
                  <ChonDoiTac
                    giaTri={d.doi_tac_code}
                    doi={(v) => doiDong(d.khoa, { doi_tac_code: v })}
                  />
                  <O
                    ten="Hoa hồng NCC"
                    value={d.hhncc_muc}
                    onChange={(e) => doiDong(d.khoa, { hhncc_muc: e.target.value })}
                    goiY='"10%" hoặc số tiền.'
                  />
                </>
              ) : null}
            </div>
            <button
              type="button"
              className="bo-dong"
              disabled={dong.length === 1}
              onClick={() => setDong((ds) => ds.filter((x) => x.khoa !== d.khoa))}
            >
              Bỏ dòng {i + 1}
            </button>
          </fieldset>
        ))}
        <div className="nhom-nut">
          <button type="button" onClick={() => setDong((ds) => [...ds, dongMoi()])}>
            Thêm dòng
          </button>
          <span className="mo">Tạm tính chưa VAT: {tien(tamTinhChuaVat(dong))}</span>
        </div>
      </fieldset>
    </Form>
  );
}
