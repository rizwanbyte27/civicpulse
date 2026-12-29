-- NOT APPLIED. Run this in the Supabase SQL editor only after you've reviewed it.
--
-- Creates the "issue-photos" storage bucket for report and resolution photos.
-- * Anyone can view a photo by its link (so the map and dashboards can show it).
-- * Only JPG, PNG and WebP images up to 5 MB are accepted.
-- * A logged-in person can only upload into their own folder: <their user id>/...
--   The API checks that every photo link it saves points into the uploader's folder.

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('issue-photos', 'issue-photos', true, 5242880, ARRAY['image/jpeg', 'image/png', 'image/webp'])
ON CONFLICT (id) DO NOTHING;

CREATE POLICY "Users upload photos to their own folder"
ON storage.objects FOR INSERT TO authenticated
WITH CHECK (
  bucket_id = 'issue-photos'
  AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
);
