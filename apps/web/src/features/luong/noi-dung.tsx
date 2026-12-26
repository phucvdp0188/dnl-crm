'use client';

/** Nội dung một phiếu lương: bảng 3P hoặc bảng thù lao công đoạn. Chỉ hiển thị đúng số API trả. */
import { Bang, CacTruong, Gap, Nhan, SoChinh, The, Truong } from '../../components/ui';
import { ngay, nhan, tien } from '../../lib/dinh-dang';
import type { S } from '../../lib/kieu';

const VAI: Record<string, string> = {
  chinh: 'Chính',
  phoi_hop: 'Phối hợp',
  tu_van_chot: 'Tư vấn – chốt',
  phu_trach_don: 'Phụ trách đơn',
};
const TREO: Record<string, string> = {
  xong_cho_thu: 'Xong, chờ thu đủ',
  thu_cho_xong: 'Đã thu, chờ xong',
};
const thapPhan = (v: number) => String(v).replace('.', ',');
const coId = <T,>(ds: T[]) => ds.map((r, i) => ({ ...r, id: String(i) }));

function BangKhoan({ moTa, ds }: { moTa: string; ds: [string, number][] }) {
  return (
    <Bang
      moTa={moTa}
      rows={coId(ds.map(([khoan, so]) => ({ khoan, so })))}
      cot={[
        { ten: 'Khoản', o: (r) => r.khoan },
        { ten: 'Số tiền', so: true, o: (r) => tien(r.so) },
      ]}
    />
  );
}

function DieuChinh({ ds, ten }: { ds: S['PayAdjustment'][]; ten: Record<string, string> }) {
  if (!ds.length) return null;
  return (
    <The ten="Điều chỉnh">
      <Bang
        moTa="Các khoản điều chỉnh"
        rows={coId(ds)}
        cot={[
          { ten: 'Khoản', o: (r) => r.ten },
          { ten: 'Đợt', so: true, o: (r) => r.dot },
          { ten: 'Số tiền', so: true, o: (r) => tien(r.so_tien) },
          { ten: 'Lý do', o: (r) => r.ly_do || '—' },
          { ten: 'Người ghi', o: (r) => (r.boi ? (ten[r.boi] ?? r.boi) : '—') },
        ]}
      />
    </The>
  );
}

