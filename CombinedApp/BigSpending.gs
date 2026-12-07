const BIG_SPENDING_SUBCATEGORIES = {
  'Electronics Purchase': ['Mobile', 'Laptop', 'PC', 'Kitchen Gadgets', 'Headphone', 'Watch', 'Other'],
  'Gold Purchase': ['GRT', 'Malbar', 'Joylukas', 'Other'],
  'House Purchase': ['NRJD - Prakurti nagar', 'Kempegowda Nagar', 'Modi Garden'],
  'Stock Purchase': ['US stock (IND money)', 'MF (groww)', 'stocks (zerodha)', 'stocks (fyers)', 'trading (angelone)'],
};

function submitData(formData) {
  if (!formData || !formData.date || !formData.mainCat || !formData.subCat ||
      !formData.paidBy || !formData.paidVia || !formData.amt) {
    return { success: false, error: 'Please complete all required fields.' };
  }
  const allowedSubcategories = BIG_SPENDING_SUBCATEGORIES[formData.mainCat];
  if (!allowedSubcategories || !allowedSubcategories.includes(formData.subCat)) {
    return { success: false, error: 'Select a subcategory that matches the main category.' };
  }
  const amount = Number(formData.amt);
  if (!Number.isFinite(amount) || amount <= 0) {
    return { success: false, error: 'Amount must be a positive number.' };
  }
  const purchaseDate = new Date(formData.date);
  if (isNaN(purchaseDate.getTime())) {
    return { success: false, error: 'Please enter a valid purchase date.' };
  }

  const sheet = SpreadsheetApp.openById(CONFIG.SPREADSHEET_ID).getSheetByName('big_spending');
  if (!sheet) throw new Error('Sheet "big_spending" was not found.');

  const formattedDate = Utilities.formatDate(purchaseDate, Session.getScriptTimeZone(), 'd-MMM-yyyy');
  sheet.appendRow([
    formattedDate, formData.mainCat, formData.subCat, formData.paidBy,
    formData.paidTo || '', formData.paidVia, formData.txnNo || '',
    formData.comment || '', amount, formData.userAgent || '',
    formData.platform || '', `${formData.screenWidth || ''}x${formData.screenHeight || ''}`,
    formData.ipAddress || '',
  ]);
  return { success: true, message: 'Large purchase saved successfully.' };
}
