export const FLASH_SALE_ITEMS = [
  { id: '1', discountPercent: 15, bookedSlots: 38, totalSlots: 50 },
  { id: '2', discountPercent: 20, bookedSlots: 42, totalSlots: 50 },
  { id: '5', discountPercent: 10, bookedSlots: 29, totalSlots: 40 },
  { id: '10', discountPercent: 15, bookedSlots: 31, totalSlots: 40 }
];

export const FEATURED_PRODUCT_SPECS = [
  { id: '1', filterTab: 'ao-lop', catLabel: 'Áo lớp' },
  { id: '2', filterTab: 'ao-lop', catLabel: 'Áo lớp' },
  { id: '3', filterTab: 'ao-lop', catLabel: 'Áo lớp' },
  { id: '4', filterTab: 'ao-lop', catLabel: 'Áo lớp' },
  { id: '5', filterTab: 'ao-cong-so', catLabel: 'Công sở' },
  { id: '6', filterTab: 'ao-cong-so', catLabel: 'Công sở' },
  { id: '9', filterTab: 'ao-nhom', catLabel: 'Áo nhóm' },
  { id: '10', filterTab: 'ao-nhom', catLabel: 'Áo nhóm' }
];

const FLASH_SALE_BY_ID = new Map(FLASH_SALE_ITEMS.map((item) => [String(item.id), item]));

/** Canonical base price from product record in products (db.json). */
export function getBaseProductPrice(product) {
  return Math.max(0, Math.round(Number(product?.price) || 0));
}

/** Consistent nearest-thousand VND Flash Sale price calculation. */
export function calculateFlashSalePrice(basePrice, discountPercent) {
  const numericBase = Math.max(0, Math.round(Number(basePrice) || 0));
  const numericDiscount = Math.max(0, Math.min(99, Number(discountPercent) || 0));
  if (!numericBase || !numericDiscount) return numericBase;
  return Math.round((numericBase * (100 - numericDiscount)) / 100 / 1000) * 1000;
}

/**
 * Resolve canonical pricing for any product directly from product.price (db.json)
 * and the shared FLASH_SALE_ITEMS list.
 */
export function getProductPricing(product) {
  const originalPrice = getBaseProductPrice(product);
  if (!product || originalPrice <= 0) {
    return {
      isFlashSale: false,
      discountPercent: 0,
      originalPrice,
      finalPrice: originalPrice
    };
  }

  const config = FLASH_SALE_BY_ID.get(String(product.id));
  const discountPercent = Math.max(0, Number(config?.discountPercent) || 0);
  if (!config || discountPercent <= 0) {
    return {
      isFlashSale: false,
      discountPercent: 0,
      originalPrice,
      finalPrice: originalPrice
    };
  }

  const finalPrice = calculateFlashSalePrice(originalPrice, discountPercent);
  const isFlashSale = finalPrice < originalPrice;

  return {
    isFlashSale,
    discountPercent: isFlashSale ? discountPercent : 0,
    originalPrice,
    finalPrice: isFlashSale ? finalPrice : originalPrice
  };
}

/** Build a Flash Sale display item bound directly to canonical product.price. */
export function buildFlashSaleItem(product, configOverride) {
  const config = configOverride || FLASH_SALE_BY_ID.get(String(product?.id));
  const originalPrice = getBaseProductPrice(product);
  const pricing = getProductPricing(product);
  const discountPercent = configOverride
    ? Math.max(0, Number(configOverride.discountPercent) || 0)
    : pricing.discountPercent;
  const salePrice = configOverride
    ? calculateFlashSalePrice(originalPrice, discountPercent)
    : pricing.finalPrice;
  const bookedSlots = Math.max(0, Number(config?.bookedSlots) || 0);
  const totalSlots = Math.max(1, Number(config?.totalSlots) || 1);

  return {
    ...product,
    price: originalPrice,
    originalPrice,
    salePrice,
    finalPrice: salePrice,
    discountPercent,
    isFlashSale: salePrice < originalPrice && discountPercent > 0,
    bookedSlots,
    totalSlots,
    progressPercent: Math.min(100, Math.round((bookedSlots / totalSlots) * 100))
  };
}

