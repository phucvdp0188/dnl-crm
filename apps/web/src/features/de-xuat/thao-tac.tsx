'use client';

/** Các lệnh trên một phiếu. Nút nào hiện do `quyen` của API quyết định. */
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Form, LoiHop, NutHop, O, OChon, OVan, Tai } from '../../components/ui';
import { api, khop, lay } from '../../lib/api';
import { homNay, luaChon, tien } from '../../lib/dinh-dang';
import { useGhi } from '../../lib/hooks';
import type { S } from '../../lib/kieu';
import { FormDeXuat } from './form';
import { xemTruocQuyetToan } from './quy-tac';

type Phieu = S['InternalRequest'];

const tham = (p: Phieu, khoa: string) => ({
  path: { id: p.id },
  header: { 'If-Match': khop(p.version), 'Idempotency-Key': khoa },
});

type LenhGhiChu =
  | '/v1/requests/{id}:approve'
  | '/v1/requests/{id}:reject'
  | '/v1/requests/{id}:return'
  | '/v1/requests/{id}:cancel';

/** Lệnh chỉ kèm một ghi chú. */
function FormGhiChu({
  p,
  lenh,
  nut,
  nhan,
  batBuoc,
  xong,
}: {
  p: Phieu;
  lenh: LenhGhiChu;
  nut: string;
  nhan: string;
  batBuoc?: boolean;
  xong: () => void;
}) {
  const [ghiChu, setGhiChu] = useState('');
  const m = useGhi(
    (body: S['RequestNote'], khoa) => lay(api.POST(lenh, { params: tham(p, khoa), body })),
    xong,
  );
  return (
    <Form
      nut={nut}
      dangGui={m.isPending}
      loi={m.error}
      onGui={() => {
        const g = ghiChu.trim();
        m.mutate(g ? { ghi_chu: g } : {});
      }}
    >
      <OVan
        ten={nhan}
        required={batBuoc}
        maxLength={1000}
        value={ghiChu}
        onChange={(e) => setGhiChu(e.target.value)}
      />
    </Form>
  );
}

function FormChuyen({ p, xong }: { p: Phieu; xong: () => void }) {
  const q = useQuery({
    queryKey: ['requests', p.id, 'forward-targets'],
    queryFn: () =>
      lay(api.GET('/v1/requests/{id}/forward-targets', { params: { path: { id: p.id } } })),
  });
  const [den, setDen] = useState('');
  const [ghiChu, setGhiChu] = useState('');
  const m = useGhi(
    (body: S['RequestForward'], khoa) =>
      lay(api.POST('/v1/requests/{id}:forward', { params: tham(p, khoa), body })),
    xong,
  );
  return (
    <Tai q={q}>
      {({ rows }) => (
        <Form
          nut="Chuyển tiếp"
          dangGui={m.isPending}
          loi={m.error}
          onGui={() => {
            const g = ghiChu.trim();
            m.mutate({ den, ...(g ? { ghi_chu: g } : {}) });
          }}
        >
          <OChon
            ten="Người nhận"
            required
            trong="— Chọn —"
            luaChon={rows.map((u) => ({ ma: u.id, nhan: u.ho_ten }))}
            value={den}
            onChange={(e) => setDen(e.target.value)}
          />
          <OVan
            ten="Ghi chú"
            maxLength={1000}
            value={ghiChu}
            onChange={(e) => setGhiChu(e.target.value)}
          />
        </Form>
      )}
    </Tai>
  );
}

function FormChi({ p, xong }: { p: Phieu; xong: () => void }) {
  const [ngayChi, setNgayChi] = useState(homNay);
  const [hinhThuc, setHinhThuc] = useState(
    p.du_lieu.HinhThuc === 'Tiền mặt' ? 'tien_mat' : 'chuyen_khoan',
  );
  const [het, setHet] = useState(false);
  const [ghiChu, setGhiChu] = useState('');
  const idTamUng = p.tam_ung?.id;
  const tamUng = useQuery({
    queryKey: ['requests', idTamUng],
    queryFn: () => lay(api.GET('/v1/requests/{id}', { params: { path: { id: idTamUng! } } })),
    enabled: !!idTamUng,
  });
  const conDu = tamUng.data?.con_du_tam_ung;
  const xem =
    idTamUng && conDu !== null && conDu !== undefined
      ? xemTruocQuyetToan(p.so_tien ?? 0, conDu, het)
      : null;
  const m = useGhi(
    (body: S['RequestPay'], khoa) =>
      lay(api.POST('/v1/requests/{id}:pay', { params: tham(p, khoa), body })),
    xong,
  );
  return (
    <Form
      nut="Xác nhận đã chi"
      dangGui={m.isPending}
      loi={m.error}
      onGui={() =>
        m.mutate({
          ngay: ngayChi,
          hinh_thuc: hinhThuc as 'chuyen_khoan' | 'tien_mat',
          ...(idTamUng ? { quyet_toan_het: het } : {}),
          ...(ghiChu.trim() ? { ghi_chu: ghiChu.trim() } : {}),
        })
      }
    >
      <p className="rong">
        Số tiền: <strong>{tien(p.so_tien)}</strong>. Người đề xuất: {p.ten_nguoi_tao}.
      </p>
      <O
        ten="Ngày chi"
        type="date"
        required
        max={homNay()}
        value={ngayChi}
        onChange={(e) => setNgayChi(e.target.value)}
      />
      <OChon
        ten="Hình thức"
        luaChon={luaChon('HINH_THUC_TT')}
        value={hinhThuc}
        onChange={(e) => setHinhThuc(e.target.value)}
      />
      {idTamUng ? (
        <div className="rong">
          <label>
            <input type="checkbox" checked={het} onChange={(e) => setHet(e.target.checked)} /> Quyết
            toán hết tạm ứng {p.tam_ung?.code}
          </label>
          <LoiHop loi={tamUng.error} />
          {xem ? (
            <p role="status">
              Còn dư {tien(conDu)}. Trừ vào tạm ứng {tien(xem.tru)}; chi thêm {tien(xem.chi)}
              {xem.thu ? `; thu lại ${tien(xem.thu)}` : ''}.
            </p>
          ) : null}
        </div>
      ) : null}
      <OVan
        ten="Ghi chú"
        maxLength={500}
        value={ghiChu}
        onChange={(e) => setGhiChu(e.target.value)}
      />
    </Form>
  );
}

