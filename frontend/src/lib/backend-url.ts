const LOCAL_BACKEND_URL = 'http://localhost:5000';

function trimTrailingSlash(value: string): string {
  return value.replace(/\/$/, '');
}

/** Resolve the backend URL for browser and server-side requests. */
export function backendBaseUrl(): string {
  const configured = process.env.NEXT_PUBLIC_API_BASE_URL;
  if (configured) return trimTrailingSlash(configured);

  if (process.env.NODE_ENV !== 'production') return LOCAL_BACKEND_URL;
  if (typeof window !== 'undefined') return '/_/backend';

  const serviceUrl = process.env.BACKEND_URL;
  if (serviceUrl) return trimTrailingSlash(serviceUrl);

  const deploymentHost = process.env.VERCEL_URL;
  if (deploymentHost) return `https://${deploymentHost}/_/backend`;

  return LOCAL_BACKEND_URL;
}
