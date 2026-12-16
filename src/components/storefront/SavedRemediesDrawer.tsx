import { Bookmark, ShoppingBag, Trash2, X } from 'lucide-react';
import type { LanguageCode, Product } from '../../types/domain';
import { formatNaira } from '../../utils/commerce';
import { mediaUrl } from '../../utils/api';
import { pickLocalized } from '../../utils/i18n';

interface SavedRemediesDrawerProps {
  open: boolean;
  products: Product[];
  lang: LanguageCode;
  onClose: () => void;
  onSelectProduct: (product: Product) => void;
  onMoveToBag: (product: Product) => void;
  onRemoveSaved: (productId: string) => void;
}

export function SavedRemediesDrawer({
  open,
  products,
  lang,
  onClose,
  onSelectProduct,
  onMoveToBag,
  onRemoveSaved,
}: SavedRemediesDrawerProps) {
  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Saved Herbal Remedies"
      className="fixed inset-0 z-50 flex justify-end bg-black/50"
    >
      <div className="flex h-full w-full max-w-md flex-col bg-[#FAF8F4] shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#143326]/12 px-6 py-4">
          <div className="flex items-center gap-2">
            <Bookmark className="h-5 w-5 text-[#143326]" aria-hidden="true" />
            <h2 className="font-display text-lg font-semibold text-[#143326]">
              {lang === 'yo' ? `Àwọn Òògùn Tí O Tọ́jú (${products.length})` : `Saved Remedies (${products.length})`}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close saved remedies drawer"
            className="inline-flex h-9 w-9 items-center justify-center rounded-md text-[#16241D]/70 hover:bg-[#F2EFE8] cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5">
          {products.length === 0 ? (
            <div className="flex h-64 flex-col items-center justify-center text-center">
              <Bookmark className="h-10 w-10 text-[#143326]/30" aria-hidden="true" />
              <p className="mt-3 font-display text-lg font-medium text-[#143326]">
                {lang === 'yo' ? 'Kò sí ohun tí o tọ́jú síbẹ̀' : 'No saved remedies yet'}
              </p>
              <p className="mt-1 max-w-xs text-sm text-[#16241D]/65">
                {lang === 'yo'
                  ? 'Tẹ bọ́tìnì Tọ́jú lórí èròjà kọ̀ọ̀kan láti fi pamọ́ fún ìgbà míràn.'
                  : 'Tap Save on any herbal blend to keep it handy for future orders.'}
              </p>
            </div>
          ) : (
            <ul className="space-y-4">
              {products.map((product) => {
                const name = pickLocalized(product.name, product.nameYo, lang);
                return (
                  <li
                    key={product.id}
                    className="flex gap-3.5 rounded-lg border border-[#143326]/12 bg-white p-3.5"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onSelectProduct(product);
                      }}
                      className="h-20 w-20 shrink-0 overflow-hidden rounded-md bg-[#F2EFE8] cursor-pointer"
                    >
                      <img
                        src={mediaUrl(product.imageUrl)}
                        alt={name}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover"
                      />
                    </button>

                    <div className="min-w-0 flex-1">
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onSelectProduct(product);
                        }}
                        className="truncate text-left text-sm font-semibold text-[#143326] hover:underline cursor-pointer"
                      >
                        {name}
                      </button>
                      <p className="mt-0.5 text-xs text-[#16241D]/60">
                        {product.category} · {product.sizeLabel}
                      </p>
                      <p className="mt-1 font-mono-num text-sm font-semibold text-[#143326]">
                        {formatNaira(product.price)}
                      </p>

                      <div className="mt-2.5 flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            onMoveToBag(product);
                            onClose();
                          }}
                          className="inline-flex items-center gap-1 rounded bg-[#143326] px-2.5 py-1 text-xs font-semibold text-white hover:bg-[#1B4332] cursor-pointer"
                        >
                          <ShoppingBag className="h-3 w-3" aria-hidden="true" />
                          {lang === 'yo' ? 'Fi sínú àpò' : 'Move to Bag'}
                        </button>
                        <button
                          type="button"
                          onClick={() => onRemoveSaved(product.id)}
                          aria-label={`Remove ${name} from saved remedies`}
                          className="inline-flex items-center gap-1 rounded border border-[#143326]/15 px-2 py-1 text-xs text-[#16241D]/70 hover:bg-red-50 hover:text-red-700 cursor-pointer"
                        >
                          <Trash2 className="h-3 w-3" aria-hidden="true" />
                          {lang === 'yo' ? 'Yọ kúrò' : 'Remove'}
                        </button>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
