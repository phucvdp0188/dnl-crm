import type { Metadata } from 'next';
import { DoiChieuCongKhai } from '../../../features/public-reconciliation';

// Link chứa token: không cho lập chỉ mục, không gửi địa chỉ này đi qua Referer.
export const metadata: Metadata = {
  title: 'Đối chiếu công nợ',
  robots: { index: false, follow: false },
  referrer: 'no-referrer',
};

export default async function Trang({ params }: { params: Promise<{ token: string }> }) {
  return <DoiChieuCongKhai token={(await params).token} />;
}
