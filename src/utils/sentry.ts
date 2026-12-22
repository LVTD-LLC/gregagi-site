import * as Sentry from '@sentry/node';

const dsn = process.env.SENTRY_DSN;

// Lead forms carry names and emails: report the error, never the request.
if (dsn) {
  Sentry.init({
    dsn,
    environment: process.env.SENTRY_ENVIRONMENT || 'production',
    sendDefaultPii: false,
    defaultIntegrations: false,
    integrations: [
      Sentry.eventFiltersIntegration(),
      Sentry.linkedErrorsIntegration(),
      Sentry.onUncaughtExceptionIntegration(),
      Sentry.onUnhandledRejectionIntegration(),
    ],
  });
}

export const reportError = (error: unknown, path: string) => {
  if (dsn) Sentry.captureException(error, { tags: { path } });
};
