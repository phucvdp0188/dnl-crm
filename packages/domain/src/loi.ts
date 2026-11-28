/** Vi phạm quy tắc nghiệp vụ. `message` là thông báo tiếng Việt cho người dùng. */
export class LoiNghiepVu extends Error {
  constructor(
    readonly ma: string,
    message: string,
  ) {
    super(message);
    this.name = 'LoiNghiepVu';
  }
}
