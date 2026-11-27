import { describe, expect, it } from 'vitest';
import { createApiClient } from './client.js';

describe('createApiClient', () => {
  it('gọi đúng URL và trả dữ liệu theo hợp đồng', async () => {
    const urls: string[] = [];
    const client = createApiClient({
      baseUrl: 'http://api.test',
      fetch: async (request) => {
        urls.push(request.url);
        return Response.json({ status: 'ok', service: 'api' });
      },
    });

    const { data } = await client.GET('/v1/health');

    expect(urls).toEqual(['http://api.test/v1/health']);
    expect(data).toEqual({ status: 'ok', service: 'api' });
  });
});
