import { ChiTietBaoGia } from '../../../../features/quotes/chi-tiet';

export default async function Trang({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <ChiTietBaoGia key={id} id={id} />;
}
