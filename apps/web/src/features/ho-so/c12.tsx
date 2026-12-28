'use client';

/** Nhập thông báo C12-TS (PDF) của cơ quan BHXH: đọc trên trình duyệt, xem trước rồi ghi. */
import { doc_c12, dong_chu, type SoLieuC12 } from '@dnl/domain';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { ChonKhach } from '../../components/chon';
import { Form, LoiHop, NutHop, O, OChon, ThongBaoTot } from '../../components/ui';
import { api, khop, lay } from '../../lib/api';
import { docPdf } from '../../lib/doc-pdf';
import { ngay, tien } from '../../lib/dinh-dang';
import { useGhi, useQuyen } from '../../lib/hooks';
import type { S } from '../../lib/kieu';
import { taiTep } from '../../lib/tai-len';
import { coQuanC12, soLieuC12 } from './nhap-lieu';
import { KY_THANG } from './quy-tac';
import { FormThongBaoNop } from './thong-bao-nop';

const TOI_DA = 30;

interface Muc {
  khoa: number;
  file: File;
  so: SoLieuC12;
  khach: string;
  ky: string;
  kpcd: boolean | null;
  ghi: boolean | null;
}

export function NutNhapC12() {
  return (
    <NutHop nut="Nhập thông báo C12" ten="Nhập thông báo C12">
      {(dong) => <HopC12 xong={dong} />}
    </NutHop>
  );
}

/** Lưu PDF vào đúng dòng vừa ghi; đã có file cùng tên và cỡ thì thôi. */
async function luuPdf(id: string, file: File, khoa: string) {
  const co = await lay(
    api.GET('/v1/files', { params: { query: { loai: 'no_bao_hiem', doi_tuong_id: id } } }),
  );
  if (co.rows.some((f) => f.ten_file === file.name && f.kich_thuoc === file.size)) return;
  const tep = await taiTep({ loai: 'no_bao_hiem', doiTuongId: id, file, khoa });
  const dong = await lay(api.GET('/v1/insurance-debts/{id}', { params: { path: { id } } }));
  await lay(
    api.PATCH('/v1/insurance-debts/{id}', {
      params: { path: { id }, header: { 'If-Match': khop(dong.version) } },
      body: { file_thong_bao: [...(dong.file_thong_bao ?? []), tep.tham_chieu].slice(-10) },
    }),
  );
}

