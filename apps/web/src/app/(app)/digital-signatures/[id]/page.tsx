import { ChiTietCks } from '../../../../features/gia-han-dich-vu/chu-ky-so';

export default async function Trang({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <ChiTietCks key={id} id={id} />;
}
