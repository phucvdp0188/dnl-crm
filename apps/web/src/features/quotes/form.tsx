'use client';

import { tinh_bao_gia } from '@dnl/domain';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { ChonDoiTac, ChonKhach } from '../../components/chon';
import { Form, LoiHop, O, OChon, OVan } from '../../components/ui';
import { api, lay } from '../../lib/api';
import { dienTrong, goiYTuKhach } from '../../lib/dien-khach';
import { docTien, hoacNull, luaChon, tien } from '../../lib/dinh-dang';
import { useDichVu, useGhi } from '../../lib/hooks';
import type { S } from '../../lib/kieu';
import { thayDoi } from '../../lib/thay-doi';

type DongGui = S['QuoteLineInput'];
/** `khoa` chỉ để React giữ đúng ô khi thêm, xóa dòng. */
type Dong = DongGui & { khoa: string };

function dongTu(l: S['QuoteLine']): Dong {
  // Giữ mọi trường của dòng cũ: PATCH thay cả danh sách dòng.
  return {
    khoa: l.id,
    ma_dv: l.ma_dv ?? '',
    ten_dv: l.ten_dv,
    don_gia: l.don_gia ?? 0,
    so_luong: l.so_luong === null ? null : Number(l.so_luong),
    tuy_chon: l.tuy_chon,
    cach_ban: l.cach_ban || null,
    thue_vat: l.thue_vat || null,
    ghi_chu: l.ghi_chu,
    doi_tac_code: l.doi_tac_code,
    hhncc_muc: l.hhncc_muc,
    khach_hang_cuoi_id: l.khach_hang_cuoi_id,
    nhan_ket_qua: l.nhan_ket_qua,
    tg_set: l.tg_set,
    tg_tu: l.tg_tu,
    tg_den: l.tg_den,
    tg_don_vi: l.tg_don_vi || null,
    tg_hien_ngay: (l.tg_hien_ngay || null) as DongGui['tg_hien_ngay'],
    tg_ghi_chu: l.tg_ghi_chu,
  };
}

const dongMoi = (): Dong => ({ khoa: crypto.randomUUID(), ma_dv: '', don_gia: 0, so_luong: 1 });

function tuBaoGia(b: S['Quote'] | undefined, khachId: string) {
  return {
    khach_hang_id: b ? (b.khach_hang_id ?? '') : khachId,
    ten_khach: b?.ten_khach ?? '',
    mst: b?.mst ?? '',
    dia_chi: b?.dia_chi ?? '',
    nguoi_lien_he: b?.nguoi_lien_he ?? '',
    sdt: b?.sdt ?? '',
    email: b?.email ?? '',
    thue_vat: b?.thue_vat ?? '',
    hieu_luc_den: b?.hieu_luc_den ?? '',
    loi_mo_dau: b?.loi_mo_dau ?? '',
    ghi_chu: b?.ghi_chu ?? '',
    loai_kh: b?.loai_kh ?? '',
    mau_vb: b?.mau_vb ?? '',
    linh_vuc: b?.linh_vuc ?? '',
    chuc_vu_ndd: b?.chuc_vu_ndd ?? '',
    cccd: b?.cccd ?? '',
    ngay_cap_cccd: b?.ngay_cap_cccd ?? '',
    noi_cap_cccd: b?.noi_cap_cccd ?? '',
    ten_dn_du_kien: b?.ten_dn_du_kien ?? '',
    tg_cach: b?.tg_cach ?? '',
    tg_hien_ngay: b?.tg_hien_ngay ?? '',
    tg_moc_ngay: b?.tg_moc_ngay ?? '',
    tv_vv: b?.tv_vv ?? '',
    tv_hien_trang: b?.tv_hien_trang ?? '',
    tv_de_xuat: b?.tv_de_xuat ?? '',
    tv_luu_y: b?.tv_luu_y ?? '',
    tv_cam_ket_hoan: b?.tv_cam_ket_hoan ?? '',
  };
}
type Dau = ReturnType<typeof tuBaoGia>;

const thanhDau = (v: Dau): S['QuoteInput'] =>
  Object.fromEntries(Object.entries(v).map(([k, x]) => [k, hoacNull(x)])) as S['QuoteInput'];

const thanhDong = (ds: Dong[]): DongGui[] =>
  ds.map((d) => Object.fromEntries(Object.entries(d).filter(([k]) => k !== 'khoa')) as DongGui);

