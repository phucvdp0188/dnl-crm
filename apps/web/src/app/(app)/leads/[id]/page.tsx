import { ChiTietCoHoi } from '../../../../features/leads/chi-tiet';

export default async function Trang({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <ChiTietCoHoi key={id} id={id} />;
}
