'use client';

/** Nhắc nợ: hàng đợi khách quá hạn, soạn thư nhắc, nhật ký trao đổi, cấu hình nhắc tự động. */
import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useState } from 'react';
import {
  Bang,
  Form,
  LoiHop,
  NutHop,
  O,
  OChon,
  OVan,
  Tai,
  The,
  ThongBaoTot,
  TieuDe,
  useXacNhan,
} from '../../components/ui';
import { api, lay } from '../../lib/api';
import { homNay, ngay, nhan, thoiDiem, tien } from '../../lib/dinh-dang';
import { useGhi, useNhanVien, useQuyen } from '../../lib/hooks';
import type { S } from '../../lib/kieu';
import { GhiChuGioiHan, GIOI_HAN_DONG, NoiDungMau, TabCongNo, useTenNhanVien } from './chung';
import { docMoc, LOAI_NHAT_KY, soTrongKhoang } from './quy-tac-van-hanh';
import { tuOptions } from './quy-tac';

export function HangDoiNhacNo() {
  const coQuyen = useQuyen();
  const nhanVien = useNhanVien();
  const ten = useTenNhanVien();
  const [nv, setNv] = useState('');
  const q = useQuery({
    queryKey: ['dunning-queue', nv],
    queryFn: () =>
      lay(
        api.GET('/v1/dunning/queue', {
          params: { query: { nv: nv || undefined, limit: GIOI_HAN_DONG } },
        }),
      ),
  });
  return (
    <>
      <TieuDe ten="Nhắc nợ" phu="Khách có khoản quá hạn (phí dịch vụ và đơn hàng).">
        {coQuyen('CAIDAT') ? (
          <NutHop nut="Nhắc tự động" ten="Cấu hình nhắc nợ tự động">
            {(dong) => <CauHinhNhacNo xong={dong} />}
          </NutHop>
        ) : null}
      </TieuDe>
      <TabCongNo />
      <div className="loc">
        <OChon
          ten="Nhân viên phụ trách"
          trong="Tất cả"
          luaChon={nhanVien.map((u) => ({ ma: u.id, nhan: u.ho_ten }))}
          value={nv}
          onChange={(e) => setNv(e.target.value)}
        />
      </div>
      <The ten="Khách cần đòi nợ">
        <Tai q={q}>
          {(d) => (
            <>
              <GhiChuGioiHan soDong={d.rows.length} />
              <Bang
                moTa="Khách cần đòi nợ"
                rows={d.rows.map((r) => ({ ...r, id: r.khach_hang_id }))}
                rong="Không có khoản quá hạn."
                cot={[
                  {
                    ten: 'Khách',
                    o: (r) => (
                      <Link href={`/customers/${r.khach_hang_id}`}>
                        {r.ten_khach_hang ?? r.ma_khach_hang}
                      </Link>
                    ),
                  },
                  {
                    ten: 'Liên hệ',
                    o: (r) => [r.sdt, r.email].filter(Boolean).join(' · ') || '—',
                  },
                  { ten: 'Trễ nhất (ngày)', so: true, o: (r) => r.tre_nhat },
                  { ten: 'Số khoản', so: true, o: (r) => r.so_khoan },
                  { ten: 'Nợ quá hạn', so: true, o: (r) => tien(r.tong_no) },
                  { ten: 'Phụ trách', o: (r) => ten(r.nv_phu_trach) },
                  {
                    ten: 'Thao tác',
                    o: (r) => (coQuyen('CN_THU') ? <NutNhacNo khachId={r.khach_hang_id} /> : '—'),
                  },
                ]}
              />
            </>
          )}
        </Tai>
      </The>
    </>
  );
}

function NutNhacNo({ khachId }: { khachId: string }) {
  return (
    <div className="nhom-nut">
      <NutHop nut="Nhắc nợ" ten="Soạn nhắc nợ">
        {() => <SoanNhacNo khachId={khachId} />}
      </NutHop>
      <NutHop nut="Ghi nhật ký" ten="Ghi nhật ký nhắc nợ">
        {(dong) => <FormNhatKy khachId={khachId} xong={dong} />}
      </NutHop>
    </div>
  );
}

