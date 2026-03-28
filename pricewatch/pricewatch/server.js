const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const db = require('./db');
const { scrapePrice } = require('./scraper');
const { sendAlert } = require('./mailer');
const path = require('path');

const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

const SECRET = process.env.JWT_SECRET || 'super-secret-key';

// Middleware: verify JWT
function authMiddleware(req, res, next) {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];
    if (!token) return res.status(401).json({ error: 'No token provided.' });
    try {
        req.user = jwt.verify(token, SECRET);
        next();
    } catch {
        res.status(401).json({ error: 'Invalid token.' });
    }
}

// SIGNUP WITH VERIFICATION CODE
app.post('/api/signup', async (req, res) => {
    const { email, password, name, phone } = req.body;
    if (!email || !password || !name) {
        return res.status(400).json({ error: 'Email, password and name are required.' });
    }

    try {
        const hashedPassword = await bcrypt.hash(password, 10);
        const code = Math.floor(100000 + Math.random() * 900000).toString(); // 6-digit code

        await db.execute(
            'INSERT INTO users (email, password, name, phone, verification_code, is_verified) VALUES (?, ?, ?, ?, ?, 0)',
            [email, hashedPassword, name, phone || null, code]
        );

        await sendAlert({
            toEmail: email,
            itemName: "Verification Security Code",
            oldPrice: 0,
            newPrice: 0,
            itemUrl: "#",
            isVerification: true,
            verificationCode: code
        });

        res.json({ message: 'Verification code sent to email.' });
    } catch (e) {
        console.error(e);
        res.status(400).json({ error: 'Email already registered.' });
    }
});

// VERIFY EMAIL
app.post('/api/verify', async (req, res) => {
    const { email, code } = req.body;
    try {
        const [users] = await db.execute(
            'SELECT * FROM users WHERE email = ? AND verification_code = ?',
            [email, code]
        );

        if (users.length > 0) {
            await db.execute('UPDATE users SET is_verified = 1 WHERE email = ?', [email]);
            res.json({ success: true });
        } else {
            res.status(400).json({ error: 'Invalid or expired code.' });
        }
    } catch (e) {
        res.status(500).json({ error: 'Verification failed.' });
    }
});

// LOGIN
app.post('/api/login', async (req, res) => {
    const { email, password } = req.body;
    try {
        const [users] = await db.execute('SELECT * FROM users WHERE email = ?', [email]);
        const user = users[0];

        if (!user || !(await bcrypt.compare(password, user.password))) {
            return res.status(401).json({ error: 'Invalid credentials.' });
        }

        if (user.is_verified === 0) {
            return res.status(403).json({ error: 'Please verify your email first.', unverified: true });
        }

        const token = jwt.sign({ id: user.id, email: user.email, name: user.name }, SECRET);
        res.json({ token, user: { name: user.name, email: user.email } });
    } catch (e) {
        res.status(500).json({ error: 'Login error.' });
    }
});

// GET all tracked items for the logged-in user
app.get('/api/items', authMiddleware, async (req, res) => {
    try {
        const [items] = await db.execute(
            'SELECT * FROM tracked_items WHERE user_id = ? ORDER BY created_at DESC',
            [req.user.id]
        );
        res.json(items);
    } catch (e) {
        res.status(500).json({ error: 'Failed to fetch items.' });
    }
});

// ADD a new tracked item (scrapes price immediately)
app.post('/api/items', authMiddleware, async (req, res) => {
    const { url, target_price } = req.body;
    if (!url) return res.status(400).json({ error: 'URL is required.' });

    try {
        const { price, name } = await scrapePrice(url);

        const [result] = await db.execute(
            'INSERT INTO tracked_items (user_id, name, url, current_price, original_price, target_price) VALUES (?, ?, ?, ?, ?, ?)',
            [req.user.id, name || 'Unknown Product', url, price, price, target_price || null]
        );

        if (price) {
            await db.execute(
                'INSERT INTO price_history (item_id, price) VALUES (?, ?)',
                [result.insertId, price]
            );
        }

        res.json({ id: result.insertId, name, price });
    } catch (e) {
        console.error(e);
        res.status(500).json({ error: 'Failed to add item.' });
    }
});

// DELETE a tracked item
app.delete('/api/items/:id', authMiddleware, async (req, res) => {
    try {
        await db.execute(
            'DELETE FROM tracked_items WHERE id = ? AND user_id = ?',
            [req.params.id, req.user.id]
        );
        res.json({ success: true });
    } catch (e) {
        res.status(500).json({ error: 'Failed to delete item.' });
    }
});

// GET price history for a specific item
app.get('/api/items/:id/history', authMiddleware, async (req, res) => {
    try {
        const [history] = await db.execute(
            `SELECT ph.price, ph.checked_at 
             FROM price_history ph
             JOIN tracked_items ti ON ph.item_id = ti.id
             WHERE ph.item_id = ? AND ti.user_id = ?
             ORDER BY ph.checked_at ASC`,
            [req.params.id, req.user.id]
        );
        res.json(history);
    } catch (e) {
        res.status(500).json({ error: 'Failed to fetch history.' });
    }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Server running on port ${PORT}`));