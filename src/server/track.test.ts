import {track as publish} from '@croct/plug-react/api';
import {ApiKey} from '@croct/sdk/apiKey';
import {ConsoleLogger} from '@croct/sdk/logging/consoleLogger';
import {FilteredLogger} from '@croct/sdk/logging/filteredLogger';
import type {Env} from '../config/env';
import {type CroctContext, type RequestContext} from '../config/context';
import {track} from './track';

jest.mock(
    '@croct/plug-react/api',
    () => ({
        track: jest.fn(),
    }),
);

describe('track', () => {
    const APP_ID = '00000000-0000-0000-0000-000000000000';
    const API_KEY = '00000000-0000-0000-0000-000000000000:ES256;MIGHAgEAMBMGByqGSM49AgEGCCqGSM49AwEHBG0wawIBAQQg3'
        + 'TbbvRM7DNwxY3XGWDmlSRPSfZ9b+ch9TO3jQ68Zyj+hRANCAASmJj/EiEhUaLAWnbXMTb/85WADkuFgoELGZ5ByV7YPlbb2wY6oLjzGk'
        + 'pF6z8iDrvJ4kV6EhaJ4n0HwSQckVLNE';

    const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
    const now = Date.parse('2026-01-01T00:00:00Z');
    const sendEvent = jest.mocked(publish);
    const original = process.env.NODE_ENV;

    const env: Env = {
        PUBLIC_CROCT_APP_ID: APP_ID,
        CROCT_API_KEY: API_KEY,
    };

    const baseRequest: RequestContext = {
        clientId: 'cid',
        userToken: 'tok',
        uri: 'https://example.com/',
        clientAgent: null,
        referrer: null,
        clientIp: null,
        preferredLocale: null,
        previewToken: null,
    };

    function createScope(scopeEnv: Env = env, request: RequestContext = baseRequest): CroctContext {
        return {
            env: scopeEnv,
            croct: request,
        };
    }

    beforeEach(() => {
        jest.useFakeTimers({now: now});
        sendEvent.mockResolvedValue(undefined);
        process.env.NODE_ENV = 'development';
    });

    afterEach(() => {
        jest.useRealTimers();
        sendEvent.mockReset();
        process.env.NODE_ENV = original;
    });

    it('should track the event with the full request context', async () => {
        process.env.NODE_ENV = 'production';

        const scope = createScope(
            {
                ...env,
                PUBLIC_CROCT_BASE_ENDPOINT_URL: 'https://api',
            },
            {
                clientId: 'cid',
                userToken: 'tok',
                uri: 'https://example.com/checkout',
                clientAgent: 'UA',
                referrer: 'https://ref',
                clientIp: '1.2.3.4',
                preferredLocale: 'en-US',
                previewToken: 'preview-jwt',
            },
        );

        await expect(track('goalCompleted', {goalId: 'signup'}, {scope: scope})).resolves.toBeUndefined();

        expect(sendEvent).toHaveBeenCalledWith(
            {
                type: 'goalCompleted',
                payload: {goalId: 'signup'},
                clientId: 'cid',
                timestamp: now,
                context: {
                    tabId: expect.stringMatching(UUID_PATTERN),
                    url: 'https://example.com/checkout',
                },
                userToken: 'tok',
                clientIp: '1.2.3.4',
                clientAgent: 'UA',
            },
            {
                apiKey: expect.any(ApiKey),
                baseEndpointUrl: 'https://api',
                timeout: 2000,
                logger: expect.any(FilteredLogger),
            },
        );
    });

    it('should fall back to defaults for a bare request context', async () => {
        await track('goalCompleted', {goalId: 'signup'}, {scope: createScope()});

        const [event, options] = sendEvent.mock.calls[0];

        expect(event.clientIp).toBe('127.0.0.1');
        expect(event).not.toHaveProperty('clientAgent');
        expect(event.context.url).toBe('https://example.com/');
        expect(options).not.toHaveProperty('baseEndpointUrl');
        expect(options).not.toHaveProperty('timeout');
    });

    it('should track the event on the given page', async () => {
        await track('goalCompleted', {goalId: 'signup'}, {
            scope: createScope(),
            url: 'https://example.com/signup',
        });

        expect(sendEvent.mock.calls[0][0].context.url).toBe('https://example.com/signup');
    });

    it('should give each event a tab of its own', async () => {
        await track('goalCompleted', {goalId: 'signup'}, {scope: createScope()});
        await track('goalCompleted', {goalId: 'signup'}, {scope: createScope()});

        expect(sendEvent.mock.calls[0][0].context.tabId).not.toBe(sendEvent.mock.calls[1][0].context.tabId);
    });

    it('should track the user ID of user events', async () => {
        await track('userSignedUp', {userId: 'john-doe'}, {scope: createScope()});

        expect(sendEvent.mock.calls[0][0]).toEqual(expect.objectContaining({
            type: 'userSignedUp',
            payload: {userId: 'john-doe'},
        }));
    });

    it('should only accept the payload of the event type', async () => {
        // @ts-expect-error The payload of a goal requires a goal ID
        await track('goalCompleted', {name: 'signup'}, {scope: createScope()});

        expect(sendEvent).toHaveBeenCalled();
    });

    it('should use the token of the request at the time of the call', async () => {
        const request: RequestContext = {...baseRequest};
        const scope = createScope(env, request);

        // identify() replaces the token of the request, which the event must carry
        request.userToken = 'identified';

        await track('goalCompleted', {goalId: 'signup'}, {scope: scope});

        expect(sendEvent.mock.calls[0][0].userToken).toBe('identified');
    });

    it('should report a missing request context', async () => {
        await expect(track('goalCompleted', {goalId: 'signup'}, {scope: {env: env}})).rejects.toThrow(
            'Croct\'s request context is missing. Did you configure Croct\'s middleware '
            + '(React Router) or `createCroctContext` (Remix)? '
            + 'For help, see: https://croct.help/sdk/hydrogen/missing-middleware',
        );

        expect(sendEvent).not.toHaveBeenCalled();
    });

    it('should let the options override the defaults', async () => {
        process.env.NODE_ENV = 'production';

        await track('goalCompleted', {goalId: 'signup'}, {
            scope: createScope({...env, PUBLIC_CROCT_BASE_ENDPOINT_URL: 'https://api'}),
            timeout: 5000,
            baseEndpointUrl: 'https://other',
        });

        expect(sendEvent.mock.calls[0][1]).toEqual(expect.objectContaining({
            timeout: 5000,
            baseEndpointUrl: 'https://other',
        }));
    });

    it('should use the provided logger', async () => {
        const logger = {
            debug: jest.fn(),
            info: jest.fn(),
            warn: jest.fn(),
            error: jest.fn(),
        };

        await track('goalCompleted', {goalId: 'signup'}, {
            scope: createScope(),
            logger: logger,
        });

        expect(sendEvent.mock.calls[0][1].logger).toBe(logger);
    });

    it('should log everything to the console when debug is enabled', async () => {
        await track('goalCompleted', {goalId: 'signup'}, {
            scope: createScope({...env, PUBLIC_CROCT_DEBUG: 'true'}),
        });

        expect(sendEvent.mock.calls[0][1].logger).toBeInstanceOf(ConsoleLogger);
    });

    it.each<[string, Env, string]>([
        ['the environment variable is true', {...env, PUBLIC_CROCT_TEST: 'true'}, 'development'],
        ['the code runs in a test environment', env, 'test'],
    ])('should not send the event when %s', async (_, scopeEnv, environment) => {
        process.env.NODE_ENV = environment;

        const logger = {
            debug: jest.fn(),
            info: jest.fn(),
            warn: jest.fn(),
            error: jest.fn(),
        };

        await track('goalCompleted', {goalId: 'signup'}, {
            scope: createScope(scopeEnv),
            logger: logger,
        });

        expect(sendEvent).not.toHaveBeenCalled();
        expect(logger.debug).toHaveBeenCalledWith('Test mode is enabled, so the event was not sent.');
    });

    it('should report a missing request context in test mode', async () => {
        const scope = {env: {...env, PUBLIC_CROCT_TEST: 'true'}};

        await expect(track('goalCompleted', {goalId: 'signup'}, {scope: scope})).rejects.toThrow(
            'Croct\'s request context is missing.',
        );
    });

    it('should report errors tracking the event', async () => {
        const error = new Error('Failed to track the event.');

        sendEvent.mockRejectedValue(error);

        await expect(track('goalCompleted', {goalId: 'signup'}, {scope: createScope()})).rejects.toBe(error);
    });
});
