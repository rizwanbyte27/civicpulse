-- Example only: how to make someone an officer or admin.
-- New sign-ups are always citizens. After a person has signed up and confirmed
-- their email, change their role here. Replace the email and department name.

UPDATE public.users
SET role = 'officer',
    department_id = (SELECT id FROM public.departments WHERE name = 'Electrical')
WHERE email = 'officer.email@example.com';

-- UPDATE public.users SET role = 'admin' WHERE email = 'admin.email@example.com';

-- Already have demo officers in the table? Instead of the above, add their row
-- by email before they sign up; the API links the row to their login once their
-- email is confirmed.
