# Free 24x7 hosting with your own domain

The app and its MySQL database run on Northflank's free plan. It does not sleep, and your computer can be off.

- Cost: ₹0. Northflank asks for a debit or credit card, only to stop fake accounts.
- Choose the **Developer Sandbox** plan. Do not choose **Pay as you go**.
- It is a free plan, so there is no uptime promise. Do a trial before an important exam.
- The online database starts empty. Tests on your computer are not moved.

No card? Use `HOSTING-OWN-PC.md`.

## Part 1: Put the project on GitHub

1. On github.com press **New repository**. Name it `exam-hall`, choose **Private** and press **Create repository**.
2. In the project folder run these. Use your own repository link in the fifth line.

```
git init
git add .
git commit -m "Exam Hall version 2"
git branch -M main
git remote add origin YOUR_REPO_LINK
git push -u origin main
```

Your `.env` file is not uploaded.

## Part 2: Make the Northflank account

1. Open https://northflank.com and press **Start free**.
2. When it asks for a plan, choose **Developer Sandbox**.
3. Add your card.
4. Link your GitHub account and allow only the `exam-hall` repository.

## Part 3: Make the project

1. Press **Create project** and type the name `exam`.
2. Choose the region **Asia South Delhi**. It cannot be changed later.
3. Press **Create project**.

## Part 4: Make the database

1. In the project open the **Create new** menu (top right) and choose **Addon**.
2. Choose **MySQL**, type the name `exam-db` and choose the newest **8.4** version.
3. Keep **TLS** and public access off. Then only your app can reach the database.
4. In resources choose the plan with 512 MB memory (`nf-compute-20`) and 4 GB storage.
5. Create it and wait until it shows **Running**.

## Part 5: Give the settings

These are the same settings as in your `.env` file.

1. Open **Create new** and choose **Secret group**. Type the name `exam-settings`.
2. Add 2 secrets:

| Key              | Value                             |
| ---------------- | --------------------------------- |
| `ADMIN_USER`     | `admin`                           |
| `ADMIN_PASSWORD` | a strong password that you choose |

3. In linked addons press **Configure** on `exam-db`, tick these 5 and type the alias for each one:

| Secret     | Alias         |
| ---------- | ------------- |
| `HOST`     | `DB_HOST`     |
| `PORT`     | `DB_PORT`     |
| `USERNAME` | `DB_USER`     |
| `PASSWORD` | `DB_PASSWORD` |
| `DATABASE` | `DB_NAME`     |

4. Create the secret group.

## Part 6: Start the app

1. Open **Create new**, choose **Service**, then **Combined**.
2. Type the name `exam-web`, choose the `exam-hall` repository and the `main` branch.
3. In build options choose **Dockerfile**.
4. In networking, port `4000` must be there as **HTTP** and public. It is added by itself.
5. Press **Create service**. The first build takes a few minutes.
6. Open the address at the top of the page (it ends with `code.run`) with `/admin` at the end, and log in.

## Part 7: Use your own domain

1. Open **Domains** in your Northflank account and add `yourdomain.com`. It shows a **TXT** record.
2. In another tab, log in where you bought the domain (GoDaddy, Hostinger, BigRock...) and open its **DNS** page. Add that TXT record.
3. Go back to Northflank and press **Verify**. If it does not work, wait 10 minutes and try again.
4. Now add the subdomain `exam`. It shows a **CNAME** record. Add it on the same DNS page and press **Verify**.
5. Open the service `exam-web`, then **Configure > Networking**. Under port 4000 open **Custom domains & security rules**, press **Choose a domain**, select `exam.yourdomain.com` and save.
6. Open `https://exam.yourdomain.com/admin`. The https lock comes by itself.

Your old website and email on this domain are not changed, because you only add 2 new records.

## After that

- Copy the join link from `https://exam.yourdomain.com/admin` and share it.
- After every exam press **Download Excel** and keep the file as your backup.
- When you change the code, push it to GitHub and the new version goes online by itself. Do not push during an exam.

## Problems

Open the service `exam-web` and look at its logs.

| You see                        | What to do                                                         |
| ------------------------------ | ------------------------------------------------------------------ |
| `Set ADMIN_PASSWORD`           | Add `ADMIN_PASSWORD` in the secret group, then restart the service |
| `Access denied` or `ENOTFOUND` | Check the 5 alias names in part 5, then restart the service        |
| `ECONNREFUSED`                 | Wait until the database shows **Running**                          |
| The page does not open         | Check that port 4000 is public in **Configure > Networking**       |
