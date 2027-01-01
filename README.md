# Exam Hall

Online exam app for 50 to 70 candidates. Works on mobile and laptop.
Made with React, Node/Express and MySQL. The build uses Preact, a small version of React, so the pages open faster.

## Setup

You need Node 22 or newer and MySQL.

1. Copy `.env.example` and name the copy `.env`
2. Fill your MySQL password and choose an admin password in `.env`
3. Run

```
npm install
npm run build
npm start
```

4. Open http://localhost:4000/admin

The database and tables are created on the first run.

For development use `npm run dev` and open http://localhost:5173/admin

## Update from version 1

Run the 3 commands above again. Your old tests and results are changed to version 2 by themselves on the first start.

## Hosting

Phones need an https link.

- `HOSTING.md`: free online hosting with your own domain (Render and TiDB Cloud)
- `HOSTING-OWN-PC.md`: free hosting on your own computer

For a quick trial without a domain, keep `npm start` running and in another terminal run

```
npx cloudflared tunnel --url http://localhost:4000
```

Open the https link it shows, with `/admin` at the end. The join link you copy there works on any phone.

## How a test runs

1. Admin makes a test and adds questions (up to 70). A question can have a picture
2. Admin shares the join link and candidates send their details
3. Admin accepts them one by one or all together, each one gets an ID (7001, 7002...)
4. Admin starts the test. Everyone gets the same questions in a different order
5. Test over: marks are counted, admin can change them, download them in Excel and publish the result
6. After that every candidate sees their marks, their rank and the rank list on the same link. There are no pass marks

To log in again before or during the test, a candidate needs the exam ID and PIN. When the test is over, the exam ID and name are enough.

For questions with **Write the answer** the admin reads the answer in Results and gives the marks.

Candidates can read the exam in English or Tamil and change it at any time. The marks are the same.
Type the Tamil text of a question in **Tamil text**, or press **Translate to Tamil** (needs Chrome on a computer) and check it.

A test can have sections (Aptitude, Reasoning...), each with its own time.
When the time of a section is over, the next one opens for everyone and nobody can go back.
**Add 5 minutes** gives more time to the section that is open now, for example after an internet problem.
**Copy test** makes the same test again with a new link for the next batch.

When someone calls a candidate, a message covers the test for 5 seconds. If the call is not cut in that time, the test is submitted and closed.
A candidate who leaves the test screen is asked **Continue test** or **Exit and submit**. They have 10 seconds to come back, and only 2 times. Refreshing or closing the page submits the test.
These numbers are at the top of `src/exam/examLock.js`.

**View** in Candidates shows every call and every time the candidate left.
After a power cut or a mistake, press **Allow again** in Candidates. Old answers are kept.

A website cannot block the Home button of a phone. On Android the candidate can turn on **App pinning** in the phone settings for that.
A silent phone tells the website about a call only when the candidate attends it.

## Folders

- `server` - API and database (`upgrade.sql` changes a version 1 database)
- `src/admin` - admin pages
- `src/exam` - candidate page, starts from `exam.html` (`examLock.js` is the screen lock, `language.js` has the Tamil sentences)
