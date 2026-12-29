-- When an entry was last edited, and by whom, shown when it's opened to edit. Null until its first
-- edit; the editor's id goes null if they delete their account, as created_by does.

ALTER TABLE public.timeline_entries
  ADD COLUMN edited_at timestamptz,
  ADD COLUMN edited_by uuid REFERENCES auth.users (id) ON DELETE SET NULL;
