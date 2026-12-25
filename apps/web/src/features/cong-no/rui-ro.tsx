'use client';

/** Khách rủi ro nợ phí: danh sách, hồ sơ, thông báo, kết quả gặp khách, tạm ngừng, khôi phục, cấu hình. */
import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import {
  Bang,
  CacTruong,
  Form,
  LoiHop,
  Nhan,
  NutHop,
  O,
  OChon,
  OVan,
  Tai,
  The,
  ThongBaoTot,
  TieuDe,
  Truong,
  ThanhLoc,
  SoChinh,
  useXacNhan,
} from '../../components/ui';
import { api, khop, lay } from '../../lib/api';
import { homNay, luaChon, ngay, nhan, thoiDiem, tien } from '../../lib/dinh-dang';
import { useGhi, useNhanVien, useQuyen } from '../../lib/hooks';
import type { S } from '../../lib/kieu';
import { GhiChuGioiHan, GIOI_HAN_DONG, NoiDungMau, TabCongNo, useTenNhanVien } from './chung';
import { FormThu } from './form-thu';
import { conNo, tuOptions } from './quy-tac';
import {
  canNgayHen,
  KENH_GAP,
  KET_QUA_GAP,
  MAU_RUI_RO,
  O_RUI_RO,
  soTrongKhoang,
} from './quy-tac-van-hanh';

type HoSo = S['DebtRiskCase'];
type ChiTiet = S['DebtRiskCaseDetail'];

const NhanRuiRo = ({ tt }: { tt: HoSo['trang_thai'] }) => (
  <Nhan mau={MAU_RUI_RO[tt]}>{nhan('TT_RR', tt)}</Nhan>
);
const NhanMuc = ({ muc }: { muc: number }) => (
  <Nhan mau={muc >= 3 ? 'xau' : muc === 2 ? 'canh' : 'thuong'}>Mức {muc}</Nhan>
);

/** Mở (hoặc lấy lại) hồ sơ đang mở của khách rồi chuyển tới đó. */
export function NutMoHoSo({ khachId }: { khachId: string }) {
  const router = useRouter();
  const m = useGhi(
    (id: string, khoa) =>
      lay(
        api.POST('/v1/debt-risk', {
          params: { header: { 'Idempotency-Key': khoa } },
          body: { khach_hang_id: id },
        }),
      ),
    (h) => router.push(`/debt-risk/${h.id}`),
  );
  return (
    <>
      <button type="button" disabled={m.isPending} onClick={() => m.mutate(khachId)}>
        Hồ sơ rủi ro nợ
      </button>
      <LoiHop loi={m.error} />
    </>
  );
}

