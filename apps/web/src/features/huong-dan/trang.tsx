'use client';

/** Menu 35: đọc bài, tin "Có gì mới"; người có `duoc_sua` sửa bài và đăng tin ngay tại đây. */
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { khong_dau } from '../../components/tim-nhanh-loc';
import {
  Form,
  LoiHop,
  Nhan,
  NutHop,
  O,
  OChon,
  OVan,
  Tai,
  The,
  TieuDe,
  XungDotPhienBan,
} from '../../components/ui';
import { api, khop, lay } from '../../lib/api';
import { thoiDiem } from '../../lib/dinh-dang';
import { useGhi } from '../../lib/hooks';
import type { S } from '../../lib/kieu';
import { NoiDungBai } from './noi-dung';
import { KHOA_HUONG_DAN, taiHuongDan } from './nut-hoi';

type Bai = S['HelpTopic'];
type Nhap = {
  ma: string;
  tieu_de: string;
  vai_tro: S['HelpAudience'];
  noi_dung: string;
  an: boolean;
};

const DOI_TUONG: { ma: S['HelpAudience']; nhan: string }[] = [
  { ma: 'tat_ca', nhan: 'Tất cả' },
  { ma: 'nhan_vien', nhan: 'Nhân viên' },
  { ma: 'quan_ly', nhan: 'Trưởng nhóm, Quản lý, Admin' },
  { ma: 'admin', nhan: 'Chỉ Admin' },
];

const MA_HOP_LE = /^[a-z0-9][a-z0-9_-]{0,39}$/;

const tuBai = (b: Bai | undefined): Nhap => ({
  ma: b?.ma ?? '',
  tieu_de: b?.tieu_de ?? '',
  vai_tro: b?.vai_tro ?? 'tat_ca',
  noi_dung: b?.noi_dung ?? '',
  an: b?.an ?? false,
});

/** `bai` là bản mới nhất trên máy chủ; không có khi thêm bài mới. */
function FormBai({ bai, daCo, dong }: { bai?: Bai; daCo: readonly string[]; dong: () => void }) {
  const [goc, setGoc] = useState(() => tuBai(bai));
  const [v, setV] = useState(goc);
  const [version, setVersion] = useState(bai?.version ?? null);
  const m = useGhi(
    ({ ma, ...body }: Nhap) =>
      lay(
        api.PUT('/v1/help/{ma}', {
          params: {
            path: { ma },
            header: version === null ? {} : { 'If-Match': khop(version) },
          },
          body,
        }),
      ),
    dong,
  );
  const dat = <K extends keyof Nhap>(k: K, gt: Nhap[K]) => setV((x) => ({ ...x, [k]: gt }));
  const trungMa = !bai && daCo.includes(v.ma);
  return (
    <Form
      nut="Lưu bài"
      dangGui={m.isPending}
      voHieu={!MA_HOP_LE.test(v.ma) || trungMa || !v.tieu_de.trim()}
      loi={m.error}
      onGui={() => m.mutate(v)}
      phu={
        <XungDotPhienBan
          loi={m.error}
          moi={bai?.version ?? 0}
          dangDung={version ?? 0}
          dung={() => {
            // Trường không đụng tới lấy theo bản mới; trường đã gõ giữ nguyên.
            const moi = tuBai(bai);
            setV((x) => ({
              ma: x.ma,
              tieu_de: x.tieu_de === goc.tieu_de ? moi.tieu_de : x.tieu_de,
              vai_tro: x.vai_tro === goc.vai_tro ? moi.vai_tro : x.vai_tro,
              noi_dung: x.noi_dung === goc.noi_dung ? moi.noi_dung : x.noi_dung,
              an: x.an === goc.an ? moi.an : x.an,
            }));
            setGoc(moi);
            setVersion(bai?.version ?? null);
            m.reset();
          }}
        />
      }
    >
      {bai ? null : (
        <O
          ten="Mã bài"
          required
          value={v.ma}
          goiY={
            trungMa
              ? 'Mã này đã có bài.'
              : 'Đoạn đầu đường dẫn của màn (ví dụ "customers"), chữ thường, số, "-", "_".'
          }
          onChange={(e) => dat('ma', e.target.value.trim())}
        />
      )}
      <O
        ten="Tiêu đề"
        required
        maxLength={120}
        value={v.tieu_de}
        onChange={(e) => dat('tieu_de', e.target.value)}
      />
      <OChon
        ten="Ai được xem"
        value={v.vai_tro}
        luaChon={DOI_TUONG}
        onChange={(e) => dat('vai_tro', e.target.value as S['HelpAudience'])}
      />
      <OVan
        ten="Nội dung"
        rows={12}
        maxLength={40000}
        value={v.noi_dung}
        goiY={
          '"- " gạch đầu dòng · "1. " bước · "## " tiêu đề nhỏ · **đậm** · `nút`. Không dùng HTML.'
        }
        onChange={(e) => dat('noi_dung', e.target.value)}
      />
      <label className="rong">
        <input type="checkbox" checked={v.an} onChange={(e) => dat('an', e.target.checked)} /> Ẩn
        bài này
      </label>
    </Form>
  );
}

function XacNhanBo({ bai, dong }: { bai: Bai; dong: () => void }) {
  const m = useGhi(
    () => lay(api.DELETE('/v1/help/{ma}', { params: { path: { ma: bai.ma } } })),
    dong,
  );
  return (
    <>
      <p>
        {bai.co_mac_dinh
          ? `Bỏ bản đã sửa của bài “${bai.tieu_de}” và trở về nội dung mặc định?`
          : `Xóa bài “${bai.tieu_de}”?`}
      </p>
      <LoiHop loi={m.error} />
      <div className="nhom-nut">
        <button type="button" className="chinh" disabled={m.isPending} onClick={() => m.mutate()}>
          Đồng ý
        </button>
        <button type="button" onClick={dong}>
          Thôi
        </button>
      </div>
    </>
  );
}

