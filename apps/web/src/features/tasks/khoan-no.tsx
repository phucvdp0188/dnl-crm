'use client';

/**
 * Chọn khoản nợ thuế, BHXH đưa vào email của việc "Thông báo nộp …" (`AppBosung.html:noSlot`). Hiện khi tên
 * việc hoặc mẫu là thông báo nộp, hoặc việc đã gắn khoản. Người không xem được nợ thì không thấy ô.
 */
import { ky_hien_thi, loai_thong_bao_nop, ngay_viet_nam } from '@dnl/domain';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { LoiHop } from '../../components/ui';
import { api, lay, LoiApi } from '../../lib/api';
import { ngay, tien } from '../../lib/dinh-dang';
import { useQuyen } from '../../lib/hooks';
import { layHetTrang } from '../../lib/xuat';
import {
  dangChon,
  doiChon,
  hanGoiY,
  khoanHien,
  tongNo,
  tuNoBaoHiem,
  tuNoThue,
  type KhoanGan,
  type KhoanNo,
} from './khoan-no-quy-tac';

interface Props {
  khachHangId: string;
  /** Tên việc và tên mẫu đang chọn. */
  ten: (string | null | undefined)[];
  chon: KhoanGan[];
  doi: (ds: KhoanGan[]) => void;
  /** Có thì là việc mới: tích sẵn mọi khoản còn nợ và gợi ý hạn xử lý. */
  goiYHan?: (han: string) => void;
}

async function taiNo(khach_hang_id: string): Promise<KhoanNo[]> {
  const thue = await layHetTrang((cursor) =>
    lay(api.GET('/v1/tax-debts', { params: { query: { khach_hang_id, cursor } } })),
  );
  const bh = await layHetTrang((cursor) =>
    lay(api.GET('/v1/insurance-debts', { params: { query: { khach_hang_id, cursor } } })),
  );
  return [...thue.map(tuNoThue), ...bh.map(tuNoBaoHiem)];
}

export function ChonKhoanNo({ khachHangId, ten, chon, doi, goiYHan }: Props) {
  const coQuyen = useQuyen();
  const loai = ten.map((t) => loai_thong_bao_nop(t)).find((x) => !!x) ?? null;
  // Việc đã gắn khoản từ trước thì xem được cả hai loại.
  const [coSan] = useState(() => !goiYHan && chon.length > 0);
  const hien = !!khachHangId && coQuyen('KH_XEM') && (!!loai || chon.length > 0);
  const q = useQuery({
    queryKey: ['khoan-no-viec', khachHangId],
    enabled: hien,
    retry: false,
    queryFn: () => taiNo(khachHangId),
  });

  const dat = (ds: KhoanGan[]) => {
    doi(ds);
    const han = goiYHan && q.data ? hanGoiY(q.data, ds, ngay_viet_nam()) : null;
    if (han) goiYHan?.(han);
  };

  // Đổi khách thì bỏ lựa chọn của khách cũ.
  const khachCu = useRef(khachHangId);
  // Mỗi (khách, loại) chỉ tích sẵn một lần, để bỏ tích không bị tích lại.
  const daTich = useRef('');
  useEffect(() => {
    if (khachCu.current !== khachHangId) {
      khachCu.current = khachHangId;
      daTich.current = '';
      if (chon.length) return doi([]);
    }
    const khoa = `${khachHangId}|${loai}`;
    if (!goiYHan || !loai || !q.data || chon.length || daTich.current === khoa) return;
    daTich.current = khoa;
    dat(khoanHien(q.data, loai, []).map((k) => ({ loai: k.loai, id: k.id })));
  });

  // Mảng Pháp lý không xem nợ: ẩn hẳn ô.
  if (!hien || (q.error instanceof LoiApi && q.error.status === 403)) return null;
  if (!q.data) {
    return q.error ? (
      <LoiHop loi={q.error} />
    ) : (
      <p className="mo rong" role="status">
        Đang lấy các khoản nợ thuế, bảo hiểm của khách…
      </p>
    );
  }
  const ds = khoanHien(q.data, coSan ? null : loai, chon);
  if (!ds.length) {
    return (
      <p className="mo rong">
        Khách không còn khoản nợ thuế, bảo hiểm nào. Cập nhật số phải nộp ở Hồ sơ và dữ liệu để
        email liệt kê số tiền.
      </p>
    );
  }
  const soChon = q.data.filter((k) => dangChon(chon, k)).length;
  return (
    <fieldset className="rong o chon-nhieu">
      <legend>
        Khoản cần nộp đưa vào thông báo (
        {soChon ? `${soChon} khoản, ${tien(tongNo(q.data, chon))}` : 'chưa chọn'})
      </legend>
      <div>
        {ds.map((k) => (
          <label key={`${k.loai}:${k.id}`}>
            <input
              type="checkbox"
              checked={dangChon(chon, k)}
              onChange={(e) => dat(doiChon(chon, k, e.target.checked))}
            />{' '}
            {[
              k.ten,
              k.ky ? `kỳ ${ky_hien_thi(k.ky)}` : null,
              k.han_nop ? `hạn ${ngay(k.han_nop)}` : null,
              tien(k.con_no),
            ]
              .filter(Boolean)
              .join(' · ')}
          </label>
        ))}
      </div>
      <p className="mo">Không chọn khoản nào thì email lấy mọi khoản còn nợ.</p>
    </fieldset>
  );
}
