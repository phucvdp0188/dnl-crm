'use client';

import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { ChonKhach } from '../../components/chon';
import { Bang, Form, LoiHop, NutHop, O, OVan, The } from '../../components/ui';
import { api, khop, lay } from '../../lib/api';
import { hoacNull } from '../../lib/dinh-dang';
import { useGhi, useQuyen } from '../../lib/hooks';
import type { S } from '../../lib/kieu';
import { thayDoi } from '../../lib/thay-doi';

type Dong = S['CustomerAgency'];

/** Cơ quan quản lý (thuế, BHXH…) và tài khoản nộp tiền của một khách; cú pháp nộp tiền do máy chủ dựng. */
export function TabCoQuan() {
  const coQuyen = useQuyen();
  const sua = coQuyen('HS_SUA') || coQuyen('KH_SUA');
  const [khach, setKhach] = useState('');
  const q = useQuery({
    queryKey: ['customer-agencies', khach],
    enabled: !!khach,
    queryFn: () => lay(api.GET('/v1/customers/{id}/agencies', { params: { path: { id: khach } } })),
  });
  return (
    <The ten="Cơ quan quản lý của khách">
      <ChonKhach giaTri={khach} doi={setKhach} />
      {!khach ? (
        <p className="mo">Chọn một khách để xem cơ quan quản lý và tài khoản nộp tiền.</p>
      ) : null}
      <LoiHop loi={q.error} />
      {khach && sua ? (
        <div className="nhom-nut">
          <NutHop nut="Thêm cơ quan" ten="Thêm cơ quan quản lý" chinh>
            {(dong) => <FormCoQuan khachId={khach} xong={dong} />}
          </NutHop>
        </div>
      ) : null}
      {khach && q.isPending ? <p role="status">Đang tải…</p> : null}
      {q.data ? (
        <Bang
          moTa="Cơ quan quản lý"
          rows={q.data.rows}
          rong="Khách này chưa có cơ quan quản lý nào."
          cot={[
            { ten: 'Loại', o: (r) => r.loai ?? '—' },
            {
              ten: 'Cơ quan',
              o: (r) => (
                <>
                  {r.ten_co_quan ?? '—'}
                  <div className="mo">
                    Mã {r.ma_co_quan ?? '—'} · Đơn vị {r.ma_don_vi ?? '—'}
                  </div>
                </>
              ),
            },
            {
              ten: 'Liên hệ',
              o: (r) => [r.can_bo, r.sdt, r.email].filter(Boolean).join(' · ') || '—',
            },
            {
              ten: 'Tài khoản nộp tiền',
              o: (r) =>
                r.tai_khoan.length ? (
                  <ul className="khong-cham">
                    {r.tai_khoan.map((t) => (
                      <li key={t.so}>
                        {t.so}
                        {t.nh ? ` · ${t.nh}` : ''}
                        {t.ten ? ` · ${t.ten}` : ''}
                      </li>
                    ))}
                  </ul>
                ) : (
                  '—'
                ),
            },
            { ten: 'Cú pháp nộp tiền', o: (r) => r.cu_phap_nop ?? r.cu_phap_xem ?? '—' },
            ...(sua
              ? [
                  {
                    ten: 'Thao tác',
                    o: (r: Dong) => (
                      <span className="nhom-nut">
                        <NutHop nut="Sửa" ten="Sửa cơ quan quản lý">
                          {(dong) => <FormCoQuan khachId={khach} r={r} xong={dong} />}
                        </NutHop>
                        <NutHop nut="Xóa" ten="Xóa cơ quan quản lý" nguyHiem>
                          {(dong) => <FormXoa r={r} xong={dong} />}
                        </NutHop>
                      </span>
                    ),
                  },
                ]
              : []),
          ]}
        />
      ) : null}
    </The>
  );
}

function FormXoa({ r, xong }: { r: Dong; xong: () => void }) {
  const xoa = useGhi(
    () =>
      lay(
        api.DELETE('/v1/customer-agencies/{id}', {
          params: { path: { id: r.id }, header: { 'If-Match': khop(r.version) } },
        }),
      ),
    xong,
  );
  return (
    <Form nut="Xóa cơ quan" dangGui={xoa.isPending} loi={xoa.error} onGui={() => xoa.mutate()}>
      <p className="rong">
        Xóa “{r.ten_co_quan ?? r.loai ?? 'cơ quan này'}” cùng tài khoản nộp tiền khỏi hồ sơ khách?
      </p>
    </Form>
  );
}

