'use client';

/** Phần dùng chung của các màn lương: tháng trên URL, nhãn trạng thái, nút có hộp xác nhận. */
import { useQuery } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { Form, HopThoai, Nhan } from '../../components/ui';
import { api, lay } from '../../lib/api';
import { TT_BANG, type TrangThaiBang } from './quy-tac';

export function useMetaLuong() {
  return useQuery({
    queryKey: ['pay-sheets', 'meta'],
    queryFn: () => lay(api.GET('/v1/pay-sheets/meta')),
  });
}

export function NhanBang({ tt }: { tt: TrangThaiBang }) {
  return <Nhan mau={TT_BANG[tt].mau}>{TT_BANG[tt].nhan}</Nhan>;
}

/** Nút mở hộp xác nhận. `gui` chạy lệnh; hộp chỉ đóng khi lệnh xong. */
export function NutXacNhan({
  nut,
  ten = nut,
  dongY = nut,
  chinh,
  nguyHiem,
  loi,
  dangGui,
  voHieu,
  gui,
  moLai,
  children,
}: {
  nut: string;
  ten?: string;
  dongY?: string;
  chinh?: boolean;
  nguyHiem?: boolean;
  loi?: Error | null;
  dangGui?: boolean;
  voHieu?: boolean;
  gui: (xong: () => void) => void;
  /** Chạy khi mở hộp (xóa lỗi, đặt lại ô nhập). */
  moLai?: () => void;
  children: ReactNode;
}) {
  const [mo, setMo] = useState(false);
  return (
    <>
      <button
        type="button"
        className={chinh ? 'chinh' : nguyHiem ? 'nguy-hiem' : undefined}
        onClick={() => {
          moLai?.();
          setMo(true);
        }}
      >
        {nut}
      </button>
      <HopThoai ten={ten} mo={mo} dong={() => setMo(false)}>
        <Form
          nut={dongY}
          loi={loi}
          dangGui={dangGui}
          voHieu={voHieu}
          onGui={() => gui(() => setMo(false))}
          phu={
            <button type="button" onClick={() => setMo(false)}>
              Thôi
            </button>
          }
        >
          {children}
        </Form>
      </HopThoai>
    </>
  );
}
