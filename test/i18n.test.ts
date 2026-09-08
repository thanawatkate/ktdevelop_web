import { describe, it, expect } from 'vitest';
import th from '../messages/th.json';
import en from '../messages/en.json';

describe('i18n Messages Integrity', () => {
  it('th.json and en.json both contain portfolio keys', () => {
    expect(th.portfolio).toBeDefined();
    expect(en.portfolio).toBeDefined();

    expect(th.portfolio.label).toBeTruthy();
    expect(en.portfolio.label).toBeTruthy();

    expect(th.portfolio.emptyTitle).toBeTruthy();
    expect(en.portfolio.emptyTitle).toBeTruthy();

    expect(th.portfolio.emptyDescription).toBeTruthy();
    expect(en.portfolio.emptyDescription).toBeTruthy();
  });

  it('th.json and en.json have matching nested keys', () => {
    function collectKeys(value: unknown, prefix = ''): string[] {
      if (!value || typeof value !== 'object' || Array.isArray(value)) {
        return prefix ? [prefix] : [];
      }
      return Object.entries(value as Record<string, unknown>).flatMap(([key, nested]) =>
        collectKeys(nested, prefix ? `${prefix}.${key}` : key)
      );
    }
    expect(collectKeys(th).sort()).toEqual(collectKeys(en).sort());
  });

  it('navigation keys match between th and en', () => {
    const thNavKeys = Object.keys(th.navigation).sort();
    const enNavKeys = Object.keys(en.navigation).sort();
    expect(thNavKeys).toEqual(enNavKeys);
  });
});
