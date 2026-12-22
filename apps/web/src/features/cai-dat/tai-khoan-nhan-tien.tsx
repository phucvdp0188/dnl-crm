'use client';

/** Tài khoản nhận tiền dùng dựng mã VietQR (`/v1/settings/payment-account`, ghi cần `CAIDAT`). */
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Form, O, OChon, Tai, The, ThongBaoTot, TieuDe } from '../../components/ui';
import { api, lay } from '../../lib/api';
import { useGhi, useQuyen } from '../../lib/hooks';
import type { S } from '../../lib/kieu';
import { KhongCoQuyen } from '../bang-viec/chung';
import { TabCaiDat } from './chung';

function FormTaiKhoan({ c }: { c: S['PaymentAccount'] }) {
  const [v, setV] = useState({
    bin: c.bin,
    so_tai_khoan: c.so_tai_khoan,
    chu_tai_khoan: c.chu_tai_khoan,
  });
  const [daLuu, setDaLuu] = useState(false);
  const m = useGhi(
    (body: S['PaymentAccountInput']) => lay(api.PUT('/v1/settings/payment-account', { body })),
    () => setDaLuu(true),
  );
  const stk = v.so_tai_khoan.replace(/\s/g, '');
  const stkDung = /^\d{4,19}$/.test(stk);
  const dat = (k: keyof typeof v) => (e: { target: { value: string } }) => {
    setV((x) => ({ ...x, [k]: e.target.value }));
    setDaLuu(false);
  };
  const nganHang = c.ngan_hang_ho_tro.map((n) => ({
    ma: n.bin,
    nhan: `${n.ten} – ${n.ten_day_du}`,
  }));
  // BIN đã lưu nhưng không còn trong danh sách vẫn hiện được.
  if (c.bin && !c.ngan_hang_ho_tro.some((n) => n.bin === c.bin))
    nganHang.unshift({ ma: c.bin, nhan: `BIN ${c.bin}` });
  return (
    <Form
      nut="Lưu tài khoản"
      dangGui={m.isPending}
      voHieu={!v.bin || !stkDung}
      loi={m.error}
      onGui={() =>
        m.mutate({ bin: v.bin, so_tai_khoan: stk, chu_tai_khoan: v.chu_tai_khoan.trim() })
      }
      phu={daLuu ? <ThongBaoTot>Đã lưu tài khoản.</ThongBaoTot> : null}
    >
      <p className="mo rong" role="note">
        Mã QR trên đề nghị thanh toán chuyển tiền vào đúng tài khoản này. Lưu xong nên quét thử một
        mã bằng ứng dụng ngân hàng trước khi gửi khách.
      </p>
      <OChon
        ten="Ngân hàng"
        required
        trong="— Chọn ngân hàng —"
        luaChon={nganHang}
        value={v.bin}
        onChange={dat('bin')}
      />
      <O
        ten="Số tài khoản"
        required
        inputMode="numeric"
        value={v.so_tai_khoan}
        goiY={v.so_tai_khoan && !stkDung ? 'Chỉ gồm 4 đến 19 chữ số.' : undefined}
        onChange={dat('so_tai_khoan')}
      />
      <O
        ten="Chủ tài khoản"
        maxLength={100}
        value={v.chu_tai_khoan}
        onChange={dat('chu_tai_khoan')}
      />
    </Form>
  );
}

export function TrangTaiKhoanNhanTien() {
  const coQuyen = useQuyen();
  const duocPhep = coQuyen('CAIDAT', 'CN_XEM');
  const q = useQuery({
    queryKey: ['settings', 'payment-account'],
    queryFn: () => lay(api.GET('/v1/settings/payment-account')),
    enabled: duocPhep,
  });
  if (!duocPhep) return <KhongCoQuyen viec="cài tài khoản nhận tiền" />;
  return (
    <>
      <TieuDe ten="Tài khoản nhận tiền" phu="Dùng để dựng mã QR đề nghị thanh toán." />
      <TabCaiDat />
      <The>
        <Tai q={q}>{(d) => <FormTaiKhoan c={d} />}</Tai>
      </The>
    </>
  );
}
