'use client';

/** Cài đặt của menu 25, 26: loại báo cáo bắt buộc, công tắc nhắc, cam kết, mẫu danh mục hồ sơ. */
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import {
  Form,
  Gap,
  LoiHop,
  O,
  OChon,
  OVan,
  Tai,
  The,
  ThongBaoTot,
  TieuDe,
} from '../../components/ui';
import { api, lay } from '../../lib/api';
import { luaChon } from '../../lib/dinh-dang';
import { useGhi, useQuyen } from '../../lib/hooks';
import type { S } from '../../lib/kieu';
import { KhongCoQuyen } from '../bang-viec/chung';
import { TabCaiDat } from './chung';

type Loai = S['StaffReportPeriodType'];

function CongTacNhac() {
  const q = useQuery({
    queryKey: ['settings', 'jobs'],
    queryFn: () => lay(api.GET('/v1/settings/jobs')),
  });
  const m = useGhi((body: S['JobSwitchesPatch']) => lay(api.PATCH('/v1/settings/jobs', { body })));
  return (
    <The ten="Nhắc nộp báo cáo công việc">
      <Tai q={q}>
        {(c) => (
          <label className="o-tick">
            <input
              type="checkbox"
              checked={c.nhac_bao_cao_nv}
              disabled={m.isPending}
              onChange={(e) => m.mutate({ nhac_bao_cao_nv: e.target.checked })}
            />{' '}
            Nhắc nhân viên nộp báo cáo trong app
          </label>
        )}
      </Tai>
      <p className="mo">Chạy cùng việc nền hằng ngày; chỉ tạo thông báo, không gửi email.</p>
      <LoiHop loi={m.error} />
    </The>
  );
}

function FormChung({ c }: { c: S['HandoverSettings'] }) {
  const [batBuoc, setBatBuoc] = useState<Loai[]>(c.bao_cao_bat_buoc);
  const [camKet, setCamKet] = useState(c.cam_ket);
  const [daLuu, setDaLuu] = useState(false);
  const m = useGhi(
    (body: S['HandoverSettingsPatch']) => lay(api.PATCH('/v1/settings/handover', { body })),
    (kq) => {
      setBatBuoc(kq.bao_cao_bat_buoc);
      setCamKet(kq.cam_ket);
      setDaLuu(true);
    },
  );
  return (
    <Form
      nut="Lưu cài đặt"
      dangGui={m.isPending}
      loi={m.error}
      onGui={() => {
        setDaLuu(false);
        m.mutate({ bao_cao_bat_buoc: batBuoc, cam_ket: camKet.trim() || null });
      }}
      phu={daLuu ? <ThongBaoTot>Đã lưu cài đặt.</ThongBaoTot> : null}
    >
      <fieldset className="nhom-o rong">
        <legend>Loại báo cáo bắt buộc</legend>
        <div className="nhom-nut">
          {luaChon('LOAI_KY_NV').map((l) => (
            <label key={l.ma} className="o-tick">
              <input
                type="checkbox"
                checked={batBuoc.includes(l.ma as Loai)}
                onChange={(e) => {
                  setDaLuu(false);
                  setBatBuoc((ds) =>
                    e.target.checked ? [...ds, l.ma as Loai] : ds.filter((x) => x !== l.ma),
                  );
                }}
              />{' '}
              {l.nhan}
            </label>
          ))}
        </div>
      </fieldset>
      <OVan
        ten="Điều khoản mặc định của biên bản hồ sơ"
        rows={8}
        maxLength={8000}
        goiY="Điền sẵn vào biên bản mới; bỏ trống thì biên bản mới không có điều khoản."
        value={camKet}
        onChange={(e) => {
          setDaLuu(false);
          setCamKet(e.target.value);
        }}
      />
    </Form>
  );
}

type Mau = S['HandoverTemplate'] & { khoa: string };

const tuMau = (m: S['HandoverTemplates']): Mau[] =>
  m.rows.map((r) => ({ ...r, khoa: r.id ?? crypto.randomUUID() }));

