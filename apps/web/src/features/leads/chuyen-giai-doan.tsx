'use client';

import type { GiaiDoan } from '@dnl/domain';
import { useState } from 'react';
import { Form, HopThoai, LoiHop, OVan } from '../../components/ui';
import { api, lay } from '../../lib/api';
import { useGhi } from '../../lib/hooks';
import type { S } from '../../lib/kieu';

/** `:move-stage` cho kéo thả và ô chọn; chuyển sang Thua thì hỏi lý do trước. */
export function useChuyenGiaiDoan() {
  const [hoiThua, setHoiThua] = useState<string | null>(null);
  const [lyDo, setLyDo] = useState('');
  const m = useGhi(
    (v: { id: string; body: S['MoveStage'] }, khoa) =>
      lay(
        api.POST('/v1/leads/{id}:move-stage', {
          params: { path: { id: v.id }, header: { 'Idempotency-Key': khoa } },
          body: v.body,
        }),
      ),
    () => {
      setHoiThua(null);
      setLyDo('');
    },
  );

  return {
    dangGui: m.isPending,
    chuyen(id: string, giai_doan: GiaiDoan) {
      m.reset();
      if (giai_doan === 'thua') setHoiThua(id);
      else m.mutate({ id, body: { giai_doan } });
    },
    hop: (
      <>
        {hoiThua ? null : <LoiHop loi={m.error} />}
        <HopThoai ten="Lý do không thành công" mo={!!hoiThua} dong={() => setHoiThua(null)}>
          <Form
            nut="Chuyển sang Thua"
            dangGui={m.isPending}
            loi={m.error}
            onGui={() => m.mutate({ id: hoiThua!, body: { giai_doan: 'thua', ly_do: lyDo } })}
          >
            <OVan ten="Lý do" required value={lyDo} onChange={(e) => setLyDo(e.target.value)} />
          </Form>
        </HopThoai>
      </>
    ),
  };
}
