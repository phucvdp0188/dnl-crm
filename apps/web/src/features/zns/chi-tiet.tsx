'use client';

/**
 * Một chiến dịch ZNS: nội dung, số đã gửi và các thao tác. Thao tác nào làm phát sinh tiền đều mở hộp nêu số
 * tin, chi phí và người nhận trước khi bấm.
 */
import { useQuery } from '@tanstack/react-query';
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
  SoChinh,
  Tai,
  TaiThem,
  The,
  ThongBaoTot,
  TieuDe,
  Truong,
} from '../../components/ui';
import { api, khop, lay } from '../../lib/api';
import { luaChon, nhan, thoiDiem } from '../../lib/dinh-dang';
import { useDanhSach, useGhi, useMe, useNhanVien, useQuyen } from '../../lib/hooks';
import type { S } from '../../lib/kieu';
import { KhongCoQuyen } from '../bang-viec/chung';
import { CanhBaoKenh, TabZns, useCaiDatZns, useHanMucZns, useMauZns } from './chung';
import { FormChienDich } from './form';
import {
  chuDuHanMuc,
  chuHanMuc,
  conLaiCd,
  conNganSach,
  dong,
  dongChiPhi,
  KENH_TIN,
  lyDoTin,
  MAU_CD,
  MAU_TIN,
  moTaBoLoc,
  moTaLich,
  thaoTac,
} from './quy-tac';

type Cd = S['ZnsCampaign'];

function Dong({ ds }: { ds: string[] }) {
  return (
    <ul>
      {ds.map((d) => (
        <li key={d}>{d}</li>
      ))}
    </ul>
  );
}

function BoLoc({ cd }: { cd: Cd }) {
  const nv = useNhanVien();
  return <Dong ds={moTaBoLoc(cd.bo_loc, (id) => nv.find((u) => u.id === id)?.ho_ten ?? '…')} />;
}

/** Số người nhận và chi phí tính lại lúc mở hộp gửi duyệt hoặc duyệt. */
function ChiPhiTruocKhiGui({ cd }: { cd: Cd }) {
  const caiDat = useCaiDatZns();
  const hanMuc = useHanMucZns();
  const moi = useQuery({
    queryKey: ['zns', 'xem-truoc', cd.id, cd.version],
    gcTime: 0,
    queryFn: () =>
      lay(api.GET('/v1/zns/campaigns/{id}/estimate', { params: { path: { id: cd.id } } })),
  });
  return (
    <>
      <LoiHop loi={moi.error} />
      {moi.data ? (
        <Dong
          ds={[
            ...dongChiPhi({
              zns: moi.data.thong_ke.zns,
              oa: moi.data.thong_ke.oa,
              chi_phi: moi.data.chi_phi,
              con: moi.data.con_ngan_sach,
            }),
            `Hạn mức Zalo hôm nay: ${chuDuHanMuc(hanMuc, moi.data.thong_ke.zns, cd.lich, cd.moi_ngay)}`,
          ]}
        />
      ) : moi.error ? null : (
        <p className="mo" role="status">
          Đang tính…
        </p>
      )}
      <p>Ai nhận:</p>
      <BoLoc cd={cd} />
      <p>{moTaLich(cd, thoiDiem)}.</p>
      {caiDat.data ? <CanhBaoKenh c={caiDat.data} /> : null}
    </>
  );
}

type HanhDong = 'submit' | 'approve' | 'stop' | 'resume';

function useThaoTac(cd: Cd, xong: () => void) {
  return useGhi((h: HanhDong) => {
    const id = { id: cd.id };
    const ifMatch = { 'If-Match': khop(cd.version) };
    switch (h) {
      case 'submit':
        return lay(
          api.POST('/v1/zns/campaigns/{id}:submit', { params: { path: id, header: ifMatch } }),
        );
      case 'approve':
        return lay(
          api.POST('/v1/zns/campaigns/{id}:approve', { params: { path: id, header: ifMatch } }),
        );
      case 'stop':
        return lay(api.POST('/v1/zns/campaigns/{id}:stop', { params: { path: id } }));
      case 'resume':
        return lay(api.POST('/v1/zns/campaigns/{id}:resume', { params: { path: id } }));
    }
  }, xong);
}

