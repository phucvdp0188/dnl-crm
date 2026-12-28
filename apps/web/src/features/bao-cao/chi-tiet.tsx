'use client';

/** Chi tiết một phiếu báo cáo. Nút hiện đúng theo `thao_tac` API trả cho người đang xem. */
import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { PhienBan } from '../../components/tep';
import {
  Bang,
  CacTruong,
  Nhan,
  NutHop,
  Tai,
  The,
  TieuDe,
  Truong,
  Buoc,
  SoChinh,
} from '../../components/ui';
import { viTriBaoCao } from '../../lib/buoc';
import { api, lay } from '../../lib/api';
import { ngay, nhan, thoiDiem } from '../../lib/dinh-dang';
import type { S } from '../../lib/kieu';
import { useTenNhanVien } from '../cong-no/chung';
import { DsFile, NhanBc } from './chung';
import { TheToKhai } from './to-khai';
import { cacBuoc, tachDong, tenCap } from './quy-tac';
import {
  FormDuyet,
  FormGuiDuyet,
  FormKetQua,
  FormKhachTraLoi,
  FormNop,
  FormSua,
  FormTraVe,
  FormXacNhan,
  FormXuLyYeuCau,
  GuiKetQua,
  GuiKhachDuyet,
} from './thao-tac';

type Phieu = S['ReportDetail'];

export function ChiTietBaoCao({ id }: { id: string }) {
  const q = useQuery({
    queryKey: ['reports', id],
    queryFn: () => lay(api.GET('/v1/reports/{id}', { params: { path: { id } } })),
  });
  return <Tai q={q}>{(d) => <NoiDung d={d} />}</Tai>;
}

function NutThaoTac({ d }: { d: Phieu }) {
  const co = (t: Phieu['thao_tac'][number]) => d.thao_tac.includes(t);
  return (
    <>
      {co('edit') ? (
        <NutHop nut="Sửa" ten="Sửa phiếu">
          {(dong) => <FormSua d={d} xong={dong} />}
        </NutHop>
      ) : null}
      {co('submit') ? (
        <NutHop
          nut={d.trang_thai === 'tra_ve' ? 'Gửi lại' : 'Gửi duyệt'}
          ten="Gửi phiếu đi duyệt"
          chinh
        >
          {(dong) => <FormGuiDuyet d={d} xong={dong} />}
        </NutHop>
      ) : null}
      {co('approve') ? (
        <NutHop nut="Duyệt" ten="Duyệt phiếu" chinh>
          {(dong) => <FormDuyet d={d} xong={dong} />}
        </NutHop>
      ) : null}
      {co('reject') ? (
        <NutHop nut="Trả về" ten="Trả về để bổ sung" nguyHiem>
          {(dong) => <FormTraVe d={d} xong={dong} />}
        </NutHop>
      ) : null}
      {co('sendKH') ? (
        <NutHop nut="Gửi khách duyệt" chinh>
          {() => <GuiKhachDuyet d={d} />}
        </NutHop>
      ) : null}
      {co('khManual') ? (
        <NutHop nut="Ghi khách trả lời" ten="Ghi nhận khách trả lời">
          {(dong) => <FormKhachTraLoi d={d} xong={dong} />}
        </NutHop>
      ) : null}
      {co('filed') ? (
        <NutHop nut="Nộp cơ quan" chinh>
          {(dong) => <FormNop d={d} xong={dong} />}
        </NutHop>
      ) : null}
      {co('accepted') ? (
        <NutHop nut="Kết quả cơ quan" chinh>
          {(dong) => <FormKetQua d={d} xong={dong} />}
        </NutHop>
      ) : null}
      {co('confirm') ? (
        <NutHop nut="Xác nhận" ten="Xác nhận đã nộp thành công" chinh>
          {(dong) => <FormXacNhan d={d} xong={dong} />}
        </NutHop>
      ) : null}
      {co('sendResult') ? (
        <NutHop nut="Gửi kết quả" ten="Gửi kết quả cho khách">
          {() => <GuiKetQua d={d} />}
        </NutHop>
      ) : null}
    </>
  );
}

