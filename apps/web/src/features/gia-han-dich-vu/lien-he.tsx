'use client';

import { useState } from 'react';
import { Form, NutHop, OChon, OVan } from '../../components/ui';
import { api, khop, lay } from '../../lib/api';
import { luaChon } from '../../lib/dinh-dang';
import { useGhi } from '../../lib/hooks';
import type { S } from '../../lib/kieu';
import { bodyLienHe, KENH_LIEN_HE } from './quy-tac';

interface Muc {
  loai: 'cks' | 'dv';
  id: string;
  version: number;
}

/** Nút "Liên hệ": ghi nhận đã liên hệ khách về gia hạn (hệ thống không gửi gì). */
export function NutLienHe({ muc, ten }: { muc: Muc; ten: string }) {
  return (
    <NutHop nut="Liên hệ" ten={`Ghi nhận liên hệ ${ten}`}>
      {(dong) => <FormLienHe muc={muc} xong={dong} />}
    </NutHop>
  );
}

function FormLienHe({ muc, xong }: { muc: Muc; xong: () => void }) {
  const [v, setV] = useState({ trang_thai_lh: '', kenh: '', ghi_chu: '' });
  const [loiWeb, setLoiWeb] = useState<Error | null>(null);
  const dat = (k: keyof typeof v) => (e: { target: { value: string } }) =>
    setV((x) => ({ ...x, [k]: e.target.value }));
  // Version lấy theo dòng đang hiển thị: sau 409 danh sách tải lại, gửi lại là dùng bản mới.
  const m = useGhi((body: S['RenewalContact'], khoa) => {
    const params = {
      path: { id: muc.id },
      header: { 'If-Match': khop(muc.version), 'Idempotency-Key': khoa },
    };
    return lay(
      muc.loai === 'cks'
        ? api.POST('/v1/digital-signatures/{id}:contact', { params, body })
        : api.POST('/v1/term-services/{id}:contact', { params, body }),
    );
  }, xong);
  return (
    <Form
      nut="Ghi nhận"
      dangGui={m.isPending}
      loi={loiWeb ?? m.error}
      onGui={() => {
        const kq = bodyLienHe(v);
        setLoiWeb('loi' in kq ? new Error(kq.loi) : null);
        if ('body' in kq) m.mutate(kq.body);
      }}
    >
      <p className="mo rong">Chỉ ghi lại việc đã liên hệ, hệ thống không gửi thư hay tin nhắn.</p>
      <OChon
        ten="Trạng thái liên hệ"
        trong="— Giữ nguyên —"
        luaChon={luaChon('TT_LH')}
        value={v.trang_thai_lh}
        onChange={dat('trang_thai_lh')}
      />
      <OChon ten="Kênh" trong="—" luaChon={KENH_LIEN_HE} value={v.kenh} onChange={dat('kenh')} />
      <OVan ten="Ghi chú" maxLength={500} value={v.ghi_chu} onChange={dat('ghi_chu')} />
      {v.trang_thai_lh === 'da_gia_han' ? (
        <p className="bao canh rong">Việc nhắc đang mở sẽ được đóng là hoàn thành.</p>
      ) : null}
      {v.trang_thai_lh === 'khong_gia_han' ? (
        <p className="bao canh rong">
          {muc.loai === 'cks'
            ? 'Chữ ký số sẽ chuyển sang Ngừng sử dụng và việc nhắc đang mở bị hủy.'
            : 'Dịch vụ sẽ chuyển sang Ngừng và việc nhắc đang mở bị hủy.'}
        </p>
      ) : null}
    </Form>
  );
}
