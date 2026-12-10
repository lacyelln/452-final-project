# Final Report

## AI Use Tracker

Our AI Use Tracker has been developed as an extension to store data regarding AI use on assignments in CS110. In our app you can look at AI usage statistics for individual students, assignments and across semesters. Each AI detection entry is mapped to a TA with notes and a date. There are also action cards that can be filled out to follow up on entries. These store data relating to the deal of the AI use or resolving of the entry in cases where AI wasn't used or a student came in and explained. These are also included in stats. TA stats will also be included for other TA's or professors to view detailing patterns in their AI use tracking.

## Demo

Download: [Demo video](demo_movie.mov)

Google drive link: https://drive.google.com/drive/folders/13fAWyq640K2RLgCPGWSDcbt97Jjc826o?usp=sharing

## Diagrams

**ERD**

![ERD](docs/erd.webp)

**Technologies architecture**

![Architecture Diagram](docs/architecture-diagram.png)

**Workflow** (UI rough drafts)

![Home&Stats Page](docs/whiteboard-home-and-stats-wireframes.jpg)

Home and Stats Page UI rough draft drawing

![Action Card](docs/whiteboard-action-card-and-ta-stats.jpg)

Action card UI rough draft drawing

## What did you learn? (at least 3 key learnings)

### Lacy

1- I learned a lot thinking through how to account for authentication and FERPA rules. Due to our assignment containing private information we had to rethink how we wanted to store information, how to make the application available to TA's and what all we wanted to take the time to include in our application. I was able to review and solidify my undstanting of RLS policies. Our policies restrict database access to active staff, so someone who is no longer active cannot access our data. We decided to manually add each other into the database because right now you have to be an active member to add other people. After discussion, we decided it would be best to have a manager and a staff role and give the manager the ability to manage these things. They will be in charge of adding new TA's or deleting the old staff members. This would be for the professor. It took some discussion and figuring out how we wanted to really organize the application but we had numerous discussions around security, authentication, and who can view what. It really helped me understand how important these conversations and solidify some other concepts like RSL policies, two-step authentication, etc.

2- I got more experience with Supabase. In other applications I have always been able to update tables or verify data is going into my database just through the terminal. In this application I had to actually go into Supabase and verify table additions or real entries were actually being saved in the database and not just temporarily on the front end. I used the Supabase SQL Editor which gave me more experience understanding the queries I was using and validating the output.

3- This application was really good to understand how important it is to design in mind for the users and how little of details need to be discussed when you're working on the same application as another developer. Jack and I had some issues communicating exactly what we were working on at the beginning, so a few times I either over wrote his work or he overwrote mine or we were both working on the same thing. We also had differing images of how the website would look in our heads so we had to take time together to sit and draw it out and draw how we wanted the information flow (can be seen in the workflow^). I think this was really valuable and helped me practice communicating my ideas and designs. In the end a lot of things have been redone multiple times because what's easiest for the user might not be what's easiest to code and we couldn't get a good feel for how certain things would appear (like the stats page) until we started implementing ones we wanted to see, and had to make adjustments.

---

### Jack

1- One of the most fun parts of the project was dealing with authorization. Since student grades and personal information are protected by FERPA, I wanted to ensure that only authorized staff could access it. Getting to research RLS policies and triggers, authorization emails, the `auth.users` table, JWTs (authenticated or anon) and more was a super fun part of this project for me.

2-Another big learning point was database security. I did a lot of research into the different API keys and passwords that Supabase projects use and did a lot of talking back and forth with Claude to determine what should be hidden or not. Trying to figure out how to share a database password without it being leaked via AI, git history, or JavaScript bundling was a really interesting rabbit hole.

3-Designing a scalable schema using the ERD was a big learning goal of mine. I spent quite a few hours up front and throughout asking myself questions about what kind of operations I would want to do, what data I would want to see, and how easy it would be to extend certain entities later on. These questions helped me continously redevelop our schema to be what it is now. 

## Does your project integrate with AI? If yes, describe.

Our project does not integrate with AI. The statistics are pulled from the database not generated with any help of an AI and so is the student information.

## How did you use AI to build your project?

### Lacy

