'use client';

/** Xem trước rồi sinh việc định kỳ. Đổi tham số thì bỏ bản xem trước, nên không sinh khác thứ đã xem. */
import { useMutation, useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useState } from 'react';
import { ChonNhanVien } from '../../components/chon';
import {
  Bang,
  CacTruong,
  Form,
  LoiHop,
  NutHop,
  O,
  Tai,
  The,
  ThongBaoTot,
  TieuDe,
  Truong,
} from '../../components/ui';
import { api, lay, type LoiApi } from '../../lib/api';
import { homNay, ngay, nhan } from '../../lib/dinh-dang';
import { useGhi, useMe, useQuyen } from '../../lib/hooks';
import type { S } from '../../lib/kieu';
import { ChonNhieu, ChonNhieuKhach, OTick, TabViecDinhKy } from './chung';
import { bodySinh, LY_DO_MAU, tabViecDinhKy, type ThamSoSinh } from './quy-tac';

type KetQua = S['RecurringResult'];

/** Số dòng việc hiện trên màn hình (hệ cũ cũng xem trước tối đa 300 dòng). */
const TOI_DA = 300;

function KetQuaSinh({ kq }: { kq: KetQua }) {
  return (
    <>
      <The ten={kq.xem_truoc ? 'Xem trước' : 'Đã sinh'}>
        <CacTruong>
          <Truong ten="Ngày chạy">{ngay(kq.ngay)}</Truong>
          <Truong ten="Việc">{kq.so_viec}</Truong>
          <Truong ten="Phiếu báo cáo nháp">{kq.so_bao_cao}</Truong>
          <Truong ten="Mục chứng từ">{kq.so_chung_tu}</Truong>
          <Truong ten="Bỏ qua vì đã có">{kq.bo_qua.da_co}</Truong>
          <Truong ten="Bỏ qua vì khách không khớp">{kq.bo_qua.khong_khop}</Truong>
          <Truong ten="Bỏ qua vì chưa tới ngày">{kq.bo_qua.chua_toi_ngay}</Truong>
        </CacTruong>
        <Bang
          moTa="Theo mẫu việc"
          rows={kq.theo_mau.map((m) => ({ ...m, id: m.mau_id }))}
          rong="Không có mẫu định kỳ nào."
          cot={[
            { ten: 'Mẫu', o: (m) => `${m.code} · ${m.ten_viec}` },
            { ten: 'Kỳ', o: (m) => m.ky ?? '—' },
            { ten: 'Hạn', o: (m) => ngay(m.han) },
            { ten: kq.xem_truoc ? 'Sẽ sinh' : 'Đã sinh', o: (m) => m.so_viec, so: true },
            { ten: 'Đã có', o: (m) => m.da_co, so: true },
            { ten: 'Ghi chú', o: (m) => (m.ly_do ? LY_DO_MAU[m.ly_do] : '') },
          ]}
        />
      </The>
      {kq.viec.length ? (
        <The ten={kq.xem_truoc ? 'Việc sẽ sinh' : 'Việc vừa sinh'}>
          {kq.viec.length > TOI_DA ? (
            <p className="mo" role="note">
              Chỉ hiện {TOI_DA} dòng đầu trong {kq.viec.length} việc.
            </p>
          ) : null}
          <Bang
            moTa="Danh sách việc"
            rows={kq.viec
              .slice(0, TOI_DA)
              .map((v) => ({
                ...v,
                id: v.id ?? `${v.khach_hang_id}-${v.mau_id}-${v.ky}`,
                viec: v.id,
              }))}
            cot={[
              {
                ten: 'Việc',
                o: (v) =>
                  v.viec ? (
                    <Link href={`/tasks/${v.viec}`}>
                      {v.code} · {v.tieu_de}
                    </Link>
                  ) : (
                    v.tieu_de
                  ),
              },
              { ten: 'Khách', o: (v) => `${v.ma_khach_hang} · ${v.ten_khach_hang ?? ''}` },
              { ten: 'Hạn', o: (v) => ngay(v.han) },
              { ten: 'Người thực hiện', o: (v) => v.ten_nguoi_thuc_hien ?? 'Chưa giao' },
              { ten: 'Ưu tiên', o: (v) => nhan('UU_TIEN', v.uu_tien) },
              { ten: 'Báo cáo', o: (v) => v.loai_bc ?? '—' },
            ]}
          />
        </The>
      ) : null}
    </>
  );
}

