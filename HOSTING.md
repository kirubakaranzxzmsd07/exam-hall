# Free online hosting with your own domain

The app runs on Render and the database runs on TiDB Cloud. Your computer can be off.

- Cost: ₹0. Both have a free plan and no card is needed. Do not add a card, then nothing can be charged.
- The free app sleeps after 15 minutes without visitors. The next visitor waits about 1 minute, then it is fast again. It does not sleep during an exam.
- Free plans have no uptime promise, and Render can restart a free app at any time. Answers are safe and candidates continue after a restart. Do a trial before an important exam.
- The online database starts empty. Tests on your computer are not moved.

## Part 1: Make the database on TiDB Cloud

1. Open https://tidbcloud.com/signup and sign up. You can use your Google or GitHub account.
2. On the **My TiDB** page press **Create Resource**. If a database is already there in another region, do not use it.
3. Choose the **Starter** plan and keep **MySQL Compatible**.
4. Type the name `exam-db`, choose **AWS** and the region **Singapore**.
5. Keep the spending limit at **0**.
6. Press **Create** and wait about 30 seconds.
7. Open `exam-db` and press **Connect** (top right). Keep the connection type **Public** and choose **General** in **Connect With**.
8. Press **Generate Password** and save the password in a safe place. It is shown only one time.
9. Keep this page open. You need the host, port, username and password in part 3.

## Part 2: Put the code on GitHub

Render takes the code from your GitHub repository. In the project folder run:

```
git add .
git commit -m "Ready for Render and TiDB Cloud"
git push
```

Your `.env` file is not uploaded.

## Part 3: Start the app on Render

1. Open https://dashboard.render.com and sign up with your GitHub account.
2. Press **New** and choose **Web Service**.
3. Choose **Git Provider**, connect GitHub, allow only the `exam-hall` repository and select it.
4. Fill the form:

| Field    | Value                                                  |
| -------- | ------------------------------------------------------ |
| Name     | `exam-hall`                                            |
| Language | **Docker**                                             |
| Branch   | `main`                                                 |
| Region   | **Singapore** (near the database, cannot change later) |
| Plan     | **Free**                                               |

5. Add these 8 environment variables. If you do not see the place for them, open **Advanced**. They are the same settings as in your `.env` file.

| Key              | Value                                                                  |
| ---------------- | ---------------------------------------------------------------------- |
| `DB_HOST`        | host from TiDB, like `gateway01.ap-southeast-1.prod.aws.tidbcloud.com` |
| `DB_PORT`        | `4000`                                                                 |
| `DB_USER`        | full username from TiDB, like `2aEp24QWEDLqRFs.root`                   |
| `DB_PASSWORD`    | password from TiDB                                                     |
| `DB_NAME`        | `exam_hall` (the app makes this database by itself)                    |
| `DB_SSL`         | `true`                                                                 |
| `ADMIN_USER`     | `admin`                                                                |
| `ADMIN_PASSWORD` | a strong password that you choose                                      |

6. Press **Deploy web service**. The first time takes a few minutes. Wait until it shows **Live**.
7. Your address is at the top of the page, like `https://exam-hall.onrender.com`. Open it with `/admin` at the end and log in.

## Part 4: Use your own domain

1. In Render open your service, go to **Settings > Custom Domains** and press **+ Add Custom Domain**.
2. Type `exam.yourdomain.com` and press **Save**.
3. In another tab, log in where you bought the domain (GoDaddy, Hostinger, BigRock...) and open its **DNS** page. Add this record:

| Type  | Name   | Value                                                               |
| ----- | ------ | ------------------------------------------------------------------- |
| CNAME | `exam` | your Render address without `https://`, like `exam-hall.onrender.com` |

If your DNS is on Cloudflare, choose **DNS only** for this record.

4. Go back to Render and press **Verify**. If it does not work, wait 10 minutes and try again.
5. Open `https://exam.yourdomain.com/admin`. The https lock comes by itself.

Your old website and email on this domain are not changed, because you only add 1 new record.

## On the exam day

1. Open the admin page 5 minutes before you need it. This wakes up the app.
2. Log in again if it asks. A login is good for 12 hours.
3. Copy the join link from `https://exam.yourdomain.com/admin` and share it.
4. After the exam press **Download Excel** and keep the file as your backup.

When you change the code, push it to GitHub and the new version goes online by itself. Do not push during an exam.

## Free limits in a month

|            | Free          | One exam (70 people, 1 hour) |
| ---------- | ------------- | ---------------------------- |
| Render     | 5 GB data     | 0.05 to 0.1 GB               |
| TiDB Cloud | 50 million RU | about 0.4 million RU         |

So about 50 full exams in a month are free, also with 10 pictures in each. The count starts again on the 1st of every month. If a limit is used up, the app stops until then.

See what you have used in Render: **Billing > Monthly Included Usage**.

## Problems

In Render open your service and look at **Logs**. To correct a value open **Environment**, change it and choose **Save and deploy**.

| You see                                       | What to do                                                               |
| --------------------------------------------- | ------------------------------------------------------------------------ |
| `Set ADMIN_PASSWORD`                          | Add `ADMIN_PASSWORD`                                                     |
| `insecure transport are prohibited`           | `DB_SSL` must be `true` in small letters                                 |
| `Access denied` or `Missing user name prefix` | Copy `DB_USER` (with the letters before `.root`) and `DB_PASSWORD` again |
| `ENOTFOUND` or `ETIMEDOUT`                    | Check `DB_HOST` and `DB_PORT`                                            |
| A loading page or 502 for about 1 minute      | Normal, the app was sleeping. Wait and refresh                           |
