import { ChiTietLienHe } from '../../../../features/contacts';

export default async function Trang({ params }: { params: Promise<{ id: string }> }) {
  return <ChiTietLienHe id={(await params).id} />;
}
