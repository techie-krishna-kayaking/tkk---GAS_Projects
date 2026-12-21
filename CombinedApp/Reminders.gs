// ===== TELEGRAM CONFIGURATION AND API =====
function telegramApiRequest(method, payload) {
  const botToken = (PropertiesService.getScriptProperties().getProperty('TELEGRAM_BOT_TOKEN') || '').trim();
  if (!botToken) throw new Error('Set TELEGRAM_BOT_TOKEN in Script Properties.');

  const url = `https://api.telegram.org/bot${botToken}/${method}`;
  const options = {
    method: 'post',
    contentType: 'application/json',
    payload: JSON.stringify(payload || {}),
    muteHttpExceptions: true,
  };
  let response;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      response = UrlFetchApp.fetch(url, options);
      break;
    } catch (err) {
      const message = err && err.message ? String(err.message) : String(err);
      const isTemporaryNetworkError = /address unavailable|timed out|timeout|connection|network/i.test(message);
      if (!isTemporaryNetworkError || attempt === 3) {
        throw new Error(`Telegram transport error: ${message.replace(botToken, '[redacted]')}`);
      }
      Utilities.sleep(500 * attempt);
    }
  }

  const responseCode = response.getResponseCode();
  let responseData;
  try {
    responseData = JSON.parse(response.getContentText());
  } catch (err) {
    throw new Error(`Telegram returned an invalid response (HTTP ${responseCode}).`);
  }
  if (!responseData || responseCode < 200 || responseCode >= 300 || !responseData.ok) {
    const description = responseData && responseData.description;
    throw new Error(`Telegram API error (HTTP ${responseCode}): ${description || 'Request was rejected.'}`);
  }
  return responseData.result;
}

function sendTelegramMessage(message, destinationChatId, replyMarkup) {
  if (!message || !message.trim()) throw new Error('Telegram message is empty.');
  const chatId = destinationChatId ||
    (PropertiesService.getScriptProperties().getProperty('TELEGRAM_CHAT_ID') || '').trim();
  if (!chatId) throw new Error('Set TELEGRAM_CHAT_ID in Script Properties.');

  const payload = {
    chat_id: chatId,
    text: message.trim(),
    parse_mode: 'HTML',
  };
  if (replyMarkup) payload.reply_markup = replyMarkup;
  telegramApiRequest('sendMessage', payload);
  Logger.log('Telegram message sent successfully.');
  return { success: true };
}

function inspectTelegramUpdates() {
  const updates = telegramApiRequest('getUpdates', {
    limit: 20,
    timeout: 0,
    allowed_updates: ['message'],
  }) || [];
  const details = updates.map(update => {
    const message = update.message || {};
    const chat = message.chat || {};
    const from = message.from || {};
    return {
      updateId: update.update_id,
      chatId: chat.id === undefined ? '' : String(chat.id),
      chatTitle: chat.title || chat.username || '',
      userId: from.id === undefined ? '' : String(from.id),
      username: from.username || '',
    };
  });
  Logger.log(JSON.stringify(details));
  return details;
}

function setupTelegramBot() {
  const properties = PropertiesService.getScriptProperties();
  const chatId = (properties.getProperty('TELEGRAM_CHAT_ID') || '').trim();
  const allowedUserIds = (properties.getProperty('TELEGRAM_ALLOWED_USER_IDS') || '')
    .split(',')
    .map(id => id.trim())
    .filter(Boolean);
  if (!chatId) throw new Error('Set TELEGRAM_CHAT_ID to the target group ID in Script Properties.');
  if (!allowedUserIds.length) {
    throw new Error('Set TELEGRAM_ALLOWED_USER_IDS to the permitted Telegram user ID(s), comma-separated.');
  }

  const bot = telegramApiRequest('getMe', {});
  if (properties.getProperty('TELEGRAM_BOT_ID') !== String(bot.id)) {
    properties.deleteProperty('TELEGRAM_LAST_UPDATE_ID');
  }
  properties.setProperty('TELEGRAM_BOT_ID', String(bot.id));
  properties.setProperty('TELEGRAM_BOT_USERNAME', bot.username);
  telegramApiRequest('deleteWebhook', { drop_pending_updates: false });
  const commands = [
    { command: 'start', description: 'Open the NJPD app and show commands' },
    { command: 'help', description: 'Show available bot commands' },
    { command: 'app', description: 'Open the NJPD family app' },
    { command: 'bescom', description: 'Send the BESCOM no-power email' },
    { command: 'bbmp_lights', description: 'Send the BBMP street-light email' },
    { command: 'road_repair', description: 'Send the BBMP road-repair email' },
    { command: 'dog_injection', description: 'Send the BBMP stray-dog email' },
    { command: 'chatid', description: 'Show this group chat ID' },
  ];
  telegramApiRequest('setMyCommands', {
    commands: commands,
    scope: { type: 'all_group_chats' },
  });
  telegramApiRequest('setMyCommands', {
    commands: commands.slice(0, 3),
    scope: { type: 'all_private_chats' },
  });

  const hasPollingTrigger = ScriptApp.getProjectTriggers()
    .some(trigger => trigger.getHandlerFunction() === 'processTelegramUpdates');
  if (!hasPollingTrigger) {
    ScriptApp.newTrigger('processTelegramUpdates').timeBased().everyMinutes(1).create();
  }
  return {
    success: true,
    message: `Connected @${bot.username}. The group is checked for authorized requests once per minute.`,
  };
}

