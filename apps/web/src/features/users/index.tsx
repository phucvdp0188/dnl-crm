'use client';

import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { ChonDoiTac, ChonKhach, ChonNhanVien } from '../../components/chon';
import { TenDoiTac } from '../doi-tac/ten';
import {
  Bang,
  CacTruong,
  Form,
  Nhom,
  HopThoai,
  LoiHop,
  Nhan,
  NutHop,
  O,
  OChon,
  Tai,
  TaiThem,
  The,
  TieuDe,
  Truong,
  ThanhLoc,
} from '../../components/ui';
import { api, lay } from '../../lib/api';
import { thoiDiem } from '../../lib/dinh-dang';
import { useDanhSach, useGhi, useMe, useQuyen, useTre } from '../../lib/hooks';
import type { S } from '../../lib/kieu';
import {
  docMatKhauTam,
  gocFormSua,
  gocFormTao,
  kiemLienKet,
  MANG,
  nhanMang,
  nhanVaiTro,
  suaDuocDayDu,
  thanhBodySua,
  thanhBodyTao,
  VAI_TRO_LOC,
  VAI_TRO_TAO,
  viLoi,
  type FormSua,
  type FormTao,
  type Mang,
  type MatKhauTam,
  type VaiTro,
} from '../../lib/nguoi-dung';
import { TheQuyenRieng } from './quyen-rieng';

function KhongCoQuyen() {
  return (
    <p role="alert" className="bao loi">
      Bạn không có quyền quản lý người dùng.
    </p>
  );
}

const TRANG_THAI = [
  { ma: 'hoat_dong', nhan: 'Đang hoạt động' },
  { ma: 'khoa', nhan: 'Đã khóa' },
];

function NhanTrangThai({ status }: { status: S['UserStatus'] }) {
  return status === 'khoa' ? <Nhan mau="xau">Đã khóa</Nhan> : <Nhan mau="tot">Hoạt động</Nhan>;
}

/**
 * Hộp hiện mật khẩu tạm đúng một lần. Mật khẩu chỉ nằm trong state của cha và biến mất khi đóng:
 * không ghi storage, không vào query cache.
 */
function HopMatKhauTam({
  ten,
  mk,
  dong,
}: {
  ten: string;
  mk: MatKhauTam | null;
  dong: () => void;
}) {
  const [daChep, setDaChep] = useState<boolean | null>(null);
  const chep = async (mat_khau: string) => {
    try {
      await navigator.clipboard.writeText(mat_khau);
      setDaChep(true);
    } catch {
      // Không có quyền clipboard: người dùng tự chép từ ô (bấm vào ô là chọn sẵn).
      setDaChep(false);
    }
  };
  return (
    <HopThoai
      ten="Mật khẩu tạm"
      mo={mk !== null}
      dong={() => {
        setDaChep(null);
        dong();
      }}
    >
      {mk?.loai === 'moi' ? (
        <div className="luoi-o">
          <p>
            Mật khẩu tạm của <strong>{ten}</strong>. <strong>Chỉ hiện một lần</strong>: đóng hộp này
            là không xem lại được. Gửi cho người dùng qua kênh riêng; họ phải đổi mật khẩu ở lần
            đăng nhập đầu.
          </p>
          <O
            ten="Mật khẩu tạm của tài khoản"
            readOnly
            value={mk.mat_khau}
            onFocus={(e) => e.currentTarget.select()}
            autoComplete="off"
          />
          <div className="nhom-nut">
            <button type="button" className="chinh" onClick={() => void chep(mk.mat_khau)}>
              Chép
            </button>
            <button type="button" onClick={dong}>
              Đã chép, đóng
            </button>
          </div>
          {daChep === true ? (
            <p role="status" className="bao tot">
              Đã chép vào bộ nhớ tạm.
            </p>
          ) : null}
          {daChep === false ? (
            <p role="status" className="bao">
              Trình duyệt không cho chép tự động. Hãy bấm vào ô mật khẩu rồi nhấn Ctrl+C.
            </p>
          ) : null}
        </div>
      ) : (
        <div className="luoi-o">
          <p role="status">
            Mật khẩu tạm không còn hiện được (đây là lần gửi lại của một yêu cầu trước). Hãy đặt lại
            mật khẩu lần nữa để lấy mật khẩu mới.
          </p>
          <div className="nhom-nut">
            <button type="button" onClick={dong}>
              Đóng
            </button>
          </div>
        </div>
      )}
    </HopThoai>
  );
}

