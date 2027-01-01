import {isTestMode} from './testMode';

describe('isTestMode', () => {
    const originalEnv = process.env;

    beforeEach(() => {
        process.env = {...originalEnv, NODE_ENV: 'production'};

        delete process.env.CROCT_TEST_MODE;
    });

    afterEach(() => {
        process.env = originalEnv;
    });

    it('should be disabled outside a test environment', () => {
        expect(isTestMode({})).toBe(false);
        expect(isTestMode({PUBLIC_CROCT_TEST: 'false'})).toBe(false);
    });

    it('should be enabled when the environment variable is true', () => {
        expect(isTestMode({PUBLIC_CROCT_TEST: 'true'})).toBe(true);
    });

    it('should be enabled in a test environment', () => {
        process.env.NODE_ENV = 'test';

        expect(isTestMode({})).toBe(true);
        expect(isTestMode({PUBLIC_CROCT_TEST: 'false'})).toBe(true);
    });

    it.each([
        ['true', 'production', true],
        ['false', 'test', false],
    ])('should follow CROCT_TEST_MODE=%s over NODE_ENV=%s', (mode, environment, expected) => {
        process.env.CROCT_TEST_MODE = mode;
        process.env.NODE_ENV = environment;

        expect(isTestMode({})).toBe(expected);
    });

    it('should be disabled without a global process', () => {
        const {process: originalProcess} = globalThis;

        Object.defineProperty(globalThis, 'process', {value: undefined, configurable: true});

        try {
            expect(isTestMode({})).toBe(false);
        } finally {
            Object.defineProperty(globalThis, 'process', {value: originalProcess, configurable: true});
        }
    });
});