function ManSinhViec() {
  const mauQ = useQuery({
    queryKey: ['task-templates'],
    queryFn: () => lay(api.GET('/v1/task-templates')),
  });
  const [t, setT] = useState<ThamSoSinh>(() => ({
    ngay: homNay(),
    boQua: false,
    mau: [],
    khach: [],
    nhanVien: '',
  }));
  const [daSinh, setDaSinh] = useState<KetQua | null>(null);
  // Xem trước không ghi gì nên không dùng useGhi.
  const xem = useMutation<KetQua, LoiApi, S['RecurringRun']>({
    mutationFn: (body) => lay(api.POST('/v1/recurring-tasks:preview', { body })),
  });
  const sinh = useGhi(
    (body: S['RecurringRun'], khoa) =>
      lay(
        api.POST('/v1/recurring-tasks:generate', {
          params: { header: { 'Idempotency-Key': khoa } },
          body,
        }),
      ),
    (kq) => {
      xem.reset();
      setDaSinh(kq);
    },
  );
  const doi = (moi: Partial<ThamSoSinh>) => {
    setT((x) => ({ ...x, ...moi }));
    xem.reset();
    sinh.reset();
    setDaSinh(null);
  };
  const banXem = xem.data;
  const coGiSinh = !!banXem && (banXem.so_viec > 0 || banXem.so_chung_tu > 0);
  return (
    <>
      <The ten="Chọn phạm vi">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setDaSinh(null);
            xem.mutate(bodySinh(t));
          }}
        >
          <fieldset className="khong-vien" disabled={xem.isPending || sinh.isPending}>
            <div className="luoi-o">
              <O
                ten="Ngày chạy"
                type="date"
                required
                value={t.ngay}
                onChange={(e) => doi({ ngay: e.target.value })}
                goiY="Quyết định kỳ được sinh: mẫu tháng sinh cho tháng trước."
              />
              <ChonNhanVien
                ten="Khách do nhân viên phụ trách"
                trong="Mọi nhân viên"
                giaTri={t.nhanVien}
                doi={(nhanVien) => doi({ nhanVien })}
              />
              <OTick
                ten="Bỏ qua ngày sinh việc trong tháng"
                chon={t.boQua}
                doi={(boQua) => doi({ boQua })}
              />
              <Tai q={mauQ}>
                {(d) => (
                  <ChonNhieu
                    ten="Chỉ các mẫu"
                    luaChon={d.rows
                      .filter((m) => m.kich_hoat && m.chu_ky && m.chu_ky !== 'su_vu')
                      .map((m) => ({ ma: m.id, nhan: `${m.code} · ${m.ten_viec}` }))}
                    chon={t.mau}
                    doi={(mau) => doi({ mau })}
                    goiY="Không chọn gì là mọi mẫu đang dùng."
                  />
                )}
              </Tai>
              <ChonNhieuKhach
                ten="Chỉ các khách"
                chon={t.khach}
                doi={(khach) => doi({ khach })}
                goiY="Không chọn gì là mọi khách đủ điều kiện."
              />
            </div>
          </fieldset>
          <LoiHop loi={xem.error} />
          <div className="nhom-nut">
            <button type="submit" disabled={xem.isPending}>
              {xem.isPending ? 'Đang tính…' : 'Xem trước'}
            </button>
            {coGiSinh ? (
              <NutHop nut="Sinh việc" ten="Sinh việc định kỳ" chinh>
                {(dong) => (
                  <Form
                    nut="Xác nhận sinh"
                    dangGui={sinh.isPending}
                    loi={sinh.error}
                    onGui={() => sinh.mutate(xem.variables!, { onSuccess: dong })}
                  >
                    <p className="rong">
                      Tạo {banXem.so_viec} việc, {banXem.so_bao_cao} phiếu báo cáo nháp và{' '}
                      {banXem.so_chung_tu} mục chứng từ. Chạy lại không tạo trùng.
                    </p>
                  </Form>
                )}
              </NutHop>
            ) : (
              <button type="button" className="chinh" disabled>
                Sinh việc
              </button>
            )}
          </div>
        </form>
      </The>
      {daSinh ? (
        <>
          <ThongBaoTot>
            Đã sinh {daSinh.so_viec} việc, {daSinh.so_bao_cao} phiếu báo cáo và {daSinh.so_chung_tu}{' '}
            mục chứng từ.
          </ThongBaoTot>
          <KetQuaSinh kq={daSinh} />
        </>
      ) : null}
      {banXem ? <KetQuaSinh kq={banXem} /> : null}
    </>
  );
}

export function TrangSinhViec() {
  const me = useMe();
  const duoc = useQuyen()('CAIDAT') && tabViecDinhKy(me).some((t) => t.href === '/recurring-tasks');
  return (
    <>
      <TieuDe
        ten="Sinh việc định kỳ"
        phu="Xem trước rồi mới sinh. Mỗi khách, mẫu, kỳ chỉ có một việc."
      />
      <TabViecDinhKy />
      {duoc ? (
        <ManSinhViec />
      ) : (
        <p role="alert" className="bao loi">
          Bạn không có quyền sinh việc định kỳ.
        </p>
      )}
    </>
  );
}
