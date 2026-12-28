'use client';

import { useState } from 'react';
import { ChonNhanVien } from '../../components/chon';
import { OTep } from '../../components/tep';
import { Form, O, OChon, OVan, XungDotPhienBan } from '../../components/ui';
import { api, lay } from '../../lib/api';
import { luaChon } from '../../lib/dinh-dang';
import { useGhi } from '../../lib/hooks';
import type { S } from '../../lib/kieu';
import { ChonNhieuNhanVien } from './chon-nhieu';
import { ChonKhoanNo } from './khoan-no';
import { bodySua, kiemSua, tuViec } from './quy-tac';

export function FormSuaViec({ t, xong }: { t: S['Task']; xong: () => void }) {
  const [goc] = useState(() => tuViec(t));
  const [version, setVersion] = useState(t.version);
  const [v, setV] = useState(goc);
  const [khoanNo, setKhoanNo] = useState(t.khoan_no);
  const [loiWeb, setLoiWeb] = useState<Error | null>(null);
  const dat = (k: keyof typeof v) => (e: { target: { value: string } }) =>
    setV((x) => ({ ...x, [k]: e.target.value }));
  const m = useGhi(
    (body: S['TaskUpdate']) =>
      lay(
        api.PATCH('/v1/tasks/{id}', {
          params: { path: { id: t.id }, header: { 'If-Match': `"${version}"` } },
          body,
        }),
      ),
    xong,
  );
  return (
    <Form
      nut="Lưu công việc"
      dangGui={m.isPending}
      loi={loiWeb ?? m.error}
      phu={
        <XungDotPhienBan
          loi={m.error}
          moi={t.version}
          dangDung={version}
          dung={() => {
            setVersion(t.version);
            m.reset();
          }}
        />
      }
      onGui={() => {
        const l = kiemSua(v);
        setLoiWeb(l ? new Error(l) : null);
        if (l) return;
        const body = {
          ...bodySua(v, goc),
          ...(JSON.stringify(khoanNo) === JSON.stringify(t.khoan_no) ? {} : { khoan_no: khoanNo }),
        };
        if (!Object.keys(body).length) return xong();
        m.mutate(body);
      }}
    >
      <O ten="Tiêu đề" required value={v.tieu_de} onChange={dat('tieu_de')} />
      <ChonNhanVien
        ten="Người thực hiện"
        required
        giaTri={v.nguoi_thuc_hien}
        doi={(id) => setV((x) => ({ ...x, nguoi_thuc_hien: id }))}
      />
      <ChonNhanVien
        ten="Người giám sát"
        giaTri={v.nguoi_giam_sat}
        trong="— Không —"
        doi={(id) => setV((x) => ({ ...x, nguoi_giam_sat: id }))}
      />
      <ChonNhieuNhanVien
        ten="Phối hợp"
        giaTri={v.nguoi_phoi_hop}
        doi={(ids) => setV((x) => ({ ...x, nguoi_phoi_hop: ids }))}
      />
      <O
        ten="Hạn xử lý"
        type="date"
        value={v.han_xu_ly}
        onChange={dat('han_xu_ly')}
        goiY="Đổi người thực hiện hoặc hạn cần quyền giao việc hoặc là quản lý dự án."
      />
      {t.khach_hang_id ? (
        <ChonKhoanNo
          khachHangId={t.khach_hang_id}
          ten={[v.tieu_de]}
          chon={khoanNo}
          doi={setKhoanNo}
        />
      ) : null}
      <OChon
        ten="Ưu tiên"
        trong="—"
        luaChon={luaChon('UU_TIEN')}
        value={v.uu_tien}
        onChange={dat('uu_tien')}
      />
      <O ten="Danh mục" value={v.danh_muc} onChange={dat('danh_muc')} />
      <OTep
        ten="Link file đính kèm"
        loai="cong_viec"
        doiTuongId={t.id}
        mot
        giaTri={v.file_dinh_kem}
        doi={(sua) => setV((x) => ({ ...x, file_dinh_kem: sua(x.file_dinh_kem) }))}
      />
      <OVan
        ten="Đầu mục kiểm tra (mỗi dòng một mục)"
        value={v.checklist}
        onChange={dat('checklist')}
        goiY="Mục giữ nguyên nội dung thì giữ trạng thái đã tick; sửa nội dung là mục mới."
      />
      <OVan ten="Ghi chú" value={v.ghi_chu} onChange={dat('ghi_chu')} />
    </Form>
  );
}
