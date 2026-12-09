import { ChiTietCongNo } from '../../../../features/cong-no';

export default async function Trang({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <ChiTietCongNo key={id} id={id} />;
}
