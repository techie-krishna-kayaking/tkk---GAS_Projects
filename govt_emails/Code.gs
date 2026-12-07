function doGet() {
  return HtmlService.createHtmlOutputFromFile('Index');
}

function sendBESCOMEmail() {
  try {
    const recipient = "helpline@bescom.co.in";
    const ccRecipient = "aeen6subdivision@gmail.com, aeek2.work@gmail.com, aeek2@bescom.co.in, sunainaa1206@gmail.com";
    const subject = "NO POWER - Kempegowda Nagar - Sunkadakatte - MAGADI ROAD";

    const htmlBody = `
      <div style="font-family: Arial, sans-serif; font-size: 14px;">
        <p><strong style="font-size:16px;">Dear BESCOM,</strong></p>
        <p><strong>SUBJECT:</strong> <span style="font-family: Georgia;">NO POWER - Kempegowda Nagar - Sunkadakatte - MAGADI ROAD</span></p>
        <p><strong>Name:</strong> Krishna<br><strong>Number:</strong> <span style="color: blue;">7676174451</span></p>
        <p><strong>Address:</strong><br>#140, New Jagannath Puri Dham,<br>Police compound road,<br>Vishwaneedam PO, College stop,<br>Kempegowdanagar, Magadi Main Road,<br>Byadarahalli, Bengaluru, Karnataka 560091</p>
        <p><strong>ISSUE:</strong> <span style="color: red;">There is NO Power in Kempegowda Nagar</span><br><strong>SUB-STATION:</strong> Sunkadakatte<br><strong>LOCATION:</strong> <a href="https://g.co/kgs/bkZmUJQ">https://g.co/kgs/bkZmUJQ</a></p>
        <p>Thanks & Regards,<br><strong>Krishna</strong></p>
        <p style="font-size:12px; color: gray;">[reply all to this email...]</p>
      </div>
    `;

    MailApp.sendEmail({
      to: recipient,
      cc: ccRecipient,
      subject: subject,
      htmlBody: htmlBody
    });

    return "✅ BESCOM email sent successfully!";
  } catch (error) {
    Logger.log("Error sending BESCOM email: " + error.message);
    throw new Error("Error sending BESCOM email: " + error.message);
  }
}

function sendBBPMEmail() {
  try {
    const recipient = "jcrr@rediffmail.com,comm@bbmp.gov.in, zc-rrnagar@bbmp.gov.in"; 
    const ccRecipient = "bbmplalc@gmail.com";
    const subject = "Urgent Request for Repair of Non-Functional Street Lights";

    const htmlBody = `
      <div style="font-family: Arial, sans-serif; font-size: 14px;">
        <p><strong>Dear Sir,</strong></p>
        <p>I hope this message finds you well. I am writing to bring to your attention an issue regarding non-functional street lights in our area, causing safety concerns for residents.</p>
        <p><strong>Location Affected:</strong> <span style="color: red;">Police Compound Road (Kempegowda Nagar, Magadi Road)</span></p>
        <p>The lights have not been working for several days, resulting in:</p>
        <ul>
          <li>Increased fear of criminal activity</li>
          <li>Higher chance of accidents</li>
          <li>Inconvenience for women, children, and pedestrians</li>
        </ul>
        <p>We kindly request BBMP to take immediate action to repair the lights and ensure public safety.</p>
        <p>Thank you for your attention.</p>
        <p>Regards,<br><strong>Krishna | 7676174451</strong><br>#140, Police Compound Road,<br>Kempegowda Nagar, Bengaluru - 560 091</p>
      </div>
    `;

    MailApp.sendEmail({
      to: recipient,
      cc: ccRecipient,
      subject: subject,
      htmlBody: htmlBody
    });

    return "✅ BBMP - Street Light email sent successfully!";
  } catch (error) {
    Logger.log("Error sending BBMP email: " + error.message);
    throw new Error("Error sending BBMP email: " + error.message);
  }
}

function sendRoadImprovementEmail() {
  try {
    const recipient = "comm@bbmp.gov.in, ceroadinfrastructure@gmail.com";
    const subject = "Request for Road Repair Due to Incomplete Roadworks @ Kempegowda Nagar";

    const htmlBody = `
      <div style="font-family: Arial, sans-serif; font-size: 14px;">
        <p><strong>Dear BBMP Commissioner,</strong></p>
        <p>I am writing to highlight the issue of incomplete roadworks in Kempegowda Nagar. Digging was done, but the roads have not been repaired, leading to:</p>
        <ul>
          <li>Uneven and damaged roads</li>
          <li>Risk of accidents</li>
          <li>Daily commuter inconvenience</li>
        </ul>
        <p>We request BBMP to conduct a survey and take necessary action to repair and restore road conditions promptly.</p>
        <p>Thank you for your attention.</p>
        <p>Regards,<br><strong>Krishna | 7676174451</strong><br>#140, Police Compound Road,<br>Kempegowda Nagar, Near Magadi Main Road,<br>Vishwaneedam Post, Bengaluru, Karnataka 560091</p>
      </div>
    `;

    MailApp.sendEmail({
      to: recipient,
      subject: subject,
      htmlBody: htmlBody
    });

    return "✅ BBMP - Road improvement email sent successfully!";
  } catch (error) {
    Logger.log("Error sending Road Improvement email: " + error.message);
    throw new Error("Error sending Road Improvement email: " + error.message);
  }
}

function sendDogInjectionEmail() {
  try {
    const recipient = "comm@bbmpgov.in, jointdirector01@gmail.com, adahrrn01@rediffmail.com, commissionerahvs@gmail.com, comm.ahvs-ka@gov.in, dirahvs@gmail.com, dir-ah@nic.in";
    const subject = "Request for Addressing Increasing Number of Stray Dogs in Our Locality @ Kempegowda Nagar";

    const htmlBody = `
      <div style="font-family: Arial, sans-serif; font-size: 14px;">
        <p><strong>Subject:</strong> Addressing Increasing Number of Stray Dogs</p>
        <p><strong>Dear Sir/Madam,</strong></p>
        <p>There has been a significant increase in stray dogs in Kempegowda Nagar, causing serious concerns:</p>
        <ul>
          <li>Constant barking & disturbance</li>
          <li>Aggressive behavior towards residents</li>
          <li>Unsafe for children and pedestrians</li>
          <li>Health and hygiene issues</li>
        </ul>
        <p>Approximately 100–140 dogs are seen across 4–5 streets. We request that a team be sent to vaccinate and manage the situation humanely.</p>
        <p>Thank you for your support in keeping our community safe and peaceful.</p>
        <p>Sincerely,<br><strong>Krishna | 7676174451</strong><br>#140, New Jagannath Puri Dham,<br>Police Compound Road,<br>Kempegowda Nagar,<br>Vishwaneedam PO,<br>Bangalore - 560 091</p>
      </div>
    `;

    MailApp.sendEmail({
      to: recipient,
      subject: subject,
      htmlBody: htmlBody
    });

    return "✅ BBMP Dog injection email sent successfully!";
  } catch (error) {
    Logger.log("Error sending Dog Injection email: " + error.message);
    throw new Error("Error sending Dog Injection email: " + error.message);
  }
}
