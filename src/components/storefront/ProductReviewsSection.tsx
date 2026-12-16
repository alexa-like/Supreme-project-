import { CheckCircle2, Star } from 'lucide-react';
import { useMemo, useState, type FormEvent } from 'react';
import type { ProductReview } from '../../types/domain';
import { computeProductRatingStats } from '../../utils/commerce';
import { apiUrl } from '../../utils/api';

interface ProductReviewsSectionProps {
  productId: string;
  productName: string;
  reviews: ProductReview[];
  onReviewAdded: (review: ProductReview) => void;
}

function formatReviewDate(iso: string): string {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return '';
  return parsed.toLocaleDateString('en-NG', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

function StarDisplay({ rating }: { rating: number }) {
  return (
    <span className="inline-flex items-center gap-0.5" aria-label={`${rating} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Star
          key={n}
          className={`h-3.5 w-3.5 ${
            n <= Math.round(rating)
              ? 'fill-[#C89342] text-[#C89342]'
              : 'text-[#143326]/20'
          }`}
          aria-hidden="true"
        />
      ))}
    </span>
  );
}

export function ProductReviewsSection({
  productId,
  productName,
  reviews,
  onReviewAdded,
}: ProductReviewsSectionProps) {
  const [rating, setRating] = useState(5);
  const [hoverRating, setHoverRating] = useState<number | null>(null);
  const [reviewerName, setReviewerName] = useState('');
  const [location, setLocation] = useState('');
  const [title, setTitle] = useState('');
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const stats = useMemo(() => computeProductRatingStats(reviews), [reviews]);
  const activeStars = hoverRating ?? rating;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    setSubmitting(true);

    try {
      const res = await fetch(apiUrl(`/api/products/${encodeURIComponent(productId)}/reviews`), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          reviewerName,
          location,
          rating,
          title,
          comment,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Could not save your review. Please check your entries.');
        return;
      }

      onReviewAdded(data as ProductReview);
      setReviewerName('');
      setLocation('');
      setTitle('');
      setComment('');
      setRating(5);
      setSuccessMsg(`Thank you — your review for ${productName} has been published.`);
    } catch {
      setErrorMsg('Network error submitting review. Please try again.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section
      id="pdp-reviews"
      aria-labelledby="pdp-reviews-heading"
      className="border-t border-[#143326]/12 bg-white px-6 py-7 md:px-8"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-4 border-b border-[#143326]/10 pb-4">
        <div>
          <h3 id="pdp-reviews-heading" className="font-display text-xl font-semibold text-[#143326]">
            Customer Reviews & Testimonials
          </h3>
          <p className="mt-1 text-xs text-[#16241D]/65">
            Verified community feedback for {productName}
          </p>
        </div>

        <div className="flex items-center gap-2.5 text-sm text-[#143326]">
          {stats.reviewCount > 0 ? (
            <>
              <span className="font-mono-num text-lg font-semibold">
                {stats.averageRating.toFixed(1)}
              </span>
              <StarDisplay rating={stats.averageRating} />
              <span className="text-xs text-[#16241D]/65">
                · <span className="font-mono-num">{stats.reviewCount}</span>{' '}
                {stats.reviewCount === 1 ? 'review' : 'reviews'}
              </span>
            </>
          ) : (
            <span className="text-xs text-[#16241D]/65">No reviews yet</span>
          )}
        </div>
      </div>

      <div className="mt-6 grid grid-cols-1 gap-8 lg:grid-cols-12">
        {/* Left: Rating Breakdown & Testimonials List */}
        <div className="space-y-6 lg:col-span-7">
          {stats.reviewCount > 0 && (
            <div className="space-y-1.5 pb-2">
              {stats.distribution.map((row) => {
                const pct =
                  stats.reviewCount > 0 ? Math.round((row.count / stats.reviewCount) * 100) : 0;
                return (
                  <div key={row.stars} className="flex items-center gap-3 text-xs">
                    <span className="w-12 font-mono-num text-[#16241D]/75">{row.stars} star</span>
                    <div className="h-2 flex-1 overflow-hidden rounded-full bg-[#EFECE4]">
                      <div
                        style={{ width: `${pct}%` }}
                        className="h-full rounded-full bg-[#143326]"
                      />
                    </div>
                    <span className="w-8 text-right font-mono-num text-[#16241D]/65">
                      {row.count}
                    </span>
                  </div>
                );
              })}
            </div>
          )}

          {reviews.length === 0 ? (
            <div className="rounded-md border border-[#143326]/10 bg-[#FAF8F4] p-6 text-center">
              <p className="text-sm font-medium text-[#143326]">
                Be the first customer to review {productName}
              </p>
              <p className="mt-1 text-xs text-[#16241D]/65">
                Share your delivery experience or how this traditional blend worked for you.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-[#143326]/10">
              {reviews.map((review) => (
                <li key={review.id} className="py-4 first:pt-0 last:pb-0">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <StarDisplay rating={review.rating} />
                    <span className="font-mono-num text-xs text-[#16241D]/55">
                      {formatReviewDate(review.createdAt)}
                    </span>
                  </div>

                  {review.title && (
                    <p className="mt-2 text-sm font-semibold text-[#143326]">{review.title}</p>
                  )}

                  <p className="mt-1 text-sm leading-relaxed text-[#16241D]/80">
                    {review.comment}
                  </p>

                  <p className="mt-2 text-xs text-[#16241D]/60">
                    <span className="font-medium text-[#143326]">{review.reviewerName}</span>
                    {review.location && (
                      <>
                        {' · '}
                        <span>{review.location}</span>
                      </>
                    )}
                    {review.verifiedPurchase && (
                      <>
                        {' · '}
                        <span className="font-medium text-emerald-800">Verified Customer</span>
                      </>
                    )}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Right: Review & Star Rating Submission Form */}
        <div className="lg:col-span-5">
          <form
            onSubmit={handleSubmit}
            className="rounded-lg border border-[#143326]/12 bg-[#FAF8F4] p-5 space-y-4"
          >
            <div>
              <h4 className="font-display text-base font-semibold text-[#143326]">
                Share Your Experience
              </h4>
              <p className="mt-0.5 text-xs text-[#16241D]/65">
                Rate {productName} and leave a testimonial for other customers.
              </p>
            </div>

            {successMsg && (
              <div
                role="status"
                className="flex items-start gap-2 rounded-md border border-emerald-700/20 bg-emerald-50 p-3 text-xs text-emerald-900"
              >
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{successMsg}</span>
              </div>
            )}

            {errorMsg && (
              <p
                role="alert"
                className="rounded-md border border-red-200 bg-red-50 p-3 text-xs font-medium text-red-800"
              >
                {errorMsg}
              </p>
            )}

            <div>
              <span className="block text-xs font-semibold text-[#16241D]/80">
                Your Star Rating
              </span>
              <div className="mt-1.5 flex items-center gap-1" role="group" aria-label="Select star rating">
                {[1, 2, 3, 4, 5].map((starValue) => {
                  const filled = starValue <= activeStars;
                  return (
                    <button
                      key={starValue}
                      type="button"
                      onClick={() => setRating(starValue)}
                      onMouseEnter={() => setHoverRating(starValue)}
                      onMouseLeave={() => setHoverRating(null)}
                      aria-label={`Rate ${starValue} ${starValue === 1 ? 'star' : 'stars'}`}
                      aria-pressed={rating === starValue}
                      className="inline-flex h-10 w-10 items-center justify-center rounded-md border border-[#143326]/15 bg-white transition hover:border-[#C89342] cursor-pointer"
                    >
                      <Star
                        className={`h-5 w-5 ${
                          filled ? 'fill-[#C89342] text-[#C89342]' : 'text-[#143326]/25'
                        }`}
                        aria-hidden="true"
                      />
                    </button>
                  );
                })}
                <span className="ml-2 font-mono-num text-xs font-semibold text-[#143326]">
                  {rating} / 5
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-1">
              <div>
                <label htmlFor="review-name" className="block text-xs font-semibold text-[#16241D]/80">
                  Your Name
                </label>
                <input
                  id="review-name"
                  type="text"
                  required
                  value={reviewerName}
                  onChange={(e) => setReviewerName(e.target.value)}
                  placeholder="e.g. Amina Bello"
                  className="mt-1 w-full rounded-md border border-[#143326]/20 bg-white px-3 py-2 text-sm text-[#16241D] focus:border-[#143326] focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="review-location" className="block text-xs font-semibold text-[#16241D]/80">
                  City / State (Optional)
                </label>
                <input
                  id="review-location"
                  type="text"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder="e.g. Ibadan, Oyo State"
                  className="mt-1 w-full rounded-md border border-[#143326]/20 bg-white px-3 py-2 text-sm text-[#16241D] focus:border-[#143326] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label htmlFor="review-title" className="block text-xs font-semibold text-[#16241D]/80">
                Headline (Optional)
              </label>
              <input
                id="review-title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Pure herbal blend & fast delivery"
                className="mt-1 w-full rounded-md border border-[#143326]/20 bg-white px-3 py-2 text-sm text-[#16241D] focus:border-[#143326] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="review-comment" className="block text-xs font-semibold text-[#16241D]/80">
                Your Testimonial
              </label>
              <textarea
                id="review-comment"
                rows={3}
                required
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder="Share your honest experience with this remedy..."
                className="mt-1 w-full rounded-md border border-[#143326]/20 bg-white px-3 py-2 text-sm text-[#16241D] focus:border-[#143326] focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-md bg-[#143326] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#1B4332] disabled:opacity-60 cursor-pointer"
            >
              {submitting ? 'Submitting Review...' : 'Submit Review'}
            </button>
          </form>
        </div>
      </div>
    </section>
  );
}