/**
 * Prepare consistent ProductDetailModal payload from any page/card so Modal
 * and Cart receive the exact same finalPrice and Flash Sale context.
 */
export function buildModalProductWithPricing(product) {
  const pricing = getProductPricing(product);

  if (pricing.isFlashSale) {
    return {
      ...product,
      price: pricing.finalPrice,
      salePrice: pricing.finalPrice,
      finalPrice: pricing.finalPrice,
      originalPrice: pricing.originalPrice,
      discountPercent: pricing.discountPercent,
      isFlashSale: true
    };
  }

  const cleanProduct = {
    ...product,
    price: pricing.originalPrice,
    discountPercent: 0,
    isFlashSale: false
  };
  delete cleanProduct.salePrice;
  delete cleanProduct.finalPrice;
  delete cleanProduct.originalPrice;
  return cleanProduct;
}

/** Sync cart item prices cleanly with canonical db.json product.price & shared Flash Sale config. */
export function reconcileCartItemsWithCatalog(cartList, catalogProducts) {
  if (!Array.isArray(cartList) || !Array.isArray(catalogProducts) || catalogProducts.length === 0) {
    return Array.isArray(cartList) ? cartList : [];
  }

  const catalogById = new Map(catalogProducts.map((p) => [String(p.id), p]));

  return cartList.map((item) => {
    if (!item || typeof item !== 'object') return item;
    const canonicalProduct = catalogById.get(String(item.id));
    if (!canonicalProduct) {
      return {
        ...item,
        price: Math.max(0, Math.round(Number(item.price) || 0))
      };
    }

    const pricing = getProductPricing(canonicalProduct);

    if (pricing.isFlashSale) {
      return {
        ...item,
        price: pricing.finalPrice,
        salePrice: pricing.finalPrice,
        originalPrice: pricing.originalPrice,
        discountPercent: pricing.discountPercent,
        isFlashSale: true
      };
    }

    const regularItem = {
      ...item,
      price: pricing.originalPrice
    };
    delete regularItem.isFlashSale;
    delete regularItem.originalPrice;
    delete regularItem.salePrice;
    delete regularItem.discountPercent;
    return regularItem;
  });
}

/**
 * Synchronize unit price and Flash Sale context across all cart items sharing
 * the same product.id so rows of different sizes never show divergent prices.
 */
export function syncCartPricingByProductId(cartList) {
  if (!Array.isArray(cartList) || cartList.length === 0) {
    return [];
  }

  const bestFlashById = new Map();

  for (const item of cartList) {
    if (!item || typeof item !== 'object') continue;
    const key = String(item.id);
    const unitPrice = Math.max(0, Math.round(Number(item.price) || 0));
    const origPrice = Math.max(0, Math.round(Number(item.originalPrice) || 0));
    const isValidFlash = Boolean(item.isFlashSale) && origPrice > unitPrice && unitPrice > 0;

    if (isValidFlash) {
      const existingBest = bestFlashById.get(key);
      if (!existingBest || unitPrice < existingBest.price) {
        bestFlashById.set(key, {
          price: unitPrice,
          salePrice: Math.max(0, Math.round(Number(item.salePrice ?? unitPrice) || unitPrice)),
          originalPrice: origPrice,
          discountPercent:
            Math.max(0, Number(item.discountPercent) || 0) ||
            Math.round((1 - unitPrice / origPrice) * 100),
          isFlashSale: true
        });
      }
    }
  }

  return cartList.map((item) => {
    if (!item || typeof item !== 'object') return item;
    const key = String(item.id);
    const flashSource = bestFlashById.get(key);

    if (flashSource) {
      return {
        ...item,
        price: flashSource.price,
        salePrice: flashSource.salePrice,
        originalPrice: flashSource.originalPrice,
        discountPercent: flashSource.discountPercent,
        isFlashSale: true
      };
    }

    const cleanItem = {
      ...item,
      price: Math.max(0, Math.round(Number(item.price) || 0))
    };
    delete cleanItem.isFlashSale;
    delete cleanItem.salePrice;
    delete cleanItem.originalPrice;
    delete cleanItem.discountPercent;
    return cleanItem;
  });
}
