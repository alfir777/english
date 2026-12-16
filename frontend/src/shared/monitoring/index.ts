import * as Sentry from '@sentry/react'

const dsn = import.meta.env.VITE_SENTRY_DSN

if (dsn) {
  Sentry.init({
    dsn,
    environment: import.meta.env.DEV ? 'development' : 'production',
    tracesSampleRate: import.meta.env.DEV ? 1 : 0.01,
    tracePropagationTargets: [window.location.origin, /^\/api\/v1\//],
    dataCollection: {
      userInfo: false,
      cookies: false,
      httpHeaders: false,
      httpBodies: [],
      urlQueryParams: false,
    },
    integrations: defaults => [
      ...defaults.filter(integration => integration.name !== 'BrowserSession'),
      Sentry.browserTracingIntegration(),
      Sentry.consoleLoggingIntegration({ levels: ['warn', 'error'] }),
    ],
  })
}

export { Sentry }