function processTelegramUpdates() {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(5000)) {
    Logger.log('Another Telegram update check is already running.');
    return;
  }

  try {
    const properties = PropertiesService.getScriptProperties();
    const previousUpdateId = Number(properties.getProperty('TELEGRAM_LAST_UPDATE_ID') || 0);
    let updates;
    try {
      updates = telegramApiRequest('getUpdates', {
        offset: previousUpdateId + 1,
        limit: 100,
        timeout: 0,
        allowed_updates: ['message'],
      }) || [];
    } catch (err) {
      if (!err || !/^Telegram transport error:/.test(err.message || '')) throw err;
      Logger.log(`Telegram polling could not reach the API after retries: ${err.message}`);
      return;
    }

    updates.forEach(update => {
      if (Number(update.update_id) <= previousUpdateId) return;
      properties.setProperty('TELEGRAM_LAST_UPDATE_ID', String(update.update_id));
      try {
        processTelegramGroupMessage(update.message);
      } catch (err) {
        Logger.log(`Telegram update ${update.update_id} failed: ${err.message}`);
      }
    });
  } finally {
    lock.releaseLock();
  }
}

function processTelegramGroupMessage(message) {
  if (!message || !message.text || !message.chat || !message.from) return;
  const properties = PropertiesService.getScriptProperties();
  const targetChatId = (properties.getProperty('TELEGRAM_CHAT_ID') || '').trim();
  const botUsername = (properties.getProperty('TELEGRAM_BOT_USERNAME') || '').trim().replace(/^@/, '');
  const allowedUserIds = (properties.getProperty('TELEGRAM_ALLOWED_USER_IDS') || '')
    .split(',')
    .map(id => id.trim())
    .filter(Boolean);
  const chatId = String(message.chat.id);
  const inConfiguredGroup = chatId === targetChatId;
  const isPrivateChat = message.chat.type === 'private';
  const isGroupChat = message.chat.type === 'group' || message.chat.type === 'supergroup';
  if (!allowedUserIds.includes(String(message.from.id))) return;

  const commandMatch = message.text.trim().match(/^\/([A-Za-z0-9_]+)(?:@([A-Za-z0-9_]+))?(?:\s|$)/);
  if (commandMatch) {
    if (commandMatch[2] && commandMatch[2].toLowerCase() !== botUsername.toLowerCase()) return;
    const command = commandMatch[1].toLowerCase();
    if (command === 'chatid' && isGroupChat) {
      const chatTitle = message.chat.title || 'Telegram group';
      sendTelegramMessage(
        `${escapeTelegramHtml(chatTitle)} chat ID: <code>${escapeTelegramHtml(chatId)}</code>`,
        chatId
      );
      return;
    }
    if (!inConfiguredGroup && !isPrivateChat) return;
    if (command === 'start') {
      sendTelegramAppLink(chatId, true, isPrivateChat, message.text.trim().split(/\s+/)[1] || '');
      return;
    }
    if (command === 'help') {
      sendTelegramMessage(getTelegramHelpMessage(), chatId);
      return;
    }
    if (command === 'app') {
      sendTelegramAppLink(chatId, false, isPrivateChat);
      return;
    }
    if (!inConfiguredGroup) return;

    const emailActions = {
      bescom: { label: 'BESCOM no-power', send: sendBESCOMEmail },
      send_bescom_email: { label: 'BESCOM no-power', send: sendBESCOMEmail },
      bbmp_lights: { label: 'BBMP street-light', send: sendBBPMEmail },
      road_repair: { label: 'BBMP road-repair', send: sendRoadImprovementEmail },
      dog_injection: { label: 'BBMP stray-dog', send: sendDogInjectionEmail },
    };
    const emailAction = emailActions[command];
    if (emailAction) {
      sendTelegramPreparedEmail(emailAction, chatId);
    } else {
      sendTelegramMessage('Unknown command. Use /help to see available commands.', chatId);
    }
    return;
  }

  if (!inConfiguredGroup || !botUsername || !new RegExp(`@${botUsername}\\b`, 'i').test(message.text)) return;
  if (!/\bsend\s+bescom\s+email\b/i.test(message.text.replace(/@\w+/g, ' '))) return;
  sendTelegramPreparedEmail({ label: 'BESCOM no-power', send: sendBESCOMEmail }, chatId);
}

