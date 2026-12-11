'use client';

/** Mảnh giao diện dùng chung của báo cáo thuế. */
import { DsTep, OTep } from '../../components/tep';
import { Nhan } from '../../components/ui';
import { nhan } from '../../lib/dinh-dang';
import { loiLink, MAU_BC, type TrangThaiBc } from './quy-tac';

export const NhanBc = ({ tt }: { tt: TrangThaiBc | null | undefined }) => (
  <Nhan mau={tt ? MAU_BC[tt] : 'thuong'}>{nhan('TT_BC', tt)}</Nhan>
);

/** File và link của một phiếu. */
export const DsFile = ({ id, ds }: { id: string; ds: readonly string[] }) => (
  <DsTep loai="bao_cao" doiTuongId={id} ds={ds} />
);

/** Ô file của phiếu: tải lên hoặc dán link, mỗi dòng một link; báo ngay dòng sai. */
export function OFile({
  ten,
  id,
  giaTri,
  doi,
  mot,
  required,
  goiY,
}: {
  ten: string;
  /** Bỏ trống khi phiếu chưa lập. */
  id?: string;
  giaTri: string;
  doi: (sua: (cu: string) => string) => void;
  mot?: boolean;
  required?: boolean;
  goiY?: string;
}) {
  const loi = loiLink(giaTri);
  return (
    <OTep
      ten={ten}
      loai="bao_cao"
      doiTuongId={id}
      giaTri={giaTri}
      doi={doi}
      mot={mot}
      required={required}
      sai={!!loi}
      goiY={loi ?? goiY}
    />
  );
}