type MkHien = { ten: string; mk: MatKhauTam; sau?: () => void };

export function DanhSachNguoiDung() {
  const router = useRouter();
  const coQuyen = useQuyen();
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const [vaiTro, setVaiTro] = useState('');
  const [mang, setMang] = useState('');
  const [mk, setMk] = useState<MkHien | null>(null);
  const tre = useTre(q.trim());
  const ds = useDanhSach(['user-accounts', tre, status, vaiTro, mang], (cursor) =>
    lay(
      api.GET('/v1/user-accounts', {
        params: {
          query: {
            q: tre || undefined,
            status: (status || undefined) as S['UserStatus'] | undefined,
            vai_tro: (vaiTro || undefined) as VaiTro | undefined,
            mang: (mang || undefined) as Mang | undefined,
            cursor,
          },
        },
      }),
    ),
  );
  if (!coQuyen('ND_QL')) return <KhongCoQuyen />;
  return (
    <>
      <TieuDe ten="Người dùng">
        <NutHop nut="Thêm người dùng" chinh>
          {(dong) => (
            <FormTaoNguoiDung
              xong={(kq) => {
                dong();
                setMk({
                  ten: kq.user.ho_ten,
                  mk: docMatKhauTam(kq),
                  sau: () => router.push(`/users/${kq.user.id}`),
                });
              }}
            />
          )}
        </NutHop>
      </TieuDe>
      <ThanhLoc
        dang={[status, vaiTro, mang].filter(Boolean).length}
        tim={<O ten="Tìm" type="search" value={q} onChange={(e) => setQ(e.target.value)} />}
      >
        <OChon
          ten="Trạng thái"
          trong="Tất cả"
          luaChon={TRANG_THAI}
          value={status}
          onChange={(e) => setStatus(e.target.value)}
        />
        <OChon
          ten="Vai trò"
          trong="Tất cả"
          luaChon={VAI_TRO_LOC}
          value={vaiTro}
          onChange={(e) => setVaiTro(e.target.value)}
        />
        <OChon
          ten="Mảng"
          trong="Tất cả"
          luaChon={MANG}
          value={mang}
          onChange={(e) => setMang(e.target.value)}
        />
      </ThanhLoc>
      <The>
        <LoiHop loi={ds.error} />
        {ds.isPending ? (
          <p role="status">Đang tải…</p>
        ) : (
          <Bang
            moTa="Danh sách người dùng"
            rows={ds.rows}
            cot={[
              {
                ten: 'Tên đăng nhập',
                o: (r) => <Link href={`/users/${r.id}`}>{r.username}</Link>,
              },
              { ten: 'Họ tên', o: (r) => r.ho_ten },
              { ten: 'Mã', o: (r) => r.code },
              { ten: 'Vai trò', o: (r) => nhanVaiTro(r.vai_tro) },
              { ten: 'Mảng', o: (r) => nhanMang(r.mang) },
              { ten: 'Trạng thái', o: (r) => <NhanTrangThai status={r.status} /> },
              { ten: 'Đăng nhập gần nhất', o: (r) => thoiDiem(r.last_login_at) },
            ]}
          />
        )}
        <TaiThem q={ds} />
      </The>
      <HopMatKhauTam
        ten={mk?.ten ?? ''}
        mk={mk?.mk ?? null}
        dong={() => {
          const sau = mk?.sau;
          setMk(null);
          sau?.();
        }}
      />
    </>
  );
}

