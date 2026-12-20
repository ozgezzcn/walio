import { z } from 'zod';

/**
 * Zod without its JIT: the JIT probes `new Function`, which the web build's Content-Security-Policy
 * (no 'unsafe-eval', D-063) blocks, and Hermes builds have no runtime compiler either. Every module
 * imports `z` from here so the setting is applied before the first schema is parsed.
 */
z.config({ jitless: true });

export { z };
