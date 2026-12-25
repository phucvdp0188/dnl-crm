import { ChiTietBaoCaoNv } from '../../../../features/bao-cao-nv/chi-tiet';

export default async function Trang({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <ChiTietBaoCaoNv key={id} id={id} />;
}
