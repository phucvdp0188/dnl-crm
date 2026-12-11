'use client';

/**
 * Form của từng thao tác trên phiếu. Mọi lần ghi gửi `If-Match` theo bản đang xem và Idempotency-Key; luật
 * nghiệp vụ không kiểm lại ở đây, API từ chối thì hiện đúng câu lỗi trả về.
 */
import { useState } from 'react';
import { Form, O, OChon, OVan, ThongBaoTot, XungDotPhienBan } from '../../components/ui';
import { api, khop, lay } from '../../lib/api';
import { hoacNull, homNay, luaChon, ngay } from '../../lib/dinh-dang';
import { useGhi } from '../../lib/hooks';
import type { S } from '../../lib/kieu';
import { NoiDungMau } from '../cong-no/chung';
import { OTick } from '../viec-dinh-ky/chung';
import { DsFile, OFile } from './chung';
import { bodySua, loiLink, nhanMucXacNhan, tachDong, tuPhieu, type MucXacNhan } from './quy-tac';

type Phieu = S['ReportDetail'];
interface P {
  d: Phieu;
  xong: () => void;
}

const dau = (d: Phieu, khoa: string) => ({
  path: { id: d.id },
  header: { 'Idempotency-Key': khoa, 'If-Match': khop(d.version) },
});

export function FormSua({ d, xong }: P) {
  const [goc] = useState(() => tuPhieu(d));
  const [version, setVersion] = useState(d.version);
  const [v, setV] = useState(goc);
  const dat = (k: keyof typeof v) => (x: string) => setV((s) => ({ ...s, [k]: x }));
  const m = useGhi(
    (body: S['ReportPatch']) =>
      lay(
        api.PATCH('/v1/reports/{id}', {
          params: { path: { id: d.id }, header: { 'If-Match': khop(version) } },
          body,
        }),
      ),
    xong,
  );
  return (
    <Form
      nut="Lưu phiếu"
      dangGui={m.isPending}
      loi={m.error}
      voHieu={!!loiLink(v.file_dinh_kem)}
      phu={
        <XungDotPhienBan
          loi={m.error}
          moi={d.version}
          dangDung={version}
          dung={() => {
            setVersion(d.version);
            m.reset();
          }}
        />
      }
      onGui={() => {
        const body = bodySua(v, goc);
        if (!Object.keys(body).length) return xong();
        m.mutate(body);
      }}
    >
      <OChon
        ten="Tình trạng phát sinh"
        luaChon={luaChon('TINH_TRANG_PS')}
        value={v.tinh_trang_ps}
        onChange={(e) => dat('tinh_trang_ps')(e.target.value)}
      />
      <O
        ten="Hạn nộp"
        type="date"
        value={v.han_nop}
        onChange={(e) => dat('han_nop')(e.target.value)}
      />
      <OFile
        ten="File đính kèm"
        id={d.id}
        giaTri={v.file_dinh_kem}
        doi={(sua) => setV((s) => ({ ...s, file_dinh_kem: sua(s.file_dinh_kem) }))}
      />
      <OVan
        ten="Ghi chú"
        maxLength={4000}
        value={v.ghi_chu}
        onChange={(e) => dat('ghi_chu')(e.target.value)}
      />
    </Form>
  );
}

export function FormGuiDuyet({ d, xong }: P) {
  const [file, setFile] = useState('');
  const [ghiChu, setGhiChu] = useState('');
  const mo = d.yeu_cau.filter((y) => y.trang_thai === 'chua_xu_ly').length;
  const m = useGhi(
    (body: S['ReportSubmit'], khoa) =>
      lay(api.POST('/v1/reports/{id}:submit', { params: dau(d, khoa), body })),
    xong,
  );
  return (
    <Form
      nut={d.trang_thai === 'tra_ve' ? 'Gửi lại' : 'Gửi duyệt'}
      dangGui={m.isPending}
      loi={m.error}
      voHieu={!!loiLink(file)}
      onGui={() => m.mutate({ file: tachDong(file), ghi_chu: hoacNull(ghiChu) })}
    >
      {mo ? <p className="rong mo">Còn {mo} mục yêu cầu bổ sung chưa ghi cách xử lý.</p> : null}
      <OFile
        ten="Thêm file khi gửi"
        id={d.id}
        giaTri={file}
        doi={setFile}
        goiY={`Phiếu đang có ${d.file_dinh_kem?.length ?? 0} file; file và link ở đây được thêm vào.`}
      />
      <OVan
        ten="Ghi chú cho người duyệt"
        maxLength={2000}
        value={ghiChu}
        onChange={(e) => setGhiChu(e.target.value)}
      />
    </Form>
  );
}

