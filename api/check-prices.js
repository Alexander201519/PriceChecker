export default async function handler(req, res) {
  // Security: only allow Vercel cron to call this
  if (req.headers.authorization !== `Bearer ${process.env.CRON_SECRET}`) {
    return res.status(401).end();
  }

  const { createClient } = await import('@supabase/supabase-js');
  const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_KEY);

  // Get all tracked items
  const { data: items } = await supabase.from('tracked_items').select('*');

  for (const item of items) {
    // Fetch new price
    const scraperUrl = `http://api.scraperapi.com?api_key=${process.env.SCRAPER_KEY}&url=${encodeURIComponent(item.url)}&autoparse=true`;
    const r = await fetch(scraperUrl);
    const d = await r.json();
    const newPrice = parseFloat(d.pricing || d.price);

    if (!newPrice) continue;

    // Update price in DB
    await supabase.from('tracked_items').update({ current_price: newPrice }).eq('id', item.id);

    // Log price history
    await supabase.from('price_history').insert({ item_id: item.id, price: newPrice });

    // Send email alert if price dropped below target
    if (item.target_price && newPrice <= item.target_price) {
      await sendAlert(item, newPrice);
    }
  }

  res.json({ ok: true });
}

async function sendAlert(item, newPrice) {
  await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${process.env.re_Xi5ng9yp_48SxrjpoFaWB9tE8qUkc76i4}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: 'alerts@yourapp.com',
      to: item.user_email,
      subject: `🎯 Price drop: ${item.name}`,
      html: `
        <h2>Price dropped!</h2>
        <p><strong>${item.name}</strong> is now <strong>$${newPrice}</strong></p>
        <p>Your target was $${item.target_price}</p>
        <a href="${item.url}">Buy now →</a>
      `
    })
  });
}
