# Supabase security review notes

This document records database security work that remains outside the current code change. No Supabase policies, schema, RPCs, or storage configuration were inspected or changed.

The browser uses the Supabase publishable key. That key is intended to be public; it does not grant authorization by itself. Every query and mutation from the browser must be constrained by Supabase grants and Row Level Security (RLS). The role checks and conditional UI in this app are for navigation and user experience only and can be bypassed by a direct API request.

Before deployment, review the actual project configuration and verify:

- RLS is enabled for `profiles`, `classes`, and `class_members`.
- Users can read only their own profile. Students cannot set their own role; teacher and admin roles are assigned through a trusted process.
- Teachers can create and manage only classes they own. Students can read only classes they belong to. Admin access is explicitly defined.
- Membership reads are limited to the signed-in student's rows or authorized class teachers/admins. Membership insertion is performed only by the validated `join_class_by_code` function.
- The `join_class_by_code` function derives the user from `auth.uid()`, checks the role and class code, enforces the intended multi-class behavior, and uses qualified column references to avoid the reported ambiguous `class_id` error (`SQLSTATE 42702`). Review its `SECURITY INVOKER`/`SECURITY DEFINER` setting and grants carefully; if it is `SECURITY DEFINER`, pin a safe `search_path` and restrict execute privileges.
- Class codes are treated as join credentials. Decide which roles may read them and avoid returning them to other users unnecessarily.
- Course file operations now use the existing `courses.file_path` field and the configured `course-files` bucket. The frontend never calls `getPublicUrl`; downloads request a 60-second signed URL through the authenticated Supabase client. This does not prove the bucket is private or its policies are correct.
- Any uniqueness constraints support one membership per `(student_id, class_id)` while allowing a student to join multiple classes. Do not enforce a single class per student if multi-class membership is intended.

These are verification requirements, not claims that the current database meets them. Obtain and review the deployed policies and function definition before treating authorization or multi-class joining as secure and complete.

## Courses and Storage policy checks

The frontend assumes the manually-created `public.courses` columns and `class_id/course_id/filename` object path convention supplied for this project. No schema or policy changes were made.

Verify the deployed policies before relying on these operations:

- Course `SELECT` permits students to read rows only when `class_members.student_id = auth.uid()` for the row's `class_id`, and teachers to read rows for classes whose `teacher_id = auth.uid()`.
- Course `INSERT` requires `teacher_id = auth.uid()` and a `class_id` owned by that teacher. Course `UPDATE` and `DELETE` must likewise be limited to the owning teacher. The app's client role checks are UX only.
- The `course-files` bucket is private. Storage `INSERT` allows a teacher to upload under the matching owned class/course path. Storage `SELECT` allows only a member student or the owning teacher to create a signed download URL for a file attached to that course.
- Storage `DELETE` allows only the owning teacher to clean up files. Replacement uploads use a new unique path, update `courses.file_path` first, and then remove the prior object. Course deletion removes the database row first and then attempts Storage cleanup.
- Signed URL creation relies on Storage object `SELECT` authorization at creation time. A signed URL is a temporary bearer link valid for 60 seconds; it is not a public bucket URL.

If a Storage upload succeeds but the course row update fails, the client attempts to remove the new object. If that cleanup or a later old-file cleanup is denied, the UI reports the possible orphaned object; an administrator may need to inspect Storage. If the deployed policies do not support these operations, the corresponding feature will fail safely with a user-facing error. These policy behaviors were not tested against the live project.
