import { ChiTietKhach } from '../../../../features/customers';

export default async function Trang({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <ChiTietKhach key={id} id={id} />;
}
