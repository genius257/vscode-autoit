import { expect, test } from 'vitest';
import providers from './index';

test('every registered provider declares its capabilities', () => {
    expect(() => {
        providers.forEach((provider) => {
            provider.getCapabilities();
        });
    }).not.toThrow();
});

test('providers do not claim duplicate capability keys', () => {
    const keys = providers.map((provider) => provider.getCapabilities()[0]);

    expect(new Set(keys).size).toBe(keys.length);
});
