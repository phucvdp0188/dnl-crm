import type { Metadata } from 'next';
import { BaoGiaCongKhai } from '../../../features/public-quote';

// Link chứa token: không cho lập chỉ mục, không gửi địa chỉ này đi qua Referer.
export const metadata: Metadata = {
  title: 'Báo giá dịch vụ',
  robots: { index: false, follow: false },
  referrer: 'no-referrer',
};

export default async function Trang({ params }: { params: Promise<{ token: string }> }) {
  return <BaoGiaCongKhai token={(await params).token} />;
}