function FormMau({ mau }: { mau: S['HandoverTemplates'] }) {
  const [ds, setDs] = useState(() => tuMau(mau));
  const [macDinh, setMacDinh] = useState(mau.mac_dinh);
  const [daLuu, setDaLuu] = useState(false);
  const m = useGhi(
    (body: S['HandoverTemplatesSave']) => lay(api.PUT('/v1/handover-templates', { body })),
    (kq) => {
      setDs(tuMau(kq));
      setMacDinh(kq.mac_dinh);
      setDaLuu(true);
    },
  );
  const sua = (khoa: string, v: Partial<Mau>) => {
    setDaLuu(false);
    setDs((x) => x.map((r) => (r.khoa === khoa ? { ...r, ...v } : r)));
  };
  const nguon = luaChon('NGUON_BG').filter((n) => n.ma);
  return (
    <Form
      nut="Lưu cả bộ mẫu"
      dangGui={m.isPending}
      loi={m.error}
      onGui={() => {
        setDaLuu(false);
        m.mutate({
          rows: ds.map((r) => ({
            ...(r.id ? { id: r.id } : {}),
            thu_tu: r.thu_tu,
            nhom: r.nhom,
            ten_ho_so: r.ten_ho_so,
            don_vi: r.don_vi,
            hinh_thuc: r.hinh_thuc,
            nguon: r.nguon,
            kich_hoat: r.kich_hoat,
          })),
        });
      }}
      phu={daLuu ? <ThongBaoTot>Đã lưu bộ mẫu.</ThongBaoTot> : null}
    >
      {macDinh ? (
        <p className="mo rong" role="note">
          Đang dùng bộ mẫu sẵn. Lưu một lần là thành bộ mẫu riêng của công ty.
        </p>
      ) : null}
      <div className="rong ds-dong">
        {ds.map((r, i) => (
          <Gap
            key={r.khoa}
            ten={`Mẫu ${i + 1}: ${r.ten_ho_so || '(chưa đặt tên)'}`}
            ghiChu={r.kich_hoat ? r.nhom : `${r.nhom} · không dùng`}
            mo={!r.ten_ho_so || !r.nhom}
          >
            <O
              ten="Thứ tự"
              type="number"
              min={0}
              max={100000}
              required
              value={r.thu_tu}
              onChange={(e) => sua(r.khoa, { thu_tu: Number(e.target.value) })}
            />
            <O
              ten="Nhóm"
              required
              maxLength={200}
              value={r.nhom}
              onChange={(e) => sua(r.khoa, { nhom: e.target.value })}
            />
            <O
              ten="Tên hồ sơ"
              required
              maxLength={400}
              value={r.ten_ho_so}
              onChange={(e) => sua(r.khoa, { ten_ho_so: e.target.value })}
            />
            <O
              ten="Đơn vị tính"
              maxLength={100}
              value={r.don_vi}
              onChange={(e) => sua(r.khoa, { don_vi: e.target.value })}
            />
            <OChon
              ten="Hình thức"
              luaChon={luaChon('HINH_THUC_HS')}
              value={r.hinh_thuc}
              onChange={(e) => sua(r.khoa, { hinh_thuc: e.target.value as Mau['hinh_thuc'] })}
            />
            <OChon
              ten="Lấy dữ liệu từ"
              trong="Nhập tay"
              luaChon={nguon}
              value={r.nguon ?? ''}
              onChange={(e) => sua(r.khoa, { nguon: (e.target.value || null) as Mau['nguon'] })}
            />
            <label className="o-tick">
              <input
                type="checkbox"
                checked={r.kich_hoat}
                onChange={(e) => sua(r.khoa, { kich_hoat: e.target.checked })}
              />{' '}
              Đang dùng
            </label>
            <div className="o">
              <button
                type="button"
                onClick={() => {
                  setDaLuu(false);
                  setDs((x) => x.filter((y) => y.khoa !== r.khoa));
                }}
              >
                Xóa mẫu {i + 1}
              </button>
            </div>
          </Gap>
        ))}
        <div className="nhom-nut">
          <button
            type="button"
            disabled={ds.length >= 200}
            onClick={() => {
              setDaLuu(false);
              setDs((x) => [
                ...x,
                {
                  khoa: crypto.randomUUID(),
                  id: null,
                  thu_tu: Math.min(100000, Math.max(0, ...x.map((r) => r.thu_tu)) + 10),
                  nhom: x.at(-1)?.nhom ?? '',
                  ten_ho_so: '',
                  don_vi: '',
                  hinh_thuc: 'ban_goc',
                  nguon: null,
                  kich_hoat: true,
                },
              ]);
            }}
          >
            Thêm mẫu
          </button>
        </div>
      </div>
    </Form>
  );
}

function NoiDung() {
  // Form chép giá trị một lần: không giữ đệm để mỗi lần mở tải bản mới.
  const chung = useQuery({
    queryKey: ['settings', 'handover'],
    gcTime: 0,
    queryFn: () => lay(api.GET('/v1/settings/handover')),
  });
  const mau = useQuery({
    queryKey: ['handover-templates'],
    gcTime: 0,
    queryFn: () => lay(api.GET('/v1/handover-templates')),
  });
  return (
    <>
      <CongTacNhac />
      <The ten="Báo cáo và biên bản">
        <Tai q={chung}>{(c) => <FormChung c={c} />}</Tai>
      </The>
      <The ten="Mẫu danh mục bàn giao hồ sơ">
        <Tai q={mau}>{(x) => <FormMau mau={x} />}</Tai>
      </The>
    </>
  );
}

export function TrangCaiDatBanGiao() {
  const coQuyen = useQuyen();
  return (
    <>
      <TieuDe ten="Bàn giao, báo cáo công việc" phu="Cài đặt cho hai menu này." />
      <TabCaiDat />
      {coQuyen('CAIDAT') ? <NoiDung /> : <KhongCoQuyen viec="cấu hình bàn giao" />}
    </>
  );
}
