/** Chỉ giữ trường người dùng đã đổi, để PATCH không ghi đè giá trị người khác vừa sửa. */
export function thayDoi<T extends object>(moi: T, goc: T): Partial<T> {
  return Object.fromEntries(
    Object.entries(moi).filter(
      ([k, v]) => JSON.stringify(v) !== JSON.stringify((goc as Record<string, unknown>)[k]),
    ),
  ) as Partial<T>;
}
