import type { FastifyReply, FastifyRequest } from 'fastify';
import { ProblemError } from './problem.js';

/** Đọc `If-Match: "<version>"` (chấp nhận có hoặc không có ngoặc kép, W/). */
export function requireIfMatch(req: FastifyRequest): number {
  const header = req.headers['if-match'];
  const match = typeof header === 'string' ? /^(?:W\/)?"?([1-9]\d{0,8})"?$/.exec(header) : null;
  if (!match) {
    throw new ProblemError(
      428,
      'precondition_required',
      'Thiếu header If-Match với phiên bản bản ghi đang sửa.',
    );
  }
  return Number(match[1]);
}

export function setETag(reply: FastifyReply, version: number): void {
  void reply.header('etag', `"${version}"`);
}

export function versionConflict(): ProblemError {
  return new ProblemError(
    409,
    'version_conflict',
    'Bản ghi đã được người khác sửa. Tải lại rồi sửa tiếp.',
  );
}