function SoanNhacNo({ khachId }: { khachId: string }) {
  const [kq, setKq] = useState<S['DunningSendResult'] | null>(null);
  const m = useGhi(
    (_: string, khoa) =>
      lay(
        api.POST('/v1/customers/{id}/dunning:send', {
          params: { path: { id: khachId }, header: { 'Idempotency-Key': khoa } },
        }),
      ),
    setKq,
  );
  if (kq) {
    return (
      <>
        <ThongBaoTot>
          Đã ghi nhật ký. Nợ quá hạn {tien(kq.tong_no)} trên {kq.khoan.length} khoản.{' '}
          {kq.co_email ? `Email khách: ${kq.email}.` : 'Khách chưa có email: gọi hoặc nhắn Zalo.'}
        </ThongBaoTot>
        <NoiDungMau tieuDe={kq.tieu_de} noiDung={kq.noi_dung_mau} />
      </>
    );
  }
  return (
    <Form nut="Soạn thư nhắc" dangGui={m.isPending} loi={m.error} onGui={() => m.mutate(khachId)}>
      <p className="mo rong">
        Hệ thống không tự gửi: soạn nội dung để bạn gửi cho khách và ghi một dòng nhật ký.
      </p>
    </Form>
  );
}

function FormNhatKy({ khachId, xong }: { khachId: string; xong: () => void }) {
  const [v, setV] = useState({ loai: 'goi_dien', ghi_chu: '', hen_tra: '' });
  const dat = (k: keyof typeof v) => (e: { target: { value: string } }) =>
    setV((x) => ({ ...x, [k]: e.target.value }));
  const m = useGhi(
    (body: S['DunningLogCreate'], khoa) =>
      lay(
        api.POST('/v1/customers/{id}/dunning-log', {
          params: { path: { id: khachId }, header: { 'Idempotency-Key': khoa } },
          body,
        }),
      ),
    xong,
  );
  return (
    <Form
      nut="Lưu nhật ký"
      dangGui={m.isPending}
      voHieu={!v.ghi_chu.trim()}
      loi={m.error}
      onGui={() =>
        m.mutate({
          loai: v.loai as S['DunningLogCreate']['loai'],
          ghi_chu: v.ghi_chu.trim(),
          ...(v.hen_tra ? { hen_tra: v.hen_tra } : {}),
        })
      }
    >
      <OChon
        ten="Hình thức"
        luaChon={tuOptions(LOAI_NHAT_KY)}
        value={v.loai}
        onChange={dat('loai')}
      />
      <O
        ten="Ngày khách hẹn trả"
        type="date"
        min={homNay()}
        value={v.hen_tra}
        onChange={dat('hen_tra')}
      />
      <OVan
        ten="Nội dung trao đổi"
        required
        maxLength={1000}
        value={v.ghi_chu}
        onChange={dat('ghi_chu')}
      />
    </Form>
  );
}

/** Nhật ký nhắc nợ trong khách 360. */
export function TheNhacNo({ khachId }: { khachId: string }) {
  const coQuyen = useQuyen();
  const ten = useTenNhanVien();
  const q = useQuery({
    queryKey: ['dunning-log', khachId],
    queryFn: () =>
      lay(api.GET('/v1/customers/{id}/dunning-log', { params: { path: { id: khachId } } })),
  });
  return (
    <The ten="Nhật ký nhắc nợ">
      <LoiHop loi={q.error} />
      {coQuyen('CN_THU') && !q.error ? <NutNhacNo khachId={khachId} /> : null}
      {q.data ? (
        <Bang
          toiDa={12}
          moTa="Nhật ký nhắc nợ của khách"
          rows={q.data.rows}
          rong="Chưa nhắc nợ lần nào."
          cot={[
            { ten: 'Lúc', o: (r) => thoiDiem(r.luc) },
            { ten: 'Loại', o: (r) => r.loai_goc ?? nhan('LOAI_NHAC_NO', r.loai) },
            { ten: 'Kênh', o: (r) => nhan('KENH_NHAC', r.kenh) },
            { ten: 'Số tiền', so: true, o: (r) => tien(r.so_tien) },
            { ten: 'Hẹn trả', o: (r) => ngay(r.hen_tra) },
            { ten: 'Kết quả', o: (r) => [r.ket_qua, r.ghi_chu].filter(Boolean).join(' · ') || '—' },
            { ten: 'Người làm', o: (r) => ten(r.nguoi_thuc_hien) },
          ]}
        />
      ) : null}
    </The>
  );
}

