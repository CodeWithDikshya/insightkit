import { describe, expect, it } from 'vitest';
import { errorMessage } from './api';

describe('errorMessage', () => {
  it('spells out validation details with friendly field names', () => {
    const msg = errorMessage(
      {
        error: 'Validation failed',
        details: [
          { path: 'password', message: 'Password needs a digit' },
          { path: 'orgName', message: 'String must contain at least 2 character(s)' },
        ],
      },
      400,
    );
    expect(msg).toBe(
      'Password: Password needs a digit. Organization name: String must contain at least 2 character(s)',
    );
  });

  it('falls back to the error field, then to the status', () => {
    expect(errorMessage({ error: 'Invalid email or password' }, 401)).toBe('Invalid email or password');
    expect(errorMessage({}, 502)).toBe('Request failed (502)');
  });
});
