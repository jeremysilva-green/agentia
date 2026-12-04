// Columns of agent_profiles / profiles that anyone may read. Migration 0088
// enforces the same lists in the database (column grants for anon and
// authenticated), so a `select("*")` on either table from a user client now
// fails. Private columns (RUC, CI, billing address, SIFEN codes, payment
// fields) are read only server-side with the service client, after checking
// the logged-in user owns the row.
export const PUBLIC_AGENT_PROFILE_COLUMNS =
  "id, slug, bio, city, cover_image_url, brand_name, logo_url, is_active, created_at, updated_at";
