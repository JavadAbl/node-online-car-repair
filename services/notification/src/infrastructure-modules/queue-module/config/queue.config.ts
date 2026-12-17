// Bull queue names — preserved from the legacy bee-queue setup:
//   email_verification            (QUEUE_EMAIL_VERIFICATION)
//   notification_email_welcome   (the welcome bee-queue reused the RMQ queue name)
// NOTE: Bull stores jobs under `bull:<name>` keys in Redis; the name strings
// stay identical so producers/consumers keep meeting in the same queue.
export const QUEUE_EMAIL_VERIFICATION = 'email_verification';
export const QUEUE_EMAIL_WELCOME = 'notification_email_welcome';

// Bull job names (per-queue job identifiers, used by @Process decorators).
export const JOB_EMAIL_VERIFICATION = 'email_verification';
export const JOB_EMAIL_WELCOME = 'notification_email_welcome';
