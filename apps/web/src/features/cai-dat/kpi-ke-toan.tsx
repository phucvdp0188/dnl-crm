'use client';

/** Công thức và mức thưởng KPI kế toán (`/v1/accounting-kpi/settings`, `/bonus-levels`, ghi cần `CAIDAT`). */
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Bang, Form, Nhom, NutHop, O, Tai, The, ThongBaoTot, TieuDe } from '../../components/ui';
import { api, lay } from '../../lib/api';
import { homNay, phanTichTien, tien } from '../../lib/dinh-dang';
import { useGhi, useQuyen } from '../../lib/hooks';
import type { S } from '../../lib/kieu';
import { KhongCoQuyen } from '../bang-viec/chung';
import { soThapPhan, thangVn } from '../luong/quy-tac';
import { TabCaiDat } from './chung';

type CauHinh = S['AccountingKpiSettings'];

const O_TIEN = [
  ['don_gia_kh', 'Đơn giá mỗi khách (₫)'],
  ['don_gia_hd', 'Đơn giá mỗi hóa đơn vượt (₫)'],
  ['muc.NV', 'Mức thưởng nhân viên (₫)'],
  ['muc.TN', 'Mức thưởng trưởng nhóm (₫)'],
  ['muc.QL', 'Mức thưởng quản lý (₫)'],
] as const;
const O_SO = [
  ['dinh_muc_hd', 'Định mức hóa đơn', 100_000],
  ['ty_le.A', 'Tỷ lệ loại A (%)', 1000],
  ['ty_le.B', 'Tỷ lệ loại B (%)', 1000],
  ['ty_le.C', 'Tỷ lệ loại C (%)', 1000],
  ['ty_le.D', 'Tỷ lệ loại D (%)', 1000],
  ['ap_diem', 'Điểm ngưỡng cộng thêm', 1000],
  ['ap_them', 'Cộng thêm (%)', 1000],
  ['hs.dv', 'Hệ số dịch vụ', 100],
  ['hs.tm', 'Hệ số thương mại', 100],
  ['hs.sx', 'Hệ số sản xuất', 100],
  ['hs.xnk', 'Hệ số xuất nhập khẩu', 100],
  ['hs.ld', 'Hệ số có lao động', 100],
] as const;

const lay_ = (c: CauHinh, k: string) =>
  k.split('.').reduce<unknown>((o, p) => (o as Record<string, unknown>)[p], c) as number;

const tu = (c: CauHinh): Record<string, string> =>
  Object.fromEntries([...O_TIEN, ...O_SO].map(([k]) => [k, String(lay_(c, k))]));

/** `undefined` khi có ô trống hoặc sai. */
function ra(c: CauHinh, v: Record<string, string>, apBat: boolean, apDungTu: string) {
  const out = structuredClone(c) as unknown as Record<string, Record<string, unknown>>;
  const dat = (k: string, so: number) => {
    const [a, b] = k.split('.') as [string, string?];
    if (b) out[a]![b] = so;
    else (out as Record<string, unknown>)[a] = so;
  };
  for (const [k] of O_TIEN) {
    const r = phanTichTien(v[k]!);
    if (r.loi || r.gia_tri === null) return undefined;
    dat(k, r.gia_tri);
  }
  for (const [k, , toiDa] of O_SO) {
    const n = soThapPhan(v[k]!, toiDa);
    if (n === null || n === undefined || (k === 'dinh_muc_hd' && n % 1)) return undefined;
    dat(k, n);
  }
  if (!apDungTu) return undefined;
  return { ...(out as unknown as CauHinh), ap_bat: apBat, ap_dung_tu: apDungTu };
}

function FormCongThuc({ c }: { c: CauHinh }) {
  const [v, setV] = useState(() => tu(c));
  const [apBat, setApBat] = useState(c.ap_bat);
  const [apTu, setApTu] = useState(c.ap_dung_tu);
  const [daLuu, setDaLuu] = useState(false);
  const m = useGhi(
    (body: CauHinh) => lay(api.PUT('/v1/accounting-kpi/settings', { body })),
    () => setDaLuu(true),
  );
  const moi = ra(c, v, apBat, apTu);
  const o = (k: string, ten: string) => (
    <O
      key={k}
      ten={ten}
      inputMode="decimal"
      value={v[k]}
      onChange={(e) => {
        setDaLuu(false);
        setV((x) => ({ ...x, [k]: e.target.value }));
      }}
    />
  );
  return (
    <Form
      nut="Lưu công thức"
      dangGui={m.isPending}
      loi={m.error}
      voHieu={!moi}
      onGui={() => moi && m.mutate(moi)}
      phu={daLuu ? <ThongBaoTot>Đã lưu công thức.</ThongBaoTot> : null}
    >
      <Nhom ten="Đơn giá và mức thưởng" cot={3}>
        {O_TIEN.map(([k, ten]) => o(k, ten))}
      </Nhom>
      <Nhom ten="Tỷ lệ, hệ số" cot={3}>
        {O_SO.map(([k, ten]) => o(k, ten))}
      </Nhom>
      <label className="o-tick rong">
        <input
          type="checkbox"
          checked={apBat}
          onChange={(e) => {
            setDaLuu(false);
            setApBat(e.target.checked);
          }}
        />{' '}
        Áp dụng cộng thêm theo điểm
      </label>
      <O
        ten="Công thức áp dụng từ tháng"
        type="month"
        value={apTu}
        onChange={(e) => {
          setDaLuu(false);
          setApTu(e.target.value);
        }}
      />
      {!moi ? <p className="bao loi rong">Có ô trống hoặc không hợp lệ.</p> : null}
    </Form>
  );
}

