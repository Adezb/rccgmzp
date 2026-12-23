const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isConfiguredPushValue(
  value: string | undefined
): value is string {
  if (!value) return false;
  const trimmed = value.trim();
  if (!trimmed) return false;
  if (
    trimmed.startsWith("your-") ||
    trimmed.startsWith("your_") ||
    (trimmed.startsWith("os_") && trimmed.includes("replace")) ||
    trimmed.includes("replace-with-") ||
    trimmed === "00000000-0000-0000-0000-000000000000"
  ) {
    return false;
  }
  return true;
}

/**
 * Returns the validated public OneSignal App ID UUID when configured, or null.
 * Uses direct property access on NEXT_PUBLIC_ONESIGNAL_APP_ID so Next.js inlines it in client bundles.
 */
export function getOneSignalPublicAppId(): string | null {
  const raw = process.env.NEXT_PUBLIC_ONESIGNAL_APP_ID;
  if (!isConfiguredPushValue(raw)) {
    return null;
  }
  const trimmed = raw.trim();
  return UUID_REGEX.test(trimmed) ? trimmed : null;
}
