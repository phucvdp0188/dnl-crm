'use client';

/** Thẻ chỉ số tức thời của Tổng quan: gom nhóm, bấm mở danh sách đúng bộ lọc. Khóa thiếu (thiếu quyền) thì ẩn. */
import Link from 'next/link';
import { DuongXuHuong } from '../../components/duong-xu-huong';
import { The } from '../../components/ui';
import type { S } from '../../lib/kieu';
import { duongDanThe, huongDoi, nhanPhanTram } from './bo-loc';
import type { PhiTheoKy } from './khoi';
import { tien_gon } from './quy-tac';

type The_ = S['OverviewCard'];

interface Dinh {
  khoa: string;
  ten: string;
  /** Số tiền (VND) thay vì số dòng. */
  tien?: boolean;
  /** Tô đỏ khi lớn hơn 0. */
  xau?: boolean;
}

const NHOM: { ten: string; the: Dinh[] }[] = [
  {
    ten: 'Công việc',
    the: [
      { khoa: 'viec_qua_han', ten: 'Việc quá hạn', xau: true },
      { khoa: 'viec_hom_nay', ten: 'Việc đến hạn hôm nay' },
      { khoa: 'viec_7_ngay', ten: 'Việc hạn trong 7 ngày tới' },
    ],
  },
  {
    ten: 'Trao đổi',
    the: [{ khoa: 'tin_chua_doc', ten: 'Tin khách chưa đọc', xau: true }],
  },
  {
    ten: 'Nhập liệu PMKT',
    the: [
      { khoa: 'pmkt_tre', ten: 'Tháng nhập liệu trễ hạn', xau: true },
      { khoa: 'pmkt_cho_khoa', ten: 'Chờ khóa sổ quá hạn', xau: true },
      { khoa: 'pmkt_phan_mem', ten: 'Khách có cảnh báo phần mềm kế toán' },
    ],
  },
  {
    ten: 'Báo cáo',
    the: [
      { khoa: 'bc_cho_toi_duyet', ten: 'Báo cáo chờ tôi duyệt' },
      { khoa: 'bc_cho_xac_nhan', ten: 'Chờ quản lý xác nhận' },
      { khoa: 'bc_tra_ve', ten: 'Báo cáo bị trả về', xau: true },
      { khoa: 'bc_cho_khach', ten: 'Báo cáo chờ khách duyệt' },
      { khoa: 'bc_cho_chap_nhan', ten: 'Đã nộp, chờ cơ quan chấp nhận' },
      { khoa: 'bc_cho_chap_nhan_tre', ten: 'Chờ chấp nhận từ hôm qua', xau: true },
    ],
  },
  {
    ten: 'Tài chính',
    the: [
      { khoa: 'cong_no_con_lai', ten: 'Còn phải thu', tien: true },
      { khoa: 'cong_no_qua_han', ten: 'Nợ quá hạn', tien: true, xau: true },
      { khoa: 'cong_no_cho_so_lieu', ten: 'Chờ số liệu hóa đơn' },
      { khoa: 'no_thue', ten: 'Nợ thuế của khách', tien: true },
      { khoa: 'no_bao_hiem', ten: 'Nợ BHXH, KPCĐ của khách', tien: true },
    ],
  },
  {
    ten: 'Hồ sơ khách',
    the: [
      { khoa: 'hd_sap_het_han', ten: 'Hợp đồng sắp hết hạn' },
      { khoa: 'cks_sap_het', ten: 'Chữ ký số sắp hết hạn' },
      { khoa: 'cks_het_han', ten: 'Chữ ký số đã hết hạn', xau: true },
      { khoa: 'hddt_sap_het', ten: 'Khách có hóa đơn điện tử dưới 50 số' },
      { khoa: 'hddt_duoi_10', ten: 'Khách có hóa đơn điện tử dưới 10 số', xau: true },
      { khoa: 'hddt_het_so', ten: 'Khách hết số hóa đơn điện tử', xau: true },
      { khoa: 'chung_tu_thieu', ten: 'Chứng từ chưa nhận, còn thiếu' },
      { khoa: 'dich_vu_sap_het', ten: 'Dịch vụ có hạn sắp hết' },
      { khoa: 'dich_vu_het_han', ten: 'Dịch vụ có hạn đã hết', xau: true },
    ],
  },
  {
    ten: 'Dự án',
    the: [
      { khoa: 'du_an_tre_cam_ket', ten: 'Dự án trễ cam kết', xau: true },
      { khoa: 'du_an_sap_cam_ket', ten: 'Dự án sắp đến hạn cam kết' },
      { khoa: 'don_phap_ly_chua_du_an', ten: 'Đơn pháp lý chưa mở dự án', xau: true },
    ],
  },
];

/**
 * Thẻ tức thời nổi lên đầu trang. Có số liệu doanh thu thì chỉ cần hai thẻ, hai ô còn lại là doanh thu và
 * tiền thu của kỳ; không có (thiếu quyền) thì đủ bốn thẻ tức thời. Thẻ thiếu quyền lấy thẻ dự phòng.
 */
