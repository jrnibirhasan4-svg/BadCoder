-- Add short, human-readable share URLs while retaining the secret token internally.
ALTER TABLE public.shares ADD COLUMN IF NOT EXISTS slug text;

-- Preserve every existing share link by assigning a short alias.
UPDATE public.shares
SET slug = lower(substr(token, 1, 12))
WHERE slug IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS shares_slug_unique_idx
  ON public.shares (slug)
  WHERE slug IS NOT NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'shares_slug_format_chk'
      AND conrelid = 'public.shares'::regclass
  ) THEN
    ALTER TABLE public.shares
      ADD CONSTRAINT shares_slug_format_chk
      CHECK (slug IS NULL OR slug ~ '^[a-z0-9][a-z0-9_-]{2,31}$');
  END IF;
END $$;
