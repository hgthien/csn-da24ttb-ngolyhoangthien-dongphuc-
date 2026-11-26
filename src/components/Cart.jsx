import { useState, useEffect, useCallback, useRef } from 'react';
import { createPortal } from 'react-dom';
import { Link, useNavigate } from 'react-router-dom';
import {
  FiShoppingBag,
  FiTrash2,
  FiArrowRight,
  FiCheckCircle,
  FiX,
  FiAlertCircle,
  FiRefreshCw,
  FiAlertTriangle
} from 'react-icons/fi';
import { defaultProducts } from '../data/productsData';
import { reconcileCartItemsWithCatalog, syncCartPricingByProductId } from '../utils/flashSale';
import { showToast } from '../utils/toast';
import './Cart.css';

const VN_PHONE_REGEX = /^(0[3|5|7|8|9])+([0-9]{8})$/;
const BASE_SIZE_OPTIONS = ['S', 'M', 'L', 'XL', '2XL', '3XL', 'Oversize', 'Tiêu chuẩn'];

function mergeCartItemPair(target, incoming) {
  const combinedQty = (Number(target.quantity) || 0) + (Number(incoming.quantity) || 0);
  const targetFlash = Boolean(target.isFlashSale);
  const incomingFlash = Boolean(incoming.isFlashSale);

  let chosenPricingSource = target;
  if (!targetFlash && incomingFlash) {
    chosenPricingSource = incoming;
  } else if (
    targetFlash &&
    incomingFlash &&
    (Number(incoming.price) || 0) < (Number(target.price) || 0)
  ) {
    chosenPricingSource = incoming;
  }

  const unitPrice = Number(chosenPricingSource.price) || 0;
  const mergedItem = {
    ...target,
    price: unitPrice,
    quantity: Math.max(1, combinedQty)
  };

  if (chosenPricingSource.isFlashSale) {
    mergedItem.isFlashSale = true;
    mergedItem.salePrice = Number(chosenPricingSource.salePrice ?? unitPrice) || unitPrice;
    mergedItem.originalPrice = chosenPricingSource.originalPrice;
    mergedItem.discountPercent = chosenPricingSource.discountPercent;
  } else {
    delete mergedItem.isFlashSale;
    delete mergedItem.salePrice;
    delete mergedItem.originalPrice;
    delete mergedItem.discountPercent;
  }

  return mergedItem;
}

function mergeDuplicateCartItems(list) {
  if (!Array.isArray(list)) return [];
  const merged = [];
  const indexByKey = new Map();

  for (const rawItem of list) {
    if (!rawItem || typeof rawItem !== 'object') continue;
    const normalizedSize = rawItem.size || 'Tiêu chuẩn';
    const qty = Math.max(1, Number(rawItem.quantity) || 1);
    const key = `${String(rawItem.id)}::${normalizedSize}`;

    if (indexByKey.has(key)) {
      const existingIdx = indexByKey.get(key);
      merged[existingIdx] = mergeCartItemPair(merged[existingIdx], {
        ...rawItem,
        size: normalizedSize,
        quantity: qty
      });
    } else {
      indexByKey.set(key, merged.length);
      merged.push({ ...rawItem, size: normalizedSize, quantity: qty });
    }
  }

  return syncCartPricingByProductId(merged);
}

