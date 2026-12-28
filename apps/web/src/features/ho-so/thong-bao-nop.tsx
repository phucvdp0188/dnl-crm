'use client';

/** "Thông báo nộp": từ khoản còn nợ tạo việc theo dõi (mỗi khách một việc) và gửi email nếu chọn. */
import Link from 'next/link';
import { useState } from 'react';
import { ChonNhanVien } from '../../components/chon';
import { Bang, Form, NutHop, O, ThongBaoTot } from '../../components/ui';
import { api, lay } from '../../lib/api';
import { tien } from '../../lib/dinh-dang';
import { useGhi } from '../../lib/hooks';
import type { S } from '../../lib/kieu';

export function FormThongBaoNop({
  thue = [],
  baoHiem = [],
  xong,
}: {
  thue?: string[];
  baoHiem?: string[];
  xong: () => void;
}) {
  // Chụp lúc mở: danh sách bên ngoài làm mới sau khi ghi.
  const [ids] = useState({ thue, baoHiem });
  const [email, setEmail] = useState(true);
  const [han, setHan] = useState('');
  const [nguoi, setNguoi] = useState('');
  const [kq, setKq] = useState<S['DebtNoticeResult'] | null>(null);
  const m = useGhi(
    (_: void, khoa) =>
      lay(
        api.POST('/v1/debt-notices', {
          params: { header: { 'Idempotency-Key': khoa } },
          body: {
            tax_debt_ids: ids.thue,
            insurance_debt_ids: ids.baoHiem,
            gui_email: email,
            ...(han ? { han_xu_ly: han } : {}),
            ...(nguoi ? { nguoi_thuc_hien: nguoi } : {}),
          },
        }),
      ),
    setKq,
  );
  if (kq)
    return (
      <div>
        <ThongBaoTot>Đã xử lý {kq.viec.length} khách.</ThongBaoTot>
        <Bang
          moTa="Kết quả thông báo nộp"
          rows={kq.viec.map((v) => ({ ...v, id: v.khach_hang_id }))}
          cot={[
            { ten: 'Khách', o: (v) => v.ten_khach },
            { ten: 'Còn nợ', so: true, o: (v) => tien(v.tong_no) },
            {
              ten: 'Công việc',
              o: (v) =>
                v.cong_viec_id ? (
                  <>
                    <Link href={`/tasks/${v.cong_viec_id}`}>{v.code}</Link>{' '}
                    {v.moi ? '(mới)' : '(gộp vào việc đang mở)'}
                  </>
                ) : (
                  v.loi
                ),
            },
            { ten: 'Email', o: (v) => v.email || '—' },
          ]}
        />
        <div className="nhom-nut">
          <button type="button" className="chinh" onClick={xong}>
            Đóng
          </button>
        </div>
      </div>
    );
  return (
    <Form nut="Tạo thông báo nộp" dangGui={m.isPending} loi={m.error} onGui={() => m.mutate()}>
      <p className="o rong">
        Tạo việc theo dõi cho khách của {ids.thue.length + ids.baoHiem.length} khoản đã chọn (tối đa
        30 khách). Khách đang có việc cùng loại thì gộp vào việc đó.
      </p>
      <label className="o rong">
        <span>
          <input type="checkbox" checked={email} onChange={(e) => setEmail(e.target.checked)} /> Gửi
          email thông báo cho khách
        </span>
      </label>
      <ChonNhanVien
        ten="Người thực hiện"
        trong="— Người phụ trách khách —"
        giaTri={nguoi}
        doi={setNguoi}
      />
      <p className="mo rong">Khách đang có việc cùng loại thì việc đó giữ người thực hiện cũ.</p>
      <O
        ten="Hạn xử lý"
        type="date"
        value={han}
        onChange={(e) => setHan(e.target.value)}
        goiY="Để trống: trước hạn nộp sớm nhất 2 ngày."
      />
    </Form>
  );
}

/** Nút trên tab nợ: mở hộp thoại cho các dòng đang chọn. */
export function NutThongBaoNop({
  thue,
  baoHiem,
  xong,
}: {
  thue?: string[];
  baoHiem?: string[];
  xong: () => void;
}) {
  const n = (thue ?? baoHiem ?? []).length;
  return (
    <NutHop nut={`Thông báo nộp (${n})`} ten="Thông báo nộp">
      {(dong) =>
        n ? (
          <FormThongBaoNop
            thue={thue}
            baoHiem={baoHiem}
            xong={() => {
              xong();
              dong();
            }}
          />
        ) : (
          <p>Tích chọn các khoản còn nợ trong bảng trước.</p>
        )
      }
    </NutHop>
  );
}