export function FormDuyet({ d, xong }: P) {
  const [ghiChu, setGhiChu] = useState('');
  const m = useGhi(
    (body: S['ReportApprove'], khoa) =>
      lay(api.POST('/v1/reports/{id}:approve', { params: dau(d, khoa), body })),
    xong,
  );
  return (
    <Form
      nut="Duyệt phiếu"
      dangGui={m.isPending}
      loi={m.error}
      onGui={() => m.mutate({ ghi_chu: hoacNull(ghiChu) })}
    >
      <OVan
        ten="Ghi chú"
        maxLength={2000}
        value={ghiChu}
        onChange={(e) => setGhiChu(e.target.value)}
      />
    </Form>
  );
}

export function FormTraVe({ d, xong }: P) {
  const [muc, setMuc] = useState([{ khoa: 0, noi_dung: '', han: '' }]);
  const dat = (khoa: number, doi: { noi_dung?: string; han?: string }) =>
    setMuc((ds) => ds.map((x) => (x.khoa === khoa ? { ...x, ...doi } : x)));
  const m = useGhi(
    (body: S['ReportReturn'], khoa) =>
      lay(api.POST('/v1/reports/{id}:return', { params: dau(d, khoa), body })),
    xong,
  );
  const coNoiDung = muc.filter((x) => x.noi_dung.trim());
  return (
    <Form
      nut="Trả về"
      dangGui={m.isPending}
      loi={m.error}
      voHieu={!coNoiDung.length}
      onGui={() =>
        m.mutate({
          muc: coNoiDung.map((x) => ({ noi_dung: x.noi_dung.trim(), han_xu_ly: x.han || null })),
        })
      }
      phu={
        <button
          type="button"
          disabled={muc.length >= 30}
          onClick={() =>
            setMuc((ds) => [...ds, { khoa: ds.at(-1)!.khoa + 1, noi_dung: '', han: '' }])
          }
        >
          Thêm mục
        </button>
      }
    >
      {muc.map((x, i) => (
        <fieldset key={x.khoa} className="rong">
          <legend>Mục {i + 1}</legend>
          <div className="luoi-o">
            <OVan
              ten={`Nội dung cần bổ sung ${i + 1}`}
              maxLength={2000}
              value={x.noi_dung}
              onChange={(e) => dat(x.khoa, { noi_dung: e.target.value })}
            />
            <O
              ten={`Hạn xử lý ${i + 1}`}
              type="date"
              value={x.han}
              onChange={(e) => dat(x.khoa, { han: e.target.value })}
              goiY="Để trống: sau 2 ngày."
            />
          </div>
        </fieldset>
      ))}
    </Form>
  );
}

export function FormXuLyYeuCau({ d, yc, xong }: P & { yc: Phieu['yeu_cau'][number] }) {
  const [ghiChu, setGhiChu] = useState('');
  const m = useGhi(
    (body: S['ReportResolve'], khoa) =>
      lay(
        api.POST('/v1/reports/{id}/requests/{requestId}:resolve', {
          params: {
            path: { id: d.id, requestId: yc.id },
            header: { 'Idempotency-Key': khoa, 'If-Match': khop(d.version) },
          },
          body,
        }),
      ),
    xong,
  );
  return (
    <Form
      nut="Lưu cách xử lý"
      dangGui={m.isPending}
      loi={m.error}
      voHieu={!ghiChu.trim()}
      onGui={() => m.mutate({ ghi_chu: ghiChu.trim() })}
    >
      <p className="rong">{yc.noi_dung}</p>
      <OVan
        ten="Đã xử lý thế nào"
        required
        maxLength={2000}
        value={ghiChu}
        onChange={(e) => setGhiChu(e.target.value)}
      />
    </Form>
  );
}

export function GuiKhachDuyet({ d }: { d: Phieu }) {
  const [kq, setKq] = useState<S['ReportCustomerLink'] | null>(null);
  const m = useGhi(
    (_: void, khoa) => lay(api.POST('/v1/reports/{id}:send-customer', { params: dau(d, khoa) })),
    setKq,
  );
  if (kq) {
    return (
      <>
        <ThongBaoTot>
          Đã cấp link, dùng đến hết ngày {ngay(kq.het_han)}. Hệ thống chưa tự gửi: chép nội dung bên
          dưới và gửi cho khách kèm file báo cáo (trang duyệt không mở được file).
        </ThongBaoTot>
        <NoiDungMau link={kq.link} tenLink="Link khách duyệt" noiDung={kq.noi_dung_mau} />
      </>
    );
  }
  return (
    <Form nut="Tạo link" dangGui={m.isPending} loi={m.error} onGui={() => m.mutate()}>
      <p className="rong">
        {d.ngay_gui_kh
          ? 'Tạo link mới sẽ làm link đã gửi trước đó hết dùng được.'
          : 'Tạo link để khách xem thông tin phiếu và trả lời đồng ý hoặc yêu cầu chỉnh sửa.'}
      </p>
    </Form>
  );
}

