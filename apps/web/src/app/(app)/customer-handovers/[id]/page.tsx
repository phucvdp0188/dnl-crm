import { ChiTietBanGiaoKh } from '../../../../features/ban-giao/ho-so-ct';

export default async function Trang({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <ChiTietBanGiaoKh key={id} id={id} />;
}