/** `sua` theo từng người: API siết quyền (S107) mới trả; thiếu thì theo `sua` của cả danh sách. */
type Muc = S['BonusLevelList']['data'][number] & { sua?: boolean };

function FormMuc({ r, xong }: { r: Muc; xong: () => void }) {
  const [tuThang, setTu] = useState(() => homNay().slice(0, 7));
  const [muc, setMuc] = useState('');
  const m = useGhi(
    (body: S['BonusLevelSave']) => lay(api.PUT('/v1/accounting-kpi/bonus-levels', { body })),
    xong,
  );
  const so = phanTichTien(muc);
  return (
    <Form
      nut="Lưu mức"
      dangGui={m.isPending}
      loi={m.error}
      voHieu={so.loi || !tuThang}
      onGui={() => {
        if (!so.loi) m.mutate({ nhan_vien_id: r.nhan_vien.id, tu: tuThang, muc: so.gia_tri });
      }}
    >
      <O
        ten="Từ tháng"
        type="month"
        required
        value={tuThang}
        onChange={(e) => setTu(e.target.value)}
      />
      <O
        ten="Mức thưởng riêng (₫)"
        goiY="Để trống là bỏ mức riêng từ tháng đó."
        inputMode="numeric"
        value={muc}
        onChange={(e) => setMuc(e.target.value)}
      />
    </Form>
  );
}

function MucThuong() {
  const q = useQuery({
    queryKey: ['accounting-kpi', 'muc'],
    queryFn: () => lay(api.GET('/v1/accounting-kpi/bonus-levels')),
  });
  return (
    <The ten="Mức thưởng từng người">
      <Tai q={q}>
        {(d) => (
          <Bang
            moTa="Mức thưởng KPI kế toán"
            rows={d.data.map((r) => ({ ...r, id: r.nhan_vien.id }))}
            cot={[
              { ten: 'Nhân viên', o: (r) => r.nhan_vien.ho_ten },
              { ten: 'Đang áp dụng', so: true, o: (r) => tien(r.muc) },
              {
                ten: 'Loại mức',
                o: (r) => (r.rieng ? `Riêng từ ${thangVn(r.tu)}` : 'Theo vai trò'),
              },
              {
                ten: 'Lịch sử',
                o: (r) =>
                  r.lich_su.map((x) => `${thangVn(x.tu)}: ${tien(x.muc)}`).join('; ') || '—',
              },
              {
                ten: 'Thao tác',
                o: (r: Muc) =>
                  d.sua && r.sua !== false ? (
                    <NutHop nut="Đổi mức" ten={`Mức thưởng của ${r.nhan_vien.ho_ten}`}>
                      {(dong) => <FormMuc r={r} xong={dong} />}
                    </NutHop>
                  ) : (
                    '—'
                  ),
              },
            ]}
          />
        )}
      </Tai>
    </The>
  );
}

function CongThuc() {
  const q = useQuery({
    queryKey: ['accounting-kpi', 'cai-dat'],
    queryFn: () => lay(api.GET('/v1/accounting-kpi/settings')),
  });
  return (
    <The ten="Công thức KPI kế toán">
      <Tai q={q}>{(c) => <FormCongThuc c={c} />}</Tai>
    </The>
  );
}

export function TrangCaiDatKpiKeToan() {
  const coQuyen = useQuyen();
  return (
    <>
      <TieuDe ten="Cài đặt" />
      <TabCaiDat />
      {coQuyen('CAIDAT') ? (
        <>
          <CongThuc />
          <MucThuong />
        </>
      ) : (
        <KhongCoQuyen viec="sửa cài đặt KPI kế toán" />
      )}
    </>
  );
}