function FormTaoNguoiDung({ xong }: { xong: (kq: S['UserAccountSecret']) => void }) {
  const me = useMe();
  const [v, setV] = useState<FormTao>(() => gocFormTao(me.mang));
  const dat = (k: keyof FormTao) => (e: { target: { value: string } }) =>
    setV((x) => ({ ...x, [k]: e.target.value }));
  const m = useGhi(
    (body: S['UserAccountCreate'], khoa) =>
      lay(api.POST('/v1/user-accounts', { params: { header: { 'Idempotency-Key': khoa } }, body })),
    xong,
    { khongGiu: true },
  );
  const laAdmin = v.vai_tro === 'AD';
  const laNhanVien = suaDuocDayDu(v.vai_tro);
  const [loiLk, setLoiLk] = useState<string | null>(null);
  // Gắn khách, nhà cung cấp quyết định họ thấy dữ liệu của ai: chỉ Admin (API cũng chặn).
  const vaiTroTao = me.vai_tro.code === 'AD' ? VAI_TRO_LOC : VAI_TRO_TAO;
  return (
    <Form
      nut="Tạo tài khoản"
      dangGui={m.isPending}
      loi={loiLk ? new Error(loiLk) : viLoi(m.error)}
      onGui={() => {
        const l = kiemLienKet(v);
        setLoiLk(l);
        if (!l) m.mutate(thanhBodyTao(v));
      }}
    >
      <Nhom ten="Tài khoản">
        <O
          ten="Tên đăng nhập"
          required
          autoComplete="off"
          value={v.username}
          onChange={dat('username')}
        />
        <O ten="Họ tên" required value={v.ho_ten} onChange={dat('ho_ten')} />
        <O ten="Số điện thoại" inputMode="tel" value={v.sdt} onChange={dat('sdt')} />
        <O ten="Email" type="email" value={v.email} onChange={dat('email')} />
      </Nhom>
      <Nhom ten="Vai trò và phạm vi">
        <OChon
          ten="Vai trò"
          required
          luaChon={vaiTroTao}
          value={v.vai_tro}
          onChange={dat('vai_tro')}
        />
        {laNhanVien ? (
          <>
            <OChon
              ten="Mảng"
              required
              luaChon={MANG}
              value={laAdmin ? 'tat_ca' : v.mang}
              disabled={laAdmin}
              goiY={laAdmin ? 'Admin luôn thuộc mọi mảng.' : undefined}
              onChange={dat('mang')}
            />
            <ChonNhanVien
              ten="Quản lý trực tiếp"
              trong="— Không có —"
              giaTri={v.quan_ly}
              doi={(id) => setV((x) => ({ ...x, quan_ly: id }))}
            />
          </>
        ) : null}
        {v.vai_tro === 'KH' ? (
          <ChonKhach
            ten="Doanh nghiệp được thấy"
            required
            giaTri={v.khach_hang_id}
            doi={(id) => setV((x) => ({ ...x, khach_hang_id: id }))}
          />
        ) : null}
        {v.vai_tro === 'NCC' ? (
          <ChonDoiTac
            theo="id"
            trong="— Chọn đối tác —"
            required
            giaTri={v.doi_tac_id}
            doi={(id) => setV((x) => ({ ...x, doi_tac_id: id }))}
          />
        ) : null}
        {!laNhanVien ? (
          <p className="rong mo">
            Tài khoản này chỉ thấy dữ liệu của {v.vai_tro === 'KH' ? 'doanh nghiệp' : 'đối tác'}{' '}
            được gắn, không có mảng hay quản lý trực tiếp.
          </p>
        ) : null}
      </Nhom>
    </Form>
  );
}

