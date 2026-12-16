'use client';

/** Thẻ "Dịch vụ đang dùng": thêm, sửa, kết thúc. Giá (phí, giảm giá, kỳ thu) cần `KH_PHI`. */
import { useState } from 'react';
import { Bang, Form, LoiHop, NutHop, O, OChon, OVan, The } from '../../components/ui';
import { api, lay, LoiApi } from '../../lib/api';
import { homNay, luaChon, ngay, nhan, phanTichTien, tien } from '../../lib/dinh-dang';
import { useDichVu, useGhi, useQuyen } from '../../lib/hooks';
import type { S } from '../../lib/kieu';
import {
  bodyKetThuc,
  bodySuaDv,
  bodyThemDv,
  tuDichVu,
  type DongDichVu,
  type NhapDichVu,
} from './quy-tac';

function viLoiPhi(loi: LoiApi | null) {
  if (loi?.code !== 'can_kh_phi') return loi;
  return new LoiApi(
    loi.status,
    loi.code,
    `${loi.message} (Cần quyền KH_PHI: Quản lý hoặc Admin làm giúp, hoặc xin Admin cấp quyền.)`,
  );
}

function FormDichVu({ khachId, d, xong }: { khachId: string; d?: DongDichVu; xong: () => void }) {
  const coKhPhi = useQuyen()('KH_PHI');
  const dichVu = useDichVu();
  const [goc] = useState(() => tuDichVu(d));
  const [version] = useState(d?.version ?? 0);
  const [v, setV] = useState(goc);
  const [loiTien, setLoiTien] = useState<Error | null>(null);
  const dat = (ten: keyof NhapDichVu) => (e: { target: { value: string } }) =>
    setV((x) => ({ ...x, [ten]: e.target.value }));
  const m = useGhi(
    (body: S['CustomerServiceUpdate'] | S['CustomerServiceCreate'], khoa) =>
      d
        ? lay(
            api.PATCH('/v1/customers/{id}/services/{sid}', {
              params: { path: { id: khachId, sid: d.id }, header: { 'If-Match': `"${version}"` } },
              body: body as S['CustomerServiceUpdate'],
            }),
          )
        : lay(
            api.POST('/v1/customers/{id}/services', {
              params: { path: { id: khachId }, header: { 'Idempotency-Key': khoa } },
              body: body as S['CustomerServiceCreate'],
            }),
          ),
    xong,
  );
  function gui() {
    if (coKhPhi && phanTichTien(v.muc_phi_rieng).loi) {
      return setLoiTien(new Error('Mức phí riêng phải là số tiền không âm.'));
    }
    setLoiTien(null);
    m.mutate(d ? bodySuaDv(v, goc, coKhPhi) : bodyThemDv(v, coKhPhi));
  }
  return (
    <Form nut="Lưu" dangGui={m.isPending} loi={loiTien ?? viLoiPhi(m.error)} onGui={gui}>
      {d ? (
        <p className="rong">
          {d.ma_dv} · {d.ten_dv}
        </p>
      ) : (
        <OChon
          ten="Dịch vụ"
          required
          trong="— Chọn dịch vụ —"
          luaChon={dichVu.map((x) => ({ ma: x.ma_dv, nhan: `${x.ma_dv} · ${x.ten_dv}` }))}
          value={v.ma_dv}
          onChange={dat('ma_dv')}
        />
      )}
      <O
        ten="Mức phí riêng (₫)"
        inputMode="numeric"
        disabled={!coKhPhi}
        goiY="Để trống thì theo bảng giá."
        value={v.muc_phi_rieng}
        onChange={dat('muc_phi_rieng')}
      />
      <O
        ten="Giảm giá khi thu theo quý"
        disabled={!coKhPhi}
        goiY="Ví dụ 5% hoặc 300000."
        value={v.giam_gia}
        onChange={dat('giam_gia')}
      />
      <OChon
        ten="Chu kỳ thu phí"
        trong="Theo dịch vụ"
        disabled={!coKhPhi}
        luaChon={luaChon('KY_THU_KH')}
        value={v.ky_thu_phi}
        onChange={dat('ky_thu_phi')}
      />
      {coKhPhi ? null : (
        <p className="mo rong">
          Bạn không có quyền sửa mức phí, giảm giá và kỳ thu (KH_PHI). Các ô này chỉ xem.
        </p>
      )}
      <O ten="Từ ngày" type="date" value={v.tu_ngay} onChange={dat('tu_ngay')} />
      <O ten="Đến ngày" type="date" value={v.den_ngay} onChange={dat('den_ngay')} />
      <OChon
        ten="Trạng thái"
        trong="—"
        luaChon={luaChon('TT_DV')}
        value={v.trang_thai}
        onChange={dat('trang_thai')}
      />
      <O
        ten="Hạn thu (ngày trong tháng)"
        type="number"
        min={1}
        max={31}
        goiY="Để trống thì theo cài đặt."
        value={v.han_thu_ngay}
        onChange={dat('han_thu_ngay')}
      />
      <OVan ten="Ghi chú" value={v.ghi_chu} onChange={dat('ghi_chu')} />
    </Form>
  );
}