function getTelegramHelpMessage() {
  return [
    '<b>NJPD bot commands</b>',
    '<code>/start</code> — welcome message and app button',
    '<code>/help</code> — show this command list',
    '<code>/app</code> — open the NJPD app inside Telegram (from a group, continue in the bot’s private chat)',
    '<code>/bescom</code> — send the BESCOM no-power email',
    '<code>/bbmp_lights</code> — send the BBMP street-light email',
    '<code>/road_repair</code> — send the BBMP road-repair email',
    '<code>/dog_injection</code> — send the BBMP stray-dog email',
    '<code>/chatid</code> — show this group’s ID for setup',
    '',
    'In groups, choose a command from this bot’s command menu if typing it does not reach the bot.',
    'Email commands work only in the configured group and only for allowed user IDs.',
  ].join('\n');
}

function sendTelegramAppLink(chatId, includeHelp, isPrivateChat, startParameter) {
  const properties = PropertiesService.getScriptProperties();
  const appUrl = (properties.getProperty('TELEGRAM_WEB_APP_URL') || ScriptApp.getService().getUrl() || '').trim();
  if (!/^https:\/\/script\.google\.com\/(?:a\/)?macros\/.*\/exec(?:\?.*)?$/i.test(appUrl)) {
    sendTelegramMessage(
      'The web-app URL is missing or invalid. Set TELEGRAM_WEB_APP_URL to the deployed web-app URL from Deploy → Manage deployments (it should end in /exec).',
      chatId
    );
    return;
  }

  const botUsername = (properties.getProperty('TELEGRAM_BOT_USERNAME') || '').trim().replace(/^@/, '');
  if (isPrivateChat) {
    sendTelegramMessage(
      includeHelp ? 'Welcome. Tap below to open the NJPD app inside Telegram, or use /help for commands.' : 'Open the NJPD family app inside Telegram:',
      chatId,
      { inline_keyboard: [[{ text: 'Open NJPD Family App', web_app: { url: appUrl } }]] }
    );
    return;
  }

  if (!botUsername) throw new Error('Telegram bot username is not configured. Run setupTelegramBot.');
  const privateStartUrl = `https://t.me/${encodeURIComponent(botUsername)}?start=${encodeURIComponent(startParameter || 'app')}`;
  sendTelegramMessage(
    'Telegram only allows the app to launch inside a private chat with the bot. Tap below to open the bot privately, then tap Start or /app.',
    chatId,
    { inline_keyboard: [[{ text: 'Continue in Telegram', url: privateStartUrl }]] }
  );
}

function sendTelegramPreparedEmail(action, chatId) {
  let result;
  try {
    result = action.send();
  } catch (err) {
    Logger.log(`${action.label} email request failed: ${err.message}`);
    try {
      sendTelegramMessage(`❌ ${escapeTelegramHtml(action.label)} email failed: ${escapeTelegramHtml(err.message)}`, chatId);
    } catch (replyError) {
      Logger.log(`Could not report the ${action.label} email failure to Telegram: ${replyError.message}`);
    }
    return;
  }

  try {
    sendTelegramMessage(result || `✅ ${action.label} email sent successfully.`, chatId);
  } catch (err) {
    Logger.log(`${action.label} email was sent, but the Telegram confirmation failed: ${err.message}`);
  }
}

function escapeTelegramHtml(value) {
  return String(value || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function sendReminders() {
  const SHEET_ID = CONFIG.SPREADSHEET_ID;
  const SHEET_NAME = 'reminders';
  const RECIPIENTS = ["krishnajob2017@gmail.com", "sunainaa1206@gmail.com", "manamohanbehera63@gmail.com"];

  const sheet = SpreadsheetApp.openById(SHEET_ID).getSheetByName(SHEET_NAME);
  if (!sheet) throw new Error(`Sheet "${SHEET_NAME}" not found.`);
  const data = sheet.getDataRange().getValues();
  const calendar = CalendarApp.getDefaultCalendar();
  const today = new Date();
  let sentCount = 0;
  let telegramFailures = 0;
  let telegramError = '';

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
    try {
      sendTelegramMessage(telegramMsg);
    } catch (err) {
      telegramFailures++;
      if (!telegramError) telegramError = err.message;
      Logger.log(`Telegram delivery failed for "${taskClean}": ${err.message}`);
    }

    // Create Calendar Event
    calendar.createAllDayEvent(`✅ Reminder: ${taskClean}`, dueDate, {
      description: body
    });

    Logger.log(`✅ Reminder sent for "${taskClean}" due on ${dueDateStr}`);
    sentCount++;
  }
  return { success: true, sent: sentCount, telegramFailures, telegramError };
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
  sendTelegramMessage('🔔 Test reminder from Google Sheets!');
  return { success: true, message: 'Test message sent. Check Telegram.' };
}