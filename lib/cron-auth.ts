/** Vercel sends this header to scheduled routes when CRON_SECRET is set. Without a secret, every call is refused. */
export function isCronRequest(request: Request): boolean {
  const secret = process.env.CRON_SECRET;
  return Boolean(secret) && request.headers.get("authorization") === `Bearer ${secret}`;
}
