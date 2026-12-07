function doGet() {
  return HtmlService.createHtmlOutputFromFile('index');
}

function submitData(formData) {
  var sheetId = '1CvyvHbjekvnslOMsfjJj3efXcCTC-1jm8d5DotD684k';
  var sheetName = 'big_spending';

  var sheet = SpreadsheetApp.openById(sheetId).getSheetByName(sheetName);

  const formattedDate = Utilities.formatDate(new Date(formData.date), Session.getScriptTimeZone(), "d-MMM-yyyy");

  sheet.appendRow([
    formattedDate,
    formData.mainCat,
    formData.subCat,
    formData.paidBy,
    formData.paidTo,
    formData.paidVia,
    formData.txnNo,
    formData.comment,
    formData.amt,
    formData.userAgent,
    formData.platform,
    `${formData.screenWidth}x${formData.screenHeight}`,
    formData.ipAddress
  ]);
}
