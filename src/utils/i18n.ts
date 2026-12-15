import type { LanguageCode } from '../types/domain';

export function pickLocalized(
  english: string | undefined,
  yoruba: string | undefined,
  lang: LanguageCode
): string {
  if (lang === 'yo' && yoruba && yoruba.trim().length > 0) {
    return yoruba;
  }
  return english ?? '';
}

export interface StorefrontCopy {
  navCatalog: string;
  navDelivery: string;
  navConsultations: string;
  navTrackOrder: string;
  navAdmin: string;
  bagLabel: string;
  heroEyebrow: string;
  heroTitle: string;
  heroSubtitle: string;
  heroExplore: string;
  heroWhatsapp: string;
  trust1Title: string;
  trust1Sub: string;
  trust2Title: string;
  trust2Sub: string;
  trust3Title: string;
  trust3Sub: string;
  trust4Title: string;
  trust4Sub: string;
  catalogEyebrow: string;
  catalogTitle: string;
  searchPlaceholder: string;
  sortFeatured: string;
  sortLowHigh: string;
  sortHighLow: string;
  sortName: string;
  categoryAll: string;
  savedLabel: string;
  detailsBtn: string;
  addToBagBtn: string;
  saveBtn: string;
  savedBtn: string;
  deliveryEyebrow: string;
  deliveryTitle: string;
  deliverySub: string;
  estimatorLabel: string;
  estimatorPlaceholder: string;
  trackerTitle: string;
  trackerSub: string;
  trackerTabCode: string;
  trackerTabHistory: string;
  trackerBtn: string;
  lookupBtn: string;
  reorderBtn: string;
  printReceiptBtn: string;
  pushAlertsBtn: string;
  pushSubscribedLabel: string;
  consultEyebrow: string;
  consultTitle: string;
  consultSub: string;
  consultSubmit: string;
  galleryEyebrow: string;
  galleryTitle: string;
  faqEyebrow: string;
  faqTitle: string;
  disclaimer: string;
  cartEmptyTitle: string;
  cartEmptySub: string;
  checkoutTitle: string;
  completeOrderBtn: string;
}

