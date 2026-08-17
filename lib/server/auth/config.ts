function required(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`Missing required server environment variable: ${name}`);
  return value;
}

export function getAdminEmails() {
  return new Set(required("ADMIN_EMAILS").split(",").map((email) => email.trim().toLowerCase()).filter(Boolean));
}

export function getBackendConfig() {
  return {
    backendUrl: required("BACKEND_URL").replace(/\/+$/, ""),
    authIssuerSecret: required("AUTH_ISSUER_SECRET"),
  };
}

export function getEmailConfig() {
  return { emailUser: required("EMAIL_USER"), emailAppPassword: required("EMAIL_APP_PASSWORD") };
}
