// api/scrape.js  (this runs on Vercel as a serverless function)
export default async function handler(req, res) {
  const { url } = req.query;
  if (!url) return res.status(400).json({ error: 'No URL' });

  // Fetch the page through ScraperAPI
  const scraperUrl = `http://api.scraperapi.com?api_key=a7a394a4aa7e75ea883886f7c5c1aad9&url=${encodeURIComponent(url)}&autoparse=true`;
  const response = await fetch(scraperUrl);
  const data = await response.json();

  // ScraperAPI returns parsed price for Amazon automatically
  res.json({ price: data.pricing || data.price || null, name: data.name || null });
}