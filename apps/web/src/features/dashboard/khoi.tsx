'use client';

/** Các khối của trang tổng quan; mỗi khối tự tải và tự báo lỗi, chỉ hiện khi có quyền. */
import { useQueries, useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { Tai, The } from '../../components/ui';
import { api, lay } from '../../lib/api';
import { homNay, nhan, tien } from '../../lib/dinh-dang';
import { useQuyen } from '../../lib/hooks';
import type { S } from '../../lib/kieu';
import { cac_thang_gan_nhat, GIAI_DOAN_DA_DONG, phan_tram, tien_gon } from './quy-tac';

const congNo = (query: {
  tu_thang?: string;
  den_thang?: string;
  tuoi_no?: S['TuoiNo'];
  con_no?: 'true';
}) =>
  lay(api.GET('/v1/receivables', { params: { query: { ...query, limit: 1 } } })).then(
    (t) => t.tong,
  );

const TUOI: { ma: S['TuoiNo']; ten: string; mau: string }[] = [
  { ma: 'trong_han', ten: 'Trong hạn', mau: 'var(--pri)' },
  { ma: '1_30_ngay', ten: '1–30 ngày', mau: '#d99a1c' },
  { ma: '31_60_ngay', ten: '31–60 ngày', mau: '#e0672f' },
  { ma: 'tren_60_ngay', ten: 'Trên 60 ngày', mau: 'var(--bad)' },
];

/** Còn phải thu theo tuổi nợ. Chỉ đọc `tong` của từng bộ lọc, không tải danh sách. */
export function useTuoiNo(bat: boolean) {
  const q = useQueries({
    queries: TUOI.map((t) => ({
      queryKey: ['receivables', 'tong-quan', t.ma],
      queryFn: () => congNo({ con_no: 'true', tuoi_no: t.ma }),
      enabled: bat,
    })),
  });
  const loi = q.find((x) => x.error)?.error ?? null;
  const du = q.every((x) => x.data);
  const phan = du ? TUOI.map((t, i) => ({ ...t, ...q[i]!.data! })) : [];
  const tre = phan.filter((p) => p.ma !== 'trong_han');
  const cong = (ds: typeof phan, k: 'con_lai' | 'so_dong') => ds.reduce((s, p) => s + p[k], 0);
  return {
    loi,
    du,
    phan,
    con_lai: cong(phan, 'con_lai'),
    so_dong: cong(phan, 'so_dong'),
    tre_con_lai: cong(tre, 'con_lai'),
    tre_so_dong: cong(tre, 'so_dong'),
  };
}

export function KhoiTuoiNo({ no }: { no: ReturnType<typeof useTuoiNo> }) {
  return (
    <The ten="Tuổi nợ">
      {!no.du ? (
        <p className="mo" role="status">
          {no.loi ? no.loi.message : 'Đang tải…'}
        </p>
      ) : (
        <>
          <div className="thanh-chong" aria-hidden="true">
            {no.phan.map((p) => (
              <i key={p.ma} style={{ flexGrow: p.con_lai, background: p.mau }} />
            ))}
          </div>
          <ul className="chu-giai">
            {no.phan.map((p) => (
              <li key={p.ma}>
                <i aria-hidden="true" style={{ background: p.mau }} />
                <span>{p.ten}</span>
                <b>{tien(p.con_lai)}</b>
              </li>
            ))}
          </ul>
        </>
      )}
    </The>
  );
}

export function KhoiPhiTheoKy() {
  const thang = cac_thang_gan_nhat(homNay());
  const q = useQuery({
    queryKey: ['receivables', 'tong-quan', 'theo-ky', thang],
    queryFn: () =>
      Promise.all(
        thang.map(async (t) => ({ t, ...(await congNo({ tu_thang: t, den_thang: t })) })),
      ),
  });
  return (
    <The
      ten="Phí theo kỳ và phần đã thu"
      hanhDong={
        <span className="chu-thich" aria-hidden="true">
          <i className="phat-sinh" /> Phát sinh <i className="da-thu" /> Đã thu của kỳ
        </span>
      }
    >
      <Tai q={q}>
        {(ds) => {
          const dinh = Math.max(...ds.map((d) => d.tong_tien));
          if (!dinh) return <p className="mo">Chưa có phí phát sinh trong 6 tháng gần đây.</p>;
          return (
            <>
              <div className="cot-doi" aria-hidden="true">
                {ds.map((d) => (
                  <div key={d.t} title={`Phát sinh ${tien(d.tong_tien)}, đã thu ${tien(d.da_thu)}`}>
                    <div className="cap">
                      <span style={{ height: `${phan_tram(d.tong_tien, dinh)}%` }} />
                      <span style={{ height: `${phan_tram(d.da_thu, dinh)}%` }} />
                    </div>
                    <b>{tien_gon(d.da_thu)}</b>
                    <small>T{Number(d.t.slice(5))}</small>
                  </div>
                ))}
              </div>
              <table className="an">
                <caption>Phí phát sinh và đã thu theo kỳ</caption>
                <thead>
                  <tr>
                    <th scope="col">Kỳ</th>
                    <th scope="col">Phát sinh</th>
                    <th scope="col">Đã thu</th>
                  </tr>
                </thead>
                <tbody>
                  {ds.map((d) => (
                    <tr key={d.t}>
                      <th scope="row">{d.t}</th>
                      <td>{tien(d.tong_tien)}</td>
                      <td>{tien(d.da_thu)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </>
          );
        }}
      </Tai>
    </The>
  );
}

export function KhoiPheu({
  giaiDoan,
  tong,
}: {
  giaiDoan: string[];
  tong: Record<string, { so: number; gia_tri: number }>;
}) {
  const dinh = Math.max(...giaiDoan.map((g) => tong[g]?.gia_tri ?? 0));
  return (
    <The ten="Cơ hội theo giai đoạn">
      <ul className="pheu">
        {giaiDoan.map((g) => (
          <li key={g}>
            <Link href="/leads">
              <span>
                {nhan('GD_CH', g)} · {tong[g]?.so ?? 0}
              </span>
              <span className="vach" aria-hidden="true">
                {GIAI_DOAN_DA_DONG.includes(g) ? null : (
                  <i style={{ width: `${phan_tram(tong[g]?.gia_tri ?? 0, dinh)}%` }} />
                )}
              </span>
              <b>{tien_gon(tong[g]?.gia_tri ?? 0)}</b>
            </Link>
          </li>
        ))}
      </ul>
    </The>
  );
}

const THAO_TAC = [
  { href: '/receivables', ten: 'Thu phí, lập phí', quyen: 'CN_XEM' },
  { href: '/dunning', ten: 'Nhắc nợ khách', quyen: 'CN_XEM' },
  { href: '/quotes/new', ten: 'Soạn báo giá mới', quyen: 'HD_SUA' },
  { href: '/work-board', ten: 'Mở bảng việc tháng', quyen: 'KH_XEM' },
  { href: '/work-board/review', ten: 'Việc chờ tôi duyệt', quyen: 'BV_DUYET' },
] as const;

export function KhoiThaoTac() {
  const coQuyen = useQuyen();
  const ds = THAO_TAC.filter((t) => coQuyen(t.quyen));
  if (!ds.length) return null;
  return (
    <The ten="Thao tác nhanh">
      <div className="thao-tac">
        {ds.map((t) => (
          <Link key={t.href} className="nut" href={t.href}>
            {t.ten}
          </Link>
        ))}
      </div>
    </The>
  );
}