export function FormBaoGia({
  baoGia,
  coHoiId,
  khachHangId = '',
  goiY,
  xong,
}: {
  baoGia?: S['Quote'];
  coHoiId?: string;
  khachHangId?: string;
  /** Điền sẵn từ cơ hội khi chưa có hồ sơ khách. */
  goiY?: Partial<Dau>;
  xong: (b: S['Quote']) => void;
}) {
  const dichVu = useDichVu();
  const [goc] = useState(() => ({
    dau: tuBaoGia(baoGia, khachHangId),
    dong: baoGia ? baoGia.dong.map(dongTu) : [dongMoi()],
  }));
  const [version] = useState(baoGia?.version ?? 0);
  const [v, setV] = useState<Dau>(() => ({ ...goc.dau, ...goiY }));
  const [dong, setDong] = useState<Dong[]>(goc.dong);
  const [loiGia, setLoiGia] = useState<Error | null>(null);

  // Hồ sơ của khách đang chọn: để hiện đúng tên và điền sẵn khi soạn mới.
  const khach = useQuery({
    queryKey: ['customers', v.khach_hang_id],
    queryFn: () =>
      lay(api.GET('/v1/customers/{id}', { params: { path: { id: v.khach_hang_id } } })),
    enabled: !!v.khach_hang_id,
  });
  const hoSo = khach.data?.khach_hang.id === v.khach_hang_id ? khach.data : undefined;
  const [daDien, setDaDien] = useState<{ id: string; gia: Partial<Dau> }>({ id: '', gia: {} });
  // Sửa báo giá đã lưu thì không tự đổi chữ trên đó.
  if (!baoGia && daDien.id !== v.khach_hang_id && (!v.khach_hang_id || hoSo)) {
    const gia: Partial<Dau> = hoSo ? goiYTuKhach(hoSo) : {};
    setDaDien({ id: v.khach_hang_id, gia });
    setV((x) => dienTrong(x, daDien.gia, gia));
  }
  const dat = (k: keyof Dau) => (e: { target: { value: string } }) =>
    setV((x) => ({ ...x, [k]: e.target.value }));
  const doiDong = (khoa: string, moi: Partial<Dong>) =>
    setDong((ds) => ds.map((d) => (d.khoa === khoa ? { ...d, ...moi } : d)));

  /** Chọn dịch vụ thì lấy giá gợi ý theo khách (`:price`); người dùng sửa lại được. */
  async function chonDichVu(khoa: string, ma: string) {
    const dv = dichVu.find((x) => x.ma_dv === ma);
    doiDong(khoa, {
      ma_dv: ma,
      ten_dv: dv?.ten_dv ?? null,
      don_gia: dv?.don_gia ?? 0,
      thue_vat: dv?.thue_vat_ban || null,
      cach_ban: dv?.cach_ban || null,
      doi_tac_code: dv?.cach_ban === 'gioi_thieu_ncc_thu' ? (dv.doi_tac_code ?? null) : null,
    });
    if (!ma) return;
    setLoiGia(null);
    try {
      const kq = await lay(
        api.POST('/v1/quotes:price', {
          body: { ma_dv: [ma], khach_hang_id: v.khach_hang_id || null },
        }),
      );
      const gia = kq.rows[0];
      if (!gia) return;
      setDong((ds) =>
        ds.map((d) =>
          d.khoa === khoa && d.ma_dv === ma
            ? {
                ...d,
                don_gia: gia.don_gia ?? d.don_gia,
                thue_vat: gia.thue_vat || d.thue_vat,
              }
            : d,
        ),
      );
    } catch (e) {
      setLoiGia(e as Error);
    }
  }

  const m = useGhi(
    (body: S['QuoteInput'], khoa) =>
      baoGia
        ? lay(
            api.PATCH('/v1/quotes/{id}', {
              params: { path: { id: baoGia.id }, header: { 'If-Match': `"${version}"` } },
              body,
            }),
          )
        : lay(api.POST('/v1/quotes', { params: { header: { 'Idempotency-Key': khoa } }, body })),
    xong,
  );

  function gui() {
    if (baoGia) {
      return m.mutate(
        thayDoi(
          { ...thanhDau(v), dong: thanhDong(dong) },
          { ...thanhDau(goc.dau), dong: thanhDong(goc.dong) },
        ),
      );
    }
    const dau = Object.fromEntries(
      Object.entries(thanhDau(v)).filter(([, x]) => x !== null),
    ) as S['QuoteInput'];
    m.mutate({ ...dau, ...(coHoiId ? { co_hoi_id: coHoiId } : {}), dong: thanhDong(dong) });
  }

  const tam = tinh_bao_gia(
    dong.map((d) => ({
      don_gia: d.don_gia,
      so_luong: d.so_luong ?? null,
      tuy_chon: !!d.tuy_chon,
      ncc_thu: d.cach_ban === 'gioi_thieu_ncc_thu',
      thue_vat: d.thue_vat || null,
      thue_vat_danh_muc: dichVu.find((x) => x.ma_dv === d.ma_dv)?.thue_vat_ban || null,
    })),
    { thue_vat: v.thue_vat || null },
  );

  return (
    <Form onGui={gui} nut="Lưu báo giá" dangGui={m.isPending} loi={m.error}>
      <ChonKhach
        giaTri={v.khach_hang_id}
        nhanHienTai={
          hoSo ? `${hoSo.khach_hang.code} · ${hoSo.khach_hang.ten_dn ?? ''}` : baoGia?.ten_khach
        }
        doi={(id) => setV((x) => ({ ...x, khach_hang_id: id }))}
      />
      <O
        ten="Tên khách trên báo giá"
        required={!v.khach_hang_id}
        goiY={v.khach_hang_id ? 'Để trống thì lấy từ hồ sơ khách.' : undefined}
        value={v.ten_khach}
        onChange={dat('ten_khach')}
      />
      <O ten="Mã số thuế" value={v.mst} onChange={dat('mst')} />
      <O ten="Địa chỉ" value={v.dia_chi} onChange={dat('dia_chi')} />
      <O ten="Người liên hệ" value={v.nguoi_lien_he} onChange={dat('nguoi_lien_he')} />
      <O ten="Số điện thoại" inputMode="tel" value={v.sdt} onChange={dat('sdt')} />
      <O ten="Email" type="email" value={v.email} onChange={dat('email')} />
      <OChon
        ten="Thuế VAT chung"
        trong="Mặc định"
        luaChon={luaChon('VAT')}
        value={v.thue_vat}
        onChange={dat('thue_vat')}
      />
      <O ten="Hiệu lực đến" type="date" value={v.hieu_luc_den} onChange={dat('hieu_luc_den')} />
      <OVan ten="Lời mở đầu" value={v.loi_mo_dau} onChange={dat('loi_mo_dau')} />
      <OVan ten="Ghi chú nội bộ" value={v.ghi_chu} onChange={dat('ghi_chu')} />
      <OChon
        ten="Loại khách"
        trong="—"
        luaChon={luaChon('LOAI_KH')}
        value={v.loai_kh}
        onChange={dat('loai_kh')}
      />
      <OChon
        ten="Kiểu văn bản"
        trong="Mặc định"
        luaChon={luaChon('MAU_VB_BAO_GIA')}
        value={v.mau_vb}
        onChange={dat('mau_vb')}
      />
      <OChon
        ten="Lĩnh vực"
        trong="—"
        luaChon={luaChon('LINH_VUC')}
        value={v.linh_vuc}
        onChange={dat('linh_vuc')}
      />
      <O ten="Chức vụ người đại diện" value={v.chuc_vu_ndd} onChange={dat('chuc_vu_ndd')} />
      <O
        ten="Tên doanh nghiệp / hộ kinh doanh dự kiến"
        value={v.ten_dn_du_kien}
        onChange={dat('ten_dn_du_kien')}
      />
      <O ten="Số CCCD" value={v.cccd} onChange={dat('cccd')} />
      <O ten="Ngày cấp CCCD" type="date" value={v.ngay_cap_cccd} onChange={dat('ngay_cap_cccd')} />
      <O ten="Nơi cấp CCCD" value={v.noi_cap_cccd} onChange={dat('noi_cap_cccd')} />
      <OChon
        ten="Cách thực hiện các dịch vụ"
        trong="—"
        luaChon={luaChon('TG_CACH')}
        value={v.tg_cach}
        onChange={dat('tg_cach')}
      />
      <OChon
        ten="Hiện thời gian"
        trong="—"
        luaChon={luaChon('TG_HIEN')}
        value={v.tg_hien_ngay}
        onChange={dat('tg_hien_ngay')}
      />
      <O ten="Mốc ngày thực hiện" type="date" value={v.tg_moc_ngay} onChange={dat('tg_moc_ngay')} />
      <OVan ten="Thư đề xuất: vấn đề" value={v.tv_vv} onChange={dat('tv_vv')} />
      <OVan ten="Thư đề xuất: hiện trạng" value={v.tv_hien_trang} onChange={dat('tv_hien_trang')} />
      <OVan ten="Thư đề xuất: đề xuất" value={v.tv_de_xuat} onChange={dat('tv_de_xuat')} />
      <OVan ten="Thư đề xuất: lưu ý" value={v.tv_luu_y} onChange={dat('tv_luu_y')} />
      <OChon
        ten="Cam kết hoàn"
        trong="—"
        luaChon={luaChon('CAM_KET_HOAN')}
        value={v.tv_cam_ket_hoan}
        onChange={dat('tv_cam_ket_hoan')}
      />

      <div className="rong">
        <h3>Dịch vụ</h3>
        <LoiHop loi={loiGia} />
        {dong.map((d, i) => (
          <fieldset key={d.khoa} className="dong-bg">
            <legend>Dòng {i + 1}</legend>
            <div className="luoi-o">
              <OChon
                ten="Dịch vụ"
                required
                trong="— Chọn dịch vụ —"
                luaChon={[
                  ...(d.ma_dv && !dichVu.some((x) => x.ma_dv === d.ma_dv)
                    ? [{ ma: d.ma_dv, nhan: d.ten_dv ?? d.ma_dv }]
                    : []),
                  ...dichVu.map((x) => ({ ma: x.ma_dv, nhan: `${x.ma_dv} · ${x.ten_dv}` })),
                ]}
                value={d.ma_dv}
                onChange={(e) => void chonDichVu(d.khoa, e.target.value)}
              />
              <O
                ten="Đơn giá (₫)"
                inputMode="numeric"
                required
                value={String(d.don_gia)}
                onChange={(e) => doiDong(d.khoa, { don_gia: docTien(e.target.value) ?? 0 })}
              />
              <O
                ten="Số lượng"
                type="number"
                min="0.01"
                step="0.01"
                value={d.so_luong ?? ''}
                onChange={(e) =>
                  doiDong(d.khoa, { so_luong: e.target.value ? Number(e.target.value) : null })
                }
              />
              <OChon
                ten="VAT của dòng"
                trong="Theo báo giá"
                luaChon={luaChon('VAT')}
                value={d.thue_vat ?? ''}
                onChange={(e) =>
                  doiDong(d.khoa, { thue_vat: (e.target.value || null) as DongGui['thue_vat'] })
                }
              />
              <OChon
                ten="Cách bán"
                trong="Công ty bán"
                luaChon={luaChon('CACH_BAN')}
                value={d.cach_ban ?? ''}
                onChange={(e) =>
                  doiDong(d.khoa, { cach_ban: (e.target.value || null) as DongGui['cach_ban'] })
                }
              />
              {d.cach_ban === 'gioi_thieu_ncc_thu' ? (
                <ChonDoiTac
                  ten="Nhà cung cấp"
                  trong="Theo dịch vụ"
                  giaTri={d.doi_tac_code ?? ''}
                  doi={(ma) => doiDong(d.khoa, { doi_tac_code: ma || null })}
                />
              ) : null}
              <O
                ten="Ghi chú dòng"
                value={d.ghi_chu ?? ''}
                onChange={(e) => doiDong(d.khoa, { ghi_chu: e.target.value || null })}
              />
            </div>
            <div className="nhom-nut">
              <label>
                <input
                  type="checkbox"
                  checked={!!d.tuy_chon}
                  onChange={(e) => doiDong(d.khoa, { tuy_chon: e.target.checked })}
                />
                Dòng tùy chọn (không cộng vào tổng)
              </label>
              <span>Thành tiền: {tien(tam.dong[i]?.thanh_tien)}</span>
              <button
                type="button"
                className="nguy-hiem"
                disabled={dong.length === 1}
                onClick={() => setDong((ds) => ds.filter((x) => x.khoa !== d.khoa))}
              >
                Xóa dòng {i + 1}
              </button>
            </div>
          </fieldset>
        ))}
        <button type="button" onClick={() => setDong((ds) => [...ds, dongMoi()])}>
          Thêm dòng
        </button>
        <p aria-live="polite">
          Tạm tính: {tien(tam.tong_truoc_thue)} + VAT {tien(tam.tien_vat)} ={' '}
          <strong>{tien(tam.tong_tien)}</strong>
        </p>
      </div>
    </Form>
  );
}
