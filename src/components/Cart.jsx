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
  FiAlertTriangle,
  FiTruck,
  FiCreditCard,
  FiSmartphone,
  FiCopy,
  FiCheck
} from 'react-icons/fi';
import { defaultProducts } from '../data/productsData';
import {
  reconcileCartItemsWithCatalog,
  syncCartPricingByProductId,
  getProductStock,
  applyStockUpdatesToProducts
} from '../utils/flashSale';
import { showToast } from '../utils/toast';
import './Cart.css';

const VN_PHONE_REGEX = /^(0[3|5|7|8|9])+([0-9]{8})$/;
const BASE_SIZE_OPTIONS = ['S', 'M', 'L', 'XL', '2XL', '3XL', 'Oversize', 'Tiêu chuẩn'];
const ADMIN_ORDER_BLOCK_MSG =
  'Tài khoản Quản trị viên không thể đặt hàng. Vui lòng sử dụng tài khoản khách hàng.';

const PAYMENT_OPTIONS = [
  {
    id: 'COD',
    title: 'Thanh toán khi nhận hàng (COD)',
    desc: 'Kiểm tra đồng phục trước khi thanh toán.',
    icon: FiTruck
  },
  {
    id: 'Chuyển khoản ngân hàng',
    title: 'Chuyển khoản ngân hàng',
    desc: 'Chuyển khoản trực tiếp qua tài khoản ngân hàng của xưởng.',
    icon: FiCreditCard
  },
  {
    id: 'Ví MoMo',
    title: 'Ví điện tử MoMo',
    desc: 'Quét mã hoặc chuyển nhanh qua ví MoMo.',
    icon: FiSmartphone
  }
];

