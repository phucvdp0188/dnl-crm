'use client';

/** KPI & thù lao (menu 20). Tab và tháng nằm trên URL; không bao giờ đưa số tiền lên URL. */
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Tai, TieuDe } from '../../components/ui';
import { useMe } from '../../lib/hooks';
import { ChonThang, useThamSo } from '../bang-viec/chung';
import { TabChamCong } from './cham-cong';
import { TabCheDo } from './che-do';
import { useMetaLuong } from './chung';
import { TabNhom } from './nhom';
import { PhieuLuong } from './phieu';
import { thangTruoc } from './quy-tac';

export function TrangLuong() {
  const me = useMe();
  const meta = useMetaLuong();
  const { ky: kyUrl, dat } = useThamSo();
  const tabUrl = useSearchParams().get('tab');
  return (
    <>
      <TieuDe ten="KPI & thù lao" phu="Bảng lương và thù lao theo tháng." />
      <Tai q={meta}>
        {(m) => {
          const ky = kyUrl || thangTruoc(m.hom_nay);
          const tabs = [
            { ma: 'toi', nhan: 'Của tôi', co: true },
            { ma: 'nhom', nhan: 'Nhóm', co: m.xem_nhom },
            { ma: 'cong', nhan: 'Chấm công', co: m.chot },
            { ma: 'che-do', nhan: 'Chế độ lương', co: m.chot },
          ].filter((t) => t.co);
          const macDinh = !m.nhan_vien.some((n) => n.id === m.toi) && m.xem_nhom ? 'nhom' : 'toi';
          const tab = tabs.find((t) => t.ma === tabUrl)?.ma ?? macDinh;
          return (
            <>
              {tabs.length > 1 ? (
                <nav className="tab" aria-label="Các tab KPI và thù lao">
                  {tabs.map((t) => (
                    <Link
                      key={t.ma}
                      href={`/pay-sheets?tab=${t.ma}&ky=${ky}`}
                      aria-current={tab === t.ma ? 'page' : undefined}
                    >
                      {t.nhan}
                    </Link>
                  ))}
                </nav>
              ) : null}
              {tab === 'che-do' ? null : (
                <div className="loc">
                  <ChonThang ky={ky} doi={(v) => dat({ ky: v })} />
                </div>
              )}
              {tab === 'toi' ? <PhieuLuong key={ky} nv={me.id} ky={ky} /> : null}
              {tab === 'nhom' ? <TabNhom ky={ky} /> : null}
              {tab === 'cong' ? <TabChamCong ky={ky} /> : null}
              {tab === 'che-do' ? <TabCheDo /> : null}
            </>
          );
        }}
      </Tai>
    </>
  );
}
