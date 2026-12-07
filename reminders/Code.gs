// ===== CONFIGURATION =====
const TELEGRAM_BOT_TOKEN = '8798151262:AAFsRUn_tfaQZA1ONWQmBp9WdfKpExro1aU'; // ⚠️ Replace this!
const TELEGRAM_CHAT_ID = '1160739943';

function sendTelegramMessage(message) {
  if (!message || !message.trim()) {
    Logger.log('⚠️ Skipping Telegram — empty message');
    return;
  }
  const url = `https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/sendMessage`;
  const payload = {
    chat_id: TELEGRAM_CHAT_ID,
    text: message.trim(),
    parse_mode: 'HTML'
  };
  const response = UrlFetchApp.fetch(url, {
    method: 'post',
    contentType: 'application/json',
    payload: JSON.stringify(payload),
    muteHttpExceptions: true
  });
  Logger.log(`📬 Telegram response: ${response.getContentText()}`);
}

function sendReminders() {
  const SHEET_ID = '1CvyvHbjekvnslOMsfjJj3efXcCTC-1jm8d5DotD684k';
  const SHEET_NAME = 'reminders';
  const RECIPIENTS = ["krishnajob2017@gmail.com", "sunainaa1206@gmail.com", "manamohanbehera63@gmail.com"];

  const sheet = SpreadsheetApp.openById(SHEET_ID).getSheetByName(SHEET_NAME);
  const data = sheet.getDataRange().getValues();
  const calendar = CalendarApp.getDefaultCalendar();
  const today = new Date();

  const escape = (val) => val.toString().replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

  for (let i = 1; i < data.length; i++) {
    const [category, task, frequencyRaw, dateStrRaw, amount, link, comment] = data[i];

    if (!task || task.toString().trim() === '') continue;
    if (!dateStrRaw || dateStrRaw.toString().trim() === '') continue;
    if (!frequencyRaw || frequencyRaw.toString().trim() === '') continue;

    const frequency = frequencyRaw.toString().toLowerCase().trim();
    const dateStr = dateStrRaw.toString().trim().toUpperCase();
    let dueDate = null;

    try {
      if (frequency === "daily") {
        dueDate = clearTime(today);

      } else if (frequency === "weekly") {
        dueDate = getTodayIfMatchingDay(dateStr, today);
        if (!dueDate) {
          Logger.log(`ℹ️ Skipping "${task}" — not due today (weekly)`);
          continue;
        }

      } else if (frequency === "monthly") {
        let day;
        if (dateStr.includes("/")) {
          day = parseInt(dateStr.split("/")[0]);
        } else {
          day = parseInt(dateStr);
        }
        if (isNaN(day) || day < 1 || day > 31) continue;

        dueDate = new Date(today.getFullYear(), today.getMonth(), day);
        if (clearTime(dueDate).getTime() !== clearTime(today).getTime()) {
          Logger.log(`ℹ️ Skipping "${task}" — not due today (monthly, day ${day})`);
          continue;
        }

      } else if (frequency === "half yearly") {
        const [dayStr, monthStr] = dateStr.split("/");
        const day = parseInt(dayStr);
        const month = parseInt(monthStr);
        if (isNaN(day) || isNaN(month)) continue;

        dueDate = new Date(today.getFullYear(), month - 1, day);
        const altDueDate = new Date(today.getFullYear(), month + 5, day);
        const todayTime = clearTime(today).getTime();
        if (clearTime(dueDate).getTime() !== todayTime && clearTime(altDueDate).getTime() !== todayTime) {
          Logger.log(`ℹ️ Skipping "${task}" — not due today (half yearly)`);
          continue;
        }
        dueDate = clearTime(today);

      } else if (frequency === "quarterly") {
        const [dayStr, monthStr] = dateStr.split("/");
        const day = parseInt(dayStr);
        const month = parseInt(monthStr);
        if (isNaN(day) || isNaN(month)) continue;

        if (!isQuarterlyDueToday(day, month, today)) {
          Logger.log(`ℹ️ Skipping "${task}" — not due today (quarterly)`);
          continue;
        }
        dueDate = clearTime(today);

      } else if (frequency === "yearly") {
        const [dayStr, monthStr] = dateStr.split("/");
        const day = parseInt(dayStr);
        const month = parseInt(monthStr);
        if (isNaN(day) || isNaN(month)) continue;

        dueDate = new Date(today.getFullYear(), month - 1, day);
        if (clearTime(dueDate).getTime() !== clearTime(today).getTime()) {
          Logger.log(`ℹ️ Skipping "${task}" — not due today (yearly)`);
          continue;
        }

      } else {
        Logger.log(`⚠️ Unknown frequency "${frequencyRaw}" in row ${i + 1}, skipping.`);
        continue;
      }

    } catch (e) {
      Logger.log(`⚠️ Error parsing row ${i + 1}: ${e.message}`);
      continue;
    }

    const dueDateStr = Utilities.formatDate(dueDate, Session.getScriptTimeZone(), "yyyy-MM-dd");
    const categoryClean = category ? category.toString().trim() : 'N/A';
    const taskClean = task ? task.toString().trim() : 'N/A';
    const amountClean = amount ? amount.toString().trim() : '';
    const linkClean = link ? link.toString().trim() : '';
    const commentClean = comment ? comment.toString().trim() : '';

    const subject = `🔔 Reminder: ${taskClean} (${categoryClean}) is due today`;

    let body = `Category: ${categoryClean}\nTask: ${taskClean}\nFrequency: ${frequencyRaw}\nDue Date: ${dueDate.toDateString()}`;
    if (amountClean) body += `\nAmount: ₹${amountClean}`;
    if (linkClean) body += `\nLink: ${linkClean}`;
    if (commentClean) body += `\nComment: ${commentClean}`;

    let htmlBody = `
      <div style="font-family: Arial, sans-serif; padding: 20px; max-width: 600px;">
        <h2 style="color: #e65c00;">🔔 Task Reminder</h2>
        <table style="width:100%; border-collapse: collapse;">
          <tr style="background-color: #f9f9f9;">
            <td style="padding: 8px; font-weight: bold;">📌 Category</td>
            <td style="padding: 8px;">${categoryClean}</td>
          </tr>
          <tr>
            <td style="padding: 8px; font-weight: bold;">📋 Task</td>
            <td style="padding: 8px;">${taskClean}</td>
          </tr>
          <tr style="background-color: #f9f9f9;">
            <td style="padding: 8px; font-weight: bold;">📆 Frequency</td>
            <td style="padding: 8px;">${frequencyRaw}</td>
          </tr>
          <tr>
            <td style="padding: 8px; font-weight: bold;">🗓️ Due Date</td>
            <td style="padding: 8px;">${dueDate.toDateString()}</td>
          </tr>
          ${amountClean ? `
          <tr style="background-color: #f9f9f9;">
            <td style="padding: 8px; font-weight: bold;">💰 Amount</td>
            <td style="padding: 8px;">₹${amountClean}</td>
          </tr>` : ''}
          ${linkClean ? `
          <tr>
            <td style="padding: 8px; font-weight: bold;">🔗 Link</td>
            <td style="padding: 8px;"><a href="${linkClean}" style="color: #1a73e8;">${linkClean}</a></td>
          </tr>` : ''}
          ${commentClean ? `
          <tr style="background-color: #f9f9f9;">
            <td style="padding: 8px; font-weight: bold;">📝 Comment</td>
            <td style="padding: 8px;">${commentClean}</td>
          </tr>` : ''}
        </table>
        <br>
        <p style="color: gray; font-size: 12px;">🔔 This is an automated reminder from your Google Sheet.</p>
      </div>
    `;

    // Send Emails
    RECIPIENTS.forEach(email => {
      MailApp.sendEmail({
        to: email,
        subject: subject,
        body: body,
        htmlBody: htmlBody
      });
    });

    // Send Telegram Message
    const telegramLines = [
      `🔔 <b>Task Reminder</b>`,
      ``,
      `📌 <b>Category:</b> ${escape(categoryClean)}`,
      `📋 <b>Task:</b> ${escape(taskClean)}`,
      `📆 <b>Frequency:</b> ${escape(frequencyRaw)}`,
      `🗓️ <b>Due Date:</b> ${dueDate.toDateString()}`
    ];
    if (amountClean) telegramLines.push(`💰 <b>Amount:</b> ₹${escape(amountClean)}`);
    if (linkClean) telegramLines.push(`🔗 <b>Link:</b> ${escape(linkClean)}`);
    if (commentClean) telegramLines.push(`📝 <b>Comment:</b> ${escape(commentClean)}`);

    const telegramMsg = telegramLines.join('\n');
    Logger.log(`📨 Telegram message: "${telegramMsg}"`);
    sendTelegramMessage(telegramMsg);

    // Create Calendar Event
    calendar.createAllDayEvent(`✅ Reminder: ${taskClean}`, dueDate, {
      description: body
    });

    Logger.log(`✅ Reminder sent for "${taskClean}" due on ${dueDateStr}`);
  }
}

function getTodayIfMatchingDay(dayName, today) {
  const daysOfWeek = ["SUNDAY", "MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY"];
  const targetDay = daysOfWeek.indexOf(dayName.toUpperCase().trim());
  if (targetDay === -1) return null;
  return today.getDay() === targetDay ? clearTime(today) : null;
}

function isQuarterlyDueToday(baseDay, baseMonth, today) {
  const todayDay = today.getDate();
  const todayMonth = today.getMonth() + 1;
  if (todayDay !== baseDay) return false;
  const monthDiff = (todayMonth - baseMonth + 12) % 12;
  return monthDiff % 3 === 0;
}

function clearTime(date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function testTelegram() {
  sendTelegramMessage("🔔 Test reminder from Google Sheets!");
}