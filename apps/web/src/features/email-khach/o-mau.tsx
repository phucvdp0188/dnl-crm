'use client';

/** Các ô "Email gửi khách" trong form mẫu việc (ghi cần `CAIDAT`). */
import { useState } from 'react';
import { O, OChon, OVan } from '../../components/ui';
import type { S } from '../../lib/kieu';
import { BIEN_EMAIL, CHE_DO_MAU, chenBien, type tuMauEmail } from './quy-tac';

type FormEmail = ReturnType<typeof tuMauEmail>;

export function OEmailMau({ v, doi }: { v: FormEmail; doi: (x: Partial<FormEmail>) => void }) {
  // Vị trí con trỏ lần cuối trong ô nội dung; chưa bấm vào thì chèn ở cuối.
  const [viTri, setViTri] = useState<number | null>(null);
  const bat = v.email_kh_che_do !== 'khong';
  return (
    <>
      <OChon
        ten="Email gửi khách"
        luaChon={Object.entries(CHE_DO_MAU).map(([ma, nhan]) => ({ ma, nhan }))}
        value={v.email_kh_che_do}
        onChange={(e) => doi({ email_kh_che_do: e.target.value as S['TaskEmailMode'] })}
      />
      {v.email_kh_che_do === 'tu_dong' ? (
        <O
          ten="Ngày tự gửi trong tháng"
          type="number"
          min={1}
          max={28}
          value={v.email_kh_ngay_gui}
          onChange={(e) => doi({ email_kh_ngay_gui: e.target.value })}
          goiY="Để trống là gửi từ ngày việc được tạo."
        />
      ) : null}
      {bat ? (
        <>
          <O
            ten="Tiêu đề email"
            required
            maxLength={250}
            value={v.email_kh_tieu_de}
            onChange={(e) => doi({ email_kh_tieu_de: e.target.value })}
          />
          <OVan
            ten="Nội dung email"
            required
            rows={8}
            maxLength={8000}
            value={v.email_kh_noi_dung}
            onChange={(e) => doi({ email_kh_noi_dung: e.target.value })}
            onSelect={(e) => setViTri(e.currentTarget.selectionStart)}
          />
          <OChon
            ten="Chèn biến vào nội dung"
            trong="— Chọn biến —"
            luaChon={BIEN_EMAIL.map((b) => ({ ma: b.ten, nhan: `${b.nhan} {{${b.ten}}}` }))}
            value=""
            onChange={(e) => {
              if (!e.target.value) return;
              doi({ email_kh_noi_dung: chenBien(v.email_kh_noi_dung, viTri, e.target.value) });
              if (viTri !== null) setViTri(viTri + e.target.value.length + 4);
            }}
          />
        </>
      ) : null}
    </>
  );
}
