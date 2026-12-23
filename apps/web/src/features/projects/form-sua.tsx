'use client';

import { useState } from 'react';
import { ChonNhanVien } from '../../components/chon';
import { OCamKet } from './o-cam-ket';
import { Form, Nhom, O, OVan, XungDotPhienBan } from '../../components/ui';
import { api, lay } from '../../lib/api';
import { useGhi, useNhanVien } from '../../lib/hooks';
import type { S } from '../../lib/kieu';
import { bodySua, kiemSua, tuDuAn } from './quy-tac';

export function FormSuaDuAn({ p, xong }: { p: S['Project']; xong: () => void }) {
  const nhanVien = useNhanVien();
  const [goc] = useState(() => tuDuAn(p));
  const [version, setVersion] = useState(p.version);
  const [v, setV] = useState(goc);
  const [loiWeb, setLoiWeb] = useState<Error | null>(null);
  const duocSua = p.duoc_sua;
  const dat = (k: keyof typeof v) => (e: { target: { value: string } }) =>
    setV((x) => ({ ...x, [k]: e.target.value }));
  const m = useGhi(
    (body: S['ProjectUpdate']) =>
      lay(
        api.PATCH('/v1/projects/{id}', {
          params: { path: { id: p.id }, header: { 'If-Match': `"${version}"` } },
          body,
        }),
      ),
    xong,
  );
  const tay = duocSua && !p.bao_gia_id && !p.don_hang_id;
  return (
    <Form
      nut="Lưu dự án"
      dangGui={m.isPending}
      loi={loiWeb ?? m.error}
      phu={
        <XungDotPhienBan
          loi={m.error}
          moi={p.version}
          dangDung={version}
          dung={() => {
            setVersion(p.version);
            m.reset();
          }}
        />
      }
      onGui={() => {
        const l = duocSua ? kiemSua(v, goc, p) : null;
        setLoiWeb(l ? new Error(l) : null);
        if (l) return;
        const body = bodySua(v, goc, duocSua);
        if (!Object.keys(body).length) return xong();
        m.mutate(body);
      }}
    >
      {duocSua ? null : (
        <p className="mo rong">Chỉ quản lý dự án được sửa thông tin; bạn sửa được kết luận.</p>
      )}
      <Nhom ten="Thông tin và phân công">
        <O ten="Tên dự án" rong disabled={!duocSua} value={v.ten_da} onChange={dat('ten_da')} />
        <ChonNhanVien
          ten="Quản lý dự án"
          required
          giaTri={v.quan_ly_da}
          doi={(id) => duocSua && setV((x) => ({ ...x, quan_ly_da: id }))}
        />
      </Nhom>
      <Nhom ten="Thời gian và doanh thu">
        <O
          ten="Bắt đầu"
          type="date"
          disabled={!duocSua}
          value={v.ngay_bat_dau}
          onChange={dat('ngay_bat_dau')}
        />
        <O
          ten="Hạn hoàn thành"
          type="date"
          disabled={!duocSua}
          value={v.han_hoan_thanh}
          onChange={dat('han_hoan_thanh')}
        />
        <O
          ten="Doanh thu (₫)"
          tien
          inputMode="numeric"
          disabled={!duocSua}
          value={v.gia_tri}
          onChange={dat('gia_tri')}
          goiY={
            tay
              ? 'Dự án không gắn báo giá hoặc đơn: sửa số này phải ghi lý do.'
              : 'Dự án gắn báo giá hoặc đơn.'
          }
        />
        {tay ? <O ten="Lý do sửa doanh thu" value={v.dt_ly_do} onChange={dat('dt_ly_do')} /> : null}
      </Nhom>
      <Nhom ten="Thành viên và hồ sơ">
        {nhanVien.length ? (
          <fieldset className="rong o chon-nhieu" disabled={!duocSua}>
            <legend>Thành viên</legend>
            <div>
              {nhanVien.map((u) => (
                <label key={u.id}>
                  <input
                    type="checkbox"
                    checked={v.thanh_vien.includes(u.id)}
                    onChange={(e) =>
                      setV((x) => ({
                        ...x,
                        thanh_vien: e.target.checked
                          ? [...x.thanh_vien, u.id]
                          : x.thanh_vien.filter((i) => i !== u.id),
                      }))
                    }
                  />
                  {u.ho_ten}
                </label>
              ))}
            </div>
          </fieldset>
        ) : null}
        <OCamKet v={v} dat={(sua) => setV((x) => ({ ...x, ...sua }))} khoa={!duocSua} />
      </Nhom>
      <Nhom ten="Mô tả và kết luận">
        <OVan ten="Mô tả" disabled={!duocSua} value={v.mo_ta} onChange={dat('mo_ta')} />
        <OVan ten="Kết luận" value={v.ket_luan} onChange={dat('ket_luan')} />
      </Nhom>
    </Form>
  );
}
