import { ChiTietCoHoi } from '../../../../features/leads/chi-tiet';

export default async function Trang({ params }: { params: Promise<{ id: string }> }) {
  return <ChiTietCoHoi id={(await params).id} />;
}
