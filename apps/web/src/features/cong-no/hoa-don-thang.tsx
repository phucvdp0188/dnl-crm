'use client';

import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Bang, Form, Nhan, NutHop, O, OVan, The, XungDotPhienBan } from '../../components/ui';
import { api, khop, lay } from '../../lib/api';
import { homNay, tien } from '../../lib/dinh-dang';
import { useGhi, useQuyen } from '../../lib/hooks';
import type { S } from '../../lib/kieu';
import { thayDoi } from '../../lib/thay-doi';
import {
  KY_THANG,
  hoaDonKhongPhatSinh,
  hoaDonRong,
  hoaDonThanhBody,
  hoaDonTuApi,
  thangTruoc,
  tomTatTinhLai,
  type HoaDonNhap,
} from './quy-tac';

/** Hóa đơn phát sinh theo tháng của một khách (nguồn số hóa đơn cho phí bậc thang). */
export function TheHoaDonThang({ khachId }: { khachId: string }) {
  const coQuyen = useQuyen();
  const q = useQuery({
    queryKey: ['monthly-invoices', khachId],
    queryFn: () =>
      lay(api.GET('/v1/monthly-invoices', { params: { query: { khach_hang_id: khachId } } })),
  });
  const sua = coQuyen('HS_SUA');
  return (
    <The ten="Hóa đơn phát sinh theo tháng">
      {sua ? (
        <div className="nhom-nut">
          <NutHop nut="Nhập hóa đơn tháng" ten="Nhập hóa đơn tháng" chinh>
            {(dong) => <FormHoaDon khachId={khachId} xong={dong} />}
          </NutHop>
          <NutHop nut="Không phát sinh" ten="Tháng không phát sinh hóa đơn">
            {(dong) => <FormHoaDon khachId={khachId} khongPs xong={dong} />}
          </NutHop>
        </div>
      ) : null}
      <Bang
        toiDa={12}
        moTa="Hóa đơn phát sinh theo tháng"
        rows={q.data?.rows ?? []}
        rong="Chưa nhập hóa đơn tháng nào."
        cot={[
          { ten: 'Tháng', o: (h) => h.ky },
          {
            ten: 'Đầu vào',
            so: true,
            o: (h) => (h.khong_phat_sinh ? <Nhan>Không phát sinh</Nhan> : h.so_hd_dau_vao),
          },
          { ten: 'Đầu ra', so: true, o: (h) => (h.khong_phat_sinh ? '—' : h.so_hd_dau_ra) },
          { ten: 'Tổng tiền đầu ra', so: true, o: (h) => tien(h.tong_tien_dau_ra) },
          { ten: 'Ghi chú', o: (h) => h.ghi_chu ?? '—' },
          ...(sua
            ? [
                {
                  ten: 'Thao tác',
                  o: (h: S['MonthlyInvoice']) => (
                    <NutHop nut="Sửa hóa đơn" ten={`Sửa hóa đơn tháng ${h.ky}`}>
                      {(dong) => <FormHoaDon khachId={khachId} hd={h} xong={dong} />}
                    </NutHop>
                  ),
                },
              ]
            : []),
        ]}
      />
    </The>
  );
}

