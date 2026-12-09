# Final Report

## AI Use Tracker

Our AI Use Tracker has been developed as an extension to store data regarding AI use on assignments in CS110. In our app you can look at AI usage statistics for individual students, assignments and across semesters. Each AI detection entry is mapped to a TA with notes and a date. There are also action cards that can be filled out to follow up on entries. These store data relating to the deal of the AI use or resolving of the entry in cases where AI wasn't used or a student came in and explained. These are also included in stats. TA stats will also be included for other TA's or professors to view detailing patterns in their AI use tracking.


## Demo 

Link video.

## Diagrams

ERD and Workflow.

## ERD
![ERD](cs452_final_project_erd.webp)

## Technologies Architecture
![Architecture Diagram](cs452_final_project_architecture.png)
- Are we worried about concurrency/is it realistic for two TAs to be editing a student at once? When does data refresh for other TAs?

## Workflow
![Home&Stats Page](IMG_8765.jpg)
Home and Stats Page UI rough draft drawing
![Action Card](IMG_8766.jpg)
Action card UI rough draft drawing



## What did you learn? (at least 3 key learnings)

### Lacy:

1- I learned a lot thinking through how to account for authentication and FERPA rules. Due to our assignment containing private information we had to rethink how we wanted to store information, how to make the application available to TA's and what all we wanted to take the time to include in our application. I was able to review and solidify my undstanting of RLS policies. Our policies restrict database access to active staff, so someone who is no longer active cannot access our data. We decided to manually add each other into the database because right now you have to be an active member to add other people. After discussion, we decided it would be best to have a manager and a staff role and give the manager the ability to manage these things. They will be in charge of adding new TA's or deleting the old staff members. This would be for the professor. It took some discussion and figuring out how we wanted to really organize the application but we had numerous discussions around security, authentication, and who can view what. It really helped me understand how important these conversations and solidify some other concepts like RSL policies, two-step authentication, etc.


2- 

3- 

---

### Jack:

1-

2-

3-

## Does your project integrate with AI? If yes, describe.

Our project does not integrate with AI. The statistics are pulled from the database not generated with any help of an AI and so is the student information.


## How did you use AI to build your project?


## Why this project is interesting to you

### Lacy:

---

### Jack:


## Explanation of failover strategy, scaling, performance, authentication, concurrency (if applicable)