import { ChiTietHopDong } from '../../../../features/contracts';

export default async function Trang({ params }: { params: Promise<{ id: string }> }) {
  return <ChiTietHopDong id={(await params).id} />;
}
