'use client';

/** Quy trình duyệt báo cáo theo loại và tình trạng phát sinh. */
import { useQuery } from '@tanstack/react-query';
import { useId, useState } from 'react';
import {
  Bang,
  Form,
  NutHop,
  O,
  OChon,
  OVan,
  Tai,
  The,
  TieuDe,
  XungDotPhienBan,
} from '../../components/ui';
import { api, khop, lay } from '../../lib/api';
import { luaChon, nhan } from '../../lib/dinh-dang';
import { useGhi, useQuyen } from '../../lib/hooks';
import type { S } from '../../lib/kieu';
import { thayDoi } from '../../lib/thay-doi';
import { OTick } from '../viec-dinh-ky/chung';
import { TabCaiDat } from './chung';
import { BUOC_DUYET, bodyQuyTrinh, doiCo, tenCacBuoc, tuQuyTrinh } from './quy-tac';

type Ds = S['ApprovalWorkflowList'];

function FormQuyTrinh({ r, ds, xong }: { r?: S['ApprovalWorkflow']; ds: Ds; xong: () => void }) {
  const [goc] = useState(() => tuQuyTrinh(ds.mac_dinh, r));
  const [v, setV] = useState(goc);
  const [version, setVersion] = useState(r?.version ?? 0);
  const goiY = useId();
  const m = useGhi((body: S['ApprovalWorkflowUpdate'], khoa) => {
    if (r) {
      return lay(
        api.PATCH('/v1/approval-workflows/{id}', {
          params: { path: { id: r.id }, header: { 'If-Match': khop(version) } },
          body,
        }),
      );
    }
    return lay(
      api.POST('/v1/approval-workflows', {
        params: { header: { 'Idempotency-Key': khoa } },
        body: body as S['ApprovalWorkflowCreate'],
      }),
    );
  }, xong);
  return (
    <Form
      nut="Lưu"
      dangGui={m.isPending}
      loi={m.error}
      phu={
        r ? (
          <XungDotPhienBan
            loi={m.error}
            moi={r.version}
            dangDung={version}
            dung={() => {
              setVersion(r.version);
              m.reset();
            }}
          />
        ) : null
      }
      onGui={() => {
        const body = r ? thayDoi(bodyQuyTrinh(v), bodyQuyTrinh(goc)) : bodyQuyTrinh(v);
        if (!Object.keys(body).length) return xong();
        m.mutate(body);
      }}
    >
      <O
        ten="Loại báo cáo"
        required
        maxLength={200}
        list={goiY}
        value={v.loai_bc}
        onChange={(e) => setV((x) => ({ ...x, loai_bc: e.target.value }))}
      />
      <datalist id={goiY}>
        {ds.loai_bc.map((l) => (
          <option key={l} value={l} />
        ))}
      </datalist>
      <OChon
        ten="Kỳ"
        trong="—"
        luaChon={luaChon('KY_BC')}
        value={v.ky}
        onChange={(e) => setV((x) => ({ ...x, ky: e.target.value as typeof x.ky }))}
      />
      <OChon
        ten="Tình trạng phát sinh"
        luaChon={luaChon('TINH_TRANG_PS_CH')}
        value={v.tinh_trang_ps}
        onChange={(e) =>
          setV((x) => ({ ...x, tinh_trang_ps: e.target.value as typeof x.tinh_trang_ps }))
        }
      />
      <fieldset className="rong">
        <legend>Các bước</legend>
        {BUOC_DUYET.map(([k, ten]) => (
          <OTick
            key={k}
            ten={ten}
            chon={v[k]}
            disabled={k === 'duyet_tn' || (k === 'cho_chap_nhan' && !v.nop_cq)}
            doi={(c) => setV((x) => doiCo(x, k, c))}
          />
        ))}
      </fieldset>
      <OVan
        ten="Ghi chú"
        maxLength={1000}
        value={v.ghi_chu}
        onChange={(e) => setV((x) => ({ ...x, ghi_chu: e.target.value }))}
      />
    </Form>
  );
}

const tenDong = (r: S['ApprovalWorkflow']) =>
  `${r.loai_bc} (${nhan('TINH_TRANG_PS_CH', r.tinh_trang_ps)})`;

function ThaoTac({ r, ds }: { r: S['ApprovalWorkflow']; ds: Ds }) {
  const xoa = useGhi(() =>
    lay(
      api.DELETE('/v1/approval-workflows/{id}', {
        params: { path: { id: r.id }, header: { 'If-Match': khop(r.version) } },
      }),
    ),
  );
  return (
    <div className="nhom-nut">
      <NutHop nut="Sửa" ten={`Sửa quy trình ${tenDong(r)}`}>
        {(dong) => <FormQuyTrinh r={r} ds={ds} xong={dong} />}
      </NutHop>
      <NutHop nut="Xóa" ten={`Xóa quy trình ${tenDong(r)}`} nguyHiem>
        {(dong) => (
          <Form
            nut="Xóa quy trình"
            dangGui={xoa.isPending}
            loi={xoa.error}
            onGui={() => xoa.mutate(undefined, { onSuccess: dong })}
          >
            <p className="rong">
              Sau khi xóa, loại này dùng dòng khác khớp hoặc quy trình mặc định.
            </p>
          </Form>
        )}
      </NutHop>
    </div>
  );
}

export function TrangQuyTrinh() {
  const sua = useQuyen()('CAIDAT');
  const q = useQuery({
    queryKey: ['approval-workflows'],
    queryFn: () => lay(api.GET('/v1/approval-workflows')),
  });
  return (
    <>
      <TieuDe ten="Quy trình duyệt" phu="Các bước báo cáo phải đi qua, theo loại báo cáo.">
        {sua && q.data ? (
          <NutHop nut="Thêm quy trình" chinh>
            {(dong) => <FormQuyTrinh ds={q.data} xong={dong} />}
          </NutHop>
        ) : null}
      </TieuDe>
      <TabCaiDat />
      <Tai q={q}>
        {(d) => (
          <The>
            <p className="mo">
              Loại chưa cấu hình đi theo quy trình mặc định: {tenCacBuoc(d.mac_dinh).join(' → ')}.
            </p>
            <Bang
              moTa="Quy trình duyệt theo loại báo cáo"
              rows={d.rows}
              rong="Chưa cấu hình loại nào."
              cot={[
                { ten: 'Loại báo cáo', o: (r) => <b>{r.loai_bc}</b> },
                { ten: 'Kỳ', o: (r) => nhan('KY_BC', r.ky) },
                { ten: 'Phát sinh', o: (r) => nhan('TINH_TRANG_PS_CH', r.tinh_trang_ps) },
                { ten: 'Các bước', o: (r) => tenCacBuoc(r).join(' · ') },
                { ten: 'Ghi chú', o: (r) => r.ghi_chu ?? '—' },
                ...(sua
                  ? [
                      {
                        ten: 'Thao tác',
                        o: (r: S['ApprovalWorkflow']) => <ThaoTac r={r} ds={d} />,
                      },
                    ]
                  : []),
              ]}
            />
          </The>
        )}
      </Tai>
    </>
  );
}