function DanhSachBai({ muc, duocSua }: { muc: Bai[]; duocSua: boolean }) {
  const [tim, setTim] = useState('');
  const tu = khong_dau(tim.trim());
  const thay = tu ? muc.filter((m) => khong_dau(`${m.tieu_de}\n${m.noi_dung}`).includes(tu)) : muc;
  const daCo = muc.map((m) => m.ma);
  return (
    <The
      ten="Bài hướng dẫn"
      hanhDong={
        duocSua ? (
          <NutHop nut="Thêm bài">{(dong) => <FormBai daCo={daCo} dong={dong} />}</NutHop>
        ) : null
      }
    >
      <O ten="Tìm bài" type="search" value={tim} onChange={(e) => setTim(e.target.value)} />
      {thay.length ? null : <p className="mo">Không có bài phù hợp.</p>}
      {thay.map((m) => (
        <details key={m.ma} className="gap-o">
          <summary>
            <span>{m.tieu_de}</span>
            <span className="nhom-nut">
              {m.an ? <Nhan mau="canh">Đang ẩn</Nhan> : null}
              {duocSua && m.da_sua ? <Nhan mau="chinh">Đã sửa</Nhan> : null}
            </span>
          </summary>
          <NoiDungBai noiDung={m.noi_dung} />
          {duocSua ? (
            <>
              {m.sua_luc ? (
                <p className="mo">
                  Sửa lần cuối {thoiDiem(m.sua_luc)}
                  {m.sua_boi ? ` bởi ${m.sua_boi}` : ''}.
                </p>
              ) : null}
              <div className="nhom-nut">
                <NutHop nut="Sửa bài" ten={`Sửa bài: ${m.tieu_de}`}>
                  {(dong) => <FormBai bai={m} daCo={daCo} dong={dong} />}
                </NutHop>
                {m.da_sua ? (
                  <NutHop nut={m.co_mac_dinh ? 'Về bài mặc định' : 'Xóa bài'} nguyHiem>
                    {(dong) => <XacNhanBo bai={m} dong={dong} />}
                  </NutHop>
                ) : null}
              </div>
            </>
          ) : null}
        </details>
      ))}
    </The>
  );
}

function FormTin({ dong }: { dong: () => void }) {
  const [noiDung, setNoiDung] = useState('');
  const [phienBan, setPhienBan] = useState('');
  const m = useGhi(
    (body: S['HelpNewsInput'], khoa) =>
      lay(api.POST('/v1/help-news', { params: { header: { 'Idempotency-Key': khoa } }, body })),
    dong,
  );
  return (
    <Form
      nut="Đăng tin"
      dangGui={m.isPending}
      voHieu={!noiDung.trim()}
      loi={m.error}
      onGui={() =>
        m.mutate({
          noi_dung: noiDung.trim(),
          ...(phienBan.trim() ? { phien_ban: phienBan.trim() } : {}),
        })
      }
    >
      <O
        ten="Phiên bản"
        maxLength={20}
        goiY="Trống thì lấy tháng hiện tại."
        value={phienBan}
        onChange={(e) => setPhienBan(e.target.value)}
      />
      <OVan
        ten="Nội dung tin"
        required
        rows={6}
        maxLength={20000}
        value={noiDung}
        onChange={(e) => setNoiDung(e.target.value)}
      />
    </Form>
  );
}

function GoTin({ id, dong }: { id: string; dong: () => void }) {
  const m = useGhi(() => lay(api.DELETE('/v1/help-news/{id}', { params: { path: { id } } })), dong);
  return (
    <>
      <p>Gỡ tin này?</p>
      <LoiHop loi={m.error} />
      <div className="nhom-nut">
        <button type="button" className="chinh" disabled={m.isPending} onClick={() => m.mutate()}>
          Đồng ý
        </button>
        <button type="button" onClick={dong}>
          Thôi
        </button>
      </div>
    </>
  );
}

function TinMoi({ tin, duocSua }: { tin: S['HelpNews'][]; duocSua: boolean }) {
  return (
    <The
      ten="Có gì mới"
      hanhDong={
        duocSua ? <NutHop nut="Thêm tin">{(dong) => <FormTin dong={dong} />}</NutHop> : null
      }
    >
      {tin.length ? null : <p className="mo">Chưa có tin.</p>}
      <ul className="ds">
        {tin.map((t, i) => (
          <li key={t.id ?? `md-${i}`}>
            <p className="mo">
              {[t.phien_ban, t.ngay].filter((x, j, a) => x && a.indexOf(x) === j).join(' · ')}
            </p>
            <NoiDungBai noiDung={t.noi_dung} />
            {duocSua && t.id ? (
              <NutHop nut="Gỡ tin" nguyHiem>
                {(dong) => <GoTin id={t.id!} dong={dong} />}
              </NutHop>
            ) : null}
          </li>
        ))}
      </ul>
    </The>
  );
}

export function TrangHuongDan() {
  const q = useQuery({ queryKey: KHOA_HUONG_DAN, queryFn: taiHuongDan });
  return (
    <>
      <TieuDe ten="Hướng dẫn" phu="Bấm ? trên thanh đầu để mở bài của màn đang xem." />
      <Tai q={q}>
        {(d) => (
          <>
            <DanhSachBai muc={d.muc} duocSua={d.duoc_sua} />
            <TinMoi tin={d.tin} duocSua={d.duoc_sua} />
          </>
        )}
      </Tai>
    </>
  );
}
