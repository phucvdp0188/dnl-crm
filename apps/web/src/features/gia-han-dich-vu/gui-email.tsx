'use client';

/**
 * Email nhắc gia hạn hàng loạt (`/v1/renewals:send-email`, ≤ 100). Máy chủ chỉ xếp thư vào hàng đợi
 * qua cổng `EMAIL_CHE_DO`; web báo đúng kết quả từng dòng, kể cả khi kênh email đang tắt.
 */
import { useState } from 'react';
import { Bang, Form, Nhan, OVan } from '../../components/ui';
import { api, lay } from '../../lib/api';
import { useGhi } from '../../lib/hooks';
import type { S } from '../../lib/kieu';

export const TOI_DA_GUI = 100;

const LY_DO: Record<string, string> = {
  kenh_tat: 'Kênh email đang tắt',
  khong_co_email: 'Khách không có email',
  chi_zalo: 'Khách chỉ nhận qua Zalo',
  dia_chi_sai: 'Địa chỉ email sai',
  bo_qua: 'Khách không nhận tin',
  da_xep_hom_nay: 'Hôm nay đã xếp thư',
  khong_tim_thay: 'Không tìm thấy',
  khong_con_hieu_luc: 'Không còn hiệu lực',
  da_xu_ly: 'Đã xử lý xong',
  khong_co_han: 'Không có ngày hết hạn',
};
const TRANG_THAI = {
  da_xep: { nhan: 'Đã xếp hàng gửi', mau: 'tot' },
  khong_gui: { nhan: 'Không gửi', mau: 'canh' },
  loi: { nhan: 'Lỗi', mau: 'xau' },
} as const;

export function FormGuiEmail({ muc, xong }: { muc: S['RenewalItem'][]; xong: () => void }) {
  // Giữ danh sách lúc mở: danh sách tải lại sau khi gửi không làm mất tên trong kết quả.
  const [ds] = useState(muc);
  const [loiNhan, setLoiNhan] = useState('');
  const m = useGhi((body: S['RenewalEmailInput'], khoa) =>
    lay(
      api.POST('/v1/renewals:send-email', {
        params: { header: { 'Idempotency-Key': khoa } },
        body,
      }),
    ),
  );
  const ten = new Map(
    ds.map((x) => [x.id, `${x.ten_khach_hang ?? x.khach_hang_code} · ${x.ten_dv ?? x.code}`]),
  );
  if (m.data) {
    const kq = m.data;
    return (
      <div>
        <p role="status">
          Đã xếp <strong>{kq.tong.da_xep}</strong> thư, không gửi {kq.tong.khong_gui}, lỗi{' '}
          {kq.tong.loi}.
        </p>
        {kq.kenh_email_bat ? null : (
          <p role="alert" className="bao loi">
            Kênh email đang tắt nên không có thư nào được gửi. Liên hệ khách bằng cách khác.
          </p>
        )}
        <Bang
          moTa="Kết quả gửi email gia hạn"
          rows={kq.ket_qua.map((k) => ({ ...k, id: `${k.loai}:${k.id}`, goc: k.id }))}
          cot={[
            { ten: 'Mục', o: (k) => ten.get(k.goc) ?? k.code ?? '—' },
            {
              ten: 'Kết quả',
              o: (k) => (
                <>
                  <Nhan mau={TRANG_THAI[k.trang_thai].mau}>{TRANG_THAI[k.trang_thai].nhan}</Nhan>
                  {k.ly_do ? ` ${LY_DO[k.ly_do] ?? k.ly_do}` : ''}
                </>
              ),
            },
            { ten: 'Số người nhận', so: true, o: (k) => k.so_nguoi_nhan },
          ]}
        />
        <div className="nhom-nut">
          <button type="button" className="chinh" onClick={xong}>
            Xong
          </button>
        </div>
      </div>
    );
  }
  return (
    <Form
      nut={`Gửi email cho ${ds.length} mục`}
      dangGui={m.isPending}
      voHieu={ds.length === 0 || ds.length > TOI_DA_GUI}
      loi={m.error}
      onGui={() =>
        m.mutate({
          muc: ds.map((x) => ({ loai: x.loai, id: x.id })),
          ...(loiNhan.trim() ? { loi_nhan: loiNhan.trim() } : {}),
        })
      }
    >
      <p className="rong">
        Thư nhắc gia hạn gửi tới email liên hệ của khách. Mỗi kỳ hạn chỉ một thư mỗi ngày.
      </p>
      <OVan
        ten="Lời nhắn thêm"
        maxLength={1000}
        value={loiNhan}
        onChange={(e) => setLoiNhan(e.target.value)}
      />
    </Form>
  );
}
