import type { Metadata } from 'next';
import { KhaoSatCongKhai } from '../../../features/public-survey';

// Link chứa token: không cho lập chỉ mục, không gửi địa chỉ này đi qua Referer.
export const metadata: Metadata = {
  title: 'Đánh giá dịch vụ',
  robots: { index: false, follow: false },
  referrer: 'no-referrer',
};

export default async function Trang({ params }: { params: Promise<{ token: string }> }) {
  return <KhaoSatCongKhai token={(await params).token} />;
}
