'use client';

/** Chấm công tháng của người hưởng lương 3P (`/v1/pay-attendance`). Ô sửa theo `duoc_sua` API trả. */
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Bang, LoiHop, Tai, The, ThongBaoTot } from '../../components/ui';
import { api, lay } from '../../lib/api';
import { useGhi } from '../../lib/hooks';
import type { S } from '../../lib/kieu';
import { soThapPhan } from './quy-tac';

type Dong = S['PayAttendance']['data'][number];
type Sua = Partial<Record<'ngay_cong' | 'di_tre' | 'so_loi' | 'ghi_chu', string>>;

const COT = [
  ['ngay_cong', 'Ngày công', 31],
  ['di_tre', 'Đi trễ', 99],
  ['so_loi', 'Số lỗi', 99],
] as const;

const chu = (v: number | string | null) => (v === null ? '' : String(v).replace('.', ','));

function BangCong({ d }: { d: S['PayAttendance'] }) {
  const [sua, setSua] = useState<Record<string, Sua>>({});
  const [daLuu, setDaLuu] = useState(false);
  const m = useGhi(
    (body: S['PayAttendanceSave']) => lay(api.PUT('/v1/pay-attendance', { body })),
    () => {
      setSua({});
      setDaLuu(true);
    },
  );
  const giaTri = (r: Dong, k: keyof Sua) => sua[r.nhan_vien.id]?.[k] ?? chu(r[k]);
  const dat = (r: Dong, k: keyof Sua, v: string) => {
    setDaLuu(false);
    setSua((c) => ({ ...c, [r.nhan_vien.id]: { ...c[r.nhan_vien.id], [k]: v } }));
  };
  const doi = d.data.filter((r) => r.duoc_sua && sua[r.nhan_vien.id]);
  const sai = doi.some((r) =>
    COT.some(([k, , toiDa]) => soThapPhan(giaTri(r, k), toiDa) === undefined),
  );
  const o = (r: Dong, k: keyof Sua, nhan: string) =>
    r.duoc_sua ? (
      <input
        aria-label={`${nhan}, dòng ${d.data.indexOf(r) + 1}`}
        inputMode={k === 'ghi_chu' ? 'text' : 'decimal'}
        size={k === 'ghi_chu' ? 20 : 5}
        maxLength={k === 'ghi_chu' ? 300 : 5}
        value={giaTri(r, k)}
        onChange={(e) => dat(r, k, e.target.value)}
      />
    ) : (
      giaTri(r, k) || '—'
    );
  return (
    <The>
      <p className="mo">Ngày công chuẩn: {d.chuan}. Lưu sẽ tính lại bảng đang “Đã chốt”.</p>
      <Bang
        moTa="Chấm công tháng"
        rows={d.data.map((r) => ({ ...r, id: r.nhan_vien.id }))}
        rong="Không có ai hưởng lương 3P trong tháng này."
        cot={[
          { ten: 'Nhân viên', o: (r) => r.nhan_vien.ho_ten },
          ...COT.map(([k, nhan]) => ({ ten: nhan, so: true, o: (r: Dong) => o(r, k, nhan) })),
          { ten: 'Lỗi từ hồ sơ', so: true, o: (r) => r.so_loi_du_an },
          { ten: 'Ghi chú', o: (r) => o(r, 'ghi_chu', 'Ghi chú') },
          { ten: 'Bảng lương', o: (r) => (r.khoa ? 'Đã khóa' : r.da_chot ? 'Đã chốt' : '—') },
        ]}
      />
      <LoiHop loi={m.error} />
      {sai ? <p className="bao loi">Có ô số không hợp lệ.</p> : null}
      {d.data.some((r) => r.duoc_sua) ? (
        <div className="nhom-nut">
          <button
            type="button"
            className="chinh"
            disabled={!doi.length || sai || m.isPending}
            onClick={() =>
              m.mutate({
                ky: d.ky,
                dong: doi.map((r) => ({
                  nhan_vien_id: r.nhan_vien.id,
                  ngay_cong: soThapPhan(giaTri(r, 'ngay_cong'), 31) ?? null,
                  di_tre: soThapPhan(giaTri(r, 'di_tre'), 99) ?? null,
                  so_loi: soThapPhan(giaTri(r, 'so_loi'), 99) ?? null,
                  ghi_chu: giaTri(r, 'ghi_chu').trim() || null,
                })),
              })
            }
          >
            Lưu chấm công
          </button>
          {daLuu ? <ThongBaoTot>Đã lưu chấm công.</ThongBaoTot> : null}
        </div>
      ) : null}
    </The>
  );
}

export function TabChamCong({ ky }: { ky: string }) {
  const q = useQuery({
    queryKey: ['pay-attendance', ky],
    queryFn: () => lay(api.GET('/v1/pay-attendance', { params: { query: { ky } } })),
  });
  return <Tai q={q}>{(d) => <BangCong key={d.ky} d={d} />}</Tai>;
}
