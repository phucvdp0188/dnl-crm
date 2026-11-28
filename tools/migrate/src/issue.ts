export type MucDo = 'loi' | 'canh_bao' | 'thong_tin';
export type Buoc = 'extract' | 'anonymize' | 'transform' | 'load' | 'verify';

/** Một dòng của `mig.migration_issue`. */
export interface Issue {
  buoc: Buoc;
  muc_do: MucDo;
  bang: string;
  code?: string | null;
  cot?: string | null;
  /** Giá trị gây lỗi (cắt 200 ký tự). Không ghi cột bí mật. */
  gia_tri?: string | null;
  ma_loi: string;
  thong_diep: string;
}

/** Mã lỗi dùng khi một dòng nguồn không được nạp. Verify dựa vào mã này để đối soát số dòng. */
export const BO_DONG = 'bo_dong';

export class SoIssue {
  readonly ds: Issue[] = [];
  constructor(private readonly buoc: Buoc) {}

  them(i: Omit<Issue, 'buoc'>): void {
    const gia_tri = i.gia_tri == null ? i.gia_tri : String(i.gia_tri).slice(0, 200);
    this.ds.push({ buoc: this.buoc, ...i, gia_tri });
  }

  dem(muc_do: MucDo): number {
    return this.ds.filter((i) => i.muc_do === muc_do).length;
  }
}
