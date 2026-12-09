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


2- I got more experience with Supabase. In other applications I have always been able to update tables or verify data is going into my database just through the terminal. In this application I had to actually go into Supabase and verify table additions or real entries were actually being saved in the database and not just temporarily on the front end. I used the Supabase SQL Editor which gave me more experience understanding the queries I was using and validating the output. 


3- This application was really good to understand how important it is to design in mind for the users and how little of details need to be discussed when you're working on the same application as another developer. Jack and I had some issues communicating exactly what we were working on at the beginning, so a few times I either over wrote his work or he overwrote mine or we were both working on the same thing. We also had differing images of how the website would look in our heads so we had to take time together to sit and draw it out and draw how we wanted the information flow (can be seen in the workflow^). I think this was really valuable and helped me practice communicating my ideas and designs. In the end a lot of things have been redone multiple times because what's easiest for the user might not be what's easiest to code and we couldn't get a good feel for how certain things would appear (like the stats page) until we started implementing ones we wanted to see, and had to make adjustments. 

---

### Jack:

1-

2-

3-

## Does your project integrate with AI? If yes, describe.

Our project does not integrate with AI. The statistics are pulled from the database not generated with any help of an AI and so is the student information.


## How did you use AI to build your project?

### Lacy:


---

### Jack: 


## Why this project is interesting to you

### Lacy:

---

### Jack:


## Explanation of failover strategy, scaling, performance, authentication, concurrency (if applicable)