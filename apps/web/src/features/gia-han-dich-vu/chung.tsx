'use client';

/** Phần dùng chung của ba trang gia hạn dịch vụ: tab, nhãn số ngày, hộp xác nhận xóa. */
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useState } from 'react';
import { Form, Nhan, NutHop } from '../../components/ui';
import { useGhi, useMe } from '../../lib/hooks';
import { chuConLai, mauConLai, quyenGiaHan, TRANG_GIA_HAN } from './quy-tac';

export function TabGiaHan() {
  const duong = usePathname();
  return (
    <nav className="tab" aria-label="Các trang gia hạn dịch vụ">
      {TRANG_GIA_HAN.map((t) => (
        <Link key={t.href} href={t.href} aria-current={duong === t.href ? 'page' : undefined}>
          {t.ten}
        </Link>
      ))}
    </nav>
  );
}

export const useQuyenGiaHan = () => quyenGiaHan(useMe().permissions);

export function NhanConLai({ n }: { n: number | null }) {
  return n === null ? <>—</> : <Nhan mau={mauConLai(n)}>{chuConLai(n)}</Nhan>;
}

/** Xóa mềm: việc nhắc đang mở của bản ghi cũng đóng. Xóa xong về danh sách. */
export function NutXoa({
  ten,
  cau,
  ve,
  xoa,
}: {
  ten: string;
  cau: string;
  ve: string;
  xoa: () => Promise<unknown>;
}) {
  return (
    <NutHop nut="Xóa" ten={ten} nguyHiem>
      {() => <FormXoa cau={cau} ve={ve} xoa={xoa} />}
    </NutHop>
  );
}

function FormXoa({ cau, ve, xoa }: { cau: string; ve: string; xoa: () => Promise<unknown> }) {
  const router = useRouter();
  // Giữ hàm xóa (và version) lúc mở hộp thoại: người khác sửa trong lúc này thì API trả 409.
  const [viec] = useState(() => xoa);
  const m = useGhi(
    () => viec(),
    () => router.push(ve),
  );
  return (
    <Form nut="Xóa" dangGui={m.isPending} loi={m.error} onGui={() => m.mutate()}>
      <p className="rong">{cau}</p>
    </Form>
  );
}
