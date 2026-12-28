'use client';

/**
 * Khách sắp mất Zalo (menu 06, `TD_GUI`): ai cần được nhắc riêng trước khi cửa sổ tương tác đóng. Mỗi người liên hệ
 * một dòng; phạm vi và thứ tự do API quyết. Màn này không gửi tin: nhân viên tự gọi hoặc nhắn bằng Zalo cá nhân.
 */
import { khoa_sdt } from '@dnl/domain';
import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useState } from 'react';
import { KhongCoQuyen } from '../bang-viec/chung';
import { Bang, Nhan, SoChinh, Tai, TieuDe } from '../../components/ui';
import { api, lay } from '../../lib/api';
import { thoiDiem } from '../../lib/dinh-dang';
import { useQuyen } from '../../lib/hooks';
import type { S } from '../../lib/kieu';

type Dong = S['ZaloExpiringContact'] & { id: string };

function ConLai({ d }: { d: Dong }) {
  if (!d.mo || d.con_gio === null) return <Nhan mau="xau">Đã đóng</Nhan>;
  const g = d.con_gio;
  return (
    <Nhan mau={g <= 48 ? 'canh' : 'thuong'}>
      {g >= 24 ? `${Math.floor(g / 24)} ngày` : `${g} giờ`}
    </Nhan>
  );
}

function SaoChep({ loi_nhan }: { loi_nhan: string }) {
  const [kq, setKq] = useState<'' | 'xong' | 'loi'>('');
  return (
    <>
      <button
        type="button"
        onClick={() => {
          // Trang http không có clipboard: hiện lời nhắn để người dùng tự bôi đen.
          if (!navigator.clipboard) return setKq('loi');
          navigator.clipboard.writeText(loi_nhan).then(
            () => setKq('xong'),
            () => setKq('loi'),
          );
        }}
      >
        {kq === 'xong' ? 'Đã sao chép' : 'Sao chép lời nhắn'}
      </button>
      {kq === 'loi' ? <p role="status">Không chép được, hãy bôi đen: {loi_nhan}</p> : null}
    </>
  );
}

function DanhSach() {
  const q = useQuery({
    queryKey: ['zalo', 'sap-mat'],
    queryFn: () => lay(api.GET('/v1/zalo/expiring-contacts')),
    retry: false,
  });
  return (
    <Tai q={q}>
      {({ items, so_sap_dong, so_da_dong }) => (
        <>
          <SoChinh
            ds={[
              { ten: 'Sắp đóng (≤ 48 giờ)', gia_tri: so_sap_dong },
              { ten: 'Đã đóng', gia_tri: so_da_dong },
            ]}
          />
          <Bang<Dong>
            moTa="Khách sắp mất Zalo"
            rong="Không có ai sắp mất kết nối Zalo."
            rows={items.map((x) => ({ ...x, id: x.lien_he_id }))}
            cot={[
              { ten: 'Người liên hệ', o: (d) => d.ho_ten || 'Chưa có tên' },
              {
                ten: 'Doanh nghiệp',
                o: (d) =>
                  d.khach_hang.map((k) => (
                    <div key={k.id}>
                      <Link href={`/customers/${k.id}`}>{k.ten_dn ?? k.ma}</Link>
                      <div className="mo">
                        {[
                          k.vai_tro,
                          k.nv_phu_trach ? `NV: ${k.nv_phu_trach.ho_ten}` : 'Chưa có NV phụ trách',
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </div>
                    </div>
                  )),
              },
              { ten: 'Nhắn OA gần nhất', o: (d) => thoiDiem(d.tuong_tac_cuoi) },
              {
                ten: 'Còn lại',
                o: (d) => (
                  <span className="nhom-nut">
                    <ConLai d={d} />
                    {d.uu_tien_email ? <Nhan>Ưu tiên email</Nhan> : null}
                  </span>
                ),
              },
              { ten: 'Tin chưa phản hồi', so: true, o: (d) => d.so_tin_chua_phan_hoi },
              {
                ten: 'Thao tác',
                o: (d) => {
                  const so = khoa_sdt(d.sdt);
                  return (
                    <div className="nhom-nut">
                      <SaoChep loi_nhan={d.loi_nhan} />
                      {so ? (
                        <>
                          <a className="nut" href={`tel:${so}`}>
                            Gọi
                          </a>
                          <a
                            className="nut"
                            href={`https://zalo.me/${so}`}
                            target="_blank"
                            rel="noreferrer"
                          >
                            Mở Zalo
                          </a>
                        </>
                      ) : null}
                    </div>
                  );
                },
              },
            ]}
          />
        </>
      )}
    </Tai>
  );
}

export function TrangZaloSapMat() {
  const coQuyen = useQuyen();
  return (
    <>
      <TieuDe
        ten="Khách sắp mất Zalo"
        phu="Nhắc khách nhắn lại Zalo OA trước khi hết hạn nhận tin. Màn này không tự gửi tin."
      />
      {coQuyen('TD_GUI') ? <DanhSach /> : <KhongCoQuyen viec="xem khách sắp mất Zalo" />}
    </>
  );
}
