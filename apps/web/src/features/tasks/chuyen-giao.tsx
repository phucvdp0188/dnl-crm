'use client';

import { useState } from 'react';
import { ChonNhanVien } from '../../components/chon';
import { Form, ThongBaoTot } from '../../components/ui';
import { api, lay } from '../../lib/api';
import { useGhi } from '../../lib/hooks';
import type { S } from '../../lib/kieu';

export function FormChuyenGiao() {
  const [tu, setTu] = useState('');
  const [den, setDen] = useState('');
  const [kemKhach, setKemKhach] = useState(false);
  const [chac, setChac] = useState(false);
  const [loiWeb, setLoiWeb] = useState<Error | null>(null);
  const m = useGhi((body: S['TaskTransfer'], khoa) =>
    lay(api.POST('/v1/tasks:transfer', { params: { header: { 'Idempotency-Key': khoa } }, body })),
  );
  if (m.data) {
    return (
      <ThongBaoTot>
        Đã chuyển {m.data.cong_viec} việc, {m.data.khach_hang} khách hàng, {m.data.bao_cao} phiếu
        báo cáo.
      </ThongBaoTot>
    );
  }
  return (
    <Form
      nut="Chuyển giao"
      dangGui={m.isPending}
      voHieu={!chac}
      loi={loiWeb ?? m.error}
      onGui={() => {
        const l =
          !tu || !den ? 'Chọn cả hai người.' : tu === den ? 'Hai người phải khác nhau.' : '';
        setLoiWeb(l ? new Error(l) : null);
        if (!l) m.mutate({ tu_nguoi_id: tu, den_nguoi_id: den, kem_khach: kemKhach });
      }}
    >
      <ChonNhanVien ten="Từ nhân viên" required trong="— Chọn —" giaTri={tu} doi={setTu} />
      <ChonNhanVien ten="Sang nhân viên" required trong="— Chọn —" giaTri={den} doi={setDen} />
      <label className="rong">
        <input type="checkbox" checked={kemKhach} onChange={(e) => setKemKhach(e.target.checked)} />
        Chuyển cả khách đang phụ trách và phiếu báo cáo còn nháp hoặc trả về
      </label>
      <label className="rong">
        <input type="checkbox" checked={chac} onChange={(e) => setChac(e.target.checked)} />
        Tôi đã kiểm tra: mọi việc chưa đóng sẽ đổi người thực hiện
      </label>
    </Form>
  );
}