function XacNhan({
  cd,
  hanhDong,
  nut,
  dongHop,
  children,
}: {
  cd: Cd;
  hanhDong: HanhDong;
  nut: string;
  dongHop: () => void;
  children: React.ReactNode;
}) {
  const m = useThaoTac(cd, dongHop);
  return (
    <>
      {children}
      <LoiHop loi={m.error} />
      <div className="nhom-nut">
        <button
          type="button"
          className="chinh"
          disabled={m.isPending}
          onClick={() => m.mutate(hanhDong)}
        >
          {m.isPending ? 'Đang gửi…' : nut}
        </button>
        <button type="button" onClick={dongHop}>
          Thôi
        </button>
      </div>
    </>
  );
}

function TuChoi({ cd, dongHop }: { cd: Cd; dongHop: () => void }) {
  const [lyDo, setLyDo] = useState('');
  const m = useGhi(
    (ly_do: string) =>
      lay(
        api.POST('/v1/zns/campaigns/{id}:reject', {
          params: { path: { id: cd.id }, header: { 'If-Match': khop(cd.version) } },
          body: { ly_do },
        }),
      ),
    dongHop,
  );
  return (
    <Form
      nut="Từ chối chiến dịch"
      dangGui={m.isPending}
      loi={m.error}
      onGui={() => m.mutate(lyDo.trim())}
    >
      <OVan ten="Lý do" maxLength={300} value={lyDo} onChange={(e) => setLyDo(e.target.value)} />
    </Form>
  );
}

function Xoa({ cd, dongHop }: { cd: Cd; dongHop: () => void }) {
  const router = useRouter();
  const m = useGhi(
    () => lay(api.DELETE('/v1/zns/campaigns/{id}', { params: { path: { id: cd.id } } })),
    () => router.replace('/zns'),
  );
  return (
    <>
      <p>
        Xóa chiến dịch {cd.code} “{cd.ten}”?
      </p>
      <LoiHop loi={m.error} />
      <div className="nhom-nut">
        <button
          type="button"
          className="nguy-hiem"
          disabled={m.isPending}
          onClick={() => m.mutate()}
        >
          Xóa chiến dịch
        </button>
        <button type="button" onClick={dongHop}>
          Thôi
        </button>
      </div>
    </>
  );
}

function GuiThu({ cd }: { cd: Cd }) {
  const mau = useMauZns();
  const [sdt, setSdt] = useState('');
  const m = useGhi((so: string, khoa) =>
    lay(
      api.POST('/v1/zns/campaigns/{id}:test', {
        params: { path: { id: cd.id }, header: { 'Idempotency-Key': khoa } },
        body: { sdt: so },
      }),
    ),
  );
  const gia = mau.data?.data.find((x) => x.template_id === cd.template_id)?.don_gia;
  return (
    <>
      <p>
        Gửi một tin ZNS <b>thật, có phí</b>
        {gia ? ` (${dong(gia)})` : ''} tới số dưới đây. Tiền tính vào ngân sách chiến dịch.
      </p>
      <Form
        nut="Gửi thử một tin"
        dangGui={m.isPending}
        voHieu={!sdt.trim()}
        loi={m.error}
        onGui={() => m.mutate(sdt.trim())}
      >
        <O
          ten="Số điện thoại nhận tin thử"
          required
          inputMode="tel"
          maxLength={30}
          value={sdt}
          onChange={(e) => {
            setSdt(e.target.value);
            m.reset();
          }}
        />
      </Form>
      {m.data ? (
        <ThongBaoTot>Đã xếp hàng gửi tin thử, chi phí {dong(m.data.chi_phi)}.</ThongBaoTot>
      ) : null}
    </>
  );
}

function TiepTuc({ cd, dongHop }: { cd: Cd; dongHop: () => void }) {
  const mau = useMauZns();
  const caiDat = useCaiDatZns();
  const gia = mau.data?.data.find((x) => x.template_id === cd.template_id)?.don_gia ?? 0;
  const con = conLaiCd(cd, gia);
  return (
    <XacNhan cd={cd} hanhDong="resume" nut="Tiếp tục gửi" dongHop={dongHop}>
      <Dong
        ds={[
          `Còn nhiều nhất ${con.tin} tin theo danh sách đã chốt`,
          `Trong đó nhiều nhất ${con.zns} tin ZNS có phí, khoảng ${dong(con.chi_phi)}`,
          ...(caiDat.data ? [`Ngân sách chiến dịch còn ${dong(conNganSach(caiDat.data))}`] : []),
        ]}
      />
      <p>Người nhận là danh sách đã chốt lúc duyệt, được kiểm lại trước khi gửi.</p>
      {caiDat.data ? <CanhBaoKenh c={caiDat.data} /> : null}
    </XacNhan>
  );
}

