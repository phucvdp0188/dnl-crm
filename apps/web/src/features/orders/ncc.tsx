'use client';

/** Dòng "NCC thu trực tiếp": NCC xác nhận khách đã trả thì hoa hồng mới tính là phải thu. */
import { useState } from 'react';
import { Form, NutHop, O } from '../../components/ui';
import { api, lay } from '../../lib/api';
import { homNay, ngay } from '../../lib/dinh-dang';
import { useGhi } from '../../lib/hooks';
import type { S } from '../../lib/kieu';

function FormXacNhan({
  donId,
  dongId,
  bo,
  xong,
}: {
  donId: string;
  dongId: string;
  /** Bỏ xác nhận đã ghi. */
  bo: boolean;
  xong: () => void;
}) {
  const [v, setV] = useState(homNay());
  const [loiWeb, setLoiWeb] = useState<Error | null>(null);
  const m = useGhi(
    (body: { ngay: string | null }, khoa) =>
      lay(
        api.POST('/v1/orders/{id}/lines/{lineId}:confirm-supplier-collected', {
          params: { path: { id: donId, lineId: dongId }, header: { 'Idempotency-Key': khoa } },
          body,
        }),
      ),
    xong,
  );
  return (
    <Form
      nut={bo ? 'Bỏ xác nhận' : 'Xác nhận'}
      dangGui={m.isPending}
      loi={loiWeb ?? m.error}
      onGui={() => {
        const l = bo ? null : !v ? 'Chọn ngày.' : v > homNay() ? 'Ngày ở tương lai.' : null;
        setLoiWeb(l ? new Error(l) : null);
        if (!l) m.mutate({ ngay: bo ? null : v });
      }}
    >
      {bo ? (
        <p className="rong">Bỏ ghi nhận khách đã trả cho nhà cung cấp ở dòng này?</p>
      ) : (
        <O
          ten="Ngày khách trả NCC"
          type="date"
          required
          max={homNay()}
          value={v}
          onChange={(e) => setV(e.target.value)}
        />
      )}
    </Form>
  );
}

export function NutNccDaThu({
  donId,
  dong,
  suaDuoc,
}: {
  donId: string;
  dong: S['OrderLine'];
  suaDuoc: boolean;
}) {
  const da = dong.ncc_da_thu;
  return (
    <>
      {da ? `Đã trả ${ngay(da)}` : 'Chưa xác nhận'}
      {suaDuoc ? (
        <div>
          <NutHop
            key={da ? 'bo' : 'xac-nhan'}
            nut={da ? 'Bỏ xác nhận' : 'Khách đã trả NCC'}
            ten={da ? 'Bỏ xác nhận khách đã trả NCC' : 'Khách đã trả nhà cung cấp'}
          >
            {(dong_) => <FormXacNhan donId={donId} dongId={dong.id} bo={!!da} xong={dong_} />}
          </NutHop>
        </div>
      ) : null}
    </>
  );
}
