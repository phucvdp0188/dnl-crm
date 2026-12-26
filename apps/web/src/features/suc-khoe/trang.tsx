'use client';

/**
 * Menu 36 và phần cảnh báo sao lưu của menu 33 (`/v1/system-health`, `CAIDAT`). Chỉ đọc. Hai phép kiểm nặng
 * chỉ chạy khi bấm nút.
 */
import { useMutation, useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useState } from 'react';
import { Bang, LoiHop, Nhan, Tai, The, TieuDe, Truong, type MauNhan } from '../../components/ui';
import { api, lay, type LoiApi } from '../../lib/api';
import { thoiDiem } from '../../lib/dinh-dang';
import { useQuyen } from '../../lib/hooks';
import type { S } from '../../lib/kieu';
import { KhongCoQuyen } from '../bang-viec/chung';
import { dungLuong, duongBanGhi } from './quy-tac';

type TongQuan = S['SystemHealth'];
type TepLoi = S['FileChecks']['loi'][number];

const SAO_LUU: Record<S['BackupStatus']['trang_thai'], { nhan: string; mau: MauNhan }> = {
  ok: { nhan: 'Bình thường', mau: 'tot' },
  loi: { nhan: 'Lỗi', mau: 'xau' },
  qua_han: { nhan: 'Quá hạn', mau: 'xau' },
  chua_ghi_nhan: { nhan: 'Chưa ghi nhận', mau: 'thuong' },
};

const LOAI_SAO_LUU = { db: 'Cơ sở dữ liệu', tep: 'Tệp đính kèm' } as const;

const CONG_TAC: Record<keyof TongQuan['cong_tac_job'], string> = {
  lap_phi: 'Lập phí định kỳ',
  sinh_viec: 'Sinh việc định kỳ',
  nhac_bao_cao: 'Nhắc hạn báo cáo',
  nhac_gia_han: 'Nhắc gia hạn',
  nhac_hddt: 'Nhắc mua hóa đơn điện tử',
  nhac_bao_cao_nv: 'Nhắc nộp báo cáo công việc',
};

const CHE_DO: Record<string, string> = {
  tat: 'Tắt',
  gia: 'Giả lập (không gửi thật)',
  danh_sach: 'Chỉ gửi theo danh sách',
  that: 'Gửi thật',
};

function SaoLuu({ s }: { s: TongQuan['sao_luu'] }) {
  const loai = Object.keys(LOAI_SAO_LUU) as (keyof typeof LOAI_SAO_LUU)[];
  const hong = loai.filter((l) => s[l].trang_thai === 'loi' || s[l].trang_thai === 'qua_han');
  return (
    <The ten="Sao lưu">
      {hong.length ? (
        <p role="alert" className="bao loi">
          Sao lưu {hong.map((l) => LOAI_SAO_LUU[l].toLowerCase()).join(', ')} đang lỗi hoặc đã quá
          36 giờ chưa thành công. Kiểm tra máy chủ theo sổ vận hành.
        </p>
      ) : null}
      <Bang
        moTa="Trạng thái sao lưu"
        rows={loai.map((l) => ({ id: l, ...s[l] }))}
        cot={[
          { ten: 'Loại', o: (r) => LOAI_SAO_LUU[r.id] },
          {
            ten: 'Trạng thái',
            o: (r) => <Nhan mau={SAO_LUU[r.trang_thai].mau}>{SAO_LUU[r.trang_thai].nhan}</Nhan>,
          },
          { ten: 'Lần chạy cuối', o: (r) => thoiDiem(r.lan_cuoi) },
          { ten: 'Thành công cuối', o: (r) => thoiDiem(r.thanh_cong_cuoi) },
        ]}
      />
    </The>
  );
}

