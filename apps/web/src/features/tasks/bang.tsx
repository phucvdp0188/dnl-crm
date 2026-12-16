import Link from 'next/link';
import { Bang, Nhan, TrangThai } from '../../components/ui';
import { ngay, nhan } from '../../lib/dinh-dang';
import type { S } from '../../lib/kieu';

export function BangViec({ rows }: { rows: S['TaskListItem'][] }) {
  return (
    <Bang
      moTa="Danh sách công việc"
      rows={rows}
      rong="Không có công việc."
      cot={[
        { ten: 'Việc', o: (r) => <Link href={`/tasks/${r.id}`}>{r.tieu_de ?? r.code}</Link> },
        { ten: 'Khách', o: (r) => r.ten_khach_hang ?? '—' },
        { ten: 'Người làm', o: (r) => r.ten_nguoi_thuc_hien ?? '—' },
        {
          ten: 'Hạn',
          o: (r) => (r.qua_han ? <Nhan mau="xau">{ngay(r.han_xu_ly)}</Nhan> : ngay(r.han_xu_ly)),
        },
        {
          ten: 'Đầu mục',
          o: (r) => (r.checklist_tong ? `${r.checklist_xong}/${r.checklist_tong}` : '—'),
        },
        {
          ten: 'Trạng thái',
          o: (r) => <TrangThai ma={r.trang_thai} nhan={nhan('TT_CV', r.trang_thai)} />,
        },
      ]}
    />
  );
}
