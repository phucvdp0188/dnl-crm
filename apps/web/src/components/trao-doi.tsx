'use client';

/** Trao đổi nội bộ trên công việc, dự án hoặc đề xuất: xem, viết, nhắc tên, đính một file hoặc link. */
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { api, lay } from '../lib/api';
import { thoiDiem } from '../lib/dinh-dang';
import { useGhi } from '../lib/hooks';
import type { S } from '../lib/kieu';
import { DsTep, OTep, PhienBan } from './tep';
import { Form, OVan, Tai, The } from './ui';

export function TraoDoi({ loai, id }: { loai: 'cong_viec' | 'du_an' | 'de_xuat'; id: string }) {
  const [noiDung, setNoiDung] = useState('');
  const [file, setFile] = useState('');
  const [nhac, setNhac] = useState<string[]>([]);
  const [loiWeb, setLoiWeb] = useState<Error | null>(null);
  const duong = { params: { path: { id } } };
  const q = useQuery({
    queryKey: ['comments', loai, id],
    queryFn: () =>
      lay(
        loai === 'cong_viec'
          ? api.GET('/v1/tasks/{id}/comments', duong)
          : loai === 'du_an'
            ? api.GET('/v1/projects/{id}/comments', duong)
            : api.GET('/v1/requests/{id}/comments', duong),
      ),
  });
  const gui = useGhi(
    (body: S['CommentCreate'], khoa) => {
      const p = { params: { path: { id }, header: { 'Idempotency-Key': khoa } }, body };
      return lay(
        loai === 'cong_viec'
          ? api.POST('/v1/tasks/{id}/comments', p)
          : loai === 'du_an'
            ? api.POST('/v1/projects/{id}/comments', p)
            : api.POST('/v1/requests/{id}/comments', p),
      );
    },
    () => {
      setNoiDung('');
      setFile('');
      setNhac([]);
    },
  );

  return (
    <The
      ten="Trao đổi"
      hanhDong={
        // Đề xuất đã có thẻ chứng từ liệt kê mọi file.
        loai === 'de_xuat' ? null : (
          <PhienBan
            ten="Trao đổi"
            loai={loai}
            doiTuongId={id}
            dangDung={(q.data?.rows ?? []).flatMap((r) => r.file_dinh_kem ?? [])}
          />
        )
      }
    >
      <Tai q={q}>
        {({ rows, nhac_duoc }) => (
          <>
            {rows.length ? (
              <ul className="ds">
                {rows.map((r) => (
                  <li key={r.id}>
                    <strong>{r.ten_nguoi ?? '—'}</strong>{' '}
                    <small className="mo">{thoiDiem(r.luc)}</small>
                    {r.noi_dung ? (
                      <div style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>
                        {r.noi_dung}
                      </div>
                    ) : null}
                    {r.ten_nhac_ten.length ? (
                      <small className="mo">Nhắc: {r.ten_nhac_ten.join(', ')}</small>
                    ) : null}
                    {r.file_dinh_kem ? (
                      <DsTep loai={loai} doiTuongId={id} ds={[r.file_dinh_kem]} />
                    ) : null}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mo">Chưa có trao đổi.</p>
            )}
            <Form
              nut="Gửi trao đổi"
              dangGui={gui.isPending}
              loi={loiWeb ?? gui.error}
              onGui={() => {
                const noi_dung = noiDung.trim();
                const l = noi_dung || file.trim() ? null : 'Nhập nội dung hoặc đính file.';
                setLoiWeb(l ? new Error(l) : null);
                if (l) return;
                gui.mutate({
                  noi_dung,
                  nhac_ten: nhac,
                  ...(file.trim() ? { file_dinh_kem: file.trim() } : {}),
                });
              }}
            >
              <OVan
                ten="Nội dung trao đổi"
                maxLength={4000}
                value={noiDung}
                onChange={(e) => setNoiDung(e.target.value)}
              />
              <OTep
                ten="File trao đổi"
                loai={loai}
                doiTuongId={id}
                mot
                giaTri={file}
                doi={(sua) => setFile((cu) => sua(cu))}
              />
              {nhac_duoc.length ? (
                <details className="rong">
                  <summary>Nhắc tên{nhac.length ? ` (${nhac.length})` : ''}</summary>
                  <div style={{ maxHeight: 140, overflowY: 'auto' }}>
                    {nhac_duoc.map((u) => (
                      <label key={u.id} style={{ display: 'block' }}>
                        <input
                          type="checkbox"
                          checked={nhac.includes(u.id)}
                          onChange={(e) =>
                            setNhac((ds) =>
                              e.target.checked ? [...ds, u.id] : ds.filter((x) => x !== u.id),
                            )
                          }
                        />
                        {u.ho_ten}
                      </label>
                    ))}
                  </div>
                </details>
              ) : null}
            </Form>
          </>
        )}
      </Tai>
    </The>
  );
}