function MayChu({ d }: { d: TongQuan }) {
  return (
    <>
      <The ten="Máy chủ">
        <dl className="truong">
          <Truong ten="Phiên bản">{d.phien_ban}</Truong>
          <Truong ten="Dung lượng cơ sở dữ liệu">{dungLuong(d.database.dung_luong_byte)}</Truong>
          <Truong ten="Số migration">{d.database.so_migration}</Truong>
          <Truong ten="Redis">
            {d.redis === 'ok' ? 'Bình thường' : <Nhan mau="xau">Lỗi</Nhan>}
          </Truong>
          <Truong ten="Kho tệp">{d.kho_tep ? 'Đã cấu hình' : 'Chưa cấu hình'}</Truong>
          <Truong ten="Theo dõi lỗi (Sentry)">{d.sentry ? 'Bật' : 'Tắt'}</Truong>
          <Truong ten="Chế độ email">{CHE_DO[d.email_che_do]}</Truong>
          <Truong ten="Chế độ Zalo">{CHE_DO[d.zalo_che_do]}</Truong>
          <Truong ten="Tin đang chờ gửi">{d.tin_di.dang_cho}</Truong>
          <Truong ten="Tin lỗi trong 7 ngày">{d.tin_di.loi_7_ngay}</Truong>
        </dl>
        <p>
          <Link href="/settings/outbox">Mở hàng đợi tin đi</Link>
        </p>
      </The>
      <The ten="Job hằng ngày">
        {d.job_hang_ngay.qua_han ? (
          <p role="alert" className="bao loi">
            Job hằng ngày đã quá 36 giờ chưa chạy lại.
          </p>
        ) : null}
        <dl className="truong">
          <Truong ten="Lần chạy cuối">
            {d.job_hang_ngay.lan_cuoi ? thoiDiem(d.job_hang_ngay.lan_cuoi) : 'Chưa ghi nhận'}
          </Truong>
          <Truong ten="Bước lỗi">{d.job_hang_ngay.buoc_loi.join(', ') || 'Không có'}</Truong>
          {(Object.keys(CONG_TAC) as (keyof typeof CONG_TAC)[]).map((k) => (
            <Truong key={k} ten={CONG_TAC[k]}>
              {d.cong_tac_job[k] ? <Nhan mau="tot">Bật</Nhan> : <Nhan>Tắt</Nhan>}
            </Truong>
          ))}
        </dl>
      </The>
      <The ten="Bảng nhiều dòng nhất">
        <p className="mo">Số dòng là ước tính của Postgres.</p>
        <Bang
          moTa="Bảng nhiều dòng nhất"
          toiDa={5}
          rows={d.database.bang.map((b) => ({ id: b.ten, ...b }))}
          cot={[
            { ten: 'Bảng', o: (r) => r.ten },
            { ten: 'Số dòng', so: true, o: (r) => r.so_dong.toLocaleString('vi-VN') },
          ]}
        />
      </The>
    </>
  );
}

function KiemDuLieu() {
  const q = useQuery({
    queryKey: ['system-health', 'data-checks'],
    queryFn: () => lay(api.GET('/v1/system-health/data-checks')),
    enabled: false,
    gcTime: 0,
  });
  return (
    <The ten="Kiểm dữ liệu">
      <p className="mo">Chỉ đọc: mở bản ghi lỗi để sửa ở màn thường.</p>
      <button type="button" disabled={q.isFetching} onClick={() => void q.refetch()}>
        {q.isFetching ? 'Đang kiểm…' : q.data ? 'Kiểm lại' : 'Kiểm dữ liệu'}
      </button>
      <LoiHop loi={q.error} />
      {q.data ? (
        <>
          <p role="status" className="mo">
            {q.data.nhom.length ? `${q.data.nhom.length} nhóm cần xem` : 'Không phát hiện lỗi'},
            kiểm lúc {thoiDiem(q.data.kiem_luc)}.
          </p>
          {q.data.nhom.map((n) => (
            <details key={n.ma} className="gap-o">
              <summary>
                <span>
                  {n.ten} ({n.so})
                </span>
                <Nhan mau={n.muc === 'cao' ? 'xau' : 'canh'}>
                  {n.muc === 'cao' ? 'Cao' : 'Trung bình'}
                </Nhan>
              </summary>
              <ul>
                {n.vi_du.map((v) => {
                  const duong = duongBanGhi(v.doi_tuong, v.id);
                  const ten = [v.ma, v.ten].filter(Boolean).join(' · ') || v.id;
                  return (
                    <li key={`${v.doi_tuong}-${v.id}`}>
                      {duong ? <Link href={duong}>{ten}</Link> : `${ten} (${v.doi_tuong})`}
                    </li>
                  );
                })}
              </ul>
              {n.so > n.vi_du.length && n.vi_du.length ? (
                <p className="mo">
                  Chỉ hiện {n.vi_du.length} trên {n.so}.
                </p>
              ) : null}
            </details>
          ))}
        </>
      ) : null}
    </The>
  );
}