function FormSuaNguoiDung({ u, xong }: { u: S['UserAccount']; xong: () => void }) {
  const me = useMe();
  const [goc] = useState<FormSua>(() => gocFormSua(u));
  const [version] = useState(u.version);
  const [v, setV] = useState<FormSua>(goc);
  const dat = (k: keyof FormSua) => (e: { target: { value: string } }) =>
    setV((x) => ({ ...x, [k]: e.target.value }));
  const day = suaDuocDayDu(u.vai_tro);
  const m = useGhi(
    (body: S['UserAccountUpdate']) =>
      lay(
        api.PATCH('/v1/user-accounts/{id}', {
          params: { path: { id: u.id }, header: { 'If-Match': `"${version}"` } },
          body,
        }),
      ),
    xong,
  );
  const laAdmin = v.vai_tro === 'AD';
  return (
    <Form
      nut="Lưu"
      dangGui={m.isPending}
      loi={viLoi(m.error)}
      onGui={() => m.mutate(thanhBodySua(v, goc))}
    >
      <Nhom ten="Tài khoản">
        <O ten="Họ tên" required value={v.ho_ten} onChange={dat('ho_ten')} />
        <O ten="Số điện thoại" inputMode="tel" value={v.sdt} onChange={dat('sdt')} />
        <O ten="Email" type="email" value={v.email} onChange={dat('email')} />
      </Nhom>
      <Nhom ten="Vai trò và phạm vi">
        {day ? (
          <>
            <OChon
              ten="Vai trò"
              required
              luaChon={VAI_TRO_TAO}
              value={v.vai_tro}
              onChange={dat('vai_tro')}
            />
            <OChon
              ten="Mảng"
              required
              luaChon={MANG}
              value={laAdmin ? 'tat_ca' : v.mang}
              disabled={laAdmin}
              onChange={dat('mang')}
            />
            <ChonNhanVien
              ten="Quản lý trực tiếp"
              trong="— Không có —"
              giaTri={v.quan_ly}
              doi={(id) => setV((x) => ({ ...x, quan_ly: id }))}
            />
          </>
        ) : null}
        {u.vai_tro === 'KH' && me.vai_tro.code === 'AD' ? (
          <>
            <ChonKhach
              ten="Doanh nghiệp được thấy"
              giaTri={v.khach_hang_id}
              doi={(id) => setV((x) => ({ ...x, khach_hang_id: id }))}
            />
            <p className="rong mo">
              Đổi doanh nghiệp là đổi dữ liệu tài khoản này được thấy: mọi phiên đang mở của họ bị
              đăng xuất.
            </p>
          </>
        ) : null}
        {u.vai_tro === 'NCC' && me.vai_tro.code === 'AD' ? (
          <>
            <ChonDoiTac
              theo="id"
              trong="— Chọn đối tác —"
              giaTri={v.doi_tac_id}
              doi={(id) => setV((x) => ({ ...x, doi_tac_id: id }))}
            />
            <p className="rong mo">
              Đổi đối tác làm mọi phiên đang mở của tài khoản này bị đăng xuất.
            </p>
          </>
        ) : null}
      </Nhom>
    </Form>
  );
}

/** Khóa hoặc mở khóa, sau khi người quản lý xác nhận. */
function XacNhanKhoa({ u, xong, huy }: { u: S['UserAccount']; xong: () => void; huy: () => void }) {
  const khoa = u.status === 'hoat_dong';
  const m = useGhi(
    (_: void, k) =>
      khoa
        ? lay(
            api.POST('/v1/user-accounts/{id}:lock', {
              params: { path: { id: u.id }, header: { 'Idempotency-Key': k } },
            }),
          )
        : lay(
            api.POST('/v1/user-accounts/{id}:unlock', {
              params: { path: { id: u.id }, header: { 'Idempotency-Key': k } },
            }),
          ),
    xong,
  );
  return (
    <div className="luoi-o">
      <p>
        {khoa
          ? `Khóa tài khoản ${u.username}? Mọi phiên đang mở của người này bị đăng xuất ngay và họ không đăng nhập được nữa.`
          : `Mở khóa tài khoản ${u.username}? Người này đăng nhập lại được bằng mật khẩu hiện có.`}
      </p>
      <LoiHop loi={viLoi(m.error)} />
      <div className="nhom-nut">
        <button
          type="button"
          className={khoa ? 'nguy-hiem' : 'chinh'}
          disabled={m.isPending}
          onClick={() => m.mutate()}
        >
          {m.isPending ? 'Đang gửi…' : khoa ? 'Khóa tài khoản' : 'Mở khóa'}
        </button>
        <button type="button" onClick={huy}>
          Hủy
        </button>
      </div>
    </div>
  );
}

function XacNhanDatLai({
  u,
  xong,
  huy,
}: {
  u: S['UserAccount'];
  xong: (kq: S['UserAccountSecret']) => void;
  huy: () => void;
}) {
  const m = useGhi(
    (_: void, k) =>
      lay(
        api.POST('/v1/user-accounts/{id}:reset-password', {
          params: { path: { id: u.id }, header: { 'Idempotency-Key': k } },
        }),
      ),
    xong,
    { khongGiu: true },
  );
  return (
    <div className="luoi-o">
      <p>
        Đặt lại mật khẩu của {u.username}? Mật khẩu cũ mất hiệu lực, mọi phiên đang mở bị đăng xuất
        và người này phải đổi mật khẩu ở lần đăng nhập tới. Mật khẩu tạm chỉ hiện một lần.
      </p>
      <LoiHop loi={viLoi(m.error)} />
      <div className="nhom-nut">
        <button type="button" className="chinh" disabled={m.isPending} onClick={() => m.mutate()}>
          {m.isPending ? 'Đang gửi…' : 'Đặt lại mật khẩu'}
        </button>
        <button type="button" onClick={huy}>
          Hủy
        </button>
      </div>
    </div>
  );
}

