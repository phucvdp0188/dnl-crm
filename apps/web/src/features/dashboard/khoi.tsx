'use client';

/** Các khối của trang tổng quan. Biểu đồ nhận số của `GET /v1/overview`; API trả null thì trang không vẽ. */
import Link from 'next/link';
import { The } from '../../components/ui';
import { luaChon, tien } from '../../lib/dinh-dang';
import { useQuyen } from '../../lib/hooks';
import type { S } from '../../lib/kieu';
import { GIAI_DOAN_DA_DONG, phan_tram, tien_gon } from './quy-tac';

type BieuDo = S['Overview']['bieu_do'];
export type PhiTheoKy = NonNullable<BieuDo['phi_theo_ky']>;
export type TuoiNo = NonNullable<BieuDo['tuoi_no']>;
export type CoHoiTheoGiaiDoan = NonNullable<BieuDo['co_hoi_theo_giai_doan']>;

/**
 * Tuổi nợ là thang thứ tự: trong hạn màu chính, ba mức trễ là một màu đỏ đậm dần (đọc được cả khi mù màu), mỗi bước
 * đạt tương phản ít nhất 3:1 với nền thẻ ở sáng và tối.
 */
const TUOI: Record<TuoiNo[number]['ma'], { ten: string; mau: string }> = {
  trong_han: { ten: 'Trong hạn', mau: 'var(--pri)' },
  '1_30_ngay': { ten: '1–30 ngày', mau: 'color-mix(in srgb, var(--bad) 68%, var(--card))' },
  '31_60_ngay': { ten: '31–60 ngày', mau: 'var(--bad)' },
  tren_60_ngay: { ten: 'Trên 60 ngày', mau: 'color-mix(in srgb, var(--bad) 55%, var(--ink))' },
};

/** Còn phải thu tại hôm nay theo tuổi nợ (`bieu_do.tuoi_no`, theo bộ lọc Tổng quan). */
export function KhoiTuoiNo({ no }: { no: TuoiNo }) {
  return (
    <The ten="Tuổi nợ">
      <div className="thanh-chong" aria-hidden="true">
        {no.map((p) => (
          <i key={p.ma} style={{ flexGrow: p.con_lai, background: TUOI[p.ma].mau }} />
        ))}
      </div>
      <ul className="chu-giai">
        {no.map((p) => (
          <li key={p.ma}>
            <i aria-hidden="true" style={{ background: TUOI[p.ma].mau }} />
            <span>{TUOI[p.ma].ten}</span>
            <b>{tien(p.con_lai)}</b>
          </li>
        ))}
      </ul>
    </The>
  );
}

/** Phí phát sinh và đã thu 6 tháng (`bieu_do.phi_theo_ky`). */
export function KhoiPhiTheoKy({ ds }: { ds: PhiTheoKy }) {
  const dinh = Math.max(0, ...ds.map((d) => d.phat_sinh));
  return (
    <The
      ten="Phí theo kỳ và phần đã thu"
      hanhDong={
        <span className="chu-thich" aria-hidden="true">
          <i className="phat-sinh" /> Phát sinh <i className="da-thu" /> Đã thu của kỳ
        </span>
      }
    >
      {!dinh ? (
        <p className="mo">Chưa có phí phát sinh trong 6 tháng này.</p>
      ) : (
        <>
          <div className="cot-doi" aria-hidden="true">
            {ds.map((d) => (
              <div key={d.ky} title={`Phát sinh ${tien(d.phat_sinh)}, đã thu ${tien(d.da_thu)}`}>
                <div className="cap">
                  {[d.phat_sinh, d.da_thu].map((v, i) => (
                    // Kỳ bằng 0 không vẽ viền, để không hiện thành một vạch như có tiền.
                    <span
                      key={i}
                      style={{ height: `${phan_tram(v, dinh)}%`, borderWidth: v ? undefined : 0 }}
                    />
                  ))}
                </div>
                <b>{tien_gon(d.da_thu)}</b>
                <small>T{Number(d.ky.slice(5))}</small>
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
                <tr key={d.ky}>
                  <th scope="row">{d.ky}</th>
                  <td>{tien(d.phat_sinh)}</td>
                  <td>{tien(d.da_thu)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </The>
  );
}

/** Mọi giai đoạn theo thứ tự danh mục; giai đoạn API không trả dòng nào là 0. */
export function KhoiPheu({ ds }: { ds: CoHoiTheoGiaiDoan }) {
  const theo = new Map(ds.map((d) => [d.giai_doan, d]));
  const dong = luaChon('GD_CH').map((g) => ({
    ...g,
    so: theo.get(g.ma)?.so ?? 0,
    gia_tri: theo.get(g.ma)?.gia_tri ?? 0,
  }));
  const dinh = Math.max(...dong.map((d) => d.gia_tri));
  return (
    <The ten="Cơ hội theo giai đoạn">
      <ul className="pheu">
        {dong.map((d) => (
          <li key={d.ma}>
            <Link href="/leads">
              <span>
                {d.nhan} · {d.so}
              </span>
              <span className="vach" aria-hidden="true">
                {GIAI_DOAN_DA_DONG.includes(d.ma) ? null : (
                  <i style={{ width: `${phan_tram(d.gia_tri, dinh)}%` }} />
                )}
              </span>
              <b>{tien_gon(d.gia_tri)}</b>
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