export function FormKhachTraLoi({ d, xong }: P) {
  const [dongY, setDongY] = useState('co');
  const [noiDung, setNoiDung] = useState('');
  const [kenh, setKenh] = useState('');
  const [nguoi, setNguoi] = useState('');
  const [file, setFile] = useState('');
  const m = useGhi(
    (body: S['ReportCustomerDecision'], khoa) =>
      lay(api.POST('/v1/reports/{id}:customer-decision', { params: dau(d, khoa), body })),
    xong,
  );
  const sua = dongY === 'khong';
  const link = tachDong(file);
  return (
    <Form
      nut="Ghi nhận"
      dangGui={m.isPending}
      loi={m.error}
      voHieu={
        !kenh.trim() ||
        !nguoi.trim() ||
        link.length !== 1 ||
        !!loiLink(file) ||
        (sua && !noiDung.trim())
      }
      onGui={() =>
        m.mutate({
          dong_y: !sua,
          noi_dung: hoacNull(noiDung),
          kenh: kenh.trim(),
          nguoi_xac_nhan: nguoi.trim(),
          file_bang_chung: link[0]!,
        })
      }
    >
      <OChon
        ten="Khách trả lời"
        luaChon={[
          { ma: 'co', nhan: 'Đồng ý' },
          { ma: 'khong', nhan: 'Yêu cầu chỉnh sửa' },
        ]}
        value={dongY}
        onChange={(e) => setDongY(e.target.value)}
      />
      <O
        ten="Kênh trả lời"
        required
        maxLength={100}
        placeholder="Zalo, email, điện thoại…"
        value={kenh}
        onChange={(e) => setKenh(e.target.value)}
      />
      <O
        ten="Người xác nhận phía khách"
        required
        maxLength={200}
        value={nguoi}
        onChange={(e) => setNguoi(e.target.value)}
      />
      <OFile
        ten="Link bằng chứng"
        id={d.id}
        mot
        required
        giaTri={file}
        doi={setFile}
        goiY="Ảnh chụp tin nhắn, email… (một file hoặc một link)."
      />
      <OVan
        ten="Nội dung khách ghi"
        required={sua}
        maxLength={4000}
        value={noiDung}
        onChange={(e) => setNoiDung(e.target.value)}
      />
    </Form>
  );
}

export function FormNop({ d, xong }: P) {
  const [maGd, setMaGd] = useState('');
  const [soTn, setSoTn] = useState('');
  const [ngayNop, setNgayNop] = useState(homNay);
  const [daKy, setDaKy] = useState('');
  const [tiepNhan, setTiepNhan] = useState('');
  const m = useGhi(
    (body: S['ReportFile'], khoa) =>
      lay(api.POST('/v1/reports/{id}:file', { params: dau(d, khoa), body })),
    xong,
  );
  const cu = d.file_da_ky?.length ?? 0;
  return (
    <Form
      nut="Ghi nhận đã nộp"
      dangGui={m.isPending}
      loi={m.error}
      voHieu={!!loiLink(daKy) || !!loiLink(tiepNhan)}
      onGui={() =>
        m.mutate({
          ma_giao_dich: hoacNull(maGd),
          so_tiep_nhan: hoacNull(soTn),
          ngay_nop: ngayNop || null,
          file_da_ky: tachDong(daKy),
          file_tiep_nhan: tachDong(tiepNhan),
        })
      }
    >
      <O
        ten="Mã giao dịch"
        maxLength={100}
        value={maGd}
        onChange={(e) => setMaGd(e.target.value)}
      />
      <O
        ten="Số thông báo tiếp nhận"
        maxLength={100}
        value={soTn}
        onChange={(e) => setSoTn(e.target.value)}
      />
      <O ten="Ngày nộp" type="date" value={ngayNop} onChange={(e) => setNgayNop(e.target.value)} />
      <OFile
        ten="File đã ký / hồ sơ đã nộp"
        id={d.id}
        giaTri={daKy}
        doi={setDaKy}
        goiY={cu ? `Để trống để giữ ${cu} file của lần nộp trước.` : undefined}
      />
      <OFile ten="File thông báo tiếp nhận" id={d.id} giaTri={tiepNhan} doi={setTiepNhan} />
    </Form>
  );
}

