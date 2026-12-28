'use client';

/** Cài đặt → ZNS (`CAIDAT`): ngân sách, giờ gửi, giới hạn, mẫu theo loại tin và danh sách mẫu. */
import Link from 'next/link';
import { useState } from 'react';
import {
  Bang,
  Form,
  LoiHop,
  Nhom,
  NutHop,
  O,
  OChon,
  Tai,
  The,
  ThongBaoTot,
  TieuDe,
  useXacNhan,
} from '../../components/ui';
import { api, khop, lay } from '../../lib/api';
import { luaChon, nhan, thoiDiem } from '../../lib/dinh-dang';
import { useGhi, useQuyen } from '../../lib/hooks';
import type { S } from '../../lib/kieu';
import { thayDoi } from '../../lib/thay-doi';
import { KhongCoQuyen } from '../bang-viec/chung';
import { TabCaiDat } from '../cai-dat/chung';
import { lyDoXacNhanZns, O_SO, thanCaiDat, tuCaiDat, type NhapZns } from './cai-dat-quy-tac';
import { SoNganSach, TabZns, useCaiDatZns, useMauZns, useHanMucZns } from './chung';
import { dong, nhanMau, thamSoMau, chuHanMuc } from './quy-tac';

function FormNganSach({ c, mau }: { c: S['ZnsSettings']; mau: S['ZnsTemplate'][] }) {
  const [v, setV] = useState<NhapZns>(() => tuCaiDat(c));
  const [goc, setGoc] = useState<NhapZns>(() => tuCaiDat(c));
  const [daLuu, setDaLuu] = useState(false);
  const xacNhan = useXacNhan();
  const m = useGhi(
    (body: S['ZnsSettingsPatch']) => lay(api.PATCH('/v1/zns/settings', { body })),
    (kq) => {
      setV(tuCaiDat(kq));
      setGoc(tuCaiDat(kq));
      setDaLuu(true);
    },
  );
  const dat = (p: Partial<NhapZns>) => {
    setV((x) => ({ ...x, ...p }));
    setDaLuu(false);
  };
  const datLoai = (loai: string, p: Partial<NhapZns['loai_mau'][number]>) =>
    dat({ loai_mau: v.loai_mau.map((x) => (x.loai === loai ? { ...x, ...p } : x)) });
  const { patch, loi } = thanCaiDat(v, goc);
  const khongDoi = !loi && !Object.keys(patch).length;
  const rows = v.loai_mau.map((x) => ({
    ...x,
    id: x.loai,
    ten: c.loai_mau.find((y) => y.loai === x.loai)?.ten ?? x.loai,
  }));
  const trong = c.mau_chung ? `Dùng mẫu chung (${c.mau_chung})` : 'Không gửi ZNS';
  return (
    <>
      <Form
        nut="Lưu cài đặt ZNS"
        dangGui={m.isPending}
        voHieu={!!loi || khongDoi}
        loi={m.error ?? (loi ? new Error(loi) : null)}
        onGui={() => xacNhan.hoi(lyDoXacNhanZns(v, goc, c), () => m.mutate(patch))}
        phu={daLuu ? <ThongBaoTot>Đã lưu cài đặt ZNS.</ThongBaoTot> : null}
      >
        <p className="rong mo">
          Ô tiền bằng 0 là không chi. Mẫu chưa có đơn giá bị chặn. Số 0 ở giới hạn mỗi khách hoặc số
          ngày không trùng mẫu là không giới hạn.
        </p>
        <Nhom ten="Ngân sách và giới hạn" cot={3}>
          {O_SO.map(([k, ten]) => (
            <O
              key={k}
              ten={ten}
              inputMode="numeric"
              required
              goiY={k.startsWith('canh') ? '0 là không cảnh báo.' : undefined}
              value={v[k]}
              onChange={(e) => dat({ [k]: e.target.value })}
            />
          ))}
          <O
            ten="Gửi từ giờ"
            type="time"
            required
            value={v.gio_tu}
            onChange={(e) => dat({ gio_tu: e.target.value })}
          />
          <O
            ten="Gửi đến giờ"
            type="time"
            required
            value={v.gio_den}
            onChange={(e) => dat({ gio_den: e.target.value })}
          />
        </Nhom>
        <label className="rong">
          <input
            type="checkbox"
            checked={v.vuot_gap}
            onChange={(e) => dat({ vuot_gap: e.target.checked })}
          />{' '}
          Tin tự động gấp được vượt ngân sách và trần ngày
        </label>
        <label className="rong">
          <input
            type="checkbox"
            checked={v.vong_gui}
            onChange={(e) => dat({ vong_gui: e.target.checked })}
          />{' '}
          Bật vòng gửi chiến dịch (mặc định tắt)
        </label>
        <div className="rong">
          <h3>Mẫu theo loại tin tự động</h3>
          <p>
            Loại tin nào được dùng kênh ZNS đặt ở <Link href="/settings/zalo">Cài đặt › Zalo</Link>.
          </p>
          <Bang
            moTa="Mẫu ZNS theo loại tin"
            rows={rows}
            cot={[
              { ten: 'Loại tin', o: (r) => r.ten },
              {
                ten: 'Mẫu ZNS',
                o: (r) => (
                  <OChon
                    ten={`Mẫu cho ${r.ten}`}
                    trong={trong}
                    luaChon={mau
                      .filter((x) => !x.chi_chien_dich || x.template_id === r.mau)
                      .map((x) => ({ ma: x.template_id, nhan: nhanMau(x) }))}
                    value={r.mau}
                    onChange={(e) => datLoai(r.loai, { mau: e.target.value })}
                  />
                ),
              },
              {
                ten: 'Tối đa mỗi khách mỗi tháng',
                o: (r) => (
                  <O
                    ten={`Tối đa cho ${r.ten}`}
                    inputMode="numeric"
                    value={r.toi_da}
                    onChange={(e) => datLoai(r.loai, { toi_da: e.target.value })}
                  />
                ),
              },
            ]}
          />
        </div>
      </Form>
      {xacNhan.hop}
    </>
  );
}

