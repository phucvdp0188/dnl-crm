'use client';

/** Danh sách ngày nghỉ: mọi nhân viên xem, người có `CAIDAT` thêm sửa xóa. */
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import {
  Bang,
  Form,
  Nhan,
  NutHop,
  O,
  OChon,
  Tai,
  The,
  TieuDe,
  XungDotPhienBan,
} from '../../components/ui';
import { api, khop, lay } from '../../lib/api';
import { homNay, hoacNull, ngay } from '../../lib/dinh-dang';
import { useGhi, useQuyen } from '../../lib/hooks';
import type { S } from '../../lib/kieu';
import { thayDoi } from '../../lib/thay-doi';
import { TabCaiDat } from './chung';

function FormNgayLe({ r, xong }: { r?: S['Holiday']; xong: () => void }) {
  const [goc] = useState(() => ({ ngay: r?.ngay ?? '', mo_ta: r?.mo_ta ?? '' }));
  const [v, setV] = useState(goc);
  const [version, setVersion] = useState(r?.version ?? 0);
  const m = useGhi((body: S['HolidayUpdate'], khoa) => {
    if (r) {
      return lay(
        api.PATCH('/v1/holidays/{id}', {
          params: { path: { id: r.id }, header: { 'If-Match': khop(version) } },
          body,
        }),
      );
    }
    return lay(
      api.POST('/v1/holidays', {
        params: { header: { 'Idempotency-Key': khoa } },
        body: body as S['HolidayCreate'],
      }),
    );
  }, xong);
  const body = (x: typeof v) => ({ ngay: x.ngay, mo_ta: hoacNull(x.mo_ta) });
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
        const gui = r ? thayDoi(body(v), body(goc)) : body(v);
        if (!Object.keys(gui).length) return xong();
        m.mutate(gui);
      }}
    >
      {r && !r.ngay ? (
        <p className="rong">
          Giá trị cũ “{r.gia_tri}” không đọc được thành ngày. Chọn lại ngày rồi lưu.
        </p>
      ) : null}
      <O
        ten="Ngày nghỉ"
        type="date"
        required
        value={v.ngay}
        onChange={(e) => setV((x) => ({ ...x, ngay: e.target.value }))}
      />
      <O
        ten="Mô tả"
        maxLength={300}
        value={v.mo_ta}
        onChange={(e) => setV((x) => ({ ...x, mo_ta: e.target.value }))}
      />
    </Form>
  );
}

function ThaoTac({ r }: { r: S['Holiday'] }) {
  const xoa = useGhi(() =>
    lay(
      api.DELETE('/v1/holidays/{id}', {
        params: { path: { id: r.id }, header: { 'If-Match': khop(r.version) } },
      }),
    ),
  );
  const ten = r.ngay ? ngay(r.ngay) : r.gia_tri;
  return (
    <div className="nhom-nut">
      <NutHop nut="Sửa" ten={`Sửa ngày nghỉ ${ten}`}>
        {(dong) => <FormNgayLe r={r} xong={dong} />}
      </NutHop>
      <NutHop nut="Xóa" ten={`Xóa ngày nghỉ ${ten}`} nguyHiem>
        {(dong) => (
          <Form
            nut="Xóa ngày nghỉ"
            dangGui={xoa.isPending}
            loi={xoa.error}
            onGui={() => xoa.mutate(undefined, { onSuccess: dong })}
          >
            <p className="rong">Hạn việc và lịch nghĩa vụ sẽ không còn lùi khỏi ngày {ten}.</p>
          </Form>
        )}
      </NutHop>
    </div>
  );
}

export function TrangNgayLe() {
  const sua = useQuyen()('CAIDAT');
  const namNay = Number(homNay().slice(0, 4));
  const [nam, setNam] = useState(namNay);
  const q = useQuery({
    queryKey: ['holidays', nam],
    queryFn: () => lay(api.GET('/v1/holidays', { params: { query: { nam } } })),
  });
  return (
    <>
      <TieuDe ten="Ngày nghỉ" phu="Hạn việc được lùi khỏi thứ Bảy, Chủ nhật và các ngày này.">
        {sua ? (
          <NutHop nut="Thêm ngày nghỉ" chinh>
            {(dong) => <FormNgayLe xong={dong} />}
          </NutHop>
        ) : null}
      </TieuDe>
      <TabCaiDat />
      <div className="loc">
        <OChon
          ten="Năm"
          luaChon={[-1, 0, 1, 2].map((d) => ({ ma: String(namNay + d), nhan: String(namNay + d) }))}
          value={String(nam)}
          onChange={(e) => setNam(Number(e.target.value))}
        />
      </div>
      <Tai q={q}>
        {(d) => (
          <The>
            {sua ? (
              <p className="mo">
                Đổi ngày nghỉ làm đổi điểm tạm tính của tháng chưa chốt. Nên chốt điểm tháng đã qua
                trước.
              </p>
            ) : null}
            <Bang
              moTa={`Ngày nghỉ năm ${nam}`}
              rows={d.rows}
              rong={`Chưa có ngày nghỉ nào cho năm ${nam}.`}
              cot={[
                {
                  ten: 'Ngày',
                  o: (r) =>
                    r.ngay ? (
                      ngay(r.ngay)
                    ) : (
                      <>
                        {r.gia_tri} <Nhan mau="xau">Không đọc được</Nhan>
                      </>
                    ),
                },
                { ten: 'Mô tả', o: (r) => r.mo_ta ?? '—' },
                ...(sua ? [{ ten: 'Thao tác', o: (r: S['Holiday']) => <ThaoTac r={r} /> }] : []),
              ]}
            />
          </The>
        )}
      </Tai>
    </>
  );
}
