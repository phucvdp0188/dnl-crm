'use client';

import { Tai, TieuDe } from '../../components/ui';
import { ChonThang, useThamSo } from '../bang-viec/chung';
import { useMetaLuong } from './chung';
import { PhieuLuong } from './phieu';
import { thangTruoc } from './quy-tac';

export function ChiTietPhieu({ nv }: { nv: string }) {
  const meta = useMetaLuong();
  const { ky: kyUrl, dat } = useThamSo();
  return (
    <>
      <TieuDe
        ten="Phiếu lương"
        ve={{ href: `/pay-sheets?tab=nhom${kyUrl ? `&ky=${kyUrl}` : ''}`, nhan: 'Bảng nhóm' }}
      />
      <Tai q={meta}>
        {(m) => {
          const ky = kyUrl || thangTruoc(m.hom_nay);
          return (
            <>
              <div className="loc">
                <ChonThang ky={ky} doi={(v) => dat({ ky: v })} />
              </div>
              <PhieuLuong key={ky} nv={nv} ky={ky} />
            </>
          );
        }}
      </Tai>
    </>
  );
}