function ThaoTac({ cd, sua }: { cd: Cd; sua: () => void }) {
  const co = thaoTac(cd, useMe());
  return (
    <div className="nhom-nut">
      {co.has('sua') ? (
        <button type="button" onClick={sua}>
          Sửa
        </button>
      ) : null}
      {co.has('gui_duyet') ? (
        <NutHop nut="Gửi duyệt" ten={`Gửi duyệt ${cd.code}`} chinh>
          {(dongHop) => (
            <XacNhan cd={cd} hanhDong="submit" nut="Gửi cho người duyệt" dongHop={dongHop}>
              <ChiPhiTruocKhiGui cd={cd} />
              <p className="mo">Chưa gửi tin nào cho tới khi được duyệt.</p>
            </XacNhan>
          )}
        </NutHop>
      ) : null}
      {co.has('duyet') ? (
        <NutHop nut="Duyệt" ten={`Duyệt ${cd.code}`} chinh>
          {(dongHop) => (
            <XacNhan cd={cd} hanhDong="approve" nut="Duyệt và cho gửi" dongHop={dongHop}>
              <ChiPhiTruocKhiGui cd={cd} />
              <p>Duyệt là chốt danh sách người nhận và bắt đầu gửi theo lịch.</p>
            </XacNhan>
          )}
        </NutHop>
      ) : null}
      {co.has('tu_choi') ? (
        <NutHop nut="Từ chối" ten={`Từ chối ${cd.code}`}>
          {(dongHop) => <TuChoi cd={cd} dongHop={dongHop} />}
        </NutHop>
      ) : null}
      {co.has('dung') ? (
        <NutHop nut="Dừng gửi" ten={`Dừng ${cd.code}`} nguyHiem>
          {(dongHop) => (
            <XacNhan cd={cd} hanhDong="stop" nut="Dừng và hủy tin chưa gửi" dongHop={dongHop}>
              <p>Tin đang chờ sẽ bị hủy. Tin đã gửi không thu hồi được. Có thể tiếp tục sau.</p>
            </XacNhan>
          )}
        </NutHop>
      ) : null}
      {co.has('tiep_tuc') ? (
        <NutHop nut="Tiếp tục" ten={`Tiếp tục ${cd.code}`} chinh>
          {(dongHop) => <TiepTuc cd={cd} dongHop={dongHop} />}
        </NutHop>
      ) : null}
      {co.has('gui_thu') ? (
        <NutHop nut="Gửi thử" ten={`Gửi thử ${cd.code}`}>
          {() => <GuiThu cd={cd} />}
        </NutHop>
      ) : null}
      {co.has('xoa') ? (
        <NutHop nut="Xóa" ten={`Xóa ${cd.code}`} nguyHiem>
          {(dongHop) => <Xoa cd={cd} dongHop={dongHop} />}
        </NutHop>
      ) : null}
    </div>
  );
}

function SoGui({ cd }: { cd: Cd }) {
  const t = cd.tong_ket;
  const hanMuc = useHanMucZns();
  return (
    <The ten="Theo dõi gửi">
      <SoChinh
        ds={[
          { ten: 'Thành công / đã xử lý', gia_tri: `${t.thanh_cong} / ${t.da_gui}` },
          { ten: 'Đang chờ', gia_tri: t.dang_cho },
          { ten: 'Lỗi', gia_tri: t.loi, mau: t.loi ? 'xau' : undefined },
          { ten: 'Bị chặn', gia_tri: t.chan },
          { ten: 'Không rõ kết quả', gia_tri: t.khong_ro },
          { ten: 'Đã chi (kể cả gửi thử)', gia_tri: dong(t.chi_phi) },
          { ten: 'Hạn mức Zalo hôm nay', gia_tri: chuHanMuc(hanMuc) },
        ]}
      />
      <p className="mo">Tin đang chờ và không rõ kết quả được tính như đã chi.</p>
    </The>
  );
}

