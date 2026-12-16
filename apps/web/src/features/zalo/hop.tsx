'use client';

/**
 * Hộp Zalo chưa liên kết (`TD_GUI`): người đã nhắn vào OA mà chưa gắn người liên hệ nào. Chọn khách rồi chọn
 * người liên hệ của khách đó, vì vai Nhân viên không xem được danh bạ chung (`CO_HOI`).
 */
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { ChonKhach } from '../../components/chon';
import { Bang, HopThoai, LoiHop, OChon, Tai, The, ThongBaoTot, TieuDe } from '../../components/ui';
import { api, lay } from '../../lib/api';
import { thoiDiem } from '../../lib/dinh-dang';
import { useGhi, useQuyen } from '../../lib/hooks';
import type { S } from '../../lib/kieu';

type Dong = S['ZaloUnlinked'] & { id: string };

const tenCua = (d: Dong) => d.ten_zalo ?? `Zalo ${d.uid}`;

function FormGan({ d, xong }: { d: Dong; xong: (kq: S['ZaloAssignResult']) => void }) {
  const [khachId, setKhachId] = useState('');
  const [lienHeId, setLienHeId] = useState('');
  const khach = useQuery({
    queryKey: ['customers', khachId],
    queryFn: () => lay(api.GET('/v1/customers/{id}', { params: { path: { id: khachId } } })),
    enabled: !!khachId,
  });
  const gan = useGhi(
    (xacNhan: boolean) =>
      lay(
        api.POST('/v1/zalo/unlinked/{uid}:assign', {
          params: { path: { uid: d.uid } },
          body: { lien_he_id: lienHeId, ...(xacNhan ? { xac_nhan: true } : {}) },
        }),
      ),
    xong,
  );
  const trungUid = gan.error?.code === 'uid_da_lien_ket';
  const rows = khach.data?.lien_he ?? [];
  return (
    <form
      className="luoi-o"
      onSubmit={(e) => {
        e.preventDefault();
        gan.mutate(trungUid);
      }}
    >
      <p className="rong">Tin cuối: {d.tin_cuoi ?? '(nội dung đã xóa)'}</p>
      <ChonKhach
        required
        giaTri={khachId}
        doi={(id) => {
          setKhachId(id);
          setLienHeId('');
          gan.reset();
        }}
      />
      <OChon
        ten="Người liên hệ"
        required
        trong="— Chọn người liên hệ —"
        disabled={!khachId}
        luaChon={rows.map((l) => ({
          ma: l.lien_he_id,
          nhan: [l.ho_ten, l.vai_tro, l.sdt].filter(Boolean).join(' · '),
        }))}
        value={lienHeId}
        onChange={(e) => {
          setLienHeId(e.target.value);
          gan.reset();
        }}
      />
      {khach.data && !rows.length ? (
        <p className="rong mo">Khách này chưa có người liên hệ: thêm ở hồ sơ khách trước.</p>
      ) : null}
      <div className="rong">
        <LoiHop loi={khach.error ?? gan.error} />
        <div className="nhom-nut">
          <button type="submit" className="chinh" disabled={!lienHeId || gan.isPending}>
            {gan.isPending ? 'Đang gửi…' : trungUid ? 'Vẫn gán' : 'Gán'}
          </button>
        </div>
      </div>
    </form>
  );
}

function DanhSach() {
  const [dangGan, setDangGan] = useState<Dong | null>(null);
  const [daGan, setDaGan] = useState('');
  const q = useQuery({
    queryKey: ['zalo', 'chua-lien-ket'],
    queryFn: () => lay(api.GET('/v1/zalo/unlinked', { params: { query: { limit: 100 } } })),
    retry: false,
  });
  return (
    <>
      {daGan ? <ThongBaoTot>{daGan}</ThongBaoTot> : null}
      <Tai q={q}>
        {({ rows }) => (
          <The>
            <Bang<Dong>
              moTa="Người nhắn Zalo chưa liên kết"
              rows={rows.map((r) => ({ ...r, id: r.uid }))}
              rong="Không còn người nhắn nào chờ gán."
              cot={[
                { ten: 'Tên Zalo', o: (d) => tenCua(d) },
                { ten: 'Tin cuối', o: (d) => d.tin_cuoi ?? '(nội dung đã xóa)' },
                { ten: 'Số tin', so: true, o: (d) => d.so_tin },
                { ten: 'Lúc', o: (d) => thoiDiem(d.tin_cuoi_luc) },
                {
                  ten: 'Thao tác',
                  o: (d) => (
                    <button
                      type="button"
                      onClick={() => {
                        setDaGan('');
                        setDangGan(d);
                      }}
                    >
                      Gán
                    </button>
                  ),
                },
              ]}
            />
          </The>
        )}
      </Tai>
      <HopThoai
        ten={dangGan ? `Gán ${tenCua(dangGan)}` : 'Gán'}
        mo={!!dangGan}
        dong={() => setDangGan(null)}
      >
        {dangGan ? (
          <FormGan
            d={dangGan}
            xong={(kq) => {
              setDaGan(`Đã gán, chuyển ${kq.so_tin_chuyen} tin vào trao đổi của khách.`);
              setDangGan(null);
            }}
          />
        ) : null}
      </HopThoai>
    </>
  );
}

export function TrangHopZalo() {
  const coQuyen = useQuyen();
  return (
    <>
      <TieuDe ten="Zalo chờ gán" phu="Người nhắn vào OA chưa gắn với người liên hệ nào" />
      {coQuyen('TD_GUI') ? <DanhSach /> : <p className="mo">Bạn không có quyền xem trang này.</p>}
    </>
  );
}
