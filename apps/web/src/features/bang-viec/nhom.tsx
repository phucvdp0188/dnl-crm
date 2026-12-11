'use client';

/** Tab Nhóm và Toàn công ty: điểm theo nhân viên, khách cần chú ý, chốt điểm tháng. */
import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useState } from 'react';
import {
  Bang,
  Form,
  Nhan,
  NutHop,
  Tai,
  The,
  ThongBaoTot,
  TieuDe,
  type Cot,
} from '../../components/ui';
import { api, lay } from '../../lib/api';
import { useGhi, useNhanVien, useQuyen } from '../../lib/hooks';
import type { S } from '../../lib/kieu';
import { ChonThang, KhongCoQuyen, kyNay, TabBangViec, useThamSo } from './chung';
import { diemSo, tenKy } from './quy-tac';

type Dong = S['DongNhanVienBangViec'];

function ChotDiem({ ky }: { ky: string }) {
  const [kq, setKq] = useState<S['CloseMonthResult'] | null>(null);
  const chot = useGhi(
    (body: S['CloseMonth'], khoa) =>
      lay(
        api.POST('/v1/work-board:close-month', {
          params: { header: { 'Idempotency-Key': khoa } },
          body,
        }),
      ),
    setKq,
  );
  const daQua = ky < kyNay();
  return (
    <>
      {kq && kq.ky === ky ? (
        <ThongBaoTot>
          Đã chốt điểm tháng {tenKy(ky)} cho {kq.da_chot} người
          {kq.da_co ? `; ${kq.da_co} người đã chốt từ trước` : ''}.
        </ThongBaoTot>
      ) : null}
      {daQua ? (
        <NutHop nut="Chốt điểm tháng" ten={`Chốt điểm tháng ${tenKy(ky)}`}>
          {(dong) => (
            <Form
              nut="Xác nhận chốt"
              dangGui={chot.isPending}
              loi={chot.error}
              onGui={() => chot.mutate({ ky }, { onSuccess: dong })}
            >
              <p className="rong">
                Ghi điểm tháng {tenKy(ky)} cho mọi nhân viên có khách trong phạm vi của bạn. Điểm đã
                chốt không đổi khi dữ liệu đổi và chưa có chức năng bỏ chốt.
              </p>
            </Form>
          )}
        </NutHop>
      ) : (
        <>
          <button type="button" disabled>
            Chốt điểm tháng
          </button>
          <small className="mo">Chỉ chốt tháng đã qua.</small>
        </>
      )}
    </>
  );
}

function cotNhanVien(ky: string, nhom: S['NhomBangViec'][]): Cot<Dong & { id: string }>[] {
  return [
    {
      ten: 'Nhân viên',
      o: (r) => (
        <>
          <Link href={`/work-board?ky=${ky}&nhan_vien_id=${r.nhan_vien_id}`}>{r.ho_ten}</Link>{' '}
          {r.la_quan_ly ? <Nhan>Quản lý</Nhan> : null}
        </>
      ),
    },
    { ten: 'Khách', o: (r) => r.so_khach, so: true },
    ...nhom.map((g) => ({
      ten: g.ten,
      o: (r: Dong) => {
        const x = r.nhom[g.id];
        if (!x || !x.tong) return '—';
        return `${x.xong}/${x.tong}${x.fail ? ` · trễ ${x.fail}` : ''}`;
      },
      so: true,
    })),
    { ten: 'Quá hạn', o: (r) => r.qua_han, so: true },
    {
      ten: 'Điểm',
      o: (r) =>
        `${diemSo(r.diem)}${r.xep_loai ? ` (${r.xep_loai})` : ''}${r.tam_tinh ? ' tạm tính' : ''}`,
      so: true,
    },
  ];
}

const dongNhanVien = (ds: Dong[]) => ds.map((r) => ({ ...r, id: r.nhan_vien_id }));