export function ChiTietNguoiDung({ id }: { id: string }) {
  const me = useMe();
  const coQuyen = useQuyen();
  const [mk, setMk] = useState<MkHien | null>(null);
  const q = useQuery({
    queryKey: ['user-accounts', id],
    queryFn: () => lay(api.GET('/v1/user-accounts/{id}', { params: { path: { id } } })),
    enabled: coQuyen('ND_QL'),
  });
  if (!coQuyen('ND_QL')) return <KhongCoQuyen />;
  return (
    <>
      <Tai q={q}>
        {(u) => {
          const laToi = u.id === me.id;
          return (
            <>
              <TieuDe
                ten={u.ho_ten}
                phu={`${u.code} · ${u.username}`}
                ve={{ href: '/users', nhan: 'Danh sách người dùng' }}
              >
                <NutHop nut="Sửa" ten="Sửa người dùng">
                  {(dong) => <FormSuaNguoiDung u={u} xong={dong} />}
                </NutHop>
                {laToi ? null : (
                  <>
                    <NutHop
                      nut={u.status === 'hoat_dong' ? 'Khóa' : 'Mở khóa'}
                      ten={u.status === 'hoat_dong' ? 'Khóa tài khoản' : 'Mở khóa tài khoản'}
                      nguyHiem={u.status === 'hoat_dong'}
                    >
                      {(dong) => <XacNhanKhoa u={u} xong={dong} huy={dong} />}
                    </NutHop>
                    <NutHop nut="Đặt lại mật khẩu" ten="Đặt lại mật khẩu">
                      {(dong) => (
                        <XacNhanDatLai
                          u={u}
                          huy={dong}
                          xong={(kq) => {
                            dong();
                            setMk({ ten: u.ho_ten, mk: docMatKhauTam(kq) });
                          }}
                        />
                      )}
                    </NutHop>
                  </>
                )}
              </TieuDe>
              {laToi ? (
                <p className="mo">
                  Đây là tài khoản của bạn: không tự khóa hoặc đặt lại mật khẩu ở đây được. Muốn đổi
                  mật khẩu, bấm vào tên của bạn ở góc trên.
                </p>
              ) : null}
              <The ten="Thông tin">
                <CacTruong>
                  <Truong ten="Tên đăng nhập">{u.username}</Truong>
                  <Truong ten="Trạng thái">
                    <NhanTrangThai status={u.status} />
                  </Truong>
                  <Truong ten="Vai trò">{nhanVaiTro(u.vai_tro)}</Truong>
                  <Truong ten="Mảng">{nhanMang(u.mang as Mang)}</Truong>
                  <Truong ten="Quản lý trực tiếp">{u.ten_quan_ly}</Truong>
                  {u.khach_hang_id ? (
                    <Truong ten="Doanh nghiệp được thấy">
                      <Link href={`/customers/${u.khach_hang_id}`}>Mở hồ sơ khách</Link>
                    </Truong>
                  ) : null}
                  {u.doi_tac_id ? (
                    <Truong ten="Đối tác">
                      <TenDoiTac id={u.doi_tac_id} />
                    </Truong>
                  ) : null}
                  <Truong ten="Số điện thoại">{u.sdt}</Truong>
                  <Truong ten="Email">{u.email}</Truong>
                  <Truong ten="Phải đổi mật khẩu">{u.must_change_password ? 'Có' : 'Không'}</Truong>
                  <Truong ten="Đăng nhập gần nhất">{thoiDiem(u.last_login_at)}</Truong>
                  <Truong ten="Tạo lúc">{thoiDiem(u.created_at)}</Truong>
                </CacTruong>
              </The>
              {/* Chỉ Admin, chỉ tài khoản nhân viên (ADR-004, bổ sung S35). */}
              {me.vai_tro.code === 'AD' && suaDuocDayDu(u.vai_tro) ? (
                <TheQuyenRieng userId={u.id} />
              ) : null}
            </>
          );
        }}
      </Tai>
      <HopMatKhauTam ten={mk?.ten ?? ''} mk={mk?.mk ?? null} dong={() => setMk(null)} />
    </>
  );
}
