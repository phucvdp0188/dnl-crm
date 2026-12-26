'use client';

/** KPI kế toán (menu 21, `/v1/accounting-kpi`). Số và quyền lấy nguyên từ API. */
import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useState } from 'react';
import { NutXuat } from '../../components/nut-xuat';
import {
  Bang,
  CacTruong,
  Nhan,
  O,
  OVan,
  SoChinh,
  Tai,
  The,
  ThongBaoTot,
  TieuDe,
  Truong,
} from '../../components/ui';
import { api, lay, LoiApi } from '../../lib/api';
import { homNay, thoiDiem, tien } from '../../lib/dinh-dang';
import { useGhi, useMe } from '../../lib/hooks';
import type { S } from '../../lib/kieu';
import { bangPhang, tenTepXuat } from '../../lib/xuat';
import { ChonThang, useThamSo } from '../bang-viec/chung';
import { NutXacNhan } from '../luong/chung';
import { thangTruoc, thangVn, tienCoDau } from '../luong/quy-tac';

const thapPhan = (v: number | null | undefined) =>
  v === null || v === undefined ? '—' : String(v).replace('.', ',');
const pt = (v: number | null | undefined) =>
  v === null || v === undefined ? '—' : `${thapPhan(v)}%`;
const coId = <T,>(ds: T[]) => ds.map((r, i) => ({ ...r, id: String(i) }));

function useKy() {
  const { ky, dat } = useThamSo();
  return { ky: ky || thangTruoc(homNay()), doi: (v: string) => dat({ ky: v }) };
}

const chot = (body: S['AccountingKpiCloseRequest'], khoa: string) =>
  lay(
    api.POST('/v1/accounting-kpi:close', { params: { header: { 'Idempotency-Key': khoa } }, body }),
  );

function NutChotNguoi({ d }: { d: S['AccountingKpi'] }) {
  const [dieuChinh, setDc] = useState('');
  const [ghiChu, setGhiChu] = useState('');
  const m = useGhi(chot);
  const nut = d.chot ? 'Chốt lại' : 'Chốt KPI';
  const sai = !!dieuChinh.trim() && tienCoDau(dieuChinh) === null;
  return (
    <NutXacNhan
      nut={nut}
      dongY="Chốt"
      chinh={!d.chot}
      loi={m.error}
      dangGui={m.isPending}
      voHieu={sai}
      moLai={() => {
        m.reset();
        setDc(d.chot?.dieu_chinh ? String(d.chot.dieu_chinh) : '');
        setGhiChu(d.chot?.ghi_chu ?? '');
      }}
      gui={(xong) =>
        m.mutate(
          {
            ky: d.ky,
            nhan_vien_id: d.nhan_vien.id,
            dieu_chinh: tienCoDau(dieuChinh) ?? 0,
            ghi_chu: ghiChu.trim(),
          },
          { onSuccess: xong },
        )
      }
    >
      <p className="rong">
        Chốt KPI tháng {thangVn(d.ky)} của {d.nhan_vien.ho_ten} theo số hiện tại.
      </p>
      <O
        ten="Điều chỉnh thù lao (₫)"
        goiY="Số âm là trừ."
        value={dieuChinh}
        onChange={(e) => setDc(e.target.value)}
      />
      <OVan
        ten="Ghi chú"
        maxLength={500}
        value={ghiChu}
        onChange={(e) => setGhiChu(e.target.value)}
      />
    </NutXacNhan>
  );
}

function NutMoChot({ d }: { d: S['AccountingKpi'] }) {
  const m = useGhi((_: void, khoa) =>
    lay(
      api.POST('/v1/accounting-kpi/{nv}/{ky}:reopen', {
        params: { path: { nv: d.nhan_vien.id, ky: d.ky }, header: { 'Idempotency-Key': khoa } },
      }),
    ),
  );
  return (
    <NutXacNhan
      nut="Mở chốt"
      nguyHiem
      loi={m.error}
      dangGui={m.isPending}
      moLai={() => m.reset()}
      gui={(xong) => m.mutate(undefined, { onSuccess: xong })}
    >
      <p className="rong">Bỏ bản chốt tháng {thangVn(d.ky)}; phải chốt lại từ đầu.</p>
    </NutXacNhan>
  );
}