export function DanhSachRuiRo() {
  const coQuyen = useQuyen();
  const nhanVien = useNhanVien();
  const ten = useTenNhanVien();
  const [loc, setLoc] = useState({ muc: '', trang_thai: '', nv: '', ca_cu: false });
  const q = useQuery({
    queryKey: ['debt-risk', loc],
    queryFn: () =>
      lay(
        api.GET('/v1/debt-risk', {
          params: {
            query: {
              muc: loc.muc ? Number(loc.muc) : undefined,
              trang_thai: (loc.trang_thai || undefined) as HoSo['trang_thai'] | undefined,
              nv: loc.nv || undefined,
              limit: GIOI_HAN_DONG,
              ca_cu: loc.ca_cu || loc.trang_thai === 'da_giai_quyet' || undefined,
            },
          },
        }),
      ),
  });
  const dat = (k: 'muc' | 'trang_thai' | 'nv') => (e: { target: { value: string } }) =>
    setLoc((x) => ({ ...x, [k]: e.target.value }));
  return (
    <>
      <TieuDe ten="Khách rủi ro nợ phí" phu="Hồ sơ mở tự động hằng ngày hoặc từ khách 360.">
        {coQuyen('CAIDAT') ? (
          <NutHop nut="Cấu hình" ten="Cấu hình rủi ro nợ phí">
            {(dong) => <CauHinhRuiRo xong={dong} />}
          </NutHop>
        ) : null}
      </TieuDe>
      <TabCongNo />
      <ThanhLoc dang={[loc.muc, loc.trang_thai, loc.nv, loc.ca_cu].filter(Boolean).length}>
        <OChon
          ten="Mức"
          trong="Tất cả"
          luaChon={['1', '2', '3'].map((m) => ({ ma: m, nhan: `Mức ${m}` }))}
          value={loc.muc}
          onChange={dat('muc')}
        />
        <OChon
          ten="Trạng thái"
          trong="Đang mở"
          luaChon={luaChon('TT_RR')}
          value={loc.trang_thai}
          onChange={dat('trang_thai')}
        />
        <OChon
          ten="Nhân viên phụ trách"
          trong="Tất cả"
          luaChon={nhanVien.map((u) => ({ ma: u.id, nhan: u.ho_ten }))}
          value={loc.nv}
          onChange={dat('nv')}
        />
        <label>
          <input
            type="checkbox"
            checked={loc.ca_cu}
            onChange={(e) => setLoc((x) => ({ ...x, ca_cu: e.target.checked }))}
          />{' '}
          Cả hồ sơ đã giải quyết
        </label>
      </ThanhLoc>
      <The ten="Danh sách hồ sơ">
        <Tai q={q}>
          {(d) => (
            <>
              <p aria-label="Số hồ sơ theo mức">
                Mức 1: <strong>{d.dem.muc_1}</strong> · Mức 2: <strong>{d.dem.muc_2}</strong> · Mức
                3: <strong>{d.dem.muc_3}</strong> · Đã tạm ngừng: <strong>{d.dem.tam_ngung}</strong>
              </p>
              <GhiChuGioiHan soDong={d.rows.length} />
              <Bang
                moTa="Hồ sơ rủi ro nợ phí"
                rows={d.rows}
                rong="Không có hồ sơ."
                cot={[
                  { ten: 'Mã', o: (r) => <Link href={`/debt-risk/${r.id}`}>{r.code}</Link> },
                  {
                    ten: 'Khách',
                    o: (r) => (
                      <Link href={`/customers/${r.khach_hang_id}`}>
                        {r.ten_khach_hang ?? r.ma_khach_hang}
                      </Link>
                    ),
                  },
                  { ten: 'Mức', o: (r) => <NhanMuc muc={r.muc} /> },
                  { ten: 'Số tháng nợ', so: true, o: (r) => r.so_thang ?? '—' },
                  { ten: 'Tổng nợ', so: true, o: (r) => tien(r.tong_no) },
                  { ten: 'Bước tiếp', o: (r) => r.buoc_tiep ?? '—' },
                  { ten: 'Hạn', o: (r) => ngay(r.han_buoc) },
                  { ten: 'Người xử lý', o: (r) => ten(r.nguoi_xu_ly) },
                  { ten: 'Trạng thái', o: (r) => <NhanRuiRo tt={r.trang_thai} /> },
                ]}
              />
            </>
          )}
        </Tai>
      </The>
    </>
  );
}

