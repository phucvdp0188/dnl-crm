'use client';

/**
 * Thẻ "KPI & P3" của dự án (`/v1/projects/{id}/kpi`). Số tiền hiện đúng như API trả, từng dòng có thể vắng
 * (không được xem) và hiện "—", web không tự cộng. Nút sửa theo `sua`; quyền riêng từng trường do API kiểm khi
 * lưu, bị từ chối thì khóa nút cho tới khi đổi nội dung.
 */
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { ChonNhanVien } from '../../components/chon';
import {
  Bang,
  CacTruong,
  Form,
  LoiHop,
  NutHop,
  O,
  OChon,
  The,
  Truong,
  XungDotPhienBan,
} from '../../components/ui';
import { api, khop, lay, LoiApi } from '../../lib/api';
import { ngay, tien } from '../../lib/dinh-dang';
import { useGhi, useNhanVien } from '../../lib/hooks';
import type { S } from '../../lib/kieu';
import { thayDoi } from '../../lib/thay-doi';
import { soThapPhan } from '../luong/quy-tac';

type Kpi = S['ProjectKpi'];
type Chia = { khoa: number; nv: string; ty_le: string };
type NV = { id: string; code: string };

/** `ND002=70; ND003=30` (mã) → các dòng chọn nhân viên. */
function docChia(s: string | null, ds: readonly NV[]): Chia[] {
  return (s ?? '')
    .split(';')
    .map((x) => x.split('='))
    .filter((x) => x.length === 2)
    .map(([ma, ty], i) => ({
      khoa: i,
      nv: ds.find((u) => u.code === ma!.trim())?.id ?? '',
      ty_le: ty!.trim(),
    }));
}

const tuKpi = (k: Kpi) => {
  const g = k.gia_tri;
  return {
    nhom_hs: g.nhom_hs ?? '',
    ngay_nhan_hs: g.ngay_nhan_hs ?? '',
    phu_trach_hs: g.phu_trach_hs ?? '',
    khong_tinh_kpi: g.khong_tinh_kpi,
    ngay_thu_du: g.ngay_thu_du ?? '',
    nhom_p3: g.nhom_p3 ?? '',
    thanh_vien_ph: g.thanh_vien_ph ?? '',
    so_loi_hs: String(g.so_loi_hs),
    nguoi_chot: g.nguoi_chot ?? '',
  };
};
type Nhap = ReturnType<typeof tuKpi>;

const raBody = (v: Nhap): S['ProjectKpiUpdate'] => ({
  nhom_hs: v.nhom_hs || null,
  ngay_nhan_hs: v.ngay_nhan_hs || null,
  phu_trach_hs: v.phu_trach_hs || null,
  khong_tinh_kpi: v.khong_tinh_kpi,
  ngay_thu_du: v.ngay_thu_du || null,
  nhom_p3: v.nhom_p3 || null,
  thanh_vien_ph: v.thanh_vien_ph || null,
  so_loi_hs: Number(v.so_loi_hs),
  nguoi_chot: v.nguoi_chot || null,
});

