import { describe, expect, it } from 'vitest';
import { APP_NAME, ConfigValidationError, loadConfig } from '../src/index.js';

describe('loadConfig', () => {
  it('exports default APP_NAME as Business OS', () => {
    expect(APP_NAME).toBe('Business OS');
  });

  it('loads valid environment variables with explicit APP_NAME', () => {
    const config = loadConfig({
      APP_ENV: 'development',
      APP_BASE_URL: 'http://localhost:3000',
      APP_NAME: 'Acme OS',
    });

    expect(config).toEqual({
      APP_ENV: 'development',
      APP_BASE_URL: 'http://localhost:3000',
      APP_NAME: 'Acme OS',
    });
  });

  it('defaults APP_NAME to Business OS when omitted', () => {
    const config = loadConfig({
      APP_ENV: 'test',
      APP_BASE_URL: 'https://test.example.com',
    });

    expect(config.APP_NAME).toBe('Business OS');
  });

  it('fails fast with explicit field errors when required vars are missing', () => {
    expect(() => loadConfig({})).toThrow(ConfigValidationError);

    try {
      loadConfig({});
    } catch (error) {
      expect(error).toBeInstanceOf(ConfigValidationError);
      const validationError = error as ConfigValidationError;
      const fields = validationError.fieldErrors.map((e) => e.field);
      expect(fields).toContain('APP_ENV');
      expect(fields).toContain('APP_BASE_URL');
      expect(validationError.message).toContain('APP_ENV');
      expect(validationError.message).toContain('APP_BASE_URL');
    }
  });

  it('fails fast on invalid APP_ENV, invalid APP_BASE_URL, and blank APP_NAME', () => {
    try {
      loadConfig({
        APP_ENV: 'local',
        APP_BASE_URL: 'not-a-url',
        APP_NAME: '   ',
      });
      expect.unreachable('Expected ConfigValidationError');
    } catch (error) {
      expect(error).toBeInstanceOf(ConfigValidationError);
      const validationError = error as ConfigValidationError;
      const fields = validationError.fieldErrors.map((e) => e.field);
      expect(fields).toEqual(['APP_ENV', 'APP_BASE_URL', 'APP_NAME']);
    }
  });
});