export function ChiTietRuiRo({ id }: { id: string }) {
  const coQuyen = useQuyen();
  const ten = useTenNhanVien();
  const q = useQuery({
    queryKey: ['debt-risk', id],
    queryFn: () => lay(api.GET('/v1/debt-risk/{id}', { params: { path: { id } } })),
  });
  return (
    <Tai q={q}>
      {(d) => {
        const mo = d.trang_thai !== 'da_giai_quyet';
        const hien = d.tinh_trang_hien_tai;
        return (
          <>
            <TieuDe
              ten={`Hồ sơ rủi ro ${d.code}`}
              phu={d.ten_khach_hang ?? undefined}
              ve={{ href: '/debt-risk', nhan: 'Danh sách hồ sơ' }}
            >
              {mo && coQuyen('CN_THU') ? (
                <>
                  <NutHop nut="Ghi kết quả" ten="Ghi kết quả gặp khách" chinh>
                    {(dong) => <FormKetQua d={d} xong={dong} />}
                  </NutHop>
                  <NutHop nut="Thông báo nợ" ten="Soạn thông báo nợ">
                    {() => <FormThongBao d={d} />}
                  </NutHop>
                </>
              ) : null}
              {d.trang_thai === 'dang_xu_ly' && coQuyen('CN_LAP') ? (
                <NutHop nut="Trình tạm ngừng" ten="Trình tạm ngừng dịch vụ">
                  {(dong) => <FormTrinh d={d} xong={dong} />}
                </NutHop>
              ) : null}
              {d.trang_thai === 'cho_gd_duyet_tam_ngung' && coQuyen('CN_DUYET') ? (
                <NutHop nut="Duyệt tạm ngừng" ten="Quyết định tạm ngừng dịch vụ" chinh>
                  {(dong) => <FormDuyet d={d} xong={dong} />}
                </NutHop>
              ) : null}
              {d.trang_thai === 'da_tam_ngung' && coQuyen('CN_DUYET') ? (
                <NutHop nut="Khôi phục" ten="Khôi phục dịch vụ" chinh>
                  {(dong) => <FormKhoiPhuc d={d} xong={dong} />}
                </NutHop>
              ) : null}
              {coQuyen('CN_THU', 'CN_XEM') ? <NutThu khachId={d.khach_hang_id} /> : null}
            </TieuDe>
            <TabCongNo />
            <SoChinh
              ds={[
                { ten: 'Tổng nợ', gia_tri: tien(d.tong_no), mau: mo ? 'xau' : undefined },
                { ten: 'Số tháng nợ', gia_tri: d.so_thang },
                { ten: 'Hạn bước', gia_tri: ngay(d.han_buoc) },
              ]}
            />
            <The ten="Hồ sơ">
              <p>
                <NhanMuc muc={d.muc} /> <NhanRuiRo tt={d.trang_thai} />
              </p>
              <CacTruong>
                <Truong ten="Khách">
                  <Link href={`/customers/${d.khach_hang_id}`}>
                    {d.ten_khach_hang ?? d.ma_khach_hang}
                  </Link>
                </Truong>
                <Truong ten="Phụ trách">{ten(d.nv_phu_trach)}</Truong>
                <Truong ten="Vào diện">{thoiDiem(d.ngay_vao)}</Truong>
                <Truong ten="Lên mức hiện tại">{thoiDiem(d.ngay_len_muc)}</Truong>
                <Truong ten="Bước tiếp">{d.buoc_tiep}</Truong>
                <Truong ten="Người xử lý">{ten(d.nguoi_xu_ly)}</Truong>
                {d.ngay_dong ? <Truong ten="Ngày đóng">{thoiDiem(d.ngay_dong)}</Truong> : null}
              </CacTruong>
              {hien ? (
                <p className="mo">
                  Hiện tại: nợ quá hạn {tien(hien.tong_no ?? 0)} trên {hien.so_khoan ?? 0} khoản,{' '}
                  {hien.so_thang ?? 0} tháng, lỡ hẹn {hien.lo_hen ?? 0} lần.
                </p>
              ) : null}
            </The>
            <The ten="Nhật ký hồ sơ">
              <Bang
                moTa="Nhật ký hồ sơ rủi ro"
                rows={d.nhat_ky.map((n) => ({ ...n, id: String(n.stt) }))}
                rong="Chưa có ghi chép."
                cot={[
                  { ten: 'Lúc', o: (n) => thoiDiem(n.luc) },
                  { ten: 'Người ghi', o: (n) => (n.nguoi ? ten(n.nguoi) : 'Hệ thống') },
                  { ten: 'Nội dung', o: (n) => n.noi_dung },
                ]}
              />
            </The>
          </>
        );
      }}
    </Tai>
  );
}

function NutThu({ khachId }: { khachId: string }) {
  const q = useQuery({
    queryKey: ['receivables', 'khach', khachId],
    queryFn: () =>
      lay(
        api.GET('/v1/receivables', {
          params: { query: { khach_hang_id: khachId, con_no: 'true', limit: 100 } },
        }),
      ),
  });
  const rows = q.data?.rows.filter(conNo) ?? [];
  if (!rows.length) return null;
  return (
    <NutHop nut="Thu tiền" ten="Thu tiền công nợ">
      {(dong) => <FormThu khachId={khachId} dong={rows} xong={dong} />}
    </NutHop>
  );
}

const dauGhi = (id: string, khoa: string, version: number) => ({
  path: { id },
  header: { 'Idempotency-Key': khoa, 'If-Match': khop(version) },
});