function SuaMau({ m, dongHop }: { m: S['ZnsTemplate']; dongHop: () => void }) {
  const tu = () => ({
    don_gia: String(m.don_gia),
    chi_chien_dich: m.chi_chien_dich,
    tham_so: m.tham_so,
    ghep_truong: m.ghep_truong,
  });
  const [goc] = useState(tu);
  const [v, setV] = useState(tu);
  const [version] = useState(m.version);
  const gia = /^\d+$/.test(v.don_gia.trim()) ? Number(v.don_gia) : null;
  const gui = useGhi(
    (body: S['ZnsTemplatePatch']) =>
      lay(
        api.PATCH('/v1/zns/templates/{id}', {
          params: { path: { id: m.id }, header: { 'If-Match': khop(version) } },
          body,
        }),
      ),
    dongHop,
  );
  const [ten, setTen] = useState('');
  const thamSo = thamSoMau(v);
  const them = () => {
    const k = ten.trim();
    if (!k || thamSo.includes(k)) return;
    setV({ ...v, ghep_truong: { ...v.ghep_truong, [k]: '' } });
    setTen('');
  };
  return (
    <Form
      nut="Lưu mẫu"
      dangGui={gui.isPending}
      voHieu={gia === null || !Object.keys(thayDoi(v, goc)).length}
      loi={gui.error}
      onGui={() => {
        const { don_gia, ...con } = thayDoi(v, goc);
        gui.mutate({ ...con, ...(don_gia === undefined ? {} : { don_gia: gia! }) });
      }}
    >
      <O
        ten="Đơn giá (đ/tin)"
        required
        inputMode="numeric"
        goiY="Sửa tay thì đồng bộ không ghi đè."
        value={v.don_gia}
        onChange={(e) => setV({ ...v, don_gia: e.target.value })}
      />
      <label className="rong">
        <input
          type="checkbox"
          checked={v.chi_chien_dich}
          disabled={m.tag === 'quang_ba'}
          onChange={(e) => setV({ ...v, chi_chien_dich: e.target.checked })}
        />{' '}
        Chỉ dùng cho chiến dịch{m.tag === 'quang_ba' ? ' (mẫu quảng bá luôn vậy)' : ''}
      </label>
      {thamSo.map((p) => (
        <O
          key={p}
          ten={`Ghép tham số ${p}`}
          maxLength={500}
          goiY="Ví dụ {TenKH}, {MaKH}, {MST}, {NoiDung}, {Ngay}, {SoTien}, {HanTT}, {Link}."
          value={v.ghep_truong[p] ?? ''}
          onChange={(e) => setV({ ...v, ghep_truong: { ...v.ghep_truong, [p]: e.target.value } })}
        />
      ))}
      <O
        ten="Tham số mới"
        maxLength={60}
        goiY="Chỉ cần với mẫu thêm tay: gõ đúng tên tham số đã đăng ký ở Zalo."
        value={ten}
        onChange={(e) => setTen(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            them();
          }
        }}
      />
      <button type="button" disabled={!ten.trim()} onClick={them}>
        Thêm tham số
      </button>
    </Form>
  );
}

