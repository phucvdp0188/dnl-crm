import { ChiTietDv } from '../../../../features/gia-han-dich-vu/dich-vu';

export default async function Trang({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <ChiTietDv key={id} id={id} />;
}