function HopC12({ xong }: { xong: () => void }) {
  const quyen = useQuyen();
  const [muc, setMuc] = useState<Muc[]>([]);
  const [hong, setHong] = useState<string[]>([]);
  const [dangDoc, setDangDoc] = useState(false);
  const [kq, setKq] = useState<(S['NoticeImportResult'] & { loiFile: string[] }) | null>(null);
  const [thongBao, setThongBao] = useState(false);

  const doc = async (files: File[]) => {
    setDangDoc(true);
    const duoc: Muc[] = [];
    const loi: string[] = [];
    for (const [i, file] of files.slice(0, TOI_DA).entries()) {
      try {
        const so = doc_c12(dong_chu(await docPdf(file)));
        if (so) duoc.push({ khoa: i, file, so, khach: '', ky: so.ky, kpcd: null, ghi: null });
        else loi.push(`${file.name}: không phải thông báo C12-TS, hoặc là PDF ảnh quét.`);
      } catch {
        loi.push(`${file.name}: không mở được file PDF.`);
      }
    }
    if (files.length > TOI_DA) loi.push(`Mỗi lần tối đa ${TOI_DA} file.`);
    setMuc(duoc);
    setHong(loi);
    setDangDoc(false);
  };

  const items = muc.map((m) => ({
    ...soLieuC12(m.so, KY_THANG.test(m.ky) ? m.ky : ''),
    ...(m.khach ? { khach_hang_id: m.khach } : {}),
  }));
  const xem = useQuery({
    queryKey: ['insurance-debts', 'preview', items],
    enabled: muc.length > 0 && !kq,
    placeholderData: keepPreviousData,
    queryFn: () => lay(api.POST('/v1/insurance-debts:preview-notices', { body: { items } })),
  });
  const day = muc.map((m, i) => {
    const x = xem.data?.items[i];
    const khachId = m.khach || x?.khach_hang_id || '';
    const moiHon = !!x?.hien_tai?.ngay_thong_bao && x.hien_tai.ngay_thong_bao > m.so.ngay_tb;
    const ghi = m.ghi ?? (!!khachId && KY_THANG.test(m.ky) && !x?.co_ky_sau && !moiHon);
    return { m, x, khachId, ghi, kpcd: m.kpcd ?? x?.kpcd ?? false };
  });
  const chon = day.filter((d) => d.ghi);
  const thieu = chon.filter((d) => !d.khachId || !KY_THANG.test(d.m.ky));

  const nhap = useGhi(async (_: void, khoa) => {
    const r = await lay(
      api.POST('/v1/insurance-debts:import-notices', {
        params: { header: { 'Idempotency-Key': khoa } },
        body: {
          items: chon.map(({ m, x, khachId, kpcd }) => ({
            ...soLieuC12(m.so, m.ky),
            ky: m.ky,
            khach_hang_id: khachId,
            ...(x?.kpcd_tien ? { kpcd } : {}),
            han_doi_chieu: m.so.han_doi_chieu,
            ket_qua: m.so.ket_qua.slice(0, 6).map((t) => t.slice(0, 300)),
            cq: coQuanC12(m.so),
          })),
        },
      }),
    );
    // Số liệu đã ghi: file lỗi chỉ báo, không làm hỏng cả lượt.
    const loiFile: string[] = [];
    for (const [i, { m }] of chon.entries()) {
      try {
        await luuPdf(r.items[i]!.id, m.file, `${khoa}-f${i}`);
      } catch (e) {
        loiFile.push(`${m.file.name}: ${e instanceof Error ? e.message : 'lỗi tải file'}`);
      }
    }
    return { ...r, loiFile };
  }, setKq);

  if (thongBao && kq) return <FormThongBaoNop baoHiem={kq.khoan_no_ids} xong={xong} />;
  if (kq)
    return (
      <div>
        <ThongBaoTot>
          Đã ghi {kq.so_dong} thông báo, lập {kq.so_kpcd} khoản kinh phí công đoàn, chuyển{' '}
          {kq.so_chuyen} dòng kỳ trước.
        </ThongBaoTot>
        {kq.loiFile.length ? (
          <div role="alert" className="bao canh">
            <p>Số liệu đã ghi nhưng chưa lưu được file:</p>
            <ul>
              {kq.loiFile.map((l) => (
                <li key={l}>{l}</li>
              ))}
            </ul>
          </div>
        ) : null}
        <div className="nhom-nut">
          {quyen('CV_SUA') && kq.khoan_no_ids.length ? (
            <button type="button" className="chinh" onClick={() => setThongBao(true)}>
              Thông báo nộp cho khách
            </button>
          ) : null}
          <button type="button" onClick={xong}>
            Đóng
          </button>
        </div>
      </div>
    );

  const sua = (khoa: number, v: Partial<Muc>) =>
    setMuc((ds) => ds.map((m) => (m.khoa === khoa ? { ...m, ...v } : m)));
  return (
    <div>
      <p className="mo">
        Chọn file PDF mẫu C12-TS (tối đa {TOI_DA}). Số liệu đọc trên máy này; kiểm tra lại trước khi
        ghi. File PDF được lưu kèm dòng nợ.
      </p>
      <label className="o">
        <span>File thông báo C12 (PDF)</span>
        <input
          type="file"
          accept=".pdf,application/pdf"
          multiple
          disabled={dangDoc}
          onChange={(e) => {
            const fs = [...(e.target.files ?? [])];
            e.target.value = '';
            void doc(fs);
          }}
        />
      </label>
      {dangDoc ? <p role="status">Đang đọc…</p> : null}
      {hong.map((h) => (
        <p key={h} role="alert" className="bao loi">
          {h}
        </p>
      ))}
      <LoiHop loi={xem.error} />
      {muc.length ? (
        <Form
          nut={`Ghi vào Nợ BHXH (${chon.length})`}
          dangGui={nhap.isPending}
          voHieu={!chon.length || thieu.length > 0 || xem.isFetching}
          loi={nhap.error}
          onGui={() => nhap.mutate()}
        >
          {day.map(({ m, x, khachId, ghi, kpcd }) => (
            <fieldset key={m.khoa} className="o rong">
              <legend>{m.file.name}</legend>
              <p className="mo">
                {[m.so.ten_dv, m.so.ma_don_vi, m.so.ngay_tb && `ngày ${ngay(m.so.ngay_tb)}`]
                  .filter(Boolean)
                  .join(' · ')}
              </p>
              {[...m.so.canh_bao, ...(x?.canh_bao ?? [])].map((c) => (
                <p key={c} className="bao canh">
                  {c}
                </p>
              ))}
              {x ? (
                <p>
                  Phải nộp {tien(x.so.so_phai_nop)}, đã nộp {tien(x.so.so_da_nop)}, còn nợ{' '}
                  <strong>{tien(x.so.con_no)}</strong>
                  {x.so.so_thua ? `, nộp thừa ${tien(x.so.so_thua)}` : ''}
                  {x.han_nop ? `. Hạn nộp ${ngay(x.han_nop)}` : ''}
                  {x.hien_tai ? '. Kỳ này đã có: ghi sẽ cập nhật dòng cũ' : ''}
                  {x.so_dong_chuyen ? `. Chuyển ${x.so_dong_chuyen} dòng kỳ trước` : ''}.
                </p>
              ) : null}
              <div className="luoi-o">
                <ChonKhach
                  ten={`Khách của ${m.file.name}`}
                  giaTri={khachId}
                  nhanHienTai={
                    x?.khach_hang_id === khachId && x?.khach_hang_code
                      ? `${x.khach_hang_code} · ${x.ten_khach_hang}`
                      : undefined
                  }
                  doi={(id) => sua(m.khoa, { khach: id })}
                />
                {!khachId && x?.goi_y.length ? (
                  <OChon
                    ten="Khách gần đúng tên"
                    trong="Chọn"
                    luaChon={x.goi_y.map((g) => ({ ma: g.id, nhan: `${g.code} · ${g.ten}` }))}
                    value=""
                    onChange={(e) => sua(m.khoa, { khach: e.target.value })}
                  />
                ) : null}
                <O
                  ten="Kỳ"
                  type="month"
                  value={m.ky}
                  onChange={(e) => sua(m.khoa, { ky: e.target.value })}
                />
              </div>
              {x?.kpcd_tien ? (
                <label>
                  <input
                    type="checkbox"
                    checked={kpcd}
                    onChange={(e) => sua(m.khoa, { kpcd: e.target.checked })}
                  />{' '}
                  Lập kinh phí công đoàn {tien(x.kpcd_tien)}
                </label>
              ) : null}
              <label>
                <input
                  type="checkbox"
                  checked={ghi}
                  onChange={(e) => sua(m.khoa, { ghi: e.target.checked })}
                />{' '}
                Ghi {m.file.name}
              </label>
            </fieldset>
          ))}
          {thieu.length ? (
            <p className="rong" role="alert">
              Dòng được tích cần có khách và kỳ.
            </p>
          ) : null}
        </Form>
      ) : null}
    </div>
  );
}

