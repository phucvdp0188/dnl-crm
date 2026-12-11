import { ChiTietBaoCao } from '../../../../features/bao-cao/chi-tiet';

export default async function Trang({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <ChiTietBaoCao key={id} id={id} />;
}
