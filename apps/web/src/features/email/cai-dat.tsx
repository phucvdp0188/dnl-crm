'use client';

/** Cài đặt → Email (`CAIDAT`): trạng thái kênh, hạn mức ngày, dự trữ và thư thử. API không trả tài khoản SMTP. */
import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useState } from 'react';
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
import { useGhi, useQuyen } from '../../lib/hooks';
import type { S } from '../../lib/kieu';
import { TabCaiDat } from '../cai-dat/chung';
import { CHE_DO, docDuTru, ketQuaThu } from './quy-tac';

function ThuThu() {
  const [den, setDen] = useState('');
  const thu = useGhi((dia: string) =>
    lay(api.POST('/v1/integrations/email:test', { body: { den: dia } })),
  );
  const kq = thu.data ? ketQuaThu(thu.data) : null;
  return (
    <The ten="Gửi thư thử">
      <form
        className="luoi-o"
        onSubmit={(e) => {
          e.preventDefault();
          thu.mutate(den.trim());
        }}
      >
        <O
          ten="Gửi tới"
          goiY="Một địa chỉ. Nội dung cố định, không có dữ liệu khách; tối đa 5 thư trong 10 phút."
          type="email"
          required
          maxLength={254}
          value={den}
          onChange={(e) => {
            setDen(e.target.value);
            thu.reset();
          }}
        />
        <div className="rong">
          <LoiHop loi={thu.error} />
          {kq ? (
            kq.tot ? (
              <ThongBaoTot>{kq.cau}</ThongBaoTot>
            ) : (
              <LoiHop loi={new Error(kq.cau)} />
            )
          ) : null}
          <div className="nhom-nut">
            <button type="submit" className="chinh" disabled={thu.isPending}>
              {thu.isPending ? 'Đang gửi…' : 'Gửi thư thử'}
            </button>
          </div>
        </div>
      </form>
    </The>
  );
}

function DuTru({ goc }: { goc: number }) {
  const [nhap, setNhap] = useState(String(goc));
  const [loiNhap, setLoiNhap] = useState<string | null>(null);
  const luu = useGhi((du_tru: number) =>
    lay(api.PATCH('/v1/integrations/email', { body: { du_tru } })),
  );
  return (
    <form
      className="luoi-o"
      onSubmit={(e) => {
        e.preventDefault();
        const n = docDuTru(nhap);
        setLoiNhap(n === null ? 'Dự trữ là số nguyên từ 0 đến 10000.' : null);
        if (n !== null) luu.mutate(n);
      }}
    >
      <O
        ten="Dự trữ cho tin của khách"
        goiY="Số lượt chừa lại mỗi ngày; tin nội bộ không dùng phần này."
        inputMode="numeric"
        value={nhap}
        onChange={(e) => {
          setNhap(e.target.value);
          luu.reset();
        }}
      />
      <div className="rong">
        <LoiHop loi={luu.error ?? (loiNhap ? new Error(loiNhap) : null)} />
        {luu.isSuccess ? <ThongBaoTot>Đã lưu dự trữ.</ThongBaoTot> : null}
        <div className="nhom-nut">
          <button type="submit" disabled={luu.isPending}>
            {luu.isPending ? 'Đang lưu…' : 'Lưu dự trữ'}
          </button>
        </div>
      </div>
    </form>
  );
}

function TrangThai({ tt }: { tt: S['EmailStatus'] }) {
  return (
    <>
      <The ten="Kênh email">
        <CacTruong>
          <Truong ten="Chế độ">
            <Nhan mau={tt.che_do === 'that' ? 'tot' : 'thuong'}>{CHE_DO[tt.che_do]}</Nhan>
          </Truong>
          <Truong ten="Máy chủ SMTP">{tt.may_chu}</Truong>
          <Truong ten="Địa chỉ gửi">{tt.tu_dia_chi}</Truong>
          <Truong ten="Tên người gửi">{tt.ten_gui}</Truong>
          <Truong ten="Địa chỉ trả lời">{tt.reply_to}</Truong>
          <Truong ten="Danh sách cho phép">
            <span style={{ overflowWrap: 'anywhere' }}>{tt.cho_phep.join(', ') || '—'}</span>
          </Truong>
          <Truong ten="Chuyển hướng tới">{tt.chuyen_huong}</Truong>
        </CacTruong>
        <p className="mo">Các giá trị này do người vận hành cấu hình trên máy chủ.</p>
      </The>
      <The ten="Hạn mức hôm nay" hanhDong={<Link href="/settings/outbox">Xem Tin đi</Link>}>
        <CacTruong>
          <Truong ten="Hạn mức ngày">{tt.gioi_han_ngay}</Truong>
          <Truong ten="Đã dùng">{tt.da_dung_hom_nay}</Truong>
          <Truong ten="Còn xếp thêm được">{tt.con_lai}</Truong>
          <Truong ten="Thư chờ gửi">{tt.tin.cho}</Truong>
          <Truong ten="Thư lỗi">{tt.tin.loi}</Truong>
          <Truong ten="Thư không rõ đã gửi">{tt.tin.khong_ro}</Truong>
        </CacTruong>
        <DuTru key={tt.du_tru} goc={tt.du_tru} />
      </The>
    </>
  );
}

function NoiDung() {
  const q = useQuery({
    queryKey: ['email', 'trang-thai'],
    queryFn: () => lay(api.GET('/v1/integrations/email')),
  });
  return (
    <Tai q={q}>
      {(tt) => (
        <>
          <TrangThai tt={tt} />
          {tt.che_do === 'tat' ? (
            <p className="mo">
              Kênh email đang tắt trên máy chủ. Người vận hành bật bằng cấu hình{' '}
              <code>EMAIL_CHE_DO</code>.
            </p>
          ) : (
            <ThuThu />
          )}
        </>
      )}
    </Tai>
  );
}

export function TrangEmail() {
  const coQuyen = useQuyen();
  return (
    <>
      <TieuDe ten="Email" phu="Kênh gửi thư của hệ thống" />
      <TabCaiDat />
      {coQuyen('CAIDAT') ? <NoiDung /> : <p className="mo">Bạn không có quyền xem trang này.</p>}
    </>
  );
}
