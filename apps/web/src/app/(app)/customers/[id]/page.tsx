import { ChiTietKhach } from '../../../../features/customers';

export default async function Trang({ params }: { params: Promise<{ id: string }> }) {
  return <ChiTietKhach id={(await params).id} />;
}
