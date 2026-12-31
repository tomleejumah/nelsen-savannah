# School management, CBC, AI assistant, and visual dashboards

This is a research roadmap. Product work starts after this document is accepted.

Nelsen Savannah already runs courses, quizzes, assignments, certificates, live sessions, mentoring, school chat, and course payments. A Kenyan school also needs the daily classroom record: who is in which class, what the teacher planned, what happened in the lesson, how each learner is progressing against CBC strands, and what the parent can see. That is the gap this roadmap closes.

Safaricom Zuri is a customer-care assistant. The in-app assistant here is a school helper for learners, teachers, and parents. The closest Kenyan product analogue is iFunza’s Professor Hoot, which tutors CBC subjects in English, Kiswahili, and Sheng.

## What to borrow, and what to do better

| System | What Kenyan schools already expect | What Nelsen should take | Where Nelsen should be stronger |
|---|---|---|---|
| [Kurasa Workspace](https://mykurasa.com/products/workspace/) | Plan, teach, assess. Schemes, CBC lesson plans, register, formative indicators scored 1–4, reports, parent communication, leader views | The Plan–Teach–Assess loop. A lesson plan tied to strand and substrand. Parent visibility of the same record the teacher keeps. Learners who score low become a support list | Mentoring, live learning, payments, and one record across Android and web. AI that drafts from the school’s own scheme and strand, then waits for the teacher to accept it. Kurasa’s own pages still mark some teach-mode and timetable chaining as in development, so Nelsen should ship a smaller loop that teachers can finish |
| [Zeraki Analytics](https://www.zeraki.app/zeraki-analytics) | Phone attendance, phone mark entry, bulk parent SMS, PDF report forms, parent access to results and fee balance | Fast class entry on a phone. Parent results and fee balance that open from the same account | CBC strand grids, not only exam marks. Charts that show the strand, the class, and the learner together |
| [iFunza / Professor Hoot](https://student.ifunza.com/) | 24/7 CBC tutor, English and Kiswahili, progress memory, parent visibility, teacher lesson-plan help, weekly insights | A named in-app tutor with CBC guardrails. Teacher drafts for lesson plans. Parent-safe explanations | The tutor answers from this school’s lesson, course, and approved notes. It does not invent a parallel curriculum |
| [KICD / MoE professional documents](https://kicd.ac.ke/) | Scheme of work, lesson plan, record of work, progress record, IEP | The official document set, in the order teachers already prepare them | Generate the next document from the previous one, so a lesson plan starts from the scheme row for that week |
| [KEMIS](https://kemis.go.ke/) | Learner UPI, birth-certificate entry number, parent contacts, special needs, mobility | Store the identifiers schools already submit. Export a clean learner file | Keep KEMIS as the national register. Nelsen is the school’s working system |
| eSchool Nexus and similar Kenyan report-card tools | Class grid of EE / ME / AE / BE, comment bank, PDF report card, release to parents | Whole-class rubric grid, bilingual comments, draft-then-release | Show the grid as a heatmap on the dashboard, and let a parent see the released card on the phone |

Borrowed ideas stay small. Kurasa’s loop, Zeraki’s phone entry and parent SMS, and Professor Hoot’s bilingual tutor are enough. The product difference is one school record that already includes mentoring, live classes, and payments, plus an assistant that cannot see a child’s private data unless the school has a paid, no-training AI tier.

## 1. In-app assistant and the free AI choice

### What exists today

Android still has a Gemini call in `ChatRepository.sendToGemini`. It uses `gemini-2.5-flash-lite`, sends only the latest message, and has no system prompt, school context, or conversation history. Opening an AI room shows “AI chat is unavailable for now”. Web and the API have no assistant.

Google’s model list, checked on 31 December 2026, says `gemini-2.5-flash` requests are routed to `gemini-3.5-flash-lite`. `gemini-2.5-flash-lite` is still served for projects that already used the 2.5 models. New work should use `gemini-3.5-flash-lite`.

### Free options

Official prices were read from Google, Firebase, and Cloudflare on 31 December 2026. Daily request caps are not printed as a guaranteed public table. AI Studio’s rate-limit page for the project is the number that counts. Third-party readings in December 2026 reported about 15 requests a minute and 500 requests a day for Flash-Lite on one free project. Treat that as a warning, not a promise.

| Option | Cost to start | Fits this app? | Limit to plan for |
|---|---|---|---|
| **Gemini 3.5 Flash-Lite** through Firebase AI Logic or the Gemini Developer API | Free on the Gemini free tier. Firebase project can stay on Spark. No card required to start | Yes. Android already uses Firebase AI | Free-tier prompts may be used to improve Google products. Do not send learner names, UPIs, parent phones, health notes, or fee balances |
| Gemini 3.1 Flash-Lite | Also free of charge on the free tier | Yes, as a fallback model | Same free-tier data rule |
| Gemini 3.8 Flash | Free tier exists, but capacity is tighter | Use only when a teacher draft needs a stronger model | Confirm the project limit in AI Studio before relying on it |
| Cloudflare Workers AI | 10,000 Neurons a day on the free Workers plan, reset at 00:00 UTC. Llama 3.2 3B is the cheap instruct model | Yes, called from the API, not from the phone | Good backup when Gemini is rate-limited. Smaller models are weaker at Kiswahili tutoring than Flash-Lite |
| Groq free plan | Free, but December 2026 cuts left about 100 requests a day per organization | Too small for a school | Do not build the assistant on this |
| Gemini for Education | Free for a school that signs up for Google Workspace for Education | Useful as a staff tool at gemini.google.com | It is Google’s app. It does not become the in-app Nelsen assistant, and it does not give our API a free no-training key |
| Safaricom Zuri | Not an education model we can embed | No | Do not integrate |

**Recommendation:** use **Gemini 3.5 Flash-Lite** as the free in-app model. Keep Cloudflare Workers AI as the free backup on the server. Move the call off the phone before learners use it, so the API can set the prompt, keep history, enforce a daily cap, and strip personal data. Stay on the free tier for a pilot of a few classrooms. Before a whole school uses it, either remove personal data from every prompt or pay for the Gemini tier whose terms say content is not used to improve Google products.

Paid Flash-Lite is inexpensive if the free cap is hit: Google’s pricing page lists Gemini 3.5 Flash-Lite at $0.30 per million input tokens and $2.50 per million output tokens. A short tutoring reply is a fraction of a cent. The first cost problem is the free daily cap, not the paid token price.

### What the assistant should do

Name it in the product, the way Zuri is named. Until a name is chosen, call it the Nelsen assistant in this roadmap.

Learner:

- Explain the current lesson in English or Kiswahili, at the learner’s grade.
- Quiz the learner on the strand the class is covering.
- Point to the course, assignment, or mentor the learner already has in Nelsen.
- Refuse exam cheating, personal data, and anything outside schoolwork. Hand off to a teacher or mentor.

Teacher:

- Draft a lesson plan from a scheme-of-work row.
- Draft a record-of-work note and a report-card comment from the released rubric. The teacher edits and saves. The draft is never the official record by itself.

Parent:

- Explain a released report card in plain language. The assistant sees only what that parent can already open.

School admin:

- Answer “how do I add a class, release a report, or read this dashboard?” from the school’s own setup. No other school’s data.

### Assistant build order

1. Server endpoint `POST /lms/assistant/chat`, authenticated, school-scoped, with a role prompt and a daily cap per user.
2. Android and web chat UI. Restore the hidden Android entry only after this endpoint exists.
3. Ground answers in the open course or lesson. If the lesson record does not exist yet, say so and answer from the course only.
4. Teacher draft actions for lesson plans and comments, after those records exist.
5. Parent explanations, only after report cards can be released.
6. Usage chart for the school admin: requests today, blocked requests, and which role used the assistant.

## 2. Features for a CBC-ready school system

“CBC compliant” here means the school can keep the classroom documents and assessment records Kenyan CBC expects. It does not mean KICD or KNEC certification. Nelsen should produce records a head teacher can show, and later export what KEMIS and the KNEC CBA process ask for.

### Already in the product

- School membership, mentors, courses, cohorts
- Quizzes, assignments, certificates
- Live-session attendance
- Course payments and billing
- Chat, including school announcements
- Progress percent and an at-risk list

### Missing for daily school use

These are the features to add, in the order a school feels the gap.

**A. School structure**

- Academic year and three terms
- Grades from the school’s actual range, including PP1 to Grade 12 where the school teaches them
- Streams and class teacher
- Learner admission number, KEMIS UPI when the school has one, birth-certificate entry number, gender, date of birth, special-needs flag
- Parent or guardian: name, phone, ID number, email, and which learners they may see
- Staff: TSC number optional, subjects, classes
- Learner transfer in and out, without deleting history

**B. Attendance and timetable**

- Daily class register, separate from live-session attendance
- Late, absent, excused
- Parent SMS or in-app notice when a learner is absent
- Weekly timetable by class and teacher
- Clash check when two lessons claim the same teacher or room

**C. CBC professional documents**

Follow the documents teachers already keep.

1. **Scheme of work** for a learning area, grade, term, and week: strand, sub-strand, specific learning outcomes, inquiry questions, learning experiences, resources, assessment, reflection.
2. **Lesson plan** generated from that scheme row, then edited: outcomes, introduction, development, conclusion, extended activity, reflection.
3. **Record of work** after the lesson: what was taught, who was absent, what comes next.
4. **Progress record** per learner: evidence against the outcomes.
5. **IEP** for a learner with special needs: support, review date, and who is responsible.

Teachers should be able to copy last term’s scheme and edit it. AI may draft. The teacher’s saved version is the official one.

**D. Assessment**

CBC formative levels, used on every relevant screen:

- EE, Exceeding Expectations
- ME, Meeting Expectations
- AE, Approaching Expectations
- BE, Below Expectations

Also record:

- Learning area, strand, and sub-strand
- The seven core competencies: communication and collaboration, critical thinking and problem solving, creativity and imagination, citizenship, digital literacy, learning to learn, self-efficacy
- Values and, where the school records them, pertinent and contemporary issues
- A class grid: learners down the side, sub-strands or indicators across the top, one tap to set EE/ME/AE/BE. Kurasa scores the same four levels as 1–4; store the letters schools print on report cards, and accept 1–4 as the same scale
- Optional numeric marks that the school can map onto those four levels. Keep the bands editable. A common starting map is 80+ EE, 60–79 ME, 40–59 AE, below 40 BE
- Summative exams, weighted into a term result when the school still uses openers, mid-terms, and end-terms
- Teacher comment per learning area, from a comment bank or typed

Existing quizzes stay. A quiz can feed a sub-strand, and it does not replace the rubric.

**E. Report cards and parents**

- Term report card: attendance, learning-area levels, strand notes, competencies, co-curricular record, class teacher comment, head teacher comment
- English and Kiswahili comment support
- PDF for print, and the same card in the parent view
- Draft stays hidden. Release is an explicit school action
- Parent role and portal: released reports, attendance, timetable, announcements, fee balance, and a message to the class teacher
- SMS with a link when a report is released or a learner is absent. Use the school’s existing SMS path if one is added; until then, in-app and email

**F. School operations that complete the system**

- Co-curricular activities and achievements
- Discipline or guidance notes, visible only to staff the school allows
- Staff attendance
- Fee structure, invoices, balances, and M-Pesa or Paystack receipts. Course checkout already exists; school fees are a separate ledger
- Library or learning-resource issue, later
- Announcements aimed at one class or one parent group
- KEMIS-oriented learner export: UPI, names, contacts, enrolment, mobility
- Audit log for report release, fee changes, and learner transfer

### What “fully fledged” means for the first school pilot

A pilot school can run one term without paper for:

- enrolment and parent contacts
- daily attendance
- scheme, lesson plan, and record of work
- formative rubric entry
- one released CBC report card
- parent view of that card and attendance
- fee balance
- the dashboards in section 3

Mentoring, live classes, and course payments stay. They are already the part other Kenyan school systems do not combine.

## 3. Visual dashboards

The web school home currently shows three counts: students, mentors, and courses. Student progress uses CSS bars. `recharts` is already a web dependency, and `web/src/components/ui/chart.tsx` wraps it, but no dashboard draws a chart with it. Android has no school KPI screen.

Every dashboard below should use charts. A number can sit beside a chart. A page of counts alone is not enough.

### School admin home

- Enrolment by grade and stream, bar chart
- Attendance this week, line chart, with today’s absent count
- Course or learning-area completion, bar chart
- At-risk learners, list beside a trend of inactive days
- Formative mix, stacked bar of EE / ME / AE / BE by learning area
- Fees: collected versus outstanding, this term
- Lesson-plan coverage: classes with a plan for this week versus classes without one

### Teacher

- Class heatmap: learner by sub-strand, coloured by EE/ME/AE/BE
- Attendance of this class over the term
- Learners at BE on the current strand
- Scheme progress: weeks planned, weeks taught

### Learner

- Own attendance
- Own levels by learning area
- Course progress already tracked
- Next lesson or live session

### Parent

- Each child’s attendance this term
- Released report summary
- Fee balance
- Unread school messages

### Platform admin

- Schools, learners, and active teachers
- Payment volume over time
- Assistant usage, once the assistant is on

### Android

School admins and teachers need the same charts on the phone, starting with attendance, at-risk, and the EE/ME/AE/BE mix. A later KMP chart library can replace a first Android chart view. The first Android slice should still draw the chart, not only the number.

### Dashboard rules

- Filter by term, grade, stream, and learning area
- Empty state says what to record first, for example “Take today’s register to see attendance”
- Colour is not the only signal. EE/ME/AE/BE also show the letters
- A parent chart never includes another learner
- Export the filtered view as CSV for the head teacher

## 4. Build order

Implement only after this roadmap is accepted. Each slice should land on API, web, and Android where the role uses that client.

1. **Visual school dashboard from data we already have.** Enrolment, course completion, at-risk, and payments, drawn with the existing Recharts setup. Android school summary with the same series. This is the fastest visible improvement and does not wait for CBC records. Landed on API, web, and Android.
2. **Classes, learners, parents, and the daily register.** Without this, lesson plans and report cards have nowhere to attach. Classes and learner records with parent contacts are on API, web, and Android. The daily register is built and kept in the code, and it stays hidden until live sessions are streamlined. Parent SMS and the parent role stay in later steps.
3. **Schemes, lesson plans, and records of work.** Teacher phone entry, web editing, AI draft optional.
4. **Rubric grid and progress records.** EE/ME/AE/BE by sub-strand. Teacher heatmap.
5. **Report cards, release, and the parent portal.** SMS or in-app notice on release.
6. **Assistant on the server**, using Gemini 3.5 Flash-Lite, with the privacy rules above. Teacher drafts plug in after step 3.
7. **Fees ledger, timetable, IEP, and KEMIS export.** These complete the school system after the classroom loop works.

Alongside that order, and before paid courses are sold publicly: turn off the no-charge checkout fallback, add Android course-price editing for school admins, then settings search, the fuller profile, and the `Sign up` label.

## 5. Product items to factor in with this roadmap

These are current product gaps, not CBC records. They stay on the plan until implementation is requested.

### Course prices and purchases

Course prices come from the school admin price field.

- Web school coursework already lets a school admin save a whole-KES price. `0` means free. The API stores that price, and Android and web both read it when a learner enrolls.
- Android school admin has no price editor yet. Add the same price field there before school admins are expected to run pricing from the phone.
- Purchases use Paystack when `PAYSTACK_SECRET_KEY` is set. If that key is missing, checkout currently completes without charging and enrolls the learner. Those rows are stored as provider `direct`. That fallback is for building. Disable it before paid courses go live by setting `PAYMENTS_REQUIRE_PROVIDER=1`, so a missing key blocks paid checkout instead of unlocking the course.
- Keep Paystack test mode for staging. Do not ship a public build that grants paid courses without a verified payment.

### Search inside settings and the app

Cloudflare and X both let a person type a setting name and jump to it. Add one search field on Settings, on Android and web.

- Index settings, school-admin tools, profile actions, and main features: price, payments, attendance, lesson plan, language, notifications, sign out.
- A result opens the matching screen. Searching “price” should reach course pricing. Searching “pay” should reach purchases.
- Keep the search local to screens the signed-in role can already open.

### Profile

The current profile is a form plus lists of courses, schools, and purchases. Rebuild it as a public-feeling profile, in the same spirit as an X profile, using Nelsen content.

- Cover image, large avatar, name, role, bio, school, and joined date
- Counts for courses, certificates, and, for a mentor, mentees
- Tabs for courses, activity, and purchases
- Edit profile stays one tap away
- Apply the same layout on web and Android

### Sign-in and sign-up labels

- Android tab label `Create account` is too long for the tab. Use `Sign up`. Keep `Create account` on the form button if it still fits.
- Web can use the same `Sign up` label.

Android Google sign-in is already split by tab. The Sign in tab uses login mode: if the app profile is missing, it signs out and says to register first. The Sign up tab uses register mode and creates the profile. Firebase can still create the Google Auth user on the first sign-in attempt; the app then signs that user out if they used Sign in. Web has one `Continue with Google` button on the shared sign-in page, so a new Google user can be created from that page. If login must never create an account, web Google sign-in needs the same login-versus-register check as Android.

## 6. Out of scope for the first implementation

- Replacing KEMIS or the KNEC assessment portal
- WhatsApp as the main classroom channel
- Training a custom model
- Sending learner personal data to the Gemini free tier
- Bus tracking, shop, and fee loans
- A public claim that the product is KICD certified

## Sources checked

- Google Gemini API models and pricing, and Firebase AI Logic pricing, 31 December 2026
- Cloudflare Workers AI pricing
- Google for Education pages on Gemini for Education
- Kurasa Workspace, Plan–Teach–Assess, and teaching-planning pages on mykurasa.com
- Zeraki Analytics product page on zeraki.app
- iFunza public pages for Professor Hoot
- KEMIS public help on learner registration and UPI
- KICD and Ministry of Education practice on CBC professional documents and the EE/ME/AE/BE scale
- Current Nelsen code: Android AI room disabled, Gemini call still present; web dashboards are counts and CSS bars; no scheme, lesson plan, class register, parent role, or CBC report card