function FormKpi({ k, xong }: { k: Kpi; xong: () => void }) {
  const ds = useNhanVien();
  const [goc, setGoc] = useState(() => ({ v: tuKpi(k), version: k.version }));
  const [v, setV] = useState(goc.v);
  // `null` = chưa đụng tới chia P3.
  const [chia, setChia] = useState<Chia[] | null>(null);
  const dongChia = chia ?? docChia(k.gia_tri.chia_p3, ds);
  const m = useGhi(
    (body: S['ProjectKpiUpdate']) =>
      lay(
        api.PATCH('/v1/projects/{id}/kpi', {
          params: { path: { id: k.du_an_id }, header: { 'If-Match': khop(goc.version) } },
          body,
        }),
      ),
    xong,
  );
  const dat = (ten: keyof Nhap) => (e: { target: { value: string } }) =>
    setV((x) => ({ ...x, [ten]: e.target.value }));
  const chon = (ten: 'phu_trach_hs' | 'thanh_vien_ph' | 'nguoi_chot') => (id: string) =>
    setV((x) => ({ ...x, [ten]: id }));
  const datChia = (khoa: number, moi: Partial<Chia>) =>
    setChia(dongChia.map((d) => (d.khoa === khoa ? { ...d, ...moi } : d)));
  const loiSoLan = !/^\d{1,2}$/.test(v.so_loi_hs) || Number(v.so_loi_hs) > 50;
  const loiChia = chia?.some((d) => !d.nv || !soThapPhan(d.ty_le, 100));
  const body: S['ProjectKpiUpdate'] = thayDoi(raBody(v), raBody(goc.v));
  if (chia) {
    body.chia_p3 = chia.length
      ? chia.map((d) => ({ nhan_vien_id: d.nv, ty_le: soThapPhan(d.ty_le, 100)! }))
      : null;
  }
  const biTuChoi = m.error?.status === 403 && JSON.stringify(m.variables) === JSON.stringify(body);
  return (
    <Form
      nut="Lưu KPI"
      loi={m.error}
      dangGui={m.isPending}
      voHieu={loiSoLan || loiChia || biTuChoi}
      onGui={() => m.mutate(body)}
    >
      <OChon
        ten="Nhóm hồ sơ"
        trong="— Tự nhận —"
        luaChon={k.nhom_ho_so.map((x) => ({ ma: x, nhan: x }))}
        value={v.nhom_hs}
        onChange={dat('nhom_hs')}
      />
      <O ten="Ngày đủ hồ sơ" type="date" value={v.ngay_nhan_hs} onChange={dat('ngay_nhan_hs')} />
      <ChonNhanVien
        ten="Phụ trách hồ sơ"
        trong="— Theo quản lý dự án —"
        giaTri={v.phu_trach_hs}
        doi={chon('phu_trach_hs')}
      />
      <O ten="Ngày khách trả đủ" type="date" value={v.ngay_thu_du} onChange={dat('ngay_thu_du')} />
      {k.p3 ? (
        <OChon
          ten="Nhóm khoán P3"
          trong="— Tự nhận theo tên —"
          luaChon={[
            { ma: '-', nhan: 'Không tính P3' },
            ...k.p3.nhom.map((x) => ({ ma: x.ma, nhan: x.ten })),
          ]}
          value={v.nhom_p3}
          onChange={dat('nhom_p3')}
        />
      ) : null}
      <ChonNhanVien
        ten="Thành viên phối hợp"
        trong="— Không —"
        giaTri={v.thanh_vien_ph}
        doi={chon('thanh_vien_ph')}
      />
      <O
        ten="Số lần bị trả do lỗi"
        inputMode="numeric"
        value={v.so_loi_hs}
        onChange={dat('so_loi_hs')}
      />
      <ChonNhanVien
        ten="Người tư vấn – chốt"
        trong="— Tự nhận —"
        giaTri={v.nguoi_chot}
        doi={chon('nguoi_chot')}
      />
      <label className="o-tick rong">
        <input
          type="checkbox"
          checked={v.khong_tinh_kpi}
          onChange={(e) => setV((x) => ({ ...x, khong_tinh_kpi: e.target.checked }))}
        />{' '}
        Không tính KPI cho dự án này
      </label>
      <fieldset className="nhom-o rong">
        <legend>Chia P3 bằng tay (tổng 100%, để trống là tự chia)</legend>
        {dongChia.map((d, i) => (
          <div key={d.khoa} className="nhom-luoi c3">
            <ChonNhanVien
              ten={`Người ${i + 1}`}
              trong="— Chọn —"
              giaTri={d.nv}
              doi={(id) => datChia(d.khoa, { nv: id })}
            />
            <O
              ten={`Tỷ lệ ${i + 1} (%)`}
              inputMode="decimal"
              value={d.ty_le}
              onChange={(e) => datChia(d.khoa, { ty_le: e.target.value })}
            />
            <button
              type="button"
              onClick={() => setChia(dongChia.filter((x) => x.khoa !== d.khoa))}
            >
              Bỏ người {i + 1}
            </button>
          </div>
        ))}
        <button
          type="button"
          onClick={() =>
            setChia([
              ...dongChia,
              { khoa: Math.max(-1, ...dongChia.map((x) => x.khoa)) + 1, nv: '', ty_le: '' },
            ])
          }
        >
          Thêm người chia
        </button>
      </fieldset>
      <XungDotPhienBan
        loi={m.error}
        moi={k.version}
        dangDung={goc.version}
        dung={() => {
          const moi = tuKpi(k);
          setV((x) => ({ ...moi, ...thayDoi(x, goc.v) }));
          setGoc({ v: moi, version: k.version });
          m.reset();
        }}
      />
    </Form>
  );
}

