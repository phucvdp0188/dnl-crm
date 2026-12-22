'use client';

/** Cài đặt mẫu việc: mẫu là nguồn hạn duy nhất, lịch nghĩa vụ đã gắn chỉ để cảnh báo khi lệch. */
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import {
  Bang,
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
import { homNay, luaChon, nhan } from '../../lib/dinh-dang';
import { useDichVu, useGhi, useQuyen } from '../../lib/hooks';
import type { S } from '../../lib/kieu';
import { thayDoi } from '../../lib/thay-doi';
import { OEmailMau } from '../email-khach/o-mau';
import { ChonNhieu, ChonNhieuKhach, OTick, TabViecDinhKy } from './chung';
import { bodyMau, moTaHan, ngayThang, tuMau, type FormMauViec } from './quy-tac';

type Mau = S['TaskTemplate'];

function FormMau({ m: mau, xong }: { m?: Mau; xong: () => void }) {
  const [goc] = useState(() => tuMau(mau));
  const [version, setVersion] = useState(mau?.version ?? 0);
  const [v, setV] = useState(goc);
  const dat =
    <K extends keyof FormMauViec>(k: K) =>
    (e: { target: { value: string } }) =>
      setV((x) => ({ ...x, [k]: e.target.value }));
  const datGia =
    <K extends keyof FormMauViec>(k: K) =>
    (gia: FormMauViec[K]) =>
      setV((x) => ({ ...x, [k]: gia }));
  const dichVu = useDichVu();
  const lich = useQuery({
    queryKey: ['compliance-calendar', Number(homNay().slice(0, 4))],
    queryFn: () =>
      lay(
        api.GET('/v1/compliance-calendar', {
          params: { query: { nam: Number(homNay().slice(0, 4)) } },
        }),
      ),
  });
  const dongLich = (lich.data?.rows ?? []).map((r) => ({
    ma: r.id,
    nhan: `${r.code} · ${r.ten_viec}`,
  }));
  // Dòng đang gắn có thể không áp dụng năm nay: vẫn phải giữ được.
  if (v.lich_nghia_vu_id && !dongLich.some((l) => l.ma === v.lich_nghia_vu_id)) {
    dongLich.unshift({ ma: v.lich_nghia_vu_id, nhan: mau?.ten_lich_nghia_vu ?? 'Dòng đang gắn' });
  }
  const ghi = useGhi((body: S['TaskTemplateUpdate'], khoa) => {
    if (mau) {
      return lay(
        api.PATCH('/v1/task-templates/{id}', {
          params: { path: { id: mau.id }, header: { 'If-Match': khop(version) } },
          body,
        }),
      );
    }
    return lay(
      api.POST('/v1/task-templates', {
        params: { header: { 'Idempotency-Key': khoa } },
        body: body as S['TaskTemplateCreate'],
      }),
    );
  }, xong);
  const suVu = v.chu_ky === 'su_vu';
  return (
    <Form
      nut="Lưu mẫu việc"
      dangGui={ghi.isPending}
      loi={ghi.error}
      phu={
        mau ? (
          <XungDotPhienBan
            loi={ghi.error}
            moi={mau.version}
            dangDung={version}
            dung={() => {
              setVersion(mau.version);
              ghi.reset();
            }}
          />
        ) : null
      }
      onGui={() => {
        const body = mau ? thayDoi(bodyMau(v), bodyMau(goc)) : bodyMau(v);
        if (!Object.keys(body).length) return xong();
        ghi.mutate(body);
      }}
    >
      <O ten="Tên việc" required maxLength={300} value={v.ten_viec} onChange={dat('ten_viec')} />
      <OChon
        ten="Chu kỳ"
        luaChon={luaChon('CHU_KY_CV')}
        value={v.chu_ky}
        onChange={dat('chu_ky')}
      />
      {v.chu_ky === 'nam' ? (
        <O
          ten="Tháng sinh việc"
          type="number"
          min={1}
          max={12}
          value={v.thang_sinh}
          onChange={dat('thang_sinh')}
        />
      ) : null}
      {suVu ? null : (
        <O
          ten="Ngày sinh việc"
          type="number"
          min={1}
          max={31}
          value={v.ngay_sinh}
          onChange={dat('ngay_sinh')}
          goiY="Ngày trong tháng bắt đầu sinh việc; để trống là ngày 1."
        />
      )}
      <O
        ten={suVu ? 'Số ngày xử lý' : 'Ngày hạn'}
        type="number"
        min={suVu ? 0 : 1}
        max={suVu ? 365 : 31}
        value={v.han_ngay}
        onChange={dat('han_ngay')}
      />
      {suVu ? null : (
        <O
          ten="Hạn cộng thêm tháng"
          type="number"
          min={0}
          max={6}
          value={v.han_cong_thang}
          onChange={dat('han_cong_thang')}
        />
      )}
      <OChon
        ten="Kỳ kê khai của khách"
        trong="Mọi kỳ"
        luaChon={luaChon('KY_KE_KHAI')}
        value={v.ap_dung_ky_ke_khai}
        onChange={dat('ap_dung_ky_ke_khai')}
      />
      <OChon
        ten="Ưu tiên"
        trong="—"
        luaChon={luaChon('UU_TIEN')}
        value={v.uu_tien}
        onChange={dat('uu_tien')}
      />
      <O ten="Danh mục" maxLength={100} value={v.danh_muc} onChange={dat('danh_muc')} />
      <O
        ten="Loại báo cáo kèm theo"
        maxLength={200}
        value={v.loai_bc}
        onChange={dat('loai_bc')}
        goiY="Có giá trị thì sinh kèm phiếu báo cáo nháp."
      />
      <OChon
        ten="Dòng lịch nghĩa vụ"
        trong="— Không gắn —"
        luaChon={dongLich}
        value={v.lich_nghia_vu_id}
        onChange={dat('lich_nghia_vu_id')}
        goiY="Chỉ để cảnh báo khi hạn của mẫu lệch lịch."
      />
      <OTick
        ten="Chỉ khách có lao động"
        chon={v.ap_dung_lao_dong}
        doi={datGia('ap_dung_lao_dong')}
      />
      {v.chu_ky === 'thang' ? (
        <OTick
          ten="Sinh kèm hồ sơ chứng từ (chỉ một mẫu giữ cờ này)"
          chon={v.sinh_ho_so_chung_tu}
          doi={datGia('sinh_ho_so_chung_tu')}
        />
      ) : null}
      <OTick ten="Đang dùng" chon={v.kich_hoat} doi={datGia('kich_hoat')} />
      <ChonNhieu
        ten="Dịch vụ áp dụng"
        luaChon={dichVu.map((s) => ({ ma: s.ma_dv, nhan: `${s.ma_dv} · ${s.ten_dv}` }))}
        chon={v.ap_dung_dich_vu}
        doi={datGia('ap_dung_dich_vu')}
        goiY="Không chọn gì là mọi khách."
      />
      <ChonNhieu
        ten="Lĩnh vực áp dụng"
        luaChon={luaChon('LINH_VUC')}
        chon={v.ap_dung_linh_vuc}
        doi={datGia('ap_dung_linh_vuc')}
        goiY="Không chọn gì là mọi lĩnh vực."
      />
      <ChonNhieuKhach
        ten="Chỉ các khách"
        chon={v.chi_khach}
        doi={datGia('chi_khach')}
        goiY="Để trống là mọi khách đủ điều kiện."
      />
      <OVan
        ten="Đầu mục kiểm tra (mỗi dòng một mục)"
        value={v.checklist}
        onChange={dat('checklist')}
      />
      <OEmailMau v={v} doi={(x) => setV((cu) => ({ ...cu, ...x }))} />
    </Form>
  );
}

function ThaoTac({ m: mau }: { m: Mau }) {
  const batTat = useGhi(() =>
    lay(
      api.PATCH('/v1/task-templates/{id}', {
        params: { path: { id: mau.id }, header: { 'If-Match': khop(mau.version) } },
        body: { kich_hoat: !mau.kich_hoat },
      }),
    ),
  );
  return (
    <div className="nhom-nut">
      <NutHop nut="Sửa" ten={`Sửa mẫu ${mau.code}`}>
        {(dong) => <FormMau m={mau} xong={dong} />}
      </NutHop>
      <button type="button" disabled={batTat.isPending} onClick={() => batTat.mutate()}>
        {mau.kich_hoat ? 'Tắt' : 'Bật'}
      </button>
      <LoiHop loi={batTat.error} />
    </div>
  );
}

const apDung = (m: Mau) =>
  [
    m.ap_dung_dich_vu.length ? `Dịch vụ ${m.ap_dung_dich_vu.join(', ')}` : '',
    m.ap_dung_ky_ke_khai ? `Kê khai ${nhan('KY_KE_KHAI', m.ap_dung_ky_ke_khai).toLowerCase()}` : '',
    m.ap_dung_linh_vuc.map((x) => nhan('LINH_VUC', x)).join(', '),
    m.ap_dung_lao_dong ? 'Có lao động' : '',
    m.so_chi_khach ? `Chỉ ${m.so_chi_khach} khách chọn tay` : '',
  ]
    .filter(Boolean)
    .join(' · ') || 'Mọi khách đang hợp tác';

export function DanhSachMauViec() {
  const suaDuoc = useQuyen()('CAIDAT');
  const q = useQuery({
    queryKey: ['task-templates'],
    queryFn: () => lay(api.GET('/v1/task-templates')),
  });
  return (
    <>
      <TieuDe ten="Mẫu việc" phu="Hạn của việc được sinh lấy từ mẫu. Không xóa mẫu, chỉ tắt.">
        {suaDuoc ? (
          <NutHop nut="Thêm mẫu việc" chinh>
            {(dong) => <FormMau xong={dong} />}
          </NutHop>
        ) : null}
      </TieuDe>
      <TabViecDinhKy />
      <Tai q={q}>
        {(d) => (
          <The>
            <Bang
              moTa="Mẫu việc"
              rows={d.rows}
              rong="Chưa có mẫu việc."
              cot={[
                {
                  ten: 'Mẫu',
                  o: (m) => (
                    <>
                      <b>{m.ten_viec}</b>
                      <div className="mo">
                        {[
                          m.code,
                          m.loai_bc ? `Báo cáo: ${m.loai_bc}` : '',
                          m.sinh_ho_so_chung_tu ? 'Sinh hồ sơ chứng từ' : '',
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </div>
                    </>
                  ),
                },
                {
                  ten: 'Chu kỳ và hạn',
                  o: (m) => (
                    <>
                      {nhan('CHU_KY_CV', m.chu_ky)} · {moTaHan(m)}
                      {m.canh_bao_lech_han ? (
                        <div>
                          <Nhan mau="canh">
                            Lệch lịch: mẫu {ngayThang(m.canh_bao_lech_han.han_viec)}, lịch{' '}
                            {m.canh_bao_lech_han.han_lich.map(ngayThang).join(', ')}
                          </Nhan>
                        </div>
                      ) : null}
                      {m.ten_lich_nghia_vu ? (
                        <div className="mo">Lịch: {m.ten_lich_nghia_vu}</div>
                      ) : null}
                    </>
                  ),
                },
                { ten: 'Áp dụng cho', o: apDung },
                {
                  ten: 'Trạng thái',
                  o: (m) => (
                    <Nhan mau={m.kich_hoat ? 'tot' : 'thuong'}>
                      {m.kich_hoat ? 'Đang dùng' : 'Đã tắt'}
                    </Nhan>
                  ),
                },
                ...(suaDuoc ? [{ ten: 'Thao tác', o: (m: Mau) => <ThaoTac m={m} /> }] : []),
              ]}
            />
          </The>
        )}
      </Tai>
    </>
  );
}