function getLoggedInUserFromStorage() {
  try {
    const raw =
      localStorage.getItem('thien_user') ||
      localStorage.getItem('userProfile') ||
      localStorage.getItem('currentUser');
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;
    if (parsed.isLoggedIn || parsed.phone || parsed.email) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

function Cart() {
  const catalogProductsRef = useRef(defaultProducts);
  const [cartItems, setCartItems] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('cart')) || [];
      return syncCartPricingByProductId(
        reconcileCartItemsWithCatalog(
          mergeDuplicateCartItems(saved),
          catalogProductsRef.current
        )
      );
    } catch {
      return [];
    }
  });
  const [showCheckoutModal, setShowCheckoutModal] = useState(false);
  const [phoneError, setPhoneError] = useState('');
  const [checkoutError, setCheckoutError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const submitLockRef = useRef(false);
  const [serverOffline, setServerOffline] = useState(false);
  const [isCheckingServer, setIsCheckingServer] = useState(false);

  const [customerInfo, setCustomerInfo] = useState(() => {
    const loggedUser = getLoggedInUserFromStorage();
    if (loggedUser) {
      return {
        fullName: loggedUser.fullName || loggedUser.name || '',
        phone: loggedUser.phone || '',
        address: loggedUser.address || '',
        note: '',
        paymentMethod: 'COD (Thanh toán khi nhận hàng)'
      };
    }
    return {
      fullName: '',
      phone: '',
      address: '',
      note: '',
      paymentMethod: 'COD (Thanh toán khi nhận hàng)'
    };
  });

  const navigate = useNavigate();

  const readNormalizedCart = useCallback((catalogList) => {
    try {
      const savedCart = JSON.parse(localStorage.getItem('cart')) || [];
      return syncCartPricingByProductId(
        reconcileCartItemsWithCatalog(
          mergeDuplicateCartItems(savedCart),
          catalogList || catalogProductsRef.current
        )
      );
    } catch {
      return [];
    }
  }, []);

  const checkCartAndServer = useCallback(
    (isManual = false) => {
      setIsCheckingServer(true);
      setCartItems(readNormalizedCart(catalogProductsRef.current));

      fetch('http://localhost:3000/products')
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          const list = Array.isArray(data) ? data : data?.products || [];
          if (list.length > 0) {
            catalogProductsRef.current = list;
            const reconciled = readNormalizedCart(list);
            setCartItems(reconciled);
            try {
              const prevRaw = localStorage.getItem('cart') || '[]';
              const nextRaw = JSON.stringify(reconciled);
              if (prevRaw !== nextRaw) {
                localStorage.setItem('cart', nextRaw);
              }
            } catch {}
          }
        })
        .catch(() => {});

      fetch('http://localhost:3000/orders?_limit=1')
        .then((res) => {
          if (!res.ok) throw new Error('HTTP ' + res.status);
          setServerOffline(false);
          if (isManual) {
            showToast('Đã đồng bộ giỏ hàng và kết nối thành công với máy chủ :3000.', 'success');
          }
        })
        .catch(() => {
          setServerOffline(true);
          if (isManual) {
            showToast('Chưa kết nối được http://localhost:3000 — Giỏ hàng vẫn sẵn sàng lưu cục bộ.', 'warning');
          }
        })
        .finally(() => {
          setIsCheckingServer(false);
        });
    },
    [readNormalizedCart]
  );

  useEffect(() => {
    checkCartAndServer(false);

    const handleCartSync = () => {
      setCartItems(readNormalizedCart(catalogProductsRef.current));
    };
    window.addEventListener('cartUpdated', handleCartSync);
    window.addEventListener('storage', handleCartSync);
    return () => {
      window.removeEventListener('cartUpdated', handleCartSync);
      window.removeEventListener('storage', handleCartSync);
    };
  }, [checkCartAndServer, readNormalizedCart]);

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && showCheckoutModal && !isSubmitting) {
        setShowCheckoutModal(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [showCheckoutModal, isSubmitting]);

  const syncCart = (updatedCart) => {
    const normalized = syncCartPricingByProductId(
      mergeDuplicateCartItems(Array.isArray(updatedCart) ? updatedCart : [])
    );
    setCartItems(normalized);
    localStorage.setItem('cart', JSON.stringify(normalized));
    window.dispatchEvent(new Event('cartUpdated'));
  };

  const updateQuantity = (index, delta) => {
    if (isSubmitting) return;
    const updated = [...cartItems];
    if (!updated[index]) return;
    const newQty = (Number(updated[index].quantity) || 0) + delta;
    if (newQty < 1) return;
    updated[index] = { ...updated[index], quantity: newQty };
    syncCart(updated);
  };

  const updateSize = (index, newSize) => {
    if (isSubmitting) return;
    const updated = [...cartItems];
    const currentItem = updated[index];
    if (!currentItem) return;

    const currentSize = currentItem.size || 'Tiêu chuẩn';
    if (currentSize === newSize) return;

    const duplicateIndex = updated.findIndex(
      (item, idx) =>
        idx !== index &&
        String(item.id) === String(currentItem.id) &&
        (item.size || 'Tiêu chuẩn') === newSize
    );

    if (duplicateIndex !== -1) {
      updated[duplicateIndex] = mergeCartItemPair(updated[duplicateIndex], currentItem);
      updated.splice(index, 1);
      syncCart(updated);
      showToast(
        `Đã gộp số lượng "${currentItem.name}" vào dòng Size ${newSize}!`,
        'success'
      );
    } else {
      updated[index] = { ...currentItem, size: newSize };
      syncCart(updated);
      showToast(`Đã đổi kích cỡ sang "${newSize}"`, 'success');
    }
  };

  const removeItem = (index) => {
    if (isSubmitting) return;
    const target = cartItems[index];
    const updated = cartItems.filter((_, idx) => idx !== index);
    syncCart(updated);
    showToast(`Đã xóa "${target?.name || 'mẫu áo'}" khỏi giỏ hàng.`, 'warning');
  };

  const totalQuantity = cartItems.reduce((sum, item) => sum + (Number(item.quantity) || 0), 0);
  const totalAmount = cartItems.reduce(
    (sum, item) => sum + (Number(item.price) || 0) * (Number(item.quantity) || 0),
    0
  );

  const handleConfirmOrder = async (e) => {
    e.preventDefault();
    if (isSubmitting || submitLockRef.current || cartItems.length === 0) {
      return;
    }

    setPhoneError('');
    setCheckoutError('');

    if (!customerInfo.fullName.trim() || !customerInfo.phone.trim() || !customerInfo.address.trim()) {
      setCheckoutError('Vui lòng nhập đầy đủ Họ tên, Số điện thoại và Địa chỉ nhận hàng!');
      return;
    }

    const cleanPhone = customerInfo.phone.trim();
    if (!VN_PHONE_REGEX.test(cleanPhone)) {
      setPhoneError('Vui lòng nhập số điện thoại hợp lệ (10 chữ số, bắt đầu bằng 03, 05, 07, 08, 09)');
      return;
    }

    submitLockRef.current = true;
    setIsSubmitting(true);

    const now = new Date();
    const orderId = 'THIEN-' + Math.floor(1000 + Math.random() * 9000);
    const orderDateStr = now.toLocaleString('vi-VN');
    const loggedUser = getLoggedInUserFromStorage();
    const userPhone = loggedUser?.phone ? String(loggedUser.phone).trim() : '';
    const userEmail = loggedUser?.email ? String(loggedUser.email).trim() : '';

    const orderItems = cartItems.map((item) => {
      const unitPrice = Math.max(0, Math.round(Number(item.price) || 0));
      const origPrice = Math.max(0, Math.round(Number(item.originalPrice) || unitPrice));
      const isFlash = Boolean(item.isFlashSale) && origPrice > unitPrice;
      const qty = Math.max(1, Number(item.quantity) || 1);
      return {
        id: item.id,
        name: item.name,
        price: unitPrice,
        ...(isFlash
          ? {
              salePrice: unitPrice,
              originalPrice: origPrice,
              discountPercent:
                Number(item.discountPercent) ||
                Math.round((1 - unitPrice / origPrice) * 100),
              isFlashSale: true
            }
          : {}),
        size: item.size || 'Tiêu chuẩn',
        quantity: qty,
        category: item.category || 'Đồng phục',
        image: item.image
      };
    });

    const orderTotalQty = orderItems.reduce((sum, item) => sum + item.quantity, 0);
    const orderTotalAmount = orderItems.reduce(
      (sum, item) => sum + item.price * item.quantity,
      0
    );

    const draftOrder = {
      id: orderId,
      createdAt: now.toISOString(),
      orderDate: orderDateStr,
      ...(userPhone ? { userPhone } : {}),
      ...(userEmail ? { userEmail } : {}),
      customer: {
        fullName: customerInfo.fullName.trim(),
        phone: cleanPhone,
        address: customerInfo.address.trim(),
        note: customerInfo.note?.trim() || '',
        paymentMethod: customerInfo.paymentMethod || 'COD (Thanh toán khi nhận hàng)'
      },
      items: orderItems,
      totalQuantity: orderTotalQty,
      totalAmount: orderTotalAmount,
      status: 'Đang xử lý'
    };

    let savedToServer = false;
    let canonicalOrder = draftOrder;

    try {
      const response = await fetch('http://localhost:3000/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(draftOrder)
      });
      if (!response.ok) {
        throw new Error('HTTP ' + response.status);
      }
      const responseData = await response.json().catch(() => null);
      if (responseData && responseData.id) {
        canonicalOrder = { ...draftOrder, ...responseData };
      }
      savedToServer = true;
    } catch {
      savedToServer = false;
      canonicalOrder = draftOrder;
    }

    try {
      const existingOrders = JSON.parse(localStorage.getItem('orders')) || [];
      const deduped = existingOrders.filter(
        (o) => String(o.id) !== String(canonicalOrder.id)
      );
      localStorage.setItem('orders', JSON.stringify([canonicalOrder, ...deduped]));
    } catch {}

    syncCart([]);
    setShowCheckoutModal(false);

    const recentReceipt = {
      id: canonicalOrder.id,
      time: canonicalOrder.orderDate || orderDateStr,
      totalAmount: Number(canonicalOrder.totalAmount) || totalAmount,
      offline: !savedToServer,
      ...(userPhone ? { userPhone } : {}),
      ...(userEmail ? { userEmail } : {}),
      recipientPhone: cleanPhone
    };
    try {
      sessionStorage.setItem('thien_last_order', JSON.stringify(recentReceipt));
    } catch {}

    window.dispatchEvent(new Event('ordersUpdated'));

    if (savedToServer) {
      setServerOffline(false);
      showToast(
        `Đặt hàng thành công! Mã đơn: #${canonicalOrder.id} • Thời gian: ${recentReceipt.time}`,
        'success',
        6000
      );
    } else {
      setServerOffline(true);
      showToast(
        `Chưa kết nối được http://localhost:3000 — Đã lưu tạm Mã đơn: #${canonicalOrder.id} (${recentReceipt.time})`,
        'warning',
        6000
      );
    }

    setIsSubmitting(false);
    navigate('/tai-khoan', { state: { recentOrder: recentReceipt } });
  };

  const checkoutModalContent = showCheckoutModal ? (
    <div
      className="checkout-modal-overlay"
      onClick={() => {
        if (!isSubmitting) setShowCheckoutModal(false);
      }}
      role="dialog"
      aria-modal="true"
      aria-label="Xác nhận thông tin đặt may"
    >
      <div className="checkout-modal-box" onClick={(e) => e.stopPropagation()}>
        <button
          type="button"
          className="checkout-close-btn"
          onClick={() => {
            if (!isSubmitting) setShowCheckoutModal(false);
          }}
          disabled={isSubmitting}
          aria-label="Đóng cửa sổ"
        >
          <FiX size={20} />
        </button>

        <h2 className="checkout-modal-title">XÁC NHẬN THÔNG TIN ĐẶT MAY</h2>
        <p className="checkout-modal-sub">
          Kiểm tra lại danh sách mẫu đồng phục và điền thông tin liên hệ để xưởng xác nhận đơn.
        </p>

        {/* BẢNG RÀ SOÁT ĐƠN HÀNG TRƯỚC KHI ĐẶT */}
        <div className="checkout-review-box">
          <div className="checkout-review-heading">
            <span>Rà soát đơn hàng ({totalQuantity} sản phẩm)</span>
            <strong>{totalAmount.toLocaleString('vi-VN')} đ</strong>
          </div>
          <div className="checkout-review-items">
            {cartItems.map((item, idx) => {
              const unitPrice = Number(item.price) || 0;
              const qty = Number(item.quantity) || 0;
              return (
                <div key={`review-${item.id}-${idx}`} className="checkout-review-row">
                  <div className="review-row-main">
                    <span className="review-item-name">{item.name}</span>
                    <span className="review-item-meta">
                      Size: <strong>{item.size || 'Tiêu chuẩn'}</strong> • Đơn giá:{' '}
                      {unitPrice.toLocaleString('vi-VN')} đ × {qty}
                    </span>
                  </div>
                  <strong className="review-item-total">
                    {(unitPrice * qty).toLocaleString('vi-VN')} đ
                  </strong>
                </div>
              );
            })}
          </div>
          <div className="checkout-review-total">
            <span>Tạm tính tổng cộng:</span>
            <strong>{totalAmount.toLocaleString('vi-VN')} đ</strong>
          </div>
        </div>

        {checkoutError && (
          <div className="checkout-inline-error" role="alert">
            <FiAlertCircle size={16} />
            <span>{checkoutError}</span>
          </div>
        )}

        <form onSubmit={handleConfirmOrder} className="checkout-form" noValidate>
          <div className="form-group">
            <label>Họ và tên người nhận *</label>
            <input
              type="text"
              required
              placeholder="Nhập họ và tên của bạn"
              value={customerInfo.fullName}
              onChange={(e) => {
                setCustomerInfo({ ...customerInfo, fullName: e.target.value });
                if (checkoutError) setCheckoutError('');
              }}
            />
          </div>

          <div className="form-group">
            <label>Số điện thoại liên hệ *</label>
            <input
              type="tel"
              required
              maxLength={10}
              placeholder="09xx xxx xxx (10 số)"
              value={customerInfo.phone}
              onInput={(e) => {
                e.target.value = e.target.value.replace(/\D/g, '').slice(0, 10);
              }}
              onChange={(e) => {
                const val = e.target.value.replace(/\D/g, '').slice(0, 10);
                setCustomerInfo({ ...customerInfo, phone: val });
                if (VN_PHONE_REGEX.test(val)) {
                  setPhoneError('');
                }
                if (checkoutError) setCheckoutError('');
              }}
            />
            {phoneError && <span className="field-error-msg">{phoneError}</span>}
          </div>

          <div className="form-group">
            <label>Địa chỉ giao hàng *</label>
            <input
              type="text"
              required
              placeholder="Số nhà, đường, phường/xã, tỉnh/thành phố..."
              value={customerInfo.address}
              onChange={(e) => {
                setCustomerInfo({ ...customerInfo, address: e.target.value });
                if (checkoutError) setCheckoutError('');
              }}
            />
          </div>

          <div className="form-group">
            <label>Phương thức thanh toán</label>
            <select
              value={customerInfo.paymentMethod}
              onChange={(e) =>
                setCustomerInfo({ ...customerInfo, paymentMethod: e.target.value })
              }
            >
              <option value="COD (Thanh toán khi nhận hàng)">
                COD (Thanh toán khi nhận hàng)
              </option>
              <option value="Chuyển khoản ngân hàng / Ví MoMo">
                Chuyển khoản ngân hàng / Ví MoMo
              </option>
            </select>
          </div>

          <div className="form-group">
            <label>Ghi chú size/màu & yêu cầu in/thêu</label>
            <textarea
              rows="2"
              placeholder="Ví dụ: 15 áo size L, 10 áo size M. In tên lớp 12C5 sau lưng..."
              value={customerInfo.note}
              onChange={(e) =>
                setCustomerInfo({ ...customerInfo, note: e.target.value })
              }
            />
          </div>

          <button type="submit" className="btn-confirm-order" disabled={isSubmitting}>
            <FiCheckCircle size={18} />
            {isSubmitting
              ? 'ĐANG GỬI ĐƠN HÀNG...'
              : `XÁC NHẬN ĐẶT HÀNG (${totalAmount.toLocaleString('vi-VN')} đ)`}
          </button>
        </form>
      </div>
    </div>
  ) : null;

  return (
    <div className="cart-page-wrapper">
      <div className="cart-container">
        <div className="cart-header-bar">
          <h1 className="cart-main-title">GIỎ HÀNG CỦA BẠN</h1>
        </div>

        {serverOffline && (
          <div className="cart-api-notice" role="status">
            <div className="cart-api-notice-text">
              <FiAlertTriangle size={15} />
              <span>
                Chưa kết nối được json-server (http://localhost:3000) — Đơn đặt hàng sẽ được lưu dự phòng cục bộ.
              </span>
            </div>
            <button
              type="button"
              className="cart-retry-btn"
              onClick={() => checkCartAndServer(true)}
              disabled={isCheckingServer}
            >
              <FiRefreshCw size={13} className={isCheckingServer ? 'spin' : ''} />
              <span>{isCheckingServer ? 'Đang tải...' : 'Thử tải lại'}</span>
            </button>
          </div>
        )}

        {cartItems.length === 0 ? (
          <div className="cart-empty-box">
            <div className="cart-empty-icon">
              <FiShoppingBag size={36} />
            </div>
            <h2 className="cart-empty-title">Giỏ hàng của bạn đang trống!</h2>
            <p className="cart-empty-desc">
              Chưa có mẫu đồng phục nào được chọn. Hãy khám phá danh mục xưởng hoặc thử tải lại dữ liệu.
            </p>
            <div className="cart-empty-actions">
              <Link to="/san-pham" className="btn-cart-primary">
                TIẾP TỤC MUA SẮM
              </Link>
              <Link to="/tai-khoan" className="btn-cart-secondary">
                XEM ĐƠN HÀNG ĐÃ ĐẶT
              </Link>
              <button
                type="button"
                className="btn-cart-secondary"
                onClick={() => checkCartAndServer(true)}
                disabled={isCheckingServer}
              >
                <FiRefreshCw size={14} className={isCheckingServer ? 'spin' : ''} />
                <span>{isCheckingServer ? 'Đang tải...' : 'Thử tải lại'}</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="cart-content-grid">
            <div className="cart-items-list">
              {cartItems.map((item, idx) => {
                const unitPrice = Number(item.price) || 0;
                const qty = Number(item.quantity) || 0;
                const itemSizeOptions = Array.from(
                  new Set([
                    ...(Array.isArray(item.sizes) ? item.sizes : []),
                    ...(item.size ? [item.size] : []),
                    ...BASE_SIZE_OPTIONS
                  ])
                );

                return (
                  <div key={`${item.id}-${item.size || 'Tiêu chuẩn'}`} className="cart-item-card">
                    <div className="cart-item-img-box">
                      <img src={item.image} alt={item.name} />
                    </div>

                    <div className="cart-item-info">
                      <div className="cart-item-title-row">
                        <h3 className="cart-item-name">{item.name}</h3>
                        {item.isFlashSale && Number(item.originalPrice) > unitPrice && (
                          <span className="cart-flash-badge">
                            Flash Sale -{item.discountPercent || Math.round((1 - unitPrice / Number(item.originalPrice)) * 100)}%
                          </span>
                        )}
                      </div>
                      <div className="cart-item-meta">
                        <span>
                          Danh mục: <strong>{item.category || 'Đồng phục'}</strong>
                        </span>
                        <span className="meta-divider">|</span>
                        <label className="cart-size-label">
                          Size:
                          <select
                            className="cart-size-select"
                            value={item.size || 'Tiêu chuẩn'}
                            disabled={isSubmitting}
                            onChange={(e) => updateSize(idx, e.target.value)}
                          >
                            {itemSizeOptions.map((sz) => (
                              <option key={sz} value={sz}>
                                {sz}
                              </option>
                            ))}
                          </select>
                        </label>
                      </div>
                      <div className="cart-item-pricing-row">
                        <span className="cart-unit-price">
                          Đơn giá: <strong>{unitPrice.toLocaleString('vi-VN')} đ</strong>
                          {item.isFlashSale && Number(item.originalPrice) > unitPrice && (
                            <span className="cart-old-price">
                              {Number(item.originalPrice).toLocaleString('vi-VN')} đ
                            </span>
                          )}{' '}
                          × {qty}
                        </span>
                        <span className="cart-item-price">
                          Thành tiền: {(unitPrice * qty).toLocaleString('vi-VN')} đ
                        </span>
                      </div>
                    </div>

                    <div className="cart-item-controls">
                      <div className="cart-qty-pill">
                        <button
                          type="button"
                          onClick={() => updateQuantity(idx, -1)}
                          disabled={isSubmitting || qty <= 1}
                          aria-label="Giảm số lượng"
                        >
                          -
                        </button>
                        <span>{qty}</span>
                        <button
                          type="button"
                          onClick={() => updateQuantity(idx, 1)}
                          disabled={isSubmitting}
                          aria-label="Tăng số lượng"
                        >
                          +
                        </button>
                      </div>

                      <button
                        type="button"
                        className="cart-remove-btn"
                        disabled={isSubmitting}
                        onClick={() => removeItem(idx)}
                        title="Xóa mẫu này"
                        aria-label={`Xóa ${item.name}`}
                      >
                        <FiTrash2 size={18} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="cart-summary-card">
              <h3 className="summary-heading">TÓM TẮT & RÀ SOÁT ĐƠN</h3>

              <div className="summary-items-review">
                {cartItems.map((item, idx) => {
                  const unitPrice = Number(item.price) || 0;
                  const qty = Number(item.quantity) || 0;
                  return (
                    <div key={`sum-${item.id}-${idx}`} className="summary-line-item">
                      <div className="summary-line-left">
                        <span className="summary-line-title">{item.name}</span>
                        <span className="summary-line-sub">
                          Size: {item.size || 'Tiêu chuẩn'} • {unitPrice.toLocaleString('vi-VN')}đ × {qty}
                        </span>
                      </div>
                      <strong className="summary-line-subprice">
                        {(unitPrice * qty).toLocaleString('vi-VN')} đ
                      </strong>
                    </div>
                  );
                })}
              </div>

              <div className="summary-divider"></div>

              <div className="summary-row">
                <span>Tổng số lượng:</span>
                <strong>{totalQuantity} sản phẩm</strong>
              </div>
              <div className="summary-row">
                <span>Tạm tính:</span>
                <strong>{totalAmount.toLocaleString('vi-VN')} đ</strong>
              </div>
              <div className="summary-row">
                <span>Phí thiết kế mẫu 3D:</span>
                <strong className="free-tag">Miễn phí</strong>
              </div>

              <div className="summary-divider"></div>

              <div className="summary-total-row">
                <span>Tổng cộng:</span>
                <strong className="summary-total-amount">
                  {totalAmount.toLocaleString('vi-VN')} đ
                </strong>
              </div>

              <button
                type="button"
                className="btn-checkout-main"
                disabled={isSubmitting || cartItems.length === 0}
                onClick={() => {
                  submitLockRef.current = false;
                  setIsSubmitting(false);
                  setCheckoutError('');
                  setPhoneError('');
                  setShowCheckoutModal(true);
                }}
              >
                KIỂM TRA & ĐẶT MAY <FiArrowRight size={16} />
              </button>

              <Link to="/san-pham" className="continue-shopping-link">
                Tiếp tục chọn thêm đồng phục
              </Link>
            </div>
          </div>
        )}
      </div>

      {typeof document !== 'undefined' && checkoutModalContent
        ? createPortal(checkoutModalContent, document.body)
        : checkoutModalContent}
    </div>
  );
}

export default Cart;
