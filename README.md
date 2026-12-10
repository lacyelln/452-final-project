## Summary
This site is meant to be used by CS 110 TAs to keep track of AI use in students. When a student is caught or suspected of using AI to complete an assignment, TAs must record various information like the assignment, type of AI used (Code completion? Copy paste? Advanced concepts?), how many times they've used it in the past, and more. This helps keep the information centralized and easily accessible/interactable for all the TAs/professors using that information. 


## ERD
![ERD](docs/erd.webp)


## Technologies Architecture
![Architecture Diagram](docs/architecture-diagram.png)
- Are we worried about concurrency/is it realistic for two TAs to be editing a student at once? When does data refresh for other TAs?

## Drawn Out Pictures of UI 
![Home&Stats Page](docs/whiteboard-home-and-stats-wireframes.jpg)
Home and Stats Page UI rough draft drawing
![Action Card](docs/whiteboard-action-card-and-ta-stats.jpg)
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
    - [x] (OPTIONAL) Add tables to define allowable homework assignments names (so you don't get nonmatching entries like 'Homework 3b' vs 'HW3B')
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
    - [x] (OPTIONAL) Either change view or add optional "timeline" view to see entries/actions for a student together on a timeline
    - [x] (OPTIONAL) Add 'role' column to `staff` table to specify and sort between TAs and Professor staff members
      - [ ] Stricter allowances on who can add/delete/edit other staff?
    - [x] Do everything at once
    - [x] Add TA stats
    - [ ] Add a check so two TA's can't add an entry for one student on the same student (incase there is a miscommunication) -> each student gets one entry per assignment
    - [ ] A staff/admin page to manage TA's and view TA stats (maybe they can determine whether TA stats are available for everyone else or not)
    - [x] Seed data and test
    - [x] PRESENT ON DEC 2
- Week of Dec 7-10:
    - [ ] Research FERPA (and BYU specific rules) more
    - [x] Research Supabase uptime and how they handle database failure (backups?)
    - [x] (OPTIONAL) Implement audit log/ edit history if staff A creates an entry/action and staff B edits it. 

