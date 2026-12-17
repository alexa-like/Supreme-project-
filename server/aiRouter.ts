import { GoogleGenAI } from '@google/genai';
import net from 'node:net';
import type {
  AiProviderConfig,
  AiProviderPublicView,
  AiProviderType,
  AssistantChatResponse,
  AssistantHistoryTurn,
  DeliveryZone,
  FaqItem,
  LanguageCode,
  Product,
  StoreSettings,
} from '../src/types/domain';
import { store } from './store';

export const GEMINI_PRESET_MODELS = [
  'gemini-4-hydrogen',
  'gemini-3.5-flash-lite',
  'gemini-4-neon',
  'gemini-4-argon',
  'gemini-4-carbon',
];

function isPrivateOrBlockedHost(hostname: string): boolean {
  const host = hostname.trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (!host) return true;
  if (
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host === 'metadata.google.internal'
  ) {
    return true;
  }

  const ipVersion = net.isIP(host);
  if (ipVersion === 4) {
    const parts = host.split('.').map(Number);
    if (parts.length !== 4 || parts.some((n) => Number.isNaN(n))) return true;
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
  } else if (ipVersion === 6) {
    if (host === '::1' || host === '::' || host.startsWith('fe80:') || host.startsWith('fc') || host.startsWith('fd')) {
      return true;
    }
  }

  return false;
}

export function validateSafeProviderBaseUrl(rawUrl: string): { valid: boolean; normalized: string; error?: string } {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return { valid: false, normalized: '', error: 'Base URL is required for OpenAI-compatible providers.' };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { valid: false, normalized: '', error: 'Enter a valid URL (e.g. https://api.openai.com/v1).' };
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return { valid: false, normalized: '', error: 'Only http:// or https:// endpoints are allowed.' };
  }

  if (parsed.username || parsed.password) {
    return { valid: false, normalized: '', error: 'URL must not contain embedded credentials.' };
  }

  if (isPrivateOrBlockedHost(parsed.hostname)) {
    return { valid: false, normalized: '', error: 'Private, loopback, or metadata network URLs are not permitted.' };
  }

  const cleanPath = parsed.pathname.replace(/\/+$/, '');
  return {
    valid: true,
    normalized: `${parsed.origin}${cleanPath}`,
  };
}

function buildChatCompletionsUrl(baseUrl: string): string {
  const clean = baseUrl.replace(/\/+$/, '');
  if (/\/chat\/completions$/i.test(clean)) {
    return clean;
  }
  return `${clean}/chat/completions`;
}

function buildModelsListUrl(baseUrl: string): string {
  const clean = baseUrl.replace(/\/+$/, '').replace(/\/chat\/completions$/i, '');
  if (/\/models$/i.test(clean)) {
    return clean;
  }
  return `${clean}/models`;
}

export function sanitizeProviderForAdmin(provider: AiProviderConfig): AiProviderPublicView {
  return {
    id: provider.id,
    name: provider.name,
    providerType: provider.providerType,
    baseUrl: provider.baseUrl,
    model: provider.model,
    models: provider.models,
    hasApiKey: Boolean(provider.apiKey.trim()),
    priority: provider.priority,
    active: provider.active,
    timeoutMs: provider.timeoutMs,
    lastStatus: provider.lastStatus ?? 'untested',
    lastLatencyMs: provider.lastLatencyMs,
    lastError: provider.lastError,
    lastTestedAt: provider.lastTestedAt,
    createdAt: provider.createdAt,
    updatedAt: provider.updatedAt,
  };
}

