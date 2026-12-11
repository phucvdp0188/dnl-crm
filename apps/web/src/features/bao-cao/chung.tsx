'use client';

/** Mảnh giao diện dùng chung của báo cáo thuế. */
import { Nhan, OVan } from '../../components/ui';
import { nhan } from '../../lib/dinh-dang';
import { linkAnToan, loiLink, MAU_BC, type TrangThaiBc } from './quy-tac';

export const NhanBc = ({ tt }: { tt: TrangThaiBc | null | undefined }) => (
  <Nhan mau={tt ? MAU_BC[tt] : 'thuong'}>{nhan('TT_BC', tt)}</Nhan>
);

export function DsLink({ ds }: { ds: readonly string[] }) {
  if (!ds.length) return <>—</>;
  return (
    <ul className="ds-link">
      {ds.map((l, i) => (
        <li key={`${i}-${l}`}>
          {linkAnToan(l) ? (
            <a href={l} target="_blank" rel="noopener noreferrer">
              {l}
            </a>
          ) : (
            l
          )}
        </li>
      ))}
    </ul>
  );
}

/** Ô nhập link file, mỗi dòng một link; báo ngay dòng sai. */
export function OLink({
  ten,
  giaTri,
  doi,
  goiY,
}: {
  ten: string;
  giaTri: string;
  doi: (v: string) => void;
  goiY?: string;
}) {
  const loi = loiLink(giaTri);
  return (
    <OVan
      ten={ten}
      value={giaTri}
      onChange={(e) => doi(e.target.value)}
      aria-invalid={loi ? true : undefined}
      goiY={loi ?? goiY ?? 'Mỗi dòng một link (http hoặc https).'}
    />
  );
}
