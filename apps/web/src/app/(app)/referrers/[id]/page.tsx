import { ChiTietNguoiGt } from '../../../../features/doi-tac/nguoi-gioi-thieu';

export default async function Trang({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <ChiTietNguoiGt key={id} id={id} />;
}
