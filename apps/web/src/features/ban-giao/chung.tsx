'use client';

/** Phần dùng chung của báo cáo công việc (menu 25) và bàn giao (menu 26). */
import { useState, type ReactNode } from 'react';
import { OTep } from '../../components/tep';
import { LoiHop, NutHop, The, ThongBaoTot } from '../../components/ui';
import { API_URL, phien } from '../../lib/api';
import type { LoaiTep } from '../../lib/tai-len';
import { docPdf, moPdf } from '../../lib/tai-tep';

export const MAU_TRANG_THAI = {
  nhap: 'thuong',
  da_gui: 'chinh',
  da_xem: 'tot',
  da_chot: 'canh',
  da_chuyen_giao: 'tot',
  da_ban_giao: 'tot',
} as const;

/** PDF cần Bearer nên tải qua `phien.fetch`. */
export function NutPdf({ duong, ten }: { duong: string; ten: string }) {
  const [loi, setLoi] = useState<Error | null>(null);
  return (
    <>
      <button
        type="button"
        onClick={() => {
          setLoi(null);
          void moPdf(
            () => docPdf(() => phien.fetch(new Request(`${API_URL}${duong}`))),
            `${ten}.pdf`,
          ).catch((e: Error) => setLoi(e));
        }}
      >
        Tải PDF
      </button>
      <LoiHop loi={loi} />
    </>
  );
}

/** Nút mở hộp xác nhận cho một lệnh không quay lại được. */
export function NutXacNhan({
  nut,
  ten,
  xacNhan,
  chinh,
  nguyHiem,
  dangGui,
  loi,
  gui,
  children,
}: {
  nut: string;
  ten: string;
  xacNhan: string;
  chinh?: boolean;
  nguyHiem?: boolean;
  dangGui: boolean;
  loi: Error | null;
  /** Xong thì gọi `dong`. */
  gui: (dong: () => void) => void;
  children: ReactNode;
}) {
  return (
    <NutHop nut={nut} ten={ten} chinh={chinh} nguyHiem={nguyHiem}>
      {(dong) => (
        <>
          {children}
          <LoiHop loi={loi} />
          <div className="nhom-nut">
            <button
              type="button"
              className={nguyHiem ? 'nguy-hiem' : 'chinh'}
              disabled={dangGui}
              onClick={() => gui(dong)}
            >
              {dangGui ? 'Đang gửi…' : xacNhan}
            </button>
          </div>
        </>
      )}
    </NutHop>
  );
}

/** Biên bản đã ký: một file hoặc một link, đổi được cả sau khi chốt. */
export function TheFileKy({
  loai,
  id,
  hienTai,
  duocSua,
  luu,
  dangGui,
  loi,
}: {
  loai: LoaiTep;
  id: string;
  hienTai: string | null;
  duocSua: boolean;
  luu: (fileKy: string | null) => Promise<unknown>;
  dangGui: boolean;
  loi: Error | null;
}) {
  const [gt, setGt] = useState<string | null>(null);
  const [daLuu, setDaLuu] = useState(false);
  const dangNhap = gt ?? hienTai ?? '';
  const daDoi = dangNhap.trim() !== (hienTai ?? '');
  return (
    <The ten="Biên bản đã ký">
      {duocSua ? (
        <div className="luoi-o">
          <OTep
            ten="File đã ký"
            mot
            loai={loai}
            doiTuongId={id}
            giaTri={dangNhap}
            doi={(sua) => {
              setDaLuu(false);
              setGt((cu) => sua(cu ?? hienTai ?? ''));
            }}
          />
        </div>
      ) : (
        <p className="mo">{hienTai ? 'Đã có file đã ký.' : 'Chưa có file đã ký.'}</p>
      )}
      <LoiHop loi={loi} />
      {daLuu ? <ThongBaoTot>Đã lưu file đã ký.</ThongBaoTot> : null}
      {duocSua && daDoi ? (
        <div className="nhom-nut">
          <button
            type="button"
            className="chinh"
            disabled={dangGui}
            onClick={() =>
              void luu(dangNhap.trim() || null).then(
                () => {
                  setGt(null);
                  setDaLuu(true);
                },
                () => undefined,
              )
            }
          >
            Lưu file đã ký
          </button>
        </div>
      ) : null}
    </The>
  );
}
