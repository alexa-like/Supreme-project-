import type {
  AiProviderConfig,
  AnalyticsEvent,
  AppUpdatesConfig,
  CategoryItem,
  Consultation,
  DeliveryZone,
  FaqItem,
  GalleryItem,
  InventoryLog,
  Order,
  Product,
  ProductReview,
  PushSubscriptionRecord,
  StoreSettings,
} from '../src/types/domain';

export interface LocalDatabaseState {
  categories: CategoryItem[];
  products: Product[];
  deliveryZones: DeliveryZone[];
  orders: Order[];
  consultations: Consultation[];
  faqs: FaqItem[];
  gallery: GalleryItem[];
  reviews: ProductReview[];
  inventoryLogs: InventoryLog[];
  pushSubscriptions: PushSubscriptionRecord[];
  analyticsEvents: AnalyticsEvent[];
  settings: StoreSettings;
  adminCredential: { email: string; passwordHash: string; updatedAt: string } | null;
  aiProviders: AiProviderConfig[];
  appUpdates?: AppUpdatesConfig;
}

export function createInitialSeedState(): LocalDatabaseState {
  const now = new Date().toISOString();
  const dayAgo = (days: number) => new Date(Date.now() - days * 86400000).toISOString();

  const categories: CategoryItem[] = [
    {
      id: 'cat-healing',
      slug: 'healing',
      name: 'Healing',
      nameYo: 'Ìwòsàn',
      description: 'Restorative herbal tonics, roots, and internal wellness formulations.',
      sortOrder: 1,
      active: true,
      createdAt: dayAgo(20),
    },
    {
      id: 'cat-protection',
      slug: 'protection',
      name: 'Protection',
      nameYo: 'Ààbò',
      description: 'Traditional aromatic resins and safeguarding herbal preparations.',
      sortOrder: 2,
      active: true,
      createdAt: dayAgo(20),
    },
    {
      id: 'cat-cleansing',
      slug: 'cleansing',
      name: 'Cleansing',
      nameYo: 'Ìwẹ̀nùmọ́',
      description: 'Herbal black soaps, moringa scrubs, and refreshing purification baths.',
      sortOrder: 3,
      active: true,
      createdAt: dayAgo(20),
    },
    {
      id: 'cat-spiritual-blends',
      slug: 'spiritual-blends',
      name: 'Spiritual Blends',
      nameYo: 'Àdàlù Ẹ̀mí',
      description: 'Anointing oils, incense bundles, and devotion preparations.',
      sortOrder: 4,
      active: true,
      createdAt: dayAgo(20),
    },
    {
      id: 'cat-herbal-tonics',
      slug: 'herbal-tonics-roots',
      name: 'Herbal Tonics & Roots',
      nameYo: 'Àgbo & Gbòǹgbò',
      description: 'Concentrated root decoctions and bitter infusions.',
      sortOrder: 5,
      active: true,
      createdAt: dayAgo(18),
    },
  ];

  const products: Product[] = [
    {
      id: 'prod-hypertesb',
      slug: 'hypertesb',
      name: 'HypertesB',
      nameYo: 'Àgbo HypertesB Imodoye',
      subtitle: 'Imodoye Traditional Liquid Herbal Elixir',
      subtitleYo: 'Àgbo Ìbílẹ̀ Gidi Láti Ogbómọ̀ṣọ́',
      description:
        'Our flagship herbal formulation prepared in Ogbomoso from hand-selected Nigerian roots, barks, and leaves for holistic vitality, internal balance, and traditional restorative support.',
      descriptionYo:
        'Àgbo pàtàkì wa tí a pèsè ní Ogbómọ̀ṣọ́ pẹ̀lú gbòǹgbò, èèpo igi, àti ewéko Nàìjíríà fún okun ara, ìdọ̀gba inú, àti ìwòsàn pípé.',
      price: 25000,
      costPrice: 11500,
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
      usageGuideYo:
        'Mi ìgò náà dáadáa kí o tó mu. Mu ṣíbí ńlá méjì láàárọ̀ àti lálẹ́ lẹ́yìn oúnjẹ, tàbí tẹ̀lé ìtọ́sọ́nà WhatsApp wa.',
      sizeLabel: '750ml Bottle',
      stockCount: 42,
      lowStockThreshold: 8,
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
      nameYo: 'Tùràrí Ààbò Imodoye',
      subtitle: 'Sacred Aromatic Shield Preparation',
      subtitleYo: 'Àdàlù Tùràrí Àti Ewéko Ààbò',
      description:
        'Ethically harvested traditional African resins, dried sage, and protective botanicals prepared according to ancestral Yoruba methods for personal peace and household safeguarding.',
      descriptionYo:
        'Tùràrí ilẹ̀ Adúláwọ̀ àti ewéko gbígbẹ tí a ṣe ní ọ̀nà ìbílẹ̀ Yorùbá fún àlàáfíà ọkàn àti ààbò ilé.',
      price: 18500,
      costPrice: 8200,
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
      usageGuideYo:
        'Fi ìwọ̀n ṣíbí kékeré sórí èédú gbóná ní àárọ̀ tàbí ìrọ̀lẹ́ pẹ̀lú àdúrà àlàáfíà.',
      sizeLabel: '150g Jar & Pouch',
      stockCount: 28,
      lowStockThreshold: 5,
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
      nameYo: 'Ọṣẹ Dúdú Ogbómọ̀ṣọ́ & Ewé Moringa',
      subtitle: 'Pure Botanical Skin & Aura Cleansing',
      subtitleYo: 'Ọṣẹ Ìwẹ̀nùmọ́ Ara Àti Ẹ̀mí',
      description:
        'Cold-crafted traditional Ose Dudu infused with neem, moringa leaf powder, raw shea butter, and camwood for deep skin renewal and refreshing spiritual cleansing.',
      descriptionYo:
        'Ọṣẹ dúdú ìbílẹ̀ tí a pò mọ́ ewé dọ́gọ́yárò, moringa, òrí gidi, àti osùn fún ìwẹ̀nùmọ́ ara àti ìtura.',
      price: 12000,
      costPrice: 5200,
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
      usageGuideYo:
        'Fọ ara rẹ pẹ̀lú omi gbóná àti kànrìnkàn ìbílẹ̀, jẹ́ kí ó dúró fún ìṣẹ́jú méjì kí o tó sanra.',
      sizeLabel: '400g Twin Pack',
      stockCount: 35,
      lowStockThreshold: 6,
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
      nameYo: 'Òróró Ìtúsílẹ̀ & Àdúrà',
      subtitle: 'Cold-Infused Botanical & Frankincense Drops',
      subtitleYo: 'Òróró Ewéko Àti Frankincense',
      description:
        'Slow-macerated botanical carrier oil blended with pure frankincense tears, dried aromatic petals, and sacred herbs to promote mental calm, prayer focus, and favour.',
      descriptionYo:
        'Òróró àdánidá tí a rẹ̀ pẹ̀lú frankincense àti ewéko mímọ́ fún ìbàlẹ̀ ọkàn, àdúrà, àti ojurere.',
      price: 22000,
      costPrice: 9800,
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
      usageGuideYo:
        'Fi ìkán méjì sí mẹ́ta pa àtẹ́lẹwọ́ tàbí iwájú orí rẹ ṣáájú àdúrà àárọ̀.',
      sizeLabel: '50ml Amber Dropper',
      stockCount: 19,
      lowStockThreshold: 5,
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
      nameYo: 'Àgbo Jẹ̀díjẹ̀dí & Ìfọ̀nú',
      subtitle: 'Concentrated Root & Bark Infusion',
      subtitleYo: 'Àgbo Gbòǹgbò Kíkoro Gidi',
      description:
        'Traditional bitter root decoction formulated for gut comfort, occasional indigestion, piles (jedi jedi), and natural internal cleansing without synthetic preservatives.',
      descriptionYo:
        'Àgbo gbòǹgbò ìbílẹ̀ tí ó múnádóko fún ìtura ikùn, jẹ̀díjẹ̀dí, àti ìfọ̀nú àdánidá láì sí àdàlù.',
      price: 14500,
      costPrice: 6400,
      category: 'Herbal Tonics & Roots',
      imageUrl: '/src/assets/images/product_hypertesb_elixir_1797360491527.jpg',
      indications: [
        'Jedi Jedi Relief',
        'Digestive Comfort',
        'Internal Bitters Detox',
      ],
      usageGuide:
        'Take 1 shot glass (30ml) diluted with warm water once daily after dinner.',
      usageGuideYo:
        'Mu ìwọ̀n 30ml pẹ̀lú omi gbóná lẹ́ẹ̀kan lójúmọ́ lẹ́yìn oúnjẹ alẹ́.',
      sizeLabel: '500ml Bottle',
      stockCount: 31,
      lowStockThreshold: 6,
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
      nameYo: 'Ètò Ìwẹ̀nùmọ́ Ilé & Ṣọ́ọ̀bù',
      subtitle: 'Complete Space Purification Kit',
      subtitleYo: 'Àkójọ Tùràrí Àti Omi Ìwẹ̀nùmọ́',
      description:
        'Combines aromatic protective resin, dried botanical leaves, and cleansing wash concentrate for clearing stagnant energy in homes, offices, and shops.',
      descriptionYo:
        'Àkójọpọ̀ tùràrí ààbò, ewé gbígbẹ, àti omi ìwẹ̀nùmọ́ fún títún ilé, ọ́fíìsì, tàbí ṣọ́ọ̀bù ṣe.',
      price: 28000,
      costPrice: 13000,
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
      stockCount: 4,
      lowStockThreshold: 5,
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
      waybillNumber: 'GIGL-OGB-99412',
      courierName: 'GIG Logistics Express',
      estimatedDeliveryEta: '24 hours',
      statusHistory: [
        { status: 'Pending', timestamp: dayAgo(2), note: 'Order logged from storefront.' },
        { status: 'Confirmed', timestamp: dayAgo(2), note: 'Payment verified & bottle sealed.' },
        { status: 'Dispatched', timestamp: dayAgo(1), note: 'Handed to GIG Logistics Express (GIGL-OGB-99412).' },
      ],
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
      estimatedDeliveryEta: '2–5 business days',
      statusHistory: [
        { status: 'Pending', timestamp: dayAgo(1), note: 'Order placed via Android app.' },
        { status: 'Confirmed', timestamp: dayAgo(0), note: 'Bank transfer verified; scheduled for Abuja dispatch.' },
      ],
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
      waybillNumber: 'SW-IBD-4102',
      courierName: 'Ogbomoso-Ibadan Express Rider',
      estimatedDeliveryEta: '1–2 business days',
      statusHistory: [
        { status: 'Pending', timestamp: dayAgo(4) },
        { status: 'Confirmed', timestamp: dayAgo(4) },
        { status: 'Dispatched', timestamp: dayAgo(3) },
        { status: 'Delivered', timestamp: dayAgo(3), note: 'Signed by recipient at Ring Road.' },
      ],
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
      courierName: 'DHL Domestic Express',
      statusHistory: [
        { status: 'Pending', timestamp: dayAgo(5) },
        { status: 'Confirmed', timestamp: dayAgo(5) },
        { status: 'Dispatched', timestamp: dayAgo(4) },
        { status: 'Delivered', timestamp: dayAgo(4) },
      ],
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
      statusHistory: [
        { status: 'Pending', timestamp: dayAgo(6) },
        { status: 'Confirmed', timestamp: dayAgo(6) },
        { status: 'Dispatched', timestamp: dayAgo(5) },
        { status: 'Delivered', timestamp: dayAgo(5) },
      ],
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

  const inventoryLogs: InventoryLog[] = [
    {
      id: 'inv-seed-1',
      productId: 'prod-hypertesb',
      productName: 'HypertesB',
      delta: 20,
      previousStock: 24,
      newStock: 44,
      reason: 'restock',
      note: 'Fresh Masifa herbal apothecary bottling batch',
      createdAt: dayAgo(3),
    },
    {
      id: 'inv-seed-2',
      productId: 'prod-hypertesb',
      productName: 'HypertesB',
      delta: -2,
      previousStock: 44,
      newStock: 42,
      reason: 'order_confirmed',
      note: 'Order ST-482910 confirmed',
      createdAt: dayAgo(2),
    },
  ];

  const analyticsEvents: AnalyticsEvent[] = [];
  for (let d = 6; d >= 0; d--) {
    const viewsCount = 14 + (6 - d) * 4;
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
    categories,
    products,
    deliveryZones,
    orders,
    consultations,
    faqs,
    gallery,
    reviews,
    inventoryLogs,
    pushSubscriptions: [],
    analyticsEvents,
    settings,
    adminCredential: null,
    aiProviders: [],
    appUpdates: {
      githubRepo: process.env.GITHUB_REPO?.trim() || 'alexa-like/Supreme-project-',
      autoSyncGithub: true,
      customer: {
        target: 'customer',
        versionCode: 1,
        versionName: '1.0.1',
        apkUrl: '',
        releaseNotes: 'Initial Supreme Talented Customer Android release.',
        mandatory: false,
        publishedAt: now,
        source: 'manual',
      },
      admin: {
        target: 'admin',
        versionCode: 1,
        versionName: '1.0.1',
        apkUrl: '',
        releaseNotes: 'Initial Supreme Admin Operations Android release.',
        mandatory: false,
        publishedAt: now,
        source: 'manual',
      },
      updatedAt: now,
    },
  };
}
