'use client';

/** Theo dõi tin đi (`CAIDAT`): lọc hàng đợi `sys.tin_di`, gửi lại tay tin lỗi hoặc không rõ đã gửi. */
import { useState } from 'react';
import { ChonKhach } from '../../components/chon';
import {
  Bang,
  LocNhanh,
  LoiHop,
  Nhan,
  NutHop,
  OChon,
  Tai,
  TaiThem,
  ThanhLoc,
  The,
  TieuDe,
} from '../../components/ui';
import { api, lay } from '../../lib/api';
import { thoiDiem } from '../../lib/dinh-dang';
import { useDanhSach, useGhi, useQuyen } from '../../lib/hooks';
import type { S } from '../../lib/kieu';
import { TabCaiDat } from '../cai-dat/chung';
import { guiLaiDuoc, KENH, LOAI, nhanLoai, TRANG_THAI } from './quy-tac';

type Tin = S['OutboxMessage'];

const luaChon = (o: Record<string, string>) =>
  Object.entries(o).map(([ma, nhan]) => ({ ma, nhan }));

function GuiLai({ t, dong }: { t: Tin; dong: () => void }) {
  const gui = useGhi(
    (_: void, khoa) =>
      lay(
        api.POST('/v1/outbox/{id}:retry', {
          params: { path: { id: t.id }, header: { 'Idempotency-Key': khoa } },
        }),
      ),
    dong,
  );
  return (
    <div className="luoi-o">
      <p>
        Gửi lại {t.code} tới {t.den}?
      </p>
      {t.trang_thai === 'khong_ro' ? (
        <p>Lần trước có thể tin đã tới nơi: gửi lại thì khách có thể nhận hai tin.</p>
      ) : null}
      <LoiHop loi={gui.error} />
      <div className="nhom-nut">
        <button
          type="button"
          className="chinh"
          disabled={gui.isPending}
          onClick={() => gui.mutate()}
        >
          {gui.isPending ? 'Đang gửi…' : 'Xác nhận gửi lại'}
        </button>
        <button type="button" onClick={dong}>
          Hủy
        </button>
      </div>
    </div>
  );
}

function DanhSach() {
  const [trangThai, setTrangThai] = useState('');
  const [kenh, setKenh] = useState('');
  const [loai, setLoai] = useState('');
  const [khachId, setKhachId] = useState('');
  const loc = {
    trang_thai: (trangThai || undefined) as S['OutboxStatus'] | undefined,
    kenh: (kenh || undefined) as S['OutboxChannel'] | undefined,
    loai: loai || undefined,
    khach_hang_id: khachId || undefined,
  };
  const q = useDanhSach<Tin>(['outbox', loc], (cursor) =>
    lay(api.GET('/v1/outbox', { params: { query: { ...loc, cursor } } })),
  );
  return (
    <>
      <LocNhanh
        ten="Trạng thái"
        luaChon={Object.entries(TRANG_THAI).map(([ma, v]) => ({ ma, nhan: v.nhan }))}
        value={trangThai}
        doi={setTrangThai}
      />
      <ThanhLoc dang={[kenh, loai, khachId].filter(Boolean).length}>
        <OChon
          ten="Kênh"
          trong="Mọi kênh"
          luaChon={luaChon(KENH)}
          value={kenh}
          onChange={(e) => setKenh(e.target.value)}
        />
        <OChon
          ten="Loại tin"
          trong="Mọi loại"
          luaChon={luaChon(LOAI)}
          value={loai}
          onChange={(e) => setLoai(e.target.value)}
        />
        <ChonKhach giaTri={khachId} doi={setKhachId} />
      </ThanhLoc>
      <Tai q={{ data: q.data, error: q.error, refetch: q.refetch }}>
        {() => (
          <The>
            <Bang
              moTa="Tin đi"
              rows={q.rows}
              rong="Không có tin nào."
              cot={[
                { ten: 'Mã', o: (t) => t.code },
                { ten: 'Loại tin', o: (t) => nhanLoai(t.loai) },
                { ten: 'Kênh', o: (t) => KENH[t.kenh] },
                {
                  ten: 'Người nhận',
                  o: (t) => <span style={{ overflowWrap: 'anywhere' }}>{t.den}</span>,
                },
                { ten: 'Khách', o: (t) => t.ten_khach_hang ?? '—' },
                { ten: 'Tiêu đề', o: (t) => t.tieu_de ?? '—' },
                {
                  ten: 'Trạng thái',
                  o: (t) => (
                    <>
                      <Nhan mau={TRANG_THAI[t.trang_thai].mau}>
                        {TRANG_THAI[t.trang_thai].nhan}
                      </Nhan>
                      {t.ket_qua_ma ? <span className="mo"> {t.ket_qua_ma}</span> : null}
                    </>
                  ),
                },
                { ten: 'Lần thử', so: true, o: (t) => t.so_lan },
                { ten: 'Lúc', o: (t) => thoiDiem(t.lan_cuoi ?? t.created_at) },
                {
                  ten: 'Thao tác',
                  o: (t) =>
                    guiLaiDuoc(t) ? (
                      <NutHop nut="Gửi lại" ten={`Gửi lại ${t.code}`}>
                        {(dong) => <GuiLai t={t} dong={dong} />}
                      </NutHop>
                    ) : (
                      '—'
                    ),
                },
              ]}
            />
            <TaiThem q={q} />
          </The>
        )}
      </Tai>
    </>
  );
}

export function TrangTinDi() {
  const coQuyen = useQuyen();
  return (
    <>
      <TieuDe ten="Tin đi" phu="Thư và tin nhắn hệ thống đã xếp gửi" />
      <TabCaiDat />
      {coQuyen('CAIDAT') ? <DanhSach /> : <p className="mo">Bạn không có quyền xem trang này.</p>}
    </>
  );
}