function FormKetQua({ d, xong }: { d: ChiTiet; xong: () => void }) {
  const [v, setV] = useState({
    ket_qua: 'hen_tra',
    kenh: 'truc_tiep',
    hen_tra: '',
    ghi_chu: '',
  });
  const dat = (k: keyof typeof v) => (e: { target: { value: string } }) =>
    setV((x) => ({ ...x, [k]: e.target.value }));
  const ketQua = v.ket_qua as S['DebtRiskResult']['ket_qua'];
  const hen = canNgayHen(ketQua);
  const m = useGhi(
    (body: S['DebtRiskResult'], khoa) =>
      lay(
        api.POST('/v1/debt-risk/{id}:result', {
          params: dauGhi(d.id, khoa, d.version),
          body,
        }),
      ),
    xong,
  );
  return (
    <Form
      nut="Lưu kết quả"
      dangGui={m.isPending}
      voHieu={!v.ghi_chu.trim() || (hen && !v.hen_tra)}
      loi={m.error}
      onGui={() =>
        m.mutate({
          ket_qua: ketQua,
          kenh: v.kenh as S['DebtRiskResult']['kenh'],
          ghi_chu: v.ghi_chu.trim(),
          ...(hen ? { hen_tra: v.hen_tra } : {}),
        })
      }
    >
      <OChon
        ten="Kết quả"
        luaChon={tuOptions(KET_QUA_GAP)}
        goiY={ketQua === 'khong_dat' && d.muc >= 2 ? 'Hồ sơ sẽ lên mức 3.' : undefined}
        value={v.ket_qua}
        onChange={dat('ket_qua')}
      />
      <OChon ten="Hình thức" luaChon={tuOptions(KENH_GAP)} value={v.kenh} onChange={dat('kenh')} />
      {hen ? (
        <O
          ten="Ngày khách hẹn trả"
          type="date"
          required
          min={homNay()}
          value={v.hen_tra}
          onChange={dat('hen_tra')}
        />
      ) : null}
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

function FormThongBao({ d }: { d: ChiTiet }) {
  const [lan, setLan] = useState('1');
  const [kq, setKq] = useState<S['DebtRiskNoticeResult'] | null>(null);
  const m = useGhi(
    (body: S['DebtRiskNotice'], khoa) =>
      lay(
        api.POST('/v1/debt-risk/{id}:notice', {
          params: { path: { id: d.id }, header: { 'Idempotency-Key': khoa } },
          body,
        }),
      ),
    setKq,
  );
  if (kq) {
    return (
      <>
        <ThongBaoTot>
          Đã ghi vào hồ sơ. {kq.co_email ? `Email khách: ${kq.email}.` : 'Khách chưa có email.'} Hệ
          thống không tự gửi: chép nội dung và gửi cho khách.
        </ThongBaoTot>
        <NoiDungMau tieuDe={kq.tieu_de} noiDung={kq.noi_dung_mau} />
      </>
    );
  }
  return (
    <Form
      nut="Soạn thông báo"
      dangGui={m.isPending}
      loi={m.error}
      onGui={() => m.mutate({ lan: lan === '2' ? 2 : 1 })}
    >
      <OChon
        ten="Lần thông báo"
        luaChon={[
          { ma: '1', nhan: 'Lần 1' },
          { ma: '2', nhan: 'Lần 2 (kèm hạn thanh toán)' },
        ]}
        value={lan}
        onChange={(e) => setLan(e.target.value)}
      />
    </Form>
  );
}

function FormTrinh({ d, xong }: { d: ChiTiet; xong: () => void }) {
  const [lyDo, setLyDo] = useState('');
  const m = useGhi(
    (body: S['DebtRiskPropose'], khoa) =>
      lay(
        api.POST('/v1/debt-risk/{id}:propose-suspension', {
          params: dauGhi(d.id, khoa, d.version),
          body,
        }),
      ),
    xong,
  );
  return (
    <Form
      nut="Trình Giám đốc"
      dangGui={m.isPending}
      voHieu={!lyDo.trim()}
      loi={m.error}
      onGui={() => m.mutate({ ly_do: lyDo.trim() })}
    >
      <OVan
        ten="Lý do đề xuất"
        required
        maxLength={1000}
        value={lyDo}
        onChange={(e) => setLyDo(e.target.value)}
      />
    </Form>
  );
}

function FormDuyet({ d, xong }: { d: ChiTiet; xong: () => void }) {
  const [duyet, setDuyet] = useState(true);
  const [lyDo, setLyDo] = useState('');
  const [ngayTn, setNgayTn] = useState(homNay());
  const m = useGhi(
    (body: S['DebtRiskDecide'], khoa) =>
      lay(
        api.POST('/v1/debt-risk/{id}:decide-suspension', {
          params: dauGhi(d.id, khoa, d.version),
          body,
        }),
      ),
    xong,
  );
  return (
    <Form
      nut="Xác nhận quyết định"
      dangGui={m.isPending}
      voHieu={!duyet && !lyDo.trim()}
      loi={m.error}
      onGui={() =>
        m.mutate({
          duyet,
          ...(lyDo.trim() ? { ly_do: lyDo.trim() } : {}),
          ...(duyet && ngayTn ? { ngay: ngayTn } : {}),
        })
      }
    >
      <fieldset className="rong">
        <legend>Quyết định</legend>
        <label style={{ display: 'block' }}>
          <input type="radio" name="duyet" checked={duyet} onChange={() => setDuyet(true)} /> Duyệt
          tạm ngừng
        </label>
        <label style={{ display: 'block' }}>
          <input type="radio" name="duyet" checked={!duyet} onChange={() => setDuyet(false)} /> Chưa
          tạm ngừng
        </label>
      </fieldset>
      {duyet ? (
        <>
          <p className="mo rong">
            Khách chuyển sang Tạm dừng và không bị lập phí từ ngày bắt đầu tạm ngừng.
          </p>
          <O
            ten="Ngày bắt đầu tạm ngừng"
            type="date"
            value={ngayTn}
            onChange={(e) => setNgayTn(e.target.value)}
          />
        </>
      ) : null}
      <OVan
        ten={duyet ? 'Ghi chú' : 'Lý do và hướng xử lý tiếp'}
        required={!duyet}
        maxLength={1000}
        value={lyDo}
        onChange={(e) => setLyDo(e.target.value)}
      />
    </Form>
  );
}

function FormKhoiPhuc({ d, xong }: { d: ChiTiet; xong: () => void }) {
  const [ghiChu, setGhiChu] = useState('');
  const m = useGhi(
    (body: S['DebtRiskRestore'], khoa) =>
      lay(
        api.POST('/v1/debt-risk/{id}:restore', {
          params: dauGhi(d.id, khoa, d.version),
          body,
        }),
      ),
    xong,
  );
  return (
    <Form
      nut="Xác nhận khôi phục"
      dangGui={m.isPending}
      loi={m.error}
      onGui={() => m.mutate(ghiChu.trim() ? { ghi_chu: ghiChu.trim() } : {})}
    >
      <OVan
        ten="Ghi chú"
        maxLength={1000}
        value={ghiChu}
        onChange={(e) => setGhiChu(e.target.value)}
      />
    </Form>
  );
}

function CauHinhRuiRo({ xong }: { xong: () => void }) {
  const q = useQuery({
    queryKey: ['settings', 'debt-risk'],
    // Không giữ đệm: form chép giá trị một lần nên mỗi lần mở phải tải bản mới.
    gcTime: 0,
    queryFn: () => lay(api.GET('/v1/settings/debt-risk')),
  });
  return <Tai q={q}>{(c) => <FormCauHinh c={c} xong={xong} />}</Tai>;
}

function FormCauHinh({ c, xong }: { c: S['DebtRiskConfig']; xong: () => void }) {
  const [co, setCo] = useState({ bat: c.bat, gui_tb: c.gui_tb, tao_viec: c.tao_viec });
  const [so, setSo] = useState(
    () =>
      Object.fromEntries(O_RUI_RO.map((x) => [x.ma, String(c[x.ma])])) as Record<string, string>,
  );
  const m = useGhi(
    (body: S['DebtRiskConfig']) => lay(api.PUT('/v1/settings/debt-risk', { body })),
    xong,
  );
  const doc = O_RUI_RO.map((x) => [x.ma, soTrongKhoang(so[x.ma] ?? '', x.tu, x.den)] as const);
  const hopLe = doc.every(([, n]) => n !== null);
  const o = (ma: keyof typeof co, nhanO: string) => (
    <label className="rong">
      <input
        type="checkbox"
        checked={co[ma]}
        onChange={(e) => setCo((x) => ({ ...x, [ma]: e.target.checked }))}
      />{' '}
      {nhanO}
    </label>
  );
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
          const body = { ...c, ...co, ...Object.fromEntries(doc) } as S['DebtRiskConfig'];
          const lyDo = [];
          if (co.bat && !c.bat)
            lyDo.push('Bật theo dõi rủi ro nợ phí: việc hằng ngày sẽ mở và đóng hồ sơ rủi ro.');
          if (co.gui_tb && !c.gui_tb)
            lyDo.push('Bật gửi thông báo nợ: khách sẽ nhận thư khi hồ sơ lên mức.');
          xacNhan.hoi(lyDo, () => m.mutate(body));
        }}
      >
        {o('bat', 'Bật theo dõi rủi ro nợ phí (quét hằng ngày, tự đóng hồ sơ khi khách trả)')}
        {o('gui_tb', 'Gửi thông báo nợ cho khách khi lên mức (cần cổng gửi email)')}
        {o('tao_viec', 'Tạo việc cho người phụ trách khi lên mức')}
        {O_RUI_RO.map((x) => (
          <O
            key={x.ma}
            ten={x.nhan}
            inputMode="numeric"
            required
            goiY={
              soTrongKhoang(so[x.ma] ?? '', x.tu, x.den) === null
                ? `Số từ ${x.tu} đến ${x.den}.`
                : undefined
            }
            value={so[x.ma]}
            onChange={(e) => setSo((s) => ({ ...s, [x.ma]: e.target.value }))}
          />
        ))}
      </Form>
      {xacNhan.hop}
    </>
  );
}
