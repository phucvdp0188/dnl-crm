'use client';

/** Các khối của trang tổng quan; mỗi khối tự tải và tự báo lỗi, chỉ hiện khi có quyền. */
import { useQueries, useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useState } from 'react';
import { Bang, Nhan, Tai, The } from '../../components/ui';
import { api, lay } from '../../lib/api';
import { homNay, ngay, nhan, tien } from '../../lib/dinh-dang';
import { useQuyen } from '../../lib/hooks';
import type { S } from '../../lib/kieu';
import { BangViec } from '../tasks/bang';
import { cac_thang_gan_nhat, GIAI_DOAN_DA_DONG, khoi_luong, phan_tram, tien_gon } from './quy-tac';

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

const SO_DONG_NHAN_VIEN = 8;

export function KhoiKhoiLuong() {
  const coQuyen = useQuyen();
  const caCongTy = coQuyen('BV_XEMCTY');
  const q = useQuery({
    queryKey: ['work-board', 'tong-quan', caCongTy ? 'company' : 'team'],
    queryFn: async () =>
      caCongTy
        ? (await lay(api.GET('/v1/work-board/company', { params: { query: {} } }))).doi.flatMap(
            (d) => d.thanh_vien,
          )
        : (await lay(api.GET('/v1/work-board/team', { params: { query: {} } }))).hang,
  });
  return (
    <The
      ten="Khối lượng theo nhân viên"
      hanhDong={
        <Link href={caCongTy ? '/work-board/company' : '/work-board/team'}>Xem đầy đủ</Link>
      }
    >
      <Tai q={q}>
        {(dong) => {
          const ds = khoi_luong(dong);
          if (!ds.length) return <p className="mo">Tháng này chưa có đầu việc.</p>;
          return (
            <ul className="khoi-luong">
              {ds.slice(0, SO_DONG_NHAN_VIEN).map((k) => (
                <li key={k.id}>
                  <span>{k.ho_ten}</span>
                  <span className="vach" aria-hidden="true">
                    <i style={{ width: `${phan_tram(k.xong, k.tong)}%` }} />
                  </span>
                  <small>{k.tong ? `${k.xong}/${k.tong} xong` : 'Kỳ này chưa có'}</small>
                  {k.qua_han ? <Nhan mau="xau">{k.qua_han} quá hạn</Nhan> : <span />}
                </li>
              ))}
            </ul>
          );
        }}
      </Tai>
    </The>
  );
}

type TabViec = 'qua_han' | 'hom_nay' | 'cho_duyet';

/** Việc của tôi và việc đang chờ tôi duyệt, một khung ba tab. */
export function KhoiViec({ viec }: { viec: S['TaskListItem'][] | undefined }) {
  const coQuyen = useQuyen();
  const [tab, setTab] = useState<TabViec>('qua_han');
  const duyet = useQuery({
    queryKey: ['work-board', 'review-queue'],
    queryFn: () => lay(api.GET('/v1/work-board/review-queue')),
    enabled: coQuyen('BV_DUYET'),
  });
  const quaHan = viec?.filter((v) => v.qua_han);
  const nay = viec?.filter((v) => !v.qua_han && v.han_xu_ly?.slice(0, 10) === homNay());
  const tabs: { ma: TabViec; ten: string; so: number | undefined }[] = [
    ...(coQuyen('KH_XEM')
      ? [
          { ma: 'qua_han' as const, ten: 'Quá hạn', so: quaHan?.length },
          { ma: 'hom_nay' as const, ten: 'Hôm nay', so: nay?.length },
        ]
      : []),
    ...(coQuyen('BV_DUYET')
      ? [{ ma: 'cho_duyet' as const, ten: 'Chờ duyệt', so: duyet.data?.rows.length }]
      : []),
  ];
  if (!tabs.length) return null;
  const chon = tabs.some((t) => t.ma === tab) ? tab : tabs[0]!.ma;
  return (
    <The ten="Việc cần làm">
      <div className="tab" role="group" aria-label="Lọc việc cần làm">
        {tabs.map((t) => (
          <button
            key={t.ma}
            type="button"
            aria-pressed={chon === t.ma}
            onClick={() => setTab(t.ma)}
          >
            {t.ten}
            <em>{t.so ?? '…'}</em>
          </button>
        ))}
      </div>
      {chon === 'cho_duyet' ? (
        <Tai q={duyet}>
          {(d) => (
            <>
              <Bang
                moTa="Việc chờ bạn duyệt"
                rong="Không có việc nào đang chờ bạn duyệt."
                rows={d.rows.slice(0, 10)}
                cot={[
                  {
                    ten: 'Việc',
                    o: (v) => <Link href={`/tasks/${v.id}`}>{v.tieu_de ?? v.code}</Link>,
                  },
                  { ten: 'Khách', o: (v) => v.ten_khach_hang ?? '—' },
                  { ten: 'Người làm', o: (v) => v.ten_nguoi_thuc_hien ?? '—' },
                  { ten: 'Hạn duyệt', o: (v) => ngay(v.han_duyet) },
                ]}
              />
              {d.rows.length ? <Link href="/work-board/review">Mở hàng chờ duyệt</Link> : null}
            </>
          )}
        </Tai>
      ) : viec ? (
        <BangViec rows={(chon === 'qua_han' ? quaHan! : nay!).slice(0, 10)} />
      ) : (
        <p className="mo" role="status">
          Đang tải…
        </p>
      )}
    </The>
  );
}

const THAO_TAC = [
  { href: '/receivables', ten: 'Thu phí, lập phí', quyen: 'CN_XEM' },
  { href: '/dunning', ten: 'Nhắc nợ khách', quyen: 'CN_XEM' },
  { href: '/quotes/new', ten: 'Soạn báo giá mới', quyen: 'HD_SUA' },
  { href: '/work-board', ten: 'Mở bảng việc tháng', quyen: 'KH_XEM' },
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
