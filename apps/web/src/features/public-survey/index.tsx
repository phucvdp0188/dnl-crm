'use client';

/**
 * Trang công khai để khách chấm mức hài lòng (không đăng nhập), dùng chủ yếu trên điện thoại.
 * Quy tắc theo `AppManage.html` `CRM_PUBLIC_SURVEY`: điểm chung bắt buộc, còn lại tùy chọn, trả lời một lần.
 */
import { useMutation, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Form, LoiHop, O, OVan, Tai, The } from '../../components/ui';
import { api, lay, LoiApi } from '../../lib/api';
import { ngay } from '../../lib/dinh-dang';
import type { S } from '../../lib/kieu';
import { thanTraLoi, TRA_LOI_TRONG } from '../khao-sat/quy-tac';

/** Một thang điểm là nhóm radio thật: dùng được bằng bàn phím và trình đọc màn hình. */
function ThangDiem({
  ten,
  nhom,
  tu,
  den,
  giaTri,
  doi,
  saoVang,
  batBuoc,
}: {
  ten: string;
  nhom: string;
  tu: number;
  den: number;
  giaTri: number | null;
  doi: (v: number) => void;
  /** Vẽ thành sao (tô tới mức đã chọn) thay cho ô số. */
  saoVang?: boolean;
  batBuoc?: boolean;
}) {
  return (
    <fieldset className="thang rong">
      <legend>
        {ten}
        {batBuoc ? <span aria-hidden="true"> *</span> : null}
      </legend>
      <div className={saoVang ? 'thang-sao' : 'thang-so'}>
        {Array.from({ length: den - tu + 1 }, (_, i) => tu + i).map((n) => (
          <label
            key={n}
            className={
              (saoVang ? giaTri !== null && n <= giaTri : giaTri === n) ? 'chon' : undefined
            }
          >
            <input
              type="radio"
              name={nhom}
              required={batBuoc}
              aria-label={saoVang ? `${n} sao` : String(n)}
              checked={giaTri === n}
              onChange={() => doi(n)}
            />
            <span aria-hidden="true">{saoVang ? '★' : n}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function CamOn({ thap, daGhi }: { thap?: boolean; daGhi?: boolean }) {
  return (
    <div role="status" className="bao tot">
      <strong>Cảm ơn Quý khách!</strong>{' '}
      {thap
        ? 'Chúng tôi rất tiếc về trải nghiệm chưa tốt. Trưởng nhóm phụ trách sẽ liên hệ Quý khách sớm để khắc phục.'
        : daGhi
          ? 'Đánh giá của Quý khách giúp chúng tôi phục vụ tốt hơn.'
          : 'Khảo sát này đã được trả lời.'}
    </div>
  );
}

export function KhaoSatCongKhai({ token }: { token: string }) {
  const q = useQuery({
    queryKey: ['public-survey', token],
    queryFn: () => lay(api.GET('/v1/public/surveys/{token}', { params: { path: { token } } })),
    staleTime: Infinity,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
  const [v, setV] = useState(TRA_LOI_TRONG);
  const m = useMutation<S['PublicSurveyResult'], LoiApi, S['PublicSurveyAnswer']>({
    mutationFn: (body) =>
      lay(api.POST('/v1/public/surveys/{token}:respond', { params: { path: { token } }, body })),
    onError: async (e) => {
      // Đã được trả lời hoặc link vừa hết hiệu lực: lấy trạng thái mới nhất.
      if (e.status === 409 || e.status === 404 || e.status === 410) await q.refetch();
    },
  });
  const than = thanTraLoi(v);
  // Link hết hiệu lực giữa chừng: bỏ bản đã tải để khách không bấm tiếp.
  const hetLink = q.error instanceof LoiApi && [404, 410].includes(q.error.status);

  return (
    <main className="cong-khai khao-sat">
      <Tai q={hetLink ? { ...q, data: undefined } : q}>
        {(b) => (
          <>
            <header>
              <p>
                <strong>{b.cong_ty}</strong>
              </p>
              <h1>Đánh giá dịch vụ</h1>
              <p>
                Kính gửi <strong>{b.ten_khach ?? 'Quý khách'}</strong>
                {b.ho_so ? ` – hồ sơ ${b.ho_so}` : ''}
              </p>
            </header>
            {m.data ? (
              <CamOn daGhi thap={m.data.thap} />
            ) : b.da_tra_loi ? (
              <CamOn />
            ) : (
              <The>
                <LoiHop loi={m.error} />
                <Form
                  nut="Gửi đánh giá"
                  dangGui={m.isPending || q.isFetching}
                  voHieu={!than}
                  onGui={() => {
                    if (than) m.mutate(than);
                  }}
                >
                  <ThangDiem
                    ten="Mức hài lòng chung"
                    nhom="diem"
                    tu={1}
                    den={5}
                    saoVang
                    batBuoc
                    giaTri={v.diem}
                    doi={(diem) => setV((x) => ({ ...x, diem }))}
                  />
                  {b.tieu_chi.map((t, i) => (
                    <ThangDiem
                      key={t}
                      ten={t}
                      nhom={`tc${i}`}
                      tu={1}
                      den={5}
                      saoVang
                      giaTri={v.tieu_chi[t] ?? null}
                      doi={(n) => setV((x) => ({ ...x, tieu_chi: { ...x.tieu_chi, [t]: n } }))}
                    />
                  ))}
                  <ThangDiem
                    ten="Quý khách có sẵn sàng giới thiệu chúng tôi cho người quen? (0 = không, 10 = chắc chắn)"
                    nhom="nps"
                    tu={0}
                    den={10}
                    giaTri={v.nps}
                    doi={(nps) => setV((x) => ({ ...x, nps }))}
                  />
                  <OVan
                    ten="Góp ý thêm"
                    maxLength={2000}
                    value={v.y_kien}
                    onChange={(e) => setV((x) => ({ ...x, y_kien: e.target.value }))}
                  />
                  <O
                    ten="Người đánh giá (không bắt buộc)"
                    rong
                    autoComplete="name"
                    maxLength={120}
                    value={v.ten}
                    onChange={(e) => setV((x) => ({ ...x, ten: e.target.value }))}
                  />
                </Form>
                {b.han ? <p className="mo">Link có hiệu lực đến {ngay(b.han)}.</p> : null}
              </The>
            )}
          </>
        )}
      </Tai>
    </main>
  );
}
