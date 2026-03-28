require('dotenv').config();

async function sendSMS(phone, message) {
  try {
    const response = await fetch('https://textbelt.com/text', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        phone: phone,
        message: message,
        key: process.env.TEXTBELT_KEY || 'textbelt', // 'textbelt' = 1 free/day
      }),
    });
    const data = await response.json();
    console.log('[SMS] Status:', data.success ? 'Sent' : 'Failed', data.error || '');
    return data;
  } catch (error) {
    console.error('[SMS] Error:', error);
  }
}

module.exports = { sendSMS };