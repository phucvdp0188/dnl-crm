'use client';

import { useState } from 'react';
import { ChonKhach, ChonLienHe, ChonNhanVien } from '../../components/chon';
import { Form, Nhom, O, OChon, OVan } from '../../components/ui';
import { api, lay } from '../../lib/api';
import { docTien, hoacNull, luaChon } from '../../lib/dinh-dang';
import { useDichVu, useGhi, useMe } from '../../lib/hooks';
import type { S } from '../../lib/kieu';
import { thayDoi } from '../../lib/thay-doi';

function tuLead(l: S['Lead'] | undefined, nguoi: string) {
  return {
    ten_ch: l?.ten_ch ?? '',
    lien_he_id: l?.lien_he_id ?? '',
    khach_hang_id: l?.khach_hang_id ?? '',
    ten_dn_moi: l?.ten_dn_moi ?? '',
    dich_vu: l?.dich_vu ?? [],
    gia_tri_du_kien: l?.gia_tri_du_kien?.toString() ?? '',
    nguon_khach: l?.nguon_khach ?? '',
    nguoi_phu_trach: l ? (l.nguoi_phu_trach ?? '') : nguoi,
    ngay_du_kien_chot: l?.ngay_du_kien_chot ?? '',
    ngay_hen_tiep: l?.ngay_hen_tiep ?? '',
    ghi_chu: l?.ghi_chu ?? '',
  };
}
type Nhap = ReturnType<typeof tuLead>;

function thanhBody(v: Nhap): S['LeadUpdate'] {
  return {
    ten_ch: hoacNull(v.ten_ch),
    lien_he_id: v.lien_he_id || null,
    khach_hang_id: v.khach_hang_id || null,
    ten_dn_moi: hoacNull(v.ten_dn_moi),
    dich_vu: v.dich_vu,
    gia_tri_du_kien: docTien(v.gia_tri_du_kien),
    nguon_khach: (v.nguon_khach || null) as S['LeadUpdate']['nguon_khach'],
    nguoi_phu_trach: v.nguoi_phu_trach || null,
    ngay_du_kien_chot: v.ngay_du_kien_chot || null,
    ngay_hen_tiep: v.ngay_hen_tiep || null,
    ghi_chu: hoacNull(v.ghi_chu),
  };
}

