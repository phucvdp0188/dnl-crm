import type { Metadata } from 'next';
import { BaoCaoCongKhai } from '../../../features/public-report';

// Link chứa token: không cho lập chỉ mục, không gửi địa chỉ này đi qua Referer.
export const metadata: Metadata = {
  title: 'Duyệt báo cáo',
  robots: { index: false, follow: false },
  referrer: 'no-referrer',
};

export default async function Trang({ params }: { params: Promise<{ token: string }> }) {
  return <BaoCaoCongKhai token={(await params).token} />;
}
