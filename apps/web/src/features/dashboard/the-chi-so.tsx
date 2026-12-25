'use client';

/** Thẻ chỉ số tức thời của Tổng quan: gom nhóm, bấm mở danh sách đúng bộ lọc. Khóa thiếu (thiếu quyền) thì ẩn. */
import Link from 'next/link';
import { The } from '../../components/ui';
import type { S } from '../../lib/kieu';
import { duongDanThe } from './bo-loc';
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

/** Bốn thẻ nổi lên đầu trang; thẻ thiếu quyền (API không trả) thì lấy thẻ dự phòng. */
const UU_TIEN = ['viec_qua_han', 'cong_no_con_lai', 'cong_no_qua_han', 'bc_cho_toi_duyet'];
const DU_PHONG = ['viec_hom_nay', 'tin_chua_doc', 'bc_tra_ve'];

function khoaDau(the: Record<string, The_>): string[] {
  const ds = UU_TIEN.filter((k) => the[k]);
  for (const k of DU_PHONG) if (ds.length < UU_TIEN.length && the[k]) ds.push(k);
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

/** Dải bốn ô số lớn ở đầu trang. */
export function TheDau({ the }: { the: Record<string, The_> }) {
  const ds = khoaDau(the);
  if (!ds.length) return null;
  return (
    <div className="so-lieu so-dau">
      {ds.map((k) => {
        const d = TAT_CA.find((x) => x.khoa === k)!;
        return <Mot key={k} d={d} the={the[k]!} />;
      })}
    </div>
  );
}

/** Các nhóm chỉ số còn lại, mỗi chỉ số một hàng; chỉ số bằng 0 xếp cuối và mờ đi. */
export function CanChuY({ the }: { the: Record<string, The_> }) {
  const dau = new Set(khoaDau(the));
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
