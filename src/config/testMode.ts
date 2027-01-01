import type {Env} from './env';
import {getEnvFlag} from './env';

/**
 * Checks whether test mode is enabled, in which case no event is sent.
 *
 * It follows the same rule as the browser SDK: the `PUBLIC_CROCT_TEST` variable enables it,
 * and so does a test environment.
 *
 * @internal
 */
export function isTestMode(env: Env): boolean {
    if (getEnvFlag(env.PUBLIC_CROCT_TEST)) {
        return true;
    }

    // Oxygen has no global process
    if (typeof process !== 'object') {
        return false;
    }

    if (process.env.CROCT_TEST_MODE !== undefined) {
        return process.env.CROCT_TEST_MODE === 'true';
    }

    return process.env.NODE_ENV === 'test';
}