I used AI in a variety of ways. I asked a lot of questions about Supabase, set up and figuring out the best way to add something to an already build database. AI generated seed user data for us as well. AI did a lot of the little UI fixes for us. We designed how we wanted it to look and thanks to AI were able to see it quickly and then decide if we liked it or wanted to change it. AI handled some of the button work for me and helped me generate queries to find out if the data I changed was really being saved in Supabase or not. After having AI help generate code I would also use it to explain what it just did to verify it followed instructions and built new additions using the right variables and saving in the right places.

---

### Jack

Besides actually generating the code for the project, a big use of AI for me was going back and forth asking questions about how different concepts like database security and authentication/authorization worked. Code generation helped speed up the project and protype different ideas quickly, while using AI as a tutor is what really helped me learn from the project. When building non-UI things that I wasn't familiar with (like RPC functions) I also would have AI write it, then read them myself and asked questions about how they worked or why it did things a certain way, which both elevated my learning, and also helped prompt AI better to get results that aligned more with what I actually wanted the code to do.

## Why this project is interesting to you

### Lacy

This project is interesting to me because it has a real use. I was a CS TA and the only reason I was happy to discontinue was because of student AI misuse. It was really disheartening to see when that was my whole purpose for working there, to help students understand how to write code. (Other than AI use I loved being a TA). When I was working there we were still trying to figure out how to best keep track of AI use and what to do about it when it happened. At first we just flagged it and didn't change their grades, and then each semester the professors have been trying new approaches. Building something to keep all of the data secure, easy to access, and review has real benefits to understanding what to do to lower the AI use. Perhaps certain assignments are too hard, or certain units, or certain professors, or certain TA's love grading harshly on AI, but being able to see any trends can help adjust curriculum or teaching so we can do our part as well. It also keeps track of how many students are using it through the whole class and not learning anything or if there are any students who only used it once and came in and tried to work it out with a TA. Keeping track of the "actions" and the "entries" also helps speak for the student and help TA's understand the history they're coming to us with. It was also a relatively simple project that could help solidify my skills and help me gain more experience with app development and practical skills that will be useful to my career as a software engineer.

---

### Jack

This project was interesting because it addressed a problem that I myself had as a TA. We currently keep track of data in a massive google sheet with a loose schema and no data validation. Working on this project helped me explore ways we might improve our data collection as TAs and better analyze how students were using AI. Not only does this help collect the data, but by making it more readable, it may help us address assignments that are particularly difficult, TAs that grade especially harshly, etc such that we can make the course more successful.

## Explanation of failover strategy, scaling, performance, authentication, concurrency (if applicable)

- **Failover strategy:** There isn't any failover strategy in place.
- **Scaling:** Since our project is based on Supabase, it's really easy to scale just by adding more storage/egress to the project to allow for more staff/students/semesters, etc.
- **Performance:** Performance wasn't ever an issue for data fetching or rendering. Because the nature of our project only needs 10-20 staff entities, and a max of about 600 students per semester, there isn't enough possible data points to run into performance issues. I suspect that if almost every student used AI and was flagged for it on almost every assignment, and that had happend for many semester, then perhaps the database would fill to the point of slow CRUD operations. My solution to this would just be some sort of cache or archive such that we can keep more current semester close by for CRUD since semesters that occured a long time ago are almost never accessed.
- **Authentication:** When you get the extension/website (depending on how we end up doing it) you must sign in through OAuth (using your BYU email). An existing staff member adds you to the `staff` table with your email. When you attempt to sign in, it checks if the email you provided matches a row in `staff` and also checks that `staff.active` is true. This is so that old TAs (who still exist in `staff`) cannot rejoin after being removed. If that check returns true, it grants you a JWT that is saved in your browser and marks you as "authenticated", adds an entry for you in the supabase `auth.users` table, and updates `staff.user_id` to match `auth.users.id`. If your email is not approved, you are rejected and a row is NOT added to `auth.users`.

  Every table has RLS activated, which denies any CRUD operations by default. RLS policies are what opens this up to conditionally grant access. Every time an API call is made to read or write the database, an RLS policy compares a UUID within your JWT against the ids in `auth.users`.
- **Concurrency:** Concurrency wasn't super applicable for this application. We weren't worried about any TA ever trying to perform operations on the same data entity at the same time since that hasn't ever happened with our current system. 