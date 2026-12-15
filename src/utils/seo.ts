import type { FaqItem, Product, StoreSettings } from '../types/domain';

function setMetaTag(attr: 'name' | 'property', key: string, content: string) {
  if (typeof document === 'undefined') return;
  let el = document.querySelector(`meta[${attr}="${key}"]`);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function setCanonicalLink(url: string) {
  if (typeof document === 'undefined') return;
  let el = document.querySelector('link[rel="canonical"]');
  if (!el) {
    el = document.createElement('link');
    el.setAttribute('rel', 'canonical');
    document.head.appendChild(el);
  }
  el.setAttribute('href', url);
}

export function updateStorefrontSeo(opts: {
  settings: StoreSettings;
  selectedProduct: Product | null;
  faqs: FaqItem[];
}) {
  if (typeof document === 'undefined' || typeof window === 'undefined') return;

  const origin = window.location.origin;
  const { settings, selectedProduct, faqs } = opts;

  const title = selectedProduct
    ? `${selectedProduct.name} | ${settings.businessName}`
    : `${settings.businessName} | Traditional Nigerian Herbal Wellness`;

  const description = selectedProduct
    ? `${selectedProduct.name} (${selectedProduct.sizeLabel}) — ${selectedProduct.description.slice(0, 145)}`
    : settings.tagline;

  const canonicalUrl = selectedProduct
    ? `${origin}/?product=${encodeURIComponent(selectedProduct.slug)}`
    : `${origin}/`;

  const imageUrl = selectedProduct?.imageUrl
    ? selectedProduct.imageUrl.startsWith('http')
      ? selectedProduct.imageUrl
      : `${origin}${selectedProduct.imageUrl}`
    : `${origin}/src/assets/images/og_supreme_talented_1797364670882.jpg`;

  document.title = title;
  setCanonicalLink(canonicalUrl);
  setMetaTag('name', 'description', description);
  setMetaTag('property', 'og:title', title);
  setMetaTag('property', 'og:description', description);
  setMetaTag('property', 'og:url', canonicalUrl);
  setMetaTag('property', 'og:image', imageUrl);
  setMetaTag('name', 'twitter:title', title);
  setMetaTag('name', 'twitter:description', description);
  setMetaTag('name', 'twitter:image', imageUrl);

  const graph: Record<string, unknown>[] = [
    {
      '@type': 'Store',
      name: settings.businessName,
      description: settings.tagline,
      url: origin,
      telephone: `+${settings.whatsappNumber}`,
      email: settings.contactEmail,
      address: {
        '@type': 'PostalAddress',
        streetAddress: 'Ile Olubere, Masifa Area',
        addressLocality: 'Ogbomoso',
        addressRegion: 'Oyo State',
        addressCountry: 'NG',
      },
      openingHours: 'Mo-Sa 08:00-20:00',
    },
  ];

  if (selectedProduct) {
    graph.push({
      '@type': 'Product',
      name: selectedProduct.name,
      description: selectedProduct.description,
      image: imageUrl,
      sku: selectedProduct.id,
      category: selectedProduct.category,
      offers: {
        '@type': 'Offer',
        priceCurrency: 'NGN',
        price: selectedProduct.price,
        availability:
          selectedProduct.stockCount > 0
            ? 'https://schema.org/InStock'
            : 'https://schema.org/MadeToOrder',
        url: canonicalUrl,
      },
    });
  }

  if (faqs.length > 0) {
    graph.push({
      '@type': 'FAQPage',
      mainEntity: faqs.slice(0, 6).map((f) => ({
        '@type': 'Question',
        name: f.question,
        acceptedAnswer: {
          '@type': 'Answer',
          text: f.answer,
        },
      })),
    });
  }

  let script = document.getElementById('sts-structured-data') as HTMLScriptElement | null;
  if (!script) {
    script = document.createElement('script');
    script.id = 'sts-structured-data';
    script.type = 'application/ld+json';
    document.head.appendChild(script);
  }
  script.textContent = JSON.stringify({
    '@context': 'https://schema.org',
    '@graph': graph,
  });
}
