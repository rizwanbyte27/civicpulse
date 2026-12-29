-- NOT APPLIED. Run this in the Supabase SQL editor only after you've reviewed it.
--
-- Turns on Row Level Security for every CivicPulse table, with no policies.
-- Result: the public "anon" key in the browser can no longer read or change
-- any row directly. The Django API still works, because it connects with the
-- database password as the table owner, which RLS does not block.
-- The React site never reads these tables directly (it only uses Supabase for
-- login and photo upload), so nothing on the site breaks.

ALTER TABLE public.departments    ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.users          ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.issues         ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.assignments    ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.status_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.resolutions    ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.feedback       ENABLE ROW LEVEL SECURITY;