function getCartItemKey(item) {
  if (!item || typeof item !== 'object') return '';
  return `${String(item.id)}::${item.size || 'Tiêu chuẩn'}`;
}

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
    const key = getCartItemKey({ ...rawItem, size: normalizedSize });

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
  const [selectedKeys, setSelectedKeys] = useState(() => cartItems.map(getCartItemKey));
  const knownKeysRef = useRef(null);
  if (knownKeysRef.current === null) {
    knownKeysRef.current = new Set(cartItems.map(getCartItemKey));
  }
  const selectAllRef = useRef(null);
  const [showCheckoutModal, setShowCheckoutModal] = useState(false);
  const [phoneError, setPhoneError] = useState('');
  const [checkoutError, setCheckoutError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const submitLockRef = useRef(false);
  const [serverOffline, setServerOffline] = useState(false);
  const [isCheckingServer, setIsCheckingServer] = useState(false);
  const [copiedField, setCopiedField] = useState('');
  const [transferConfirmed, setTransferConfirmed] = useState(false);
  const copyTimerRef = useRef(null);

  const [customerInfo, setCustomerInfo] = useState(() => {
    const loggedUser = getLoggedInUserFromStorage();
    if (loggedUser) {
      return {
        fullName: loggedUser.fullName || loggedUser.name || '',
        phone: loggedUser.phone || '',
        address: loggedUser.address || '',
        note: '',
        paymentMethod: 'COD'
      };
    }
    return {
      fullName: '',
      phone: '',
      address: '',
      note: '',
      paymentMethod: 'COD'
    };
  });

  const navigate = useNavigate();

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, []);

  const handleCopyValue = async (text, label, fieldKey) => {
    const cleanText = String(text || '');
    if (!cleanText) return;
    let copiedOk = false;
    try {
      if (navigator.clipboard && window.isSecureContext !== false) {
        await navigator.clipboard.writeText(cleanText);
        copiedOk = true;
      }
    } catch {
      copiedOk = false;
    }

    if (!copiedOk) {
      try {
        const textarea = document.createElement('textarea');
        textarea.value = cleanText;
        textarea.style.position = 'fixed';
        textarea.style.opacity = '0';
        document.body.appendChild(textarea);
        textarea.focus();
        textarea.select();
        copiedOk = document.execCommand('copy');
        document.body.removeChild(textarea);
      } catch {
        copiedOk = false;
      }
    }

    if (copiedOk) {
      setCopiedField(fieldKey);
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      copyTimerRef.current = setTimeout(() => setCopiedField(''), 1800);
      showToast(`Đã sao chép ${label}: ${cleanText}`, 'success');
    } else {
      showToast(`Không thể tự sao chép. Vui lòng chép thủ công: ${cleanText}`, 'warning');
    }
  };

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
    const currentKeys = cartItems.map(getCartItemKey);
    const currentKeySet = new Set(currentKeys);

    const newlyAddedKeys = [];
    currentKeys.forEach((key) => {
      if (!knownKeysRef.current.has(key)) {
        knownKeysRef.current.add(key);
        newlyAddedKeys.push(key);
      }
    });

    Array.from(knownKeysRef.current).forEach((key) => {
      if (!currentKeySet.has(key)) {
        knownKeysRef.current.delete(key);
      }
    });

    setSelectedKeys((prev) => {
      const filtered = prev.filter((key) => currentKeySet.has(key));
      const filteredSet = new Set(filtered);
      const next = [...filtered];
      newlyAddedKeys.forEach((key) => {
        if (!filteredSet.has(key)) {
          filteredSet.add(key);
          next.push(key);
        }
      });
      if (
        next.length === prev.length &&
        next.every((key, idx) => key === prev[idx])
      ) {
        return prev;
      }
      return next;
    });
  }, [cartItems]);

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
    const targetItem = updated[index];
    if (!targetItem) return;

    const newQty = (Number(targetItem.quantity) || 0) + delta;
    if (newQty < 1) return;

    if (delta > 0) {
      const currentProductTotalQty = updated
        .filter((item) => String(item.id) === String(targetItem.id))
        .reduce((sum, item) => sum + (Number(item.quantity) || 0), 0);
      const availableStock = getProductStock(targetItem, catalogProductsRef.current);

      if (currentProductTotalQty + delta > availableStock) {
        showToast(
          availableStock <= 0
            ? `Sản phẩm "${targetItem.name}" hiện đã hết hàng trong kho!`
            : `Không thể tăng thêm! Tổng số lượng "${targetItem.name}" (gộp các size) tối đa là ${availableStock} sản phẩm theo tồn kho.`,
          'warning'
        );
        return;
      }
    }

    updated[index] = { ...targetItem, quantity: newQty };
    syncCart(updated);
  };

  const updateSize = (index, newSize) => {
    if (isSubmitting) return;
    const updated = [...cartItems];
    const currentItem = updated[index];
    if (!currentItem) return;

    const currentSize = currentItem.size || 'Tiêu chuẩn';
    if (currentSize === newSize) return;

    const oldKey = getCartItemKey(currentItem);
    const newKey = getCartItemKey({ ...currentItem, size: newSize });

    knownKeysRef.current.add(newKey);
    knownKeysRef.current.delete(oldKey);
    setSelectedKeys((prev) => {
      const prevSet = new Set(prev);
      const wasOldSelected = prevSet.has(oldKey);
      const wasNewSelected = prevSet.has(newKey);
      const next = prev.filter((k) => k !== oldKey && k !== newKey);
      if (wasOldSelected || wasNewSelected) {
        next.push(newKey);
      }
      return next;
    });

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
    if (target) {
      const removedKey = getCartItemKey(target);
      knownKeysRef.current.delete(removedKey);
      setSelectedKeys((prev) => prev.filter((k) => k !== removedKey));
    }
    const updated = cartItems.filter((_, idx) => idx !== index);
    syncCart(updated);
    showToast(`Đã xóa "${target?.name || 'mẫu áo'}" khỏi giỏ hàng.`, 'warning');
  };

  const selectedKeySet = new Set(selectedKeys);
  const selectedItems = cartItems.filter((item) => selectedKeySet.has(getCartItemKey(item)));
  const isAllSelected = cartItems.length > 0 && selectedItems.length === cartItems.length;
  const isSomeSelected = selectedItems.length > 0 && !isAllSelected;

  useEffect(() => {
    if (selectAllRef.current) {
      selectAllRef.current.indeterminate = isSomeSelected;
    }
  }, [isSomeSelected]);

  const toggleSelectItem = (item) => {
    if (isSubmitting) return;
    const key = getCartItemKey(item);
    setSelectedKeys((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  };

  const toggleSelectAll = () => {
    if (isSubmitting || cartItems.length === 0) return;
    if (isAllSelected) {
      setSelectedKeys([]);
    } else {
      setSelectedKeys(cartItems.map(getCartItemKey));
    }
  };

  const totalQuantity = selectedItems.reduce(
    (sum, item) => sum + (Number(item.quantity) || 0),
    0
  );
  const totalAmount = selectedItems.reduce(
    (sum, item) => sum + (Number(item.price) || 0) * (Number(item.quantity) || 0),
    0
  );

  const isMomoTransfer = customerInfo.paymentMethod === 'Ví MoMo';
  const showTransferPanel =
    customerInfo.paymentMethod === 'Chuyển khoản ngân hàng' || isMomoTransfer;

  const handleConfirmOrder = async (e) => {
    e.preventDefault();
    if (isSubmitting || submitLockRef.current) {
      return;
    }

    const loggedUser = getLoggedInUserFromStorage();
    if (loggedUser?.role === 'admin') {
      setCheckoutError(ADMIN_ORDER_BLOCK_MSG);
      showToast(ADMIN_ORDER_BLOCK_MSG, 'warning');
      return;
    }

    if (selectedItems.length === 0) {
      showToast('Vui lòng chọn ít nhất 1 sản phẩm để đặt may!', 'warning');
      return;
    }

    if (showTransferPanel && !transferConfirmed) {
      const msg =
        'Vui lòng tích xác nhận đã chuyển khoản đúng số tiền và nội dung trước khi đặt hàng!';
      setCheckoutError(msg);
      showToast(msg, 'warning');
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

    let liveCatalog = catalogProductsRef.current;
    try {
      const catalogRes = await fetch('http://localhost:3000/products');
      if (catalogRes.ok) {
        const catalogData = await catalogRes.json();
        const catalogList = Array.isArray(catalogData)
          ? catalogData
          : catalogData?.products || [];
        if (catalogList.length > 0) {
          liveCatalog = catalogList;
          catalogProductsRef.current = catalogList;
        }
      }
    } catch {
    }

    const now = new Date();
    const orderId = 'THIEN-' + Math.floor(1000 + Math.random() * 9000);
    const orderDateStr = now.toLocaleString('vi-VN');
    const userId = loggedUser?.id ? String(loggedUser.id).trim() : '';
    const userPhone = loggedUser?.phone ? String(loggedUser.phone).trim() : '';
    const userEmail = loggedUser?.email ? String(loggedUser.email).trim() : '';

    const orderItems = selectedItems.map((item) => {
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

    const requestedQtyByProductId = new Map();
    for (const item of orderItems) {
      const key = String(item.id);
      requestedQtyByProductId.set(key, (requestedQtyByProductId.get(key) || 0) + item.quantity);
    }

    for (const [productId, requestedQty] of requestedQtyByProductId.entries()) {
      const matchedItem = selectedItems.find((item) => String(item.id) === productId);
      const availableStock = getProductStock(matchedItem || { id: productId }, liveCatalog);
      if (requestedQty > availableStock) {
        const msg =
          availableStock <= 0
            ? `Mẫu "${matchedItem?.name || productId}" hiện đã hết hàng trong kho. Vui lòng cập nhật lại giỏ hàng!`
            : `Mẫu "${matchedItem?.name || productId}" chỉ còn ${availableStock} sản phẩm trong kho (bạn đang đặt ${requestedQty}). Vui lòng giảm số lượng!`;
        setCheckoutError(msg);
        showToast(msg, 'error');
        setCartItems(readNormalizedCart(liveCatalog));
        setIsSubmitting(false);
        submitLockRef.current = false;
        return;
      }
    }

    const orderTotalQty = orderItems.reduce((sum, item) => sum + item.quantity, 0);
    const orderTotalAmount = orderItems.reduce(
      (sum, item) => sum + item.price * item.quantity,
      0
    );

    const draftOrder = {
      id: orderId,
      createdAt: now.toISOString(),
      orderDate: orderDateStr,
      ...(userId ? { userId } : {}),
      ...(userPhone ? { userPhone } : {}),
      ...(userEmail ? { userEmail } : {}),
      customer: {
        fullName: customerInfo.fullName.trim(),
        phone: cleanPhone,
        address: customerInfo.address.trim(),
        note: customerInfo.note?.trim() || '',
        paymentMethod: customerInfo.paymentMethod || 'COD'
      },
      items: orderItems,
      totalQuantity: orderTotalQty,
      totalAmount: orderTotalAmount,
      status: showTransferPanel ? 'Chờ xác nhận thanh toán' : 'Đang xử lý'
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

    if (savedToServer) {
      const updatedStocks = {};
      await Promise.all(
        Array.from(requestedQtyByProductId.entries()).map(async ([productId, boughtQty]) => {
          try {
            const prodRes = await fetch(
              `http://localhost:3000/products/${encodeURIComponent(productId)}`
            );
            const serverProd = prodRes.ok ? await prodRes.json() : null;
            const currentStock = serverProd
              ? getProductStock(serverProd, liveCatalog)
              : getProductStock({ id: productId }, liveCatalog);
            const nextStock = Math.max(0, currentStock - boughtQty);

            const patchRes = await fetch(
              `http://localhost:3000/products/${encodeURIComponent(productId)}`,
              {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ stock: nextStock })
              }
            );
            if (patchRes.ok) {
              updatedStocks[productId] = nextStock;
            }
          } catch {
          }
        })
      );

      if (Object.keys(updatedStocks).length > 0) {
        catalogProductsRef.current = applyStockUpdatesToProducts(
          catalogProductsRef.current,
          updatedStocks
        );
        window.dispatchEvent(
          new CustomEvent('productsUpdated', { detail: { updatedStocks } })
        );
      }
    }

    try {
      const existingOrders = JSON.parse(localStorage.getItem('orders')) || [];
      const deduped = existingOrders.filter(
        (o) => String(o.id) !== String(canonicalOrder.id)
      );
      localStorage.setItem('orders', JSON.stringify([canonicalOrder, ...deduped]));
    } catch {}

    const purchasedKeySet = new Set(selectedItems.map(getCartItemKey));
    const remainingCartItems = cartItems.filter(
      (item) => !purchasedKeySet.has(getCartItemKey(item))
    );
    purchasedKeySet.forEach((k) => knownKeysRef.current.delete(k));
    setSelectedKeys((prev) => prev.filter((k) => !purchasedKeySet.has(k)));
    syncCart(remainingCartItems);
    setTransferConfirmed(false);
    setShowCheckoutModal(false);

    const recentReceipt = {
      id: canonicalOrder.id,
      time: canonicalOrder.orderDate || orderDateStr,
      totalAmount: Number(canonicalOrder.totalAmount) || orderTotalAmount,
      offline: !savedToServer,
      ...(userId ? { userId } : {}),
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
        showTransferPanel
          ? 'Đặt hàng thành công! Xưởng sẽ kiểm tra giao dịch chuyển khoản và xác nhận đơn của bạn.'
          : `Đặt hàng thành công! Mã đơn: #${canonicalOrder.id} • Thời gian: ${recentReceipt.time}`,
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

  const cleanGuestPhone = (customerInfo.phone || '').replace(/\D/g, '');
  const transferContentText = cleanGuestPhone
    ? `THIEN OUTFITS ${cleanGuestPhone}`
    : 'THIEN OUTFITS <SĐT khách>';

  const transferRows = isMomoTransfer
    ? [
        {
          key: 'momo-bank',
          label: 'Ngân hàng / Kênh nhận',
          value: 'VPBank (MoMo - Túi Thần Tài)'
        },
        {
          key: 'momo-owner',
          label: 'Tên người nhận',
          value: 'MOMO - TKTH NGO LY HOANG THIEN'
        },
        {
          key: 'momo-acc',
          label: 'Số tài khoản',
          value: '01MMTTT0071087497',
          copyValue: '01MMTTT0071087497',
          copyLabel: 'Số tài khoản MoMo'
        },
        {
          key: 'momo-amount',
          label: 'Số tiền',
          value: `${totalAmount.toLocaleString('vi-VN')} đ`,
          copyValue: String(totalAmount),
          copyLabel: 'Số tiền',
          highlight: true
        },
        {
          key: 'momo-note',
          label: 'Lời nhắn',
          value: transferContentText,
          copyValue: transferContentText,
          copyLabel: 'Lời nhắn chuyển tiền',
          highlight: true
        }
      ]
    : [
        { key: 'bank-name', label: 'Ngân hàng', value: 'MB Bank' },
        { key: 'bank-owner', label: 'Chủ tài khoản', value: 'NGO LY HOANG THIEN' },
        {
          key: 'bank-acc',
          label: 'Số tài khoản',
          value: '0921465246',
          copyValue: '0921465246',
          copyLabel: 'Số tài khoản'
        },
        {
          key: 'bank-amount',
          label: 'Số tiền',
          value: `${totalAmount.toLocaleString('vi-VN')} đ`,
          copyValue: String(totalAmount),
          copyLabel: 'Số tiền',
          highlight: true
        },
        {
          key: 'bank-note',
          label: 'Nội dung chuyển khoản',
          value: transferContentText,
          copyValue: transferContentText,
          copyLabel: 'Nội dung chuyển khoản',
          highlight: true
        }
      ];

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

        <div className="checkout-review-box">
          <div className="checkout-review-heading">
            <span>Rà soát đơn hàng ({totalQuantity} sản phẩm)</span>
            <strong>{totalAmount.toLocaleString('vi-VN')} đ</strong>
          </div>
          <div className="checkout-review-items">
            {selectedItems.map((item) => {
              const unitPrice = Number(item.price) || 0;
              const qty = Number(item.quantity) || 0;
              return (
                <div key={`review-${getCartItemKey(item)}`} className="checkout-review-row">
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
            <div
              className="payment-options-group"
              role="radiogroup"
              aria-label="Phương thức thanh toán"
            >
              {PAYMENT_OPTIONS.map((option) => {
                const IconComponent = option.icon;
                const isSelected = customerInfo.paymentMethod === option.id;
                return (
                  <label
                    key={option.id}
                    className={`payment-option-card ${isSelected ? 'active' : ''}`}
                  >
                    <input
                      type="radio"
                      name="paymentMethod"
                      className="payment-radio-native"
                      value={option.id}
                      checked={isSelected}
                      disabled={isSubmitting}
                      onChange={() => {
                        setCustomerInfo({ ...customerInfo, paymentMethod: option.id });
                        setTransferConfirmed(false);
                        if (checkoutError) setCheckoutError('');
                      }}
                    />
                    <span className="payment-option-icon" aria-hidden="true">
                      <IconComponent size={18} />
                    </span>
                    <span className="payment-option-body">
                      <strong className="payment-option-title">{option.title}</strong>
                      <span className="payment-option-desc">{option.desc}</span>
                    </span>
                    <span className="payment-radio-indicator" aria-hidden="true" />
                  </label>
                );
              })}
            </div>

            {showTransferPanel && (
              <div className="payment-transfer-panel" role="region" aria-label="Thông tin chuyển khoản">
                <div className="payment-transfer-header">
                  <span>
                    {isMomoTransfer
                      ? 'Thông tin thanh toán qua Ví MoMo'
                      : 'Thông tin chuyển khoản ngân hàng'}
                  </span>
                </div>

                <div className="payment-transfer-grid">
                  <div className="payment-transfer-rows">
                    {transferRows.map((row) => {
                      const isCopied = copiedField === row.key;
                      return (
                        <div key={row.key} className="payment-transfer-row">
                          <span className="transfer-row-label">{row.label}:</span>
                          <div className="transfer-row-val-wrap">
                            <strong
                              className={`transfer-row-value ${
                                row.highlight ? 'is-highlight' : ''
                              }`}
                            >
                              {row.value}
                            </strong>
                            {row.copyValue && (
                              <button
                                type="button"
                                className={`payment-copy-btn ${isCopied ? 'copied' : ''}`}
                                onClick={() =>
                                  handleCopyValue(row.copyValue, row.copyLabel, row.key)
                                }
                              >
                                {isCopied ? <FiCheck size={12} /> : <FiCopy size={12} />}
                                <span>{isCopied ? 'Đã chép' : 'Sao chép'}</span>
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <div className="payment-qr-box">
                    <img
                      src={isMomoTransfer ? '/images/qr-momo.jpg' : '/images/qr-mbbank.jpg'}
                      alt={
                        isMomoTransfer
                          ? 'Mã QR Ví MoMo - NGO LY HOANG THIEN'
                          : 'Mã QR MB Bank - NGO LY HOANG THIEN'
                      }
                      className="payment-qr-img"
                    />
                    <span className="payment-qr-caption">
                      {isMomoTransfer
                        ? 'QR Ví MoMo • NGO LY HOANG THIEN'
                        : 'QR MB Bank • NGO LY HOANG THIEN'}
                    </span>
                  </div>
                </div>

                <label
                  className={`transfer-confirm-check ${transferConfirmed ? 'is-checked' : ''}`}
                >
                  <input
                    type="checkbox"
                    className="cart-checkbox-input"
                    checked={transferConfirmed}
                    disabled={isSubmitting}
                    onChange={(e) => {
                      setTransferConfirmed(e.target.checked);
                      if (checkoutError) setCheckoutError('');
                    }}
                  />
                  <span>
                    Tôi xác nhận đã quét mã và chuyển khoản đúng số tiền, nội dung trên.
                  </span>
                </label>
              </div>
            )}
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

          <button
            type="submit"
            className="btn-confirm-order"
            disabled={isSubmitting || (showTransferPanel && !transferConfirmed)}
          >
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
              <div className="cart-select-toolbar">
                <label className="cart-select-all-label">
                  <input
                    ref={selectAllRef}
                    type="checkbox"
                    className="cart-checkbox-input"
                    checked={isAllSelected}
                    disabled={isSubmitting || cartItems.length === 0}
                    onChange={toggleSelectAll}
                  />
                  <span className="cart-select-all-text">
                    Chọn tất cả ({selectedItems.length}/{cartItems.length} sản phẩm)
                  </span>
                </label>
                {selectedItems.length > 0 ? (
                  <span className="cart-selected-chip">
                    Đã chọn {totalQuantity} áo • {totalAmount.toLocaleString('vi-VN')} đ
                  </span>
                ) : (
                  <span className="cart-selected-chip is-empty">
                    Chưa chọn sản phẩm nào
                  </span>
                )}
              </div>

              {cartItems.map((item, idx) => {
                const itemKey = getCartItemKey(item);
                const isSelected = selectedKeySet.has(itemKey);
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
                  <div
                    key={itemKey}
                    className={`cart-item-card ${isSelected ? 'is-selected' : 'is-unselected'}`}
                  >
                    <label
                      className="cart-item-select-control"
                      aria-label={`Chọn ${item.name} size ${item.size || 'Tiêu chuẩn'}`}
                    >
                      <input
                        type="checkbox"
                        className="cart-checkbox-input"
                        checked={isSelected}
                        disabled={isSubmitting}
                        onChange={() => toggleSelectItem(item)}
                      />
                    </label>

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
                {selectedItems.length === 0 ? (
                  <div className="summary-empty-selection">
                    Chưa tích chọn sản phẩm nào. Vui lòng chọn ít nhất 1 sản phẩm ở danh sách bên cạnh để đặt may.
                  </div>
                ) : (
                  selectedItems.map((item) => {
                    const unitPrice = Number(item.price) || 0;
                    const qty = Number(item.quantity) || 0;
                    return (
                      <div key={`sum-${getCartItemKey(item)}`} className="summary-line-item">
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
                  })
                )}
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
                disabled={isSubmitting || selectedItems.length === 0}
                onClick={() => {
                  if (selectedItems.length === 0) {
                    showToast('Vui lòng chọn ít nhất 1 sản phẩm để đặt may!', 'warning');
                    return;
                  }
                  submitLockRef.current = false;
                  setIsSubmitting(false);
                  setTransferConfirmed(false);
                  const currentAccount = getLoggedInUserFromStorage();
                  if (currentAccount?.role === 'admin') {
                    setCheckoutError(ADMIN_ORDER_BLOCK_MSG);
                    showToast(ADMIN_ORDER_BLOCK_MSG, 'warning');
                  } else {
                    setCheckoutError('');
                  }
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