export function FormCoHoi({ lead, xong }: { lead?: S['Lead']; xong: (l: S['Lead']) => void }) {
  const me = useMe();
  const dichVu = useDichVu();
  const [goc] = useState(() => tuLead(lead, me.id));
  const [version] = useState(lead?.version ?? 0);
  const [v, setV] = useState(goc);
  const [lienHe, setLienHe] = useState({ ho_ten: '', sdt: '', email: '' });
  const dat = (k: keyof Nhap) => (e: { target: { value: string } }) =>
    setV((x) => ({ ...x, [k]: e.target.value }));

  const m = useGhi(
    (body: S['LeadCreate'], khoa) =>
      lead
        ? lay(
            api.PATCH('/v1/leads/{id}', {
              params: { path: { id: lead.id }, header: { 'If-Match': `"${version}"` } },
              body,
            }),
          )
        : lay(api.POST('/v1/leads', { params: { header: { 'Idempotency-Key': khoa } }, body })),
    xong,
  );

  function gui() {
    const body = thanhBody(v);
    if (lead) return m.mutate(thayDoi(body, thanhBody(goc)));
    // Tạo mới: không gửi trường trống để máy chủ tự điền.
    const tao = Object.fromEntries(
      Object.entries(body).filter(([, x]) => x !== null && !(Array.isArray(x) && !x.length)),
    ) as S['LeadCreate'];
    // Đã chọn khách có sẵn thì bỏ tên gõ trước đó (ô đang ẩn).
    if (v.khach_hang_id) delete tao.ten_dn_moi;
    if (!v.lien_he_id && (lienHe.ho_ten.trim() || lienHe.sdt.trim())) {
      tao.lien_he = {
        ho_ten: hoacNull(lienHe.ho_ten),
        sdt: hoacNull(lienHe.sdt),
        email: hoacNull(lienHe.email),
      };
    }
    m.mutate(tao);
  }

  return (
    <Form onGui={gui} nut={lead ? 'Lưu cơ hội' : 'Tạo cơ hội'} dangGui={m.isPending} loi={m.error}>
      <Nhom ten="Khách và liên hệ">
        <O
          ten="Tên cơ hội"
          rong
          value={v.ten_ch}
          onChange={dat('ten_ch')}
          goiY="Để trống thì tự đặt tên."
        />
        <ChonKhach
          giaTri={v.khach_hang_id}
          nhanHienTai={lead?.ten_dn}
          doi={(id) => setV((x) => ({ ...x, khach_hang_id: id }))}
        />
        {v.khach_hang_id ? null : (
          <O ten="Tên doanh nghiệp mới" value={v.ten_dn_moi} onChange={dat('ten_dn_moi')} />
        )}
        <ChonLienHe
          giaTri={v.lien_he_id}
          nhanHienTai={lead?.ten_lien_he}
          doi={(id) => setV((x) => ({ ...x, lien_he_id: id }))}
        />
        {!lead && !v.lien_he_id ? (
          <>
            <O
              ten="Họ tên liên hệ mới"
              value={lienHe.ho_ten}
              onChange={(e) => setLienHe({ ...lienHe, ho_ten: e.target.value })}
            />
            <O
              ten="Số điện thoại liên hệ mới"
              inputMode="tel"
              value={lienHe.sdt}
              onChange={(e) => setLienHe({ ...lienHe, sdt: e.target.value })}
            />
            <O
              ten="Email liên hệ mới"
              type="email"
              value={lienHe.email}
              onChange={(e) => setLienHe({ ...lienHe, email: e.target.value })}
            />
          </>
        ) : null}
      </Nhom>
      <Nhom ten="Giá trị và lịch hẹn" cot={3}>
        <O
          ten="Giá trị dự kiến (₫)"
          tien
          inputMode="numeric"
          value={v.gia_tri_du_kien}
          onChange={dat('gia_tri_du_kien')}
        />
        <OChon
          ten="Nguồn khách"
          trong="—"
          luaChon={luaChon('NGUON_KH')}
          value={v.nguon_khach}
          onChange={dat('nguon_khach')}
        />
        <ChonNhanVien
          ten="Người phụ trách"
          giaTri={v.nguoi_phu_trach}
          doi={(id) => setV((x) => ({ ...x, nguoi_phu_trach: id }))}
        />
        <O
          ten="Dự kiến chốt"
          type="date"
          value={v.ngay_du_kien_chot}
          onChange={dat('ngay_du_kien_chot')}
        />
        <O ten="Hẹn tiếp" type="date" value={v.ngay_hen_tiep} onChange={dat('ngay_hen_tiep')} />
      </Nhom>
      <Nhom ten="Dịch vụ và ghi chú">
        {dichVu.length ? (
          <fieldset className="rong o">
            <legend>Dịch vụ quan tâm</legend>
            <div style={{ maxHeight: 160, overflowY: 'auto' }}>
              {dichVu.map((d) => (
                <label key={d.ma_dv} style={{ display: 'block' }}>
                  <input
                    type="checkbox"
                    checked={v.dich_vu.includes(d.ma_dv)}
                    onChange={(e) =>
                      setV((x) => ({
                        ...x,
                        dich_vu: e.target.checked
                          ? [...x.dich_vu, d.ma_dv]
                          : x.dich_vu.filter((ma) => ma !== d.ma_dv),
                      }))
                    }
                  />
                  {d.ma_dv} · {d.ten_dv}
                </label>
              ))}
            </div>
          </fieldset>
        ) : null}
        <OVan ten="Ghi chú" value={v.ghi_chu} onChange={dat('ghi_chu')} />
      </Nhom>
    </Form>
  );
}
