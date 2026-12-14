'use client';

/** Rà soát chữ ký số đang dùng đã hết hạn lâu, rồi ngừng hàng loạt. */
import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useState } from 'react';
import { ChonNhanVien } from '../../components/chon';
import { Bang, Form, LoiHop, O, OChon, The, ThongBaoTot, TieuDe } from '../../components/ui';
import { api, lay } from '../../lib/api';
import { ngay, nhan } from '../../lib/dinh-dang';
import { useGhi, useNhanVien, useTre } from '../../lib/hooks';
import type { S } from '../../lib/kieu';
import { TabGiaHan, useQuyenGiaHan } from './chung';

/** Trần của `:bulk-stop`. */
const TOI_DA_CHON = 500;

type HanhDong = S['DigitalSignatureBulkStop']['hanh_dong'];

export function RaSoatCks() {
  const quyen = useQuyenGiaHan();
  const nhanVien = useNhanVien();
  const [soNgay, setSoNgay] = useState('90');
  const [nv, setNv] = useState('');
  const [chon, setChon] = useState<ReadonlySet<string>>(new Set());
  const [hanhDong, setHanhDong] = useState<HanhDong>('ngung');
  const [lyDo, setLyDo] = useState('');
  const tre = useTre(soNgay);
  const q = useQuery({
    queryKey: ['digital-signatures', 'ra-soat', tre, nv],
    queryFn: () =>
      lay(
        api.GET('/v1/digital-signatures:review', {
          params: { query: { ngay: Number(tre || 0), nv: nv || undefined } },
        }),
      ),
    enabled: quyen.sua,
  });
  const rows = q.data?.rows ?? [];
  // Chỉ gửi dòng còn trong danh sách đang hiện (bộ lọc đổi thì dòng đã chọn có thể không còn).
  const daChon = rows.filter((r) => chon.has(r.id)).map((r) => r.id);
  const m = useGhi(
    (body: S['DigitalSignatureBulkStop'], khoa) =>
      lay(
        api.POST('/v1/digital-signatures:bulk-stop', {
          params: { header: { 'Idempotency-Key': khoa } },
          body,
        }),
      ),
    () => setChon(new Set()),
  );
  if (!quyen.sua) {
    return (
      <>
        <TieuDe ten="Rà soát chữ ký số" />
        <p>Bạn không có quyền sửa chữ ký số.</p>
      </>
    );
  }
  const doi = (id: string) =>
    setChon((c) => {
      const s = new Set(c);
      if (!s.delete(id)) s.add(id);
      return s;
    });
  const dauTien = rows.slice(0, TOI_DA_CHON);
  const chonHet = dauTien.length > 0 && daChon.length === dauTien.length;
  return (
    <>
      <TieuDe ten="Rà soát chữ ký số" phu="Chữ ký số đang dùng nhưng đã hết hạn lâu.">
        <Link className="nut" href="/digital-signatures">
          Về danh sách
        </Link>
      </TieuDe>
      <TabGiaHan />
      <div className="loc">
        <O
          ten="Hết hạn quá (ngày)"
          type="number"
          min={0}
          max={3650}
          value={soNgay}
          onChange={(e) => setSoNgay(e.target.value)}
        />
        <ChonNhanVien ten="NV phụ trách" trong="Tất cả" giaTri={nv} doi={setNv} />
      </div>
      <The>
        <LoiHop loi={q.error} />
        {q.isPending ? (
          <p role="status">Đang tải…</p>
        ) : (
          <>
            <p>
              {rows.length} chữ ký số; đã chọn {daChon.length}.
              {rows.length > TOI_DA_CHON ? ` Mỗi lần xử lý tối đa ${TOI_DA_CHON} mục.` : ''}
            </p>
            {rows.length ? (
              <label>
                <input
                  type="checkbox"
                  checked={chonHet}
                  onChange={() => setChon(new Set(chonHet ? [] : dauTien.map((r) => r.id)))}
                />{' '}
                {rows.length > TOI_DA_CHON ? `Chọn ${TOI_DA_CHON} dòng đầu` : 'Chọn tất cả'}
              </label>
            ) : null}
            <Bang
              moTa="Chữ ký số cần rà soát"
              rong="Không có chữ ký số nào cần rà soát."
              rows={rows}
              cot={[
                {
                  ten: 'Chọn',
                  o: (r) => (
                    <input
                      type="checkbox"
                      aria-label={`Chọn ${r.code}`}
                      checked={chon.has(r.id)}
                      onChange={() => doi(r.id)}
                    />
                  ),
                },
                {
                  ten: 'Mã',
                  o: (r) => <Link href={`/digital-signatures/${r.id}`}>{r.code}</Link>,
                },
                {
                  ten: 'Khách',
                  o: (r) => (
                    <Link href={`/customers/${r.khach_hang_id}`}>
                      {r.ten_khach_hang ?? r.khach_hang_code}
                    </Link>
                  ),
                },
                { ten: 'Nhà cung cấp', o: (r) => r.nha_cung_cap ?? '—' },
                { ten: 'Hết hạn', o: (r) => ngay(r.den_ngay) },
                { ten: 'Quá hạn', so: true, o: (r) => `${r.tre_ngay} ngày` },
                { ten: 'Liên hệ', o: (r) => nhan('TT_LH', r.trang_thai_lh) },
                {
                  ten: 'NV phụ trách',
                  o: (r) => nhanVien.find((u) => u.id === r.nv_phu_trach)?.ho_ten ?? '—',
                },
              ]}
            />
          </>
        )}
      </The>
      {m.data ? (
        <ThongBaoTot>
          Đã ngừng {m.data.so_ban_ghi} chữ ký số, hủy {m.data.viec_da_dong} việc nhắc.
        </ThongBaoTot>
      ) : null}
      {daChon.length ? (
        <The ten="Xử lý các mục đã chọn">
          <Form
            nut={`Ngừng ${daChon.length} chữ ký số`}
            dangGui={m.isPending}
            loi={m.error}
            onGui={() =>
              m.mutate({
                ids: daChon,
                hanh_dong: hanhDong,
                ly_do: hanhDong === 'ngung' ? lyDo.trim() || null : null,
              })
            }
          >
            <OChon
              ten="Cách xử lý"
              luaChon={[
                { ma: 'ngung', nhan: 'Ngừng sử dụng' },
                { ma: 'noi_khac', nhan: 'Khách đã gia hạn nơi khác' },
              ]}
              value={hanhDong}
              onChange={(e) => setHanhDong(e.target.value as HanhDong)}
            />
            {hanhDong === 'ngung' ? (
              <O
                ten="Lý do"
                maxLength={200}
                goiY='Bỏ trống: "Khách không sử dụng nữa".'
                value={lyDo}
                onChange={(e) => setLyDo(e.target.value)}
              />
            ) : null}
          </Form>
        </The>
      ) : null}
    </>
  );
}
