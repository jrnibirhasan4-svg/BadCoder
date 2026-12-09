-- BAD CODER - Supabase Storage bucket
-- Keep this bucket private. Server-side code creates signed upload/download URLs.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'badcoder-files',
  'badcoder-files',
  false,
  209715200,
  array[
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'text/plain',
    'image/jpeg',
    'image/png',
    'image/webp',
    'application/zip',
    'application/vnd.rar',
    'audio/mpeg',
    'audio/wav',
    'application/vnd.ms-powerpoint',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  ]
)
on conflict (id) do update
set public = false,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;
