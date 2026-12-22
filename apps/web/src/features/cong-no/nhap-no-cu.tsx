'use client';

/** Nhập nợ cũ (`/v1/receivables:import-old`): đọc bảng → xem trước → bỏ chọn dòng → ghi. */
import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { Bang, LoiHop, Nhan, O } from '../../components/ui';
import { api, lay, phien, API_URL, type LoiApi } from '../../lib/api';
import { ngay, tien } from '../../lib/dinh-dang';
import { useGhi } from '../../lib/hooks';
import type { S } from '../../lib/kieu';
import { docNoCu } from './dan-bang';
import { NguonBang } from './nguon-bang';

const TRANG_THAI = {
  moi: { nhan: 'Mới', mau: 'tot' },
  da_co: { nhan: 'Đã có', mau: 'canh' },
  trung_file: { nhan: 'Trùng trong file', mau: 'canh' },
  loi: { nhan: 'Lỗi', mau: 'xau' },
} as const;

async function taiMau(): Promise<void> {
  const r = await phien.fetch(new Request(`${API_URL}/v1/receivables:import-old/template`));
  if (!r.ok) throw new Error('Không tải được file mẫu.');
  const url = URL.createObjectURL(await r.blob());
  const a = document.createElement('a');
  a.href = url;
  a.download = 'mau-no-cu.csv';
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

export function FormNhapNoCu({ xong }: { xong: () => void }) {
  const [hang, setHang] = useState<string[][] | null>(null);
  const [kyMacDinh, setKyMacDinh] = useState('');
  const [bo, setBo] = useState<Set<number>>(new Set());
  const [loiMau, setLoiMau] = useState<Error | null>(null);
  const bang = hang ? docNoCu(hang) : null;
  const than = () => ({
    rows: bang && bang.loi === null ? bang.dong : [],
    ...(kyMacDinh.trim() ? { ky_mac_dinh: kyMacDinh.trim() } : {}),
  });
  const xem = useMutation<S['ImportOldResult'], LoiApi, void>({
    mutationFn: () =>
      lay(api.POST('/v1/receivables:import-old', { body: { ...than(), xem_truoc: true } })),
  });
  const ghi = useGhi((chon: number[], khoa) =>
    lay(
      api.POST('/v1/receivables:import-old', {
        params: { header: { 'Idempotency-Key': khoa } },
        body: { ...than(), chon, xem_truoc: false },
      }),
    ),
  );
  const lamLai = () => {
    xem.reset();
    ghi.reset();
    setBo(new Set());
  };
  const kq = xem.data;
  const chon = kq?.dong.filter((d) => d.trang_thai === 'moi' && !bo.has(d.stt)) ?? [];

  if (ghi.data) {
    return (
      <div role="status">
        <p>
          Đã nhập <strong>{ghi.data.da_ghi}</strong> dòng nợ cũ.
        </p>
        <div className="nhom-nut">
          <button type="button" className="chinh" onClick={xong}>
            Xong
          </button>
        </div>
      </div>
    );
  }
  return (
    <div>
      <p className="mo">
        Cột: mã khách hoặc MST hoặc tên khách, số tiền; thêm kỳ, đã thu, hạn thanh toán, diễn giải
        nếu có. Tối đa 2.000 dòng. Dòng đã nhập trước đó được báo và bỏ qua.
      </p>
      <div className="nhom-nut">
        <button
          type="button"
          onClick={() => {
            setLoiMau(null);
            void taiMau().catch((e: Error) => setLoiMau(e));
          }}
        >
          Tải file mẫu
        </button>
      </div>
      <LoiHop loi={loiMau} />
      <NguonBang
        doi={(h) => {
          setHang(h);
          lamLai();
        }}
      />
      <O
        ten="Kỳ mặc định"
        value={kyMacDinh}
        goiY="Cho dòng không ghi kỳ (ví dụ 2025, 12/2025, Q4/2025). Trống là năm trước."
        onChange={(e) => {
          setKyMacDinh(e.target.value);
          lamLai();
        }}
      />
      {bang && bang.loi !== null ? (
        <p role="alert" className="bao loi">
          {bang.loi}
        </p>
      ) : null}
      <LoiHop loi={xem.error ?? ghi.error} />
      <div className="nhom-nut">
        <button
          type="button"
          className={kq ? undefined : 'chinh'}
          disabled={!bang || bang.loi !== null || xem.isPending}
          onClick={() => {
            lamLai();
            xem.mutate();
          }}
        >
          {xem.isPending ? 'Đang xem…' : 'Xem trước'}
        </button>
        {kq ? (
          <button
            type="button"
            className="chinh"
            disabled={ghi.isPending || chon.length === 0}
            onClick={() => ghi.mutate(chon.map((d) => d.stt))}
          >
            {ghi.isPending ? 'Đang nhập…' : `Nhập ${chon.length} dòng`}
          </button>
        ) : null}
      </div>
      {kq ? (
        <section aria-label="Kết quả xem trước nợ cũ">
          <p role="status">
            <strong>{kq.so_moi}</strong> dòng mới (còn phải thu{' '}
            <strong>{tien(kq.tong_con_lai_moi)}</strong>), {kq.so_da_co} đã có hoặc trùng,{' '}
            {kq.so_loi} lỗi. Chưa ghi gì.
          </p>
          <Bang
            moTa="Dòng nợ cũ"
            toiDa={50}
            rows={kq.dong.map((d) => ({ ...d, id: String(d.stt) }))}
            cot={[
              {
                ten: 'Chọn',
                o: (d) =>
                  d.trang_thai === 'moi' ? (
                    <input
                      type="checkbox"
                      aria-label={`Chọn dòng ${d.stt}`}
                      checked={!bo.has(d.stt)}
                      onChange={() =>
                        setBo((x) => {
                          const y = new Set(x);
                          if (!y.delete(d.stt)) y.add(d.stt);
                          return y;
                        })
                      }
                    />
                  ) : null,
              },
              { ten: 'Dòng', so: true, o: (d) => d.stt },
              { ten: 'Khách', o: (d) => d.ten_khach_hang ?? d.ma_khach_hang ?? '—' },
              { ten: 'Kỳ', o: (d) => d.ky ?? '—' },
              { ten: 'Số tiền', so: true, o: (d) => tien(d.so_tien) },
              { ten: 'Đã thu', so: true, o: (d) => tien(d.da_thu) },
              { ten: 'Hạn TT', o: (d) => ngay(d.han_tt) },
              {
                ten: 'Kết quả',
                o: (d) => (
                  <>
                    <Nhan mau={TRANG_THAI[d.trang_thai].mau}>{TRANG_THAI[d.trang_thai].nhan}</Nhan>
                    {d.loi ? ` ${d.loi}` : ''}
                  </>
                ),
              },
            ]}
          />
        </section>
      ) : null}
    </div>
  );
}
