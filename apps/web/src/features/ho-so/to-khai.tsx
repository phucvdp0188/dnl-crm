'use client';

/** Đọc tờ khai XML → Nợ thuế. File đọc ngay trên trình duyệt; máy chủ chỉ nhận số đã tách. */
import { canh_bao_lech_ky, doc_to_khai, QUY_TAC_TO_KHAI, type ToKhai } from '@dnl/domain';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { ChonKhach } from '../../components/chon';
import { Bang, Form, LoiHop, NutHop, O, OChon, ThongBaoTot } from '../../components/ui';
import { api, lay } from '../../lib/api';
import { tien } from '../../lib/dinh-dang';
import { useGhi, useQuyen } from '../../lib/hooks';
import type { S } from '../../lib/kieu';
import { soTien } from './chung';
import { dsQuyTac, kieuCuaKy } from './nhap-lieu';
import { KY_THUE, LOAI_THUE, nhanTrong } from './quy-tac';
import { FormThongBaoNop } from './thong-bao-nop';

type LoaiThue = (typeof LOAI_THUE)[number]['ma'];
const TOI_DA = 60;

interface Muc {
  khoa: number;
  ten: string;
  tk: ToKhai | null;
  khach: string;
  loai: string;
  ky: string;
  so: string;
  /** `null`: lấy hạn máy chủ tính. */
  han: string | null;
  /** `null`: theo mặc định (khách rõ, MST khớp, có số). */
  ghi: boolean | null;
  chiTieu: string;
  nhoQuyTac: boolean;
}

export interface TuyChonToKhai {
  /** Mở từ phiếu báo cáo: khách cố định, ghi mã phiếu vào ghi chú. */
  khach?: { id: string; ten: string };
  maBaoCao?: string;
  kyPhieu?: string | null;
  /** File đính kèm sẵn của phiếu; không có thì chọn file từ máy. */
  taiFile?: () => Promise<{ ten: string; noiDung: string }[]>;
}

const useQuyTac = () =>
  useQuery({
    queryKey: ['settings', 'tax-xml-rules'],
    queryFn: () => lay(api.GET('/v1/settings/tax-xml-rules')),
  });

export function NutToKhai({ nut, ...p }: TuyChonToKhai & { nut: string }) {
  return (
    <NutHop nut={nut} ten="Đọc tờ khai XML">
      {(dong) => <HopToKhai {...p} xong={dong} />}
    </NutHop>
  );
}

