import { ChiTietDuAn } from '../../../../features/projects';

export default async function Trang({ params }: { params: Promise<{ id: string }> }) {
  return <ChiTietDuAn id={(await params).id} />;
}