function CauHinhNhacNo({ xong }: { xong: () => void }) {
  const q = useQuery({
    queryKey: ['settings', 'dunning'],
    // Không giữ đệm: form chép giá trị một lần nên mỗi lần mở phải tải bản mới.
    gcTime: 0,
    queryFn: () => lay(api.GET('/v1/settings/dunning')),
  });
  return <Tai q={q}>{(c) => <FormCauHinh c={c} xong={xong} />}</Tai>;
}

function FormCauHinh({ c, xong }: { c: S['DunningConfig']; xong: () => void }) {
  const [v, setV] = useState({
    bat: c.bat,
    kem_qr: c.kem_qr,
    moc: c.moc.join(', '),
    han_don: String(c.han_don),
    toi_da_thang: String(c.toi_da_thang),
  });
  const m = useGhi(
    (body: S['DunningConfig']) => lay(api.PUT('/v1/settings/dunning', { body })),
    xong,
  );
  const moc = docMoc(v.moc);
  const hanDon = soTrongKhoang(v.han_don, 1, 365);
  const toiDa = soTrongKhoang(v.toi_da_thang, 1, 31);
  const hopLe = moc !== null && hanDon !== null && toiDa !== null;
  const dat = (k: 'moc' | 'han_don' | 'toi_da_thang') => (e: { target: { value: string } }) =>
    setV((x) => ({ ...x, [k]: e.target.value }));
  const xacNhan = useXacNhan();
  return (
    <>
      <Form
        nut="Lưu cấu hình"
        dangGui={m.isPending}
        voHieu={!hopLe}
        loi={m.error}
        onGui={() => {
          if (!hopLe) return;
          const body = {
            bat: v.bat,
            kem_qr: v.kem_qr,
            moc,
            han_don: hanDon,
            toi_da_thang: toiDa,
          };
          xacNhan.hoi(
            v.bat && !c.bat
              ? ['Bật nhắc nợ tự động: việc hằng ngày sẽ gửi thư nhắc nợ cho khách quá hạn.']
              : [],
            () => m.mutate(body),
          );
        }}
      >
        <p className="mo rong" role="note">
          Chưa có cổng gửi email: bật lên khách vẫn chưa nhận thư.
        </p>
        <label className="rong">
          <input
            type="checkbox"
            checked={v.bat}
            onChange={(e) => setV((x) => ({ ...x, bat: e.target.checked }))}
          />{' '}
          Bật nhắc nợ tự động
        </label>
        <label className="rong">
          <input
            type="checkbox"
            checked={v.kem_qr}
            onChange={(e) => setV((x) => ({ ...x, kem_qr: e.target.checked }))}
          />{' '}
          Kèm mã QR chuyển khoản
        </label>
        <O
          ten="Mốc nhắc (số ngày quá hạn)"
          required
          goiY={moc ? 'Cách nhau bằng dấu phẩy.' : 'Mốc phải là số từ 1 đến 365, tối đa 10 mốc.'}
          value={v.moc}
          onChange={dat('moc')}
        />
        <O
          ten="Hạn trả của đơn hàng (ngày)"
          inputMode="numeric"
          required
          value={v.han_don}
          onChange={dat('han_don')}
        />
        <O
          ten="Tối đa thư mỗi khách một tháng"
          inputMode="numeric"
          required
          value={v.toi_da_thang}
          onChange={dat('toi_da_thang')}
        />
      </Form>
      {xacNhan.hop}
    </>
  );
}
