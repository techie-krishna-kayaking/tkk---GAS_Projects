# Combined NJPD Google Apps Script

This folder contains one Apps Script web app that combines the four existing modules:

- Family expense tracking and charts (`family.html`)
- Large-purchase entry (`bigspending.html`)
- Reminder processing (`sendReminders` in `Reminders.gs`)
- Prepared civic email actions (`govt_emails.html`)

All spreadsheet-backed features use the existing spreadsheet ID and tabs: `KriSu_Spending`, `big_spending`, and `reminders`. No new spreadsheet is created.

## Create and deploy

1. Create a new Apps Script project attached to the existing spreadsheet or standalone.
2. Add every `.gs` and `.html` file in this folder to the project, preserving the file names (omit the extensions when naming Apps Script files if the editor asks).
3. Check `SPREADSHEET_ID` in `FamilyExpenses.gs`; it must point to the existing spreadsheet.
4. Deploy as a web app and authorize the requested Sheets, Calendar, email, and external-request permissions. The app opens on the Community Emails tab. Use the tabs at the top to switch activities without navigating away from the app.
5. To run reminders automatically, create a **daily** time-driven trigger for `sendReminders` in the Apps Script Triggers page. Choose **Time-driven → Day timer** and a time window in the script's time zone. This sends due reminder emails and group Telegram messages and creates calendar events; use one daily trigger to avoid duplicate sends. The Reminders tab also provides a manual run button.
6. To set up the new Telegram bot, first add `TELEGRAM_BOT_TOKEN` to **Project Settings → Script Properties**. Add the bot to the group and post a message mentioning it. Run `inspectTelegramUpdates` from the Apps Script editor and use the returned group `chatId` and your `userId` to set `TELEGRAM_CHAT_ID` and `TELEGRAM_ALLOWED_USER_IDS` (comma-separated for multiple permitted senders).
7. Run `setupTelegramBot` from the editor and authorize it. It installs a one-minute polling trigger and registers these commands: `/start`, `/help`, `/app`, `/bescom`, `/bbmp_lights`, `/road_repair`, `/dog_injection`, and `/chatid`. Email commands work in the configured group only for allowlisted user IDs. `/chatid` reports the current group ID for an allowlisted user, which can help if the group was recreated or converted to a supergroup.
8. For the app to open as a Telegram Mini App, use **@BotFather → Bot Settings → Configure Mini App → Main App** (or `/newapp`) and set its URL to the deployed web-app URL. Set the optional `TELEGRAM_WEB_APP_URL` Script Property to the same current deployment URL from **Deploy → Manage deployments**, ending in `/exec`. In the bot’s private chat, `/start` or `/app` returns a Telegram `web_app` button that opens inside Telegram. Telegram does not allow this kind of Mini App button in group chats; a group `/app` instead gives a Telegram deep-link to the bot’s private chat, where the app button can be tapped. The web app still depends on the Google Apps Script deployment’s access settings and may request Google sign-in.
9. The older `@bot send BESCOM email` phrase remains supported. Use **Reminders → Test Telegram** to verify delivery. Do not put the bot token in source code; revoke/replace any token previously embedded in source or exposed in messages. The polling trigger retries temporary Telegram network failures and logs an outage so the next scheduled poll can try again.

The family expense tracker has a `setupSheet` helper that creates its `KriSu_Spending` tab and headers only if the tab is empty. Existing data is left untouched.

The recent-expense request reads only the last 15 rows, and the dashboard fetches its data once and caches the aggregates for five minutes. IP lookups were removed from expense saves to avoid waiting on an external service; the existing `IP_ADDRESS` column is filled with `Not collected`.
