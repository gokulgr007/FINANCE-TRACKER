function escapeCsvCell(value) {
  if (value === null || value === undefined) return '';
  const str = String(value);
  // Mitigate CSV formula injection in spreadsheet apps
  const safeStr = /^[=+\-@]/.test(str) ? `'${str}` : str;
  if (/[",\n\r]/.test(safeStr)) {
    return `"${safeStr.replace(/"/g, '""')}"`;
  }
  return safeStr;
}

function transactionsToCsv(transactions) {
  const headers = [
    'Date',
    'Type',
    'Category',
    'Description',
    'Amount',
    'Payment Method',
    'Notes',
    'Recurring',
  ];

  const rows = transactions.map((tx) => [
    tx.date ? new Date(tx.date).toISOString().slice(0, 10) : '',
    tx.type || '',
    tx.category || '',
    tx.description || '',
    Number(tx.amount || 0).toFixed(2),
    tx.paymentMethod || '',
    tx.notes || '',
    tx.recurringId ? 'Yes' : 'No',
  ]);

  return [headers, ...rows]
    .map((row) => row.map(escapeCsvCell).join(','))
    .join('\n');
}

module.exports = {
  escapeCsvCell,
  transactionsToCsv,
};
