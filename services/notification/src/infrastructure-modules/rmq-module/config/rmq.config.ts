// Queue names on the DEFAULT exchange (no app_exchange binding — the legacy
// service asserted them with assertQueue only and producers publish directly
// to the queue). Names are contract: producers (auth OTP flow, planned) send
// straight to these queues.
export const RMQ_QUEUE_EMAIL_VERIFICATION = 'notification_email_verification';
export const RMQ_QUEUE_EMAIL_WELCOME = 'notification_email_welcome';

export const RMQ_APP_ID = 'notification.api';
