import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import path from "path";
import { fileURLToPath } from "url";
import fetch from "node-fetch";

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());

// Serve static frontend files
const publicDir = path.join(__dirname, "public");
app.use(express.static(publicDir));

// Simple Reddit proxy for travel-related posts
// Example: /api/reddit?query=tokyo travel
app.get("/api/reddit", async (req, res) => {
  try {
    const query = req.query.query || "travel";
    const encoded = encodeURIComponent(query);
    const url = `https://www.reddit.com/search.json?q=${encoded}&sort=hot&limit=10`;

    const response = await fetch(url, {
      headers: {
        "User-Agent": "ai-travel-webapp/1.0 (by u/yourusername)"
      }
    });

    if (!response.ok) {
      return res.status(response.status).json({ error: "Failed to fetch from Reddit" });
    }

    const json = await response.json();
    const items = (json.data?.children || []).map((c) => ({
      id: c.data.id,
      title: c.data.title,
      url: `https://www.reddit.com${c.data.permalink}`,
      score: c.data.score,
      subreddit: c.data.subreddit,
      author: c.data.author
    }));

    res.json({ items });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Internal server error" });
  }
});

// Fallback: serve index.html for root
app.get("*", (_req, res) => {
  res.sendFile(path.join(publicDir, "index.html"));
});

app.listen(PORT, () => {
  console.log(`Server running at http://localhost:${PORT}`);
});

