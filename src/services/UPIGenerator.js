export const generateUPIString = (totalAmount, transactionRef) => {
  // CONFIGURATION: These should nominally come from environment variables or settings
  const MERCHANT_VPA = 'merchant@okaxis';
  const MERCHANT_NAME = 'QuickRetail POS';
  const CURRENCY = 'INR';
  const NOTE = 'Payment for Order #' + transactionRef.slice(-4);

  // Use URLSearchParams to ensure proper encoding of spaces and special chars
  const params = [
    `pa=${encodeURIComponent(MERCHANT_VPA)}`,
    `pn=${encodeURIComponent(MERCHANT_NAME)}`,
    `mc=5411`,
    `tr=${encodeURIComponent(transactionRef)}`,
    `tn=${encodeURIComponent(NOTE)}`,
    `am=${totalAmount.toFixed(2)}`,
    `cu=${CURRENCY}`
  ];

  return `upi://pay?${params.join('&')}`;
};
