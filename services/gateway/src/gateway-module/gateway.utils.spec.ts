import { identityHeaders, stripUserHeaders } from './gateway.utils';

describe('gateway.utils (identity header handling)', () => {
  it('strips client-supplied identity headers so they can never be forged', () => {
    const result = stripUserHeaders({
      'x-user-id': '999',
      'x-user-role': 'Admin',
      'x-user-permissions': '["forged"]',
      'content-type': 'application/json',
      authorization: 'Bearer xyz',
    });

    expect(result).not.toHaveProperty('x-user-id');
    expect(result).not.toHaveProperty('x-user-role');
    expect(result).not.toHaveProperty('x-user-permissions');
    expect(result).toHaveProperty('content-type', 'application/json');
    expect(result).toHaveProperty('authorization', 'Bearer xyz');
  });

  it('does not mutate the original headers object', () => {
    const original: any = { 'x-user-id': '1' };
    stripUserHeaders(original);
    expect(original['x-user-id']).toBe('1');
  });

  it('derives identity headers from the verified JWT payload', () => {
    const result = identityHeaders({ userId: 42, role: 'Customer', permissions: ['a.B.c', 'x'] });
    expect(result).toEqual({
      'x-user-id': '42',
      'x-user-role': 'Customer',
      // JSON array — downstream guards parse with parseClaims()
      'x-user-permissions': JSON.stringify(['a.B.c', 'x']),
    });
  });

  it('falls back to empty strings when claims are missing (guards 401 downstream)', () => {
    const result = identityHeaders({});
    expect(result['x-user-id']).toBe('');
    expect(result['x-user-role']).toBe('');
    expect(result['x-user-permissions']).toBe('[]');
  });

  it('drops non-string permission entries from the claims array', () => {
    const result = identityHeaders({ permissions: ['ok', 42, null, { no: 'pe' }, 'also-ok'] });
    expect(JSON.parse(result['x-user-permissions'])).toEqual(['ok', 'also-ok']);
  });

  it('treats a non-array permissions claim as empty', () => {
    const result = identityHeaders({ permissions: 'not-an-array' });
    expect(result['x-user-permissions']).toBe('[]');
  });
});
