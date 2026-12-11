/**
 * Kho file S3-compatible (Cloudflare R2; dev và test dùng S3 giả trong Compose), ADR-003. Bucket private:
 * mọi truy cập từ trình duyệt đi qua URL ký sẵn ngắn hạn. Không có thao tác xóa: mỗi lần tải một khóa mới.
 */
import { Inject, Injectable } from '@nestjs/common';
import { AwsClient, AwsV4Signer } from 'aws4fetch';
import { ProblemError } from '../common/problem.js';
import { ENV, type Env } from '../config/env.js';

/** Giây. ADR-003 giới hạn tối đa 15 phút. */
export const HAN_URL_TAI_LEN = 10 * 60;
export const HAN_URL_TAI_VE = 5 * 60;

export interface CauHinhKho {
  endpoint: string;
  region: string;
  bucket: string;
  accessKeyId: string;
  secretAccessKey: string;
}

export function cauHinhKho(env: Env): CauHinhKho | null {
  const {
    FILE_S3_ENDPOINT: endpoint,
    FILE_S3_BUCKET: bucket,
    FILE_S3_ACCESS_KEY_ID: accessKeyId,
    FILE_S3_SECRET_ACCESS_KEY: secretAccessKey,
  } = env;
  if (!endpoint || !bucket || !accessKeyId || !secretAccessKey) return null;
  return { endpoint, region: env.FILE_S3_REGION, bucket, accessKeyId, secretAccessKey };
}

/** Cho lệnh quản trị, không đòi phần env còn lại của API. */
export function cauHinhKhoTuEnv(source: NodeJS.ProcessEnv): CauHinhKho | null {
  const {
    FILE_S3_ENDPOINT: endpoint,
    FILE_S3_BUCKET: bucket,
    FILE_S3_ACCESS_KEY_ID: accessKeyId,
    FILE_S3_SECRET_ACCESS_KEY: secretAccessKey,
  } = source;
  if (!endpoint || !bucket || !accessKeyId || !secretAccessKey) return null;
  return {
    endpoint,
    region: source.FILE_S3_REGION || 'auto',
    bucket,
    accessKeyId,
    secretAccessKey,
  };
}

export const diaChi = (c: CauHinhKho, khoa: string) =>
  `${c.endpoint.replace(/\/$/, '')}/${c.bucket}/${khoa.split('/').map(encodeURIComponent).join('/')}`;

/**
 * URL ký sẵn. Mọi header truyền vào đều nằm trong chữ ký: client gửi thiếu hoặc khác thì bị từ chối.
 */
export async function urlKy(
  c: CauHinhKho,
  method: 'GET' | 'PUT',
  khoa: string,
  giay: number,
  headers: Record<string, string> = {},
): Promise<string> {
  const signed = await new AwsV4Signer({
    accessKeyId: c.accessKeyId,
    secretAccessKey: c.secretAccessKey,
    service: 's3',
    region: c.region,
    method,
    url: `${diaChi(c, khoa)}?X-Amz-Expires=${giay}`,
    headers,
    signQuery: true,
    allHeaders: true,
  }).sign();
  return signed.url.toString();
}

export function khachS3(c: CauHinhKho): AwsClient {
  return new AwsClient({
    accessKeyId: c.accessKeyId,
    secretAccessKey: c.secretAccessKey,
    service: 's3',
    region: c.region,
    retries: 1,
  });
}

/** Kích thước và loại của object, hoặc null khi chưa có. */
export async function thongTinObject(
  c: CauHinhKho,
  khoa: string,
): Promise<{ kich_thuoc: number; content_type: string } | null> {
  const res = await khachS3(c).fetch(diaChi(c, khoa), {
    method: 'HEAD',
    signal: AbortSignal.timeout(10_000),
  });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`Kho file trả ${res.status} khi kiểm object`);
  return {
    kich_thuoc: Number(res.headers.get('content-length')),
    content_type: res.headers.get('content-type') ?? '',
  };
}

@Injectable()
export class KhoFile {
  private readonly cauHinh: CauHinhKho | null;

  constructor(@Inject(ENV) env: Env) {
    this.cauHinh = cauHinhKho(env);
  }

  /** Gọi trước khi ghi gì vào DB: chưa cấu hình kho thì dừng ngay. */
  yeuCau(): CauHinhKho {
    if (!this.cauHinh) {
      throw new ProblemError(503, 'kho_file_chua_cau_hinh', 'Máy chủ chưa cấu hình kho file.');
    }
    return this.cauHinh;
  }

  urlTaiLen(khoa: string, headers: Record<string, string>): Promise<string> {
    return urlKy(this.yeuCau(), 'PUT', khoa, HAN_URL_TAI_LEN, headers);
  }

  urlTaiVe(khoa: string): Promise<string> {
    return urlKy(this.yeuCau(), 'GET', khoa, HAN_URL_TAI_VE);
  }

  thongTin(khoa: string) {
    return thongTinObject(this.yeuCau(), khoa);
  }
}
