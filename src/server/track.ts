import type {TrackedEvent, TrackOptions as BaseOptions} from '@croct/plug-react/api';
import {track as publish} from '@croct/plug-react/api';
import type {EventType} from '@croct/sdk/eventPublisher';
import {ConsoleLogger} from '@croct/sdk/logging/consoleLogger';
import {FilteredLogger} from '@croct/sdk/logging/filteredLogger';
import {getEnvEntry, getEnvFlag} from '../config/env';
import {getApiKey} from '../config/security';
import {getDefaultFetchTimeout} from '../config/timeout';
import {isTestMode} from '../config/testMode';
import {type CroctContext, getEnv, getRequestContext} from '../config/context';

/**
 * The properties of an event, as the tracking API expects them.
 */
export type TrackedEventPayload<T extends EventType = EventType> = TrackedEvent<T>['payload'];

export type TrackOptions = Omit<BaseOptions, 'apiKey' | 'appId'> & {
    scope: CroctContext,

    /**
     * The URL of the page where the event occurred.
     *
     * Defaults to the URL of the current request, which is not the page in resource routes.
     */
    url?: string,
};

/**
 * Tracks an event for the visitor of the current request.
 *
 * The event belongs to the same client, user, and session as the request: it carries the
 * client ID, the user token, and the IP address of the request. As a server has no tab, each
 * event gets a tab of its own.
 *
 * In test mode, the event is not sent.
 */
export async function track<T extends EventType>(
    type: T,
    payload: TrackedEventPayload<T>,
    options: TrackOptions,
): Promise<void> {
    const {scope, url, logger: customLogger, ...rest} = options;
    const env = getEnv(scope);
    const request = getRequestContext(scope, true);
    const logger = customLogger ?? (
        getEnvFlag(env.PUBLIC_CROCT_DEBUG)
            ? new ConsoleLogger()
            : FilteredLogger.include(new ConsoleLogger(), ['warn', 'error'])
    );

    if (isTestMode(env)) {
        logger.debug('Test mode is enabled, so the event was not sent.');

        return;
    }

    const timeout = getDefaultFetchTimeout(env);

    return publish<T>(
        {
            type: type,
            payload: payload,
            clientId: request.clientId,
            timestamp: Date.now(),
            context: {
                tabId: crypto.randomUUID(),
                url: url ?? request.uri,
            },
            userToken: request.userToken,
            clientIp: request.clientIp ?? '127.0.0.1',
            ...(request.clientAgent !== null && {clientAgent: request.clientAgent}),
        },
        {
            apiKey: getApiKey(env),
            ...getEnvEntry('baseEndpointUrl', env.PUBLIC_CROCT_BASE_ENDPOINT_URL),
            ...(timeout !== undefined && {timeout: timeout}),
            logger: logger,
            ...rest,
        },
    );
}