const UU_TIEN = ['viec_qua_han', 'cong_no_con_lai', 'cong_no_qua_han', 'bc_cho_toi_duyet'];
const DU_PHONG = ['viec_hom_nay', 'tin_chua_doc', 'bc_tra_ve'];

type KetQua = S['OverviewKetQua'];
const coKy = (kq: KetQua | undefined): kq is KetQua =>
  !!kq &&
  kq.doanh_thu !== null &&
  kq.doanh_thu !== undefined &&
  kq.tien_thu !== null &&
  kq.tien_thu !== undefined;

function khoaDau(the: Record<string, The_>, kyDay: boolean): string[] {
  const muc = kyDay ? 2 : UU_TIEN.length;
  const ds = UU_TIEN.filter((k) => the[k]).slice(0, muc);
  for (const k of DU_PHONG) if (ds.length < muc && the[k]) ds.push(k);
  return ds;
}

const TAT_CA: Dinh[] = NHOM.flatMap((n) => n.the);

function Mot({ d, the }: { d: Dinh; the: The_ }) {
  const href = duongDanThe(d.khoa, the);
  const lon = d.tien ? tien_gon(the.so) : String(the.so);
  const phu = d.tien && the.so_dong !== undefined ? `${the.so_dong} dòng` : undefined;
  const mau = d.xau && the.so > 0 ? 'the xau' : the.so === 0 ? 'the khong' : 'the';
  const noi = (
    <>
      <span className="mo">{d.ten}</span>
      <b>{lon}</b>
      {phu ? <small className="mo">{phu}</small> : null}
      {href && !the.khop_danh_sach ? <small className="mo">Mở màn liên quan</small> : null}
    </>
  );
  return href ? (
    <Link href={href} className={mau}>
      {noi}
    </Link>
  ) : (
    <div className={mau}>{noi}</div>
  );
}

const MUI = { len: '▲', xuong: '▼', giu: '■' } as const;

/** Ô số của kỳ: có mũi tên so với kỳ trước và đường xu hướng 6 kỳ gần nhất. */
function MotKy({
  ten,
  v,
  truoc,
  pt,
  xu,
}: {
  ten: string;
  v: number;
  truoc: number | null | undefined;
  pt: number | null | undefined;
  xu: number[];
}) {
  const h = huongDoi(pt);
  return (
    <div className="the co-xu-huong">
      <span className="mo">{ten}</span>
      <b>{tien_gon(v)}</b>
      <small className={h === 'len' ? 'doi-len' : h === 'xuong' ? 'doi-xuong' : 'mo'}>
        <span aria-hidden="true">{MUI[h]} </span>
        {nhanPhanTram(pt)} so với kỳ trước
        {truoc !== null && truoc !== undefined ? ` (${tien_gon(truoc)})` : ''}
      </small>
      <DuongXuHuong gt={xu} />
    </div>
  );
}

/** Dải bốn ô số lớn ở đầu trang. */
export function TheDau({
  the,
  kq,
  phi,
}: {
  the: Record<string, The_>;
  kq?: KetQua;
  phi?: PhiTheoKy | null;
}) {
  const ky = coKy(kq);
  const ds = khoaDau(the, ky);
  if (!ds.length && !ky) return null;
  const thu = (k: 'phat_sinh' | 'da_thu') => (phi ?? []).map((p) => p[k]);
  return (
    <div className="so-lieu so-dau">
      {ds.map((k) => {
        const d = TAT_CA.find((x) => x.khoa === k)!;
        return <Mot key={k} d={d} the={the[k]!} />;
      })}
      {ky ? (
        <>
          <MotKy
            ten="Doanh thu kỳ (chưa VAT)"
            v={kq.doanh_thu!}
            truoc={kq.truoc.doanh_thu}
            pt={kq.so_voi_ky_truoc['doanh_thu']}
            xu={thu('phat_sinh')}
          />
          <MotKy
            ten="Tiền thu trong kỳ"
            v={kq.tien_thu!}
            truoc={kq.truoc.tien_thu}
            pt={kq.so_voi_ky_truoc['tien_thu']}
            xu={thu('da_thu')}
          />
        </>
      ) : null}
    </div>
  );
}

/** Các nhóm chỉ số còn lại, mỗi chỉ số một hàng; chỉ số bằng 0 xếp cuối và mờ đi. */
export function CanChuY({ the, kq }: { the: Record<string, The_>; kq?: KetQua }) {
  const dau = new Set(khoaDau(the, coKy(kq)));
  return (
    <>
      {NHOM.map((n) => {
        const co = n.the.filter((d) => the[d.khoa] && !dau.has(d.khoa));
        if (!co.length) return null;
        const xep = [
          ...co.filter((d) => the[d.khoa]!.so > 0),
          ...co.filter((d) => the[d.khoa]!.so === 0),
        ];
        return (
          <The key={n.ten} ten={n.ten}>
            <div className="so-lieu so-phu">
              {xep.map((d) => (
                <Mot key={d.khoa} d={d} the={the[d.khoa]!} />
              ))}
            </div>
          </The>
        );
      })}
    </>
  );
}
