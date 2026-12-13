'use client';

/**
 * Tổng quan, ghép từ các API danh sách (chưa có endpoint tổng hợp). Số đếm tối đa một trang 200
 * dòng, nhiều hơn thì hiện "200+". Người xem được nhóm hoặc công ty có thêm dải tiêu đề quản lý.
 */
import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { LoiHop, TieuDe } from '../../components/ui';
import { api, lay } from '../../lib/api';
import { homNay, ngay } from '../../lib/dinh-dang';
import { useGiaoDien } from '../../lib/giao-dien';
import { useMe, useQuyen } from '../../lib/hooks';
import {
  KhoiKhoiLuong,
  KhoiPheu,
  KhoiPhiTheoKy,
  KhoiThaoTac,
  KhoiTuoiNo,
  KhoiViec,
  useTuoiNo,
} from './khoi';
import { GIAI_DOAN_DA_DONG, tien_gon } from './quy-tac';

const dem = (t: { rows: unknown[]; next_cursor: string | null } | undefined) =>
  t ? `${t.rows.length}${t.next_cursor ? '+' : ''}` : '…';

function SoLieu({
  href,
  ten,
  so,
  phu,
  mau,
}: {
  href: string;
  ten: string;
  so: string;
  phu?: string;
  /** Tô màu số ở mẫu A. */
  mau?: 'xau' | 'tot';
}) {
  return (
    <Link href={href} className={mau ? `the ${mau}` : 'the'}>
      <span className="mo">{ten}</span>
      <b>{so}</b>
      {phu ? <small className="mo">{phu}</small> : null}
    </Link>
  );
}

