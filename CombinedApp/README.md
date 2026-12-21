# Combined NJPD Google Apps Script

Combined NJPD is a Google Apps Script web app that brings four tools together:

- **Family expenses** — track spending and view charts (`family.html`)
- **Large purchases** — record larger expenses (`bigspending.html`)
- **Reminders** — send due reminders by email and Telegram (`Reminders.gs`)
- **Community emails** — prepare civic-service email requests (`govt_emails.html`)

Spreadsheet-backed features use the existing spreadsheet and its `KriSu_Spending`,
`big_spending`, and `reminders` tabs. The app does not create a new spreadsheet.

## Deploy the web app

1. Create a standalone Apps Script project or one attached to the existing spreadsheet.
2. Add every `.gs` and `.html` file from this folder to the project. Preserve each
   filename (Apps Script may ask you to omit the extension).
3. Check `SPREADSHEET_ID` in `FamilyExpenses.gs` and confirm it identifies the
   spreadsheet containing the app's data.
4. Deploy the project as a **Web app** and authorize the requested services,
   including Sheets, Calendar, email, and external requests.
5. Open the deployed app. It starts on **Community Emails**; use the tabs to switch
   between tools.

## Configure reminders

To send reminders automatically, create one time-driven trigger for `sendReminders`:

1. Open **Triggers** in the Apps Script project.
2. Add a trigger for `sendReminders`.
3. Choose **Time-driven → Day timer** and select a time window.

The trigger uses the project's time zone. Each run sends due reminder emails and
Telegram messages and creates calendar events. Avoid creating duplicate daily
triggers. You can also run reminders manually from the **Reminders** tab.

## Set up the Telegram bot

The bot polls once per minute for commands. Set it up in this order:

1. In **Project Settings → Script Properties**, add `TELEGRAM_BOT_TOKEN`. Keep the
   token private; if it is exposed, revoke it through BotFather and replace it.
2. Add the bot to the Telegram group and post a message that mentions it.
3. Run `inspectTelegramUpdates` in the Apps Script editor. Use the returned group
   `chatId` and your `userId` to set:
   - `TELEGRAM_CHAT_ID` — the target group ID
   - `TELEGRAM_ALLOWED_USER_IDS` — permitted user IDs, comma-separated
4. Run `setupTelegramBot` and authorize it. This registers the commands and creates
   the one-minute `processTelegramUpdates` trigger.

Available commands:

| Command | Action |
| --- | --- |
| `/start`, `/help` | Show the welcome message or command help |
| `/app` | Open the family app, or get a link to open it in a private bot chat |
| `/bescom` | Send the BESCOM no-power email |
| `/bbmp_lights` | Send the BBMP street-light email |
| `/road_repair` | Send the BBMP road-repair email |
| `/dog_injection` | Send the BBMP stray-dog email |
| `/chatid` | Show the current group ID |

Email commands are restricted to the configured group and allowlisted users.
The older `@bot send BESCOM email` phrase is also supported. If a command does not
reach the bot in a group, choose it from the bot's command menu.

### Optional: open the app inside Telegram

To configure the Telegram Mini App, use **@BotFather → Bot Settings → Configure
Mini App → Main App** (or `/newapp`) and enter the deployed web-app URL. You can
also set `TELEGRAM_WEB_APP_URL` in Script Properties to the current deployment URL
from **Deploy → Manage deployments**; it should end in `/exec`.

Telegram only allows the Mini App button in a private chat. A group `/app` command
provides a link to the bot's private chat instead. Access to the web app still
depends on the deployment's access settings and may require Google sign-in.

Use **Reminders → Test Telegram** to check message delivery. Temporary Telegram
network failures are retried; if polling still cannot reach Telegram, the failure
is logged and the next scheduled poll can try again.

## Notes

- The `setupSheet` helper creates the `KriSu_Spending` tab and headers only when
  the tab is empty; it leaves existing data untouched.
- Recent-expense requests read only the last 15 rows. Dashboard aggregates are
  cached for five minutes.
- Expense saves do not look up IP addresses. The existing `IP_ADDRESS` column is
  populated with `Not collected`.
