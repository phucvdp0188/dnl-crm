import { ChiTietNguoiDung } from '../../../../features/users';

export default async function Trang({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <ChiTietNguoiDung key={id} id={id} />;
}