function NoiDung({ d }: { d: S['AccountingKpi'] }) {
  const p = d.phieu;
  return (
    <>
      <h2>
        {d.nhan_vien.ho_ten} · tháng {thangVn(d.ky)}
      </h2>
      <p>
        <Nhan mau={d.chot ? 'chinh' : 'thuong'}>{d.chot ? 'Đã chốt' : 'Chưa chốt'}</Nhan>{' '}
        <span className="mo">
          {d.chot
            ? `Người chốt: ${d.chot.nguoi_chot ?? '—'}, lúc ${thoiDiem(d.chot.ngay_chot)}.`
            : 'Số tạm tính.'}
        </span>
      </p>
      <div className="nhom-nut">
        {d.quyen.chot ? <NutChotNguoi d={d} /> : null}
        {d.quyen.mo_chot ? <NutMoChot d={d} /> : null}
      </div>
      {!p ? (
        <p className="mo">
          {d.ap_dung
            ? 'Không có số liệu.'
            : 'Công thức hiện tại không áp dụng cho tháng này; chỉ xem được bản đã chốt.'}
        </p>
      ) : (
        <>
          <SoChinh
            ds={[
              { ten: 'Điểm', gia_tri: thapPhan(p.diem) },
              { ten: 'Xếp loại', gia_tri: p.xep_loai },
              {
                ten: 'Thù lao',
                gia_tri: tien(d.chot ? d.chot.thu_lao + d.chot.dieu_chinh : p.thu_lao),
              },
              { ten: 'Khách / hóa đơn', gia_tri: `${p.so_kh} / ${p.so_hd}` },
            ]}
          />
          <The ten="Cách tính">
            <Bang
              moTa="Các khoản thù lao"
              rows={coId(p.dong)}
              cot={[
                { ten: 'Khoản', o: (r) => r.ten },
                { ten: 'Diễn giải', o: (r) => r.dien_giai },
                { ten: 'Số tiền', so: true, o: (r) => tien(r.tien) },
              ]}
            />
            {d.chot ? (
              <CacTruong>
                <Truong ten="Điều chỉnh">{tien(d.chot.dieu_chinh)}</Truong>
                <Truong ten="Ghi chú">{d.chot.ghi_chu}</Truong>
              </CacTruong>
            ) : null}
          </The>
          <The ten="Chất lượng">
            <CacTruong>
              <Truong ten="Mức thưởng chuẩn">
                {`${tien(p.muc_chuan.muc)}${p.muc_chuan.rieng ? ' (mức riêng)' : ''}`}
              </Truong>
              <Truong ten="Tỷ lệ hưởng">{pt(p.ty_le)}</Truong>
              <Truong ten="Báo cáo đúng hạn">{`${p.bao_cao.dung}/${p.bao_cao.tong} (${pt(p.bao_cao.ty_le)}), trễ ${p.bao_cao.tre}`}</Truong>
              <Truong ten="Việc đúng hạn">{`${p.viec.dung}/${p.viec.tong} (${pt(p.viec.ty_le)})`}</Truong>
              <Truong ten="Bị trả về">{String(p.tra_ve.so)}</Truong>
              <Truong ten="Báo cáo trễ">{p.bao_cao.ds_tre.join(', ')}</Truong>
              <Truong ten="Chi tiết bị trả">{p.tra_ve.ds.join(', ')}</Truong>
            </CacTruong>
          </The>
          <The ten="Khách phụ trách">
            <Bang
              moTa="Khách phụ trách trong tháng"
              rows={coId(p.khach)}
              cot={[
                { ten: 'Khách', o: (r) => `${r.ma_kh} · ${r.ten}` },
                { ten: 'Số hóa đơn', so: true, o: (r) => r.so_hd },
                { ten: 'Hệ số', so: true, o: (r) => thapPhan(r.he_so) },
              ]}
            />
          </The>
        </>
      )}
    </>
  );
}

function PhieuKeToan({ nv, ky }: { nv: string; ky: string }) {
  const q = useQuery({
    queryKey: ['accounting-kpi', 'phieu', nv, ky],
    queryFn: () => lay(api.GET('/v1/accounting-kpi/{nv}/{ky}', { params: { path: { nv, ky } } })),
  });
  return <Tai q={q}>{(d) => <NoiDung d={d} />}</Tai>;
}

const trangXuat = (rows: S['AccountingKpiTeam']['data']) =>
  bangPhang(
    'KPI kế toán',
    [
      'Nhân viên',
      'Khách',
      'Hóa đơn',
      'Báo cáo đúng hạn (%)',
      'Trễ',
      'Bị trả',
      'Việc đúng hạn (%)',
      'Điểm',
      'Xếp loại',
      'Thù lao',
      'Trạng thái',
    ],
    rows.map((r) => [
      r.nhan_vien.ho_ten,
      r.so_kh,
      r.so_hd,
      r.ty_le_bao_cao,
      r.tre,
      r.tra_ve,
      r.ty_le_viec,
      r.diem,
      r.xep_loai,
      { v: r.thu_lao, tien: true },
      r.trang_thai === 'chua_chot' ? 'Chưa chốt' : 'Đã chốt',
    ]),
  );

