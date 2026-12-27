/**
 * Whether an endpoint belongs to a browser's own push service. The sender posts to endpoints from the server, so
 * anything else (an internal address, someone's own server) is refused. Kept in step with private.is_push_service.
 */
export function isPushService(endpoint: string) {
  return /^https:\/\/(fcm\.googleapis\.com|([a-z0-9-]+\.)*push\.services\.mozilla\.com|([a-z0-9-]+\.)*push\.apple\.com|([a-z0-9-]+\.)*notify\.windows\.com)\//.test(endpoint);
}
