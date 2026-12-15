import type {
  AnalyticsEvent,
  Consultation,
  DeliveryZone,
  FaqItem,
  GalleryItem,
  Order,
  Product,
  ProductReview,
  StoreSettings,
} from '../src/types/domain';

export interface LocalDatabaseState {
  products: Product[];
  deliveryZones: DeliveryZone[];
  orders: Order[];
  consultations: Consultation[];
  faqs: FaqItem[];
  gallery: GalleryItem[];
  reviews: ProductReview[];
  analyticsEvents: AnalyticsEvent[];
  settings: StoreSettings;
  adminCredential: { email: string; passwordHash: string; updatedAt: string } | null;
}

export function createInitialSeedState(): LocalDatabaseState {
  const now = new Date().toISOString();
  const dayAgo = (days: number) => new Date(Date.now() - days * 86400000).toISOString();

  const products: Product[] = [
    {
      id: 'prod-hypertesb',
      slug: 'hypertesb',
      name: 'HypertesB',
      subtitle: 'Imodoye Traditional Liquid Herbal Elixir',
      description:
        'Our flagship herbal formulation prepared in Ogbomoso from hand-selected Nigerian roots, barks, and leaves for holistic vitality, internal balance, and traditional restorative support.',
      price: 25000,
      category: 'Healing',
      imageUrl: '/src/assets/images/product_hypertesb_elixir_1797360491527.jpg',
      indications: [
        'Chronic Wellness Support',
        'Blood Sugar Balance',
        'Jedi Jedi Care',
        'Cardiovascular Support',
        'Respiratory Relief',
        'Wound & Internal Recovery',
        'Fibroid Support',
        'Typhoid & Ulcer Care',
      ],
      usageGuide:
        'Shake bottle well before each serving. Take 2 tablespoons morning and evening after meals, or follow personalised dosage guidance shared via WhatsApp consultation.',
      sizeLabel: '750ml Bottle',
      stockCount: 42,
      featured: true,
      trending: true,
      active: true,
      createdAt: dayAgo(14),
      updatedAt: now,
    },
    {
      id: 'prod-protection-resin',
      slug: 'imodoye-protection-resin-blend',
      name: 'Imodoye Protection Resin & Herb Blend',
      subtitle: 'Sacred Aromatic Shield Preparation',
      description:
        'Ethically harvested traditional African resins, dried sage, and protective botanicals prepared according to ancestral Yoruba methods for personal peace and household safeguarding.',
      price: 18500,
      category: 'Protection',
      imageUrl: '/src/assets/images/product_protection_blend_1797360491131.jpg',
      indications: [
        'Spiritual Shielding',
        'Home Atmosphere Peace',
        'Nighttime Restfulness',
        'Travel Protection',
      ],
      usageGuide:
        'Place a small spoonful onto glowing charcoal or an incense burner at dawn or dusk while setting clear peaceful intentions.',
      sizeLabel: '150g Jar & Pouch',
      stockCount: 28,
      featured: true,
      trending: false,
      active: true,
      createdAt: dayAgo(11),
      updatedAt: now,
    },
    {
      id: 'prod-black-soap-cleansing',
      slug: 'ogbomoso-black-soap-moringa-cleanse',
      name: 'Ogbomoso Herbal Black Soap & Moringa Scrub',
      subtitle: 'Pure Botanical Skin & Aura Cleansing',
      description:
        'Cold-crafted traditional Ose Dudu infused with neem, moringa leaf powder, raw shea butter, and camwood for deep skin renewal and refreshing spiritual cleansing.',
      price: 12000,
      category: 'Cleansing',
      imageUrl: '/src/assets/images/product_cleansing_herbs_1797360491145.jpg',
      indications: [
        'Deep Skin Detox',
        'Spiritual Bath Cleansing',
        'Blemish & Irritation Relief',
        'Refreshing Renewal',
      ],
      usageGuide:
        'Lather gently in warm water using a natural sponge, allow botanicals to rest on the skin for 2 minutes, then rinse thoroughly.',
      sizeLabel: '400g Twin Pack',
      stockCount: 35,
      featured: true,
      trending: false,
      active: true,
      createdAt: dayAgo(9),
      updatedAt: now,
    },
    {
      id: 'prod-spiritual-clarity-oil',
      slug: 'ancestral-spiritual-clarity-oil',
      name: 'Ancestral Spiritual Clarity Infusion Oil',
      subtitle: 'Cold-Infused Botanical & Frankincense Drops',
      description:
        'Slow-macerated botanical carrier oil blended with pure frankincense tears, dried aromatic petals, and sacred herbs to promote mental calm, prayer focus, and favour.',
      price: 22000,
      category: 'Spiritual Blends',
      imageUrl: '/src/assets/images/product_spiritual_oil_1797360491374.jpg',
      indications: [
        'Prayer & Meditation Focus',
        'Mental Calmness',
        'Anointing & Blessing',
        'Restorative Sleep',
      ],
      usageGuide:
        'Apply 2–3 drops to palms, wrists, or forehead before morning devotion or quiet reflection. External use only.',
      sizeLabel: '50ml Amber Dropper',
      stockCount: 19,
      featured: false,
      trending: true,
      active: true,
      createdAt: dayAgo(7),
      updatedAt: now,
    },
    {
      id: 'prod-agbo-jedi-bitters',
      slug: 'agbo-jedi-digestive-bitters',
      name: 'Agbo Jedi Digestive Bitters',
      subtitle: 'Concentrated Root & Bark Infusion',
      description:
        'Traditional bitter root decoction formulated for gut comfort, occasional indigestion, piles (jedi jedi), and natural internal cleansing without synthetic preservatives.',
      price: 14500,
      category: 'Healing',
      imageUrl: '/src/assets/images/product_hypertesb_elixir_1797360491527.jpg',
      indications: [
        'Jedi Jedi Relief',
        'Digestive Comfort',
        'Internal Bitters Detox',
      ],
      usageGuide:
        'Take 1 shot glass (30ml) diluted with warm water once daily after dinner.',
      sizeLabel: '500ml Bottle',
      stockCount: 31,
      featured: false,
      trending: false,
      active: true,
      createdAt: dayAgo(5),
      updatedAt: now,
    },
    {
      id: 'prod-space-cleansing-kit',
      slug: 'sacred-home-cleansing-incense-set',
      name: 'Sacred Home & Shop Cleansing Bundle',
      subtitle: 'Complete Space Purification Kit',
      description:
        'Combines aromatic protective resin, dried botanical leaves, and cleansing wash concentrate for clearing stagnant energy in homes, offices, and shops.',
      price: 28000,
      category: 'Spiritual Blends',
      imageUrl: '/src/assets/images/product_protection_blend_1797360491131.jpg',
      indications: [
        'New Home & Shop Blessing',
        'Atmosphere Purification',
        'Peace & Clarity',
      ],
      usageGuide:
        'Follow the enclosed step-by-step morning preparation guide or message our herbalist on WhatsApp for personalised direction.',
      sizeLabel: 'Complete 3-Piece Set',
      stockCount: 14,
      featured: false,
      trending: false,
      active: true,
      createdAt: dayAgo(3),
      updatedAt: now,
    },
  ];

  const deliveryZones: DeliveryZone[] = [
    {
      id: 'southwest',
      name: 'Southwest Nigeria (Ogbomoso, Ibadan, Osogbo, Abeokuta)',
      eta: '1–2 business days',
      fee: 2500,
      notes: 'Direct dispatch from Ile Olubere, Masifa Area, Ogbomoso.',
      active: true,
    },
    {
      id: 'lagos',
      name: 'Lagos State (Mainland & Island)',
      eta: 'Same day / 24 hours',
      fee: 3500,
      notes: 'Express courier dispatch Monday–Saturday.',
      active: true,
    },
    {
      id: 'nigeria-other',
      name: 'Other Nigerian States (Abuja, PH, Kano, Enugu & more)',
      eta: '2–5 business days',
      fee: 4500,
      notes: 'Tracked interstate park & doorstep courier delivery.',
      active: true,
    },
    {
      id: 'international',
      name: 'International Dispatch (UK, US, Canada, Europe)',
      eta: '7–14 business days',
      fee: 28000,
      notes: 'DHL / international air freight in protective tamper-sealed packaging.',
      active: true,
    },
  ];

  const faqs: FaqItem[] = [
    {
      id: 'faq-1',
      question: 'Are Supreme Talented Spiritual Home remedies 100% natural?',
      answer:
        'Yes. Every herbal tonic, black soap, resin, and oil blend is prepared from ethically harvested African roots, barks, leaves, and natural resins without synthetic preservatives or artificial colourants.',
      sortOrder: 1,
      active: true,
    },
    {
      id: 'faq-2',
      question: 'How do I get personalised dosage or spiritual guidance before ordering?',
      answer:
        'You can book a brief consultation directly on this platform or tap any WhatsApp button to message +2348033663222. Our herbal practitioner will recommend the most suitable blend for your needs.',
      sortOrder: 2,
      active: true,
    },
    {
      id: 'faq-3',
      question: 'How fast is delivery from Ogbomoso across Nigeria and abroad?',
      answer:
        'Orders placed Monday–Saturday before 3:00 PM are processed the same business day. Lagos deliveries arrive within 24 hours, Southwest states in 1–2 days, other Nigerian states in 2–5 business days, and international parcels in 7–14 business days.',
      sortOrder: 3,
      active: true,
    },
    {
      id: 'faq-4',
      question: 'Can I track my order after checking out?',
      answer:
        'Yes. Every order receives a unique tracking code (such as ST-482910) immediately at checkout. Enter that code in the Track Order section to see real-time confirmation and dispatch updates.',
      sortOrder: 4,
      active: true,
    },
  ];

  const gallery: GalleryItem[] = [
    {
      id: 'gal-1',
      title: 'Ogbomoso Botanical Apothecary Table',
      caption: 'Freshly harvested roots, barks, and infused tinctures prepared in Masifa Area, Ogbomoso.',
      mediaType: 'photo',
      mediaUrl: '/src/assets/images/hero_botanical_apothecary_1797360489986.jpg',
      createdAt: dayAgo(10),
    },
    {
      id: 'gal-2',
      title: 'HypertesB Small-Batch Bottling',
      caption: 'Our signature herbal tonic sealed in protective containers for nationwide dispatch.',
      mediaType: 'photo',
      mediaUrl: '/src/assets/images/product_hypertesb_elixir_1797360491527.jpg',
      createdAt: dayAgo(8),
    },
    {
      id: 'gal-3',
      title: 'Artisanal Black Soap & Moringa Craft',
      caption: 'Traditional cleansing bars cured with raw botanical powders.',
      mediaType: 'photo',
      mediaUrl: '/src/assets/images/product_cleansing_herbs_1797360491145.jpg',
      createdAt: dayAgo(6),
    },
  ];

  const orders: Order[] = [
    {
      id: 'ord-seed-1',
      trackingCode: 'ST-482910',
      customerName: 'Adebisi Ogunleye',
      customerPhone: '08051122334',
      customerEmail: 'adebisi.o@example.com',
      deliveryZoneId: 'lagos',
      deliveryZoneName: 'Lagos State (Mainland & Island)',
      deliveryAddress: '24 Admiralty Way, Lekki Phase 1, Lagos',
      items: [
        {
          productId: 'prod-hypertesb',
          productName: 'HypertesB',
          quantity: 2,
          unitPrice: 25000,
          lineTotal: 50000,
          sizeLabel: '750ml Bottle',
        },
      ],
      subtotal: 50000,
      deliveryFee: 3500,
      total: 53500,
      paymentMethod: 'whatsapp_confirm',
      status: 'Dispatched',
      notes: 'Call on arrival at gate.',
      source: 'web',
      createdAt: dayAgo(2),
      updatedAt: dayAgo(1),
    },
    {
      id: 'ord-seed-2',
      trackingCode: 'ST-719304',
      customerName: 'Chinedu Okafor',
      customerPhone: '08094455667',
      deliveryZoneId: 'nigeria-other',
      deliveryZoneName: 'Other Nigerian States (Abuja, PH, Kano, Enugu & more)',
      deliveryAddress: 'Plot 12 Wuse II, Abuja FCT',
      items: [
        {
          productId: 'prod-protection-resin',
          productName: 'Imodoye Protection Resin & Herb Blend',
          quantity: 1,
          unitPrice: 18500,
          lineTotal: 18500,
          sizeLabel: '150g Jar & Pouch',
        },
        {
          productId: 'prod-spiritual-clarity-oil',
          productName: 'Ancestral Spiritual Clarity Infusion Oil',
          quantity: 1,
          unitPrice: 22000,
          lineTotal: 22000,
          sizeLabel: '50ml Amber Dropper',
        },
      ],
      subtotal: 40500,
      deliveryFee: 4500,
      total: 45000,
      paymentMethod: 'bank_transfer',
      status: 'Confirmed',
      source: 'android',
      createdAt: dayAgo(1),
      updatedAt: dayAgo(0),
    },
    {
      id: 'ord-seed-3',
      trackingCode: 'ST-305118',
      customerName: 'Folake Adeyemi',
      customerPhone: '08037788990',
      deliveryZoneId: 'southwest',
      deliveryZoneName: 'Southwest Nigeria (Ogbomoso, Ibadan, Osogbo, Abeokuta)',
      deliveryAddress: 'Ring Road, Ibadan, Oyo State',
      items: [
        {
          productId: 'prod-black-soap-cleansing',
          productName: 'Ogbomoso Herbal Black Soap & Moringa Scrub',
          quantity: 2,
          unitPrice: 12000,
          lineTotal: 24000,
          sizeLabel: '400g Twin Pack',
        },
      ],
      subtotal: 24000,
      deliveryFee: 2500,
      total: 26500,
      paymentMethod: 'whatsapp_confirm',
      status: 'Delivered',
      source: 'web',
      createdAt: dayAgo(4),
      updatedAt: dayAgo(3),
    },
    {
      id: 'ord-seed-4',
      trackingCode: 'ST-614209',
      customerName: 'Kemi Adepoju',
      customerPhone: '08081234560',
      deliveryZoneId: 'lagos',
      deliveryZoneName: 'Lagos State (Mainland & Island)',
      deliveryAddress: '12 Adeola Odeku, Victoria Island, Lagos',
      items: [
        {
          productId: 'prod-hypertesb',
          productName: 'HypertesB',
          quantity: 1,
          unitPrice: 25000,
          lineTotal: 25000,
          sizeLabel: '750ml Bottle',
        },
        {
          productId: 'prod-agbo-jedi-bitters',
          productName: 'Agbo Jedi Digestive Bitters',
          quantity: 1,
          unitPrice: 14500,
          lineTotal: 14500,
          sizeLabel: '500ml Bottle',
        },
      ],
      subtotal: 39500,
      deliveryFee: 3500,
      total: 43000,
      paymentMethod: 'bank_transfer',
      status: 'Delivered',
      source: 'web',
      createdAt: dayAgo(5),
      updatedAt: dayAgo(4),
    },
    {
      id: 'ord-seed-5',
      trackingCode: 'ST-892411',
      customerName: 'Babatunde Lawal',
      customerPhone: '08035554422',
      deliveryZoneId: 'southwest',
      deliveryZoneName: 'Southwest Nigeria (Ogbomoso, Ibadan, Osogbo, Abeokuta)',
      deliveryAddress: 'Bodija Estate, Ibadan, Oyo State',
      items: [
        {
          productId: 'prod-space-cleansing-kit',
          productName: 'Sacred Home & Shop Cleansing Bundle',
          quantity: 1,
          unitPrice: 28000,
          lineTotal: 28000,
          sizeLabel: 'Complete 3-Piece Set',
        },
      ],
      subtotal: 28000,
      deliveryFee: 2500,
      total: 30500,
      paymentMethod: 'pay_on_delivery',
      status: 'Delivered',
      source: 'android',
      createdAt: dayAgo(6),
      updatedAt: dayAgo(5),
    },
  ];

  const reviews: ProductReview[] = [
    {
      id: 'rev-seed-1',
      productId: 'prod-hypertesb',
      reviewerName: 'Adebisi Ogunleye',
      location: 'Lekki, Lagos',
      rating: 5,
      title: 'Authentic Ogbomoso preparation, fast dispatch',
      comment:
        'Received my second bottle of HypertesB within 24 hours in Lagos. Sealed cleanly and the WhatsApp guidance on morning dosage was clear and attentive.',
      verifiedPurchase: true,
      createdAt: dayAgo(2),
    },
    {
      id: 'rev-seed-2',
      productId: 'prod-hypertesb',
      reviewerName: 'Alhaji Sulaiman',
      location: 'Ibadan, Oyo State',
      rating: 5,
      title: 'Steady internal relief after two weeks',
      comment:
        'Pure traditional herbs with no artificial taste. I also appreciated speaking directly with the practitioner at Masifa Area before ordering for my father.',
      verifiedPurchase: true,
      createdAt: dayAgo(6),
    },
    {
      id: 'rev-seed-3',
      productId: 'prod-protection-resin',
      reviewerName: 'Chinedu Okafor',
      location: 'Wuse II, Abuja',
      rating: 5,
      title: 'Calming natural aroma for evening devotion',
      comment:
        'The resin and sage blend burns evenly and leaves a peaceful scent throughout our home. Delivery to Abuja arrived intact.',
      verifiedPurchase: true,
      createdAt: dayAgo(3),
    },
    {
      id: 'rev-seed-4',
      productId: 'prod-black-soap-cleansing',
      reviewerName: 'Folake Adeyemi',
      location: 'Ibadan, Oyo State',
      rating: 4,
      title: 'Gentle botanical cleanse without harshness',
      comment:
        'Rich lather with genuine shea butter and moringa leaf. Leaves skin smooth and refreshed after daily baths.',
      verifiedPurchase: true,
      createdAt: dayAgo(4),
    },
  ];

  const consultations: Consultation[] = [
    {
      id: 'con-seed-1',
      customerName: 'Ibrahim Musa',
      customerPhone: '08023344556',
      category: 'Healing',
      preferredWindow: 'Afternoon (12pm – 4pm)',
      concernSummary: 'Seeking guidance on HypertesB dosage alongside ulcer care.',
      status: 'New',
      createdAt: dayAgo(1),
    },
    {
      id: 'con-seed-2',
      customerName: 'Funke Akindele-Bello',
      customerPhone: '08167788991',
      category: 'Spiritual Blends',
      preferredWindow: 'Morning (8am – 12pm)',
      concernSummary: 'Opening a new retail store in Ikeja and want the Space Cleansing Bundle.',
      status: 'Scheduled',
      createdAt: dayAgo(2),
    },
  ];

  const analyticsEvents: AnalyticsEvent[] = [];
  for (let d = 6; d >= 0; d--) {
    const viewsCount = 14 + ((6 - d) * 4);
    for (let i = 0; i < viewsCount; i++) {
      analyticsEvents.push({
        id: `ev-pv-${d}-${i}`,
        eventType: 'page_view',
        path: i % 3 === 0 ? '/products' : '/',
        source: i % 4 === 0 ? 'android' : 'web',
        createdAt: dayAgo(d),
      });
    }
    analyticsEvents.push({
      id: `ev-wa-${d}`,
      eventType: 'whatsapp_click',
      path: '/products',
      productId: 'prod-hypertesb',
      source: d % 2 === 0 ? 'web' : 'android',
      createdAt: dayAgo(d),
    });
    analyticsEvents.push({
      id: `ev-prod-${d}`,
      eventType: 'product_view',
      path: '/products/hypertesb',
      productId: 'prod-hypertesb',
      source: 'web',
      createdAt: dayAgo(d),
    });
  }

  const settings: StoreSettings = {
    businessName: 'Supreme Talented Spiritual Home',
    labelBrandName: 'Imodoye Supreme Talented Spiritual Home',
    tagline: 'Traditional Nigerian herbal wellness rooted in ancestral wisdom — delivered nationwide.',
    contactAddress: 'Ile Olubere, Masifa Area, Ogbomoso, Oyo State, Nigeria',
    contactEmail: 'adebayoyekeen6@gmail.com',
    contactPhone: '2348033663222',
    whatsappNumber: '2348033663222',
    secondaryPhone: '08066159510',
    businessHours: 'Monday – Saturday: 8:00 AM – 8:00 PM',
    sundayHours: 'Sunday: Closed (WhatsApp enquiries only)',
    googlePlaceId: '/g/11nvgx1lq_',
    googleReviewsEnabled: false,
    androidMinVersion: '1.0.0',
    announcementText: 'Nationwide Nigeria & International Dispatch · Direct WhatsApp Guidance on +234 803 366 3222',
    updatedAt: now,
  };

  return {
    products,
    deliveryZones,
    orders,
    consultations,
    faqs,
    gallery,
    reviews,
    analyticsEvents,
    settings,
    adminCredential: null,
  };
}
