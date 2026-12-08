'use client';

import { useState } from 'react';
import { Form, OChon, TaiThem } from '../../components/ui';
import { api, lay } from '../../lib/api';
import { useDanhSach, useGhi, useQuyen } from '../../lib/hooks';
import type { S } from '../../lib/kieu';
import { hauQuaGan, kiemGan, thanhBodyGan } from './gan';

/** Danh sách đơn của khách, tải thêm theo cursor (không cắt âm thầm ở 100). */
function ChonDon({
  khach,
  giaTri,
  doi,
}: {
  khach: string;
  giaTri: string;
  doi: (id: string) => void;
}) {
  const ds = useDanhSach(['orders', 'cho-gan', khach], (cursor) =>
    lay(api.GET('/v1/orders', { params: { query: { khach_hang_id: khach, limit: 100, cursor } } })),
  );
  return (
    <>
      <OChon
        ten="Đơn hàng"
        trong="— Không gắn —"
        luaChon={ds.rows.map((d) => ({
          ma: d.id,
          nhan: `${d.code}${d.ten_khach_hang ? ` · ${d.ten_khach_hang}` : ''}`,
        }))}
        value={giaTri}
        onChange={(e) => doi(e.target.value)}
        goiY={ds.error ? ds.error.message : `Đã tải ${ds.rows.length} đơn.`}
      />
      <TaiThem q={ds} />
    </>
  );
}

function ChonDuAn({
  khach,
  giaTri,
  doi,
}: {
  khach: string;
  giaTri: string;
  doi: (id: string) => void;
}) {
  const ds = useDanhSach(['projects', 'cho-gan', khach], (cursor) =>
    lay(
      api.GET('/v1/projects', { params: { query: { khach_hang_id: khach, limit: 100, cursor } } }),
    ),
  );
  return (
    <>
      <OChon
        ten="Dự án"
        trong="— Không gắn —"
        luaChon={ds.rows.map((d) => ({
          ma: d.id,
          nhan: `${d.code}${d.ten_da ? ` · ${d.ten_da}` : ''}`,
        }))}
        value={giaTri}
        onChange={(e) => doi(e.target.value)}
        goiY={ds.error ? ds.error.message : `Đã tải ${ds.rows.length} dự án.`}
      />
      <TaiThem q={ds} />
    </>
  );
}

/** Chọn trong đơn, dự án của chính khách của cơ hội (cần DH_XEM, DA_XEM để thấy danh sách). */
export function FormGanCoHoi({ c, xong }: { c: S['Lead']; xong: () => void }) {
  const coQuyen = useQuyen();
  const [v, setV] = useState({ don: '', duAn: '' });
  const [loiWeb, setLoiWeb] = useState<Error | null>(null);
  const khach = c.khach_hang_id ?? undefined;
  const m = useGhi(
    (body: S['LeadLink'], khoa) =>
      lay(
        api.POST('/v1/leads/{id}:link', {
          params: { path: { id: c.id }, header: { 'Idempotency-Key': khoa } },
          body,
        }),
      ),
    xong,
  );
  return (
    <Form
      nut="Gắn vào cơ hội"
      dangGui={m.isPending}
      loi={loiWeb ?? m.error}
      onGui={() => {
        const l = kiemGan(v);
        setLoiWeb(l ? new Error(l) : null);
        if (!l) m.mutate(thanhBodyGan(v));
      }}
    >
      <p className="rong bao loi" role="note">
        {hauQuaGan(c.giai_doan)}
      </p>
      {khach ? null : (
        <p className="rong mo">Cơ hội chưa có khách: tạo hồ sơ khách trước khi gắn đơn, dự án.</p>
      )}
      {khach && coQuyen('DH_XEM') ? (
        <ChonDon khach={khach} giaTri={v.don} doi={(id) => setV((x) => ({ ...x, don: id }))} />
      ) : null}
      {khach && coQuyen('DA_XEM') ? (
        <ChonDuAn khach={khach} giaTri={v.duAn} doi={(id) => setV((x) => ({ ...x, duAn: id }))} />
      ) : null}
    </Form>
  );
}
