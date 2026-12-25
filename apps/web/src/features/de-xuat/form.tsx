'use client';

/** Form lập đề xuất theo loại, và bổ sung rồi gửi lại phiếu bị trả về. */
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { ChonKhach, ChonNhanVien } from '../../components/chon';
import { OTep } from '../../components/tep';
import { Form, LoiHop, O, OChon, OVan } from '../../components/ui';
import { api, khop, lay } from '../../lib/api';
import { hoacNull, tien } from '../../lib/dinh-dang';
import { useGhi } from '../../lib/hooks';
import type { S } from '../../lib/kieu';
import {
  canTamUng,
  docBieuMau,
  giaTriBanDau,
  luaChonCua,
  tieuDeTuDat,
  type Truong,
} from './quy-tac';

function OTruong({
  f,
  value,
  doi,
  nhanHienTai,
}: {
  f: Truong;
  value: string;
  doi: (v: string) => void;
  nhanHienTai?: string;
}) {
  const chung = {
    ten: f.t,
    required: f.req,
    value,
    placeholder: f.ph,
    onChange: (e: { target: { value: string } }) => doi(e.target.value),
  };
  switch (f.type) {
    case 'textarea':
      return <OVan {...chung} maxLength={3000} />;
    case 'select':
      return (
        <OChon
          {...chung}
          trong="— Chọn —"
          luaChon={luaChonCua(f.opts).map((x) => ({ ma: x, nhan: x }))}
        />
      );
    case 'kh':
      return (
        <ChonKhach ten={f.t} required={f.req} giaTri={value} nhanHienTai={nhanHienTai} doi={doi} />
      );
    case 'user':
      return <ChonNhanVien ten={f.t} required={f.req} trong="— Chọn —" giaTri={value} doi={doi} />;
    case 'date':
      return <O {...chung} type="date" />;
    case 'money':
      return <O {...chung} inputMode="numeric" tien />;
    case 'number':
      return <O {...chung} inputMode="decimal" />;
    default:
      return <O {...chung} maxLength={300} />;
  }
}

function ChonTamUng({ giaTri, doi }: { giaTri: string; doi: (id: string) => void }) {
  const q = useQuery({
    queryKey: ['requests', 'advances'],
    queryFn: () => lay(api.GET('/v1/requests/advances')),
  });
  return (
    <>
      <OChon
        ten="Phiếu tạm ứng"
        required
        trong="— Chọn —"
        luaChon={(q.data?.rows ?? []).map((r) => ({
          ma: r.id,
          nhan: `${r.code} · còn ${tien(r.con_du)}`,
        }))}
        value={giaTri}
        onChange={(e) => doi(e.target.value)}
        goiY={q.data && !q.data.rows.length ? 'Bạn không có tạm ứng nào còn dư.' : undefined}
      />
      <LoiHop loi={q.error} />
    </>
  );
}

export function FormDeXuat({
  loai,
  cu,
  xong,
}: {
  loai: S['RequestType'];
  /** Phiếu đang bị trả về; bỏ trống là lập mới. */
  cu?: S['InternalRequest'];
  xong: (p: S['InternalRequest']) => void;
}) {
  const [v, setV] = useState(() => giaTriBanDau(loai.truong, cu?.du_lieu));
  const [tieuDe, setTieuDe] = useState(() => (cu ? tieuDeTuDat(cu) : ''));
  const [ghiChu, setGhiChu] = useState(cu?.ghi_chu ?? '');
  const [file, setFile] = useState(cu?.file_dinh_kem ?? '');
  const [tamUng, setTamUng] = useState(cu?.tam_ung?.id ?? '');
  const [loiWeb, setLoiWeb] = useState<Error | null>(null);
  const trong = canTamUng(loai.vai_tam_ung, v);
  const m = useGhi(
    (body: S['InternalRequestCreate'], khoa) => {
      if (!cu) {
        return lay(
          api.POST('/v1/requests', { params: { header: { 'Idempotency-Key': khoa } }, body }),
        );
      }
      const sua: S['InternalRequestUpdate'] & { loai_id?: string } = { ...body };
      delete sua.loai_id;
      return lay(
        api.PATCH('/v1/requests/{id}', {
          params: {
            path: { id: cu.id },
            header: { 'If-Match': khop(cu.version), 'Idempotency-Key': khoa },
          },
          body: sua,
        }),
      );
    },
    (p) => xong(p),
  );

  return (
    <Form
      nut={cu ? 'Gửi lại' : 'Gửi đề xuất'}
      dangGui={m.isPending}
      loi={loiWeb ?? m.error}
      onGui={() => {
        const kq = docBieuMau(loai, v);
        const loi = kq.loi ?? (trong && !tamUng ? 'Chọn phiếu tạm ứng để trừ.' : null);
        setLoiWeb(loi ? new Error(loi) : null);
        if (loi || !kq.du_lieu) return;
        const link = hoacNull(file);
        m.mutate({
          loai_id: loai.id,
          du_lieu: kq.du_lieu,
          tieu_de: hoacNull(tieuDe),
          ...(trong ? { tam_ung_id: tamUng } : {}),
          // Gửi lại: chỉ gửi ghi chú, link khi đã đổi.
          ...(!cu || ghiChu !== (cu.ghi_chu ?? '') ? { ghi_chu: hoacNull(ghiChu) } : {}),
          ...(link !== (cu?.file_dinh_kem ?? null) ? { file_dinh_kem: link } : {}),
        });
      }}
    >
      {loai.truong.map((f) => (
        <OTruong
          key={f.k}
          f={f}
          value={v[f.k] ?? ''}
          nhanHienTai={cu?.du_lieu_ten[f.k]}
          doi={(x) => setV((c) => ({ ...c, [f.k]: x }))}
        />
      ))}
      {trong ? <ChonTamUng giaTri={tamUng} doi={setTamUng} /> : null}
      <O
        ten="Tiêu đề"
        rong
        maxLength={200}
        value={tieuDe}
        goiY="Để trống thì hệ thống tự đặt theo loại, số tiền, khách, ngày."
        onChange={(e) => setTieuDe(e.target.value)}
      />
      <OVan
        ten="Ghi chú"
        maxLength={1000}
        value={ghiChu}
        onChange={(e) => setGhiChu(e.target.value)}
      />
      {cu ? (
        <OTep
          ten="Tệp hoặc link đính kèm"
          loai="de_xuat"
          doiTuongId={cu.id}
          mot
          giaTri={file}
          doi={(sua) => setFile((c) => sua(c))}
        />
      ) : (
        <O
          ten="Link đính kèm"
          rong
          type="url"
          value={file}
          goiY="Tải tệp chứng từ sau khi gửi, ở trang đề xuất."
          onChange={(e) => setFile(e.target.value)}
        />
      )}
    </Form>
  );
}
