-- The private bucket for uploaded PDFs, and who may touch it.
--
-- Paths are {user_id}/{review_id}/{document_id}.pdf, so the first folder is the owner.
-- The owner can read and delete their own files. Uploads are written by server code only
-- (service_role bypasses these policies): the server checks the quota, the size and the
-- page count first, so a user cannot fill the bucket by calling the storage API directly.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('pdfs', 'pdfs', false, 20971520, array['application/pdf'])
on conflict (id) do update set public = false, file_size_limit = 20971520, allowed_mime_types = array['application/pdf'];

create policy "pdfs: owner can read" on storage.objects for select to authenticated
  using (bucket_id = 'pdfs' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "pdfs: owner can delete" on storage.objects for delete to authenticated
  using (bucket_id = 'pdfs' and (storage.foldername(name))[1] = (select auth.uid())::text);
