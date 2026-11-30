import { ChiTietLienHe } from '../../../../features/contacts';

export default async function Trang({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <ChiTietLienHe key={id} id={id} />;
}
