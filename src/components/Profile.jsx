import { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { Link, useLocation } from 'react-router-dom';
import {
  FiUser, FiPhone, FiMail, FiMapPin, FiPackage, FiClock,
  FiCheckCircle, FiEdit3, FiTrash2, FiShoppingBag, FiLock,
  FiLogOut, FiRefreshCw, FiShield, FiFileText, FiTag, FiAlertCircle,
  FiAlertTriangle, FiX, FiSearch
} from 'react-icons/fi';
import { showToast } from '../utils/toast';
import { getProductStock } from '../utils/flashSale';
import './Profile.css';

const API_BASE_URL = 'http://localhost:3000';

const INITIAL_CONFIRM_DIALOG = {
  isOpen: false,
  title: '',
  message: '',
  confirmText: 'Xác nhận',
  onConfirm: null
};

const INITIAL_ADDRESS_EDITOR = {
  resource: null,
  id: null,
  value: '',
  error: '',
  isSaving: false
};

const restoreStockForCancelledOrder = async (order) => {
  if (!order || !Array.isArray(order.items) || order.items.length === 0) {
    return {};
  }

  const qtyByProductId = new Map();
  order.items.forEach((item) => {
    if (!item || item.id === undefined || item.id === null) return;
    const pid = String(item.id).trim();
    const qty = Math.max(0, Math.floor(Number(item.quantity) || 0));
    if (!pid || qty <= 0) return;
    qtyByProductId.set(pid, (qtyByProductId.get(pid) || 0) + qty);
  });

  if (qtyByProductId.size === 0) return {};

  const updatedStocks = {};
  await Promise.all(
    Array.from(qtyByProductId.entries()).map(async ([productId, restoredQty]) => {
      try {
        const prodRes = await fetch(
          `${API_BASE_URL}/products/${encodeURIComponent(productId)}`
        );
        if (!prodRes.ok) return;
        const serverProd = await prodRes.json();
        const currentStock = getProductStock(serverProd);
        const nextStock = Math.max(0, currentStock + restoredQty);

        const patchRes = await fetch(
          `${API_BASE_URL}/products/${encodeURIComponent(productId)}`,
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
    window.dispatchEvent(
      new CustomEvent('productsUpdated', { detail: { updatedStocks } })
    );
  }

  return updatedStocks;
};
const VN_PHONE_REGEX = /^(0[3|5|7|8|9])+([0-9]{8})$/;

const ADMIN_DEMO_USER = {
  id: 'admin-thien',
  fullName: 'Quản trị viên Xưởng',
  phone: '0921465246',
  email: 'admin@thienoutfits.vn',
  role: 'admin',
  isLoggedIn: true
};

const ORDER_STATUS_OPTIONS = [
  'Chờ xác nhận thanh toán',
  'Đang xử lý',
  'Đã xác nhận',
  'Hoàn thành',
  'Đã hủy'
];
const QUOTE_STATUS_OPTIONS = ['Đang xử lý', 'Đã xác nhận', 'Hoàn thành', 'Đã hủy'];

function getStatusClass(status) {
  switch (status) {
    case 'Chờ xác nhận thanh toán':
    case 'Chờ tư vấn':
    case 'Đang xử lý':
      return 'processing';
    case 'Đã báo giá':
    case 'Đã xác nhận':
      return 'confirmed';
    case 'Hoàn thành':
      return 'completed';
    case 'Đã hủy':
      return 'cancelled';
    default:
      return 'processing';
  }
}

function formatRecordDate(record) {
  if (record?.orderDate) return record.orderDate;
  if (record?.createdDate) return record.createdDate;
  if (record?.createdAt) {
    try {
      const d = new Date(record.createdAt);
      if (!Number.isNaN(d.getTime())) {
        return d.toLocaleString('vi-VN');
      }
    } catch {
    }
  }
  return record?.date || 'Vừa tạo';
}

function normalizePhone(val) {
  return String(val || '').replace(/\D/g, '').trim();
}

function normalizeEmail(val) {
  return String(val || '').trim().toLowerCase();
}

function hasValidDeliveryAddress(record) {
  if (!record || typeof record !== 'object') return false;
  const candidates = [record.address, record.customer?.address];
  return candidates.some((val) => {
    const trimmed = String(val || '').trim();
    return Boolean(trimmed) && trimmed !== 'Chưa cung cấp';
  });
}

function doesOrderBelongToUser(order, user) {
  if (!order || !user) return false;

  const currentUserId = String(user.id ?? '').trim();
  const orderUserId = String(order.userId ?? '').trim();
  if (currentUserId && orderUserId && currentUserId === orderUserId) return true;

  const currentPhone = normalizePhone(user.phone);
  const currentEmail = normalizeEmail(user.email);

  const orderUserPhone = normalizePhone(order.userPhone);
  const orderRecipientPhone = normalizePhone(order.phone || order.customer?.phone);
  const orderEmail = normalizeEmail(order.userEmail || order.email || order.customer?.email);

  if (currentPhone) {
    if (orderUserPhone && orderUserPhone === currentPhone) return true;
    if (orderRecipientPhone && orderRecipientPhone === currentPhone) return true;
  }

  if (currentEmail && orderEmail && orderEmail === currentEmail) {
    return true;
  }

  return false;
}

function getOrderTimestampMs(order) {
  if (!order) return NaN;
  if (order.createdAt) {
    const ms = new Date(order.createdAt).getTime();
    if (!Number.isNaN(ms)) return ms;
  }
  const dateStr = order.orderDate || order.createdDate;
  if (typeof dateStr === 'string' && dateStr.trim()) {
    const directMs = Date.parse(dateStr);
    if (!Number.isNaN(directMs)) return directMs;
    const match = dateStr.match(
      /(\d{1,2}):(\d{2}):(\d{2}).*?(\d{1,2})\/(\d{1,2})\/(\d{4})|(\d{1,2})\/(\d{1,2})\/(\d{4}).*?(\d{1,2}):(\d{2}):(\d{2})/
    );
    if (match) {
      if (match[1]) {
        return new Date(
          Number(match[6]),
          Number(match[5]) - 1,
          Number(match[4]),
          Number(match[1]),
          Number(match[2]),
          Number(match[3])
        ).getTime();
      }
      return new Date(
        Number(match[9]),
        Number(match[8]) - 1,
        Number(match[7]),
        Number(match[10]),
        Number(match[11]),
        Number(match[12])
      ).getTime();
    }
  }
  return NaN;
}

function areSameCreationBurstOrder(existing, candidate) {
  const amountA = Number(existing.totalAmount) || 0;
  const amountB = Number(candidate.totalAmount) || 0;
  if (amountA !== amountB) return false;

  const phoneA = normalizePhone(existing.customer?.phone || existing.phone);
  const phoneB = normalizePhone(candidate.customer?.phone || candidate.phone);
  const acctPhoneA = normalizePhone(existing.userPhone);
  const acctPhoneB = normalizePhone(candidate.userPhone);
  const nameA = String(existing.customer?.fullName || existing.fullName || '').trim().toLowerCase();
  const nameB = String(candidate.customer?.fullName || candidate.fullName || '').trim().toLowerCase();

  const sameRecipientOrPhone =
    (phoneA && phoneB && phoneA === phoneB) ||
    (acctPhoneA && acctPhoneB && acctPhoneA === acctPhoneB && (!nameA || !nameB || nameA === nameB)) ||
    (!phoneA && !phoneB && nameA && nameB && nameA === nameB);

  if (!sameRecipientOrPhone) return false;

  const timeA = getOrderTimestampMs(existing);
  const timeB = getOrderTimestampMs(candidate);
  if (!Number.isNaN(timeA) && !Number.isNaN(timeB)) {
    return Math.abs(timeA - timeB) < 3000;
  }

  return Boolean(existing.orderDate && candidate.orderDate && existing.orderDate === candidate.orderDate);
}

function deduplicateOrders(orderList) {
  if (!Array.isArray(orderList)) return [];

  const uniqueById = new Map();
  for (const order of orderList) {
    if (!order || typeof order !== 'object') continue;
    const rawId = order.id ?? order.orderCode;
    if (rawId === undefined || rawId === null || String(rawId).trim() === '') continue;
    const key = String(rawId).trim();
    if (!uniqueById.has(key)) {
      uniqueById.set(key, order);
    }
  }

  const deduped = [];
  for (const candidate of uniqueById.values()) {
    const isDuplicateBurst = deduped.some((kept) => areSameCreationBurstOrder(kept, candidate));
    if (!isDuplicateBurst) {
      deduped.push(candidate);
    }
  }

  return deduped;
}

function deduplicateQuotes(quoteList) {
  if (!Array.isArray(quoteList)) return [];
  const uniqueById = new Map();
  for (const quote of quoteList) {
    if (!quote || typeof quote !== 'object') continue;
    const rawId = quote.id;
    if (rawId === undefined || rawId === null || String(rawId).trim() === '') continue;
    const key = String(rawId).trim();
    if (!uniqueById.has(key)) {
      uniqueById.set(key, quote);
    }
  }
  return Array.from(uniqueById.values());
}

function Profile() {
  const location = useLocation();
  const [recentOrder, setRecentOrder] = useState(() => {
    if (location.state?.recentOrder) {
      return location.state.recentOrder;
    }
    try {
      const saved = sessionStorage.getItem('thien_last_order');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });

  const [currentUser, setCurrentUser] = useState(() => {
    try {
      const savedUser = JSON.parse(
        localStorage.getItem('thien_user') || localStorage.getItem('userProfile')
      );
      if (savedUser && savedUser.isLoggedIn) return savedUser;
      return null;
    } catch {
      return null;
    }
  });
  const [authMode, setAuthMode] = useState('LOGIN');
  const [authError, setAuthError] = useState('');
  const [isLoadingOrders, setIsLoadingOrders] = useState(false);
  const [isLoadingQuotes, setIsLoadingQuotes] = useState(false);
  const [serverOnline, setServerOnline] = useState(true);
  const [registerPhoneError, setRegisterPhoneError] = useState('');

  const [loginData, setLoginData] = useState({
    identifier: '',
    password: ''
  });

  const [registerData, setRegisterData] = useState({
    fullName: '',
    phone: '',
    email: '',
    password: '',
    confirmPassword: ''
  });

  const [isEditing, setIsEditing] = useState(false);
  const [orders, setOrders] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('orders')) || [];
      return deduplicateOrders(saved);
    } catch {
      return [];
    }
  });
  const [quotes, setQuotes] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('quotes')) || [];
    } catch {
      return [];
    }
  });
  const [activeTab, setActiveTab] = useState('ALL');
  const [customerSectionTab, setCustomerSectionTab] = useState('ORDERS');
  const [customerQuoteTab, setCustomerQuoteTab] = useState('ALL');
  const [adminSectionTab, setAdminSectionTab] = useState('ORDERS');
  const [adminStatusFilter, setAdminStatusFilter] = useState('ALL');
  const [adminSearchQuery, setAdminSearchQuery] = useState('');
  const [updatingKey, setUpdatingKey] = useState(null);
  const [confirmDialog, setConfirmDialog] = useState(INITIAL_CONFIRM_DIALOG);
  const [isConfirmRunning, setIsConfirmRunning] = useState(false);
  const [addressEditor, setAddressEditor] = useState(INITIAL_ADDRESS_EDITOR);
  const [adminNotice, setAdminNotice] = useState(null);
  const toastTimerRef = useRef(null);

  const closeConfirmDialog = () => {
    if (isConfirmRunning) return;
    setConfirmDialog(INITIAL_CONFIRM_DIALOG);
  };

  const handleConfirmAction = async () => {
    if (isConfirmRunning) return;
    const action = confirmDialog.onConfirm;
    setIsConfirmRunning(true);
    try {
      if (typeof action === 'function') {
        await action();
      }
    } finally {
      setIsConfirmRunning(false);
      setConfirmDialog(INITIAL_CONFIRM_DIALOG);
    }
  };

  useEffect(() => {
    if (!confirmDialog.isOpen) return;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && !isConfirmRunning) {
        setConfirmDialog(INITIAL_CONFIRM_DIALOG);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [confirmDialog.isOpen, isConfirmRunning]);

  const renderConfirmModal = () => {
    if (!confirmDialog.isOpen) return null;

    const modalMarkup = (
      <div
        className="profile-confirm-overlay"
        onClick={closeConfirmDialog}
        role="dialog"
        aria-modal="true"
        aria-labelledby="profile-confirm-title"
      >
        <div
          className="profile-confirm-modal"
          onClick={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            className="profile-confirm-close"
            onClick={closeConfirmDialog}
            disabled={isConfirmRunning}
            aria-label="Đóng hộp thoại"
          >
            <FiX size={18} />
          </button>

          <div className="profile-confirm-icon" aria-hidden="true">
            <FiAlertTriangle size={26} />
          </div>

          <h3 id="profile-confirm-title" className="profile-confirm-title">
            {confirmDialog.title}
          </h3>
          <p className="profile-confirm-message">{confirmDialog.message}</p>

          <div className="profile-confirm-actions">
            <button
              type="button"
              className="profile-confirm-cancel-btn"
              onClick={closeConfirmDialog}
              disabled={isConfirmRunning}
            >
              Quay lại
            </button>
            <button
              type="button"
              className="profile-confirm-submit-btn"
              onClick={handleConfirmAction}
              disabled={isConfirmRunning}
            >
              {isConfirmRunning
                ? 'Đang xử lý...'
                : confirmDialog.confirmText || 'Xác nhận'}
            </button>
          </div>
        </div>
      </div>
    );

    return typeof document !== 'undefined'
      ? createPortal(modalMarkup, document.body)
      : modalMarkup;
  };

  const showAdminToast = (message, type = 'success') => {
    setAdminNotice({ message, type });
    showToast(message, type);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => {
      setAdminNotice(null);
    }, 3500);
  };

  const fetchOrders = (notifyOffline = false) => {
    setIsLoadingOrders(true);
    return fetch(`${API_BASE_URL}/orders`)
      .then(res => {
        if (!res.ok) throw new Error('API server returned error');
        return res.json();
      })
      .then(data => {
        setServerOnline(true);
        if (Array.isArray(data)) {
          const syncedOrders = deduplicateOrders(data);
          setOrders(syncedOrders);
          try {
            localStorage.setItem('orders', JSON.stringify(syncedOrders));
          } catch {}
        }
      })
      .catch(() => {
        setServerOnline(false);
        if (notifyOffline) {
          showToast('Không kết nối được http://localhost:3000 — Đang hiển thị dữ liệu cục bộ.', 'warning');
        }
        try {
          const local = JSON.parse(localStorage.getItem('orders')) || [];
          setOrders(deduplicateOrders(local));
        } catch {}
      })
      .finally(() => {
        setIsLoadingOrders(false);
      });
  };

  const fetchQuotes = (notifyOffline = false) => {
    setIsLoadingQuotes(true);
    return fetch(`${API_BASE_URL}/quotes`)
      .then(res => {
        if (!res.ok) throw new Error('API server returned error');
        return res.json();
      })
      .then(data => {
        setServerOnline(true);
        if (Array.isArray(data)) {
          const syncedQuotes = deduplicateQuotes(data);
          setQuotes(syncedQuotes);
          try {
            localStorage.setItem('quotes', JSON.stringify(syncedQuotes));
          } catch {}
        }
      })
      .catch(() => {
        setServerOnline(false);
        if (notifyOffline) {
          showToast('Không kết nối được http://localhost:3000 — Đang hiển thị báo giá cục bộ.', 'warning');
        }
        try {
          const local = JSON.parse(localStorage.getItem('quotes')) || [];
          setQuotes(deduplicateQuotes(local));
        } catch {}
      })
      .finally(() => {
        setIsLoadingQuotes(false);
      });
  };

  const fetchAdminData = (notifyOffline = false) => {
    fetchOrders(notifyOffline);
    fetchQuotes(notifyOffline);
  };

  const dismissRecentOrder = () => {
    setRecentOrder(null);
    try {
      sessionStorage.removeItem('thien_last_order');
    } catch {}
  };

  const renderRecentOrderBanner = () => {
    if (!recentOrder) return null;
    if (currentUser && currentUser.role !== 'admin') {
      const hasIdentityOnReceipt = Boolean(
        recentOrder.userPhone || recentOrder.recipientPhone || recentOrder.userEmail
      );
      if (
        hasIdentityOnReceipt &&
        !doesOrderBelongToUser(
          {
            userPhone: recentOrder.userPhone,
            phone: recentOrder.recipientPhone,
            userEmail: recentOrder.userEmail
          },
          currentUser
        )
      ) {
        return null;
      }
    }
    return (
      <div className={`recent-order-receipt-banner ${recentOrder.offline ? 'is-offline' : ''}`}>
        <div className="receipt-banner-main">
          <div className="receipt-banner-icon">
            {recentOrder.offline ? <FiAlertTriangle size={20} /> : <FiCheckCircle size={20} />}
          </div>
          <div className="receipt-banner-content">
            <strong>
              {recentOrder.offline
                ? 'Đã lưu tạm đơn hàng (json-server :3000 chưa phản hồi)'
                : 'Đơn đặt may đã được tiếp nhận thành công!'}
            </strong>
            <div className="receipt-banner-meta">
              <span>
                Mã đơn: <strong className="receipt-code">#{recentOrder.id}</strong>
              </span>
              {recentOrder.time && (
                <span>• Thời gian gửi: <strong>{recentOrder.time}</strong></span>
              )}
              {typeof recentOrder.totalAmount === 'number' && (
                <span>• Tổng tiền: <strong>{Number(recentOrder.totalAmount).toLocaleString('vi-VN')} đ</strong></span>
              )}
            </div>
            <p className="receipt-banner-hint">
              {currentUser
                ? 'Bạn có thể đối chiếu mã đơn và trạng thái trực tiếp trong danh sách bên dưới.'
                : 'Vui lòng đăng nhập tài khoản đã đặt hàng để đối chiếu và theo dõi trạng thái đơn.'}
            </p>
          </div>
        </div>
        <button
          type="button"
          className="receipt-banner-close"
          onClick={dismissRecentOrder}
          aria-label="Đóng thông báo đơn hàng"
        >
          <FiX size={16} />
        </button>
      </div>
    );
  };

  useEffect(() => {
    fetchOrders();
    fetchQuotes();

    const handleStorageChange = () => {
      try {
        const savedUser = JSON.parse(
          localStorage.getItem('thien_user') || localStorage.getItem('userProfile')
        );
        if (savedUser && savedUser.isLoggedIn) {
          setCurrentUser(savedUser);
        } else {
          setCurrentUser(null);
        }
        fetchOrders();
        fetchQuotes();
      } catch {
      }
    };
    const handleOrdersUpdated = () => {
      fetchOrders();
      try {
        const saved = sessionStorage.getItem('thien_last_order');
        if (saved) setRecentOrder(JSON.parse(saved));
      } catch {}
    };
    const handleQuotesUpdated = () => {
      fetchQuotes();
    };

    window.addEventListener('storage', handleStorageChange);
    window.addEventListener('ordersUpdated', handleOrdersUpdated);
    window.addEventListener('quotesUpdated', handleQuotesUpdated);
    return () => {
      window.removeEventListener('storage', handleStorageChange);
      window.removeEventListener('ordersUpdated', handleOrdersUpdated);
      window.removeEventListener('quotesUpdated', handleQuotesUpdated);
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (location.state?.recentOrder) {
      setRecentOrder(location.state.recentOrder);
    }
  }, [location.state]);

  useEffect(() => {
    if (currentUser?.role === 'admin') {
      fetchAdminData();
    }
  }, [currentUser?.role]);

  const handleLogin = (e) => {
    e.preventDefault();
    setAuthError('');

    const rawId = loginData.identifier.trim();
    const cleanId = rawId.toLowerCase();
    if (
      (cleanId === 'admin' || cleanId === 'admin@thienoutfits.vn' || cleanId === '0921465246') &&
      (loginData.password === 'admin123' || loginData.password === '123456')
    ) {
      localStorage.setItem('thien_user', JSON.stringify(ADMIN_DEMO_USER));
      localStorage.setItem('userProfile', JSON.stringify(ADMIN_DEMO_USER));
      setCurrentUser(ADMIN_DEMO_USER);
      showToast('Đã đăng nhập chế độ Quản trị nội bộ.', 'success');
      return;
    }

    const users = JSON.parse(localStorage.getItem('users')) || [];
    const foundUser = users.find(
      u =>
        (u.phone === rawId || normalizeEmail(u.email) === cleanId) &&
        u.password === loginData.password
    );

    if (!foundUser) {
      setAuthError('Số điện thoại/Email hoặc mật khẩu không chính xác!');
      return;
    }

    const loggedInUser = { ...foundUser, isLoggedIn: true };
    localStorage.setItem('thien_user', JSON.stringify(loggedInUser));
    localStorage.setItem('userProfile', JSON.stringify(loggedInUser));
    setCurrentUser(loggedInUser);
    setActiveTab('ALL');
    fetchOrders();
    showToast(`Chào mừng trở lại, ${loggedInUser.fullName}!`, 'success');
  };

  const handleRegister = (e) => {
    e.preventDefault();
    setAuthError('');
    setRegisterPhoneError('');

    const cleanPhone = registerData.phone.trim();
    if (!VN_PHONE_REGEX.test(cleanPhone)) {
      setRegisterPhoneError('Vui lòng nhập số điện thoại hợp lệ (10 chữ số, bắt đầu bằng 03, 05, 07, 08, 09)');
      return;
    }

    if (registerData.password.length < 6) {
      setAuthError('Mật khẩu phải có ít nhất 6 ký tự!');
      return;
    }

    if (registerData.password !== registerData.confirmPassword) {
      setAuthError('Mật khẩu xác nhận không khớp!');
      return;
    }

    const users = JSON.parse(localStorage.getItem('users')) || [];
    const exists = users.some(u => u.phone === cleanPhone || u.email === registerData.email.trim());

    if (exists) {
      setAuthError('Số điện thoại hoặc Email này đã được đăng ký!');
      return;
    }

    const newUser = {
      id: `user-${Date.now()}`,
      fullName: registerData.fullName.trim(),
      phone: cleanPhone,
      email: registerData.email.trim(),
      password: registerData.password,
      address: '',
      organization: ''
    };

    const updatedUsers = [...users, newUser];
    localStorage.setItem('users', JSON.stringify(updatedUsers));

    const loggedInUser = { ...newUser, isLoggedIn: true };
    localStorage.setItem('thien_user', JSON.stringify(loggedInUser));
    localStorage.setItem('userProfile', JSON.stringify(loggedInUser));
    setCurrentUser(loggedInUser);
    setActiveTab('ALL');
    fetchOrders();
    showToast('Đăng ký tài khoản thành công!', 'success');
  };

  const handleLogout = () => {
    localStorage.removeItem('thien_user');
    localStorage.removeItem('userProfile');
    localStorage.removeItem('currentUser');
    try {
      sessionStorage.removeItem('thien_last_order');
    } catch {}
    setRecentOrder(null);
    setCurrentUser(null);
    setIsEditing(false);
    setActiveTab('ALL');
    setAdminSectionTab('ORDERS');
    setAdminStatusFilter('ALL');
    setAdminSearchQuery('');
    setAdminNotice(null);
    setLoginData({ identifier: '', password: '' });
    showToast('Đã đăng xuất khỏi tài khoản.', 'success');
  };

  const canTransitionStatusWithAddress = (record, newStatus) => {
    if (newStatus !== 'Đã xác nhận' && newStatus !== 'Hoàn thành') {
      return true;
    }
    if (!hasValidDeliveryAddress(record)) {
      showAdminToast(
        'Không thể xác nhận hoặc hoàn thành khi khách hàng chưa cung cấp địa chỉ giao hàng.',
        'error'
      );
      return false;
    }
    return true;
  };

  const handleUpdateOrderStatus = async (orderId, newStatus) => {
    const targetOrder = orders.find(order => String(order.id) === String(orderId));
    if (!canTransitionStatusWithAddress(targetOrder, newStatus)) {
      return;
    }

    const prevStatus = targetOrder?.status || 'Đang xử lý';
    const shouldRestoreStock =
      prevStatus !== 'Đã hủy' && newStatus === 'Đã hủy' && Boolean(targetOrder);

    setUpdatingKey(`order-${orderId}`);
    try {
      const res = await fetch(`${API_BASE_URL}/orders/${encodeURIComponent(orderId)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: newStatus })
      });
      if (res.status === 404) {
        const updatedOrders = orders.map(order =>
          String(order.id) === String(orderId) ? { ...order, status: newStatus } : order
        );
        setOrders(updatedOrders);
        try {
          localStorage.setItem('orders', JSON.stringify(updatedOrders));
        } catch {}
        window.dispatchEvent(new Event('ordersUpdated'));
        showAdminToast(`Đã lưu trạng thái đơn #${orderId} → "${newStatus}" (Chỉ lưu cục bộ)`, 'warning');
        return;
      }
      if (!res.ok) throw new Error('PATCH failed');
      const savedOrder = await res.json().catch(() => null);
      if (shouldRestoreStock) {
        await restoreStockForCancelledOrder(
          savedOrder && typeof savedOrder === 'object' ? savedOrder : targetOrder
        );
      }

      const syncedOrders = orders.map(o =>
        String(o.id) === String(orderId)
          ? {
              ...o,
              ...(savedOrder && typeof savedOrder === 'object' ? savedOrder : { status: newStatus }),
              status: newStatus
            }
          : o
      );
      setOrders(syncedOrders);
      try {
        localStorage.setItem('orders', JSON.stringify(syncedOrders));
      } catch {}
      window.dispatchEvent(new Event('ordersUpdated'));
      setServerOnline(true);
      showAdminToast(
        shouldRestoreStock
          ? `Đã hủy đơn #${orderId} trên db.json và hoàn lại tồn kho`
          : `Đã cập nhật đơn #${orderId} → "${newStatus}" trên db.json`
      );
    } catch {
      setServerOnline(false);
      showAdminToast(`Không kết nối được http://localhost:3000 — Chưa thể cập nhật đơn #${orderId}`, 'error');
    } finally {
      setUpdatingKey(null);
    }
  };

  const handleUpdateQuoteStatus = async (quoteId, newStatus) => {
    const targetQuote = quotes.find(quote => String(quote.id) === String(quoteId));
    if (!canTransitionStatusWithAddress(targetQuote, newStatus)) {
      return;
    }

    setUpdatingKey(`quote-${quoteId}`);
    const updatedQuotes = quotes.map(quote =>
      String(quote.id) === String(quoteId) ? { ...quote, status: newStatus } : quote
    );
    setQuotes(updatedQuotes);
    try {
      localStorage.setItem('quotes', JSON.stringify(updatedQuotes));
    } catch {}

    try {
      const res = await fetch(`${API_BASE_URL}/quotes/${encodeURIComponent(quoteId)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: newStatus })
      });
      if (res.status === 404) {
        showAdminToast(`Đã lưu trạng thái báo giá #${quoteId} → "${newStatus}" (Chỉ lưu cục bộ)`, 'warning');
        return;
      }
      if (!res.ok) throw new Error('PATCH failed');
      const savedQuote = await res.json().catch(() => null);
      if (savedQuote && typeof savedQuote === 'object') {
        setQuotes(prev => {
          const synced = prev.map(q =>
            String(q.id) === String(quoteId) ? { ...q, ...savedQuote } : q
          );
          try {
            localStorage.setItem('quotes', JSON.stringify(synced));
          } catch {}
          return synced;
        });
      }
      setServerOnline(true);
      showAdminToast(`Đã cập nhật báo giá #${quoteId} → "${newStatus}" trên db.json`);
    } catch {
      setServerOnline(false);
      showAdminToast(`Đã lưu tạm báo giá #${quoteId} → "${newStatus}" (json-server chưa bật)`, 'warning');
    } finally {
      setUpdatingKey(null);
    }
  };

  const executeAdminDeleteRecord = async (resource, recordId) => {
    const isOrder = resource === 'orders';
    const label = isOrder ? 'đơn hàng' : 'phiếu báo giá';

    setUpdatingKey(`${isOrder ? 'order' : 'quote'}-${recordId}`);
    const setter = isOrder ? setOrders : setQuotes;
    const storageKey = isOrder ? 'orders' : 'quotes';

    setter(prev => {
      const remaining = prev.filter(item => String(item.id) !== String(recordId));
      try {
        localStorage.setItem(storageKey, JSON.stringify(remaining));
      } catch {}
      return remaining;
    });

    if (isOrder && recentOrder && String(recentOrder.id) === String(recordId)) {
      dismissRecentOrder();
    }

    try {
      const res = await fetch(`${API_BASE_URL}/${resource}/${encodeURIComponent(recordId)}`, {
        method: 'DELETE'
      });
      if (res.status === 404) {
        showAdminToast(`Đã xóa ${label} #${recordId} khỏi danh sách cục bộ.`, 'warning');
        return;
      }
      if (!res.ok) throw new Error('DELETE failed');
      setServerOnline(true);
      showAdminToast(`Đã xóa ${label} #${recordId} khỏi db.json.`);
    } catch {
      setServerOnline(false);
      showAdminToast(`Đã xóa tạm ${label} #${recordId} cục bộ (json-server chưa bật).`, 'warning');
    } finally {
      setUpdatingKey(null);
    }
  };

  const handleAdminDeleteRecord = (resource, recordId) => {
    const isOrder = resource === 'orders';
    const label = isOrder ? 'đơn hàng' : 'phiếu báo giá';
    setConfirmDialog({
      isOpen: true,
      title: isOrder ? 'Xác nhận xóa đơn hàng' : 'Xác nhận xóa phiếu báo giá',
      message: `Bạn có chắc chắn muốn xóa ${label} #${recordId}? Dữ liệu sẽ bị xóa khỏi hệ thống và không thể hoàn tác.`,
      confirmText: 'Xác nhận xóa',
      onConfirm: () => executeAdminDeleteRecord(resource, recordId)
    });
  };

  const handleSaveProfile = (e) => {
    e.preventDefault();
    const cleanPhone = (currentUser.phone || '').trim().replace(/\D/g, '').slice(0, 10);
    if (!VN_PHONE_REGEX.test(cleanPhone)) {
      showToast('Vui lòng nhập số điện thoại hợp lệ (10 chữ số, bắt đầu bằng 03, 05, 07, 08, 09)', 'error');
      return;
    }
    const updatedUser = { ...currentUser, phone: cleanPhone, isLoggedIn: true };
    localStorage.setItem('thien_user', JSON.stringify(updatedUser));
    localStorage.setItem('userProfile', JSON.stringify(updatedUser));
    setCurrentUser(updatedUser);

    const users = JSON.parse(localStorage.getItem('users')) || [];
    const updatedUsers = users.map(u =>
      u.phone === updatedUser.phone || u.email === updatedUser.email ? updatedUser : u
    );
    localStorage.setItem('users', JSON.stringify(updatedUsers));

    setIsEditing(false);
    showToast('Đã cập nhật thông tin hồ sơ thành công!', 'success');
  };

  const executeCancelOrder = async (orderId) => {
    const targetOrder = orders.find(order => String(order.id) === String(orderId));
    if (!targetOrder || targetOrder.status === 'Đã hủy') return;

    setUpdatingKey(`order-${orderId}`);
    try {
      const res = await fetch(`${API_BASE_URL}/orders/${encodeURIComponent(orderId)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'Đã hủy' })
      });

      if (res.status === 404) {
        const updatedOrders = orders.map(order =>
          String(order.id) === String(orderId) ? { ...order, status: 'Đã hủy' } : order
        );
        setOrders(updatedOrders);
        try {
          localStorage.setItem('orders', JSON.stringify(updatedOrders));
        } catch {}
        window.dispatchEvent(new Event('ordersUpdated'));
        showToast(`Đã hủy đơn hàng #${orderId}.`, 'warning');
        return;
      }

      if (!res.ok) throw new Error('PATCH failed');
      const savedOrder = await res.json().catch(() => null);

      await restoreStockForCancelledOrder(
        savedOrder && typeof savedOrder === 'object' ? savedOrder : targetOrder
      );

      const updatedOrders = orders.map(order =>
        String(order.id) === String(orderId)
          ? {
              ...order,
              ...(savedOrder && typeof savedOrder === 'object' ? savedOrder : { status: 'Đã hủy' }),
              status: 'Đã hủy'
            }
          : order
      );
      setOrders(updatedOrders);
      try {
        localStorage.setItem('orders', JSON.stringify(updatedOrders));
      } catch {}
      setServerOnline(true);
      window.dispatchEvent(new Event('ordersUpdated'));
      showToast(`Đã hủy đơn hàng #${orderId} và hoàn lại số lượng tồn kho.`, 'warning');
    } catch {
      setServerOnline(false);
      showToast('Không kết nối được http://localhost:3000 — Chưa thể hủy đơn hàng trên máy chủ.', 'error');
    } finally {
      setUpdatingKey(null);
    }
  };

  const handleCancelOrder = (orderId) => {
    const targetOrder = orders.find(order => String(order.id) === String(orderId));
    if (!targetOrder) return;
    if (targetOrder.status === 'Đã hủy') {
      showToast(`Đơn hàng #${orderId} đã ở trạng thái Đã hủy.`, 'info');
      return;
    }
    setConfirmDialog({
      isOpen: true,
      title: 'Xác nhận hủy đơn hàng',
      message: `Đơn #${orderId} sẽ được chuyển sang trạng thái Đã hủy và hoàn lại số lượng tồn kho.`,
      confirmText: 'Xác nhận hủy',
      onConfirm: () => executeCancelOrder(orderId)
    });
  };

  const executeDeleteOrder = async (orderId) => {
    const targetOrder = orders.find(order => String(order.id) === String(orderId));
    if (!targetOrder) return;

    setUpdatingKey(`order-${orderId}`);
    try {
      const res = await fetch(`${API_BASE_URL}/orders/${encodeURIComponent(orderId)}`, {
        method: 'DELETE'
      });
      if (!res.ok && res.status !== 404) {
        throw new Error('DELETE failed');
      }

      const updatedOrders = orders.filter(order => String(order.id) !== String(orderId));
      setOrders(updatedOrders);
      try {
        localStorage.setItem('orders', JSON.stringify(updatedOrders));
      } catch {}
      if (recentOrder && String(recentOrder.id) === String(orderId)) {
        dismissRecentOrder();
      }
      if (res.ok) {
        setServerOnline(true);
      }
      window.dispatchEvent(new Event('ordersUpdated'));
      showToast(`Đã xóa đơn #${orderId} khỏi lịch sử.`, 'warning');
    } catch {
      setServerOnline(false);
      showToast('Không kết nối được http://localhost:3000 — Chưa thể xóa đơn hàng trên máy chủ.', 'error');
    } finally {
      setUpdatingKey(null);
    }
  };

  const handleDeleteOrder = (orderId) => {
    const targetOrder = orders.find(order => String(order.id) === String(orderId));
    if (!targetOrder) return;
    setConfirmDialog({
      isOpen: true,
      title: 'Xóa đơn hàng khỏi lịch sử',
      message: `Đơn #${orderId} sẽ bị xóa vĩnh viễn khỏi danh sách lịch sử đơn hàng của bạn.`,
      confirmText: 'Xác nhận xóa',
      onConfirm: () => executeDeleteOrder(orderId)
    });
  };

  const executeCancelQuote = async (quoteId) => {
    const targetQuote = quotes.find(q => String(q.id) === String(quoteId));
    if (!targetQuote || targetQuote.status === 'Đã hủy') return;

    setUpdatingKey(`quote-${quoteId}`);
    try {
      const res = await fetch(`${API_BASE_URL}/quotes/${encodeURIComponent(quoteId)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'Đã hủy' })
      });

      if (!res.ok && res.status !== 404) {
        throw new Error('PATCH failed');
      }
      const savedQuote = res.ok ? await res.json().catch(() => null) : null;

      const updatedQuotes = quotes.map(q =>
        String(q.id) === String(quoteId)
          ? {
              ...q,
              ...(savedQuote && typeof savedQuote === 'object' ? savedQuote : { status: 'Đã hủy' }),
              status: 'Đã hủy'
            }
          : q
      );
      setQuotes(updatedQuotes);
      try {
        localStorage.setItem('quotes', JSON.stringify(updatedQuotes));
      } catch {}
      if (res.ok) {
        setServerOnline(true);
      }
      window.dispatchEvent(new Event('quotesUpdated'));
      showToast(`Đã hủy phiếu báo giá #${quoteId}.`, 'warning');
    } catch {
      setServerOnline(false);
      showToast('Không kết nối được http://localhost:3000 — Chưa thể hủy phiếu báo giá trên máy chủ.', 'error');
    } finally {
      setUpdatingKey(null);
    }
  };

  const handleCancelQuote = (quoteId) => {
    const targetQuote = quotes.find(q => String(q.id) === String(quoteId));
    if (!targetQuote) return;
    if (targetQuote.status === 'Đã hủy') {
      showToast(`Phiếu báo giá #${quoteId} đã ở trạng thái Đã hủy.`, 'info');
      return;
    }
    setConfirmDialog({
      isOpen: true,
      title: 'Xác nhận hủy phiếu báo giá',
      message: `Phiếu báo giá #${quoteId} sẽ được chuyển sang trạng thái Đã hủy.`,
      confirmText: 'Xác nhận hủy',
      onConfirm: () => executeCancelQuote(quoteId)
    });
  };

  const executeDeleteQuote = async (quoteId) => {
    const targetQuote = quotes.find(q => String(q.id) === String(quoteId));
    if (!targetQuote) return;

    setUpdatingKey(`quote-${quoteId}`);
    try {
      const res = await fetch(`${API_BASE_URL}/quotes/${encodeURIComponent(quoteId)}`, {
        method: 'DELETE'
      });
      if (!res.ok && res.status !== 404) {
        throw new Error('DELETE failed');
      }

      const updatedQuotes = quotes.filter(q => String(q.id) !== String(quoteId));
      setQuotes(updatedQuotes);
      try {
        localStorage.setItem('quotes', JSON.stringify(updatedQuotes));
      } catch {}
      if (res.ok) {
        setServerOnline(true);
      }
      window.dispatchEvent(new Event('quotesUpdated'));
      showToast(`Đã xóa phiếu báo giá #${quoteId} khỏi lịch sử.`, 'warning');
    } catch {
      setServerOnline(false);
      showToast('Không kết nối được http://localhost:3000 — Chưa thể xóa phiếu báo giá trên máy chủ.', 'error');
    } finally {
      setUpdatingKey(null);
    }
  };

  const handleDeleteQuote = (quoteId) => {
    const targetQuote = quotes.find(q => String(q.id) === String(quoteId));
    if (!targetQuote) return;
    setConfirmDialog({
      isOpen: true,
      title: 'Xóa phiếu báo giá khỏi lịch sử',
      message: `Phiếu báo giá #${quoteId} sẽ bị xóa vĩnh viễn khỏi lịch sử của bạn.`,
      confirmText: 'Xác nhận xóa',
      onConfirm: () => executeDeleteQuote(quoteId)
    });
  };

  const openAddressEditor = (resource, recordId, currentAddress) => {
    setAddressEditor({
      resource,
      id: recordId,
      value: String(currentAddress || ''),
      error: '',
      isSaving: false
    });
  };

  const closeAddressEditor = () => {
    if (addressEditor.isSaving) return;
    setAddressEditor(INITIAL_ADDRESS_EDITOR);
  };

  const handleSaveAddress = async (e) => {
    e.preventDefault();
    if (addressEditor.isSaving || !addressEditor.resource || !addressEditor.id) return;

    const trimmedAddress = addressEditor.value.trim();
    if (!trimmedAddress) {
      setAddressEditor(prev => ({
        ...prev,
        error: 'Vui lòng nhập địa chỉ nhận hàng mới!'
      }));
      showToast('Địa chỉ mới không được để trống!', 'warning');
      return;
    }

    const { resource, id } = addressEditor;
    const isOrder = resource === 'orders';
    const targetRecord = isOrder
      ? orders.find(o => String(o.id) === String(id))
      : quotes.find(q => String(q.id) === String(id));

    const payload = isOrder
      ? {
          customer: { ...(targetRecord?.customer || {}), address: trimmedAddress },
          address: trimmedAddress
        }
      : { address: trimmedAddress };

    setAddressEditor(prev => ({ ...prev, error: '', isSaving: true }));
    try {
      const res = await fetch(`${API_BASE_URL}/${resource}/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      if (!res.ok && res.status !== 404) {
        throw new Error('PATCH failed');
      }
      const savedRecord = res.ok ? await res.json().catch(() => null) : null;

      if (isOrder) {
        const updatedOrders = orders.map(o => {
          if (String(o.id) !== String(id)) return o;
          const mergedCustomer = {
            ...(o.customer || {}),
            ...(savedRecord?.customer || {}),
            address: trimmedAddress
          };
          return {
            ...o,
            ...(savedRecord && typeof savedRecord === 'object' ? savedRecord : {}),
            address: trimmedAddress,
            customer: mergedCustomer
          };
        });
        setOrders(updatedOrders);
        try {
          localStorage.setItem('orders', JSON.stringify(updatedOrders));
        } catch {}
        window.dispatchEvent(new Event('ordersUpdated'));
      } else {
        const updatedQuotes = quotes.map(q =>
          String(q.id) === String(id)
            ? {
                ...q,
                ...(savedRecord && typeof savedRecord === 'object' ? savedRecord : {}),
                address: trimmedAddress
              }
            : q
        );
        setQuotes(updatedQuotes);
        try {
          localStorage.setItem('quotes', JSON.stringify(updatedQuotes));
        } catch {}
        window.dispatchEvent(new Event('quotesUpdated'));
      }

      if (res.ok) {
        setServerOnline(true);
      }
      setAddressEditor(INITIAL_ADDRESS_EDITOR);
      showToast('Đã cập nhật địa chỉ thành công', 'success');
    } catch {
      setServerOnline(false);
      setAddressEditor(prev => ({ ...prev, isSaving: false }));
      showToast('Không kết nối được http://localhost:3000 — Chưa thể cập nhật địa chỉ.', 'error');
    }
  };

  const renderInlineAddressEditor = () => (
    <form className="inline-address-editor" onSubmit={handleSaveAddress} noValidate>
      <div className="inline-address-row">
        <input
          type="text"
          className="inline-address-input"
          placeholder="Nhập địa chỉ nhận hàng / giao áo mới..."
          value={addressEditor.value}
          disabled={addressEditor.isSaving}
          autoFocus
          onChange={(e) =>
            setAddressEditor(prev => ({ ...prev, value: e.target.value, error: '' }))
          }
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              e.preventDefault();
              closeAddressEditor();
            }
          }}
        />
        <div className="inline-address-btns">
          <button
            type="submit"
            className="inline-addr-save-btn"
            disabled={addressEditor.isSaving}
          >
            {addressEditor.isSaving ? 'Đang lưu...' : 'Lưu'}
          </button>
          <button
            type="button"
            className="inline-addr-cancel-btn"
            onClick={closeAddressEditor}
            disabled={addressEditor.isSaving}
          >
            Hủy
          </button>
        </div>
      </div>
      {addressEditor.error && (
        <span className="inline-address-error">{addressEditor.error}</span>
      )}
    </form>
  );

  if (!currentUser) {
    return (
      <div className="profile-wrapper auth-bg">
        {renderRecentOrderBanner()}
        <div className="auth-card">
          <div className="auth-tabs">
            <button
              className={`auth-tab ${authMode === 'LOGIN' ? 'active' : ''}`}
              onClick={() => { setAuthMode('LOGIN'); setAuthError(''); }}
            >
              ĐĂNG NHẬP
            </button>
            <button
              className={`auth-tab ${authMode === 'REGISTER' ? 'active' : ''}`}
              onClick={() => { setAuthMode('REGISTER'); setAuthError(''); }}
            >
              ĐĂNG KÝ TÀI KHOẢN
            </button>
          </div>

          <div className="auth-body">
            <div className="auth-welcome">
              <h2>{authMode === 'LOGIN' ? 'CHÀO MỪNG TRỞ LẠI!' : 'TẠO TÀI KHOẢN MỚI'}</h2>
              <p>
                {authMode === 'LOGIN'
                  ? 'Đăng nhập để quản lý đơn đặt may và nhận ưu đãi từ THIEN OUTFITS'
                  : 'Tạo tài khoản nhanh để theo dõi đơn may và nhận ưu đãi từ THIEN OUTFITS'}
              </p>
            </div>

            {authError && <div className="auth-error-msg">{authError}</div>}

            {authMode === 'LOGIN' ? (
              <form className="auth-form" onSubmit={handleLogin} autoComplete="off">
                <div className="auth-field">
                  <label>Số điện thoại hoặc Email *</label>
                  <div className="auth-input-wrap">
                    <FiUser className="auth-icon" />
                    <input
                      type="text"
                      name="loginIdentifier"
                      autoComplete="off"
                      placeholder="Nhập số điện thoại hoặc email..."
                      value={loginData.identifier}
                      onChange={(e) => setLoginData({ ...loginData, identifier: e.target.value })}
                      required
                    />
                  </div>
                </div>

                <div className="auth-field">
                  <label>Mật khẩu *</label>
                  <div className="auth-input-wrap">
                    <FiLock className="auth-icon" />
                    <input
                      type="password"
                      name="loginPassword"
                      autoComplete="off"
                      placeholder="Nhập mật khẩu của bạn..."
                      value={loginData.password}
                      onChange={(e) => setLoginData({ ...loginData, password: e.target.value })}
                      required
                    />
                  </div>
                </div>

                <button type="submit" className="auth-submit-btn">ĐĂNG NHẬP NGAY</button>

                <p className="auth-switch-text">
                  Bạn chưa có tài khoản?{' '}
                  <span onClick={() => { setAuthMode('REGISTER'); setAuthError(''); setRegisterPhoneError(''); }}>Đăng ký tại đây</span>
                </p>
              </form>
            ) : (
              <form className="auth-form" onSubmit={handleRegister}>
                <div className="auth-grid-2">
                  <div className="auth-field">
                    <label>Họ và tên *</label>
                    <div className="auth-input-wrap">
                      <FiUser className="auth-icon" />
                      <input
                        type="text"
                        placeholder="Nguyễn Văn A"
                        value={registerData.fullName}
                        onChange={(e) => setRegisterData({ ...registerData, fullName: e.target.value })}
                        required
                      />
                    </div>
                  </div>

                  <div className="auth-field">
                    <label>Số điện thoại *</label>
                    <div className="auth-input-wrap">
                      <FiPhone className="auth-icon" />
                      <input
                        type="tel"
                        maxLength={10}
                        placeholder="09xx xxx xxx"
                        value={registerData.phone}
                        onInput={(e) => {
                          e.target.value = e.target.value.replace(/\D/g, '').slice(0, 10);
                        }}
                        onChange={(e) => {
                          const val = e.target.value.replace(/\D/g, '').slice(0, 10);
                          setRegisterData({ ...registerData, phone: val });
                          if (VN_PHONE_REGEX.test(val)) {
                            setRegisterPhoneError('');
                          }
                        }}
                        required
                      />
                    </div>
                    {registerPhoneError && <span className="field-error-msg">{registerPhoneError}</span>}
                  </div>
                </div>

                <div className="auth-field">
                  <label>Địa chỉ Email *</label>
                  <div className="auth-input-wrap">
                    <FiMail className="auth-icon" />
                    <input
                      type="email"
                      placeholder="example@gmail.com"
                      value={registerData.email}
                      onChange={(e) => setRegisterData({ ...registerData, email: e.target.value })}
                      required
                    />
                  </div>
                </div>

                <div className="auth-grid-2">
                  <div className="auth-field">
                    <label>Mật khẩu *</label>
                    <div className="auth-input-wrap">
                      <FiLock className="auth-icon" />
                      <input
                        type="password"
                        placeholder="Tối thiểu 6 ký tự"
                        value={registerData.password}
                        onChange={(e) => setRegisterData({ ...registerData, password: e.target.value })}
                        required
                      />
                    </div>
                  </div>

                  <div className="auth-field">
                    <label>Xác nhận mật khẩu *</label>
                    <div className="auth-input-wrap">
                      <FiLock className="auth-icon" />
                      <input
                        type="password"
                        placeholder="Nhập lại mật khẩu"
                        value={registerData.confirmPassword}
                        onChange={(e) => setRegisterData({ ...registerData, confirmPassword: e.target.value })}
                        required
                      />
                    </div>
                  </div>
                </div>

                <button type="submit" className="auth-submit-btn">HOÀN TẤT ĐĂNG KÝ</button>

                <p className="auth-switch-text">
                  Đã có tài khoản?{' '}
                  <span onClick={() => { setAuthMode('LOGIN'); setAuthError(''); setRegisterPhoneError(''); }}>Đăng nhập ngay</span>
                </p>
              </form>
            )}
          </div>
        </div>
      </div>
    );
  }

  if (currentUser.role === 'admin') {
    const sortedOrders = deduplicateOrders(orders).sort(
      (a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0)
    );
    const sortedQuotes = deduplicateQuotes(quotes).sort(
      (a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0)
    );

    const activeList = adminSectionTab === 'ORDERS' ? sortedOrders : sortedQuotes;
    const normalizedQuery = adminSearchQuery.trim().toLowerCase();
    const cleanedQueryCode = normalizedQuery.replace(/^#/, '');

    const searchedAdminList = normalizedQuery
      ? activeList.filter(item => {
          const idStr = String(item.id || item.orderCode || '').toLowerCase();
          const customerName = String(item.customer?.fullName || item.fullName || '').toLowerCase();
          const phoneValues = [
            item.customer?.phone,
            item.userPhone,
            item.phone
          ]
            .filter(Boolean)
            .map(v => String(v).toLowerCase());
          const emailValues = [
            item.userEmail,
            item.email,
            item.customer?.email
          ]
            .filter(Boolean)
            .map(v => String(v).toLowerCase());

          return (
            idStr.includes(cleanedQueryCode) ||
            customerName.includes(normalizedQuery) ||
            phoneValues.some(p => p.includes(normalizedQuery)) ||
            emailValues.some(e => e.includes(normalizedQuery))
          );
        })
      : activeList;

    const filteredAdminList = searchedAdminList.filter(item => {
      if (adminStatusFilter === 'ALL') return true;
      const itemStatus = item.status || 'Đang xử lý';
      return itemStatus === adminStatusFilter;
    });

    const pendingOrdersCount = sortedOrders.filter(o =>
      ['Chờ xác nhận thanh toán', 'Đang xử lý'].includes(o.status || 'Đang xử lý')
    ).length;
    const pendingQuotesCount = sortedQuotes.filter(
      q => (q.status || 'Đang xử lý') === 'Đang xử lý'
    ).length;
    const adminRevenue = sortedOrders
      .filter(o => o.status !== 'Đã hủy')
      .reduce((sum, o) => sum + (Number(o.totalAmount) || 0), 0);

    const isSyncing = isLoadingOrders || isLoadingQuotes;

    return (
      <div className="profile-wrapper">
        <div className="profile-container">
          <div className="profile-header-bar admin-header-bar">
            <div>
              <div className="admin-badge-row">
                <span className="admin-role-pill">
                  <FiShield size={13} /> CHẾ ĐỘ QUẢN TRỊ NỘI BỘ
                </span>
                <span className={`server-status-pill ${serverOnline ? 'online' : 'offline'}`}>
                  <span className="server-dot" />
                  {serverOnline ? 'json-server :3000 đang kết nối' : 'Chế độ Offline (Fallback)'}
                </span>
              </div>
              <h1 className="profile-main-title">QUẢN LÝ ĐƠN HÀNG & PHIẾU BÁO GIÁ</h1>
            </div>
          </div>

          <div className="admin-summary-grid">
            <div className="admin-summary-card">
              <span className="admin-summary-label">Tổng đơn hàng</span>
              <strong className="admin-summary-val">{sortedOrders.length} đơn</strong>
              <span className="admin-summary-sub">Tất cả đơn đặt may</span>
            </div>
            <div className="admin-summary-card">
              <span className="admin-summary-label">Đơn chờ xử lý</span>
              <strong className={`admin-summary-val ${pendingOrdersCount > 0 ? 'highlight' : ''}`}>
                {pendingOrdersCount} đơn
              </strong>
              <span className="admin-summary-sub">Cần xác nhận sản xuất</span>
            </div>
            <div className="admin-summary-card">
              <span className="admin-summary-label">Tổng phiếu báo giá</span>
              <strong className="admin-summary-val">{sortedQuotes.length} phiếu</strong>
              <span className="admin-summary-sub">
                {pendingQuotesCount > 0 ? `${pendingQuotesCount} phiếu mới chờ tư vấn` : 'Đã phản hồi hết'}
              </span>
            </div>
            <div className="admin-summary-card">
              <span className="admin-summary-label">Doanh thu ước tính</span>
              <strong className="admin-summary-val highlight">{adminRevenue.toLocaleString('vi-VN')} đ</strong>
              <span className="admin-summary-sub">Không tính đơn đã hủy</span>
            </div>
          </div>

          <div className="admin-toolbar">
            <div className="admin-main-tabs">
              <button
                type="button"
                className={`admin-main-tab ${adminSectionTab === 'ORDERS' ? 'active' : ''}`}
                onClick={() => {
                  setAdminSectionTab('ORDERS');
                  setAdminStatusFilter('ALL');
                }}
              >
                <FiShoppingBag size={16} />
                <span>Đơn đặt hàng</span>
                <span className="admin-tab-count">{sortedOrders.length}</span>
              </button>

              <button
                type="button"
                className={`admin-main-tab ${adminSectionTab === 'QUOTES' ? 'active' : ''}`}
                onClick={() => {
                  setAdminSectionTab('QUOTES');
                  setAdminStatusFilter('ALL');
                }}
              >
                <FiFileText size={16} />
                <span>Phiếu báo giá</span>
                <span className="admin-tab-count">{sortedQuotes.length}</span>
              </button>
            </div>

            <div className="admin-toolbar-actions">
              <button
                type="button"
                className="admin-sync-btn"
                onClick={() => fetchAdminData(true)}
                disabled={isSyncing}
              >
                <FiRefreshCw size={14} className={isSyncing ? 'spin' : ''} />
                <span>{isSyncing ? 'Đang đồng bộ...' : 'Làm mới dữ liệu'}</span>
              </button>

              <button
                type="button"
                className="admin-logout-btn"
                onClick={handleLogout}
              >
                <FiLogOut size={14} />
                <span>Đăng xuất</span>
              </button>
            </div>
          </div>

          {adminNotice && (
            <div className={`admin-toast ${adminNotice.type}`}>
              {adminNotice.type === 'warning' ? <FiAlertCircle size={16} /> : <FiCheckCircle size={16} />}
              <span>{adminNotice.message}</span>
            </div>
          )}

          {renderRecentOrderBanner()}

          {!serverOnline && (
            <div className="profile-api-notice">
              <span className="profile-api-notice-text">
                <FiAlertTriangle size={16} />
                <span>Chưa kết nối được <strong>http://localhost:3000</strong> — Đang hiển thị dữ liệu cục bộ.</span>
              </span>
              <button
                type="button"
                className="btn-retry-profile"
                onClick={() => fetchAdminData(true)}
                disabled={isSyncing}
              >
                <FiRefreshCw size={14} className={isSyncing ? 'spin' : ''} />
                <span>{isSyncing ? 'Đang tải lại...' : 'Thử tải lại'}</span>
              </button>
            </div>
          )}

          <div className="admin-filter-bar">
            <div className="admin-search-box">
              <FiSearch className="admin-search-icon" size={16} />
              <input
                type="text"
                className="admin-search-input"
                placeholder="Tìm nhanh theo mã đơn/mã phiếu, tên khách hàng hoặc SĐT..."
                value={adminSearchQuery}
                onChange={(e) => setAdminSearchQuery(e.target.value)}
              />
              {adminSearchQuery && (
                <button
                  type="button"
                  className="admin-search-clear"
                  onClick={() => setAdminSearchQuery('')}
                  aria-label="Xóa từ khóa tìm kiếm"
                >
                  <FiX size={14} />
                </button>
              )}
            </div>

            <div className="orders-tabs">
              <button
                type="button"
                className={`order-tab-btn ${adminStatusFilter === 'ALL' ? 'active' : ''}`}
                onClick={() => setAdminStatusFilter('ALL')}
              >
                Tất cả ({searchedAdminList.length})
              </button>
              {(adminSectionTab === 'ORDERS' ? ORDER_STATUS_OPTIONS : QUOTE_STATUS_OPTIONS).map(
                status => {
                  const count = searchedAdminList.filter(
                    i => (i.status || 'Đang xử lý') === status
                  ).length;
                  return (
                    <button
                      key={status}
                      type="button"
                      className={`order-tab-btn ${adminStatusFilter === status ? 'active' : ''}`}
                      onClick={() => setAdminStatusFilter(status)}
                    >
                      {status} ({count})
                    </button>
                  );
                }
              )}
            </div>
          </div>

          {filteredAdminList.length === 0 ? (
            <div className="orders-empty">
              <div className="orders-empty-icon">
                {adminSectionTab === 'ORDERS' ? (
                  <FiShoppingBag size={40} color="#590907" />
                ) : (
                  <FiFileText size={40} color="#590907" />
                )}
              </div>
              <h3>
                {isSyncing && activeList.length === 0
                  ? 'Đang tải dữ liệu từ máy chủ...'
                  : normalizedQuery
                    ? `Không tìm thấy kết quả khớp với "${adminSearchQuery.trim()}"`
                    : adminSectionTab === 'ORDERS'
                      ? 'Không có đơn đặt hàng nào ở trạng thái này'
                      : 'Không có phiếu báo giá nào ở trạng thái này'}
              </h3>
              <p>
                {serverOnline
                  ? 'Dữ liệu đang được đồng bộ trực tiếp với db.json tại cổng 3000.'
                  : 'Máy chủ json-server chưa phản hồi. Đang hiển thị dữ liệu lưu cục bộ.'}
              </p>
              <div className="orders-empty-actions">
                <button
                  type="button"
                  className="btn-retry-profile"
                  onClick={() => fetchAdminData(true)}
                  disabled={isSyncing}
                >
                  <FiRefreshCw size={14} className={isSyncing ? 'spin' : ''} />
                  <span>{isSyncing ? 'Đang tải lại...' : 'Thử tải lại'}</span>
                </button>
                {(adminStatusFilter !== 'ALL' || normalizedQuery) && (
                  <button
                    type="button"
                    className="btn-retry-profile outline"
                    onClick={() => {
                      setAdminStatusFilter('ALL');
                      setAdminSearchQuery('');
                    }}
                  >
                    <span>Xóa bộ lọc</span>
                  </button>
                )}
              </div>
            </div>
          ) : adminSectionTab === 'ORDERS' ? (
            <div className="admin-records-list">
              {filteredAdminList.map(order => {
                const orderStatus = order.status || 'Đang xử lý';
                const customer = order.customer || {};
                const items = Array.isArray(order.items) ? order.items : [];
                const totalQty =
                  order.totalQuantity || items.reduce((sum, i) => sum + (Number(i.quantity) || 0), 0);
                const totalAmount = Number(order.totalAmount) || 0;
                const isUpdating = updatingKey === `order-${order.id}`;

                return (
                  <div key={order.id} className="admin-record-card">
                    <div className="admin-record-header">
                      <div className="order-meta">
                        <span className="order-code">Mã đơn: #{order.id}</span>
                        <span className="order-date">
                          <FiClock size={13} /> {formatRecordDate(order)}
                        </span>
                      </div>
                      <span className={`order-status-badge ${getStatusClass(orderStatus)}`}>
                        {orderStatus === 'Chờ xác nhận thanh toán' ? (
                          <FiClock size={13} />
                        ) : (
                          <FiCheckCircle size={13} />
                        )}{' '}
                        {orderStatus}
                      </span>
                    </div>

                    <div className="admin-record-body">
                      <div className="admin-info-col">
                        <h4 className="admin-col-heading">Thông tin khách hàng</h4>
                        <p className="admin-info-line">
                          <FiUser size={14} />
                          <strong>{customer.fullName || 'Khách hàng'}</strong>
                        </p>
                        <p className="admin-info-line">
                          <FiPhone size={14} />
                          <span>{customer.phone || 'Chưa có SĐT'}</span>
                        </p>
                        {(order.userPhone || order.userEmail) && (
                          <p className="admin-info-note">
                            <strong>Tài khoản đặt:</strong>{' '}
                            {[order.userPhone, order.userEmail].filter(Boolean).join(' • ')}
                          </p>
                        )}
                        {(customer.address || order.address) && (
                          <p className="admin-info-line">
                            <FiMapPin size={14} />
                            <span>{customer.address || order.address}</span>
                          </p>
                        )}
                        {customer.paymentMethod && (
                          <p className="admin-info-note">
                            <strong>Thanh toán:</strong> {customer.paymentMethod}
                          </p>
                        )}
                        <p className="admin-info-note">
                          <strong>Ghi chú in/thêu:</strong> {customer.note || 'Không có ghi chú thêm'}
                        </p>
                      </div>

                      <div className="admin-detail-col">
                        <h4 className="admin-col-heading">
                          Chi tiết sản phẩm ({totalQty} áo)
                        </h4>
                        <div className="admin-items-mini-list">
                          {items.length > 0 ? items.map((item, idx) => (
                            <div key={idx} className="admin-item-mini-row">
                              <span className="admin-item-name">
                                {item.name} <em>(Size: {item.size || 'Tiêu chuẩn'})</em>
                              </span>
                              <span className="admin-item-qty">x{item.quantity}</span>
                              <span className="admin-item-sub">
                                {((Number(item.price) || 0) * (Number(item.quantity) || 0)).toLocaleString('vi-VN')} đ
                              </span>
                            </div>
                          )) : (
                            <p className="admin-info-note">Chưa có dòng sản phẩm chi tiết.</p>
                          )}
                        </div>
                        <div className="admin-amount-row">
                          <span>Tổng cộng ({totalQty} sản phẩm):</span>
                          <strong>{totalAmount.toLocaleString('vi-VN')} đ</strong>
                        </div>
                      </div>
                    </div>

                    <div className="admin-record-footer">
                      <div className="admin-status-control">
                        <label htmlFor={`order-status-${order.id}`}>Đổi trạng thái:</label>
                        <select
                          id={`order-status-${order.id}`}
                          className="admin-status-select"
                          value={orderStatus}
                          disabled={isUpdating}
                          onChange={(e) => handleUpdateOrderStatus(order.id, e.target.value)}
                        >
                          {ORDER_STATUS_OPTIONS.map(opt => (
                            <option key={opt} value={opt}>{opt}</option>
                          ))}
                        </select>
                      </div>

                      <div className="admin-quick-btns">
                        {(orderStatus === 'Chờ xác nhận thanh toán' ||
                          orderStatus === 'Đang xử lý') && (
                          <button
                            type="button"
                            className="admin-step-btn confirm"
                            disabled={isUpdating}
                            onClick={() => handleUpdateOrderStatus(order.id, 'Đã xác nhận')}
                          >
                            {orderStatus === 'Chờ xác nhận thanh toán'
                              ? 'Xác nhận đã thanh toán'
                              : 'Xác nhận đơn'}
                          </button>
                        )}
                        {orderStatus !== 'Hoàn thành' && orderStatus !== 'Đã hủy' && (
                          <button
                            type="button"
                            className="admin-step-btn complete"
                            disabled={isUpdating}
                            onClick={() => handleUpdateOrderStatus(order.id, 'Hoàn thành')}
                          >
                            Đánh dấu hoàn thành
                          </button>
                        )}
                        <button
                          type="button"
                          className="admin-step-btn delete"
                          disabled={isUpdating}
                          onClick={() => handleAdminDeleteRecord('orders', order.id)}
                          title="Xóa đơn hàng"
                        >
                          <FiTrash2 size={13} />
                          <span>Xóa</span>
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="admin-records-list">
              {filteredAdminList.map(quote => {
                const quoteStatus = quote.status || 'Đang xử lý';
                const isUpdating = updatingKey === `quote-${quote.id}`;

                return (
                  <div key={quote.id} className="admin-record-card">
                    <div className="admin-record-header">
                      <div className="order-meta">
                        <span className="order-code">Mã phiếu: #{quote.id}</span>
                        <span className="order-date">
                          <FiClock size={13} /> {formatRecordDate(quote)}
                        </span>
                      </div>
                      <span className={`order-status-badge ${getStatusClass(quoteStatus)}`}>
                        <FiCheckCircle size={13} /> {quoteStatus}
                      </span>
                    </div>

                    <div className="admin-record-body">
                      <div className="admin-info-col">
                        <h4 className="admin-col-heading">Khách hàng / Đơn vị</h4>
                        <p className="admin-info-line">
                          <FiUser size={14} />
                          <strong>{quote.fullName || 'Khách hàng'}</strong>
                        </p>
                        <p className="admin-info-line">
                          <FiPhone size={14} />
                          <span>{quote.phone || 'Chưa có SĐT'}</span>
                        </p>
                        <p className="admin-info-line">
                          <FiMapPin size={14} />
                          <span>Địa chỉ: {quote.address || 'Chưa cung cấp'}</span>
                        </p>
                      </div>

                      <div className="admin-detail-col">
                        <h4 className="admin-col-heading">Chi tiết yêu cầu báo giá</h4>
                        <div className="admin-quote-chips">
                          <span className="quote-meta-chip">
                            <FiTag size={13} /> Danh mục: <strong>{quote.category || 'Đồng phục'}</strong>
                          </span>
                          <span className="quote-meta-chip">
                            <FiPackage size={13} /> Số lượng: <strong>{quote.quantity || 1} áo</strong>
                          </span>
                          <span className="quote-meta-chip highlight">
                            {quote.discountPercent > 0
                              ? `Chiết khấu tạm tính: ${quote.discountPercent}%`
                              : 'Giá gốc xưởng trực tiếp'}
                          </span>
                        </div>
                        <p className="admin-info-note">
                          <strong>Ghi chú in/thêu & yêu cầu:</strong> {quote.notes || 'Không có ghi chú thêm'}
                        </p>
                      </div>
                    </div>

                    <div className="admin-record-footer">
                      <div className="admin-status-control">
                        <label htmlFor={`quote-status-${quote.id}`}>Đổi trạng thái:</label>
                        <select
                          id={`quote-status-${quote.id}`}
                          className="admin-status-select"
                          value={quoteStatus}
                          disabled={isUpdating}
                          onChange={(e) => handleUpdateQuoteStatus(quote.id, e.target.value)}
                        >
                          {QUOTE_STATUS_OPTIONS.map(opt => (
                            <option key={opt} value={opt}>{opt}</option>
                          ))}
                        </select>
                      </div>

                      <div className="admin-quick-btns">
                        {quoteStatus === 'Đang xử lý' && (
                          <button
                            type="button"
                            className="admin-step-btn confirm"
                            disabled={isUpdating}
                            onClick={() => handleUpdateQuoteStatus(quote.id, 'Đã xác nhận')}
                          >
                            Xác nhận báo giá
                          </button>
                        )}
                        {quoteStatus !== 'Hoàn thành' && quoteStatus !== 'Đã hủy' && (
                          <button
                            type="button"
                            className="admin-step-btn complete"
                            disabled={isUpdating}
                            onClick={() => handleUpdateQuoteStatus(quote.id, 'Hoàn thành')}
                          >
                            Đã tư vấn xong
                          </button>
                        )}
                        <button
                          type="button"
                          className="admin-step-btn delete"
                          disabled={isUpdating}
                          onClick={() => handleAdminDeleteRecord('quotes', quote.id)}
                          title="Xóa phiếu báo giá"
                        >
                          <FiTrash2 size={13} />
                          <span>Xóa</span>
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
        {renderConfirmModal()}
      </div>
    );
  }

  const userOrders = orders.filter((order) => doesOrderBelongToUser(order, currentUser));
  const sortedUserOrders = deduplicateOrders(userOrders).sort(
    (a, b) => (getOrderTimestampMs(b) || 0) - (getOrderTimestampMs(a) || 0)
  );

  const filteredOrders = sortedUserOrders.filter((order) => {
    if (activeTab === 'ALL') return true;
    return (order.status || 'Đang xử lý') === activeTab;
  });

  const userQuotes = quotes.filter((quote) => doesOrderBelongToUser(quote, currentUser));
  const sortedUserQuotes = deduplicateQuotes(userQuotes).sort(
    (a, b) => (getOrderTimestampMs(b) || 0) - (getOrderTimestampMs(a) || 0)
  );
  const filteredUserQuotes = sortedUserQuotes.filter((quote) => {
    if (customerQuoteTab === 'ALL') return true;
    return (quote.status || 'Đang xử lý') === customerQuoteTab;
  });

  const totalSpent = sortedUserOrders
    .filter((o) => o.status !== 'Đã hủy')
    .reduce((sum, o) => sum + (Number(o.totalAmount) || 0), 0);

  return (
    <div className="profile-wrapper">
      <div className="profile-container">
        <div className="profile-header-bar">
          <div>
            <span className="profile-sub-title">TRUNG TÂM KHÁCH HÀNG THIEN OUTFITS</span>
            <h1 className="profile-main-title">HỒ SƠ & QUẢN LÝ ĐƠN HÀNG</h1>
          </div>
          <div className="profile-stats">
            <div className="stat-card">
              <span className="stat-label">Tổng đơn đã đặt</span>
              <strong className="stat-num">{sortedUserOrders.length} đơn</strong>
            </div>
            <div className="stat-card">
              <span className="stat-label">Tổng chi tiêu</span>
              <strong className="stat-num highlight">{totalSpent.toLocaleString('vi-VN')} đ</strong>
            </div>
          </div>
        </div>

        {renderRecentOrderBanner()}

        {!serverOnline && (
          <div className="profile-api-notice">
            <span className="profile-api-notice-text">
              <FiAlertTriangle size={16} />
              <span>Chưa kết nối được <strong>http://localhost:3000</strong> — Đơn hàng đang đọc từ bộ nhớ cục bộ.</span>
            </span>
            <button
              type="button"
              className="btn-retry-profile"
              onClick={() => {
                fetchOrders(true);
                fetchQuotes(false);
              }}
              disabled={isLoadingOrders}
            >
              <FiRefreshCw size={14} className={isLoadingOrders ? 'spin' : ''} />
              <span>{isLoadingOrders ? 'Đang tải lại...' : 'Thử tải lại'}</span>
            </button>
          </div>
        )}

        <div className="profile-layout">
          <div className="profile-sidebar">
            <div className="user-card">
              <div className="user-avatar-box">
                <div className="user-avatar">
                  <FiUser size={34} color="#590907" />
                </div>
                <div>
                  <h3 className="user-name">{currentUser.fullName}</h3>
                  <span className="user-badge">Thành viên chính thức</span>
                </div>
              </div>

              {!isEditing ? (
                <div className="user-info-list">
                  <div className="info-row">
                    <FiPhone className="info-icon" />
                    <div>
                      <span className="info-label">Số điện thoại</span>
                      <p className="info-val">{currentUser.phone}</p>
                    </div>
                  </div>
                  <div className="info-row">
                    <FiMail className="info-icon" />
                    <div>
                      <span className="info-label">Email liên hệ</span>
                      <p className="info-val">{currentUser.email}</p>
                    </div>
                  </div>
                  <div className="info-row">
                    <FiMapPin className="info-icon" />
                    <div>
                      <span className="info-label">Địa chỉ nhận hàng mặc định</span>
                      <p className="info-val">{currentUser.address || 'Chưa cập nhật'}</p>
                    </div>
                  </div>
                  <div className="info-row">
                    <FiPackage className="info-icon" />
                    <div>
                      <span className="info-label">Đơn vị / Lớp / Công ty</span>
                      <p className="info-val">{currentUser.organization || 'Chưa cập nhật'}</p>
                    </div>
                  </div>

                  <button className="edit-profile-btn" onClick={() => setIsEditing(true)}>
                    <FiEdit3 size={16} /> Chỉnh sửa hồ sơ
                  </button>

                  <button className="logout-btn" onClick={handleLogout}>
                    <FiLogOut size={16} /> Đăng xuất tài khoản
                  </button>
                </div>
              ) : (
                <form className="edit-profile-form" onSubmit={handleSaveProfile}>
                  <div className="form-group">
                    <label>Họ và tên người nhận</label>
                    <input
                      type="text"
                      value={currentUser.fullName}
                      onChange={(e) => setCurrentUser({ ...currentUser, fullName: e.target.value })}
                      required
                    />
                  </div>
                  <div className="form-group">
                    <label>Số điện thoại</label>
                    <input
                      type="tel"
                      maxLength={10}
                      value={currentUser.phone}
                      onInput={(e) => {
                        e.target.value = e.target.value.replace(/\D/g, '').slice(0, 10);
                      }}
                      onChange={(e) => {
                        const val = e.target.value.replace(/\D/g, '').slice(0, 10);
                        setCurrentUser({ ...currentUser, phone: val });
                      }}
                      required
                    />
                  </div>
                  <div className="form-group">
                    <label>Email</label>
                    <input
                      type="email"
                      value={currentUser.email}
                      onChange={(e) => setCurrentUser({ ...currentUser, email: e.target.value })}
                      required
                    />
                  </div>
                  <div className="form-group">
                    <label>Địa chỉ giao hàng</label>
                    <input
                      type="text"
                      value={currentUser.address}
                      onChange={(e) => setCurrentUser({ ...currentUser, address: e.target.value })}
                      required
                    />
                  </div>
                  <div className="form-btn-group">
                    <button type="submit" className="save-profile-btn">Lưu thông tin</button>
                    <button type="button" className="cancel-edit-btn" onClick={() => setIsEditing(false)}>Hủy</button>
                  </div>
                </form>
              )}
            </div>
          </div>

          <div className="profile-orders-section">
            <div className="customer-section-switcher" role="tablist" aria-label="Danh mục theo dõi">
              <button
                type="button"
                role="tab"
                aria-selected={customerSectionTab === 'ORDERS'}
                className={`customer-section-tab ${customerSectionTab === 'ORDERS' ? 'active' : ''}`}
                onClick={() => setCustomerSectionTab('ORDERS')}
              >
                <FiShoppingBag size={16} />
                <span>Đơn đặt may</span>
                <span className="customer-tab-count">{sortedUserOrders.length}</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={customerSectionTab === 'QUOTES'}
                className={`customer-section-tab ${customerSectionTab === 'QUOTES' ? 'active' : ''}`}
                onClick={() => {
                  setCustomerSectionTab('QUOTES');
                  fetchQuotes(false);
                }}
              >
                <FiFileText size={16} />
                <span>Phiếu báo giá của tôi</span>
                <span className="customer-tab-count">{sortedUserQuotes.length}</span>
              </button>
            </div>

            {customerSectionTab === 'ORDERS' ? (
              <>
                <div className="orders-header">
                  <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                    <h2 className="orders-title">LỊCH SỬ ĐƠN ĐẶT MAY</h2>
                    <button
                      type="button"
                      onClick={() => fetchOrders(true)}
                      title="Cập nhật đơn hàng mới từ máy chủ"
                      className="orders-refresh-btn"
                    >
                      <FiRefreshCw size={12} className={isLoadingOrders ? 'spin' : ''} />
                      {isLoadingOrders ? 'Đang đồng bộ...' : 'Đồng bộ máy chủ'}
                    </button>
                  </div>
                  <div className="orders-tabs">
                    {['ALL', ...ORDER_STATUS_OPTIONS].map(tab => (
                      <button
                        key={tab}
                        className={`order-tab-btn ${activeTab === tab ? 'active' : ''}`}
                        onClick={() => setActiveTab(tab)}
                      >
                        {tab === 'ALL' ? `Tất cả (${sortedUserOrders.length})` : tab}
                      </button>
                    ))}
                  </div>
                </div>

                {filteredOrders.length === 0 ? (
                  <div className="orders-empty">
                    <div className="orders-empty-icon">
                      <FiShoppingBag size={42} color="#590907" />
                    </div>
                    <h3>
                      {isLoadingOrders && sortedUserOrders.length === 0
                        ? 'Đang tải danh sách đơn hàng...'
                        : sortedUserOrders.length === 0
                          ? 'Bạn chưa có đơn đặt may nào'
                          : `Chưa có đơn hàng nào trong mục "${activeTab}"!`}
                    </h3>
                    <p>
                      {sortedUserOrders.length === 0
                        ? 'Hãy chọn mẫu đồng phục ưng ý và tiến hành đặt hàng tại giỏ hàng nhé.'
                        : 'Hãy chuyển sang tab Tất cả hoặc thử tải lại dữ liệu từ máy chủ.'}
                    </p>
                    <div className="orders-empty-actions">
                      {sortedUserOrders.length > 0 && activeTab !== 'ALL' && (
                        <button
                          type="button"
                          className="btn-retry-profile outline"
                          onClick={() => setActiveTab('ALL')}
                        >
                          <span>Xem tất cả đơn</span>
                        </button>
                      )}
                      <button
                        type="button"
                        className="btn-retry-profile"
                        onClick={() => fetchOrders(true)}
                        disabled={isLoadingOrders}
                      >
                        <FiRefreshCw size={14} className={isLoadingOrders ? 'spin' : ''} />
                        <span>{isLoadingOrders ? 'Đang tải lại...' : 'Thử tải lại'}</span>
                      </button>
                      <Link to="/san-pham" className="go-shop-btn">QUAY LẠI CHỌN MẪU</Link>
                    </div>
                  </div>
                ) : (
                  <div className="orders-list">
                    {filteredOrders.map(order => {
                      const orderStatus = order.status || 'Đang xử lý';
                      const customer = order.customer || {};
                      const items = Array.isArray(order.items) ? order.items : [];
                      const displayAddress = customer.address || order.address || '';
                      const canEditAddress =
                        orderStatus === 'Chờ xác nhận thanh toán' ||
                        orderStatus === 'Đang xử lý';
                      const isEditingThisOrder =
                        addressEditor.resource === 'orders' &&
                        String(addressEditor.id) === String(order.id);
                      return (
                        <div key={order.id} className="order-card">
                          <div className="order-card-header">
                            <div className="order-meta">
                              <span className="order-code">Mã đơn: #{order.id}</span>
                              <span className="order-date"><FiClock size={13} /> {formatRecordDate(order)}</span>
                            </div>
                            <span className={`order-status-badge ${getStatusClass(orderStatus)}`}>
                              {orderStatus === 'Chờ xác nhận thanh toán' ? (
                                <FiClock size={13} />
                              ) : (
                                <FiCheckCircle size={13} />
                              )}{' '}
                              {orderStatus}
                            </span>
                          </div>

                          <div className="order-items-box">
                            {items.map((item, idx) => (
                              <div key={idx} className="order-product-row">
                                <img src={item.image} alt={item.name} className="order-product-img" />
                                <div className="order-product-info">
                                  <h4>{item.name}</h4>
                                  <p>Phân loại: <strong>{item.category}</strong> | Size/Quy cách: <strong>{item.size || 'Tiêu chuẩn'}</strong></p>
                                  <span>Số lượng: <strong>x{item.quantity}</strong></span>
                                </div>
                                <div className="order-product-price">
                                  {((Number(item.price) || 0) * (Number(item.quantity) || 0)).toLocaleString('vi-VN')} đ
                                </div>
                              </div>
                            ))}
                          </div>

                          <div className="order-card-footer">
                            <div className="order-delivery-info">
                              <p><strong>Người nhận:</strong> {customer.fullName || 'Khách hàng'} ({customer.phone || 'Chưa có SĐT'})</p>
                              <div className="order-address-line">
                                <span>
                                  <strong>Giao đến:</strong> {displayAddress || 'Nhận tại xưởng'}
                                </span>
                                {canEditAddress && !isEditingThisOrder && (
                                  <button
                                    type="button"
                                    className="inline-edit-addr-trigger"
                                    onClick={() => openAddressEditor('orders', order.id, displayAddress)}
                                    disabled={updatingKey === `order-${order.id}`}
                                  >
                                    <FiEdit3 size={12} /> Đổi địa chỉ
                                  </button>
                                )}
                              </div>
                              {isEditingThisOrder && renderInlineAddressEditor()}
                              <p><strong>Thanh toán:</strong> {customer.paymentMethod || 'COD'}</p>
                              {customer.note && <p><strong>Ghi chú in/thêu:</strong> {customer.note}</p>}
                            </div>

                            <div className="order-total-actions">
                              <div className="order-total-line">
                                <span>Tổng thanh toán:</span>
                                <strong className="order-final-price">{(Number(order.totalAmount) || 0).toLocaleString('vi-VN')} đ</strong>
                              </div>
                              <div className="order-btn-row">
                                {(orderStatus === 'Chờ xác nhận thanh toán' ||
                                  orderStatus === 'Đang xử lý') && (
                                  <button
                                    className="cancel-order-btn"
                                    onClick={() => handleCancelOrder(order.id)}
                                    disabled={updatingKey === `order-${order.id}`}
                                  >
                                    {updatingKey === `order-${order.id}` ? 'Đang xử lý...' : 'Hủy đơn hàng'}
                                  </button>
                                )}
                                <button
                                  className="delete-order-btn"
                                  onClick={() => handleDeleteOrder(order.id)}
                                  disabled={updatingKey === `order-${order.id}`}
                                  title="Xóa lịch sử đơn"
                                >
                                  <FiTrash2 size={16} />
                                </button>
                              </div>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </>
            ) : (
              <>
                <div className="orders-header">
                  <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                    <h2 className="orders-title">PHIẾU BÁO GIÁ ĐẶT MAY CỦA TÔI</h2>
                    <button
                      type="button"
                      onClick={() => fetchQuotes(true)}
                      title="Cập nhật trạng thái báo giá mới từ máy chủ"
                      className="orders-refresh-btn"
                    >
                      <FiRefreshCw size={12} className={isLoadingQuotes ? 'spin' : ''} />
                      {isLoadingQuotes ? 'Đang đồng bộ...' : 'Đồng bộ máy chủ'}
                    </button>
                  </div>
                  <div className="orders-tabs">
                    {['ALL', ...QUOTE_STATUS_OPTIONS].map(tab => (
                      <button
                        key={tab}
                        className={`order-tab-btn ${customerQuoteTab === tab ? 'active' : ''}`}
                        onClick={() => setCustomerQuoteTab(tab)}
                      >
                        {tab === 'ALL' ? `Tất cả (${sortedUserQuotes.length})` : tab}
                      </button>
                    ))}
                  </div>
                </div>

                {filteredUserQuotes.length === 0 ? (
                  <div className="orders-empty">
                    <div className="orders-empty-icon">
                      <FiFileText size={42} color="#590907" />
                    </div>
                    <h3>
                      {isLoadingQuotes && sortedUserQuotes.length === 0
                        ? 'Đang tải danh sách phiếu báo giá...'
                        : sortedUserQuotes.length === 0
                          ? 'Bạn chưa gửi phiếu báo giá nào'
                          : `Chưa có phiếu báo giá nào trong mục "${customerQuoteTab}"!`}
                    </h3>
                    <p>
                      {sortedUserQuotes.length === 0
                        ? 'Gửi yêu cầu thiết kế mẫu 3D & nhận báo giá nhanh theo số lượng ngay hôm nay.'
                        : 'Hãy chuyển sang tab Tất cả hoặc thử đồng bộ lại từ máy chủ.'}
                    </p>
                    <div className="orders-empty-actions">
                      {sortedUserQuotes.length > 0 && customerQuoteTab !== 'ALL' && (
                        <button
                          type="button"
                          className="btn-retry-profile outline"
                          onClick={() => setCustomerQuoteTab('ALL')}
                        >
                          <span>Xem tất cả phiếu</span>
                        </button>
                      )}
                      <button
                        type="button"
                        className="btn-retry-profile"
                        onClick={() => fetchQuotes(true)}
                        disabled={isLoadingQuotes}
                      >
                        <FiRefreshCw size={14} className={isLoadingQuotes ? 'spin' : ''} />
                        <span>{isLoadingQuotes ? 'Đang tải lại...' : 'Thử tải lại'}</span>
                      </button>
                      <button
                        type="button"
                        className="go-shop-btn"
                        onClick={() => window.dispatchEvent(new CustomEvent('openQuoteModal'))}
                      >
                        GỬI YÊU CẦU BÁO GIÁ
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="orders-list">
                    {filteredUserQuotes.map(quote => {
                      const quoteStatus = quote.status || 'Đang xử lý';
                      const isPendingQuote =
                        quoteStatus === 'Đang xử lý' || quoteStatus === 'Chờ tư vấn';
                      const canModifyQuote = quoteStatus === 'Đang xử lý';
                      const isEditingThisQuote =
                        addressEditor.resource === 'quotes' &&
                        String(addressEditor.id) === String(quote.id);
                      return (
                        <div key={quote.id} className="order-card">
                          <div className="order-card-header">
                            <div className="order-meta">
                              <span className="order-code">Mã phiếu: #{quote.id}</span>
                              <span className="order-date">
                                <FiClock size={13} /> {formatRecordDate(quote)}
                              </span>
                            </div>
                            <span className={`order-status-badge ${getStatusClass(quoteStatus)}`}>
                              {isPendingQuote ? <FiClock size={13} /> : <FiCheckCircle size={13} />}{' '}
                              {quoteStatus}
                            </span>
                          </div>

                          <div className="customer-quote-body">
                            <div className="admin-quote-chips">
                              <span className="quote-meta-chip">
                                <FiTag size={13} /> Loại đồng phục:{' '}
                                <strong>{quote.category || 'Đồng phục'}</strong>
                              </span>
                              <span className="quote-meta-chip">
                                <FiPackage size={13} /> Số lượng dự kiến:{' '}
                                <strong>{quote.quantity || 1} áo</strong>
                              </span>
                              <span className="quote-meta-chip highlight">
                                {quote.discountPercent > 0
                                  ? `Ưu đãi dự kiến: -${quote.discountPercent}%`
                                  : 'Giá gốc xưởng trực tiếp'}
                              </span>
                            </div>

                            <div className="customer-quote-note">
                              <strong>Ghi chú yêu cầu:</strong>{' '}
                              {quote.notes || 'Không có ghi chú thêm'}
                            </div>
                          </div>

                          <div className="order-card-footer">
                            <div className="order-delivery-info">
                              <p>
                                <strong>Người yêu cầu:</strong>{' '}
                                {quote.fullName || currentUser.fullName} (
                                {quote.phone || currentUser.phone || 'Chưa có SĐT'})
                              </p>
                              <div className="order-address-line">
                                <span>
                                  <strong>Địa chỉ:</strong> {quote.address || 'Chưa cung cấp'}
                                </span>
                                {canModifyQuote && !isEditingThisQuote && (
                                  <button
                                    type="button"
                                    className="inline-edit-addr-trigger"
                                    onClick={() => openAddressEditor('quotes', quote.id, quote.address || '')}
                                    disabled={updatingKey === `quote-${quote.id}`}
                                  >
                                    <FiEdit3 size={12} /> Đổi địa chỉ
                                  </button>
                                )}
                              </div>
                              {isEditingThisQuote && renderInlineAddressEditor()}
                              {quote.userEmail && (
                                <p>
                                  <strong>Email tài khoản:</strong> {quote.userEmail}
                                </p>
                              )}
                            </div>

                            <div className="customer-quote-actions">
                              <div className="customer-quote-status-hint">
                                {quoteStatus === 'Hoàn thành'
                                  ? 'Xưởng đã hoàn tất tư vấn & gửi báo giá.'
                                  : quoteStatus === 'Đã xác nhận' || quoteStatus === 'Đã báo giá'
                                    ? 'Chuyên viên đã tiếp nhận và phản hồi qua Zalo/SĐT.'
                                    : quoteStatus === 'Đã hủy'
                                      ? 'Phiếu báo giá đã được hủy.'
                                      : 'Đang chờ chuyên viên THIEN OUTFITS liên hệ tư vấn.'}
                              </div>
                              <div className="order-btn-row">
                                {canModifyQuote && (
                                  <button
                                    type="button"
                                    className="cancel-order-btn"
                                    onClick={() => handleCancelQuote(quote.id)}
                                    disabled={updatingKey === `quote-${quote.id}`}
                                  >
                                    {updatingKey === `quote-${quote.id}` ? 'Đang xử lý...' : 'Hủy phiếu'}
                                  </button>
                                )}
                                <button
                                  type="button"
                                  className="delete-order-btn"
                                  onClick={() => handleDeleteQuote(quote.id)}
                                  disabled={updatingKey === `quote-${quote.id}`}
                                  title="Xóa phiếu báo giá khỏi lịch sử"
                                >
                                  <FiTrash2 size={16} />
                                </button>
                              </div>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </div>
      {renderConfirmModal()}
    </div>
  );
}

export default Profile;