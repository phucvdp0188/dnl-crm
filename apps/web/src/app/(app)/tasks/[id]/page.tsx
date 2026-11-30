import { ChiTietViec } from '../../../../features/tasks';

export default async function Trang({ params }: { params: Promise<{ id: string }> }) {
  return <ChiTietViec id={(await params).id} />;
}
