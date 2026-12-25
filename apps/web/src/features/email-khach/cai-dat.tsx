'use client';

/** Cài đặt → Email khách (`CAIDAT`): các giá trị `EmailCV_*` và danh sách biến dùng trong mẫu. */
import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useState } from 'react';
import { Form, O, Tai, The, ThongBaoTot, TieuDe, useXacNhan } from '../../components/ui';
import { api, lay } from '../../lib/api';
import { useGhi, useQuyen } from '../../lib/hooks';
import type { S } from '../../lib/kieu';
import { thayDoi } from '../../lib/thay-doi';
import { TabCaiDat } from '../cai-dat/chung';
import { OTick } from '../viec-dinh-ky/chung';
import { bodyCaiDat, O_SO, tuCaiDat, type FormCaiDat } from './quy-tac';

function FormCaiDatEmail({ c }: { c: S['TaskEmailSettings'] }) {
  // Chỉ giữ phần đã sửa: ô không đụng tới theo giá trị mới nhất và không được gửi lên.
  const [sua, setSua] = useState<Partial<FormCaiDat>>({});
  const [loiNhap, setLoiNhap] = useState<Error | null>(null);
  const goc = tuCaiDat(c);
  const v = { ...goc, ...sua };
  const luu = useGhi(
    (body: S['TaskEmailSettingsPatch']) => lay(api.PATCH('/v1/settings/task-emails', { body })),
    () => setSua({}),
  );
  const dat = (x: Partial<FormCaiDat>) => {
    setSua((s) => ({ ...s, ...x }));
    setLoiNhap(null);
    luu.reset();
  };
  const xacNhan = useXacNhan();
  return (
    <>
      <Form
        nut="Lưu cài đặt"
        dangGui={luu.isPending}
        loi={loiNhap ?? luu.error}
        onGui={() => {
          const moi = bodyCaiDat(v);
          if (!moi) return setLoiNhap(new Error('Có ô số ngoài khoảng cho phép.'));
          const body = thayDoi(moi, bodyCaiDat(goc)!);
          if (!Object.keys(body).length) return;
          xacNhan.hoi(
            body.tu_dong
              ? ['Bật tự động gửi: việc hằng ngày sẽ gửi thư cho khách theo mẫu việc "Tự động".']
              : [],
            () => luu.mutate(body),
          );
        }}
      >
        <div className="rong">
          <OTick
            ten="Tự động gửi theo mẫu việc đặt chế độ Tự động"
            chon={v.tu_dong}
            doi={(tu_dong) => dat({ tu_dong })}
          />
          <p className="mo">Chạy trong việc hằng ngày của máy chủ, mỗi khách một thư mỗi tháng.</p>
        </div>
        {O_SO.map((o) => (
          <O
            key={o.k}
            ten={o.ten}
            goiY={`Từ ${o.min} đến ${o.max}.`}
            inputMode="numeric"
            required
            value={v[o.k]}
            onChange={(e) => dat({ [o.k]: e.target.value })}
          />
        ))}
      </Form>
      {xacNhan.hop}
      {luu.isSuccess ? <ThongBaoTot>Đã lưu cài đặt.</ThongBaoTot> : null}
    </>
  );
}

function NoiDung() {
  const q = useQuery({
    queryKey: ['task-emails', 'cai-dat'],
    queryFn: () => lay(api.GET('/v1/settings/task-emails')),
  });
  return (
    <Tai q={q}>
      {(c) => (
        <>
          {c.bat_gui ? null : (
            <p className="bao canh">
              Kênh email đang tắt trên máy chủ nên chưa gửi được thư nào.{' '}
              <Link href="/settings/email">Xem trạng thái kênh</Link>
            </p>
          )}
          <The ten="Gửi thư theo công việc">
            <FormCaiDatEmail c={c} />
          </The>
          <The ten="Biến dùng trong mẫu">
            <p>
              Nội dung và tiêu đề đặt ở <Link href="/task-templates">Mẫu việc</Link>. Dòng bắt đầu
              bằng <code>{'?{{Bien}}'}</code> chỉ in khi biến có dữ liệu.
              {c.ten_cong_ty ? ` Tên công ty hiện tại: ${c.ten_cong_ty}.` : ''}
            </p>
            <ul className="ds">
              {c.bien.map((b) => (
                <li key={b.ten}>
                  <code>{`{{${b.ten}}}`}</code> {b.nhan}
                </li>
              ))}
            </ul>
          </The>
        </>
      )}
    </Tai>
  );
}

export function TrangEmailKhach() {
  const coQuyen = useQuyen();
  return (
    <>
      <TieuDe ten="Email khách" phu="Thư gửi khách theo công việc" />
      <TabCaiDat />
      {coQuyen('CAIDAT') ? <NoiDung /> : <p className="mo">Bạn không có quyền xem trang này.</p>}
    </>
  );
}
