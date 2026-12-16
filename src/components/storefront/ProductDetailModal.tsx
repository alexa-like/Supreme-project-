import {
  Bookmark,
  Check,
  Leaf,
  MessageCircle,
  Minus,
  Plus,
  Share2,
  ShoppingBag,
  Star,
  X,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import type { LanguageCode, Product, ProductReview } from '../../types/domain';
import {
  buildWhatsAppProductUrl,
  computeProductRatingStats,
  formatNaira,
} from '../../utils/commerce';
import { pickLocalized } from '../../utils/i18n';
import { mediaUrl } from '../../utils/api';
import { ProductReviewsSection } from './ProductReviewsSection';

interface ProductDetailModalProps {
  product: Product | null;
  reviews: ProductReview[];
  whatsappNumber: string;
  lang: LanguageCode;
  isSaved: boolean;
  onToggleSave: (productId: string) => void;
  onClose: () => void;
  onAddToCart: (product: Product, quantity: number) => void;
  onWhatsAppClick: (productId: string) => void;
  onReviewAdded: (review: ProductReview) => void;
}

export function ProductDetailModal({
  product,
  reviews,
  whatsappNumber,
  lang,
  isSaved,
  onToggleSave,
  onClose,
  onAddToCart,
  onWhatsAppClick,
  onReviewAdded,
}: ProductDetailModalProps) {
  const [quantity, setQuantity] = useState(1);
  const [imgFailed, setImgFailed] = useState(false);
  const [copiedShare, setCopiedShare] = useState(false);

  const productReviews = useMemo(
    () => (product ? reviews.filter((r) => r.productId === product.id) : []),
    [product, reviews]
  );
  const ratingStats = useMemo(
    () => computeProductRatingStats(productReviews),
    [productReviews]
  );

  if (!product) return null;

  const displayName = pickLocalized(product.name, product.nameYo, lang);
  const displaySubtitle = pickLocalized(product.subtitle, product.subtitleYo, lang);
  const displayDescription = pickLocalized(product.description, product.descriptionYo, lang);
  const displayUsage = pickLocalized(product.usageGuide, product.usageGuideYo, lang);
  const waUrl = buildWhatsAppProductUrl(whatsappNumber, displayName, product.price);

  function scrollToReviews() {
    const el = document.getElementById('pdp-reviews');
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  async function handleShareProduct() {
    if (!product || typeof window === 'undefined') return;
    const shareUrl = `${window.location.origin}/?product=${encodeURIComponent(product.slug)}`;
    if (navigator.share) {
      try {
        await navigator.share({
          title: displayName,
          text: `${displayName} (${formatNaira(product.price)}) — Supreme Talented Spiritual Home`,
          url: shareUrl,
        });
        return;
      } catch {
        // Fall through to clipboard copy
      }
    }
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedShare(true);
      setTimeout(() => setCopiedShare(false), 2500);
    } catch {
      setCopiedShare(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="pdp-title"
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/55 p-4 sm:py-8"
    >
      <div className="relative my-auto w-full max-w-4xl overflow-hidden rounded-lg border border-[#143326]/15 bg-[#FAF8F4] shadow-2xl">
        <button
          type="button"
          onClick={onClose}
          aria-label={`Close ${displayName} details`}
          className="absolute right-4 top-4 z-10 inline-flex h-10 w-10 items-center justify-center rounded-full bg-white/90 text-[#16241D] shadow-sm transition hover:bg-white cursor-pointer"
        >
          <X className="h-5 w-5" />
        </button>

        <div className="grid grid-cols-1 md:grid-cols-2">
          {/* Left: Product Image */}
          <div className="relative min-h-[280px] bg-[#F2EFE8]">
            {!imgFailed && product.imageUrl ? (
              <img
                src={mediaUrl(product.imageUrl)}
                alt={displayName}
                referrerPolicy="no-referrer"
                onError={() => setImgFailed(true)}
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="flex h-full min-h-[300px] flex-col items-center justify-center bg-gradient-to-br from-[#EFECE4] to-[#E3DED2] p-8 text-center">
                <Leaf className="h-10 w-10 text-[#143326]/60" aria-hidden="true" />
                <p className="mt-3 font-display text-lg font-medium text-[#143326]">
                  {displayName}
                </p>
              </div>
            )}
          </div>

          {/* Right: Contiguous Purchase Module */}
          <div className="flex flex-col justify-between p-6 md:p-8">
            <div>
              <div className="flex flex-wrap items-center gap-2 pr-10 text-xs font-medium text-[#16241D]/60">
                <span>{product.category}</span>
                <span aria-hidden="true">·</span>
                <span>{product.sizeLabel}</span>
                <span aria-hidden="true">·</span>
                <span>
                  {product.stockCount > 0
                    ? lang === 'yo'
                      ? `${product.stockCount} wà ní ilé`
                      : `${product.stockCount} available`
                    : lang === 'yo'
                      ? 'Ìpèsè lórí àṣẹ'
                      : 'Made to order'}
                </span>
              </div>

              <h2 id="pdp-title" className="mt-2 font-display text-2xl font-semibold text-[#143326]">
                {displayName}
              </h2>
              {displaySubtitle && (
                <p className="mt-1 text-sm font-medium text-[#8C5B18]">{displaySubtitle}</p>
              )}

              <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                <p className="font-mono-num text-2xl font-semibold text-[#143326]">
                  {formatNaira(product.price)}
                </p>

                <button
                  type="button"
                  onClick={scrollToReviews}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-[#143326]/80 hover:text-[#143326] hover:underline cursor-pointer"
                >
                  <Star className="h-3.5 w-3.5 fill-[#C89342] text-[#C89342]" aria-hidden="true" />
                  {ratingStats.reviewCount > 0 ? (
                    <span className="font-mono-num">
                      {ratingStats.averageRating.toFixed(1)} · {ratingStats.reviewCount}{' '}
                      {ratingStats.reviewCount === 1 ? 'review' : 'reviews'}
                    </span>
                  ) : (
                    <span>Be the first to review</span>
                  )}
                </button>
              </div>

              <p className="mt-4 text-sm leading-relaxed text-[#16241D]/80">
                {displayDescription}
              </p>

              {product.indications.length > 0 && (
                <div className="mt-5 border-t border-[#143326]/10 pt-4">
                  <h3 className="text-xs font-semibold tracking-wide text-[#143326]">
                    {lang === 'yo' ? 'Ìwúlò Àti Àǹfààní Rẹ̀' : 'Traditional Applications'}
                  </h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-[#16241D]/75">
                    {product.indications.join(' · ')}
                  </p>
                </div>
              )}

              {displayUsage && (
                <div className="mt-4 border-t border-[#143326]/10 pt-4">
                  <h3 className="text-xs font-semibold tracking-wide text-[#143326]">
                    {lang === 'yo' ? 'Ìlànà Lílò' : 'Preparation & Guidance'}
                  </h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-[#16241D]/75">
                    {displayUsage}
                  </p>
                </div>
              )}
            </div>

            <div className="mt-6 border-t border-[#143326]/10 pt-5">
              <div className="flex flex-wrap items-center gap-3">
                <div className="inline-flex items-center rounded-md border border-[#143326]/20 bg-white">
                  <button
                    type="button"
                    onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                    aria-label="Decrease quantity"
                    className="inline-flex h-10 w-10 items-center justify-center text-[#143326] hover:bg-[#F2EFE8] cursor-pointer"
                  >
                    <Minus className="h-4 w-4" />
                  </button>
                  <span className="w-10 text-center font-mono-num text-sm font-semibold text-[#143326]">
                    {quantity}
                  </span>
                  <button
                    type="button"
                    onClick={() => setQuantity((q) => Math.min(25, q + 1))}
                    aria-label="Increase quantity"
                    className="inline-flex h-10 w-10 items-center justify-center text-[#143326] hover:bg-[#F2EFE8] cursor-pointer"
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    onAddToCart(product, quantity);
                    onClose();
                  }}
                  className="inline-flex flex-1 items-center justify-center gap-2 rounded-md bg-[#143326] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#1B4332] whitespace-nowrap cursor-pointer"
                >
                  <ShoppingBag className="h-4 w-4" aria-hidden="true" />
                  {lang === 'yo' ? 'Fi sínú àpò' : 'Add to Bag'} ·{' '}
                  {formatNaira(product.price * quantity)}
                </button>
              </div>

              <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                <a
                  href={waUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => onWhatsAppClick(product.id)}
                  className="inline-flex items-center justify-center gap-2 rounded-md border border-[#143326]/25 bg-white px-4 py-2 text-xs font-semibold text-[#143326] transition hover:bg-[#F2EFE8] whitespace-nowrap"
                >
                  <MessageCircle className="h-4 w-4" aria-hidden="true" />
                  {lang === 'yo' ? 'Ra lórí WhatsApp' : 'Order via WhatsApp'}
                </a>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => onToggleSave(product.id)}
                    aria-pressed={isSaved}
                    className={`inline-flex items-center justify-center gap-1.5 rounded-md border px-3 py-2 text-xs font-semibold transition cursor-pointer ${
                      isSaved
                        ? 'border-[#143326] bg-[#143326] text-white'
                        : 'border-[#143326]/25 bg-white text-[#143326] hover:bg-[#F2EFE8]'
                    }`}
                  >
                    <Bookmark className={`h-3.5 w-3.5 ${isSaved ? 'fill-current' : ''}`} aria-hidden="true" />
                    {isSaved ? (lang === 'yo' ? 'Tọ́jú' : 'Saved') : (lang === 'yo' ? 'Tọ́jú' : 'Save')}
                  </button>

                  <button
                    type="button"
                    onClick={() => void handleShareProduct()}
                    className="inline-flex items-center justify-center gap-1.5 rounded-md border border-[#143326]/25 bg-white px-3 py-2 text-xs font-semibold text-[#143326] transition hover:bg-[#F2EFE8] cursor-pointer"
                  >
                    {copiedShare ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
                        Share
                      </>
                    )}
                  </button>
                </div>
              </div>

              <p className="mt-3 text-xs text-[#16241D]/55">
                {lang === 'yo'
                  ? 'Àwọn èròjà ìlera ìbílẹ̀ — kì í ṣe ìmọ̀ràn dókítà.'
                  : 'Herbal wellness products — not medical advice. Consult a qualified professional.'}
              </p>
            </div>
          </div>
        </div>

        {/* Customer Reviews & Rating Submission */}
        <ProductReviewsSection
          productId={product.id}
          productName={displayName}
          reviews={productReviews}
          onReviewAdded={onReviewAdded}
        />
      </div>
    </div>
  );
}