interface V {
  loai: string;
  ten: string;
  ma: string;
  dv: string;
  cp: string;
  cb: string;
  sdt: string;
  email: string;
  dc: string;
  ghi: string;
  tk: string;
}
const goc = (r?: Dong): V => ({
  loai: r?.loai ?? '',
  ten: r?.ten_co_quan ?? '',
  ma: r?.ma_co_quan ?? '',
  dv: r?.ma_don_vi ?? '',
  cp: r?.cu_phap_nop ?? '',
  cb: r?.can_bo ?? '',
  sdt: r?.sdt ?? '',
  email: r?.email ?? '',
  dc: r?.dia_chi ?? '',
  ghi: r?.ghi_chu ?? '',
  tk: (r?.tai_khoan ?? []).map((t) => [t.so, t.nh ?? '', t.ten ?? ''].join(' | ')).join('\n'),
});

/** Mỗi dòng `số | ngân hàng | tên chủ tài khoản`; tối đa 10 tài khoản. */
const docTk = (s: string) =>
  s
    .split('\n')
    .map((d) => d.split('|').map((x) => x.trim()))
    .filter((p) => p[0])
    .map((p) => ({ so: p[0]!, ...(p[1] ? { nh: p[1] } : {}), ...(p[2] ? { ten: p[2] } : {}) }));

function FormCoQuan({ khachId, r, xong }: { khachId: string; r?: Dong; xong: () => void }) {
  const [g] = useState(() => goc(r));
  const [v, setV] = useState<V>(g);
  const dat = (k: keyof V) => (e: { target: { value: string } }) =>
    setV((x) => ({ ...x, [k]: e.target.value }));
  const tk = docTk(v.tk);
  const loi = tk.length > 10 ? 'Tối đa 10 tài khoản.' : !v.ten.trim() ? 'Nhập tên cơ quan.' : null;
  const body = (x: V) => ({
    loai: hoacNull(x.loai) ?? undefined,
    ten_co_quan: hoacNull(x.ten),
    ma_co_quan: hoacNull(x.ma),
    ma_don_vi: hoacNull(x.dv),
    cu_phap_nop: hoacNull(x.cp),
    tai_khoan: docTk(x.tk),
    can_bo: hoacNull(x.cb),
    sdt: hoacNull(x.sdt),
    email: hoacNull(x.email),
    dia_chi: hoacNull(x.dc),
    ghi_chu: hoacNull(x.ghi),
  });
  const m = useGhi(
    (_: void, khoa) =>
      r
        ? lay(
            api.PATCH('/v1/customer-agencies/{id}', {
              params: { path: { id: r.id }, header: { 'If-Match': khop(r.version) } },
              body: thayDoi(body(v), body(g)),
            }),
          )
        : lay(
            api.POST('/v1/customers/{id}/agencies', {
              params: { path: { id: khachId }, header: { 'Idempotency-Key': khoa } },
              body: body(v),
            }),
          ),
    xong,
  );
  return (
    <Form nut="Lưu" dangGui={m.isPending} voHieu={!!loi} loi={m.error} onGui={() => m.mutate()}>
      <O ten="Loại (thuế, BHXH…)" value={v.loai} onChange={dat('loai')} />
      <O ten="Tên cơ quan" required value={v.ten} onChange={dat('ten')} />
      <O ten="Mã cơ quan" value={v.ma} onChange={dat('ma')} />
      <O ten="Mã đơn vị" value={v.dv} onChange={dat('dv')} />
      <O ten="Cú pháp nộp tiền" value={v.cp} onChange={dat('cp')} />
      <O ten="Cán bộ phụ trách" value={v.cb} onChange={dat('cb')} />
      <O ten="Điện thoại" value={v.sdt} onChange={dat('sdt')} />
      <O ten="Email" value={v.email} onChange={dat('email')} />
      <O ten="Địa chỉ" value={v.dc} onChange={dat('dc')} />
      <OVan
        ten="Tài khoản nộp tiền"
        value={v.tk}
        onChange={dat('tk')}
        goiY="Mỗi dòng: số tài khoản | ngân hàng | tên chủ tài khoản."
      />
      <OVan ten="Ghi chú" value={v.ghi} onChange={dat('ghi')} />
      {loi ? (
        <p className="rong" role="alert">
          {loi}
        </p>
      ) : null}
    </Form>
  );
}