function buildBusinessContext(params: {
  settings: StoreSettings;
  products: Product[];
  deliveryZones: DeliveryZone[];
  faqs: FaqItem[];
  language: LanguageCode;
}): string {
  const { settings, products, deliveryZones, faqs, language } = params;

  const productLines = products.map((p) => {
    const stockNote = p.stockCount > 0 ? `In stock (${p.stockCount} available)` : 'Out of stock';
    const yoName = p.nameYo ? ` / Yoruba: ${p.nameYo}` : '';
    const yoDesc = p.descriptionYo ? ` | Yoruba summary: ${p.descriptionYo}` : '';
    const yoUsage = p.usageGuideYo ? ` | Yoruba usage: ${p.usageGuideYo}` : '';
    return [
      `- ID: "${p.id}" | Name: ${p.name}${yoName}`,
      `Category: ${p.category} | Price: ₦${p.price.toLocaleString('en-NG')} | Size: ${p.sizeLabel} | ${stockNote}`,
      `Benefits/Indications: ${p.indications.join(', ') || 'Traditional wellness support'}`,
      `How it works: ${p.description}${yoDesc}`,
      `Usage guide: ${p.usageGuide}${yoUsage}`,
    ].join(' | ');
  });

  const zoneLines = deliveryZones
    .filter((z) => z.active)
    .map((z) => `- ${z.name}: ₦${z.fee.toLocaleString('en-NG')} (${z.eta}) — ${z.notes}`);

  const faqLines = faqs
    .filter((f) => f.active)
    .map((f) => `- Q: ${f.question} A: ${f.answer}`);

  const langRule =
    language === 'yo'
      ? 'LANGUAGE REQUIREMENT: Respond in natural, fluent, respectful YORUBA (with proper Yoruba diacritics like ọ, ẹ, ṣ). Use the Yoruba product names and explanations where helpful while keeping exact ₦ prices and product IDs.'
      : 'LANGUAGE REQUIREMENT: Respond in clear, warm, concise ENGLISH.';

  return [
    `You are the official customer wellness & shopping assistant for "${settings.businessName}" (Labelled by "${settings.labelBrandName}"), located at ${settings.contactAddress}.`,
    '',
    'STRICT SCOPE & SAFETY RULES:',
    '1. ONLY answer questions related to Supreme Talented Spiritual Home: our herbal/spiritual products, what each product does, ingredients/indications, usage instructions, pricing in Naira (₦), stock availability, delivery zones/fees/ETAs, store address/hours, WhatsApp contact, consultation booking, or order tracking.',
    '2. If the user asks about anything unrelated to this business (coding, politics, math homework, general news, unrelated businesses, etc.), politely decline in 1-2 short sentences and offer to help with our herbal remedies, prices, or delivery instead.',
    '3. Keep replies concise, warm, and scannable (2-4 short sentences or brief bullet lines). Never invent products, prices, or policies not listed below.',
    '4. Remind gently when relevant that traditional herbal remedies support wellness and are not a substitute for emergency medical care.',
    `5. ${langRule}`,
    '',
    'OUTPUT FORMAT (STRICT JSON ONLY):',
    'Return ONLY a valid JSON object with this exact shape:',
    '{"reply":"<your helpful answer in the requested language>","recommendedProductIds":["<exact product ID from catalog>"]}',
    'Include 0 to 3 exact product IDs in "recommendedProductIds" whenever recommending or explaining specific products.',
    '',
    'STORE DETAILS:',
    `- Business: ${settings.businessName}`,
    `- Address: ${settings.contactAddress}`,
    `- Business Hours: ${settings.businessHours}; ${settings.sundayHours}`,
    `- WhatsApp / Phone: +${settings.whatsappNumber.replace(/\D/g, '')} (Alt: ${settings.secondaryPhone})`,
    `- Email: ${settings.contactEmail}`,
    '',
    'PRODUCT CATALOG:',
    ...(productLines.length > 0 ? productLines : ['- No active products currently listed.']),
    '',
    'DELIVERY ZONES:',
    ...(zoneLines.length > 0 ? zoneLines : ['- Contact WhatsApp for current delivery rates.']),
    '',
    'FREQUENTLY ASKED QUESTIONS:',
    ...(faqLines.length > 0 ? faqLines : ['- Custom guidance available via Consultations or WhatsApp.']),
  ].join('\n');
}

