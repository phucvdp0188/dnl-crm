import { ChiTietViec } from '../../../../features/tasks';

export default async function Trang({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <ChiTietViec key={id} id={id} />;
}
