'use client';

/**
 * Soạn hoặc sửa chiến dịch. Bắt buộc "Xem trước" đúng nội dung đang có rồi mới lưu được, để luôn thấy ai nhận
 * và tốn bao nhiêu.
 */
import { useState } from 'react';
import { ChonNhanVien } from '../../components/chon';
import {
  Form,
  LoiHop,
  Nhom,
  O,
  OChon,
  OVan,
  SoChinh,
  Tai,
  The,
  XungDotPhienBan,
} from '../../components/ui';
import { api, khop, lay } from '../../lib/api';
import { luaChon } from '../../lib/dinh-dang';
import { useGhi, useNhanVien } from '../../lib/hooks';
import type { S } from '../../lib/kieu';
import { thayDoi } from '../../lib/thay-doi';
import { useHanMucZns, useMauZns } from './chung';
import {
  chuDuHanMuc,
  dong,
  duHanMuc,
  goiYThamSo,
  moTaBoLoc,
  nhanMau,
  thamSoMau,
  thanCd,
  tuChienDich,
  type Lich,
  type NhapCd,
} from './quy-tac';

export function KetQuaXemTruoc({
  p,
  boLoc,
  lich,
  moiNgay,
}: {
  p: S['ZnsCampaignPreview'];
  boLoc: S['ZnsFilter'];
  lich: Lich;
  moiNgay: number;
}) {
  const nv = useNhanVien();
  const hanMuc = useHanMucZns();
  const t = p.thong_ke;
  return (
    <The ten="Xem trước">
      <SoChinh
        ds={[
          { ten: 'Nhận ZNS có phí', gia_tri: t.zns },
          { ten: 'Nhận tin OA miễn phí', gia_tri: t.oa },
          {
            ten: 'Chi phí ước tính',
            gia_tri: `${t.zns} × ${dong(p.don_gia)} = ${dong(p.chi_phi)}`,
          },
          {
            ten: 'Ngân sách còn',
            gia_tri: dong(p.con_ngan_sach),
            mau: p.du_ngan_sach ? undefined : 'xau',
          },
          {
            ten: 'Hạn mức Zalo hôm nay',
            gia_tri: chuDuHanMuc(hanMuc, t.zns, lich, moiNgay),
            mau: duHanMuc(hanMuc, t.zns, lich, moiNgay) === false ? 'xau' : undefined,
          },
        ]}
      />
      {p.du_ngan_sach ? null : (
        <p className="bao loi" role="note">
          Không đủ ngân sách: chiến dịch này sẽ không duyệt được.
        </p>
      )}
      <p>
        Khớp bộ lọc {t.khop} khách; không có số điện thoại {t.khong_sdt}, bị loại {t.loai_tru}.
      </p>
      <p>Ai nhận:</p>
      <ul>
        {moTaBoLoc(boLoc, (id) => nv.find((u) => u.id === id)?.ho_ten ?? 'một nhân viên').map(
          (d) => (
            <li key={d}>{d}</li>
          ),
        )}
      </ul>
      {p.thieu.length ? (
        <p className="bao loi" role="note">
          Còn tham số chưa có giá trị: {p.thieu.join(', ')}.
        </p>
      ) : null}
      {t.zns + t.oa ? (
        <>
          <p>
            Ví dụ với khách <b>{p.xem_truoc.khach}</b> (mẫu {p.ten_mau ?? 'không tên'}):
          </p>
          <ul>
            {Object.entries(p.xem_truoc.data).map(([k, v]) => (
              <li key={k}>
                {k}: {v || '(trống)'}
              </li>
            ))}
          </ul>
          {boLoc.oa_mien_phi ? <p>Tin OA miễn phí: {p.xem_truoc.oa}</p> : null}
        </>
      ) : (
        <p className="bao canh" role="note">
          Không có người nhận nào.
        </p>
      )}
    </The>
  );
}

const LA_CHIA_DOT: Lich = 'chia_dot';

