import { ChiTietDon } from '../../../../features/orders';

export default async function Trang({ params }: { params: Promise<{ id: string }> }) {
  return <ChiTietDon id={(await params).id} />;
}