function FormDao({ p, xong }: { p: Phieu; xong: () => void }) {
  const [lyDo, setLyDo] = useState('');
  const m = useGhi(
    (body: S['RequestReverse'], khoa) =>
      lay(api.POST('/v1/requests/{id}:reverse-payment', { params: tham(p, khoa), body })),
    xong,
  );
  return (
    <Form
      nut="Xác nhận đảo"
      dangGui={m.isPending}
      loi={m.error}
      onGui={() => m.mutate({ ly_do: lyDo.trim() })}
    >
      <p className="mo rong">
        Phiếu chi, phiếu thu và khoản nợ chi hộ sinh từ đề xuất này được đảo; phiếu trở về Đã duyệt.
      </p>
      <OVan
        ten="Lý do đảo"
        required
        maxLength={300}
        value={lyDo}
        onChange={(e) => setLyDo(e.target.value)}
      />
    </Form>
  );
}

export function ThaoTac({ p }: { p: Phieu }) {
  const q = p.quyen;
  if (!Object.values(q).some(Boolean)) return null;
  return (
    <div className="nhom-nut">
      {q.duyet ? (
        <>
          <NutHop nut="Duyệt" chinh ten={`Duyệt ${p.code}`}>
            {(dong) => (
              <FormGhiChu
                p={p}
                lenh="/v1/requests/{id}:approve"
                nut="Xác nhận duyệt"
                nhan="Ghi chú"
                xong={dong}
              />
            )}
          </NutHop>
          <NutHop nut="Trả về" ten={`Trả về ${p.code}`}>
            {(dong) => (
              <FormGhiChu
                p={p}
                lenh="/v1/requests/{id}:return"
                nut="Xác nhận trả về"
                nhan="Nội dung cần bổ sung"
                batBuoc
                xong={dong}
              />
            )}
          </NutHop>
          <NutHop nut="Từ chối" nguyHiem ten={`Từ chối ${p.code}`}>
            {(dong) => (
              <FormGhiChu
                p={p}
                lenh="/v1/requests/{id}:reject"
                nut="Xác nhận từ chối"
                nhan="Lý do từ chối"
                batBuoc
                xong={dong}
              />
            )}
          </NutHop>
          <NutHop nut="Chuyển tiếp" ten={`Chuyển tiếp ${p.code}`}>
            {(dong) => <FormChuyen p={p} xong={dong} />}
          </NutHop>
        </>
      ) : null}
      {q.sua ? (
        <NutHop nut="Bổ sung và gửi lại" chinh ten={`Bổ sung ${p.code}`}>
          {(dong) => <FormDeXuat loai={p.loai} cu={p} xong={dong} />}
        </NutHop>
      ) : null}
      {q.chi ? (
        <NutHop nut="Xác nhận đã chi" chinh ten={`Chi ${p.code}`}>
          {(dong) => <FormChi p={p} xong={dong} />}
        </NutHop>
      ) : null}
      {q.rut ? (
        <NutHop nut="Rút đề xuất" nguyHiem ten={`Rút ${p.code}`}>
          {(dong) => (
            <FormGhiChu
              p={p}
              lenh="/v1/requests/{id}:cancel"
              nut="Xác nhận rút"
              nhan="Ghi chú"
              xong={dong}
            />
          )}
        </NutHop>
      ) : null}
      {q.huy_da_duyet ? (
        <NutHop nut="Hủy đề xuất" nguyHiem ten={`Hủy ${p.code}`}>
          {(dong) => (
            <FormGhiChu
              p={p}
              lenh="/v1/requests/{id}:cancel"
              nut="Xác nhận hủy"
              nhan="Lý do hủy"
              batBuoc
              xong={dong}
            />
          )}
        </NutHop>
      ) : null}
      {q.dao ? (
        <NutHop nut="Đảo khoản chi" nguyHiem ten={`Đảo khoản chi ${p.code}`}>
          {(dong) => <FormDao p={p} xong={dong} />}
        </NutHop>
      ) : null}
    </div>
  );
}
