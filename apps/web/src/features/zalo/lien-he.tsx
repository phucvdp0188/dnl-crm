'use client';

/** Trạng thái Zalo và mã liên kết của một người liên hệ (`TD_GUI`, trong phạm vi). */
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { CacTruong, LoiHop, Nhan, O, Tai, Truong } from '../../components/ui';
import { api, lay } from '../../lib/api';
import { thoiDiem } from '../../lib/dinh-dang';
import { useGhi, useMe, useQuyen } from '../../lib/hooks';
import { moTaCuaSo } from './quy-tac';

export function useXemZalo() {
  const me = useMe();
  return useQuyen()('TD_GUI') && me.actor_type === 'staff';
}

export function ZaloLienHe({ lienHeId }: { lienHeId: string }) {
  const [hoi, setHoi] = useState<'ma' | 'go' | null>(null);
  const [daChep, setDaChep] = useState(false);
  const q = useQuery({
    queryKey: ['zalo', 'lien-he', lienHeId],
    queryFn: () => lay(api.GET('/v1/contacts/{id}/zalo', { params: { path: { id: lienHeId } } })),
    retry: false,
  });
  const duong = { params: { path: { id: lienHeId } } };
  const doi = useGhi(
    (viec: 'ma' | 'go') =>
      lay(
        viec === 'ma'
          ? api.POST('/v1/contacts/{id}/zalo:reset-code', duong)
          : api.POST('/v1/contacts/{id}/zalo:unlink', duong),
      ),
    () => {
      setHoi(null);
      setDaChep(false);
    },
  );
  return (
    <Tai q={q}>
      {(z) => (
        <div className="luoi-o">
          <div className="rong">
            <CacTruong>
              <Truong ten="Liên kết">
                <Nhan mau={z.da_lien_ket ? 'tot' : 'thuong'}>
                  {z.da_lien_ket ? 'Đã liên kết' : 'Chưa liên kết'}
                </Nhan>
              </Truong>
              <Truong ten="Tên Zalo">{z.ten_zalo}</Truong>
              <Truong ten="Khách nhắn lần cuối">
                {z.tuong_tac_cuoi ? thoiDiem(z.tuong_tac_cuoi) : null}
              </Truong>
              <Truong ten="Cửa sổ tư vấn">{z.da_lien_ket ? moTaCuaSo(z.cua_so) : null}</Truong>
            </CacTruong>
          </div>
          <O ten="Mã liên kết" readOnly value={z.ma} />
          <p className="rong mo">
            Gửi mã cho khách: khách nhắn nguyên chuỗi này vào Zalo OA của công ty.
          </p>
          <div className="rong">
            <LoiHop loi={doi.error} />
            {hoi ? (
              <>
                <p>
                  {hoi === 'ma'
                    ? 'Cấp mã mới? Mã đang dùng sẽ hết hiệu lực.'
                    : 'Gỡ liên kết Zalo? Khách phải nhắn mã lại để nhận tin qua Zalo.'}
                </p>
                <div className="nhom-nut">
                  <button
                    type="button"
                    className="nguy-hiem"
                    disabled={doi.isPending}
                    onClick={() => doi.mutate(hoi)}
                  >
                    {hoi === 'ma' ? 'Cấp mã mới' : 'Gỡ liên kết'}
                  </button>
                  <button type="button" onClick={() => setHoi(null)}>
                    Hủy
                  </button>
                </div>
              </>
            ) : (
              <div className="nhom-nut">
                <button
                  type="button"
                  onClick={() => {
                    // Trang http (không có clipboard) thì người dùng tự bôi đen để chép.
                    void navigator.clipboard?.writeText(z.ma).then(
                      () => setDaChep(true),
                      () => setDaChep(false),
                    );
                  }}
                >
                  {daChep ? 'Đã sao chép' : 'Sao chép mã'}
                </button>
                <button type="button" onClick={() => setHoi('ma')}>
                  Đổi mã
                </button>
                {z.da_lien_ket ? (
                  <button type="button" className="nguy-hiem" onClick={() => setHoi('go')}>
                    Gỡ Zalo
                  </button>
                ) : null}
              </div>
            )}
          </div>
        </div>
      )}
    </Tai>
  );
}
