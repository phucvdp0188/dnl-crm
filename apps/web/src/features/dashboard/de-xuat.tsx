'use client';

/** Đề xuất chuyển khách sang "Hoàn thành dịch vụ": xem danh sách, chọn, duyệt hàng loạt (KH_SUA). */
import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useState } from 'react';
import { LoiHop, NutHop, ThongBaoTot } from '../../components/ui';
import { api, lay } from '../../lib/api';
import { ngay, tien } from '../../lib/dinh-dang';
import { useGhi } from '../../lib/hooks';
import type { S } from '../../lib/kieu';

/** API nhận tối đa 500 khách mỗi lần duyệt. */
export const TOI_DA_DUYET = 500;

const LOAI: Record<S['ServiceCompletionProposals']['rows'][number]['loai'], string> = {
  giay_phep: 'Giấy phép',
  vu_viec_khac: 'Vụ việc khác',
};

function DanhSachDeXuat({ dong }: { dong: () => void }) {
  const q = useQuery({
    queryKey: ['overview', 'de-xuat'],
    queryFn: () => lay(api.GET('/v1/overview/service-completion-proposals')),
  });
  const [chon, setChon] = useState<Set<string>>(new Set());
  const [ghiChu, setGhiChu] = useState('');
  const duyet = useGhi(
    (ids: string[], khoa) =>
      lay(
        api.POST('/v1/overview/service-completion-proposals:apply', {
          params: { header: { 'Idempotency-Key': khoa } },
          body: { khach_hang_ids: ids, ghi_chu: ghiChu.trim() || undefined },
        }),
      ),
    () => setChon(new Set()),
  );
  if (q.error) return <LoiHop loi={q.error} />;
  if (!q.data)
    return (
      <p className="mo" role="status">
        Đang tải…
      </p>
    );
  const rows = q.data.rows;
  const doi = (id: string) =>
    setChon((c) => {
      const n = new Set(c);
      if (n.has(id)) n.delete(id);
      else if (n.size < TOI_DA_DUYET) n.add(id);
      return n;
    });
  const kq = duyet.data;
  return (
    <div>
      <p className="mo">
        Khách đang hợp tác, không còn dịch vụ định kỳ, dự án hay đơn đang làm, việc cuối đã xong từ{' '}
        {q.data.so_ngay} ngày trở lên. Duyệt để chuyển sang "Hoàn thành dịch vụ".
      </p>
      {kq ? (
        <div role="status">
          <ThongBaoTot>Đã chuyển {kq.da_duyet.length} khách.</ThongBaoTot>
          {kq.bo_qua.length ? (
            <ul>
              {kq.bo_qua.map((b) => (
                <li key={b.khach_hang_id}>
                  {rows.find((r) => r.khach_hang_id === b.khach_hang_id)?.ma_khach_hang ??
                    b.khach_hang_id}
                  : bỏ qua, {b.ly_do}
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}
      {rows.length ? (
        <div className="bang-khung">
          <table className="bang">
            <caption className="an">Khách đề xuất hoàn thành dịch vụ</caption>
            <thead>
              <tr>
                <th scope="col">
                  <input
                    type="checkbox"
                    aria-label="Chọn tất cả"
                    checked={chon.size > 0 && chon.size === Math.min(rows.length, TOI_DA_DUYET)}
                    onChange={(e) =>
                      setChon(
                        e.target.checked
                          ? new Set(rows.slice(0, TOI_DA_DUYET).map((r) => r.khach_hang_id))
                          : new Set(),
                      )
                    }
                  />
                </th>
                <th scope="col">Khách</th>
                <th scope="col">Nhân viên</th>
                <th scope="col">Loại</th>
                <th scope="col">Xong ngày</th>
                <th scope="col" className="so">
                  Còn nợ
                </th>
                <th scope="col" className="so">
                  Việc mở
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.khach_hang_id}>
                  <td>
                    <input
                      type="checkbox"
                      aria-label={`Chọn ${r.ma_khach_hang}`}
                      checked={chon.has(r.khach_hang_id)}
                      onChange={() => doi(r.khach_hang_id)}
                    />
                  </td>
                  <td>
                    <Link href={`/customers/${r.khach_hang_id}`} onClick={dong}>
                      {r.ten_khach_hang ?? r.ma_khach_hang}
                    </Link>
                    <small className="mo"> {r.ma_khach_hang}</small>
                  </td>
                  <td>{r.ten_nhan_vien ?? '—'}</td>
                  <td>{LOAI[r.loai]}</td>
                  <td>{ngay(r.xong_ngay)}</td>
                  <td className="so">{tien(r.con_no)}</td>
                  <td className="so">{r.viec_mo}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="mo">Không có khách nào đủ điều kiện.</p>
      )}
      {rows.length ? (
        <>
          <div className="o">
            <label htmlFor="de-xuat-ghi-chu">Ghi chú (tối đa 150 ký tự)</label>
            <input
              id="de-xuat-ghi-chu"
              maxLength={150}
              value={ghiChu}
              onChange={(e) => setGhiChu(e.target.value)}
            />
          </div>
          <LoiHop loi={duyet.error} />
          <button
            type="button"
            className="chinh"
            disabled={!chon.size || duyet.isPending}
            onClick={() => duyet.mutate([...chon])}
          >
            {duyet.isPending ? 'Đang duyệt…' : `Duyệt ${chon.size} khách`}
          </button>
          {rows.length > TOI_DA_DUYET ? (
            <p className="mo">Mỗi lần duyệt tối đa {TOI_DA_DUYET} khách.</p>
          ) : null}
        </>
      ) : null}
    </div>
  );
}

/** Thẻ đề xuất; không hiện khi người xem không có KH_SUA (`so` là null) hoặc không có khách nào. */
export function KhoiDeXuat({ so, soNgay }: { so: number | null; soNgay: number }) {
  if (so === null) return null;
  return (
    <section className="the" aria-label="Đề xuất hoàn thành dịch vụ">
      <div className="the-dau">
        <h2>Đề xuất hoàn thành dịch vụ</h2>
        <NutHop nut="Xem & duyệt" ten="Duyệt hoàn thành dịch vụ" chinh={so > 0}>
          {(dong) => <DanhSachDeXuat dong={dong} />}
        </NutHop>
      </div>
      <p>
        <b>{so}</b> khách đủ điều kiện (việc cuối xong từ {soNgay} ngày trở lên).
      </p>
    </section>
  );
}