function XacNhanKetThuc({
  khachId,
  d,
  dong,
}: {
  khachId: string;
  d: DongDichVu;
  dong: () => void;
}) {
  const m = useGhi(
    () =>
      lay(
        api.PATCH('/v1/customers/{id}/services/{sid}', {
          params: { path: { id: khachId, sid: d.id }, header: { 'If-Match': `"${d.version}"` } },
          body: bodyKetThuc(d, homNay()),
        }),
      ),
    dong,
  );
  return (
    <div className="luoi-o">
      <p>
        Kết thúc dịch vụ {d.ma_dv} · {d.ten_dv}? Công nợ đã lập không đổi.
      </p>
      <LoiHop loi={viLoiPhi(m.error)} />
      <div className="nhom-nut">
        <button type="button" className="chinh" disabled={m.isPending} onClick={() => m.mutate()}>
          {m.isPending ? 'Đang gửi…' : 'Kết thúc dịch vụ'}
        </button>
        <button type="button" onClick={dong}>
          Hủy
        </button>
      </div>
    </div>
  );
}

export function TheDichVuKhach({ khachId, rows }: { khachId: string; rows: DongDichVu[] }) {
  const coQuyen = useQuyen();
  const sua = coQuyen('KH_SUA');
  return (
    <The ten="Dịch vụ đang dùng">
      {sua && coQuyen('HD_XEM') ? (
        <div className="nhom-nut">
          <NutHop nut="Thêm dịch vụ" ten="Thêm dịch vụ cho khách">
            {(dong) => <FormDichVu khachId={khachId} xong={dong} />}
          </NutHop>
        </div>
      ) : null}
      <Bang
        toiDa={5}
        moTa="Dịch vụ của khách"
        rows={rows}
        cot={[
          { ten: 'Dịch vụ', o: (r) => r.ten_dv },
          { ten: 'Từ ngày', o: (r) => ngay(r.tu_ngay) },
          { ten: 'Đến ngày', o: (r) => ngay(r.den_ngay) },
          { ten: 'Trạng thái', o: (r) => nhan('TT_DV', r.trang_thai) },
          { ten: 'Phí riêng', so: true, o: (r) => tien(r.muc_phi_rieng) },
          { ten: 'Giảm giá', o: (r) => r.giam_gia ?? '—' },
          { ten: 'Kỳ thu', o: (r) => nhan('KY_THU_KH', r.ky_thu_phi) },
          { ten: 'Hạn thu', so: true, o: (r) => r.han_thu_ngay ?? '—' },
          { ten: 'Ghi chú', o: (r) => r.ghi_chu ?? '—' },
          ...(sua
            ? [
                {
                  ten: 'Thao tác',
                  o: (r: DongDichVu) => (
                    <div className="nhom-nut">
                      <NutHop nut="Sửa" ten={`Sửa dịch vụ ${r.ma_dv}`}>
                        {(dong) => <FormDichVu khachId={khachId} d={r} xong={dong} />}
                      </NutHop>
                      {r.trang_thai === 'ket_thuc' ? null : (
                        <NutHop nut="Kết thúc" ten={`Kết thúc dịch vụ ${r.ma_dv}`}>
                          {(dong) => <XacNhanKetThuc khachId={khachId} d={r} dong={dong} />}
                        </NutHop>
                      )}
                    </div>
                  ),
                },
              ]
            : []),
        ]}
      />
    </The>
  );
}
