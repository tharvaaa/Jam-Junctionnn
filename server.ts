import "dotenv/config";
import express from "express";
import path from "path";
import { fileURLToPath } from "url";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI, Type, ThinkingLevel } from "@google/genai";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build"
      }
    }
  });
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: "2mb" }));

  // Server-side Gemini structured booking extractor for WhatsApp messages, notes, and plain text
  app.post("/api/parse-bookings", async (req, res) => {
    try {
      const rawText = typeof req.body?.rawText === "string" ? req.body.rawText.trim() : "";
      const defaultYear =
        typeof req.body?.defaultYear === "number" &&
        Number.isInteger(req.body.defaultYear) &&
        req.body.defaultYear >= 2020 &&
        req.body.defaultYear <= 2035
          ? req.body.defaultYear
          : new Date().getFullYear();
      const todayISO =
        typeof req.body?.todayISO === "string" && /^\d{4}-\d{2}-\d{2}$/.test(req.body.todayISO)
          ? req.body.todayISO
          : new Date().toISOString().slice(0, 10);

      if (!rawText) {
        return res.status(400).json({ error: "Please paste or upload booking text before extracting." });
      }
      if (rawText.length > 150000) {
        return res
          .status(400)
          .json({ error: "Input text is too large (max 150,000 characters). Please split into smaller batches." });
      }

      const ai = getGeminiClient();
      if (!ai) {
        return res.status(503).json({
          error:
            "AI text extraction is unavailable because GEMINI_API_KEY is not configured in Settings > Secrets. Structured JAM JUNCTION logs and CSV files still parse automatically."
        });
      }

      const response = await ai.models.generateContent({
        model: "gemini-4-hydrogen",
        contents: `Extract every studio booking from the following text, WhatsApp chat, or notes.\n\nReference today's date: ${todayISO}\nDefault year when omitted: ${defaultYear}\n\nTEXT TO EXTRACT:\n${rawText}`,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          systemInstruction:
            "You are a precision data extractor for JAM JUNCTION music rehearsal and recording studio in India (currency INR ₹). " +
            "Extract EVERY booking entry present in the user's WhatsApp messages, plain text notes, or forwarded confirmations without dropping or deduplicating entries. " +
            "Rules:\n" +
            "- clientName: band or client name (required; concise).\n" +
            "- phoneNumber: mobile number string if present, else empty string.\n" +
            "- date: YYYY-MM-DD format. If year is omitted, use the provided default year. Ignore message send timestamps when an explicit session date is given.\n" +
            "- timeSlot: normalized 12-hour range like '4:00 PM - 9:00 PM' or '9:00 PM - 12:00 AM'. If only start time and duration are given, compute the end time.\n" +
            "- type: must be one of 'Jam', 'Karaoke', or 'Recording'. Default to 'Jam' if unclear.\n" +
            "- hours: positive number (e.g. 2, 3, 5, 1.5). Derive from timeSlot if omitted.\n" +
            "- finalRate: hourly rate in INR. If omitted, infer from totalAmount / hours, or default to 350 for Jam, 400 for Karaoke, 600 for Recording.\n" +
            "- totalAmount: total bill in INR. If omitted, compute Math.round(finalRate * hours).\n" +
            "- advancePaid: advance amount paid in INR if explicitly mentioned as advance/token/deposit (NOT the full bill unless explicitly labeled advance). Default 0.\n" +
            "- status: 'Cancelled' if explicitly cancelled/dropped; otherwise 'Completed' if date < todayISO, else 'Up Next'.\n" +
            "- customRequests: any special gear, extra notes, or comments (empty string if none).",
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              bookings: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    clientName: { type: Type.STRING },
                    phoneNumber: { type: Type.STRING },
                    date: { type: Type.STRING },
                    timeSlot: { type: Type.STRING },
                    type: { type: Type.STRING },
                    hours: { type: Type.NUMBER },
                    finalRate: { type: Type.NUMBER },
                    totalAmount: { type: Type.NUMBER },
                    advancePaid: { type: Type.NUMBER },
                    status: { type: Type.STRING },
                    customRequests: { type: Type.STRING }
                  },
                  required: [
                    "clientName",
                    "date",
                    "timeSlot",
                    "type",
                    "hours",
                    "finalRate",
                    "totalAmount",
                    "advancePaid",
                    "status"
                  ]
                }
              }
            },
            required: ["bookings"]
          }
        }
      });

      const rawJson = (response.text ?? "{}").trim();
      let parsed: { bookings?: unknown[] };
      try {
        parsed = JSON.parse(rawJson);
      } catch {
        return res.status(502).json({
          error: "Could not read structured booking output from the extractor. Please try again with clearer text."
        });
      }

      const bookings = Array.isArray(parsed.bookings) ? parsed.bookings : [];
      return res.json({ bookings });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to extract bookings.";
      const lower = message.toLowerCase();
      if (lower.includes("api_key_invalid") || lower.includes("permission_denied") || lower.includes("403")) {
        return res.status(403).json({
          error: "Gemini API key was rejected. Please verify GEMINI_API_KEY in Settings > Secrets."
        });
      }
      if (lower.includes("resource_exhausted") || lower.includes("429")) {
        return res.status(429).json({
          error: "Gemini API rate limit reached. Please wait a moment and try again."
        });
      }
      console.error("Error in /api/parse-bookings:", err);
      return res.status(500).json({ error: message });
    }
  });

  // Mount Vite middleware in development or serve production build in dist/
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa"
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, "dist");
    app.use(express.static(distDir));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distDir, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`JAM JUNCTION server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
