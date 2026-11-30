import { ChiTietDon } from '../../../../features/orders';

export default async function Trang({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <ChiTietDon key={id} id={id} />;
}
