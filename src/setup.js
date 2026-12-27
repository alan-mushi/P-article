// Everything the reader can fix themselves is reported as a sentence they can act on.
export class ReaderError extends Error {
  constructor(message, { settings = false } = {}) {
    super(message);
    this.settings = settings;
  }
}

export const CLAUDE_MODELS = [
  { id: "claude-opus-5-6", label: "Claude Opus 5.6 (best writing)" },
  { id: "claude-sonnet-5-6", label: "Claude Sonnet 5.6 (half the price)" },
  { id: "claude-haiku-5-5", label: "Claude Haiku 5.5 (cheapest)" },
];

export function isConfigured(s) {
  return s.provider === "anthropic" ? Boolean(s.anthropicKey) : Boolean(s.baseUrl && s.model);
}
