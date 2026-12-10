# Web app

React + TypeScript (Vite) front end for the AI Use Tracker. It talks directly to Supabase; there is no backend of our own.

To run you have to fill in VITE_SUPABASE_ANON_KEY in your own `.env` file
```
npm install
npm run dev            # http://localhost:5173
```

The signed-in navigation has Home, Assignment Stats, and TA Stats pages. Assignment Stats
shows AI entries or actions by lecture section, lab section, or attendance, and AI entries
by assignment. Breakdowns count distinct students and can be filtered by date range,
lecture and lab sections, and online/in person. Pick an assignment to see its entries.
TA Stats lists every
staff member with their entry and action counts. Clicking a navigation item resets that
page, including unsaved form content, while keeping the selected semester.

On Home, search students by name or Net ID within the selected semester, or leave
the search empty to list students. After a search, use **Choose student** to display
one student. Their AI-use homework entries and submission links appear below;
use **View entry** to see the submitted details.
The selected student's AI Entries and AI Actions counts follow the selected semester,
or include all semesters when that option is selected.
Use **Add AI Entry** or **Add AI Action** to save a record for the selected student.
For an AI entry, choose an assignment type and enter its positive number (except for Final
Exam). Existing numbered `HW` and `Homework` names are grouped together in assignment stats.
These forms require the `create_entry` and `create_action` SQL functions; the
database records the signed-in staff member automatically.

In the Testing tab (hidden unless enabled in Authenticated.tsx), create, update, and delete AI entries by searching for a student
by name and selecting the student. For updates and deletes, also select the entry.
Student options include the Net ID and semester to distinguish similar names.
These operations require the matching `create_entry`, `update_entry`, and
`delete_entry` SQL functions to be applied to Supabase (see `database/rpc/README.md`).
The database permits only an entry's author to update it; active staff may delete entries.

## How sign-in works

Only staff can use the site. Staff sign in with a one-time code emailed to their BYU address (no passwords).

```mermaid
sequenceDiagram
    actor TA
    participant App as React app
    participant Auth as Supabase Auth
    participant DB as Postgres
    participant Mail as Gmail SMTP

    TA->>App: enter BYU email
    App->>Auth: signInWithOtp(email)
    Auth->>DB: before-user-created hook: is this email in the staff table (with staff.active = True)?
    DB-->>Auth: yes / no (no rejects with "not permitted")
    Auth->>DB: create auth.users row, trigger links staff.user_id
    Auth->>Mail: send code
    Mail-->>TA: email with 8-digit code
    TA->>App: enter code
    App->>Auth: verifyOtp(email, code)
    Auth-->>App: session (JWT + refresh token)
    App->>DB: queries carry the JWT
    DB-->>App: rows allowed by RLS (is_active_staff)
```

Codes are sent from `cs110.aiflagtracker@gmail.com` and often land in Junk Email in Outlook.

