# Exam Hall

Online exam app for 50 to 70 candidates. Works on laptops in the browser and on Android phones in its own app.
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

A candidate who leaves the test screen is asked **Continue test** or **Exit and submit**. They have 10 seconds to come back, and only 2 times. Refreshing or closing the page submits the test.

**View** in Candidates shows every call and every time the candidate left.
After a power cut or a mistake, press **Allow again** in Candidates. Old answers are kept.

## Android app

On a phone the join link shows two buttons: download the app, and open the test in the app. It works from Android 6. iPhone users need a laptop.

- **Start test** pins the app. Home, Recents and other apps do not work until the test is submitted. Back or Home asks **Continue test** or **Exit and submit**
- When someone calls, a message comes. Cut the call and the test goes on. Attend it and the test is submitted after 5 seconds
- Android lets the user unpin every app (hold Back and Recents). Then the 10 seconds and 2 times from above count

Untick **Phones need the Exam Hall app** on the test page to allow phone browsers too. There a candidate can minimize the test, and not every phone tells the website about a call.

The app is `public/exam-hall.apk`, its code is in `android`. It opens the address in `SITE` in `MainActivity.java`.
After a change raise `versionCode` in `AndroidManifest.xml` and run `android/build.sh` on Ubuntu or WSL.
Keep a copy of the folder `android/key` in a safe place. It signs the app, and without it the app cannot be updated. It is not uploaded to GitHub.

## Folders

- `server` - API and database (`upgrade.sql` changes a version 1 database)
- `src/admin` - admin pages
- `src/exam` - candidate page, starts from `exam.html` (`examLock.js` is the screen lock, `calls.js` notices phone calls, `language.js` has the Tamil sentences)
- `android` - the Android app, it shows the candidate page and locks the phone
