// server.js
import express from "express";
import cors from "cors";
import axios from "axios";
import NodeCache from "node-cache";
import dotenv from "dotenv";

dotenv.config();

const app = express();
app.use(cors());
app.use(express.json());

// Cache setup
const cacheTTL = process.env.CACHE_TTL ? parseInt(process.env.CACHE_TTL) : 60;
const cache = new NodeCache({ stdTTL: cacheTTL, checkperiod: cacheTTL * 2 });

const BASE_URL = "https://api.coingecko.com/api/v3";

// Default settings from .env
const DEFAULT_COIN = process.env.DEFAULT_COIN || "bitcoin";
const DEFAULT_VS_CURRENCY = process.env.DEFAULT_VS_CURRENCY || "usd";
const DEFAULT_DAYS = process.env.DEFAULT_DAYS || "30";

// Cache key generator
const cacheKey = (url) => `cache_${url}`;

// 🕹️ Health check route
app.get("/", (_, res) => {
  res.send("✅ Crypto Proxy API is running successfully on Railway");
});

// 📊 OHLC endpoint — for candlestick charts
app.get("/api/ohlc", async (req, res) => {
  const { coin = DEFAULT_COIN, vs_currency = DEFAULT_VS_CURRENCY, days = DEFAULT_DAYS } = req.query;
  const url = `${BASE_URL}/coins/${coin}/ohlc?vs_currency=${vs_currency}&days=${days}`;

  const cached = cache.get(cacheKey(url));
  if (cached) return res.json(cached);

  try {
    const { data } = await axios.get(url);
    const formatted = data.map((item) => ({
      DateTime: new Date(item[0]).toISOString(),
      Open: item[1],
      High: item[2],
      Low: item[3],
      Close: item[4],
    }));

    cache.set(cacheKey(url), formatted);
    res.json(formatted);
  } catch (error) {
    console.error("Error fetching OHLC:", error.message);
    res.status(500).json({ error: "Failed to fetch OHLC data" });
  }
});

// 💰 Market endpoint — price + volume data
app.get("/api/market", async (req, res) => {
  const { coin = DEFAULT_COIN, vs_currency = DEFAULT_VS_CURRENCY, days = DEFAULT_DAYS } = req.query;
  const url = `${BASE_URL}/coins/${coin}/market_chart?vs_currency=${vs_currency}&days=${days}`;

  const cached = cache.get(cacheKey(url));
  if (cached) return res.json(cached);

  try {
    const { data } = await axios.get(url);
    const prices = data.prices || [];
    const volumes = new Map(data.total_volumes.map(([t, v]) => [Math.floor(t / 1000), v]));

    const merged = prices.map(([t, price]) => ({
      DateTime: new Date(t).toISOString(),
      Price: price,
      Volume: volumes.get(Math.floor(t / 1000)) || null,
    }));

    cache.set(cacheKey(url), merged);
    res.json(merged);
  } catch (error) {
    console.error("Error fetching market data:", error.message);
    res.status(500).json({ error: "Failed to fetch market data" });
  }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`🚀 Server running on port ${PORT}`));
