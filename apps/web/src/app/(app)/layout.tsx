import type { ReactNode } from 'react';
import { Khung } from '../../components/khung';

export default function KhungDaDangNhap({ children }: { children: ReactNode }) {
  return <Khung>{children}</Khung>;
}
