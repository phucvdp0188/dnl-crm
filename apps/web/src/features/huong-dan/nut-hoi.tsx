'use client';

/** Nút `?` trên thanh đầu: mở bài của màn đang xem. */
import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState } from 'react';
import { HopThoai, Tai } from '../../components/ui';
import { api, lay } from '../../lib/api';
import { NoiDungBai } from './noi-dung';
import { maBaiCuaTrang } from './quy-tac';

export const KHOA_HUONG_DAN = ['help'];
export const taiHuongDan = () => lay(api.GET('/v1/help'));

export function NutHoi({ nhom }: { nhom: Readonly<Record<string, readonly string[]>> }) {
  const duong = usePathname();
  const [mo, setMo] = useState(false);
  const q = useQuery({ queryKey: KHOA_HUONG_DAN, queryFn: taiHuongDan, enabled: mo });
  const dong = () => setMo(false);
  // Bài đang ẩn: Admin vẫn thấy ở trang Hướng dẫn nhưng nút `?` coi như chưa có, như mọi người.
  const bai = maBaiCuaTrang(duong, nhom)
    .map((ma) => q.data?.muc.find((m) => m.ma === ma && !m.an))
    .find(Boolean);
  return (
    <>
      <button
        type="button"
        aria-label="Hướng dẫn màn này"
        title="Hướng dẫn"
        onClick={() => setMo(true)}
      >
        ?
      </button>
      <HopThoai ten={bai?.tieu_de ?? 'Hướng dẫn'} mo={mo} dong={dong}>
        <Tai q={q}>
          {() =>
            bai ? (
              <NoiDungBai noiDung={bai.noi_dung} />
            ) : (
              <p className="mo">Chưa có hướng dẫn cho màn này.</p>
            )
          }
        </Tai>
        <p>
          <Link href="/help" onClick={dong}>
            Xem tất cả bài hướng dẫn
          </Link>
        </p>
      </HopThoai>
    </>
  );
}
