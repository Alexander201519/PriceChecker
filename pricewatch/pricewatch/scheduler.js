const cron = require('node-cron');
const db = require('./db');
const { scrapePrice } = require('./scraper');
const { sendAlert } = require('./mailer');
const { sendSMS } = require('./sms');

// Runs every 6 hours
cron.schedule('0 */6 * * *', async () => {
  console.log('[Scheduler] Starting price check...');

  let items;
  try {
    [items] = await db.execute(`
      SELECT ti.*, u.email AS user_email, u.name AS user_name, u.phone AS user_phone
      FROM tracked_items ti
      JOIN users u ON ti.user_id = u.id
    `);
  } catch (e) {
    console.error('[Scheduler] DB error:', e.message);
    return;
  }

  console.log(`[Scheduler] Checking ${items.length} items...`);

  for (const item of items) {
    try {
      const { price: newPrice } = await scrapePrice(item.url);
      if (!newPrice || isNaN(newPrice)) continue;

      // Save to price history
      await db.execute(
        'INSERT INTO price_history (item_id, price) VALUES (?, ?)',
        [item.id, newPrice]
      );

      // Update current price
      await db.execute(
        'UPDATE tracked_items SET current_price = ? WHERE id = ?',
        [newPrice, item.id]
      );

      const oldPrice = parseFloat(item.current_price);
      const hitTarget = item.target_price && newPrice <= parseFloat(item.target_price);
      const bigDrop = oldPrice > 0 && newPrice < oldPrice * 0.9; // more than 10% drop

      if (hitTarget || bigDrop) {
        // Send email alert
        await sendAlert({
          toEmail: item.user_email,
          itemName: item.name,
          oldPrice,
          newPrice,
          itemUrl: item.url,
        });

        // Send SMS alert if the user has a phone number
        if (item.user_phone) {
          await sendSMS(
            item.user_phone,
            `Price Drop! ${item.name} is now $${newPrice}. ${item.url}`
          );
        }

        await db.execute(
          'INSERT INTO alerts_sent (user_id, item_id, old_price, new_price) VALUES (?, ?, ?, ?)',
          [item.user_id, item.id, oldPrice, newPrice]
        );

        console.log(`[Scheduler] Alert sent for "${item.name}" → $${newPrice}`);
      }
    } catch (e) {
      console.error(`[Scheduler] Failed on "${item.name}":`, e.message);
    }
  }

  console.log('[Scheduler] Price check complete.');
});

console.log('[Scheduler] Running — checks every 6 hours.');