/** Nhật ký từng tin, không kèm khách: người có quyền chiến dịch không nhất thiết được xem khách đó. */
function NhatKy({ cd }: { cd: Cd }) {
  const [tt, setTt] = useState('');
  const ds = useDanhSach(
    // Số tổng đổi (vòng gửi, gửi thử) thì nhật ký tải lại.
    ['zns', 'nhat-ky', cd.id, tt, cd.tong_ket],
    async (cursor) => {
      const r = await lay(
        api.GET('/v1/zns/campaigns/{id}/messages', {
          params: {
            path: { id: cd.id },
            query: { trang_thai: (tt || undefined) as S['ZnsMessage']['trang_thai'], cursor },
          },
        }),
      );
      return { rows: r.data, next_cursor: r.next_cursor };
    },
  );
  return (
    <The ten="Nhật ký gửi">
      <OChon
        ten="Trạng thái tin"
        trong="Tất cả"
        luaChon={luaChon('TT_ZNS_GUI')}
        value={tt}
        onChange={(e) => setTt(e.target.value)}
      />
      <LoiHop loi={ds.error} />
      {ds.isPending ? (
        <p className="mo" role="status">
          Đang tải…
        </p>
      ) : (
        <Bang
          moTa="Nhật ký gửi của chiến dịch"
          rong="Chưa có tin nào."
          rows={ds.rows}
          cot={[
            { ten: 'Lúc', o: (x) => thoiDiem(x.luc) },
            { ten: 'Kênh', o: (x) => KENH_TIN[x.kenh] },
            {
              ten: 'Trạng thái',
              o: (x) => <Nhan mau={MAU_TIN[x.trang_thai]}>{nhan('TT_ZNS_GUI', x.trang_thai)}</Nhan>,
            },
            { ten: 'Lý do lỗi, chặn', o: lyDoTin },
            { ten: 'Chi phí', so: true, o: (x) => dong(x.chi_phi) },
          ]}
        />
      )}
      <TaiThem q={ds} />
      <p className="mo">Nhật ký không ghi tên khách hay số điện thoại.</p>
    </The>
  );
}

function NoiDung({ cd }: { cd: Cd }) {
  const [sua, setSua] = useState(false);
  const caiDat = useCaiDatZns();
  return (
    <>
      <TieuDe ten={cd.ten} phu={cd.code} ve={{ href: '/zns', nhan: 'Chiến dịch ZNS' }} />
      <TabZns />
      {caiDat.data ? <CanhBaoKenh c={caiDat.data} /> : null}
      {sua ? (
        <FormChienDich cd={cd} xong={() => setSua(false)} huy={() => setSua(false)} />
      ) : (
        <>
          <The ten="Chiến dịch">
            <p>
              <Nhan mau={MAU_CD[cd.trang_thai]}>{nhan('TT_ZNS_CD', cd.trang_thai)}</Nhan>
            </p>
            {cd.ly_do ? (
              <p className="bao canh" role="note">
                {cd.ly_do}
              </p>
            ) : null}
            <CacTruong anThieu>
              <Truong ten="Mẫu ZNS">{cd.ten_mau ?? cd.template_id}</Truong>
              <Truong ten="Lịch gửi">{moTaLich(cd, thoiDiem)}</Truong>
              <Truong ten="Ước tính">
                {`${cd.uoc_tinh} tin ZNS (${dong(cd.uoc_chi_phi)}), ${cd.uoc_oa} tin OA miễn phí`}
              </Truong>
              <Truong ten="Tham số">
                {Object.entries(cd.tham_so)
                  .map(([k, v]) => `${k}: ${v}`)
                  .join(' · ')}
              </Truong>
              <Truong ten="Tin OA miễn phí">{cd.noi_dung_oa}</Truong>
              <Truong ten="Người tạo">
                {`${cd.ten_nguoi_tao ?? '—'} · ${thoiDiem(cd.created_at)}`}
              </Truong>
              <Truong ten="Người duyệt / từ chối">
                {cd.ngay_duyet ? `${cd.ten_nguoi_duyet ?? '—'} · ${thoiDiem(cd.ngay_duyet)}` : null}
              </Truong>
            </CacTruong>
            <p>Ai nhận:</p>
            <BoLoc cd={cd} />
            <ThaoTac cd={cd} sua={() => setSua(true)} />
          </The>
          <SoGui cd={cd} />
          <NhatKy cd={cd} />
        </>
      )}
    </>
  );
}

function Trang({ id }: { id: string }) {
  const q = useQuery({
    queryKey: ['zns', 'cd', id],
    queryFn: () => lay(api.GET('/v1/zns/campaigns/{id}', { params: { path: { id } } })),
    // Đang gửi thì số liệu đổi theo vòng gửi.
    refetchInterval: (x) =>
      x.state.data?.trang_thai === 'da_duyet' || x.state.data?.trang_thai === 'dang_gui'
        ? 30_000
        : false,
  });
  return <Tai q={q}>{(cd) => <NoiDung cd={cd} />}</Tai>;
}

export function ChiTietZns({ id }: { id: string }) {
  const coQuyen = useQuyen();
  if (!coQuyen('ZNS_CD') && !coQuyen('ZNS_DUYET')) {
    return <KhongCoQuyen viec="xem chiến dịch ZNS" />;
  }
  return <Trang id={id} />;
}
