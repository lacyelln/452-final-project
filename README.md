## Summary
This site is meant to be used by CS 110 TAs to keep track of AI use in students. When a student is caught or suspected of using AI to complete an assignment, TAs must record various information like the assignment, type of AI used (Code completion? Copy paste? Advanced concepts?), how many times they've used it in the past, and more. This helps keep the information centralized and easily accessible/interactable for all the TAs/professors using that information. 


## ERD
![ERD](cs452_final_project_erd.webp)


## Technologies Architecture
![Architecture Diagram](cs452_final_project_architecture.png)
- Are we worried about concurrency/is it realistic for two TAs to be editing a student at once? When does data refresh for other TAs?

## Drawn Out Pictures of UI 
![Home&Stats Page](IMG_8765.jpg)
Home and Stats Page UI rough draft drawing
![Action Card](IMG_8766.jpg)
Action card UI rough draft drawing


## Weekly Goals
- Week of Nov 16-20: 
    - [x] Finish ERD
    - [x] Finish architecture diagram
    - [x] Add tables to database
- Week of Nov 23-27:
    - [🦃] Be thankful
    - [x] Create UI
    - [x] Add the manual stuff from the .sql scripts
    - [x] Manually insert the first staff member(s) (Jack and Lacy)
    - [x] Set up Google SMPT for magic links
    - [x] Set up main page to show results for students and assignments 
    - [x] Create CRUD endpoints (most queries should filter by current semester)
        - [x] Read all students
        - [x] Read one student by full name
            - [x] Read all AI entries for one student
            - [x] Read all actions for one student
        - [x] Read all students for a given section
        - [x] Create student
        - [x] Update student
        - [x] Delete student
        - [x] Create semester
        - [x] Read semesters
        - [x] Update semester
        - [x] Delete semester (only works if not associated with any students)
        - [x] Create student action
        - [x] Update student action
          - [x] Test that you can't do this unless you were the staff member who made it
        - [x] Delete student action
        - [x] Create AI entry
        - [x] Delete AI entry
        - [x] Update AI entry
          - [x] Test that you can't do this unless you were the staff member who made it
        - [x] Create staff member
        - [x] Read all staff
        - [x] Update staff member
        - [x] Delete staff member (only works if not associated with any entries/actions, otherwise just update staff.active = False)
          - [x] Test that setting active=False disallows a staff to sign in (takes 1 hour to refresh)
          - [x] Test that deleting staff removes from `auth.users`
    - [ ] (OPTIONAL) Chrome extension that routes AI grades to the website automatically
    - [ ] (OPTIONAL) Add tables to define allowable homework assignments names (so you don't get nonmatching entries like 'Homework 3b' vs 'HW3B')
- Week of Nov 30 - Dec 4:
    - [x] Add ability to view all students under one staff/section
    - [ ] Add ability to search for parts of entry notes (e.g. "all entries where notes talked about inline code completion")
    - [x] Either a way to filter to only students with actions/entries or a way to see how many actions/entries a student has without expanding their card
    - [x] Add ability to manually insert a student
    - [x] Add ability to manually update a student's info (not just action/entries)
      - [ ] Or ability to remove a student (if they leave the class perhaps)
    - [x] Add stats on stats page
      - [x] Add ability to filter stats (for specific sections/staff/assignments, etc)
    - [ ] (OPTIONAL) Add canvas integration to automatically send emails when you flag someone
      - [ ] Integrate this with the extension as well
    - [] (OPTIONAL) Either change view or add optional "timeline" view to see entries/actions for a student together on a timeline
    - [ ] (OPTIONAL) Add 'role' column to `staff` table to specify and sort between TAs and Professor staff members
      - [ ] Stricter allowances on who can add/delete/edit other staff?
    - [ ] Do everything at once
    - [ ] Add TA stats
    - [ ] Add a check so two TA's can't add an entry for one student on the same student (incase there is a miscommunication) -> each student gets one entry per assignment
    - [ ] A staff/admin page to manage TA's and view TA stats (maybe they can determine whether TA stats are available for everyone else or not)
    - [ ] Seed data and test
    - [ ] PRESENT ON DEC 2
    

## Info for presentation day
- What you learned
- What technologies were used
- Demo if possible


## Authentication Route
### Signing Up
When you get the extension/website (depending on how we end up doing it) you must sign in through OAuth (using your BYU email). An existing staff member adds you to the `staff` table with your email. When you attempt to sign in, it checks if the email you provided matches a row in `staff` and also checks that `staff.active` is true. This is so that old TAs (who still exist in `staff`) cannot rejoin after being removed. If that check returns true, it grants you a JWT that is saved in your browser and marks you as "authenticated", adds an entry for you in the supabase `auth.users` table, and updates `staff.user_id` to match `auth.users.id`. If your email is not approved, you are rejected and a row is NOT added to `auth.users`. 

### CRUD Operations
Every table has RLS activated, which denies any CRUD operations by default. RLS policies are what opens this up to conditionally grant access. Every time an API call is made to read or write the database, an RLS policy compares a UUID within your JWT against the ids in `auth.users`. 
