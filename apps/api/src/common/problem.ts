import {
  Catch,
  HttpException,
  Logger,
  type ArgumentsHost,
  type ExceptionFilter,
} from '@nestjs/common';
import { LoiNghiepVu } from '@dnl/domain';
import type { FastifyReply } from 'fastify';
import type { z } from 'zod';
import { baoLoi } from '../observability/sentry.js';

/** Lỗi theo RFC 7807. `detail` là thông báo tiếng Việt cho người dùng. */
export class ProblemError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    readonly detail: string,
    readonly headers: Record<string, string> = {},
  ) {
    super(detail);
  }
}

const TITLES: Record<number, string> = {
  400: 'Yêu cầu không hợp lệ',
  401: 'Chưa xác thực',
  403: 'Không có quyền',
  404: 'Không tìm thấy',
  409: 'Xung đột',
  410: 'Không còn nữa',
  422: 'Không xử lý được',
  428: 'Thiếu điều kiện',
  429: 'Thử quá nhiều lần',
  500: 'Lỗi máy chủ',
};

export interface ProblemBody {
  type: string;
  title: string;
  status: number;
  code: string;
  detail: string;
}

function body(status: number, code: string, detail: string): ProblemBody {
  return {
    type: `https://dnl-crm/problems/${code}`,
    title: TITLES[status] ?? 'Lỗi',
    status,
    code,
    detail,
  };
}

@Catch()
export class ProblemFilter implements ExceptionFilter {
  private readonly logger = new Logger('ProblemFilter');

  catch(exception: unknown, host: ArgumentsHost): void {
    const reply = host.switchToHttp().getResponse<FastifyReply>();
    let status = 500;
    let payload: ProblemBody;
    let headers: Record<string, string> = {};

    if (exception instanceof LoiNghiepVu) {
      status = 400;
      payload = body(status, exception.ma, exception.message);
    } else if (exception instanceof ProblemError) {
      status = exception.status;
      headers = exception.headers;
      payload = body(status, exception.code, exception.detail);
    } else if (exception instanceof HttpException) {
      status = exception.getStatus();
      const code = status === 404 ? 'not_found' : `http_${status}`;
      const detail = status === 404 ? 'Không tìm thấy đường dẫn.' : (TITLES[status] ?? 'Lỗi');
      payload = body(status, code, detail);
    } else {
      this.logger.error(exception instanceof Error ? exception.stack : String(exception));
      baoLoi(exception);
      payload = body(500, 'internal', 'Đã có lỗi xảy ra, vui lòng thử lại sau.');
    }

    for (const [k, v] of Object.entries(headers)) void reply.header(k, v);
    void reply.status(status).header('content-type', 'application/problem+json').send(payload);
  }
}

/** Kiểm body theo zod; sai thì trả 400 với thông báo tiếng Việt. */
export function parseBody<T extends z.ZodType>(schema: T, value: unknown): z.infer<T> {
  const parsed = schema.safeParse(value ?? {});
  if (!parsed.success) {
    const fields = [...new Set(parsed.error.issues.map((i) => i.path.join('.') || '(body)'))];
    throw new ProblemError(400, 'validation', `Dữ liệu không hợp lệ: ${fields.join(', ')}.`);
  }
  return parsed.data;
}
