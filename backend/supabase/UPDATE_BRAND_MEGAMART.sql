-- Update live store branding to Mega Mart
UPDATE public.store_settings
SET
  store_name = 'Mega Mart',
  logo_url = 'https://mymegamart.vercel.app/logo.png',
  support_email = 'support@megamart.in',
  updated_at = NOW();
