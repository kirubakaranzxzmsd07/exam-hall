# Free hosting on your own computer

The app runs on your computer. A free Cloudflare Tunnel connects it to your domain, so candidates can open `https://exam.yourdomain.com` from anywhere.

- Cost: ₹0 and no card. Only the yearly renewal of your domain is paid.
- It works while your computer, `npm start` and your internet are on.
- Only the app is open to the internet. MySQL is not.

Do parts 1 to 3 only one time.

## Part 1: Connect your domain to Cloudflare

1. Make a free account at https://dash.cloudflare.com/sign-up
2. Go to **Domains** and press **Onboard a domain**.
3. Type your domain (`yourdomain.com`), press **Continue** and choose the **Free** plan.
4. Cloudflare shows the DNS records it found. If you already have a website or email on this domain, compare them with your old DNS page and add the missing ones. If you skip this, the old website or email can stop.
5. Cloudflare gives you 2 nameservers. Keep this page open.
6. In another tab, log in where you bought the domain (GoDaddy, Hostinger, BigRock...).
7. If **DNSSEC** is on there, turn it off first.
8. Open **Nameservers** there, remove the old ones and add the 2 from Cloudflare.
9. Wait until Cloudflare shows your domain as **Active**. You also get an email. It can take up to 24 hours.

## Part 2: Connect your computer to Cloudflare

1. In Cloudflare go to **Networking > Tunnels** and press **Create Tunnel**.
2. Type the name `exam` and press **Create Tunnel**.
3. Choose **Windows** and 64-bit. A command is shown. Keep this page open.
4. Download `cloudflared-windows-amd64.msi` from https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/downloads/ and install it.
5. Press the Windows key, type `cmd`, right click **Command Prompt** and choose **Run as administrator**.
6. Paste the command from the Cloudflare page and press Enter. It looks like this:

```
cloudflared.exe service install eyJhIjoiN...
```

7. Go back to the Cloudflare page. When it is connected, press **Continue**. The tunnel must show **Healthy**.

The long text in the command is a secret key. Do not share it or put it on GitHub.
From now the tunnel starts by itself with Windows.

## Part 3: Give the exam its address

1. In **Networking > Tunnels** open the tunnel `exam`.
2. Under **Routes** press **Add route** and choose **Published application**.
3. **Hostname**: type `exam` and choose your domain from the list.
4. **Service URL**: `http://localhost:4000`
5. Press **Add route**.

## Part 4: Check it

1. Set a strong `ADMIN_PASSWORD` in `.env`. The admin page is on the internet now.
2. Start the app:

```
npm start
```

3. Turn off Wi-Fi on your phone and open `https://exam.yourdomain.com/admin` with mobile data.
4. Log in, open a test and press **Copy link**. The link now starts with your domain. Share this one, not the localhost link.

## On the exam day

- Do a trial with 2 or 3 phones one day before.
- Keep the charger connected. In Windows **Settings > System > Power**, set sleep to **Never**.
- Pause Windows Update, so the computer does not restart.
- Do not close the `npm start` window.
- Keep a mobile hotspot ready.

### If your internet stops

1. Connect the computer to the hotspot. The tunnel connects again by itself.
2. Open http://localhost:4000/admin on the same computer. This page works without internet too. Log in again if it asks.
3. Open the test and press **Add 5 minutes**. Press it again if the internet was off for longer.

Do this before the exam time ends. After the test is over, time cannot be added.

### If the computer restarts

1. Run `npm start` again. The answers are safe and candidates can continue.
2. Log in to the admin page and press **Add 5 minutes**.

## Problems

| You see                   | Reason                      | What to do                                         |
| ------------------------- | --------------------------- | -------------------------------------------------- |
| Error 502                 | The app is not running      | Run `npm start`                                    |
| Error 1033                | The tunnel is not connected | Check the internet, then restart the computer      |
| The address does not open | The domain is not ready     | Wait until it is **Active** in Cloudflare (part 1) |