export function TongQuan() {
  const me = useMe();
  const coQuyen = useQuyen();
  const viec = useQuery({
    queryKey: ['tasks', 'tong-quan'],
    queryFn: () =>
      lay(api.GET('/v1/tasks', { params: { query: { cua_toi: 'true', mo: 'true', limit: 200 } } })),
    enabled: coQuyen('KH_XEM'),
  });
  const coHoi = useQuery({
    queryKey: ['leads', 'tong-quan'],
    queryFn: () => lay(api.GET('/v1/leads', { params: { query: {} } })),
    enabled: coQuyen('CO_HOI'),
  });
  const choGui = useQuery({
    queryKey: ['quotes', 'tong-quan', 'khach_dong_y'],
    queryFn: () =>
      lay(api.GET('/v1/quotes', { params: { query: { trang_thai: 'khach_dong_y', limit: 200 } } })),
    enabled: coQuyen('HD_XEM'),
  });
  const yeuCauSua = useQuery({
    queryKey: ['quotes', 'tong-quan', 'yeu_cau_sua'],
    queryFn: () =>
      lay(api.GET('/v1/quotes', { params: { query: { trang_thai: 'yeu_cau_sua', limit: 200 } } })),
    enabled: coQuyen('HD_XEM'),
  });
  const chuaThu = useQuery({
    queryKey: ['orders', 'tong-quan'],
    queryFn: () =>
      lay(
        api.GET('/v1/orders', {
          params: { query: { trang_thai_tt: 'chua_thanh_toan', limit: 200 } },
        }),
      ),
    enabled: coQuyen('DH_XEM'),
  });
  const coCongNo = coQuyen('CN_XEM');
  const no = useTuoiNo(coCongNo);
  const quanLy = coQuyen('BV_XEMCTY') || coQuyen('BV_XEMNHOM');
  const mauA = useGiaoDien() === 'a';

  const quaHan = viec.data?.rows.filter((v) => v.qua_han).length;
  const tong = coHoi.data?.tong as Record<string, { so: number; gia_tri: number }> | undefined;
  const dangMo = coHoi.data?.giai_doan.filter((g) => !GIAI_DOAN_DA_DONG.includes(g));
  const congDangMo = (k: 'so' | 'gia_tri') =>
    dangMo?.reduce((s, g) => s + (tong?.[g]?.[k] ?? 0), 0);
  const loi = viec.error ?? coHoi.error ?? choGui.error ?? yeuCauSua.error ?? chuaThu.error;
  const soNo = (v: number) => (no.du ? tien_gon(v) : '…');

  const theViec = (
    <>
      {coQuyen('KH_XEM') ? (
        <SoLieu
          href="/tasks?loc=qua_han"
          ten="Việc quá hạn"
          so={quaHan === undefined ? '…' : String(quaHan)}
          phu="của tôi"
          mau={quaHan ? 'xau' : undefined}
        />
      ) : null}
    </>
  );
  const theNo = (
    <>
      {coCongNo ? (
        <>
          <SoLieu
            href="/receivables"
            ten="Còn phải thu"
            so={soNo(no.con_lai)}
            phu={no.du ? `${no.so_dong} khoản đang mở` : undefined}
          />
          <SoLieu
            href="/dunning"
            ten="Nợ quá hạn"
            mau={no.tre_so_dong ? 'xau' : undefined}
            so={soNo(no.tre_con_lai)}
            phu={no.du ? `${no.tre_so_dong} khoản cần nhắc` : undefined}
          />
        </>
      ) : null}
    </>
  );
  const theCoHoi = (
    <>
      {coQuyen('CO_HOI') ? (
        <SoLieu
          href="/leads"
          ten="Cơ hội đang mở"
          mau="tot"
          so={tong ? tien_gon(congDangMo('gia_tri')!) : '…'}
          phu={tong ? `${congDangMo('so')} cơ hội` : undefined}
        />
      ) : null}
    </>
  );
  const pheu = coHoi.data && tong ? <KhoiPheu giaiDoan={coHoi.data.giai_doan} tong={tong} /> : null;

  return (
    <div className={quanLy && !mauA ? 'tong-quan quan-ly' : 'tong-quan'}>
      <div className="dau-tong-quan">
        <TieuDe ten="Tổng quan" phu={`Xin chào, ${me.ho_ten}. Hôm nay ${ngay(homNay())}.`} />
      </div>
      <LoiHop loi={loi ?? no.loi} />
      <div className="so-lieu so-chinh">
        {mauA ? (
          <>
            {theViec}
            {theNo}
            {theCoHoi}
          </>
        ) : (
          <>
            {theNo}
            {theCoHoi}
            {theViec}
          </>
        )}
      </div>
      <div className="so-lieu so-phu">
        {coQuyen('KH_XEM') ? (
          <SoLieu href="/tasks" ten="Việc của tôi đang mở" so={dem(viec.data)} />
        ) : null}
        {coQuyen('HD_XEM') ? (
          <>
            <SoLieu
              href="/quotes?trang_thai=khach_dong_y"
              ten="Khách đã đồng ý, chờ chấp nhận"
              so={dem(choGui.data)}
            />
            <SoLieu
              href="/quotes?trang_thai=yeu_cau_sua"
              ten="Khách yêu cầu sửa báo giá"
              so={dem(yeuCauSua.data)}
            />
          </>
        ) : null}
        {coQuyen('DH_XEM') ? (
          <SoLieu
            href="/orders?trang_thai_tt=chua_thanh_toan"
            ten="Đơn chưa thu tiền"
            so={dem(chuaThu.data)}
          />
        ) : null}
      </div>
      {mauA ? (
        <>
          <div className="hang-hai">
            {coCongNo ? <KhoiPhiTheoKy /> : null}
            {pheu}
          </div>
          <KhoiViec viec={viec.data?.rows} />
          <div className="hang-hai">
            {coCongNo ? <KhoiTuoiNo no={no} /> : null}
            <KhoiThaoTac />
          </div>
        </>
      ) : (
        <>
          {coCongNo ? (
            <div className="hang-hai">
              <KhoiPhiTheoKy />
              <KhoiTuoiNo no={no} />
            </div>
          ) : null}
          <div className="hang-hai">
            <KhoiViec viec={viec.data?.rows} />
            <div className="cot-phu">
              {pheu}
              <KhoiThaoTac />
            </div>
          </div>
        </>
      )}
      {quanLy ? <KhoiKhoiLuong /> : null}
    </div>
  );
}
