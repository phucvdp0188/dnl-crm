'use client';

/** Mốc nhắc và ngưỡng tạo việc gia hạn chữ ký số, dịch vụ có thời hạn (`/v1/settings/renewals`, `CAIDAT`). */
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Form, O, Tai, The, ThongBaoTot, TieuDe } from '../../components/ui';
import { api, lay } from '../../lib/api';
import { useGhi, useQuyen } from '../../lib/hooks';
import type { S } from '../../lib/kieu';
import { KhongCoQuyen } from '../bang-viec/chung';
import { soTrongKhoang } from '../cong-no/quy-tac-van-hanh';
import { TabCaiDat } from './chung';
import { docMocGiaHan } from './quy-tac';

const tuCauHinh = (c: S['RenewalSettings']) => ({
  moc_nhac: c.moc_nhac.join(', '),
  nguong_tao_viec: String(c.nguong_tao_viec),
});

function FormNhacGiaHan({ c }: { c: S['RenewalSettings'] }) {
  const [v, setV] = useState(() => tuCauHinh(c));
  const [daLuu, setDaLuu] = useState(false);
  const m = useGhi(
    (body: S['RenewalSettings']) => lay(api.PUT('/v1/settings/renewals', { body })),
    (kq) => {
      // Điền lại bản máy chủ đã chuẩn hóa (bỏ trùng, giảm dần).
      setV(tuCauHinh(kq));
      setDaLuu(true);
    },
  );
  const moc = docMocGiaHan(v.moc_nhac);
  const nguong = soTrongKhoang(v.nguong_tao_viec, 1, 365);
  const dat = (k: keyof typeof v) => (e: { target: { value: string } }) => {
    setV((x) => ({ ...x, [k]: e.target.value }));
    setDaLuu(false);
  };
  return (
    <Form
      nut="Lưu cấu hình"
      dangGui={m.isPending}
      voHieu={moc === null || nguong === null}
      loi={m.error}
      onGui={() => {
        if (moc === null || nguong === null) return;
        setDaLuu(false);
        m.mutate({ moc_nhac: moc, nguong_tao_viec: nguong });
      }}
      phu={daLuu ? <ThongBaoTot>Đã lưu cấu hình.</ThongBaoTot> : null}
    >
      <p className="mo rong" role="note">
        Công tắc nhắc gia hạn tự động mặc định tắt; lưu ở đây không bật nó.
      </p>
      <O
        ten="Mốc nhắc (ngày trước hạn)"
        required
        goiY={
          moc
            ? 'Còn đúng số ngày này thì nhắc trong app. Cách nhau bằng dấu phẩy; 0 là đúng ngày hết hạn.'
            : 'Nhập 1 đến 10 số từ 0 đến 365, cách nhau bằng dấu phẩy.'
        }
        value={v.moc_nhac}
        onChange={dat('moc_nhac')}
      />
      <O
        ten="Ngưỡng tạo việc (ngày)"
        inputMode="numeric"
        required
        goiY={
          nguong === null
            ? 'Nhập một số từ 1 đến 365.'
            : 'Ngưỡng chỉ quyết khi nào tạo việc gia hạn, không đổi nhãn “sắp hết hạn” hay bộ lọc.'
        }
        value={v.nguong_tao_viec}
        onChange={dat('nguong_tao_viec')}
      />
    </Form>
  );
}

function NoiDung() {
  const q = useQuery({
    queryKey: ['settings', 'renewals'],
    // Không giữ đệm: form chép giá trị một lần nên mỗi lần mở phải tải bản mới.
    gcTime: 0,
    queryFn: () => lay(api.GET('/v1/settings/renewals')),
  });
  return (
    <Tai q={q}>
      {(c) => (
        <The>
          <FormNhacGiaHan c={c} />
        </The>
      )}
    </Tai>
  );
}

export function TrangNhacGiaHan() {
  const coQuyen = useQuyen();
  return (
    <>
      <TieuDe ten="Nhắc gia hạn" phu="Chữ ký số và dịch vụ có thời hạn." />
      <TabCaiDat />
      {coQuyen('CAIDAT') ? <NoiDung /> : <KhongCoQuyen viec="cấu hình nhắc gia hạn" />}
    </>
  );
}