function HopToKhai({ khach, maBaoCao, kyPhieu, taiFile, xong }: TuyChonToKhai & { xong(): void }) {
  const quyen = useQuyen();
  const q = useQuyTac();
  const [muc, setMuc] = useState<Muc[]>([]);
  const [dem, setDem] = useState(0);
  const [loiDoc, setLoiDoc] = useState<string | null>(null);
  const [dangDoc, setDangDoc] = useState(false);
  const [kq, setKq] = useState<S['DeclarationApplyResult'] | null>(null);
  const [thongBao, setThongBao] = useState(false);

  const taoMuc = (khoa: number, ten: string, tk: ToKhai | null): Muc => ({
    khoa,
    ten,
    tk,
    khach: khach?.id ?? '',
    loai: tk?.loai_thue ?? (tk ? '' : 'gtgt'),
    ky: tk?.ky || kyPhieu || '',
    so: tk?.ok ? String(tk.so_phai_nop) : '',
    han: null,
    ghi: null,
    chiTieu: '',
    nhoQuyTac: false,
  });
  const them = (ds: { ten: string; tk: ToKhai | null }[]) => {
    setMuc((cu) => [...cu, ...ds.map((x, i) => taoMuc(dem + i, x.ten, x.tk))].slice(0, TOI_DA));
    setDem(dem + ds.length);
  };
  const doc = async (lay_: () => Promise<{ ten: string; noiDung: string }[]>) => {
    setLoiDoc(null);
    setDangDoc(true);
    try {
      const quy = dsQuyTac(q.data?.rows ?? []);
      const files = await lay_();
      them(files.map((f) => ({ ten: f.ten, tk: doc_to_khai(f.noiDung, quy) })));
    } catch (e) {
      setLoiDoc(e instanceof Error ? e.message : 'Không đọc được file.');
    } finally {
      setDangDoc(false);
    }
  };

  const items = muc.map((m) => ({
    ...(m.khach ? { khach_hang_id: m.khach } : {}),
    mst: (m.tk?.mst ?? '').slice(0, 20),
    kieu_ky: kieuCuaKy(m.ky.trim()),
    ky: m.ky.trim().slice(0, 10),
    tu_ngay: m.ky.trim() === m.tk?.ky ? m.tk.tu_ngay : '',
    den_ngay: m.ky.trim() === m.tk?.ky ? m.tk.den_ngay : '',
    ...(m.loai ? { loai_thue: m.loai as LoaiThue } : {}),
  }));
  const xem = useQuery({
    queryKey: ['tax-debts', 'preview', items],
    enabled: muc.length > 0 && !kq,
    placeholderData: keepPreviousData,
    queryFn: () => lay(api.POST('/v1/tax-debts:preview-declarations', { body: { items } })),
  });

  const day = muc.map((m, i) => {
    const x = xem.data?.items[i];
    const so = soTien(m.so);
    const khachId = m.khach || x?.khach_hang_id || '';
    const ghi = m.ghi ?? (!!khachId && !x?.mst_lech && so.v !== null);
    return { m, x, so, khachId, ghi, han: m.han ?? x?.han_nop ?? '' };
  });
  const chon = day.filter((d) => d.ghi);
  const loi = chon.flatMap(({ m, so, khachId }) => {
    const thieu = [
      khachId ? '' : 'khách',
      m.loai ? '' : 'loại thuế',
      KY_THUE.test(m.ky.trim()) ? '' : 'kỳ đúng dạng',
      so.loi || so.v === null ? 'số phải nộp' : '',
    ].filter(Boolean);
    return thieu.length ? [`${m.ten}: cần ${thieu.join(', ')}.`] : [];
  });

  const ghiNo = useGhi(async (_: void, khoa) => {
    for (const { m } of chon) {
      const ma = m.tk?.ma_to_khai || m.tk?.mau;
      if (m.nhoQuyTac && m.chiTieu && ma && m.loai) {
        await lay(
          api.PUT('/v1/settings/tax-xml-rules', {
            body: { ma, loai_thue: m.loai as LoaiThue, cong_thuc: m.chiTieu },
          }),
        );
      }
    }
    return lay(
      api.POST('/v1/tax-debts:apply-declarations', {
        params: { header: { 'Idempotency-Key': khoa } },
        body: {
          ghi_ca_0: false,
          items: chon.map(({ m, so, khachId, han }) => ({
            khach_hang_id: khachId,
            loai_thue: m.loai as LoaiThue,
            ky: m.ky.trim(),
            so_phai_nop: so.v!,
            han_nop: han || null,
            nguon: m.tk?.ok ? ('xml' as const) : ('tay' as const),
            mau: m.tk?.mau.slice(0, 40) || null,
            ma_bao_cao: maBaoCao ?? null,
          })),
        },
      }),
    );
  }, setKq);

  if (thongBao && kq) return <FormThongBaoNop thue={kq.khoan_no_ids} xong={xong} />;
  if (kq)
    return (
      <div>
        <ThongBaoTot>
          Đã ghi nợ thuế: thêm {kq.them}, cập nhật {kq.sua}
          {kq.bo_qua ? `, bỏ qua ${kq.bo_qua}` : ''}.
        </ThongBaoTot>
        <ul>
          {kq.chi_tiet.map((c) => (
            <li key={c}>{c}</li>
          ))}
        </ul>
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
        Chọn file tờ khai .xml (01/GTGT, 05/KK-TNCN, 05/QTT-TNCN, 03/TNDN…). Nội dung file chỉ đọc
        trên máy này. Kiểm tra lại số trước khi ghi.
      </p>
      <div className="nhom-nut">
        {taiFile ? (
          <button type="button" disabled={dangDoc || !q.data} onClick={() => doc(taiFile)}>
            Đọc file XML đã đính kèm
          </button>
        ) : (
          <label className="o">
            <span>File tờ khai XML</span>
            <input
              type="file"
              accept=".xml,text/xml"
              multiple
              disabled={dangDoc || !q.data}
              onChange={(e) => {
                const fs = [...(e.target.files ?? [])];
                e.target.value = '';
                void doc(() =>
                  Promise.all(fs.map(async (f) => ({ ten: f.name, noiDung: await f.text() }))),
                );
              }}
            />
          </label>
        )}
        <button type="button" onClick={() => them([{ ten: `Nhập tay ${dem + 1}`, tk: null }])}>
          Thêm dòng nhập tay
        </button>
      </div>
      {dangDoc ? <p role="status">Đang đọc…</p> : null}
      {loiDoc ? (
        <p role="alert" className="bao loi">
          {loiDoc}
        </p>
      ) : null}
      <LoiHop loi={q.error ?? xem.error} />
      {muc.length ? (
        <Form
          nut={`Ghi vào Nợ thuế (${chon.length})`}
          dangGui={ghiNo.isPending}
          voHieu={!chon.length || loi.length > 0 || xem.isFetching}
          loi={ghiNo.error}
          onGui={() => ghiNo.mutate()}
        >
          {day.map(({ m, x, khachId, ghi, han }) => (
            <fieldset key={m.khoa} className="o rong">
              <legend>{m.ten}</legend>
              {m.tk ? (
                <p className="mo">
                  {[m.tk.mau, m.tk.thong_tu, m.tk.ten_nnt, m.tk.mst && `MST ${m.tk.mst}`]
                    .filter(Boolean)
                    .join(' · ')}
                  {m.tk.ok ? ` · đọc được: ${m.tk.quy_tac?.ten}` : ''}
                </p>
              ) : null}
              {[
                m.tk?.ly_do,
                ...(m.tk?.canh_bao ?? []),
                ...(x?.canh_bao ?? []),
                canh_bao_lech_ky(kyPhieu, m.ky.trim(), kieuCuaKy(m.ky.trim())),
              ]
                .filter(Boolean)
                .map((c) => (
                  <p key={c} className="bao canh">
                    {c}
                  </p>
                ))}
              {m.tk?.tham_khao ? (
                <p className="mo">
                  {m.tk.tham_khao.ten}: {tien(m.tk.tham_khao.so)}
                </p>
              ) : null}
              {x?.khoan_cu ? (
                <p>
                  Đã có trong Nợ thuế: phải nộp {tien(x.khoan_cu.so_phai_nop)}, đã nộp{' '}
                  {tien(x.khoan_cu.so_da_nop)}. Ghi sẽ cập nhật số phải nộp.
                </p>
              ) : null}
              <div className="luoi-o">
                {khach ? (
                  <p>Khách: {khach.ten}</p>
                ) : (
                  <ChonKhach
                    ten={`Khách của ${m.ten}`}
                    giaTri={khachId}
                    nhanHienTai={
                      x?.khach_hang_id === khachId && x?.khach_hang_code
                        ? `${x.khach_hang_code} · ${x.ten_khach_hang}`
                        : undefined
                    }
                    doi={(id) => sua(m.khoa, { khach: id })}
                  />
                )}
                <OChon
                  ten="Loại thuế"
                  trong="Chọn loại"
                  luaChon={[...LOAI_THUE]}
                  value={m.loai}
                  onChange={(e) => sua(m.khoa, { loai: e.target.value })}
                />
                <O
                  ten="Kỳ"
                  value={m.ky}
                  placeholder="2026-Q3, 2026-09, 2026"
                  onChange={(e) => sua(m.khoa, { ky: e.target.value })}
                />
                <O
                  ten="Số phải nộp (₫)"
                  inputMode="numeric"
                  value={m.so}
                  onChange={(e) => sua(m.khoa, { so: e.target.value })}
                />
                <O
                  ten="Hạn nộp"
                  type="date"
                  value={han}
                  onChange={(e) => sua(m.khoa, { han: e.target.value })}
                />
                {m.tk && !m.tk.ok && m.tk.chi_tieu.length ? (
                  <OChon
                    ten="Chỉ tiêu làm số phải nộp"
                    trong="Chọn chỉ tiêu"
                    luaChon={m.tk.chi_tieu
                      .filter((c) => c.so)
                      .map((c) => ({ ma: c.ma, nhan: `${c.ma} = ${tien(c.so)}` }))}
                    value={m.chiTieu}
                    onChange={(e) => {
                      const c = m.tk!.chi_tieu.find((t) => t.ma === e.target.value);
                      sua(m.khoa, {
                        chiTieu: e.target.value,
                        so: c ? String(Math.max(0, Math.round(c.so))) : m.so,
                      });
                    }}
                  />
                ) : null}
              </div>
              {m.chiTieu && quyen('CAIDAT') ? (
                <label>
                  <input
                    type="checkbox"
                    checked={m.nhoQuyTac}
                    onChange={(e) => sua(m.khoa, { nhoQuyTac: e.target.checked })}
                  />{' '}
                  Ghi nhớ quy tắc cho mẫu này
                </label>
              ) : null}
              <label>
                <input
                  type="checkbox"
                  checked={ghi}
                  onChange={(e) => sua(m.khoa, { ghi: e.target.checked })}
                />{' '}
                Ghi {m.ten}
              </label>
            </fieldset>
          ))}
          {loi.length ? (
            <div className="rong" role="alert">
              <ul>
                {loi.map((l) => (
                  <li key={l}>{l}</li>
                ))}
              </ul>
            </div>
          ) : null}
        </Form>
      ) : null}
    </div>
  );
}