/** Hạn nộp mặc định và tỷ lệ kinh phí công đoàn (`CAIDAT`). */
export function NutCaiDatBh() {
  return (
    <NutHop nut="Cài đặt BHXH" ten="Cài đặt nợ BHXH, KPCĐ">
      {(dong) => <HopCaiDat xong={dong} />}
    </NutHop>
  );
}

function HopCaiDat({ xong }: { xong: () => void }) {
  const q = useQuery({
    queryKey: ['settings', 'insurance-debts'],
    queryFn: () => lay(api.GET('/v1/settings/insurance-debts')),
  });
  if (!q.data) return q.error ? <LoiHop loi={q.error} /> : <p role="status">Đang tải…</p>;
  return <FormCaiDat d={q.data} xong={xong} />;
}

function FormCaiDat({ d, xong }: { d: S['InsuranceDebtSettings']; xong: () => void }) {
  const [han, setHan] = useState(String(d.han_nop));
  const [tyLe, setTyLe] = useState(String(d.ty_le_kpcd));
  const so = Number(tyLe.replace(',', '.'));
  const m = useGhi(
    () =>
      lay(
        api.PATCH('/v1/settings/insurance-debts', {
          body: { han_nop: han === '20' ? 20 : 30, ty_le_kpcd: so },
        }),
      ),
    xong,
  );
  return (
    <Form
      nut="Lưu cài đặt"
      dangGui={m.isPending}
      voHieu={!(so > 0 && so <= 10)}
      loi={m.error}
      onGui={() => m.mutate()}
    >
      <OChon
        ten="Hạn nộp BHXH mặc định"
        luaChon={[
          { ma: '20', nhan: 'Ngày 20 tháng sau' },
          { ma: '30', nhan: 'Ngày cuối tháng sau' },
        ]}
        value={han}
        onChange={(e) => setHan(e.target.value)}
      />
      <O
        ten="Tỷ lệ kinh phí công đoàn (%)"
        inputMode="decimal"
        value={tyLe}
        onChange={(e) => setTyLe(e.target.value)}
      />
    </Form>
  );
}
