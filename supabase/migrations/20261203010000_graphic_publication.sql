-- Save publication per graphic instead of hiding an entire asset category.
-- Existing visitor output is preserved; newly approved dividers can be published.
ALTER TABLE public.gym_elements ADD COLUMN is_public boolean NOT NULL DEFAULT true;

UPDATE public.gym_elements SET is_public = false
WHERE lower(trim(element_type)) = 'divider'
   OR (coalesce(trim(display_name), '') = ''
       AND svg_data ~* '/gym-logos/[a-f0-9-]+-banner-0\.[0-9]+\.(png|gif)$');

COMMENT ON COLUMN public.gym_elements.is_public IS
  'Include in visitor graphics and kit exports. False preserves the asset in the owner inventory; it does not revoke a public file URL.';
