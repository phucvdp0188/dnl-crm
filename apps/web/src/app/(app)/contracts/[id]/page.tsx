import { ChiTietHopDong } from '../../../../features/contracts';

export default async function Trang({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <ChiTietHopDong key={id} id={id} />;
}
