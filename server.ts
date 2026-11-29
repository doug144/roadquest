import 'dotenv/config';
import http from 'node:http';
import path from 'node:path';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import express from 'express';

const PORT = Number(process.env.PORT || 3000);

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, storage: 'firestore' });
  });

  app.get('/api/maps-config', (_req, res) => {
    const apiKey =
      process.env.VITE_GOOGLE_MAPS_API_KEY ||
      process.env.GOOGLE_MAPS_API_KEY ||
      '';
    res.json({ apiKey });
  });

  app.get('/api/static-map', async (req, res) => {
    const apiKey =
      process.env.GOOGLE_MAPS_API_KEY?.trim() ||
      process.env.VITE_GOOGLE_MAPS_API_KEY?.trim() ||
      '';
    if (!apiKey) {
      res.status(503).json({ error: 'Maps API key not configured.' });
      return;
    }

    const rawCenter = typeof req.query.center === 'string' ? req.query.center.trim() : '';
    const centerMatch = rawCenter.match(/^(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)$/);
    if (!centerMatch) {
      res.status(400).json({ error: 'Invalid center coordinates.' });
      return;
    }
    const lat = Number(centerMatch[1]);
    const lng = Number(centerMatch[2]);
    if (!Number.isFinite(lat) || lat < -85 || lat > 85 || !Number.isFinite(lng) || lng < -180 || lng > 180) {
      res.status(400).json({ error: 'Coordinates out of bounds.' });
      return;
    }

    const zoom = Math.max(1, Math.min(18, Math.round(Number(req.query.zoom) || 8)));
    const width = Math.max(200, Math.min(640, Math.round(Number(req.query.width) || 640)));
    const height = Math.max(160, Math.min(640, Math.round(Number(req.query.height) || 285)));
    const scale = req.query.scale === '1' ? '1' : '2';
    const rawType = typeof req.query.maptype === 'string' ? req.query.maptype : 'roadmap';
    const maptype = ['roadmap', 'terrain', 'satellite', 'hybrid'].includes(rawType)
      ? rawType
      : 'roadmap';

    const params = new URLSearchParams({
      center: `${lat.toFixed(6)},${lng.toFixed(6)}`,
      zoom: String(zoom),
      size: `${width}x${height}`,
      scale,
      maptype,
      format: 'png',
      key: apiKey,
      solution_id: 'gmp_mcp_codeassist_v1_aistudio',
    });

    try {
      const upstream = await fetch(
        `https://maps.googleapis.com/maps/api/staticmap?${params.toString()}`
      );
      if (!upstream.ok) {
        res.status(upstream.status).json({ error: 'Static map request failed.' });
        return;
      }
      const contentType = upstream.headers.get('content-type') || 'image/png';
      const arrayBuf = await upstream.arrayBuffer();
      res.setHeader('Content-Type', contentType);
      res.setHeader('Cache-Control', 'public, max-age=300');
      res.send(Buffer.from(arrayBuf));
    } catch {
      res.status(502).json({ error: 'Could not reach Maps Static API.' });
    }
  });

  const geminiRateBuckets = new Map<string, { count: number; resetAt: number }>();

  app.get('/api/gemini/status', (_req, res) => {
    const configured = Boolean(process.env.GEMINI_API_KEY?.trim());
    res.json({ configured });
  });

  app.post('/api/gemini/waypoint-guide', async (req, res) => {
    const clientIp =
      (req.headers['x-forwarded-for'] as string | undefined)?.split(',')[0]?.trim() ||
      req.socket.remoteAddress ||
      'unknown';
    const nowMs = Date.now();
    const windowMs = 15 * 60 * 1000;
    const maxRequestsPerWindow = 25;
    const bucket = geminiRateBuckets.get(clientIp);
    if (!bucket || nowMs > bucket.resetAt) {
      geminiRateBuckets.set(clientIp, { count: 1, resetAt: nowMs + windowMs });
    } else if (bucket.count >= maxRequestsPerWindow) {
      res.status(429).json({
        code: 'QUOTA',
        error:
          'Too many story & trivia requests in a short time. Please wait a few minutes and try again.',
      });
      return;
    } else {
      bucket.count += 1;
    }

    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        configured: false,
        code: 'MISSING_KEY',
        error:
          'No Gemini API key is saved yet. Open Settings > Secrets to add your GEMINI_API_KEY, then try again.',
      });
      return;
    }

    const { name, address, lat, lng, theme, customLabel } = (req.body || {}) as {
      name?: string;
      address?: string;
      lat?: number;
      lng?: number;
      theme?: string;
      customLabel?: string;
    };

    const placeName = typeof name === 'string' ? name.trim().slice(0, 120) : '';
    if (!placeName) {
      res.status(400).json({ error: 'Waypoint place name is required.' });
      return;
    }

    const placeAddress = typeof address === 'string' ? address.trim().slice(0, 200) : '';
    const coordsText =
      typeof lat === 'number' && typeof lng === 'number'
        ? `Coordinates: ${lat.toFixed(4)}, ${lng.toFixed(4)}.`
        : '';
    const themeLabel = typeof theme === 'string' && theme.trim() ? theme.trim() : 'family road trip';
    const nickname =
      typeof customLabel === 'string' && customLabel.trim() && customLabel.trim() !== placeName
        ? `Family nickname for stop: "${customLabel.trim().slice(0, 80)}".`
        : '';

    const prompt = [
      `Create a kid-friendly destination guide for this road trip waypoint:`,
      `Place: ${placeName}`,
      placeAddress ? `Location/Address: ${placeAddress}` : '',
      coordsText,
      nickname,
      `Trip visual vibe: ${themeLabel}.`,
      `Write an exciting 3-5 sentence story for kids ages 4-12 riding in the car, 2-3 accurate fun facts about this place or nearby area, and 3 engaging multiple-choice trivia questions (4 options each) about the location or its history/nature/landmarks.`,
    ]
      .filter(Boolean)
      .join('\n');

    const guideSchema = {
      type: Type.OBJECT,
      properties: {
        storyTitle: {
          type: Type.STRING,
          description: 'Catchy 3 to 7 word storybook title for the stop.',
        },
        storyBody: {
          type: Type.STRING,
          description: 'Engaging 3 to 5 sentence kid-friendly story about this stop.',
        },
        funFacts: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description: '2 or 3 short accurate kid-friendly fun facts about this place.',
        },
        trivia: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              question: {
                type: Type.STRING,
                description: 'Fun kid-friendly multiple-choice question about this location.',
              },
              options: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: 'Exactly 4 concise answer options.',
              },
              correctIndex: {
                type: Type.INTEGER,
                description: 'Zero-based index (0 to 3) of the right option.',
              },
              explanation: {
                type: Type.STRING,
                description: 'One upbeat sentence explaining why that answer is right.',
              },
            },
            required: ['question', 'options', 'correctIndex', 'explanation'],
          },
          description: '3 multiple-choice trivia questions about this location.',
        },
      },
      required: ['storyTitle', 'storyBody', 'funFacts', 'trivia'],
    };

    const callModel = (model: string, thinkingLevel: ThinkingLevel) =>
      ai.models.generateContent({
        model,
        contents: prompt,
        config: {
          thinkingConfig: { thinkingLevel },
          systemInstruction:
            'You are a cheerful, accurate family road trip storyteller and trivia creator for kids ages 4 to 12. Ground facts accurately in the named real-world place and region.',
          responseMimeType: 'application/json',
          responseSchema: guideSchema,
        },
      });

    const isTransientBusy = (err: unknown): boolean => {
      const text = (err instanceof Error ? err.message : String(err)).toLowerCase();
      return (
        text.includes('503') ||
        text.includes('unavailable') ||
        text.includes('high demand') ||
        text.includes('overloaded') ||
        text.includes('504') ||
        text.includes('etimedout')
      );
    };

    const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

    try {
      let response;
      try {
        response = await callModel('gemini-4-hydrogen', ThinkingLevel.LOW);
      } catch (firstErr) {
        if (!isTransientBusy(firstErr)) throw firstErr;
        await sleep(700);
        try {
          response = await callModel('gemini-4-hydrogen', ThinkingLevel.LOW);
        } catch (secondErr) {
          if (!isTransientBusy(secondErr)) throw secondErr;
          await sleep(600);
          try {
            response = await callModel('gemini-3.1-flash-lite', ThinkingLevel.MINIMAL);
          } catch (thirdErr) {
            if (!isTransientBusy(thirdErr)) throw thirdErr;
            await sleep(1200);
            response = await callModel('gemini-3.1-flash-lite', ThinkingLevel.MINIMAL);
          }
        }
      }

      const raw = (response.text ?? '{}').trim();
      const parsed = JSON.parse(raw) as {
        storyTitle?: string;
        storyBody?: string;
        funFacts?: unknown[];
        trivia?: Array<{
          question?: string;
          options?: unknown[];
          correctIndex?: number;
          explanation?: string;
        }>;
      };

      const storyTitle =
        typeof parsed.storyTitle === 'string' && parsed.storyTitle.trim()
          ? parsed.storyTitle.trim().slice(0, 100)
          : `Exploring ${placeName}`;
      const storyBody =
        typeof parsed.storyBody === 'string' && parsed.storyBody.trim()
          ? parsed.storyBody.trim().slice(0, 800)
          : `We are heading to ${placeName}! Keep an eye out for local landmarks as we roll in.`;
      const funFacts = Array.isArray(parsed.funFacts)
        ? parsed.funFacts
            .filter((f): f is string => typeof f === 'string' && f.trim().length > 0)
            .map((f) => f.trim().slice(0, 260))
            .slice(0, 4)
        : [];
      const trivia = Array.isArray(parsed.trivia)
        ? parsed.trivia
            .filter((q) => q && typeof q.question === 'string' && Array.isArray(q.options))
            .slice(0, 4)
            .map((q, idx) => {
              const opts = (q.options || [])
                .filter((o): o is string => typeof o === 'string' && o.trim().length > 0)
                .map((o) => o.trim().slice(0, 120))
                .slice(0, 4);
              const safeIdx = Math.max(
                0,
                Math.min(Math.max(0, opts.length - 1), Number(q.correctIndex) || 0)
              );
              return {
                id: `trv-${Date.now()}-${idx}`,
                question: q.question!.trim().slice(0, 220),
                options: opts,
                correctIndex: safeIdx,
                explanation:
                  typeof q.explanation === 'string' && q.explanation.trim()
                    ? q.explanation.trim().slice(0, 260)
                    : 'Great guess!',
              };
            })
            .filter((q) => q.options.length >= 2)
        : [];

      res.json({ storyTitle, storyBody, funFacts, trivia });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to generate waypoint story.';
      console.error('Gemini waypoint error:', msg);
      const lower = msg.toLowerCase();
      if (lower.includes('api_key_invalid') || lower.includes('api key not valid')) {
        res.status(400).json({
          code: 'INVALID_KEY',
          error:
            'Your Gemini API key appears invalid. Open Settings > Secrets to verify your GEMINI_API_KEY.',
        });
        return;
      }
      if (lower.includes('api_key') || lower.includes('permission_denied') || lower.includes('403')) {
        res.status(403).json({
          code: 'PERMISSION_DENIED',
          error:
            'Gemini API access was denied. Open Settings > Secrets to check your GEMINI_API_KEY.',
        });
        return;
      }
      if (lower.includes('resource_exhausted') || lower.includes('429')) {
        res.status(429).json({
          code: 'QUOTA',
          error:
            'Gemini quota limit reached. Please wait a moment and try again, or select a billing-enabled key in Settings > Secrets.',
        });
        return;
      }
      if (
        lower.includes('503') ||
        lower.includes('unavailable') ||
        lower.includes('high demand') ||
        lower.includes('overloaded')
      ) {
        res.status(503).json({
          code: 'UNAVAILABLE',
          error:
            'Gemini is temporarily busy due to high demand. Please wait a few seconds and tap Generate Story & Trivia again.',
        });
        return;
      }
      res.status(500).json({
        code: 'UNKNOWN',
        error: 'Could not generate story and trivia right now. Please try again.',
      });
    }
  });

  const server = http.createServer(app);

  if (process.env.NODE_ENV !== 'production') {
    const hmrDisabled = process.env.DISABLE_HMR === 'true';
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
        hmr: hmrDisabled ? false : true,
        ws: hmrDisabled ? false : { server },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`RoadQuest server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start RoadQuest server:', err);
  process.exit(1);
});
