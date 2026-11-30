import { ChiTietBaoGia } from '../../../../features/quotes/chi-tiet';

export default async function Trang({ params }: { params: Promise<{ id: string }> }) {
  return <ChiTietBaoGia id={(await params).id} />;
}