function ThemMau({ dongHop }: { dongHop: () => void }) {
  const [v, setV] = useState({ template_id: '', ten: '', tag: 'giao_dich', don_gia: '' });
  const gui = useGhi(
    (body: S['ZnsTemplateCreate'], khoa) =>
      lay(api.POST('/v1/zns/templates', { params: { header: { 'Idempotency-Key': khoa } }, body })),
    dongHop,
  );
  const gia = v.don_gia.trim();
  const hopLe = /^[A-Za-z0-9_-]{3,50}$/.test(v.template_id.trim()) && /^\d*$/.test(gia);
  return (
    <Form
      nut="Thêm mẫu"
      dangGui={gui.isPending}
      voHieu={!hopLe}
      loi={gui.error}
      onGui={() =>
        gui.mutate({
          template_id: v.template_id.trim(),
          tag: v.tag as S['ZnsTemplateCreate']['tag'],
          ...(v.ten.trim() ? { ten: v.ten.trim() } : {}),
          ...(gia ? { don_gia: Number(gia) } : {}),
        })
      }
    >
      <O
        ten="Mã mẫu (template_id)"
        required
        maxLength={50}
        value={v.template_id}
        onChange={(e) => setV({ ...v, template_id: e.target.value })}
      />
      <O
        ten="Tên mẫu"
        maxLength={200}
        value={v.ten}
        onChange={(e) => setV({ ...v, ten: e.target.value })}
      />
      <OChon
        ten="Nhóm mẫu"
        luaChon={luaChon('TAG_ZNS')}
        value={v.tag}
        onChange={(e) => setV({ ...v, tag: e.target.value })}
      />
      <O
        ten="Đơn giá (đ/tin)"
        inputMode="numeric"
        value={v.don_gia}
        onChange={(e) => setV({ ...v, don_gia: e.target.value })}
      />
    </Form>
  );
}

function DanhSachMau({ mau }: { mau: S['ZnsTemplate'][] }) {
  const dongBo = useGhi(() => lay(api.POST('/v1/zns/templates:sync')));
  return (
    <The
      ten="Mẫu ZNS"
      hanhDong={
        <div className="nhom-nut">
          <button type="button" disabled={dongBo.isPending} onClick={() => dongBo.mutate()}>
            {dongBo.isPending ? 'Đang đồng bộ…' : 'Đồng bộ từ Zalo'}
          </button>
          <NutHop nut="Thêm mẫu tay" ten="Thêm mẫu ZNS">
            {(dongHop) => <ThemMau dongHop={dongHop} />}
          </NutHop>
        </div>
      }
    >
      <LoiHop loi={dongBo.error} />
      {dongBo.data ? <ThongBaoTot>Đã đồng bộ {dongBo.data.so_mau} mẫu.</ThongBaoTot> : null}
      <Bang
        moTa="Danh sách mẫu ZNS"
        rows={mau}
        rong="Chưa có mẫu."
        cot={[
          { ten: 'Mã', o: (r) => r.code },
          { ten: 'Tên', o: (r) => r.ten ?? '—' },
          { ten: 'Mã mẫu Zalo', o: (r) => r.template_id },
          { ten: 'Nhóm', o: (r) => nhan('TAG_ZNS', r.tag) },
          {
            ten: 'Đơn giá',
            so: true,
            o: (r) =>
              r.don_gia ? `${dong(r.don_gia)}${r.gia_tay ? ' (sửa tay)' : ''}` : 'Chưa có',
          },
          { ten: 'Zalo duyệt', o: (r) => (r.da_duyet ? 'Có' : 'Chưa') },
          { ten: 'Chỉ chiến dịch', o: (r) => (r.chi_chien_dich ? 'Có' : 'Không') },
          { ten: 'Đồng bộ lúc', o: (r) => thoiDiem(r.dong_bo_luc) },
          {
            ten: 'Việc',
            o: (r) => (
              <NutHop nut="Sửa" ten={`Sửa mẫu ${r.code}`}>
                {(dongHop) => <SuaMau m={r} dongHop={dongHop} />}
              </NutHop>
            ),
          },
        ]}
      />
    </The>
  );
}

function NoiDung() {
  const caiDat = useCaiDatZns();
  const mau = useMauZns();
  const hanMuc = useHanMucZns();
  return (
    <Tai q={caiDat}>
      {(c) => (
        <Tai q={mau}>
          {(d) => (
            <>
              <SoNganSach c={c} />
              <p>Hạn mức Zalo hôm nay: {chuHanMuc(hanMuc)}.</p>
              {c.zalo_bat ? null : (
                <p className="bao canh" role="note">
                  Kênh Zalo đang tắt trên máy chủ: chưa gửi và chưa đồng bộ được.
                </p>
              )}
              <The ten="Ngân sách và cách gửi">
                <FormNganSach c={c} mau={d.data} />
              </The>
              <DanhSachMau mau={d.data} />
            </>
          )}
        </Tai>
      )}
    </Tai>
  );
}

export function TrangCaiDatZns() {
  const coQuyen = useQuyen();
  return (
    <>
      <TieuDe ten="Cài đặt ZNS" phu="Ngân sách, giới hạn và mẫu tin Zalo ZNS." />
      <TabCaiDat />
      {coQuyen('CAIDAT') ? (
        <>
          <TabZns />
          <NoiDung />
        </>
      ) : (
        <KhongCoQuyen viec="cấu hình ZNS" />
      )}
    </>
  );
}