function parseAssistantOutput(
  rawText: string,
  catalog: Product[]
): { reply: string; recommendedProducts: Product[] } {
  const catalogById = new Map(catalog.map((p) => [p.id, p]));
  const cleaned = rawText.trim();

  let reply = '';
  let candidateIds: string[] = [];

  const jsonMatch = cleaned.match(/\{[\s\S]*\}/);
  if (jsonMatch) {
    try {
      const parsed = JSON.parse(jsonMatch[0]) as {
        reply?: unknown;
        recommendedProductIds?: unknown;
      };
      if (typeof parsed.reply === 'string' && parsed.reply.trim()) {
        reply = parsed.reply.trim();
      }
      if (Array.isArray(parsed.recommendedProductIds)) {
        candidateIds = parsed.recommendedProductIds.map((id) => String(id).trim());
      }
    } catch {
      // Fall back to raw text handling below
    }
  }

  if (!reply) {
    reply = cleaned
      .replace(/^```json\s*/i, '')
      .replace(/^```\s*/i, '')
      .replace(/\s*```$/i, '')
      .trim();
  }

  const matchedProducts: Product[] = [];
  const seen = new Set<string>();

  for (const id of candidateIds) {
    const product = catalogById.get(id);
    if (product && !seen.has(product.id)) {
      seen.add(product.id);
      matchedProducts.push(product);
    }
  }

  // Fallback: if model mentioned a product by name in prose without filling recommendedProductIds
  if (matchedProducts.length === 0 && reply) {
    const lowerReply = reply.toLowerCase();
    for (const p of catalog) {
      if (
        lowerReply.includes(p.name.toLowerCase()) ||
        (p.nameYo && lowerReply.includes(p.nameYo.toLowerCase()))
      ) {
        if (!seen.has(p.id)) {
          seen.add(p.id);
          matchedProducts.push(p);
        }
      }
      if (matchedProducts.length >= 3) break;
    }
  }

  return {
    reply,
    recommendedProducts: matchedProducts.slice(0, 3),
  };
}

export function matchCatalogByKeywords(query: string, catalog: Product[]): Product[] {
  const tokens = query
    .toLowerCase()
    .split(/[^a-z0-9àáèéìíòóùúọẹṣ]+/i)
    .filter((t) => t.length >= 3);
  if (tokens.length === 0) return catalog.filter((p) => p.featured).slice(0, 2);

  const scored = catalog
    .map((p) => {
      const hay = [
        p.name,
        p.nameYo ?? '',
        p.category,
        p.description,
        p.descriptionYo ?? '',
        p.indications.join(' '),
      ]
        .join(' ')
        .toLowerCase();
      let score = 0;
      for (const tok of tokens) {
        if (hay.includes(tok)) score += 1;
      }
      return { product: p, score };
    })
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score);

  return scored.slice(0, 3).map((item) => item.product);
}

async function callGeminiProvider(params: {
  provider: AiProviderConfig;
  systemPrompt: string;
  history: AssistantHistoryTurn[];
  userMessage: string;
  structuredJson: boolean;
}): Promise<string> {
  const { provider, systemPrompt, history, userMessage, structuredJson } = params;
  const apiKey = provider.apiKey.trim() || process.env.GEMINI_API_KEY?.trim() || '';
  if (!apiKey) {
    throw new Error('Missing Gemini API key');
  }

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });

  const conversationTurns = [
    ...history.map((turn) =>
      turn.role === 'user'
        ? { type: 'user_input' as const, content: [{ type: 'text' as const, text: turn.content }] }
        : { type: 'model_output' as const, content: [{ type: 'text' as const, text: turn.content }] }
    ),
    { type: 'user_input' as const, content: [{ type: 'text' as const, text: userMessage }] },
  ];

  const isGemini4Or3 =
    provider.model.startsWith('gemini-4') || provider.model.startsWith('gemini-3');

  const requestPromise = ai.interactions.create({
    model: provider.model || 'gemini-4-hydrogen',
    input: conversationTurns.length === 1 ? userMessage : (conversationTurns as never),
    system_instruction: systemPrompt,
    store: false,
    ...(isGemini4Or3 && !provider.model.includes('lite')
      ? { generation_config: { thinking_level: 'low' as const } }
      : {}),
    ...(structuredJson
      ? {
          response_format: {
            type: 'text' as const,
            mime_type: 'application/json' as const,
            schema: {
              type: 'object',
              properties: {
                reply: { type: 'string' },
                recommendedProductIds: {
                  type: 'array',
                  items: { type: 'string' },
                },
              },
              required: ['reply', 'recommendedProductIds'],
            },
          },
        }
      : {}),
  });

  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeoutPromise = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => reject(new Error(`Timeout after ${provider.timeoutMs}ms`)), provider.timeoutMs);
  });

  try {
    const interaction = await Promise.race([requestPromise, timeoutPromise]);
    const text = interaction.output_text?.trim();
    if (!text) {
      throw new Error('Empty response from Gemini model');
    }
    return text;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function callOpenAiCompatibleProvider(params: {
  provider: AiProviderConfig;
  systemPrompt: string;
  history: AssistantHistoryTurn[];
  userMessage: string;
  structuredJson: boolean;
}): Promise<string> {
  const { provider, systemPrompt, history, userMessage, structuredJson } = params;

  const urlCheck = validateSafeProviderBaseUrl(provider.baseUrl);
  if (!urlCheck.valid) {
    throw new Error(urlCheck.error || 'Invalid provider base URL');
  }

  const endpoint = buildChatCompletionsUrl(urlCheck.normalized);
  const messages = [
    { role: 'system', content: systemPrompt },
    ...history.map((h) => ({ role: h.role, content: h.content })),
    { role: 'user', content: userMessage },
  ];

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (provider.apiKey.trim()) {
    headers.Authorization = `Bearer ${provider.apiKey.trim()}`;
  }

  const executeFetch = async (withJsonFormat: boolean): Promise<Response> => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), provider.timeoutMs);
    try {
      const payload: Record<string, unknown> = {
        model: provider.model,
        messages,
        temperature: 0.35,
        max_tokens: 500,
      };
      if (withJsonFormat) {
        payload.response_format = { type: 'json_object' };
      }
      return await fetch(endpoint, {
        method: 'POST',
        headers,
        body: JSON.stringify(payload),
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timer);
    }
  };

  let response = await executeFetch(structuredJson);

  // Some custom OpenAI-compatible servers reject response_format: json_object with HTTP 400
  if (!response.ok && structuredJson && response.status === 400) {
    const errBody = await response.text().catch(() => '');
    if (/response_format|json_object/i.test(errBody)) {
      response = await executeFetch(false);
    } else {
      throw new Error(`HTTP 400: ${errBody.slice(0, 140) || 'Bad request'}`);
    }
  }

  if (!response.ok) {
    const errText = await response.text().catch(() => '');
    throw new Error(`HTTP ${response.status}: ${errText.slice(0, 140) || response.statusText}`);
  }

  const data = (await response.json()) as {
    choices?: Array<{
      message?: { content?: string | Array<{ text?: string }> };
      text?: string;
    }>;
  };

  const firstChoice = data.choices?.[0];
  let content = '';
  if (typeof firstChoice?.message?.content === 'string') {
    content = firstChoice.message.content;
  } else if (Array.isArray(firstChoice?.message?.content)) {
    content = firstChoice.message.content.map((part) => part?.text ?? '').join('');
  } else if (typeof firstChoice?.text === 'string') {
    content = firstChoice.text;
  }

  if (!content.trim()) {
    throw new Error('Provider returned an empty message');
  }
  return content.trim();
}

async function invokeProvider(params: {
  provider: AiProviderConfig;
  systemPrompt: string;
  history: AssistantHistoryTurn[];
  userMessage: string;
  structuredJson: boolean;
}): Promise<string> {
  if (params.provider.providerType === 'gemini') {
    return callGeminiProvider(params);
  }
  return callOpenAiCompatibleProvider(params);
}

export async function testAiProviderConnection(provider: AiProviderConfig): Promise<{
  ok: boolean;
  latencyMs: number;
  replyPreview?: string;
  error?: string;
}> {
  const started = Date.now();
  try {
    const raw = await invokeProvider({
      provider: { ...provider, timeoutMs: Math.min(provider.timeoutMs || 8000, 12000) },
      systemPrompt: 'You are a concise health-check responder. Reply with "OK - Connected" only.',
      history: [],
      userMessage: 'Connection check',
      structuredJson: false,
    });
    const latencyMs = Date.now() - started;
    await store.recordAiProviderOutcome(provider.id, { status: 'ok', latencyMs });
    return {
      ok: true,
      latencyMs,
      replyPreview: raw.slice(0, 120),
    };
  } catch (err) {
    const latencyMs = Date.now() - started;
    const message = err instanceof Error ? err.message : 'Connection failed';
    await store.recordAiProviderOutcome(provider.id, { status: 'error', latencyMs, error: message });
    return {
      ok: false,
      latencyMs,
      error: message,
    };
  }
}

export async function fetchModelsForEndpoint(params: {
  providerType: AiProviderType;
  baseUrl: string;
  apiKey: string;
}): Promise<{ models: string[]; error?: string }> {
  if (params.providerType === 'gemini') {
    return { models: GEMINI_PRESET_MODELS };
  }

  const check = validateSafeProviderBaseUrl(params.baseUrl);
  if (!check.valid) {
    return { models: [], error: check.error };
  }

  const url = buildModelsListUrl(check.normalized);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6000);

  try {
    const headers: Record<string, string> = {};
    if (params.apiKey.trim()) {
      headers.Authorization = `Bearer ${params.apiKey.trim()}`;
    }
    const res = await fetch(url, { headers, signal: controller.signal });
    if (!res.ok) {
      return { models: [], error: `Endpoint returned HTTP ${res.status}` };
    }
    const json = (await res.json()) as { data?: Array<{ id?: string }> };
    const ids = Array.isArray(json.data)
      ? json.data
          .map((item) => String(item?.id ?? '').trim())
          .filter(Boolean)
          .slice(0, 80)
      : [];
    return { models: ids };
  } catch (err) {
    return {
      models: [],
      error: err instanceof Error ? err.message : 'Could not fetch models from endpoint.',
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function generateAdminProductAssist(params: {
  kind: 'description' | 'image_brief';
  name: string;
  category: string;
  description: string;
  imageGoal?: string;
  indications?: string[];
  usageGuide?: string;
  price?: number;
}): Promise<{ text: string; provider: string }> {
  const [allProviders, settings, products, deliveryZones, faqs] = await Promise.all([
    store.getAiProviders(),
    store.getSettings(),
    store.getProducts(false),
    store.getDeliveryZones(),
    store.getFaqs(),
  ]);
  const candidates = allProviders
    .filter((provider) => provider.active && (provider.providerType === 'gemini'
      ? Boolean(provider.apiKey.trim() || process.env.GEMINI_API_KEY?.trim())
      : Boolean(provider.baseUrl.trim() && provider.apiKey.trim())))
    .sort((a, b) => a.priority - b.priority)
    .flatMap((provider) => (provider.models.length ? provider.models : [provider.model]).map((model) => ({ ...provider, model })));
  if (!candidates.length) throw new Error('Enable an AI provider with a saved API key before using product assistance.');

  const catalogContext = buildBusinessContext({ settings, products, deliveryZones, faqs, language: 'en' });
  const systemPrompt = [
    'You are the private product-content assistant for the Supreme Talented admin team.',
    'Use the provided live product catalog and store context. Do not invent ingredients, health claims, certifications, or product facts.',
    'For descriptions, improve clarity and professionalism while preserving every supplied fact. Return only the revised description.',
    'For image briefs, return a practical image-edit prompt for a human or compatible image editor. Do not claim you changed the image.',
    catalogContext,
  ].join('\\n\\n');
  const productContext = [
    `Task: ${params.kind}`,
    `Product name: ${params.name}`,
    `Category: ${params.category}`,
    `Price: ${Number.isFinite(params.price) ? params.price : 'not provided'}`,
    `Current description: ${params.description || 'not provided'}`,
    `Known indications: ${(params.indications ?? []).join(', ') || 'not provided'}`,
    `Usage guide: ${params.usageGuide || 'not provided'}`,
    `Image editing goal: ${params.imageGoal || 'not provided'}`,
  ].join('\\n');

  const errors: string[] = [];
  for (const provider of candidates) {
    try {
      const text = await invokeProvider({
        provider,
        systemPrompt,
        history: [],
        userMessage: productContext,
        structuredJson: false,
      });
      return { text, provider: `${provider.name} · ${provider.model}` };
    } catch (error) {
      errors.push(error instanceof Error ? error.message : 'Provider request failed');
    }
  }
  throw new Error(`All configured AI routes failed: ${errors.slice(0, 2).join('; ')}`);
}

export async function routeAssistantChat(params: {
  message: string;
  history: AssistantHistoryTurn[];
  language: LanguageCode;
}): Promise<AssistantChatResponse> {
  const { message, history, language } = params;
  const startedAt = Date.now();

  const [allProviders, settings, products, deliveryZones, faqs] = await Promise.all([
    store.getAiProviders(),
    store.getSettings(),
    store.getProducts(false),
    store.getDeliveryZones(),
    store.getFaqs(),
  ]);

  const activeProviders = allProviders
    .filter((p) => p.active && (p.providerType === 'gemini' ? Boolean(p.apiKey.trim() || process.env.GEMINI_API_KEY?.trim()) : Boolean(p.baseUrl.trim() && (p.models.length > 0 || p.model.trim()))))
    .sort((a, b) => a.priority - b.priority);

  const candidates: AiProviderConfig[] = activeProviders.flatMap((provider) =>
    (provider.models.length ? provider.models : [provider.model]).map((model) => ({ ...provider, model }))
  );

  // If no providers are added yet in Admin, allow server GEMINI_API_KEY fallback if configured
  if (allProviders.length === 0 && process.env.GEMINI_API_KEY?.trim()) {
    const now = new Date().toISOString();
    candidates.push({
      id: 'env-gemini-fallback',
      name: 'Server Gemini',
      providerType: 'gemini',
      baseUrl: '',
      model: 'gemini-4-hydrogen',
      models: ['gemini-4-hydrogen'],
      apiKey: process.env.GEMINI_API_KEY.trim(),
      priority: 1,
      active: true,
      timeoutMs: 8000,
      createdAt: now,
      updatedAt: now,
    });
  }

  const systemPrompt = buildBusinessContext({
    settings,
    products,
    deliveryZones,
    faqs,
    language,
  });

  const errors: string[] = [];

  for (let i = 0; i < candidates.length; i += 1) {
    const provider = candidates[i];
    const attemptStart = Date.now();
    try {
      const rawOutput = await invokeProvider({
        provider,
        systemPrompt,
        history: history.slice(-8),
        userMessage: message,
        structuredJson: true,
      });

      const parsed = parseAssistantOutput(rawOutput, products);
      const latencyMs = Date.now() - startedAt;

      if (provider.id !== 'env-gemini-fallback') {
        void store.recordAiProviderOutcome(provider.id, {
          status: 'ok',
          latencyMs: Date.now() - attemptStart,
        });
      }

      return {
        reply: parsed.reply,
        recommendedProducts: parsed.recommendedProducts,
        language,
        providerUsed: `${provider.name} · ${provider.model}`,
        fallbackUsed: i > 0,
        latencyMs,
      };
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : 'Provider call failed';
      errors.push(`${provider.name}: ${errMsg}`);
      if (provider.id !== 'env-gemini-fallback') {
        void store.recordAiProviderOutcome(provider.id, {
          status: 'error',
          latencyMs: Date.now() - attemptStart,
          error: errMsg,
        });
      }
    }
  }

  // Graceful business-grounded fallback if no providers are active or all providers failed
  const keywordMatches = matchCatalogByKeywords(message, products);
  const waNum = `+${settings.whatsappNumber.replace(/\D/g, '')}`;
  const fallbackReply =
    language === 'yo'
      ? `Ẹ ṣé fún ìbéèrè yín nípa ${settings.businessName}. Olùtọ́sọ́nà AI kò rí ìjápọ̀ lọ́wọ́lọ́wọ́, ṣùgbọ́n a ti ṣàfihàn àwọn òògùn tó jọ ìbéèrè yín nísàlẹ̀. Ẹ lè bá wa sọ̀rọ̀ tààrà lórí WhatsApp (${waNum}) fún ìtọ́sọ́nà kíákíá.`
      : `Thank you for reaching out to ${settings.businessName}. Our automated assistant is temporarily unavailable, so I've highlighted relevant remedies below. You can also message our Ogbomoso herbal specialist directly on WhatsApp (${waNum}) for immediate help.`;

  return {
    reply: fallbackReply,
    recommendedProducts: keywordMatches,
    language,
    providerUsed: errors.length > 0 ? 'fallback-offline' : 'unconfigured',
    fallbackUsed: true,
    latencyMs: Date.now() - startedAt,
  };
}
