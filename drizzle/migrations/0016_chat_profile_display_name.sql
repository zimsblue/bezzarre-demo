ALTER TABLE public.profiles ADD COLUMN display_name text;
UPDATE public.profiles SET display_name = initcap(split_part(email,'@',1)) WHERE display_name IS NULL AND email IS NOT NULL;