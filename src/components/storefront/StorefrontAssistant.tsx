import {
  Check,
  Leaf,
  MessageCircle,
  RotateCcw,
  Send,
  ShoppingBag,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import type {
  AssistantChatResponse,
  AssistantHistoryTurn,
  LanguageCode,
  Product,
  StoreSettings,
} from '../../types/domain';
import { formatNaira, normalizeWhatsAppNumber } from '../../utils/commerce';
import { apiUrl, mediaUrl } from '../../utils/api';
import { pickLocalized } from '../../utils/i18n';

interface ChatMessageItem {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  recommendedProducts?: Product[];
}

interface StorefrontAssistantProps {
  lang: LanguageCode;
  settings: StoreSettings;
  onLanguageChange: (lang: LanguageCode) => void;
  onSelectProduct: (product: Product) => void;
  onAddToCart: (product: Product, quantity: number) => void;
}

const SESSION_MESSAGES_KEY = 'sts_assistant_chat_v1';

const ASSISTANT_COPY: Record<
  LanguageCode,
  {
    buttonLabel: string;
    title: string;
    subtitle: string;
    welcome: string;
    placeholder: string;
    thinking: string;
    clearChat: string;
    closeChat: string;
    viewBtn: string;
    addBtn: string;
    addedBtn: string;
    outOfStock: string;
    whatsappFallback: string;
    offlineMsg: string;
    starters: string[];
  }
> = {
  en: {
    buttonLabel: 'Ask Herbal Guide',
    title: 'Herbal & Wellness Guide',
    subtitle: 'Product Q&A, prices & delivery',
    welcome:
      'Welcome to Supreme Talented Spiritual Home. Ask me about any remedy, what it does, prices in Naira, or delivery timelines across Nigeria and abroad.',
    placeholder: 'Ask about remedies, prices, or delivery...',
    thinking: 'Checking catalog...',
    clearChat: 'Clear chat',
    closeChat: 'Close assistant',
    viewBtn: 'View',
    addBtn: 'Add to Bag',
    addedBtn: 'Added',
    outOfStock: 'Out of Stock',
    whatsappFallback: 'Chat on WhatsApp',
    offlineMsg:
      'You appear to be offline. Reconnect to chat with our guide, or browse our cached herbal catalog on this page.',
    starters: [
      'What does HypertesB do & price?',
      'Recommend a cleansing herbal soap',
      'Delivery fee & time to Lagos?',
      'Store hours & Ogbomoso address',
    ],
  },
  yo: {
    buttonLabel: 'Béèrè lọ́wọ́ Olùtọ́sọ́nà',
    title: 'Olùtọ́sọ́nà Àgbo & Ìlera',
    subtitle: 'Àlàyé òògùn, owó & ìfìránṣẹ́',
    welcome:
      'Ẹ káàbọ̀ sí Supreme Talented Spiritual Home. Ẹ béèrè nípa iṣẹ́ àwọn òògùn wa, iye owó wọn ní Naira, tàbí bí ìfìránṣẹ́ ṣe ń lọ.',
    placeholder: 'Béèrè nípa òògùn, owó, tàbí ìfìránṣẹ́...',
    thinking: 'Ó ń wá àlàyé...',
    clearChat: 'Nu ìbánisọ̀rọ̀',
    closeChat: 'Pa olùtọ́sọ́nà dé',
    viewBtn: 'Wo Àlàyé',
    addBtn: 'Fi Sínú Àpò',
    addedBtn: 'Ti Fi Sínú',
    outOfStock: 'Ó ti tán',
    whatsappFallback: 'Bá wa sọ̀rọ̀ lórí WhatsApp',
    offlineMsg:
      'Ẹ̀rọ yín kò sí lórí íńtánẹ́ẹ̀tì báyìí. Ẹ tún sopọ̀ láti béèrè lọ́wọ́ olùtọ́sọ́nà wa.',
    starters: [
      'Kí ni iṣẹ́ HypertesB àti owó rẹ̀?',
      'Ṣàpèjúwe ọṣẹ dúdú ìwẹ̀nùmọ́',
      'Èló ni owó ìfìránṣẹ́ sí Èkó?',
      'Àdírẹ́sì Ogbómọ̀ṣọ́ & àkókò ìṣí',
    ],
  },
};

function AssistantProductThumb({ src, alt }: { src: string; alt: string }) {
  const [failed, setFailed] = useState(false);

  if (failed || !src) {
    return (
      <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded border border-[#143326]/12 bg-[#EFECE4]">
        <Leaf className="h-4 w-4 text-[#143326]/60" aria-hidden="true" />
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className="h-12 w-12 shrink-0 rounded border border-[#143326]/12 object-cover"
    />
  );
}

export function StorefrontAssistant({
  lang,
  settings,
  onLanguageChange,
  onSelectProduct,
  onAddToCart,
}: StorefrontAssistantProps) {
  const copy = ASSISTANT_COPY[lang];
  const [isOpen, setIsOpen] = useState(false);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [addedIds, setAddedIds] = useState<Record<string, boolean>>({});
  const [messages, setMessages] = useState<ChatMessageItem[]>(() => {
    if (typeof window === 'undefined') return [];
    try {
      const raw = window.sessionStorage.getItem(SESSION_MESSAGES_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });

  const scrollRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      window.sessionStorage.setItem(SESSION_MESSAGES_KEY, JSON.stringify(messages.slice(-16)));
    } catch {
      // Ignore storage quota errors
    }
  }, [messages]);

  useEffect(() => {
    if (!isOpen) return;
    scrollRef.current?.scrollTo({
      top: scrollRef.current.scrollHeight,
      behavior: 'smooth',
    });
  }, [messages, loading, isOpen]);

  useEffect(() => {
    if (isOpen) {
      setTimeout(() => inputRef.current?.focus(), 120);
    }
  }, [isOpen]);

  const waUrl = `https://wa.me/${normalizeWhatsAppNumber(settings.whatsappNumber)}`;

  async function sendMessage(rawText: string, activeLang: LanguageCode = lang) {
    const text = rawText.trim();
    if (!text || loading) return;

    const userMsg: ChatMessageItem = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: text,
    };

    const nextMessages = [...messages, userMsg];
    setMessages(nextMessages);
    setInput('');

    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          content: ASSISTANT_COPY[activeLang].offlineMsg,
        },
      ]);
      return;
    }

    setLoading(true);
    try {
      const historyPayload: AssistantHistoryTurn[] = messages.slice(-8).map((m) => ({
        role: m.role,
        content: m.content,
      }));

      const res = await fetch(apiUrl('/api/assistant/chat'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: text,
          history: historyPayload,
          language: activeLang,
        }),
      });

      const data = (await res.json()) as Partial<AssistantChatResponse> & { error?: string };

      if (!res.ok || !data.reply) {
        throw new Error(data.error || 'Assistant unavailable');
      }

      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          content: data.reply || '',
          recommendedProducts: Array.isArray(data.recommendedProducts)
            ? data.recommendedProducts
            : [],
        },
      ]);
    } catch {
      const fallbackText =
        activeLang === 'yo'
          ? `Mo tọrọ àforíjìn, ìjápọ̀ pẹ̀lú olùtọ́sọ́nà kò dájú lọ́wọ́lọ́wọ́. Ẹ lè bá wa sọ̀rọ̀ tààrà lórí WhatsApp (+${normalizeWhatsAppNumber(settings.whatsappNumber)}).`
          : `I could not reach the guide right now. You can message our Ogbomoso herbal specialist directly on WhatsApp (+${normalizeWhatsAppNumber(settings.whatsappNumber)}).`;

      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          content: fallbackText,
        },
      ]);
    } finally {
      setLoading(false);
    }
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    void sendMessage(input, lang);
  }

  function handleClearChat() {
    setMessages([]);
    if (typeof window !== 'undefined') {
      window.sessionStorage.removeItem(SESSION_MESSAGES_KEY);
    }
  }

  function handleQuickAdd(product: Product) {
    onAddToCart(product, 1);
    setAddedIds((prev) => ({ ...prev, [product.id]: true }));
    setTimeout(() => {
      setAddedIds((prev) => ({ ...prev, [product.id]: false }));
    }, 1800);
  }

  return (
    <div className="no-print fixed bottom-4 right-4 z-40 flex flex-col items-end">
      {/* Compact Floating Chat Widget */}
      {isOpen && (
        <section
          aria-label={copy.title}
          className="mb-3 flex h-[min(74vh,540px)] w-[calc(100vw-2rem)] max-w-[390px] flex-col overflow-hidden rounded-xl border border-[#143326]/20 bg-[#FAF8F4] shadow-2xl transition-all duration-150"
        >
          {/* Header */}
          <div className="flex items-center justify-between gap-2 border-b border-[#143326]/12 bg-[#143326] px-4 py-3 text-[#FAF8F4]">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <Leaf className="h-4 w-4 shrink-0 text-[#C89342]" aria-hidden="true" />
                <h2 className="truncate font-display text-sm font-semibold">{copy.title}</h2>
              </div>
              <p className="mt-0.5 truncate text-[11px] text-[#FAF8F4]/75">{copy.subtitle}</p>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {/* Bilingual EN / YO Switch */}
              <div
                role="group"
                aria-label="Assistant language"
                className="flex items-center rounded border border-white/20 bg-white/10 p-0.5 text-[11px] font-semibold"
              >
                <button
                  type="button"
                  onClick={() => onLanguageChange('en')}
                  className={`rounded px-1.5 py-0.5 transition cursor-pointer ${
                    lang === 'en' ? 'bg-[#FAF8F4] text-[#143326]' : 'text-[#FAF8F4]/85 hover:text-white'
                  }`}
                >
                  EN
                </button>
                <button
                  type="button"
                  onClick={() => onLanguageChange('yo')}
                  className={`rounded px-1.5 py-0.5 transition cursor-pointer ${
                    lang === 'yo' ? 'bg-[#FAF8F4] text-[#143326]' : 'text-[#FAF8F4]/85 hover:text-white'
                  }`}
                >
                  YO
                </button>
              </div>

              {messages.length > 0 && (
                <button
                  type="button"
                  onClick={handleClearChat}
                  title={copy.clearChat}
                  aria-label={copy.clearChat}
                  className="rounded p-1.5 text-[#FAF8F4]/80 hover:bg-white/10 hover:text-white cursor-pointer"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                </button>
              )}

              <button
                type="button"
                onClick={() => setIsOpen(false)}
                title={copy.closeChat}
                aria-label={copy.closeChat}
                className="rounded p-1.5 text-[#FAF8F4]/80 hover:bg-white/10 hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Messages & Zero-State Starters */}
          <div ref={scrollRef} className="flex-1 space-y-3 overflow-y-auto px-4 py-4">
            {/* Initial Greeting Bubble */}
            <div className="rounded-lg border border-[#143326]/12 bg-white px-3.5 py-3 text-xs leading-relaxed text-[#16241D]">
              <p>{copy.welcome}</p>
              {messages.length === 0 && (
                <div className="mt-3 flex flex-col gap-1.5">
                  {copy.starters.map((starter) => (
                    <button
                      key={starter}
                      type="button"
                      onClick={() => void sendMessage(starter, lang)}
                      className="rounded-md border border-[#143326]/15 bg-[#FAF8F4] px-3 py-2 text-left text-xs font-medium text-[#143326] transition hover:border-[#143326]/40 hover:bg-[#F2EFE8] cursor-pointer"
                    >
                      {starter}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`max-w-[88%] rounded-lg px-3.5 py-2.5 text-xs leading-relaxed whitespace-pre-line ${
                    msg.role === 'user'
                      ? 'bg-[#143326] text-[#FAF8F4]'
                      : 'border border-[#143326]/12 bg-white text-[#16241D]'
                  }`}
                >
                  {msg.content}
                </div>

                {/* Interactive Recommended Product Cards */}
                {msg.role === 'assistant' &&
                  msg.recommendedProducts &&
                  msg.recommendedProducts.length > 0 && (
                    <div className="mt-2 w-full space-y-2">
                      {msg.recommendedProducts.map((product) => {
                        const localizedName = pickLocalized(product.name, product.nameYo, lang);
                        const isOutOfStock = product.stockCount <= 0;
                        const wasAdded = Boolean(addedIds[product.id]);

                        return (
                          <div
                            key={product.id}
                            className="rounded-lg border border-[#143326]/15 bg-white p-2.5"
                          >
                            <div className="flex items-start gap-2.5">
                              <AssistantProductThumb
                                src={mediaUrl(product.imageUrl)}
                                alt={localizedName}
                              />
                              <div className="min-w-0 flex-1">
                                <p className="truncate text-xs font-semibold text-[#143326]">
                                  {localizedName}
                                </p>
                                <p className="mt-0.5 truncate text-[11px] text-[#16241D]/65">
                                  {product.category} · {product.sizeLabel}
                                </p>
                                <p className="mt-1 font-mono-num text-xs font-semibold text-[#143326]">
                                  {formatNaira(product.price)}
                                </p>
                              </div>
                            </div>

                            <div className="mt-2.5 flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => onSelectProduct(product)}
                                className="flex-1 rounded border border-[#143326]/20 bg-[#FAF8F4] px-2.5 py-1.5 text-[11px] font-semibold text-[#143326] transition hover:bg-[#F2EFE8] whitespace-nowrap cursor-pointer"
                              >
                                {copy.viewBtn}
                              </button>
                              <button
                                type="button"
                                disabled={isOutOfStock}
                                onClick={() => handleQuickAdd(product)}
                                className="inline-flex flex-1 items-center justify-center gap-1 rounded bg-[#143326] px-2.5 py-1.5 text-[11px] font-semibold text-white transition hover:bg-[#1B4332] disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap cursor-pointer"
                              >
                                {wasAdded ? (
                                  <>
                                    <Check className="h-3 w-3" />
                                    {copy.addedBtn}
                                  </>
                                ) : (
                                  <>
                                    <ShoppingBag className="h-3 w-3" />
                                    {isOutOfStock ? copy.outOfStock : copy.addBtn}
                                  </>
                                )}
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
              </div>
            ))}

            {loading && (
              <div className="flex items-start">
                <div className="rounded-lg border border-[#143326]/12 bg-white px-3.5 py-2 text-xs text-[#16241D]/70">
                  {copy.thinking}
                </div>
              </div>
            )}
          </div>

          {/* Input Bar & Direct WhatsApp Link */}
          <div className="border-t border-[#143326]/12 bg-white px-3 py-2.5">
            <form onSubmit={handleSubmit} className="flex items-center gap-2">
              <input
                ref={inputRef}
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder={copy.placeholder}
                maxLength={600}
                className="min-w-0 flex-1 rounded-md border border-[#143326]/20 bg-[#FAF8F4] px-3 py-2 text-xs text-[#16241D] placeholder:text-[#16241D]/45 focus:border-[#143326] focus:outline-none"
              />
              <button
                type="submit"
                disabled={loading || !input.trim()}
                aria-label="Send message"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-[#143326] text-white transition hover:bg-[#1B4332] disabled:opacity-45 cursor-pointer"
              >
                <Send className="h-3.5 w-3.5" />
              </button>
            </form>
            <div className="mt-1.5 flex items-center justify-between text-[11px] text-[#16241D]/55">
              <span>{settings.businessName}</span>
              <a
                href={waUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="font-medium text-[#143326] hover:underline"
              >
                {copy.whatsappFallback}
              </a>
            </div>
          </div>
        </section>
      )}

      {/* Bottom-Right Floating Trigger Button */}
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-expanded={isOpen}
        aria-label={copy.buttonLabel}
        className="inline-flex h-11 items-center gap-2 rounded-full border border-[#C89342]/40 bg-[#143326] px-4 text-xs font-semibold text-[#FAF8F4] shadow-lg transition hover:bg-[#1B4332] active:scale-[0.98] whitespace-nowrap cursor-pointer"
      >
        {isOpen ? (
          <X className="h-4 w-4 text-[#C89342]" aria-hidden="true" />
        ) : (
          <MessageCircle className="h-4 w-4 text-[#C89342]" aria-hidden="true" />
        )}
        <span>{copy.buttonLabel}</span>
      </button>
    </div>
  );
}
