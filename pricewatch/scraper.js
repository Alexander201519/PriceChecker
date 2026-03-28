require('dotenv').config();

/**
 * Scrapes price and name from a URL.
 * Uses ScraperAPI's auto-parse first, then falls back to 
 * Google Gemini AI (Free) for unknown site layouts.
 */
async function scrapePrice(url) {
  try {
    // Step 1: ScraperAPI auto-parse (Amazon, eBay, Walmart, etc.)
    const apiUrl = `http://api.scraperapi.com?api_key=${process.env.SCRAPER_KEY}&url=${encodeURIComponent(url)}&autoparse=true`;
    const res = await fetch(apiUrl);
    const data = await res.json();

    // Clean the price string (removes symbols like $ or commas)
    let rawPrice = data.pricing || data.price || data.offers?.price;
    if (typeof rawPrice === 'string') {
      rawPrice = rawPrice.replace(/[^0-9.]/g, '');
    }

    const price = parseFloat(rawPrice);

    if (price && !isNaN(price)) {
      console.log(`[Scraper] Success via Auto-Parse: ${price}`);
      return { price, name: data.name || "Unknown Product" };
    }

    // Step 2: Fallback - Get raw HTML and use Gemini AI (Free Tier)
    console.log(`[Scraper] Auto-parse failed. Trying Gemini AI fallback...`);
    
    const htmlRes = await fetch(
      `http://api.scraperapi.com?api_key=${process.env.SCRAPER_KEY}&url=${encodeURIComponent(url)}`
    );
    const html = await htmlRes.text();

    const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${process.env.GEMINI_API_KEY}`;
    
    const aiRes = await fetch(geminiUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{
          parts: [{
            text: `Find the product name and current sale price in this HTML. 
                   Return ONLY a JSON object like {"name": "Product Name", "price": 12.99}. 
                   If you can't find it, guess based on the text.
                   HTML: ${html.substring(0, 15000)}`
          }]
        }],
        generationConfig: {
          responseMimeType: "application/json"
        }
      })
    });

    const aiData = await aiRes.json();
    
    // Extracting the JSON from Gemini's response structure
    if (aiData.candidates && aiData.candidates[0].content.parts[0].text) {
      const result = JSON.parse(aiData.candidates[0].content.parts[0].text);
      console.log(`[Scraper] Success via Gemini AI: ${result.price}`);
      return { 
        price: parseFloat(result.price), 
        name: result.name || "Unknown Product" 
      };
    }

    throw new Error("Could not extract price from HTML");

  } catch (error) {
    console.error(`[Scraper] Error: ${error.message}`);
    return { price: null, name: null };
  }
}

module.exports = { scrapePrice };