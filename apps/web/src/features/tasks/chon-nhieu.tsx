'use client';

import { useNhanVien } from '../../lib/hooks';

/** Chọn nhiều nhân viên bằng ô đánh dấu. */
export function ChonNhieuNhanVien({
  ten,
  giaTri,
  doi,
}: {
  ten: string;
  giaTri: string[];
  doi: (ids: string[]) => void;
}) {
  const nhanVien = useNhanVien();
  if (!nhanVien.length) return null;
  return (
    <fieldset className="rong o">
      <legend>{ten}</legend>
      <div style={{ maxHeight: 140, overflowY: 'auto' }}>
        {nhanVien.map((u) => (
          <label key={u.id} style={{ display: 'block' }}>
            <input
              type="checkbox"
              checked={giaTri.includes(u.id)}
              onChange={(e) =>
                doi(e.target.checked ? [...giaTri, u.id] : giaTri.filter((x) => x !== u.id))
              }
            />
            {u.ho_ten}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