export const STOREFRONT_COPY: Record<LanguageCode, StorefrontCopy> = {
  en: {
    navCatalog: 'Catalog',
    navDelivery: 'Delivery',
    navConsultations: 'Consultations',
    navTrackOrder: 'Track Order',
    navAdmin: 'Admin Portal',
    bagLabel: 'Bag',
    heroEyebrow: 'Supreme Talented Spiritual Home · Ogbomoso, Oyo State',
    heroTitle: 'Traditional Nigerian wellness, crafted to trust.',
    heroSubtitle:
      'Hand-selected African roots, restorative herbal tonics like HypertesB, protective resin blends, and pure black soap prepared at Ile Olubere, Masifa Area with tracked nationwide dispatch.',
    heroExplore: 'Explore Remedies',
    heroWhatsapp: 'WhatsApp Guidance',
    trust1Title: '100% Natural Botanicals',
    trust1Sub: 'Zero synthetic additives or artificial dyes',
    trust2Title: 'Ethically Harvested',
    trust2Sub: 'Sourced directly with traditional harvesters',
    trust3Title: 'Ancestral Preparation',
    trust3Sub: 'Imodoye craft rooted in Ogbomoso',
    trust4Title: 'Tracked Dispatch',
    trust4Sub: 'Lagos 24h · Nationwide & International',
    catalogEyebrow: 'Apothecary Collection',
    catalogTitle: 'Our Herbal & Spiritual Catalog',
    searchPlaceholder: 'Search herbs or concerns...',
    sortFeatured: 'Featured First',
    sortLowHigh: 'Price: Low to High',
    sortHighLow: 'Price: High to Low',
    sortName: 'Name: A to Z',
    categoryAll: 'All',
    savedLabel: 'Saved',
    detailsBtn: 'Details',
    addToBagBtn: 'Add to Bag',
    saveBtn: 'Save',
    savedBtn: 'Saved',
    deliveryEyebrow: 'Nationwide & International Dispatch',
    deliveryTitle: 'Delivery Zones & Timelines',
    deliverySub:
      'Dispatched directly from Ile Olubere, Masifa Area, Ogbomoso. Orders placed Monday–Saturday are processed the same business window.',
    estimatorLabel: 'Quick State / Country Fee Estimator',
    estimatorPlaceholder: 'Select your state or country...',
    trackerTitle: 'Track Order & Past Purchases',
    trackerSub:
      'Follow live preparation and courier milestones with your tracking code, or verify your phone number to reorder past remedies.',
    trackerTabCode: 'Track by Code',
    trackerTabHistory: 'My Past Orders',
    trackerBtn: 'Track',
    lookupBtn: 'Verify & View Orders',
    reorderBtn: '1-Click Reorder',
    printReceiptBtn: 'Receipt / Invoice',
    pushAlertsBtn: 'Enable Order Status Alerts',
    pushSubscribedLabel: 'Order alerts enabled on this device',
    consultEyebrow: 'Personalised Herbal Guidance',
    consultTitle: 'Request a Wellness Consultation',
    consultSub:
      'Not sure which remedy fits your health or spiritual goal? Submit a brief inquiry for our Ogbomoso herbal specialist.',
    consultSubmit: 'Submit Consultation Request',
    galleryEyebrow: 'Inside Our Practice',
    galleryTitle: 'Preparation & Craftsmanship',
    faqEyebrow: 'Common Questions',
    faqTitle: 'Frequently Asked Questions',
    disclaimer: 'Herbal wellness products — not medical advice. Consult a qualified professional.',
    cartEmptyTitle: 'Your bag is currently empty',
    cartEmptySub: 'Explore HypertesB, protection blends, or herbal black soap to begin an order.',
    checkoutTitle: 'Delivery & Customer Verification',
    completeOrderBtn: 'Complete Order',
  },
  yo: {
    navCatalog: 'Àwọn Èròjà',
    navDelivery: 'Ìfìránṣẹ́',
    navConsultations: 'Ìbánisọ̀rọ̀',
    navTrackOrder: 'Tọ́pa Àṣẹ',
    navAdmin: 'Ilé Iṣẹ́ Admin',
    bagLabel: 'Àpò',
    heroEyebrow: 'Supreme Talented Spiritual Home · Ogbómọ̀ṣọ́, Ìpínlẹ̀ Ọ̀yọ́',
    heroTitle: 'Àṣà ìwòsàn Nàìjíríà tí ó dájú, tí a ṣe pẹ̀lú ìgbẹ́kẹ̀lé.',
    heroSubtitle:
      'Àwọn gbòǹgbò àti ewéko Nàìjíríà tí a ṣà yàn, àgbo bíi HypertesB, tùràrí ààbò, àti ọṣẹ dúdú gidi láti Ilé Olúbẹ̀rẹ̀, Masifa Ogbómọ̀ṣọ́ pẹ̀lú ìfìránṣẹ́ sí gbogbo orílẹ̀-èdè.',
    heroExplore: 'Wo Àwọn Òògùn',
    heroWhatsapp: 'Ìtọ́sọ́nà WhatsApp',
    trust1Title: 'Ewéko Àdánidá 100%',
    trust1Sub: 'Kò sí àdàlù kẹ́míkà tàbí àwọ̀ èké',
    trust2Title: 'Ìkójọpọ̀ Pẹ̀lú Ọ̀wọ̀',
    trust2Sub: 'Láti ọwọ́ àwọn oníṣẹ́ ìbílẹ̀ gidi',
    trust3Title: 'Ìpèsè Àtijọ́',
    trust3Sub: 'Ọgbọ́n Imodoye láti Ogbómọ̀ṣọ́',
    trust4Title: 'Ìfìránṣẹ́ Tí A Lè Tọ́pa',
    trust4Sub: 'Èkó wákàtí 24 · Nàìjíríà & Òkèèrè',
    catalogEyebrow: 'Àkójọpọ̀ Àgbo & Ẹ̀mí',
    catalogTitle: 'Àkójọ Àwọn Òògùn Ìbílẹ̀ Wa',
    searchPlaceholder: 'Wá ewéko tàbí àìsàn...',
    sortFeatured: 'Èyí Tí A Yàn Kọ́kọ́',
    sortLowHigh: 'Owó: Kékeré sí Ńlá',
    sortHighLow: 'Owó: Ńlá sí Kékeré',
    sortName: 'Orúkọ: A sí Z',
    categoryAll: 'Gbogbo Rẹ̀',
    savedLabel: 'Àṣàyàn',
    detailsBtn: 'Àlàyé',
    addToBagBtn: 'Fi Sínú Àpò',
    saveBtn: 'Tọ́jú',
    savedBtn: 'Tọ́jú',
    deliveryEyebrow: 'Ìfìránṣẹ́ Ní Nàìjíríà & Òkèèrè',
    deliveryTitle: 'Àwọn Agbègbè & Àkókò Ìfìránṣẹ́',
    deliverySub:
      'A ń fi ránṣẹ́ tààrà láti Ilé Olúbẹ̀rẹ̀, Masifa Area, Ogbómọ̀ṣọ́. Àṣẹ Ọjọ́ Ajé sí Ọjọ́ Àbámẹ́ta máa ń jáde lọ́jọ́ kan náà.',
    estimatorLabel: 'Ṣírò Owó Ìfìránṣẹ́ Ní Ìpínlẹ̀ Rẹ',
    estimatorPlaceholder: 'Yan ìpínlẹ̀ tàbí orílẹ̀-èdè rẹ...',
    trackerTitle: 'Tọ́pa Àṣẹ & Àṣẹ Àtijọ́',
    trackerSub:
      'Fi kọ́ọ̀dù rẹ wo bí ìpèsè àti ìfìránṣẹ́ ṣe ń lọ, tàbí fi nọ́mbà fóònù rẹ tún rà láì ṣe wàhálà.',
    trackerTabCode: 'Tọ́pa Pẹ̀lú Kọ́ọ̀dù',
    trackerTabHistory: 'Àwọn Àṣẹ Mi Àtijọ́',
    trackerBtn: 'Tọ́pa',
    lookupBtn: 'Ṣàyẹ̀wò Àṣẹ Mi',
    reorderBtn: 'Tún Rà Lẹ́ẹ̀kan',
    printReceiptBtn: 'Ìwé Ìsanwó / Receipt',
    pushAlertsBtn: 'Gba Ìfitónilétí Àṣẹ',
    pushSubscribedLabel: 'Ìfitónilétí àṣẹ ti ṣiṣẹ́ lórí ẹ̀rọ yìí',
    consultEyebrow: 'Ìtọ́sọ́nà Ìbílẹ̀ Àdáni',
    consultTitle: 'Béèrè Fún Ìbánisọ̀rọ̀ Ìlera',
    consultSub:
      'Ṣé o fẹ́ mọ òògùn tó bá ìlera tàbí ètò ẹ̀mí rẹ mu? Kọ ìbéèrè rẹ fún olùwòsàn wa ní Ogbómọ̀ṣọ́.',
    consultSubmit: 'Fi Ìbéèrè Ránṣẹ́',
    galleryEyebrow: 'Nínú Ilé Iṣẹ́ Wa',
    galleryTitle: 'Ìpèsè & Ọgbọ́n Ọwọ́',
    faqEyebrow: 'Àwọn Ìbéèrè Wọ́pọ̀',
    faqTitle: 'Ìdáhùn Sí Àwọn Ìbéèrè Rẹ',
    disclaimer: 'Àwọn èròjà ìlera ìbílẹ̀ — kì í ṣe ìmọ̀ràn dókítà. Kan sí onímọ̀ ìlera.',
    cartEmptyTitle: 'Àpò rẹ ṣófo báyìí',
    cartEmptySub: 'Wo HypertesB, tùràrí ààbò, tàbí ọṣẹ dúdú láti bẹ̀rẹ̀ àṣẹ rẹ.',
    checkoutTitle: 'Àdírẹ́sì Ìfìránṣẹ́ & Ìdánimọ̀',
    completeOrderBtn: 'Parí Àṣẹ',
  },
};
