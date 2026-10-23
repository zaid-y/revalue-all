// Which real services are configured. Without them the app falls back to demo data.
export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
export const SUPABASE_ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";

export const supabaseConfigured = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);

export const PHOTO_BUCKET = "listing-photos";

// Buyer inspection window after the seller ships, before money auto-releases.
export const HOLD_HOURS = 72;
