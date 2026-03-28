require('dotenv').config();

async function sendAlert(params) {
  const { toEmail, itemName, oldPrice, newPrice, itemUrl, isVerification, verificationCode } = params;
  
  let subject, htmlBody;

  if (isVerification) {
    subject = `🛡️ Your PriceWatch Verification Code: ${verificationCode}`;
    htmlBody = `
      <div style="font-family:sans-serif; max-width:500px; margin:20px auto; padding:30px; border:1px solid #e5e7eb; border-radius:12px;">
        <h2 style="color:#111827; margin-bottom:10px;">Verify your email</h2>
        <p style="color:#6b7280; font-size:16px;">Use the code below to complete your PriceWatch registration and start tracking.</p>
        <div style="background:#f3f4f6; padding:20px; text-align:center; font-size:32px; font-weight:bold; letter-spacing:8px; color:#2563eb; border-radius:8px; margin:25px 0;">
          ${verificationCode}
        </div>
        <p style="color:#9ca3af; font-size:12px;">If you didn't request this, you can safely ignore this email.</p>
      </div>`;
  } else {
    const drop = Math.round(((oldPrice - newPrice) / oldPrice) * 100);
    subject = `🎯 Price dropped ${drop}% — ${itemName}`;
    htmlBody = `<h1>Price drop alert!</h1><p>${itemName} is now $${newPrice}.</p><a href="${itemUrl}">View Item</a>`;
  }

  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${process.env.RESEND_KEY}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      from: 'PriceWatch <onboarding@resend.dev>',
      to: toEmail,
      subject: subject,
      html: htmlBody
    })
  });

  return await res.json();
}

module.exports = { sendAlert };