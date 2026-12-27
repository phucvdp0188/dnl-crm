'use client';

/** Cài đặt tự gửi khảo sát hài lòng (`/v1/settings/surveys`, `CAIDAT`). */
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import {
  Form,
  LoiHop,
  Nhom,
  O,
  OChon,
  OVan,
  Tai,
  The,
  ThongBaoTot,
  TieuDe,
  useXacNhan,
} from '../../components/ui';
import { api, lay } from '../../lib/api';
import { useGhi, useQuyen } from '../../lib/hooks';
import type { S } from '../../lib/kieu';
import { thayDoi } from '../../lib/thay-doi';
import { KhongCoQuyen } from '../bang-viec/chung';
import { soTrongKhoang } from '../cong-no/quy-tac-van-hanh';
import { tomTatChay } from '../khao-sat/quy-tac';
import { TabCaiDat } from './chung';

const SO = [
  ['tre_ngay', 'Gửi sau khi xong hồ sơ (ngày)', 1, 30],
  ['dinh_ky_thang', 'Khách kế toán: mỗi (tháng)', 1, 60],
  ['nguong', 'Cần xử lý khi điểm ≤ (sao)', 1, 5],
  ['nguong_nps', 'Ngưỡng giới thiệu thấp (0–10)', 1, 10],
  ['han_ngay', 'Link hết hạn sau (ngày)', 1, 365],
] as const;

type KhoaSo = (typeof SO)[number][0];
const CO_KHONG = [
  { ma: 'co', nhan: 'Có' },
  { ma: 'khong', nhan: 'Không' },
];

const tuCauHinh = (c: S['SurveySettings']) => ({
  bat: c.bat,
  sau_ho_so: c.sau_ho_so,
  tre_ngay: String(c.tre_ngay),
  dinh_ky_thang: String(c.dinh_ky_thang),
  nguong: String(c.nguong),
  nguong_nps: String(c.nguong_nps),
  han_ngay: String(c.han_ngay),
  tieu_de: c.tieu_de,
  loi_moi: c.loi_moi,
});

function FormKhaoSat({ c }: { c: S['SurveySettings'] }) {
  const [v, setV] = useState(() => tuCauHinh(c));
  const [goc, setGoc] = useState(() => tuCauHinh(c));
  const [daLuu, setDaLuu] = useState(false);
  const xacNhan = useXacNhan();
  const m = useGhi(
    (body: S['SurveySettingsPatch']) => lay(api.PATCH('/v1/settings/surveys', { body })),
    (kq) => {
      setV(tuCauHinh(kq));
      setGoc(tuCauHinh(kq));
      setDaLuu(true);
    },
  );
  const dat = <K extends keyof typeof v>(k: K, x: (typeof v)[K]) => {
    setV((cu) => ({ ...cu, [k]: x }));
    setDaLuu(false);
  };
  const so = Object.fromEntries(
    SO.map(([k, , min, max]) => [k, soTrongKhoang(v[k], min, max)]),
  ) as Record<KhoaSo, number | null>;
  const hopLe =
    Object.values(so).every((x) => x !== null) && !!v.tieu_de.trim() && !!v.loi_moi.trim();
  const doi = thayDoi(v, goc);
  const gui = () => {
    const body: S['SurveySettingsPatch'] = {};
    for (const k of Object.keys(doi) as (keyof typeof v)[]) {
      if (k === 'bat' || k === 'sau_ho_so') body[k] = v[k];
      else if (k === 'tieu_de' || k === 'loi_moi') body[k] = v[k].trim();
      else body[k] = so[k]!;
    }
    setDaLuu(false);
    m.mutate(body);
  };
  return (
    <>
      <Form
        nut="Lưu cấu hình"
        dangGui={m.isPending}
        voHieu={!hopLe || !Object.keys(doi).length}
        loi={m.error}
        onGui={() =>
          xacNhan.hoi(
            v.bat && !goc.bat
              ? ['Bật tự gửi: hằng ngày hệ thống sẽ gửi email mời khảo sát tới khách.']
              : [],
            gui,
          )
        }
        phu={daLuu ? <ThongBaoTot>Đã lưu cấu hình.</ThongBaoTot> : null}
      >
        {c.co_cong_email ? null : (
          <p className="bao rong" role="note">
            Gửi email đang tắt trên máy chủ: chưa tự gửi được. Nhân viên vẫn lấy link để gửi tay.
          </p>
        )}
        <Nhom ten="Tự gửi">
          <OChon
            ten="Tự động gửi"
            luaChon={CO_KHONG}
            value={v.bat ? 'co' : 'khong'}
            onChange={(e) => dat('bat', e.target.value === 'co')}
          />
          <OChon
            ten="Gửi sau khi xong hồ sơ / dự án"
            luaChon={CO_KHONG}
            value={v.sau_ho_so ? 'co' : 'khong'}
            onChange={(e) => dat('sau_ho_so', e.target.value === 'co')}
          />
          {SO.map(([k, ten, min, max]) => (
            <O
              key={k}
              ten={ten}
              inputMode="numeric"
              required
              goiY={so[k] === null ? `Nhập một số từ ${min} đến ${max}.` : undefined}
              value={v[k]}
              onChange={(e) => dat(k, e.target.value)}
            />
          ))}
        </Nhom>
        <O
          ten="Tiêu đề email"
          rong
          required
          maxLength={200}
          value={v.tieu_de}
          onChange={(e) => dat('tieu_de', e.target.value)}
        />
        <OVan
          ten="Lời mời"
          required
          rows={5}
          maxLength={2000}
          goiY="Biến: {TenKH} {TenCongTy} {DichVu}"
          value={v.loi_moi}
          onChange={(e) => dat('loi_moi', e.target.value)}
        />
      </Form>
      {xacNhan.hop}
    </>
  );
}

function ChayNgay() {
  const m = useGhi(() => lay(api.POST('/v1/surveys:run-auto')));
  return (
    <The ten="Chạy ngay">
      <p className="mo">
        Cùng bước như việc chạy hằng ngày, theo cấu hình đã lưu. Chạy lại không gửi trùng.
      </p>
      <LoiHop loi={m.error} />
      {m.data ? <ThongBaoTot>{tomTatChay(m.data)}</ThongBaoTot> : null}
      <button type="button" disabled={m.isPending} onClick={() => m.mutate()}>
        {m.isPending ? 'Đang chạy…' : 'Chạy gửi tự động ngay'}
      </button>
    </The>
  );
}

function NoiDung() {
  const q = useQuery({
    queryKey: ['settings', 'surveys'],
    // Không giữ đệm: form chép giá trị một lần nên mỗi lần mở phải tải bản mới.
    gcTime: 0,
    queryFn: () => lay(api.GET('/v1/settings/surveys')),
  });
  return (
    <Tai q={q}>
      {(c) => (
        <>
          <The>
            <FormKhaoSat c={c} />
          </The>
          <ChayNgay />
        </>
      )}
    </Tai>
  );
}

export function TrangCaiDatKhaoSat() {
  const coQuyen = useQuyen();
  return (
    <>
      <TieuDe ten="Cài đặt khảo sát" phu="Khảo sát mức hài lòng của khách." />
      <TabCaiDat />
      {coQuyen('CAIDAT') ? <NoiDung /> : <KhongCoQuyen viec="cấu hình khảo sát" />}
    </>
  );
}