export function FormKetQua({ d, xong }: P) {
  const [kq, setKq] = useState<S['ReportAuthorityResult']['ket_qua']>('chap_nhan');
  const [ngayCn, setNgayCn] = useState(homNay);
  const [file, setFile] = useState('');
  const [ghiChu, setGhiChu] = useState('');
  const m = useGhi(
    (body: S['ReportAuthorityResult'], khoa) =>
      lay(api.POST('/v1/reports/{id}:authority-result', { params: dau(d, khoa), body })),
    xong,
  );
  const tuChoi = kq === 'khong_chap_nhan';
  return (
    <Form
      nut="Lưu kết quả"
      dangGui={m.isPending}
      loi={m.error}
      voHieu={!!loiLink(file) || (tuChoi ? !ghiChu.trim() : !tachDong(file).length)}
      onGui={() =>
        m.mutate({
          ket_qua: kq,
          ngay_chap_nhan: tuChoi ? null : ngayCn || null,
          file_chap_nhan: tachDong(file),
          ghi_chu: hoacNull(ghiChu),
        })
      }
    >
      <OChon
        ten="Kết quả của cơ quan"
        luaChon={luaChon('KQ_CQ')}
        value={kq}
        onChange={(e) => setKq(e.target.value as typeof kq)}
      />
      {tuChoi ? null : (
        <O
          ten="Ngày chấp nhận"
          type="date"
          value={ngayCn}
          onChange={(e) => setNgayCn(e.target.value)}
        />
      )}
      <OFile
        ten="File thông báo của cơ quan"
        id={d.id}
        giaTri={file}
        doi={setFile}
        goiY={tuChoi ? undefined : 'Bắt buộc khi cơ quan chấp nhận. Mỗi dòng một link.'}
      />
      <OVan
        ten={tuChoi ? 'Lý do không chấp nhận' : 'Ghi chú'}
        required={tuChoi}
        maxLength={2000}
        value={ghiChu}
        onChange={(e) => setGhiChu(e.target.value)}
      />
    </Form>
  );
}

export function FormXacNhan({ d, xong }: P) {
  const [chon, setChon] = useState<MucXacNhan[]>([]);
  const [lai, setLai] = useState(false);
  const [ghiChu, setGhiChu] = useState('');
  const m = useGhi(
    (body: S['ReportConfirm'], khoa) =>
      lay(api.POST('/v1/reports/{id}:confirm', { params: dau(d, khoa), body })),
    xong,
  );
  const du = d.muc_xac_nhan.every((x) => chon.includes(x));
  return (
    <Form
      nut={lai ? 'Yêu cầu kiểm tra lại' : 'Xác nhận hoàn tất'}
      dangGui={m.isPending}
      loi={m.error}
      voHieu={lai ? !ghiChu.trim() : !du}
      onGui={() => m.mutate({ muc: chon, kiem_tra_lai: lai, ghi_chu: hoacNull(ghiChu) })}
    >
      <fieldset className="rong">
        <legend>Mục đã kiểm tra</legend>
        {d.muc_xac_nhan.map((x) => (
          <div key={x}>
            <OTick
              ten={nhanMucXacNhan(x, d.muc_xac_nhan)}
              chon={chon.includes(x)}
              disabled={lai}
              doi={(c) => setChon((ds) => (c ? [...ds, x] : ds.filter((y) => y !== x)))}
            />
          </div>
        ))}
      </fieldset>
      <div className="rong">
        <OTick ten="Chưa đạt, yêu cầu người lập kiểm tra lại" chon={lai} doi={setLai} />
      </div>
      <OVan
        ten={lai ? 'Nội dung cần kiểm tra lại' : 'Ghi chú'}
        required={lai}
        maxLength={2000}
        value={ghiChu}
        onChange={(e) => setGhiChu(e.target.value)}
      />
    </Form>
  );
}

export function GuiKetQua({ d }: { d: Phieu }) {
  const [toi, setToi] = useState(d.gui_ket_qua_toi ?? '');
  const [kq, setKq] = useState<S['ReportResult'] | null>(null);
  const m = useGhi(
    (body: S['ReportSendResult'], khoa) =>
      lay(api.POST('/v1/reports/{id}:send-result', { params: dau(d, khoa), body })),
    setKq,
  );
  if (kq) {
    return (
      <>
        <ThongBaoTot>
          Đã ghi nhận. Hệ thống chưa tự gửi: chép nội dung và gửi kèm các file bên dưới cho khách.
        </ThongBaoTot>
        <NoiDungMau noiDung={kq.noi_dung_mau} />
        <DsFile id={d.id} ds={kq.file} />
      </>
    );
  }
  return (
    <Form
      nut="Ghi nhận đã gửi"
      dangGui={m.isPending}
      loi={m.error}
      voHieu={!toi.trim()}
      onGui={() => m.mutate({ gui_toi: toi.trim() })}
    >
      <O
        ten="Gửi tới"
        required
        maxLength={300}
        placeholder="Email hoặc Zalo của khách"
        value={toi}
        onChange={(e) => setToi(e.target.value)}
      />
    </Form>
  );
}