function ChotNhom({ ky }: { ky: string }) {
  const [kq, setKq] = useState<S['AccountingKpiCloseResult'] | null>(null);
  const m = useGhi(chot, setKq);
  return (
    <>
      <NutXacNhan
        nut="Chốt cả nhóm"
        dongY="Chốt"
        chinh
        loi={m.error}
        dangGui={m.isPending}
        moLai={() => {
          m.reset();
          setKq(null);
        }}
        gui={(xong) => m.mutate({ ky }, { onSuccess: xong })}
      >
        <p className="rong">
          Chốt KPI tháng {thangVn(ky)} cho mọi người bạn được chốt. Người đã chốt được giữ nguyên.
        </p>
      </NutXacNhan>
      {kq ? <ThongBaoTot>Đã chốt {kq.da_chot.length} người.</ThongBaoTot> : null}
    </>
  );
}

export function TrangKpiKeToan() {
  const me = useMe();
  const { ky, doi } = useKy();
  const q = useQuery({
    queryKey: ['accounting-kpi', 'nhom', ky],
    queryFn: () => lay(api.GET('/v1/accounting-kpi', { params: { query: { ky } } })),
  });
  // Không được xem nhóm (403): chỉ hiện phiếu của mình.
  const chiCuaToi = q.error instanceof LoiApi && q.error.status === 403;
  return (
    <>
      <TieuDe ten="KPI kế toán" phu="Điểm và thù lao nhân viên kế toán theo tháng.">
        {q.data ? (
          <NutXuat
            dung={async () => ({
              tep: tenTepXuat('kpi-ke-toan'),
              trang: [trangXuat(q.data!.data)],
            })}
          />
        ) : null}
      </TieuDe>
      <div className="loc">
        <ChonThang ky={ky} doi={doi} />
      </div>
      {chiCuaToi ? (
        <PhieuKeToan key={ky} nv={me.id} ky={ky} />
      ) : (
        <Tai q={q}>
          {(d) => (
            <>
              {!d.ap_dung ? (
                <p className="bao canh">
                  Công thức hiện tại không áp dụng cho tháng này; chỉ hiện bản đã chốt.
                </p>
              ) : null}
              {d.chot && d.ap_dung ? (
                <div className="nhom-nut">
                  <ChotNhom key={ky} ky={ky} />
                </div>
              ) : null}
              <The>
                <Bang
                  moTa="KPI kế toán cả nhóm"
                  rows={d.data.map((r) => ({ ...r, id: r.nhan_vien.id }))}
                  rong="Không có ai trong phạm vi."
                  cot={[
                    {
                      ten: 'Nhân viên',
                      o: (r) => (
                        <Link href={`/accounting-kpi/${r.nhan_vien.id}?ky=${ky}`}>
                          {r.nhan_vien.ho_ten}
                        </Link>
                      ),
                    },
                    { ten: 'Khách', so: true, o: (r) => r.so_kh ?? '—' },
                    { ten: 'Hóa đơn', so: true, o: (r) => r.so_hd ?? '—' },
                    { ten: 'BC đúng hạn', so: true, o: (r) => pt(r.ty_le_bao_cao) },
                    { ten: 'Bị trả', so: true, o: (r) => r.tra_ve ?? '—' },
                    { ten: 'Việc đúng hạn', so: true, o: (r) => pt(r.ty_le_viec) },
                    { ten: 'Điểm', so: true, o: (r) => thapPhan(r.diem) },
                    { ten: 'Loại', o: (r) => r.xep_loai ?? '—' },
                    { ten: 'Thù lao', so: true, o: (r) => tien(r.thu_lao) },
                    {
                      ten: 'Trạng thái',
                      o: (r) => (
                        <Nhan mau={r.trang_thai === 'chua_chot' ? 'thuong' : 'chinh'}>
                          {r.trang_thai === 'chua_chot' ? 'Chưa chốt' : 'Đã chốt'}
                        </Nhan>
                      ),
                    },
                  ]}
                />
              </The>
            </>
          )}
        </Tai>
      )}
    </>
  );
}

export function ChiTietKpiKeToan({ nv }: { nv: string }) {
  const { ky, doi } = useKy();
  return (
    <>
      <TieuDe
        ten="Phiếu KPI kế toán"
        ve={{ href: `/accounting-kpi?ky=${ky}`, nhan: 'Bảng nhóm' }}
      />
      <div className="loc">
        <ChonThang ky={ky} doi={doi} />
      </div>
      <PhieuKeToan key={ky} nv={nv} ky={ky} />
    </>
  );
}
