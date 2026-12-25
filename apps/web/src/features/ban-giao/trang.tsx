'use client';

/** Menu "Bàn giao": hai tab theo quyền. */
import Link from 'next/link';
import { TieuDe } from '../../components/ui';
import { useQuyen } from '../../lib/hooks';
import { KhongCoQuyen } from '../bang-viec/chung';
import { BanGiaoHoSo } from './ho-so';
import { BanGiaoNhanVien } from './nhan-vien';

export function TrangBanGiao({ tab }: { tab?: string }) {
  const coQuyen = useQuyen();
  const cac = [
    ...(coQuyen('BG_NV') ? [{ ma: 'nhan-vien', ten: 'Nhân viên nghỉ việc' }] : []),
    ...(coQuyen('BG_KH') ? [{ ma: 'ho-so', ten: 'Hồ sơ cho khách hàng' }] : []),
  ];
  const chon = cac.some((c) => c.ma === tab) ? tab : cac[0]?.ma;
  return (
    <>
      <TieuDe ten="Bàn giao" phu="Bàn giao công việc khi nhân viên nghỉ và hồ sơ cho khách." />
      {cac.length ? (
        <nav className="tab" aria-label="Loại bàn giao">
          {cac.map((c) => (
            <Link
              key={c.ma}
              href={`/handovers?tab=${c.ma}`}
              aria-current={c.ma === chon ? 'page' : undefined}
            >
              {c.ten}
            </Link>
          ))}
        </nav>
      ) : (
        <KhongCoQuyen viec="lập biên bản bàn giao" />
      )}
      {chon === 'nhan-vien' ? <BanGiaoNhanVien /> : null}
      {chon === 'ho-so' ? <BanGiaoHoSo /> : null}
    </>
  );
}
