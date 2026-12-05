/** The Business columns GET and POST /me/business return (`businessSchema`). */
export const BUSINESS_FIELDS = {
  id: true,
  name: true,
  type: true,
  locale: true,
  timezone: true,
  region: true,
} as const;