function DoiChieuTep() {
  const [kq, setKq] = useState<{ so: number; loi: TepLoi[]; xong: boolean } | null>(null);
  // Gọi hết các lô; lỗi giữa chừng thì giữ số đã kiểm và báo lỗi.
  const m = useMutation<void, LoiApi>({
    mutationFn: async () => {
      let cursor: string | undefined;
      let so = 0;
      const loi: TepLoi[] = [];
      do {
        const lo = await lay(
          api.GET('/v1/system-health/file-checks', {
            params: { query: cursor ? { cursor } : {} },
          }),
        );
        so += lo.so_da_kiem;
        loi.push(...lo.loi);
        cursor = lo.next_cursor ?? undefined;
        setKq({ so, loi: [...loi], xong: !cursor });
      } while (cursor);
    },
  });
  return (
    <The ten="Đối chiếu tệp với kho">
      <p className="mo">Chỉ đọc: tìm tệp đã mất hoặc lệch kích thước trong kho.</p>
      <button
        type="button"
        disabled={m.isPending}
        onClick={() => {
          setKq(null);
          m.mutate();
        }}
      >
        {m.isPending ? 'Đang đối chiếu…' : 'Đối chiếu tệp'}
      </button>
      <LoiHop loi={m.error} />
      {kq ? (
        <>
          <p role="status" className="mo">
            Đã kiểm {kq.so} tệp, {kq.loi.length} tệp lỗi
            {kq.xong ? '.' : m.error ? ' (chưa kiểm hết).' : ', đang kiểm tiếp…'}
          </p>
          {kq.loi.length ? (
            <Bang
              moTa="Tệp lỗi"
              rows={kq.loi}
              cot={[
                { ten: 'Tên tệp', o: (r) => r.ten_goc },
                { ten: 'Loại', o: (r) => r.loai },
                { ten: 'Lỗi', o: (r) => (r.loi === 'mat' ? 'Mất tệp' : 'Lệch kích thước') },
                { ten: 'Bản ghi', o: (r) => r.doi_tuong_id },
              ]}
            />
          ) : null}
        </>
      ) : null}
    </The>
  );
}

function NoiDung() {
  const q = useQuery({
    queryKey: ['system-health'],
    queryFn: () => lay(api.GET('/v1/system-health')),
  });
  return (
    <>
      <Tai q={q}>
        {(d) => (
          <>
            <SaoLuu s={d.sao_luu} />
            <MayChu d={d} />
          </>
        )}
      </Tai>
      <KiemDuLieu />
      <DoiChieuTep />
    </>
  );
}

export function TrangSucKhoe() {
  const coQuyen = useQuyen();
  return (
    <>
      <TieuDe ten="Sức khỏe hệ thống" phu="Máy chủ, job hằng ngày, sao lưu và kiểm tra dữ liệu." />
      {coQuyen('CAIDAT') ? <NoiDung /> : <KhongCoQuyen viec="xem sức khỏe hệ thống" />}
    </>
  );
}
