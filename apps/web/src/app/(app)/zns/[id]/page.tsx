import { ChiTietZns } from '../../../../features/zns/chi-tiet';

export default async function Trang({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <ChiTietZns key={id} id={id} />;
}
