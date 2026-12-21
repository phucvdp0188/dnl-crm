'use client';

/** Hồ sơ & dữ liệu (menu 22): chứng từ, hóa đơn tháng, nợ thuế, nợ BHXH và KPCĐ, gói hóa đơn điện tử, cơ quan quản lý. */
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { The, TieuDe } from '../../components/ui';
import { useMe } from '../../lib/hooks';
import { mangRieng } from '../viec-dinh-ky/quy-tac';
import { TabCoQuan } from './co-quan';
import { TabGoiHddt } from './goi-hddt';
import { TabHoaDon } from './hoa-don';
import { TabNoBaoHiem } from './no-bao-hiem';
import { TabNoThue } from './no-thue';
import { docTab, TAB_HO_SO, type TabHoSo } from './quy-tac';

const NOI_DUNG: Record<TabHoSo, () => React.ReactNode> = {
  'chung-tu': () => <TabChungTu />,
  'hoa-don': () => <TabHoaDon />,
  'no-thue': () => <TabNoThue />,
  'bao-hiem': () => <TabNoBaoHiem />,
  'goi-hddt': () => <TabGoiHddt />,
  'co-quan': () => <TabCoQuan />,
};

export function TrangHoSo() {
  const tab = docTab(useSearchParams().get('tab'));
  // API chặn mảng Pháp lý (nợ thuế, BHXH: 403; hóa đơn tháng theo hệ cũ): nói rõ thay vì hiện màn lỗi.
  if (mangRieng(useMe()) === 'phap_ly') {
    return (
      <>
        <TieuDe ten="Hồ sơ & dữ liệu" />
        <p className="mo">Hồ sơ nợ thuế, bảo hiểm và hóa đơn tháng thuộc mảng Kế toán.</p>
      </>
    );
  }
  return (
    <>
      <TieuDe
        ten="Hồ sơ & dữ liệu"
        phu="Nợ thuế, nợ BHXH, KPCĐ, gói hóa đơn điện tử, hóa đơn tháng và cơ quan quản lý của khách."
      />
      <nav className="tab" aria-label="Các tab hồ sơ và dữ liệu">
        {TAB_HO_SO.map((t) => (
          <Link
            key={t.ma}
            href={`/records?tab=${t.ma}`}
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

/** Chứng từ cần lấy và chữ ký số đã có màn riêng; tab này dẫn tới đó. */
function TabChungTu() {
  return (
    <The ten="Chứng từ và chữ ký số">
      <ul className="khong-cham">
        <li>
          <Link href="/document-receipts">Chứng từ cần lấy</Link> — tìm, lọc theo bốn trạng thái,
          nhận chứng từ.
        </li>
        <li>
          <Link href="/digital-signatures">Chữ ký số</Link> — khách, nhà cung cấp, số serial, hiệu
          lực, người giữ token.
        </li>
      </ul>
      <p className="mo">
        Nhập và xuất chứng từ chưa có: API chưa có điểm nhập hàng loạt cho chứng từ.
      </p>
    </The>
  );
}
