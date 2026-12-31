import { timingSafeEqual } from 'node:crypto';
import type { RequestHandler } from 'express';
import { AppError } from '../errors/app-error.js';

const adminKey = process.env.ADMIN_API_KEY;
if (!adminKey) throw new Error('ADMIN_API_KEY is not set'); // fail fast at startup

export const requireAdmin: RequestHandler = (req, _res, next) => {
  const provided = req.get('x-api-key');

  // 401 = "we don't know who you are". (403 would mean "we know you, but you're not allowed".)
  if (!provided || !safeEqual(provided, adminKey)) {
    throw new AppError(401, 'UNAUTHORIZED', 'Missing or invalid API key');
  }
  next();
};

// A normal === stops at the first wrong character, so an attacker could time the
// responses and guess the key one character at a time. timingSafeEqual always
// takes the same time.
function safeEqual(a: string, b: string) {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  return bufA.length === bufB.length && timingSafeEqual(bufA, bufB);
}
