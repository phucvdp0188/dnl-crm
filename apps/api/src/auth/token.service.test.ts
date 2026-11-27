import { describe, expect, it } from 'vitest';
import { SignJWT, UnsecuredJWT } from 'jose';
import { testEnv } from '../../test/support/test-env.js';
import type { Db } from '../db/client.js';
import { hashToken, TokenService } from './token.service.js';

const env = testEnv();
const tokens = new TokenService(env, {} as Db);
const key = new TextEncoder().encode(env.JWT_ACCESS_SECRET);

function base() {
  return new SignJWT({ sv: 1, typ: 'access' })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject('00000000-0000-0000-0000-000000000001')
    .setIssuer(env.JWT_ISSUER)
    .setAudience(env.JWT_AUDIENCE)
    .setIssuedAt();
}

describe('access token', () => {
  it('ký và xác minh, hạn 15 phút', async () => {
    const { token, expiresIn } = await tokens.signAccess({ sub: 'u1', sv: 3 });
    expect(expiresIn).toBe(900);
    expect(await tokens.verifyAccess(token)).toEqual({ sub: 'u1', sv: 3 });
  });

  it('từ chối token bị sửa', async () => {
    const { token } = await tokens.signAccess({ sub: 'u1', sv: 1 });
    const [h, p, s] = token.split('.');
    const forged = Buffer.from(
      JSON.stringify({ ...JSON.parse(Buffer.from(p!, 'base64url').toString()), sub: 'admin' }),
    ).toString('base64url');
    expect(await tokens.verifyAccess(`${h}.${forged}.${s}`)).toBeNull();
  });

  it('từ chối alg none', async () => {
    const t = new UnsecuredJWT({ sv: 1, typ: 'access' })
      .setSubject('u1')
      .setIssuer(env.JWT_ISSUER)
      .setAudience(env.JWT_AUDIENCE)
      .setIssuedAt()
      .setExpirationTime('1h')
      .encode();
    expect(await tokens.verifyAccess(t)).toBeNull();
  });

  it('từ chối khóa khác, hết hạn, sai audience, sai typ', async () => {
    const other = new TextEncoder().encode('k'.repeat(40));
    expect(await tokens.verifyAccess(await base().setExpirationTime('1h').sign(other))).toBeNull();
    expect(
      await tokens.verifyAccess(
        await base()
          .setExpirationTime(Math.floor(Date.now() / 1000) - 10)
          .sign(key),
      ),
    ).toBeNull();
    expect(
      await tokens.verifyAccess(await base().setAudience('khac').setExpirationTime('1h').sign(key)),
    ).toBeNull();
    const refreshTyp = await new SignJWT({ sv: 1, typ: 'refresh' })
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject('u1')
      .setIssuer(env.JWT_ISSUER)
      .setAudience(env.JWT_AUDIENCE)
      .setIssuedAt()
      .setExpirationTime('1h')
      .sign(key);
    expect(await tokens.verifyAccess(refreshTyp)).toBeNull();
  });

  it('chuỗi rác → null', async () => {
    expect(await tokens.verifyAccess('abc')).toBeNull();
  });
});

describe('hashToken', () => {
  it('SHA-256 hex, không lưu token gốc', () => {
    expect(hashToken('abc')).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    );
  });
});