function FormHoaDon({
  khachId,
  hd,
  khongPs,
  xong,
}: {
  khachId: string;
  hd?: S['MonthlyInvoice'];
  khongPs?: boolean;
  xong: () => void;
}) {
  const [goc] = useState<HoaDonNhap>(() => (hd ? hoaDonTuApi(hd) : hoaDonRong()));
  const [v, setV] = useState<HoaDonNhap>(() =>
    hd ? goc : khongPs ? hoaDonKhongPhatSinh() : hoaDonRong(),
  );
  const [ky, setKy] = useState(() => thangTruoc(homNay()));
  const [version, setVersion] = useState(hd?.version ?? 0);
  const moi = useQuery({
    queryKey: ['monthly-invoices', 'ban-ghi', hd?.id],
    enabled: !!hd,
    queryFn: () =>
      lay(
        api.GET('/v1/monthly-invoices', {
          params: { query: { khach_hang_id: khachId, ky: hd?.ky } },
        }),
      ),
  });
  const phienMoi = moi.data?.rows.find((r) => r.id === hd?.id)?.version ?? version;
  const [kq, setKq] = useState<S['MonthlyInvoiceResult'] | null>(null);
  const dat = (k: keyof HoaDonNhap) => (e: { target: { value: string } }) =>
    setV((x) => ({ ...x, [k]: e.target.value }));
  const { body, loi } = hoaDonThanhBody(v);
  const kyDung = !!hd || KY_THANG.test(ky);
  const m = useGhi(
    (_: void, khoa) =>
      hd
        ? lay(
            api.PATCH('/v1/monthly-invoices/{id}', {
              params: { path: { id: hd.id }, header: { 'If-Match': khop(version) } },
              body: thayDoi(body, hoaDonThanhBody(goc).body),
            }),
          )
        : lay(
            api.POST('/v1/monthly-invoices', {
              params: { header: { 'Idempotency-Key': khoa } },
              body: { ...body, khach_hang_id: khachId, ky },
            }),
          ),
    (r) => setKq(r),
  );
  const tt = tomTatTinhLai(kq?.tinh_lai);
  if (kq) {
    return (
      <div role="status">
        <p>
          Đã lưu hóa đơn tháng {kq.hoa_don_thang?.ky}. Công nợ của khách đã được tính lại
          {tt
            ? `: ${tt.so_dong_doi} dòng đổi, chênh lệch tổng tiền ${tien(tt.chenh_tong_tien)}.`
            : '.'}
        </p>
        {kq.tinh_lai && tt && tt.so_dong_doi > 0 ? (
          <Bang
            moTa="Dòng công nợ thay đổi"
            rows={kq.tinh_lai.dong.filter((d) => d.thay_doi)}
            cot={[
              { ten: 'Mã', o: (d) => d.code },
              { ten: 'Kỳ', o: (d) => d.ky },
              { ten: 'Tổng cũ', so: true, o: (d) => tien(d.cu.tong_tien) },
              { ten: 'Tổng mới', so: true, o: (d) => tien(d.moi.tong_tien) },
            ]}
          />
        ) : null}
        <div className="nhom-nut">
          <button type="button" className="chinh" onClick={xong}>
            Đóng
          </button>
        </div>
      </div>
    );
  }
  return (
    <Form
      nut="Lưu và tính lại công nợ"
      dangGui={m.isPending}
      voHieu={loi.length > 0 || !kyDung}
      loi={m.error}
      onGui={() => m.mutate()}
      phu={
        <XungDotPhienBan
          loi={m.error}
          moi={phienMoi}
          dangDung={version}
          dung={() => setVersion(phienMoi)}
        />
      }
    >
      {hd ? null : (
        <O
          ten="Tháng"
          type="month"
          required
          value={ky}
          onChange={(e) => setKy(e.target.value)}
          goiY="Mỗi khách chỉ có một bản ghi cho mỗi tháng; đã có thì hãy sửa bản cũ."
        />
      )}
      <label className="o rong">
        <span>
          <input
            type="checkbox"
            checked={v.khong_phat_sinh}
            onChange={(e) =>
              setV((x) => ({
                ...x,
                khong_phat_sinh: e.target.checked,
                ...(e.target.checked ? { so_hd_dau_vao: '0', so_hd_dau_ra: '0' } : {}),
              }))
            }
          />{' '}
          Tháng không phát sinh hóa đơn
        </span>
      </label>
      <O
        ten="Số hóa đơn đầu vào"
        inputMode="numeric"
        disabled={v.khong_phat_sinh}
        value={v.so_hd_dau_vao}
        onChange={dat('so_hd_dau_vao')}
      />
      <O
        ten="Số hóa đơn đầu ra"
        inputMode="numeric"
        disabled={v.khong_phat_sinh}
        value={v.so_hd_dau_ra}
        onChange={dat('so_hd_dau_ra')}
      />
      <O
        ten="Tổng tiền đầu vào (₫)"
        inputMode="numeric"
        value={v.tong_tien_dau_vao}
        onChange={dat('tong_tien_dau_vao')}
      />
      <O
        ten="Tổng tiền đầu ra (₫)"
        inputMode="numeric"
        value={v.tong_tien_dau_ra}
        onChange={dat('tong_tien_dau_ra')}
      />
      <O
        ten="Thuế GTGT đầu vào (₫)"
        inputMode="numeric"
        value={v.thue_gtgt_dau_vao}
        onChange={dat('thue_gtgt_dau_vao')}
      />
      <O
        ten="Thuế GTGT đầu ra (₫)"
        inputMode="numeric"
        value={v.thue_gtgt_dau_ra}
        onChange={dat('thue_gtgt_dau_ra')}
      />
      <O
        ten="Số tờ khai XNK"
        inputMode="numeric"
        value={v.to_khai_xnk}
        onChange={dat('to_khai_xnk')}
      />
      <OVan ten="Ghi chú" value={v.ghi_chu} onChange={dat('ghi_chu')} />
      {loi.length ? (
        <div className="rong" role="alert">
          <ul>
            {loi.map((l) => (
              <li key={l}>{l}</li>
            ))}
          </ul>
        </div>
      ) : null}
    </Form>
  );
}