export function Phieu3P({ p, ten }: { p: S['PaySheet3P']; ten: Record<string, string> }) {
  const { che_do: c, cong, tong: t } = p;
  return (
    <>
      <SoChinh
        ds={[
          { ten: 'Tổng thu nhập', gia_tri: tien(t.gross) },
          { ten: 'Thực lĩnh', gia_tri: tien(t.net) },
          { ten: 'Đang treo', gia_tri: tien(t.treo) },
          { ten: 'Quỹ Tết tháng này', gia_tri: tien(t.quy_tet) },
        ]}
      />
      {!c.co_che_do ? <p className="bao canh">Chưa đặt chế độ lương cho nhân viên này.</p> : null}
      <The ten="Chế độ và chấm công">
        <CacTruong>
          <Truong ten="Cấp bậc">{c.cap_bac}</Truong>
          <Truong ten="Bậc P2">
            {c.bac}
            {c.nang_bac ? <Nhan mau="canh">Gợi ý nâng {c.bac_goi_y}</Nhan> : null}
          </Truong>
          <Truong ten="Ngày vào làm">{c.ngay_vao_lam ? ngay(c.ngay_vao_lam) : null}</Truong>
          <Truong ten="Thử việc">{c.thu_viec ? 'Đang thử việc' : 'Không'}</Truong>
          <Truong ten="BHXH">{c.dong_bhxh ? 'Có đóng' : 'Không đóng'}</Truong>
          <Truong ten="Cách thuế">{nhan('CACH_THUE', c.cach_thue)}</Truong>
          <Truong ten="Người phụ thuộc">{c.so_npt}</Truong>
          <Truong ten="Ngày công">
            {`${thapPhan(cong.ngay_cong)} / ${thapPhan(cong.chuan)}${cong.chua_nhap ? ' (chưa chấm công)' : ''}`}
          </Truong>
          <Truong ten="Đi trễ">{thapPhan(cong.di_tre)}</Truong>
          <Truong ten="Số lỗi">
            {`${thapPhan(cong.so_loi)} (nhập tay ${thapPhan(cong.so_loi_tay)}, hồ sơ ${thapPhan(cong.so_loi_du_an)})`}
          </Truong>
          <Truong ten="Ghi chú chấm công">{cong.ghi_chu}</Truong>
        </CacTruong>
      </The>
      <The ten="Cách tính">
        <BangKhoan
          moTa="Các khoản của phiếu lương 3P"
          ds={[
            ['P1 (vị trí)', t.p1],
            ['P2 (năng lực)', t.p2],
            ['Phụ cấp', t.phu_cap],
            ['Chuyên cần', t.chuyen_can],
            ['P3 (khoán dự án)', t.p3],
            ['Thưởng tư vấn – chốt', t.chot],
            ['Đơn lẻ', t.don_le],
            ['Thưởng KPI', t.kpi_thuong],
            ['Trừ KPI', t.kpi_tru],
            ['Điều chỉnh', t.dieu_chinh],
            ['Tổng thu nhập', t.gross],
            ['Mức đóng BHXH', t.bhxh_base],
            ['BHXH người lao động', t.bhxh],
            ['BHXH công ty đóng', t.ct_bhxh],
            ['Thu nhập miễn thuế', t.mien_thue],
            ['Thu nhập chịu thuế', t.tnct],
            ['Giảm trừ', t.giam_tru],
            ['Thu nhập tính thuế', t.tntt],
            ['Thuế TNCN', t.thue],
            ['Thực lĩnh', t.net],
          ]}
        />
      </The>
      {p.p3.length ? (
        <The ten="P3 theo dự án">
          <Bang
            moTa="Khoản P3 theo dự án"
            rows={coId(p.p3)}
            cot={[
              { ten: 'Dự án', o: (r) => `${r.ma_da} · ${r.ten}` },
              { ten: 'Nhóm', o: (r) => r.nhom_p3 },
              { ten: 'Vai trò', o: (r) => VAI[r.vai_tro] },
              { ten: 'Tỷ lệ', so: true, o: (r) => `${thapPhan(r.ty_le)}%` },
              { ten: 'Đơn giá', so: true, o: (r) => tien(r.don_gia) },
              { ten: 'Được hưởng', so: true, o: (r) => tien(r.tien) },
              { ten: 'Ngày đủ', o: (r) => ngay(r.ngay) },
              {
                ten: 'Cùng làm',
                o: (r) => r.nguoi_khac.map((m) => ten[m] ?? m).join(', ') || '—',
              },
              { ten: 'Cảnh báo', o: (r) => r.canh_bao || '—' },
            ]}
          />
        </The>
      ) : null}
      {p.tu_van_chot.length ? (
        <The ten="Thưởng tư vấn – chốt">
          <Bang
            moTa="Thưởng tư vấn chốt"
            rows={coId(p.tu_van_chot)}
            cot={[
              { ten: 'Dự án', o: (r) => `${r.ma_da} · ${r.ten}` },
              { ten: 'Doanh thu', so: true, o: (r) => tien(r.doanh_thu) },
              { ten: 'Thưởng', so: true, o: (r) => tien(r.tien) },
              { ten: 'Ngày đủ', o: (r) => ngay(r.ngay) },
            ]}
          />
        </The>
      ) : null}
      {p.don_le.length ? (
        <The ten="Đơn lẻ">
          <Bang
            moTa="Đơn lẻ"
            rows={coId(p.don_le)}
            cot={[
              { ten: 'Đơn', o: (r) => `${r.ma_don} · ${r.ten_dv}` },
              { ten: 'Khách', o: (r) => r.ten_kh },
              { ten: 'Doanh thu', so: true, o: (r) => tien(r.doanh_thu) },
              { ten: 'Tỷ lệ', so: true, o: (r) => `${thapPhan(r.ty_le)}%` },
              { ten: 'Được hưởng', so: true, o: (r) => tien(r.tien) },
              { ten: 'Ngày đủ', o: (r) => ngay(r.ngay) },
            ]}
          />
        </The>
      ) : null}
      {p.treo.length ? (
        <The ten="Đang treo">
          <Bang
            moTa="Khoản đang treo"
            rows={coId(p.treo)}
            cot={[
              { ten: 'Việc', o: (r) => `${r.ma} · ${r.ten}` },
              { ten: 'Vai trò', o: (r) => VAI[r.vai_tro] },
              { ten: 'Số tiền', so: true, o: (r) => tien(r.tien) },
              { ten: 'Vì sao', o: (r) => TREO[r.trang_thai] ?? r.trang_thai },
              { ten: 'Khách còn nợ', so: true, o: (r) => tien(r.con_no) },
            ]}
          />
        </The>
      ) : null}
      {p.chua_nhom.length ? (
        <The ten="Dự án đã xong nhưng chưa có nhóm khoán P3">
          <Bang
            moTa="Dự án chưa có nhóm khoán"
            rows={coId(p.chua_nhom)}
            cot={[
              { ten: 'Dự án', o: (r) => `${r.ma_da} · ${r.ten}` },
              { ten: 'Ngày xong', o: (r) => ngay(r.xong) },
            ]}
          />
        </The>
      ) : null}
      {p.phu_cap.length ? (
        <The ten="Phụ cấp">
          <Bang
            moTa="Phụ cấp"
            rows={coId(p.phu_cap)}
            cot={[
              { ten: 'Khoản', o: (r) => r.ten },
              { ten: 'Mức', so: true, o: (r) => tien(r.muc) },
              { ten: 'Mức riêng', o: (r) => (r.rieng ? 'Có' : 'Không') },
              { ten: 'Được hưởng', so: true, o: (r) => tien(r.tien) },
            ]}
          />
        </The>
      ) : null}
      <DieuChinh ds={p.dieu_chinh} ten={ten} />
    </>
  );
}

