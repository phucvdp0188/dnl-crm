'use client';

/** Cài đặt → Zalo (`CAIDAT`): trạng thái kết nối OA và token. Không màn nào nhận hay hiện token, secret. */
import { useQuery } from '@tanstack/react-query';
import { useSearchParams } from 'next/navigation';
import { useState } from 'react';
import {
  CacTruong,
  LoiHop,
  Nhan,
  Tai,
  The,
  ThongBaoTot,
  TieuDe,
  Truong,
} from '../../components/ui';
import { api, lay } from '../../lib/api';
import { useGhi, useQuyen } from '../../lib/hooks';
import type { S } from '../../lib/kieu';
import { TabCaiDat } from '../cai-dat/chung';
import { CauHinhZalo } from './cau-hinh';
import { CHE_DO, hanToken } from './quy-tac';

function Han({ han, loai }: { han: string | null; loai: 'access' | 'refresh' }) {
  const [now] = useState(() => Date.now());
  const h = hanToken(han, now, loai);
  return <Nhan mau={h.mau}>{h.nhan}</Nhan>;
}

function KetNoi({ tt }: { tt: S['ZaloStatus'] }) {
  const ketNoi = useGhi(
    () => lay(api.POST('/v1/integrations/zalo/oauth:start')),
    // Rời web sang trang cấp quyền của Zalo; Zalo gọi về API rồi API chuyển lại trang này.
    (kq) => window.location.assign(kq.url),
  );
  const thu = useGhi(() => lay(api.POST('/v1/integrations/zalo:test')));
  return (
    <>
      <div className="nhom-nut">
        <button
          type="button"
          className="chinh"
          disabled={ketNoi.isPending}
          onClick={() => ketNoi.mutate()}
        >
          {tt.da_ket_noi ? 'Kết nối lại Zalo OA' : 'Kết nối Zalo OA'}
        </button>
        <button type="button" disabled={thu.isPending} onClick={() => thu.mutate()}>
          Thử kết nối
        </button>
      </div>
      <LoiHop loi={ketNoi.error ?? thu.error} />
      {thu.data ? (
        thu.data.ok ? (
          <ThongBaoTot>Kết nối được: {thu.data.ten_oa ?? 'OA không có tên'}.</ThongBaoTot>
        ) : (
          <LoiHop loi={new Error(`Zalo báo lỗi: ${thu.data.loi ?? 'không rõ'}`)} />
        )
      ) : null}
    </>
  );
}

function NoiDung() {
  const ketQua = useSearchParams().get('ket-qua');
  const q = useQuery({
    queryKey: ['zalo', 'trang-thai'],
    queryFn: () => lay(api.GET('/v1/integrations/zalo')),
  });
  return (
    <>
      {ketQua === 'thanh-cong' ? <ThongBaoTot>Đã kết nối Zalo OA.</ThongBaoTot> : null}
      {ketQua === 'loi' ? (
        <LoiHop loi={new Error('Kết nối Zalo OA không thành công. Bấm kết nối để thử lại.')} />
      ) : null}
      <Tai q={q}>
        {(tt) => (
          <The ten="Zalo Official Account">
            <CacTruong>
              <Truong ten="Chế độ">{CHE_DO[tt.che_do]}</Truong>
              <Truong ten="Kết nối">
                <Nhan mau={tt.da_ket_noi ? 'tot' : 'thuong'}>
                  {tt.da_ket_noi ? 'Đã kết nối' : 'Chưa kết nối'}
                </Nhan>
              </Truong>
              <Truong ten="Mã OA">{tt.oa_id}</Truong>
              <Truong ten="Access token">
                <Han han={tt.access_het_han} loai="access" />
              </Truong>
              <Truong ten="Refresh token">
                <Han han={tt.refresh_het_han} loai="refresh" />
              </Truong>
              <Truong ten="Địa chỉ webhook">
                <span style={{ overflowWrap: 'anywhere' }}>{tt.webhook_url}</span>
              </Truong>
            </CacTruong>
            {tt.che_do === 'tat' ? (
              <p className="mo">
                Tính năng Zalo đang tắt trên máy chủ. Người vận hành bật bằng cấu hình{' '}
                <code>ZALO_CHE_DO</code>.
              </p>
            ) : (
              <KetNoi tt={tt} />
            )}
          </The>
        )}
      </Tai>
      {q.data?.cau_hinh ? <CauHinhZalo cau={q.data.cau_hinh} /> : null}
    </>
  );
}

export function TrangZalo() {
  const coQuyen = useQuyen();
  return (
    <>
      <TieuDe ten="Zalo" phu="Kết nối Official Account" />
      <TabCaiDat />
      {coQuyen('CAIDAT') ? <NoiDung /> : <p className="mo">Bạn không có quyền xem trang này.</p>}
    </>
  );
}