/** Danh sách quy tắc đọc; người có `CAIDAT` thêm hoặc sửa theo mã. */
export function NutQuyTacToKhai() {
  return (
    <NutHop nut="Quy tắc đọc tờ khai" ten="Quy tắc đọc tờ khai XML">
      {() => <HopQuyTac />}
    </NutHop>
  );
}

function HopQuyTac() {
  const sua = useQuyen()('CAIDAT');
  const q = useQuyTac();
  const [ma, setMa] = useState('');
  const [loai, setLoai] = useState('gtgt');
  const [ct, setCt] = useState('');
  const [ghi, setGhi] = useState('');
  const m = useGhi(
    () =>
      lay(
        api.PUT('/v1/settings/tax-xml-rules', {
          body: { ma: ma.trim(), loai_thue: loai as LoaiThue, cong_thuc: ct, ghi_chu: ghi },
        }),
      ),
    () => {
      setMa('');
      setCt('');
      setGhi('');
    },
  );
  return (
    <div>
      <p className="mo">
        Tìm theo mã tờ khai trước, rồi theo mẫu số. Quy tắc riêng được ưu tiên hơn quy tắc có sẵn.
        Công thức là tên chỉ tiêu nối bằng + hoặc −.
      </p>
      <LoiHop loi={q.error} />
      <Bang
        moTa="Quy tắc đọc tờ khai"
        rows={[
          ...(q.data?.rows ?? []).map((r) => {
            const [a, b, c] = (r.gia_tri ?? '').split('|').map((x) => x.trim());
            return { id: r.id, ma: a ?? '', loai: b ?? '', ct: c ?? '', ghi: r.mo_ta ?? '' };
          }),
          ...QUY_TAC_TO_KHAI.map((r) => ({
            id: r.mau,
            ma: `${r.ma} · ${r.mau}`,
            loai: nhanTrong(LOAI_THUE, r.loai),
            ct: r.ct,
            ghi: `Có sẵn: ${r.ten}`,
          })),
        ]}
        cot={[
          { ten: 'Mã / mẫu', o: (r) => r.ma },
          { ten: 'Loại thuế', o: (r) => r.loai },
          { ten: 'Số phải nộp', o: (r) => r.ct },
          { ten: 'Ghi chú', o: (r) => r.ghi },
        ]}
      />
      {sua ? (
        <Form
          nut="Lưu quy tắc"
          dangGui={m.isPending}
          voHieu={!ma.trim() || !ct.trim()}
          loi={m.error}
          onGui={() => m.mutate()}
        >
          <O ten="Mã tờ khai hoặc mẫu số" value={ma} onChange={(e) => setMa(e.target.value)} />
          <OChon
            ten="Loại thuế của quy tắc"
            luaChon={[...LOAI_THUE]}
            value={loai}
            onChange={(e) => setLoai(e.target.value)}
          />
          <O ten="Công thức số phải nộp" value={ct} onChange={(e) => setCt(e.target.value)} />
          <O ten="Ghi chú" value={ghi} onChange={(e) => setGhi(e.target.value)} />
        </Form>
      ) : null}
    </div>
  );
}