export function PhieuCongDoan({ p, ten }: { p: S['PaySheetStage']; ten: Record<string, string> }) {
  const { che_do: c, tong: t } = p;
  return (
    <>
      <SoChinh
        ds={[
          { ten: 'Tổng thu nhập', gia_tri: tien(t.gross) },
          { ten: 'Thực lĩnh', gia_tri: tien(t.net) },
          { ten: 'Đang giữ', gia_tri: tien(t.giu) },
          { ten: 'Quỹ Tết tháng này', gia_tri: tien(t.quy_tet) },
        ]}
      />
      {!c.co_che_do ? <p className="bao canh">Chưa đặt chế độ lương cho nhân viên này.</p> : null}
      <The ten="Chế độ">
        <CacTruong>
          <Truong ten="Cấp bậc">{c.cap_bac}</Truong>
          <Truong ten="Lương cơ bản">{tien(c.luong_cb)}</Truong>
          <Truong ten="Lương hiệu quả">{tien(c.luong_hq)}</Truong>
          <Truong ten="Định mức hồ sơ">{c.dinh_muc}</Truong>
          <Truong ten="Hồ sơ trong tháng">{`${p.so_hs} (vượt ${p.vuot})`}</Truong>
        </CacTruong>
      </The>
      <The ten="Cách tính">
        <BangKhoan
          moTa="Các khoản của phiếu thù lao"
          ds={[
            ['Công đoạn 1–3', t.cd13],
            ['Công đoạn 4', t.cd4],
            ['Bán thêm', t.up_sell],
            ['Thưởng doanh số nhóm', t.thuong_nhom],
            ['Điều chỉnh', t.dieu_chinh],
            ['Tổng thu nhập', t.gross],
            ['BHXH', t.bhxh],
            ['Trừ khác', t.tru_khac],
            ['Thực lĩnh', t.net],
          ]}
        />
      </The>
      {p.ho_so.length ? (
        <The ten="Hồ sơ">
          <Bang
            moTa="Thù lao theo hồ sơ"
            rows={coId(p.ho_so)}
            cot={[
              { ten: 'Hồ sơ', o: (r) => `${r.ma_da} · ${r.ten}` },
              { ten: 'Nhóm', o: (r) => r.nhom_hs },
              { ten: 'Ngày nhận', o: (r) => ngay(r.ngay_nhan) },
              ...[0, 1, 2, 3].map((i) => ({
                ten: `CĐ${i + 1}`,
                so: true,
                o: (r: S['PaySheetStage']['ho_so'][number]) => {
                  const s = r.cong_doan[i];
                  return s ? `${tien(s.tra)}${s.giu ? ' (giữ)' : ''}` : '—';
                },
              })),
              { ten: 'Tổng', so: true, o: (r) => tien(r.tong) },
              {
                ten: 'Ghi chú',
                o: (r) =>
                  [r.khong_tinh ? 'Không tính KPI' : '', r.vuot ? 'Vượt định mức' : '', r.canh_bao]
                    .filter(Boolean)
                    .join(' · ') || '—',
              },
            ]}
          />
        </The>
      ) : null}
      {p.up_sell.length ? (
        <The ten="Bán thêm">
          <Bang
            moTa="Hoa hồng bán thêm"
            rows={coId(p.up_sell)}
            cot={[
              { ten: 'Dự án', o: (r) => `${r.ma_da} · ${r.ten_da}` },
              { ten: 'Dịch vụ', o: (r) => r.ten_dv },
              { ten: 'Số lượng', so: true, o: (r) => r.so_luong },
              { ten: 'Hoa hồng', so: true, o: (r) => tien(r.hoa_hong) },
            ]}
          />
        </The>
      ) : null}
      {p.giu.length ? (
        <The ten="Công đoạn 4 đang giữ (chờ khách trả đủ)">
          <Bang
            moTa="Khoản đang giữ"
            rows={coId(p.giu)}
            cot={[
              { ten: 'Hồ sơ', o: (r) => `${r.ma_da} · ${r.ten}` },
              { ten: 'Số tiền', so: true, o: (r) => tien(r.tien) },
              { ten: 'Khách còn nợ', so: true, o: (r) => tien(r.con_no) },
            ]}
          />
        </The>
      ) : null}
      <DieuChinh ds={p.dieu_chinh} ten={ten} />
      {p.thu_3p ? (
        <Gap ten="Bảng lương 3P chạy thử" ghiChu="Để so sánh, không dùng để chi.">
          <div className="rong">
            <Phieu3P p={p.thu_3p} ten={ten} />
          </div>
        </Gap>
      ) : null}
    </>
  );
}
