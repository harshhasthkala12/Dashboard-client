function required(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`Missing required server environment variable: ${name}`);
  return value;
}

export function getAdminEmails() {
  return new Set(required("ADMIN_EMAILS").split(",").map((email) => email.trim().toLowerCase()).filter(Boolean));
}

const developmentBackendUrl = "http://127.0.0.1:5000";

export class BackendConfigError extends Error {
  constructor(public readonly code: string, message: string) {
    super(message);
    this.name = "BackendConfigError";
  }
}

export function getBackendConfig() {
  const configuredUrl = process.env.BACKEND_URL?.trim();
  const value = configuredUrl || (process.env.NODE_ENV === "development" ? developmentBackendUrl : undefined);
  if (!value) {
    throw new BackendConfigError("BACKEND_URL_MISSING", "Set BACKEND_URL to the NestJS base URL.");
  }

  const url = URL.canParse(value) ? new URL(value) : undefined;
  if (!url || !/^https?:\/\/[^/\\]/i.test(value) || url.username || url.password || /[?#\\\s]/.test(value)) {
    throw new BackendConfigError(
      "BACKEND_URL_INVALID", "BACKEND_URL must be an absolute HTTP(S) base URL without credentials, a query, or a fragment.",
    );
  }

  const authIssuerSecret = process.env.AUTH_ISSUER_SECRET?.trim();
  if (!authIssuerSecret) {
    throw new BackendConfigError("BACKEND_ISSUER_SECRET_MISSING", "Set the server environment variable AUTH_ISSUER_SECRET.");
  }
  return {
    backendUrl: url.href.replace(/\/+$/, ""),
    authIssuerSecret,
  };
}

export function getEmailConfig() {
  return { emailUser: required("EMAIL_USER"), emailAppPassword: required("EMAIL_APP_PASSWORD") };
}
