import { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import {
  FiX,
  FiCheck,
  FiShield,
  FiTruck,
  FiLayers,
  FiAlertCircle,
  FiInfo,
  FiPackage,
  FiLock
} from 'react-icons/fi';
import {
  getReviewsByProductId,
  getProductRatingSummary,
  addProductReview,
  getLoggedInReviewerName,
  getCurrentLoggedInUser,
  hasUserPurchasedProduct,
  hasUserReviewedProduct
} from '../utils/reviews';
import { getProductPricing, getProductStock, syncCartPricingByProductId } from '../utils/flashSale';
import { showToast } from '../utils/toast';
import './ProductDetailModal.css';

const ADMIN_ORDER_BLOCK_MSG =
  'Tài khoản Quản trị viên không thể đặt hàng. Vui lòng sử dụng tài khoản khách hàng.';
const ADMIN_REVIEW_LOCK_MSG =
  'Tài khoản Quản trị viên không sử dụng tính năng đánh giá của khách hàng.';

const RATING_LABELS = {
  1: 'Chưa hài lòng',
  2: 'Cần cải thiện',
  3: 'Bình thường',
  4: 'Hài lòng',
  5: 'Rất hài lòng'
};

const SIZE_GUIDE_DATA = [
  { size: 'S', height: '1m50 – 1m60', weight: '42 – 50 kg' },
  { size: 'M', height: '1m60 – 1m67', weight: '50 – 58 kg' },
  { size: 'L', height: '1m67 – 1m73', weight: '58 – 66 kg' },
  { size: 'XL', height: '1m73 – 1m78', weight: '66 – 75 kg' },
  { size: '2XL', height: '1m78 – 1m85', weight: '75 – 85 kg' },
  { size: 'Oversize', height: 'Form rộng tay lỡ', weight: '45 – 80 kg' }
];

function ProductDetailModal({ product, onClose }) {
  const [selectedSize, setSelectedSize] = useState('');
  const [detailQty, setDetailQty] = useState(1);
  const [liveStock, setLiveStock] = useState(0);
  const [formNotice, setFormNotice] = useState('');
  const [reviews, setReviews] = useState([]);
  const [ratingSummary, setRatingSummary] = useState({ average: 5, count: 0, displayAvg: '5.0' });
  const [reviewEligibility, setReviewEligibility] = useState({
    status: 'CHECKING',
    message: ''
  });
  const [reviewRating, setReviewRating] = useState(5);
  const [hoverRating, setHoverRating] = useState(0);
  const [reviewerName, setReviewerName] = useState('');
  const [reviewSize, setReviewSize] = useState('');
  const [reviewComment, setReviewComment] = useState('');
  const [reviewError, setReviewError] = useState('');
  const reviewsSectionRef = useRef(null);

  useEffect(() => {
    if (!product) return undefined;

    let cancelled = false;
    setSelectedSize('');
    setDetailQty(1);
    setLiveStock(getProductStock(product));
    setFormNotice('');
    setReviews(getReviewsByProductId(product.id));
    setRatingSummary(getProductRatingSummary(product.id));
    setReviewRating(5);
    setHoverRating(0);
    setReviewerName(getLoggedInReviewerName());
    setReviewSize('');
    setReviewComment('');
    setReviewError('');

    const syncLiveStock = async () => {
      try {
        const res = await fetch(
          `http://localhost:3000/products/${encodeURIComponent(product.id)}`
        );
        if (!res.ok) return;
        const freshProd = await res.json();
        if (!cancelled && freshProd && freshProd.id !== undefined) {
          setLiveStock(getProductStock(freshProd));
        }
      } catch {
      }
    };

    const evaluateReviewEligibility = async () => {
      const currentUser = getCurrentLoggedInUser();
      if (!currentUser) {
        if (!cancelled) {
          setReviewEligibility({
            status: 'NOT_LOGGED_IN',
            message: 'Vui lòng đăng nhập tài khoản đã mua sản phẩm để gửi đánh giá.'
          });
        }
        return;
      }

      if (currentUser.role === 'admin') {
        if (!cancelled) {
          setReviewEligibility({
            status: 'ADMIN_LOCKED',
            message: ADMIN_REVIEW_LOCK_MSG
          });
        }
        return;
      }

      if (!cancelled) {
        setReviewEligibility({ status: 'CHECKING', message: '' });
      }

      let ordersList = [];
      try {
        const res = await fetch('http://localhost:3000/orders');
        if (!res.ok) throw new Error('HTTP ' + res.status);
        const data = await res.json();
        ordersList = Array.isArray(data) ? data : data?.orders || [];
      } catch {
        try {
          const cached = JSON.parse(localStorage.getItem('orders') || '[]');
          ordersList = Array.isArray(cached) ? cached : [];
        } catch {
          ordersList = [];
        }
      }

      if (cancelled) return;

      const purchased = hasUserPurchasedProduct(ordersList, currentUser, product.id);
      if (!purchased) {
        setReviewEligibility({
          status: 'NOT_PURCHASED',
          message: 'Chỉ khách hàng đã mua sản phẩm này mới có thể gửi đánh giá.'
        });
        return;
      }

      const alreadyReviewed = hasUserReviewedProduct(product.id, currentUser);
      if (alreadyReviewed) {
        setReviewEligibility({
          status: 'ALREADY_REVIEWED',
          message: 'Bạn đã đánh giá sản phẩm này rồi (mỗi tài khoản chỉ được đánh giá 1 lần).'
        });
        return;
      }

      setReviewEligibility({ status: 'ELIGIBLE', message: '' });
    };

    syncLiveStock();
    evaluateReviewEligibility();

    const handleProductsUpdated = (event) => {
      const updatedStocks = event?.detail?.updatedStocks;
      const key = String(product.id);
      if (
        updatedStocks &&
        Object.prototype.hasOwnProperty.call(updatedStocks, key) &&
        !cancelled
      ) {
        setLiveStock(Math.max(0, Math.floor(Number(updatedStocks[key]) || 0)));
      } else {
        syncLiveStock();
      }
    };

    const handleEligibilityRefresh = () => {
      setReviews(getReviewsByProductId(product.id));
      setRatingSummary(getProductRatingSummary(product.id));
      setReviewerName(getLoggedInReviewerName());
      evaluateReviewEligibility();
    };

    window.addEventListener('productsUpdated', handleProductsUpdated);
    window.addEventListener('ordersUpdated', handleEligibilityRefresh);
    window.addEventListener('reviewsUpdated', handleEligibilityRefresh);
    window.addEventListener('storage', handleEligibilityRefresh);

    return () => {
      cancelled = true;
      window.removeEventListener('productsUpdated', handleProductsUpdated);
      window.removeEventListener('ordersUpdated', handleEligibilityRefresh);
      window.removeEventListener('reviewsUpdated', handleEligibilityRefresh);
      window.removeEventListener('storage', handleEligibilityRefresh);
    };
  }, [product]);

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && product) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [product, onClose]);

  if (!product) return null;

  const canonicalPricing = getProductPricing(
    product.originalPrice != null ? { ...product, price: product.originalPrice } : product
  );
  const isFlashContext = Boolean(product.isFlashSale) || canonicalPricing.isFlashSale;
  const originalBasePrice = canonicalPricing.originalPrice;
  const activeUnitPrice = isFlashContext
    ? canonicalPricing.isFlashSale
      ? canonicalPricing.finalPrice
      : Math.max(0, Math.round(Number(product.salePrice ?? product.price) || originalBasePrice))
    : canonicalPricing.originalPrice;
  const showFlashDiscount = isFlashContext && originalBasePrice > activeUnitPrice;
  const effectiveDiscountPercent = showFlashDiscount
    ? canonicalPricing.isFlashSale
      ? canonicalPricing.discountPercent
      : Math.max(
          0,
          Number(product.discountPercent) ||
            Math.round((1 - activeUnitPrice / originalBasePrice) * 100)
        )
    : 0;

  const isOutOfStock = liveStock <= 0;
  const hasSizes = Array.isArray(product.sizes) && product.sizes.length > 0;
  const numericQty = Number(detailQty) || 0;

  const handleSelectSize = (size) => {
    setSelectedSize(size);
    if (!reviewSize) {
      setReviewSize(size);
    }
    if (formNotice) setFormNotice('');
  };

  const handleSubmitReview = (e) => {
    e.preventDefault();
    const currentUser = getCurrentLoggedInUser();
    if (!currentUser) {
      setReviewEligibility({
        status: 'NOT_LOGGED_IN',
        message: 'Vui lòng đăng nhập tài khoản đã mua sản phẩm để gửi đánh giá.'
      });
      return;
    }
    if (currentUser.role === 'admin') {
      setReviewEligibility({
        status: 'ADMIN_LOCKED',
        message: ADMIN_REVIEW_LOCK_MSG
      });
      showToast(ADMIN_REVIEW_LOCK_MSG, 'warning');
      return;
    }
    if (reviewEligibility.status !== 'ELIGIBLE') {
      return;
    }
    if (hasUserReviewedProduct(product.id, currentUser)) {
      setReviewEligibility({
        status: 'ALREADY_REVIEWED',
        message: 'Bạn đã đánh giá sản phẩm này rồi (mỗi tài khoản chỉ được đánh giá 1 lần).'
      });
      return;
    }

    const cleanName = reviewerName.trim();
    const cleanComment = reviewComment.trim();

    if (!cleanName) {
      setReviewError('Vui lòng nhập tên người đánh giá.');
      return;
    }
    if (!cleanComment) {
      setReviewError('Vui lòng viết nhận xét ngắn gọn về sản phẩm.');
      return;
    }

    const updated = addProductReview(product.id, {
      reviewerName: cleanName,
      rating: reviewRating,
      size: reviewSize || selectedSize || '',
      comment: cleanComment,
      userId: currentUser.id,
      userEmail: currentUser.email,
      userPhone: currentUser.phone
    });

    setReviews(updated);
    setRatingSummary(getProductRatingSummary(product.id));
    setReviewComment('');
    setReviewRating(5);
    setHoverRating(0);
    setReviewError('');
    setReviewEligibility({
      status: 'ALREADY_REVIEWED',
      message: 'Bạn đã đánh giá sản phẩm này rồi (mỗi tài khoản chỉ được đánh giá 1 lần).'
    });
    showToast('Cảm ơn bạn đã gửi đánh giá sản phẩm!', 'success');
  };

  const normalizeSizeToken = (val) => String(val || '').trim().toUpperCase();

  const findMatchingProductSize = (guideSize) => {
    if (!hasSizes) return undefined;
    const targetToken = normalizeSizeToken(guideSize);
    return (
      product.sizes.find((s) => normalizeSizeToken(s) === targetToken) ||
      product.sizes.find((s) => normalizeSizeToken(s).startsWith(`${targetToken} `))
    );
  };

  const visibleSizeGuideRows = hasSizes
    ? SIZE_GUIDE_DATA.filter((row) => Boolean(findMatchingProductSize(row.size)))
    : [];

  const handleGuideRowClick = (guideSize) => {
    const match = findMatchingProductSize(guideSize);
    if (match) {
      handleSelectSize(match);
    }
  };

  const isGuideRowActive = (guideSize) => {
    if (!selectedSize) return false;
    const selectedToken = normalizeSizeToken(selectedSize);
    const guideToken = normalizeSizeToken(guideSize);
    return (
      selectedToken === guideToken ||
      selectedToken.startsWith(`${guideToken} `)
    );
  };

  const handleAdd = () => {
    const currentUser = getCurrentLoggedInUser();
    if (currentUser?.role === 'admin') {
      setFormNotice(ADMIN_ORDER_BLOCK_MSG);
      showToast(ADMIN_ORDER_BLOCK_MSG, 'warning');
      return;
    }

    if (isOutOfStock) {
      const msg = `Sản phẩm "${product.name}" hiện đã hết hàng.`;
      setFormNotice(msg);
      showToast(msg, 'error');
      return;
    }

    if (hasSizes && !selectedSize) {
      setFormNotice('Vui lòng chọn kích cỡ (Size / Quy cách) trước khi thêm vào giỏ hàng.');
      return;
    }

    const parsedQty = Number(detailQty);
    if (detailQty === '' || Number.isNaN(parsedQty) || parsedQty < 1) {
      setFormNotice('Số lượng đặt may tối thiểu phải từ 1 sản phẩm trở lên.');
      return;
    }

    const finalSize = selectedSize || 'Tiêu chuẩn';

    try {
      const cart = JSON.parse(localStorage.getItem('cart')) || [];
      const existingTotalForProduct = cart
        .filter((item) => String(item.id) === String(product.id))
        .reduce((sum, item) => sum + (Number(item.quantity) || 0), 0);

      if (existingTotalForProduct + parsedQty > liveStock) {
        const remaining = Math.max(0, liveStock - existingTotalForProduct);
        const limitMsg =
          remaining <= 0
            ? `Bạn đã thêm tối đa ${liveStock} sản phẩm "${product.name}" trong giỏ hàng (gộp tất cả size).`
            : `Tồn kho chỉ còn ${liveStock} sản phẩm (trong giỏ đã có ${existingTotalForProduct}). Bạn chỉ có thể thêm tối đa ${remaining} sản phẩm nữa.`;
        setFormNotice(limitMsg);
        showToast(limitMsg, 'warning');
        return;
      }

      const existingIndex = cart.findIndex(
        (item) =>
          String(item.id) === String(product.id) &&
          (item.size || 'Tiêu chuẩn') === finalSize
      );

      const baseCartFields = {
        id: product.id,
        name: product.name,
        category: product.category,
        image: product.image,
        material: product.material,
        printTech: product.printTech,
        minOrder: product.minOrder,
        sizes: product.sizes,
        stock: liveStock,
        price: activeUnitPrice,
        size: finalSize
      };

      const flashFields = showFlashDiscount
        ? {
            isFlashSale: true,
            salePrice: activeUnitPrice,
            originalPrice: originalBasePrice,
            discountPercent: effectiveDiscountPercent
          }
        : {};

      if (existingIndex !== -1) {
        const existingItem = cart[existingIndex];
        const nextQty = (Number(existingItem.quantity) || 0) + parsedQty;

        if (showFlashDiscount) {
          cart[existingIndex] = {
            ...existingItem,
            ...baseCartFields,
            ...flashFields,
            quantity: nextQty
          };
        } else if (!existingItem.isFlashSale) {
          cart[existingIndex] = {
            ...existingItem,
            ...baseCartFields,
            quantity: nextQty
          };
          delete cart[existingIndex].isFlashSale;
          delete cart[existingIndex].originalPrice;
          delete cart[existingIndex].salePrice;
          delete cart[existingIndex].discountPercent;
        } else {
          cart[existingIndex].quantity = nextQty;
          cart[existingIndex].size = finalSize;
        }
      } else {
        cart.push({
          ...baseCartFields,
          ...flashFields,
          quantity: parsedQty
        });
      }

      const syncedCart = syncCartPricingByProductId(cart);
      localStorage.setItem('cart', JSON.stringify(syncedCart));
      window.dispatchEvent(new Event('cartUpdated'));
      showToast(
        `Đã thêm ${parsedQty} × "${product.name}" (Size: ${finalSize}) vào giỏ hàng!`,
        'success'
      );
      onClose();
    } catch {
      setFormNotice('Không thể lưu vào giỏ hàng trình duyệt. Vui lòng thử lại.');
      showToast('Có lỗi khi cập nhật giỏ hàng.', 'error');
    }
  };

  const modalContent = (
    <div
      className="detail-modal-overlay"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={`Chi tiết ${product.name}`}
    >
      <div className="detail-modal-box" onClick={(e) => e.stopPropagation()}>
        <button
          type="button"
          className="detail-close-btn"
          onClick={onClose}
          aria-label="Đóng chi tiết sản phẩm"
        >
          <FiX size={22} />
        </button>

        <div className="detail-grid">
          <div className="detail-img-col">
            <img
              src={product.image}
              alt={product.name}
              className="detail-main-img"
            />
          </div>

          <div className="detail-info-col">
            <div className="detail-badge-row">
              <span className="detail-badge">{product.category || 'Đồng phục'}</span>
              <button
                type="button"
                className="detail-rating-pill"
                onClick={() =>
                  reviewsSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                }
              >
                <span className="rating-star-sym">★</span>
                <strong>{ratingSummary.displayAvg}</strong>
                <span>({ratingSummary.count} đánh giá)</span>
              </button>
            </div>
            <h2 className="detail-title">{product.name}</h2>
            <div className="detail-price-box">
              <span className="detail-price">
                {activeUnitPrice.toLocaleString('vi-VN')} đ
              </span>
              {showFlashDiscount && (
                <>
                  <span className="detail-original-price">
                    {originalBasePrice.toLocaleString('vi-VN')} đ
                  </span>
                  {effectiveDiscountPercent > 0 && (
                    <span className="detail-sale-badge">
                      -{effectiveDiscountPercent}% Flash Sale
                    </span>
                  )}
                </>
              )}
              <span className="detail-unit">/ sản phẩm (Giá sỉ tận xưởng)</span>
            </div>

            <div className="detail-stock-row">
              {isOutOfStock ? (
                <span className="detail-stock-pill out-of-stock">
                  <FiAlertCircle size={13} />
                  <span>Hết hàng</span>
                </span>
              ) : (
                <span className="detail-stock-pill in-stock">
                  <FiPackage size={13} />
                  <span>Còn {liveStock} sản phẩm</span>
                </span>
              )}
            </div>

            <div className="detail-specs">
              <div className="spec-row">
                <FiLayers className="spec-icon" />
                <span>
                  <strong>Chất liệu:</strong> {product.material}
                </span>
              </div>
              <div className="spec-row">
                <FiShield className="spec-icon" />
                <span>
                  <strong>Công nghệ in/thêu:</strong> {product.printTech}
                </span>
              </div>
              <div className="spec-row">
                <FiTruck className="spec-icon" />
                <span>
                  <strong>Quy cách đặt hàng:</strong> {product.minOrder}
                </span>
              </div>
            </div>

            {hasSizes && (
              <div className="detail-option-group">
                <label className="detail-label">
                  CHỌN SIZE / QUY CÁCH:{' '}
                  <strong
                    className={`detail-selected-size ${
                      selectedSize ? 'chosen' : 'missing'
                    }`}
                  >
                    {selectedSize || 'Chưa chọn'}
                  </strong>
                </label>
                <div className="size-list">
                  {product.sizes.map((size) => (
                    <button
                      type="button"
                      key={size}
                      className={`size-btn ${selectedSize === size ? 'active' : ''}`}
                      onClick={() => handleSelectSize(size)}
                    >
                      {size}
                    </button>
                  ))}
                </div>

                {visibleSizeGuideRows.length > 0 && (
                  <div className="size-guide-card">
                    <div className="size-guide-header">
                      <FiInfo size={13} />
                      <span>Bảng quy đổi tham khảo (Chiều cao – Cân nặng)</span>
                    </div>
                    <div className="size-guide-grid">
                      {visibleSizeGuideRows.map((row) => {
                        const active = isGuideRowActive(row.size);
                        return (
                          <div
                            key={row.size}
                            role="button"
                            tabIndex={0}
                            className={`size-guide-row ${active ? 'active' : ''}`}
                            onClick={() => handleGuideRowClick(row.size)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                handleGuideRowClick(row.size);
                              }
                            }}
                          >
                            <strong className="sg-size">{row.size}</strong>
                            <span className="sg-metric">{row.height}</span>
                            <span className="sg-weight">{row.weight}</span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}

            {formNotice && (
              <div className="detail-inline-error" role="alert">
                <FiAlertCircle size={16} />
                <span>{formNotice}</span>
              </div>
            )}

            <div className="detail-actions">
              <div className={`detail-qty-box ${isOutOfStock ? 'disabled' : ''}`}>
                <button
                  type="button"
                  aria-label="Giảm số lượng"
                  disabled={isOutOfStock}
                  onClick={() => {
                    const next = Math.max(0, (Number(detailQty) || 0) - 1);
                    setDetailQty(next);
                    if (next >= 1 && formNotice && selectedSize) setFormNotice('');
                  }}
                >
                  -
                </button>
                <input
                  type="number"
                  min="0"
                  max={isOutOfStock ? 0 : liveStock}
                  disabled={isOutOfStock}
                  aria-label="Số lượng"
                  className="detail-qty-input"
                  value={isOutOfStock ? 0 : detailQty}
                  onChange={(e) => {
                    const val = e.target.value;
                    if (val === '') {
                      setDetailQty('');
                      return;
                    }
                    const parsed = parseInt(val, 10);
                    setDetailQty(Number.isNaN(parsed) ? 0 : Math.max(0, parsed));
                    if (parsed >= 1 && (!hasSizes || selectedSize)) {
                      setFormNotice('');
                    }
                  }}
                />
                <button
                  type="button"
                  aria-label="Tăng số lượng"
                  disabled={isOutOfStock}
                  onClick={() => {
                    const current = Number(detailQty) || 0;
                    if (current >= liveStock) {
                      showToast(
                        `Số lượng đặt không thể vượt quá tồn kho (${liveStock} sản phẩm).`,
                        'warning'
                      );
                      return;
                    }
                    const next = current + 1;
                    setDetailQty(next);
                    if (next >= 1 && (!hasSizes || selectedSize)) {
                      setFormNotice('');
                    }
                  }}
                >
                  +
                </button>
              </div>

              <button
                type="button"
                className="detail-add-btn"
                disabled={isOutOfStock}
                onClick={handleAdd}
              >
                {isOutOfStock
                  ? 'HẾT HÀNG'
                  : `THÊM VÀO GIỎ (${(
                      activeUnitPrice * Math.max(0, numericQty)
                    ).toLocaleString('vi-VN')} đ)`}
              </button>
            </div>

            <div className="detail-guarantees">
              <span>
                <FiCheck color="#590907" /> Miễn phí thiết kế mẫu 3D
              </span>
              <span>
                <FiCheck color="#590907" /> Bảo hành in thêu 12 tháng
              </span>
            </div>
          </div>
        </div>

        <div className="detail-reviews-section" ref={reviewsSectionRef}>
          <div className="reviews-section-head">
            <div>
              <h3 className="reviews-section-title">ĐÁNH GIÁ TỪ KHÁCH HÀNG</h3>
              <p className="reviews-section-sub">
                Cảm nhận thực tế từ các lớp học, nhóm và doanh nghiệp đã đặt may
              </p>
            </div>

            <div className="reviews-overview-box">
              <strong className="overview-score">{ratingSummary.displayAvg}/5</strong>
              <div className="overview-meta">
                <div className="overview-stars" aria-label={`${ratingSummary.displayAvg} trên 5 sao`}>
                  {[1, 2, 3, 4, 5].map((star) => (
                    <span
                      key={star}
                      className={star <= Math.round(ratingSummary.average) ? 'star-filled' : 'star-empty'}
                    >
                      ★
                    </span>
                  ))}
                </div>
                <span className="overview-count">{ratingSummary.count} lượt đánh giá</span>
              </div>
            </div>
          </div>

          <div className="reviews-body-grid">
            <div className="reviews-list-col">
              {reviews.length === 0 ? (
                <div className="reviews-empty-note">
                  Chưa có đánh giá nào cho mẫu này. Hãy gửi nhận xét đầu tiên bên cạnh nhé!
                </div>
              ) : (
                <div className="reviews-list">
                  {reviews.map((rev) => (
                    <div key={rev.id} className="review-item-card">
                      <div className="review-item-top">
                        <div className="review-author-group">
                          <strong className="review-author-name">{rev.reviewerName}</strong>
                          <span className="review-item-stars" aria-label={`${rev.rating} sao`}>
                            {[1, 2, 3, 4, 5].map((star) => (
                              <span
                                key={star}
                                className={star <= Number(rev.rating) ? 'star-filled' : 'star-empty'}
                              >
                                ★
                              </span>
                            ))}
                          </span>
                          {rev.size && <span className="review-size-pill">Size: {rev.size}</span>}
                        </div>
                        <span className="review-date">{rev.createdDate}</span>
                      </div>
                      <p className="review-comment-text">{rev.comment}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {reviewEligibility.status === 'ELIGIBLE' ? (
              <form className="review-form-card" onSubmit={handleSubmitReview} noValidate>
                <h4 className="review-form-title">Gửi đánh giá của bạn</h4>

                <div className="review-star-picker-row">
                  <span className="review-field-label">Chọn số sao:</span>
                  <div className="review-star-picker" role="radiogroup" aria-label="Chọn số sao">
                    {[1, 2, 3, 4, 5].map((star) => {
                      const active = star <= (hoverRating || reviewRating);
                      return (
                        <button
                          key={star}
                          type="button"
                          className={`star-pick-btn ${active ? 'active' : ''}`}
                          onMouseEnter={() => setHoverRating(star)}
                          onMouseLeave={() => setHoverRating(0)}
                          onClick={() => {
                            setReviewRating(star);
                            if (reviewError) setReviewError('');
                          }}
                          aria-label={`${star} sao`}
                        >
                          ★
                        </button>
                      );
                    })}
                    <span className="star-pick-label">
                      {RATING_LABELS[hoverRating || reviewRating]}
                    </span>
                  </div>
                </div>

                <div className="review-form-row-2">
                  <div className="review-input-group">
                    <label htmlFor="reviewer-name-input">Tên của bạn *</label>
                    <input
                      id="reviewer-name-input"
                      type="text"
                      placeholder="VD: Minh Anh / Lớp 12A1"
                      value={reviewerName}
                      onChange={(e) => {
                        setReviewerName(e.target.value);
                        if (reviewError) setReviewError('');
                      }}
                    />
                  </div>

                  {hasSizes && (
                    <div className="review-input-group">
                      <label htmlFor="review-size-select">Size đã đặt (nếu có)</label>
                      <select
                        id="review-size-select"
                        value={reviewSize}
                        onChange={(e) => setReviewSize(e.target.value)}
                      >
                        <option value="">Không ghi size</option>
                        {product.sizes.map((sz) => (
                          <option key={sz} value={sz}>
                            {sz}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>

                <div className="review-input-group">
                  <label htmlFor="review-comment-input">Nhận xét chi tiết *</label>
                  <textarea
                    id="review-comment-input"
                    rows="2"
                    placeholder="Chất liệu vải, độ đứng form, hình in thêu thế nào..."
                    value={reviewComment}
                    onChange={(e) => {
                      setReviewComment(e.target.value);
                      if (reviewError) setReviewError('');
                    }}
                  />
                </div>

                {reviewError && (
                  <div className="review-form-error" role="alert">
                    <FiAlertCircle size={14} />
                    <span>{reviewError}</span>
                  </div>
                )}

                <button type="submit" className="review-submit-btn">
                  Gửi đánh giá
                </button>
              </form>
            ) : (
              <div className="review-gate-card" role="status">
                <h4 className="review-form-title">Gửi đánh giá của bạn</h4>
                {reviewEligibility.status === 'CHECKING' ? (
                  <p className="review-gate-msg">Đang kiểm tra điều kiện đánh giá...</p>
                ) : (
                  <>
                    <div
                      className={`review-gate-notice ${
                        reviewEligibility.status === 'ALREADY_REVIEWED' ? 'done' : 'locked'
                      }`}
                    >
                      <FiLock size={15} />
                      <span>{reviewEligibility.message}</span>
                    </div>
                    {reviewEligibility.status === 'NOT_LOGGED_IN' && (
                      <Link
                        to="/tai-khoan"
                        onClick={onClose}
                        className="review-gate-login-link"
                      >
                        Đi tới trang Tài khoản / Đăng nhập
                      </Link>
                    )}
                  </>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined'
    ? createPortal(modalContent, document.body)
    : modalContent;
}

export default ProductDetailModal;