function NoiDung({ d }: { d: Phieu }) {
  const ten = useTenNhanVien();
  const coNop =
    d.can_nop_cq && (d.lan_nop || d.ket_qua_cq || d.trang_thai === 'da_nop_cho_chap_nhan');
  // Âm khi nháp, bị trả về, hoặc trạng thái không khớp quy trình ghi trên phiếu: khi đó ghi nhãn cạnh thanh.
  const buocHien = viTriBaoCao(cacBuoc(d), d.trang_thai ?? 'nhap');
  return (
    <>
      <TieuDe
        ten={`Báo cáo ${d.code}`}
        phu={d.ten_khach ?? undefined}
        ve={{ href: '/reports', nhan: 'Danh sách báo cáo' }}
      >
        <NutThaoTac d={d} />
      </TieuDe>
      <Buoc
        cac={cacBuoc(d)}
        hien={buocHien}
        ngoai={buocHien < 0 ? nhan('TT_BC', d.trang_thai) : null}
      />
      <SoChinh
        ds={[
          { ten: 'Kỳ', gia_tri: d.ky ?? '—' },
          { ten: 'Hạn nộp', gia_tri: ngay(d.han_nop) },
          { ten: 'Lần nộp', gia_tri: d.lan_nop ?? 0 },
        ]}
      />
      <The ten="Thông tin">
        <p>
          <NhanBc tt={d.trang_thai} />
        </p>
        <CacTruong>
          <Truong ten="Khách">
            {d.khach_hang_id ? (
              <Link href={`/customers/${d.khach_hang_id}`}>{d.ten_khach ?? d.ma_khach}</Link>
            ) : null}
          </Truong>
          <Truong ten="Loại báo cáo">{d.loai_bc}</Truong>
          <Truong ten="Phát sinh">{nhan('TINH_TRANG_PS', d.tinh_trang_ps)}</Truong>
          <Truong ten="Người lập">{d.ten_nguoi_lap}</Truong>
          <Truong ten="Ngày lập">{ngay(d.ngay_lap)}</Truong>
          <Truong ten="Công việc">
            {d.cong_viec_id ? <Link href={`/tasks/${d.cong_viec_id}`}>Mở công việc</Link> : null}
          </Truong>
          <Truong ten="Ghi chú">{d.ghi_chu}</Truong>
          <Truong ten="File đính kèm">
            <DsFile id={d.id} ds={d.file_dinh_kem ?? []} />
          </Truong>
          <Truong ten="File đã tải lên">
            <PhienBan
              ten={d.code}
              loai="bao_cao"
              doiTuongId={d.id}
              dangDung={[
                ...(d.file_dinh_kem ?? []),
                ...(d.file_da_ky ?? []),
                ...(d.file_tiep_nhan ?? []),
                ...(d.file_chap_nhan ?? []),
              ]}
            />
          </Truong>
        </CacTruong>
      </The>

      <TheToKhai d={d} />

      {d.nguoi_duyet_c1 || d.nguoi_duyet_c2 || d.kh_duyet_luc || d.ngay_gui_kh ? (
        <The ten="Phê duyệt">
          <CacTruong>
            <Truong ten="Trưởng nhóm duyệt">
              {d.nguoi_duyet_c1 ? `${ten(d.nguoi_duyet_c1)} · ${ngay(d.ngay_duyet_c1)}` : null}
            </Truong>
            {d.can_duyet_gd ? (
              <Truong ten="Ban QL/GĐ duyệt">
                {d.nguoi_duyet_c2 ? `${ten(d.nguoi_duyet_c2)} · ${ngay(d.ngay_duyet_c2)}` : null}
              </Truong>
            ) : null}
            {d.can_duyet_kh ? (
              <>
                <Truong ten="Gửi khách lúc">{thoiDiem(d.ngay_gui_kh)}</Truong>
                <Truong ten="Khách trả lời">
                  {d.kh_duyet_luc ? `${d.kh_duyet_boi ?? ''} · ${thoiDiem(d.kh_duyet_luc)}` : null}
                </Truong>
                <Truong ten="Ý kiến khách">{d.kh_y_kien}</Truong>
              </>
            ) : null}
          </CacTruong>
        </The>
      ) : null}

      {coNop ? (
        <The ten="Nộp cơ quan">
          <CacTruong>
            <Truong ten="Lần nộp">{d.lan_nop}</Truong>
            <Truong ten="Ngày nộp">{ngay(d.ngay_nop_cq)}</Truong>
            <Truong ten="Mã giao dịch">{d.ma_giao_dich}</Truong>
            <Truong ten="Số tiếp nhận">{d.so_tiep_nhan}</Truong>
            <Truong ten="Kết quả">{nhan('KQ_CQ', d.ket_qua_cq)}</Truong>
            <Truong ten="Ngày chấp nhận">{ngay(d.ngay_chap_nhan)}</Truong>
            <Truong ten="Quản lý xác nhận">
              {d.nguoi_xac_nhan ? `${ten(d.nguoi_xac_nhan)} · ${ngay(d.ngay_xac_nhan)}` : null}
            </Truong>
            <Truong ten="Gửi kết quả">
              {d.ngay_gui_ket_qua
                ? `${d.gui_ket_qua_toi ?? ''} · ${thoiDiem(d.ngay_gui_ket_qua)}`
                : null}
            </Truong>
            <Truong ten="File đã ký">
              <DsFile id={d.id} ds={d.file_da_ky ?? []} />
            </Truong>
            <Truong ten="File tiếp nhận">
              <DsFile id={d.id} ds={d.file_tiep_nhan ?? []} />
            </Truong>
            <Truong ten="File của cơ quan">
              <DsFile id={d.id} ds={d.file_chap_nhan ?? []} />
            </Truong>
          </CacTruong>
        </The>
      ) : null}

      {d.yeu_cau.length ? (
        <The ten="Yêu cầu bổ sung">
          <Bang
            moTa="Yêu cầu bổ sung"
            rows={d.yeu_cau}
            cot={[
              { ten: 'Từ', o: (y) => tenCap(y.cap) },
              { ten: 'Nội dung', o: (y) => y.noi_dung },
              { ten: 'Người yêu cầu', o: (y) => y.ten_nguoi_yeu_cau ?? '—' },
              { ten: 'Hạn', o: (y) => ngay(y.han_xu_ly) },
              {
                ten: 'Xử lý',
                o: (y) =>
                  y.trang_thai === 'chua_xu_ly' ? (
                    <>
                      <Nhan mau="canh">{nhan('TT_YC', y.trang_thai)}</Nhan>{' '}
                      {d.thao_tac.includes('resolve') ? (
                        <NutHop nut="Ghi cách xử lý">
                          {(dong) => <FormXuLyYeuCau d={d} yc={y} xong={dong} />}
                        </NutHop>
                      ) : null}
                    </>
                  ) : (
                    `${y.ghi_chu_xu_ly ?? nhan('TT_YC', y.trang_thai)} (${ngay(y.ngay_xu_ly)})`
                  ),
              },
            ]}
          />
        </The>
      ) : null}

      <The ten="Lịch sử">
        <Bang
          moTa="Lịch sử phiếu"
          rows={d.lich_su.map((l, i) => ({ ...l, id: String(i) }))}
          rong="Chưa có lịch sử."
          cot={[
            { ten: 'Lúc', o: (l) => thoiDiem(l.luc) },
            { ten: 'Người', o: (l) => l.ten_nguoi_thao_tac ?? '—' },
            { ten: 'Thao tác', o: (l) => nhan('HANH_DONG_BC', l.hanh_dong) },
            { ten: 'Nội dung', o: (l) => l.noi_dung ?? '—' },
            { ten: 'File', o: (l) => <DsFile id={d.id} ds={tachDong(l.file)} /> },
          ]}
        />
      </The>
    </>
  );
}