function NoiDung({ k }: { k: Kpi }) {
  const h = k.ho_so;
  const p = k.p3?.du_an;
  if (!h && !p) return <p className="mo">Dự án chưa tính KPI.</p>;
  return (
    <>
      {h ? (
        <CacTruong>
          <Truong ten="Nhóm hồ sơ">{`${h.nhom_hs}${h.nhom_tu_dong ? ' (tự nhận)' : ''}`}</Truong>
          <Truong ten="Phụ trách">{h.chu?.ho_ten}</Truong>
          <Truong ten="Thứ tự trong định mức">
            {h.thu_tu ? `${h.thu_tu}/${h.dinh_muc}${h.vuot ? ' (vượt)' : ''}` : null}
          </Truong>
          <Truong ten="Tính KPI">{h.khong_tinh ? 'Không' : 'Có'}</Truong>
          {h.tien_cong_doan.map((t, i) => (
            <Truong key={i} ten={`Công đoạn ${i + 1}`}>
              {[
                tien(t),
                h.cong_doan[i]?.xong ? `xong ${ngay(h.cong_doan[i].ngay)}` : '',
                h.cong_doan[i]?.nguoi ?? '',
              ]
                .filter(Boolean)
                .join(' · ')}
            </Truong>
          ))}
          <Truong ten="Khách trả đủ">{h.thu_du ? ngay(h.thu_du) : null}</Truong>
          <Truong ten="Doanh thu tính">{tien(h.doanh_thu)}</Truong>
          {h.gia_von !== null ? <Truong ten="Giá vốn">{tien(h.gia_von)}</Truong> : null}
        </CacTruong>
      ) : null}
      {p ? (
        <>
          <p>
            P3{k.p3?.ap === 'thu' ? ' (chạy thử)' : ''}: {p.trang_thai}. Đơn giá {tien(p.don_gia)}.
          </p>
          <Bang
            moTa="Chia P3"
            rows={p.chia.map((c) => ({ ...c, id: c.code }))}
            cot={[
              { ten: 'Người', o: (r) => `${r.ho_ten}${r.khong_3p ? ' (không áp dụng 3P)' : ''}` },
              { ten: 'Phần việc', o: (r) => r.phan_viec.join(', ') || '—' },
              { ten: 'Tỷ lệ', so: true, o: (r) => `${r.ty_le}%` },
              { ten: 'Số tiền', so: true, o: (r) => tien(r.tien) },
            ]}
          />
          <CacTruong anThieu>
            <Truong ten="Công ty giữ">{p.cong_ty_giu ? tien(p.cong_ty_giu) : null}</Truong>
            <Truong ten="Tư vấn – chốt">
              {p.tu_van_chot ? `${p.tu_van_chot.ho_ten} · ${tien(p.tu_van_chot.tien)}` : null}
            </Truong>
          </CacTruong>
        </>
      ) : null}
    </>
  );
}

export function TheKpiDuAn({ id }: { id: string }) {
  const q = useQuery({
    queryKey: ['projects', id, 'kpi'],
    queryFn: () => lay(api.GET('/v1/projects/{id}/kpi', { params: { path: { id } } })),
  });
  // Khách, đối tác không xem được KPI: bỏ qua thẻ.
  if (q.error instanceof LoiApi && q.error.status === 403) return null;
  const k = q.data;
  return (
    <The
      ten="KPI & P3"
      hanhDong={
        k?.sua ? (
          <NutHop nut="Sửa KPI" ten="Thông tin KPI của hồ sơ">
            {(dong) => <FormKpi k={k} xong={dong} />}
          </NutHop>
        ) : null
      }
    >
      <LoiHop loi={q.error} />
      {k ? <NoiDung k={k} /> : null}
    </The>
  );
}