function ChuY({ rows }: { rows: S['KhachCanChuY'][] }) {
  const nhanVien = useNhanVien();
  const ten = (id: string) => nhanVien.find((u) => u.id === id)?.ho_ten ?? '—';
  return (
    <The ten="Khách cần chú ý">
      <Bang
        moTa="Khách cần chú ý"
        rong="Không có khách nào cần chú ý."
        rows={rows.map((r) => ({ ...r, id: `${r.khach_hang_id}-${r.nhan_vien_id}` }))}
        cot={[
          {
            ten: 'Khách',
            o: (r) => <Link href={`/customers/${r.khach_hang_id}`}>{r.ten_khach_hang}</Link>,
          },
          { ten: 'Phụ trách', o: (r) => ten(r.nhan_vien_id) },
          { ten: 'Lý do', o: (r) => r.ly_do.join('; ') },
          { ten: 'Quá hạn', o: (r) => r.qua_han, so: true },
        ]}
      />
    </The>
  );
}

function Nhom({ ky }: { ky: string }) {
  const q = useQuery({
    queryKey: ['work-board', 'team', ky],
    queryFn: () => lay(api.GET('/v1/work-board/team', { params: { query: { ky } } })),
  });
  return (
    <Tai q={q}>
      {(d) => (
        <>
          {d.cho_duyet.length ? (
            <p className="bao" role="note">
              <Link href="/work-board/review">{d.cho_duyet.length} việc đang chờ bạn duyệt</Link>
            </p>
          ) : null}
          <The ten="Nhân viên">
            <Bang
              moTa="Điểm theo nhân viên"
              rong="Không có nhân viên nào có khách trong tháng này."
              rows={dongNhanVien(d.hang)}
              cot={cotNhanVien(ky, d.nhom)}
            />
          </The>
          <ChuY rows={d.chu_y} />
        </>
      )}
    </Tai>
  );
}

function ToanCongTy({ ky }: { ky: string }) {
  const q = useQuery({
    queryKey: ['work-board', 'company', ky],
    queryFn: () => lay(api.GET('/v1/work-board/company', { params: { query: { ky } } })),
  });
  return (
    <Tai q={q}>
      {(d) => (
        <>
          {d.doi.map((doi) => (
            <The
              key={doi.truong_nhom_id}
              ten={doi.ten}
              hanhDong={<span>Điểm trung bình: {diemSo(doi.diem)}</span>}
            >
              <Bang
                moTa={doi.ten}
                rows={dongNhanVien(doi.thanh_vien)}
                cot={cotNhanVien(ky, d.nhom)}
              />
            </The>
          ))}
          {d.doi.length ? null : <p className="mo">Không có dữ liệu cho tháng này.</p>}
          <ChuY rows={d.chu_y} />
        </>
      )}
    </Tai>
  );
}

function Trang({ congTy }: { congTy: boolean }) {
  const coQuyen = useQuyen();
  const { ky, dat } = useThamSo();
  const thang = ky || kyNay();
  const duoc = coQuyen(congTy ? 'BV_XEMCTY' : 'BV_XEMNHOM');
  const ten = congTy ? 'Bảng việc toàn công ty' : 'Bảng việc của nhóm';
  return (
    <>
      <TieuDe ten={ten} phu={`Tháng ${tenKy(thang)}`}>
        {duoc && coQuyen('BV_CHOT') ? <ChotDiem ky={thang} /> : null}
      </TieuDe>
      <TabBangViec ky={ky} />
      {duoc ? (
        <>
          <div className="loc">
            <ChonThang ky={thang} doi={(v) => dat({ ky: v })} />
          </div>
          {congTy ? <ToanCongTy ky={thang} /> : <Nhom ky={thang} />}
        </>
      ) : (
        <KhongCoQuyen viec={congTy ? 'xem toàn công ty' : 'xem bảng việc của nhóm'} />
      )}
    </>
  );
}

export const TrangNhom = () => <Trang congTy={false} />;
export const TrangToanCongTy = () => <Trang congTy />;
