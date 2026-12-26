import { ChiTietKhaoSat } from '../../../../features/khao-sat/chi-tiet';

export default async function Trang({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <ChiTietKhaoSat key={id} id={id} />;
}
