'use client';

/** Cài đặt → Website (`CAIDAT`): trạng thái kết nối plugin WordPress, bật tắt, người nhận. Khóa không qua web. */
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { ChonNhanVien } from '../../components/chon';
import {
  CacTruong,
  LoiHop,
  Nhan,
  O,
  Tai,
  The,
  ThongBaoTot,
  TieuDe,
  Truong,
} from '../../components/ui';
import { api, lay } from '../../lib/api';
import { thoiDiem } from '../../lib/dinh-dang';
import { useGhi, useQuyen } from '../../lib/hooks';
import type { S } from '../../lib/kieu';
import { TabCaiDat } from '../cai-dat/chung';
import { bodyWebsite, canhBaoNguoiNhan, nhanKetNoi, type SuaWeb } from './quy-tac';

function KetNoi({ tt }: { tt: S['WebsiteStatus'] }) {
  const [daChep, setDaChep] = useState(false);
  const trangThai = nhanKetNoi(tt);
  return (
    <The ten="Kết nối website">
      <CacTruong>
        <Truong ten="Trạng thái">
          <Nhan mau={trangThai.mau}>{trangThai.nhan}</Nhan>
        </Truong>
        <Truong ten="Khóa kết nối">{tt.co_khoa ? 'Đã cấu hình trên máy chủ' : 'Chưa có'}</Truong>
        <Truong ten="Lần gọi cuối">
          {tt.lan_cuoi ? thoiDiem(tt.lan_cuoi) : 'Chưa có lần gọi nào'}
        </Truong>
        <Truong ten="Khách để lại thông tin, 30 ngày">{tt.so_lead_30_ngay}</Truong>
        <Truong ten="Tổng từ website">{tt.so_lead}</Truong>
      </CacTruong>
      <O
        ten="Địa chỉ app"
        goiY={'Dán vào ô "Địa chỉ app" của plugin DNL Connector.'}
        readOnly
        value={tt.url}
        onFocus={(e) => e.target.select()}
      />
      <div className="nhom-nut">
        <button
          type="button"
          onClick={() => {
            // Trang http (không có clipboard) thì người dùng tự bôi đen để chép.
            void navigator.clipboard?.writeText(tt.url).then(
              () => setDaChep(true),
              () => setDaChep(false),
            );
          }}
        >
          Sao chép địa chỉ
        </button>
      </div>
      {daChep ? <ThongBaoTot>Đã sao chép địa chỉ.</ThongBaoTot> : null}
      {tt.co_khoa_cu ? (
        <p className="mo">
          Đang xoay khóa: máy chủ còn nhận cả khóa cũ. Đổi khóa trong plugin xong thì người vận hành
          gỡ khóa cũ.
        </p>
      ) : null}
      <p className="mo">
        Khóa do người vận hành đặt bằng cấu hình <code>WEB_KET_NOI_KHOA</code> trên máy chủ và dán
        vào plugin; web không hiện khóa.
      </p>
    </The>
  );
}

function NhanKhach({ tt }: { tt: S['WebsiteStatus'] }) {
  const [sua, setSua] = useState<SuaWeb>({});
  const luu = useGhi(
    (body: S['WebsiteConfigPatch']) => lay(api.PATCH('/v1/integrations/wordpress', { body })),
    () => setSua({}),
  );
  const body = bodyWebsite(tt, sua);
  const canhBao = canhBaoNguoiNhan(tt);
  const doi = (v: SuaWeb) => {
    setSua((cu) => ({ ...cu, ...v }));
    luu.reset();
  };
  return (
    <The ten="Nhận khách">
      <form
        className="luoi-o"
        onSubmit={(e) => {
          e.preventDefault();
          if (body) luu.mutate(body);
        }}
      >
        <label className="rong">
          <input
            type="checkbox"
            checked={sua.bat ?? tt.bat}
            onChange={(e) => doi({ bat: e.target.checked })}
          />{' '}
          Nhận khách từ website
        </label>
        <ChonNhanVien
          ten="Người nhận khách"
          trong="Theo mặc định (Admin đầu tiên)"
          giaTri={sua.nguoi_nhan ?? tt.nguoi_nhan_id ?? ''}
          doi={(id) => doi({ nguoi_nhan: id })}
        />
        <div className="rong">
          {tt.nguoi_nhan_thuc_te ? <p>Khách mới đang về: {tt.nguoi_nhan_thuc_te.ho_ten}.</p> : null}
          {canhBao ? <p className="bao canh">{canhBao}</p> : null}
          <LoiHop loi={luu.error} />
          {luu.isSuccess ? <ThongBaoTot>Đã lưu.</ThongBaoTot> : null}
          <div className="nhom-nut">
            <button type="submit" className="chinh" disabled={!body || luu.isPending}>
              {luu.isPending ? 'Đang lưu…' : 'Lưu'}
            </button>
          </div>
        </div>
      </form>
    </The>
  );
}

function NoiDung() {
  const q = useQuery({
    queryKey: ['website', 'trang-thai'],
    queryFn: () => lay(api.GET('/v1/integrations/wordpress')),
  });
  return (
    <Tai q={q}>
      {(tt) => (
        <>
          <KetNoi tt={tt} />
          <NhanKhach tt={tt} />
        </>
      )}
    </Tai>
  );
}

export function TrangWebsite() {
  const coQuyen = useQuyen();
  return (
    <>
      <TieuDe ten="Website" phu="Nhận khách từ website WordPress" />
      <TabCaiDat />
      {coQuyen('CAIDAT') ? <NoiDung /> : <p className="mo">Bạn không có quyền xem trang này.</p>}
    </>
  );
}