function FormMau({
  cd,
  mau,
  xong,
  huy,
}: {
  cd?: S['ZnsCampaign'];
  mau: S['ZnsTemplate'][];
  xong: (kq: S['ZnsCampaign']) => void;
  huy?: () => void;
}) {
  const [goc] = useState(() => tuChienDich(cd));
  const [v, setV] = useState<NhapCd>(goc);
  const [version, setVersion] = useState(cd?.version ?? 0);
  const dat = (p: Partial<NhapCd>) => setV((x) => ({ ...x, ...p }));
  const than = thanCd(v);
  // Tên không ảnh hưởng người nhận và chi phí: đổi tên không phải xem trước lại.
  const khoa = than ? JSON.stringify({ ...than, ten: '' }) : '';

  const xem = useGhi(async (body: S['ZnsCampaignPreviewRequest']) => ({
    khoa: JSON.stringify({ ...body, ten: '' }),
    boLoc: body.bo_loc ?? {},
    lich: (body.lich ?? 'ngay') as Lich,
    moiNgay: body.moi_ngay ?? 0,
    p: await lay(api.POST('/v1/zns/campaigns:preview', { body })),
  }));
  const luu = useGhi((body: S['ZnsCampaignCreate'], idem) => {
    if (!cd) {
      return lay(
        api.POST('/v1/zns/campaigns', {
          params: { header: { 'Idempotency-Key': idem } },
          body,
        }),
      );
    }
    return lay(
      api.PATCH('/v1/zns/campaigns/{id}', {
        params: { path: { id: cd.id }, header: { 'If-Match': khop(version) } },
        body: thayDoi(body, thanCd(goc) ?? ({} as S['ZnsCampaignCreate'])),
      }),
    );
  }, xong);

  const daXem = !!xem.data && xem.data.khoa === khoa;
  const thieu = daXem ? xem.data.p.thieu.length > 0 : false;
  const chon = mau.find((m) => m.template_id === v.template_id);
  const doiTt = (ma: string, co: boolean) =>
    dat({ trang_thai: co ? [...v.trang_thai, ma] : v.trang_thai.filter((x) => x !== ma) });
  const hop = (k: 'ke_toan' | 'co_mst' | 'bo_no_qua_han' | 'oa_mien_phi', chu: string) => (
    <label className="rong">
      <input type="checkbox" checked={v[k]} onChange={(e) => dat({ [k]: e.target.checked })} />{' '}
      {chu}
    </label>
  );

  return (
    <>
      <The>
        {cd ? (
          <XungDotPhienBan
            loi={luu.error}
            moi={cd.version}
            dangDung={version}
            dung={() => {
              setVersion(cd.version);
              luu.reset();
            }}
          />
        ) : null}
        <Form
          nut={cd ? 'Lưu chiến dịch' : 'Lưu nháp'}
          dangGui={luu.isPending}
          voHieu={!than || !than.ten || !daXem || thieu}
          loi={luu.error}
          onGui={() => than && luu.mutate(than)}
          phu={
            <>
              <button
                type="button"
                disabled={!than || xem.isPending}
                onClick={() => than && xem.mutate(than)}
              >
                {xem.isPending ? 'Đang tính…' : 'Xem trước người nhận và chi phí'}
              </button>
              {huy ? (
                <button type="button" onClick={huy}>
                  Thôi
                </button>
              ) : null}
              {daXem ? null : <span className="mo">Xem trước rồi mới lưu được.</span>}
            </>
          }
        >
          <Nhom ten="Chiến dịch">
            <O
              ten="Tên chiến dịch"
              required
              maxLength={150}
              value={v.ten}
              onChange={(e) => dat({ ten: e.target.value })}
            />
            <OChon
              ten="Mẫu ZNS"
              required
              trong="— Chọn mẫu —"
              luaChon={mau.map((m) => ({ ma: m.template_id, nhan: nhanMau(m) }))}
              value={v.template_id}
              onChange={(e) => dat({ template_id: e.target.value, tham_so: {} })}
            />
            {thamSoMau(chon).map((p) => (
              <O
                key={p}
                ten={`Tham số ${p}`}
                maxLength={200}
                goiY={goiYThamSo(chon?.ghep_truong[p])}
                value={v.tham_so[p] ?? ''}
                onChange={(e) => dat({ tham_so: { ...v.tham_so, [p]: e.target.value } })}
              />
            ))}
          </Nhom>
          <fieldset className="nhom-o rong">
            <legend>Ai nhận: trạng thái khách</legend>
            {luaChon('TT_KH').map((l) => (
              <label key={l.ma}>
                <input
                  type="checkbox"
                  checked={v.trang_thai.includes(l.ma)}
                  onChange={(e) => doiTt(l.ma, e.target.checked)}
                />{' '}
                {l.nhan}{' '}
              </label>
            ))}
            {v.trang_thai.length ? null : (
              <p className="bao canh" role="note">
                Không chọn trạng thái nào: gửi cho khách ở mọi trạng thái.
              </p>
            )}
          </fieldset>
          <Nhom ten="Lọc thêm">
            <OChon
              ten="Loại khách"
              trong="Mọi loại"
              luaChon={luaChon('LOAI_KH')}
              value={v.loai_kh}
              onChange={(e) => dat({ loai_kh: e.target.value })}
            />
            <ChonNhanVien
              ten="Nhân viên phụ trách"
              trong="Mọi nhân viên"
              giaTri={v.nv_id}
              doi={(nv_id) => dat({ nv_id })}
            />
            <O
              ten="Bỏ khách đã nhận tin chiến dịch trong (ngày)"
              inputMode="numeric"
              goiY="0 là không bỏ."
              value={v.khong_nhan_ngay}
              onChange={(e) => dat({ khong_nhan_ngay: e.target.value })}
            />
            {hop('ke_toan', 'Chỉ khách có dịch vụ kế toán')}
            {hop('co_mst', 'Chỉ khách có mã số thuế')}
            {hop('bo_no_qua_han', 'Bỏ khách còn nợ quá hạn')}
            {hop('oa_mien_phi', 'Khách còn mở cửa sổ OA nhận tin OA miễn phí thay ZNS')}
          </Nhom>
          {v.oa_mien_phi ? (
            <OVan
              ten="Nội dung tin OA miễn phí"
              required
              maxLength={1500}
              goiY="Biến: {TenKH}"
              value={v.noi_dung_oa}
              onChange={(e) => dat({ noi_dung_oa: e.target.value })}
            />
          ) : null}
          <Nhom ten="Lịch gửi">
            <OChon
              ten="Cách gửi"
              luaChon={luaChon('LICH_ZNS')}
              value={v.lich}
              onChange={(e) => dat({ lich: e.target.value as Lich })}
            />
            {v.lich === 'ngay' ? null : (
              <O
                ten={v.lich === 'hen' ? 'Giờ hẹn gửi' : 'Bắt đầu từ (bỏ trống là ngay)'}
                type="datetime-local"
                required={v.lich === 'hen'}
                value={v.hen_luc}
                onChange={(e) => dat({ hen_luc: e.target.value })}
              />
            )}
            {v.lich === LA_CHIA_DOT ? (
              <O
                ten="Số tin mỗi ngày"
                required
                inputMode="numeric"
                value={v.moi_ngay}
                onChange={(e) => dat({ moi_ngay: e.target.value })}
              />
            ) : null}
          </Nhom>
        </Form>
        <LoiHop loi={xem.error} />
      </The>
      {daXem ? (
        <KetQuaXemTruoc
          p={xem.data.p}
          boLoc={xem.data.boLoc}
          lich={xem.data.lich}
          moiNgay={xem.data.moiNgay}
        />
      ) : null}
    </>
  );
}

export function FormChienDich(p: {
  cd?: S['ZnsCampaign'];
  xong: (kq: S['ZnsCampaign']) => void;
  huy?: () => void;
}) {
  const q = useMauZns();
  return (
    <Tai q={q}>
      {(d) =>
        d.data.length ? (
          <FormMau {...p} mau={d.data} />
        ) : (
          <p className="bao canh" role="note">
            Chưa có mẫu ZNS nào. Người có quyền cài đặt đồng bộ hoặc thêm mẫu ở Cài đặt › ZNS.
          </p>
        )
      }
    </Tai>
  );
}
