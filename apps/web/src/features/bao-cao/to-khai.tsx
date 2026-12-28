'use client';

/** Phiếu báo cáo thuế: đọc XML đã tải lên phiếu (hoặc nhập tay) rồi ghi Nợ thuế cho khách của phiếu. */
import { useQuery } from '@tanstack/react-query';
import { The } from '../../components/ui';
import { api, lay } from '../../lib/api';
import { useMe, useQuyen } from '../../lib/hooks';
import type { S } from '../../lib/kieu';
import { laPhieuThue } from '../ho-so/nhap-lieu';
import { NutToKhai } from '../ho-so/to-khai';
import { mangRieng } from '../viec-dinh-ky/quy-tac';

export function TheToKhai({ d }: { d: S['ReportDetail'] }) {
  const sua = useQuyen()('HS_SUA');
  const mang = mangRieng(useMe());
  const duoc = sua && mang !== 'phap_ly' && !!d.khach_hang_id;
  const q = useQuery({
    queryKey: ['files', 'bao_cao', d.id],
    enabled: duoc,
    queryFn: () =>
      lay(api.GET('/v1/files', { params: { query: { loai: 'bao_cao', doi_tuong_id: d.id } } })),
  });
  const xml = (q.data?.rows ?? []).filter(
    (f) => f.trang_thai === 'san_sang' && /\.xml$/i.test(f.ten_file),
  );
  if (!duoc || (!xml.length && !laPhieuThue(d.loai_bc))) return null;
  const taiFile = () =>
    Promise.all(
      xml.map(async (f) => {
        const { url } = await lay(
          api.GET('/v1/files/{id}/download-url', { params: { path: { id: f.id } } }),
        );
        const res = await fetch(url, { credentials: 'omit' });
        if (!res.ok) throw new Error(`Không tải được ${f.ten_file} (lỗi ${res.status}).`);
        return { ten: f.ten_file, noiDung: await res.text() };
      }),
    );
  return (
    <The ten="Số thuế phải nộp từ tờ khai">
      <p className="mo">
        {xml.length ? `${xml.length} file XML đã tải lên.` : 'Chưa có file XML: có thể nhập tay.'}
      </p>
      <NutToKhai
        nut={xml.length ? 'Đọc tờ khai & ghi Nợ thuế' : 'Nhập tay số phải nộp'}
        khach={{ id: d.khach_hang_id!, ten: d.ten_khach ?? d.ma_khach ?? '' }}
        maBaoCao={d.code}
        kyPhieu={d.ky}
        taiFile={xml.length ? taiFile : undefined}
      />
    </The>
  );
}
