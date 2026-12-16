'use client';

/** Theo dõi nhập liệu phần mềm kế toán (menu 04): Tháng, Năm, Nhân viên, Phần mềm & phân quyền. */
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { TieuDe } from '../../components/ui';
import { useMe } from '../../lib/hooks';
import { mangRieng } from '../viec-dinh-ky/quy-tac';
import { TabNam } from './nam';
import { TabNhanVien } from './nhan-vien';
import { TabPhanMem } from './phan-mem';
import { docTab, TAB_PMKT, type TabPmkt } from './quy-tac';
import { TabThang } from './thang';

const NOI_DUNG: Record<TabPmkt, () => React.ReactNode> = {
  thang: () => <TabThang />,
  nam: () => <TabNam />,
  'nhan-vien': () => <TabNhanVien />,
  'phan-mem': () => <TabPhanMem />,
};

export function TrangPmkt() {
  const sp = useSearchParams();
  const tab = docTab(sp.get('tab'));
  const ky = sp.get('ky');
  // API trả danh sách trống cho mảng Pháp lý; nói rõ thay vì để trông như không có khách.
  if (mangRieng(useMe()) === 'phap_ly') {
    return (
      <>
        <TieuDe ten="Nhập liệu PMKT" />
        <p className="mo">Theo dõi nhập liệu và khóa sổ thuộc mảng Kế toán.</p>
      </>
    );
  }
  return (
    <>
      <TieuDe ten="Nhập liệu PMKT" phu="Nhập liệu, khóa sổ, phần mềm kế toán của khách." />
      <nav className="tab" aria-label="Các tab nhập liệu">
        {TAB_PMKT.map((t) => (
          <Link
            key={t.ma}
            href={`/accounting-entry?tab=${t.ma}${ky ? `&ky=${ky}` : ''}`}
            aria-current={tab === t.ma ? 'page' : undefined}
          >
            {t.nhan}
          </Link>
        ))}
      </nav>
      {NOI_DUNG[tab]()}
    </>
  );
}
