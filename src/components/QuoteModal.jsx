import { useState, useEffect, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { FiX, FiCheckCircle, FiSend } from 'react-icons/fi';
import { showToast } from '../utils/toast';
import './QuoteModal.css';

const VN_PHONE_REGEX = /^(0[3|5|7|8|9])+([0-9]{8})$/;
const ADMIN_QUOTE_BLOCK_MSG =
  'Tài khoản Quản trị viên không sử dụng tính năng gửi báo giá của khách hàng.';

const INITIAL_FORM_ERRORS = {
  fullName: '',
  phone: '',
  address: ''
};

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

function getDiscount(quantity) {
  const qty = Number(quantity) || 0;
  if (qty >= 100) return { percent: 25, label: 'Chiết khấu 25% + Tặng 1 áo GVCN/trưởng đoàn + Miễn phí ship toàn quốc' };
  if (qty >= 50) return { percent: 18, label: 'Chiết khấu 18% + Tặng cờ/nơ đồng phục + Miễn phí may mẫu' };
  if (qty >= 20) return { percent: 10, label: 'Chiết khấu 10% cho đơn đặt may tập thể từ 20 áo' };
  return { percent: 0, label: 'Giá gốc xưởng trực tiếp (Đặt từ 20 áo nhận thêm chiết khấu 10% - 25%)' };
}

function QuoteModal({ isOpen, onClose, initialData = {} }) {
  const [formData, setFormData] = useState({
    fullName: '',
    phone: '',
    address: '',
    category: 'Áo lớp',
    quantity: 30,
    notes: ''
  });

  const [loading, setLoading] = useState(false);
  const submitLockRef = useRef(false);
  const [submittedTicket, setSubmittedTicket] = useState(null);
  const [savedOffline, setSavedOffline] = useState(false);
  const [errors, setErrors] = useState(INITIAL_FORM_ERRORS);

  const handleResetAndClose = useCallback(() => {
    submitLockRef.current = false;
    setLoading(false);
    setSubmittedTicket(null);
    setSavedOffline(false);
    setErrors(INITIAL_FORM_ERRORS);
    setFormData({
      fullName: '',
      phone: '',
      address: '',
      category: 'Áo lớp',
      quantity: 30,
      notes: ''
    });
    onClose();
  }, [onClose]);

  useEffect(() => {
    if (isOpen) {
      submitLockRef.current = false;
      setSubmittedTicket(null);
      setSavedOffline(false);
      setErrors(INITIAL_FORM_ERRORS);
      const loggedUser = getLoggedInUserFromStorage();
      const prefillName = initialData.fullName || loggedUser?.fullName || loggedUser?.name || '';
      const rawPhone = initialData.phone || loggedUser?.phone || '';
      const cleanPhone = String(rawPhone).replace(/\D/g, '').slice(0, 10);
      const prefillAddress = initialData.address || loggedUser?.address || '';
      setFormData(prev => ({
        ...prev,
        fullName: prefillName,
        phone: cleanPhone || '',
        address: prefillAddress,
        category: initialData.category || prev.category || 'Áo lớp'
      }));
    }
  }, [isOpen, initialData]);

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && isOpen && !loading) {
        handleResetAndClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, loading, handleResetAndClose]);

  if (!isOpen) return null;

  const isAdminAccount = getLoggedInUserFromStorage()?.role === 'admin';
  const discountInfo = getDiscount(formData.quantity);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (loading || submitLockRef.current) return;

    const loggedUser = getLoggedInUserFromStorage();
    if (loggedUser?.role === 'admin') {
      showToast(ADMIN_QUOTE_BLOCK_MSG, 'warning');
      return;
    }

    const cleanFullName = formData.fullName.trim();
    const cleanPhone = formData.phone.trim();
    const cleanAddress = formData.address.trim();

    const nextErrors = {
      fullName: cleanFullName ? '' : 'Vui lòng nhập họ tên, tên lớp hoặc công ty.',
      phone: !cleanPhone
        ? 'Vui lòng nhập số điện thoại liên hệ.'
        : !VN_PHONE_REGEX.test(cleanPhone)
          ? 'Số điện thoại không hợp lệ (10 số, bắt đầu 03, 05, 07, 08, 09).'
          : '',
      address: cleanAddress ? '' : 'Vui lòng nhập địa chỉ nhận hàng / giao áo.'
    };

    if (nextErrors.fullName || nextErrors.phone || nextErrors.address) {
      setErrors(nextErrors);
      return;
    }
    setErrors(INITIAL_FORM_ERRORS);

    submitLockRef.current = true;
    setLoading(true);
    const userId = loggedUser?.id ? String(loggedUser.id).trim() : '';
    const userEmail = loggedUser?.email ? String(loggedUser.email).trim() : '';
    const userPhone = loggedUser?.phone
      ? String(loggedUser.phone).replace(/\D/g, '').trim()
      : '';

    const ticketId = 'BG-' + Math.floor(1000 + Math.random() * 9000);
    const newQuote = {
      id: ticketId,
      createdAt: new Date().toISOString(),
      createdDate: new Date().toLocaleString('vi-VN'),
      ...(userId ? { userId } : {}),
      ...(userEmail ? { userEmail } : {}),
      ...(userPhone ? { userPhone } : {}),
      fullName: formData.fullName.trim() || 'Khách hàng',
      phone: cleanPhone,
      address: cleanAddress,
      category: formData.category,
      quantity: Number(formData.quantity) || 1,
      discountPercent: discountInfo.percent,
      notes: formData.notes.trim(),
      status: 'Đang xử lý'
    };

    let serverSaved = false;
    let canonicalQuote = newQuote;

    try {
      const response = await fetch('http://localhost:3000/quotes', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(newQuote)
      });

      if (!response.ok) {
        throw new Error('API server returned error');
      }
      const savedData = await response.json().catch(() => null);
      if (savedData && savedData.id) {
        canonicalQuote = { ...newQuote, ...savedData };
      }
      serverSaved = true;
    } catch {
      serverSaved = false;
      canonicalQuote = newQuote;
    }

    try {
      const localQuotes = JSON.parse(localStorage.getItem('quotes')) || [];
      const deduped = localQuotes.filter(
        (q) => String(q.id) !== String(canonicalQuote.id)
      );
      localStorage.setItem('quotes', JSON.stringify([canonicalQuote, ...deduped]));
    } catch {}

    window.dispatchEvent(new Event('quotesUpdated'));
    setSavedOffline(!serverSaved);
    setSubmittedTicket(canonicalQuote);
    setLoading(false);
    submitLockRef.current = false;

    if (serverSaved) {
      showToast(
        `Gửi báo giá thành công! Mã phiếu: #${canonicalQuote.id} • Thời gian: ${canonicalQuote.createdDate}`,
        'success',
        6000
      );
    } else {
      showToast(
        `Chưa kết nối được http://localhost:3000 — Đã lưu tạm Mã phiếu: #${canonicalQuote.id} (${canonicalQuote.createdDate})`,
        'warning',
        6000
      );
    }
  };

  const modalContent = (
    <div
      className="quote-modal-overlay"
      onClick={() => {
        if (!loading) handleResetAndClose();
      }}
    >
      <div className="quote-modal-box" onClick={(e) => e.stopPropagation()}>
        <button
          type="button"
          className="quote-modal-close"
          disabled={loading}
          onClick={handleResetAndClose}
          aria-label="Đóng cửa sổ"
        >
          <FiX size={20} />
        </button>

        {submittedTicket ? (
          <div className="quote-success-view">
            <div className="quote-success-icon">
              <FiCheckCircle size={52} />
            </div>
            <span className="quote-badge-tag">
              {savedOffline ? 'ĐÃ LƯU PHIẾU DỰ PHÒNG' : 'GỬI YÊU CẦU THÀNH CÔNG'}
            </span>
            <h2 className="quote-success-title">
              {savedOffline
                ? 'ĐÃ GHI NHẬN PHIẾU BÁO GIÁ CỤC BỘ'
                : 'XƯỞNG ĐÃ TIẾP NHẬN PHIẾU BÁO GIÁ!'}
            </h2>
            {savedOffline && (
              <p className="quote-offline-warning">
                Máy chủ http://localhost:3000 chưa phản hồi — Dữ liệu được lưu tạm trên trình duyệt.
              </p>
            )}
            <div className="quote-ticket-chip">
              Mã phiếu: <strong>#{submittedTicket.id}</strong>
            </div>

            <div className="quote-summary-card">
              <div className="quote-summary-row">
                <span>Thời gian gửi:</span>
                <strong>{submittedTicket.createdDate || 'Vừa gửi'}</strong>
              </div>
              <div className="quote-summary-row">
                <span>Người yêu cầu:</span>
                <strong>{submittedTicket.fullName}</strong>
              </div>
              <div className="quote-summary-row">
                <span>Số điện thoại / Zalo:</span>
                <strong>{submittedTicket.phone}</strong>
              </div>
              {submittedTicket.address && (
                <div className="quote-summary-row">
                  <span>Địa chỉ nhận hàng:</span>
                  <strong>{submittedTicket.address}</strong>
                </div>
              )}
              <div className="quote-summary-row">
                <span>Danh mục:</span>
                <strong>{submittedTicket.category}</strong>
              </div>
              <div className="quote-summary-row">
                <span>Số lượng dự kiến:</span>
                <strong>{submittedTicket.quantity} áo</strong>
              </div>
              {submittedTicket.discountPercent > 0 && (
                <div className="quote-summary-row highlight">
                  <span>Mức chiết khấu áp dụng:</span>
                  <strong>Chiết khấu {submittedTicket.discountPercent}%</strong>
                </div>
              )}
            </div>

            <p className="quote-success-note">
              Chuyên viên thiết kế THIEN OUTFITS sẽ liên hệ Zalo gửi mẫu demo 3D và báo giá chi tiết trong vòng <strong>30 phút</strong>.
            </p>

            <button
              type="button"
              className="quote-btn-primary"
              onClick={handleResetAndClose}
            >
              Hoàn tất & Tiếp tục xem mẫu
            </button>
          </div>
        ) : (
          <div>
            <div className="quote-modal-header">
              <span className="quote-badge-tag">DỊCH VỤ SẢN XUẤT THEO YÊU CẦU</span>
              <h2 className="quote-modal-title">Yêu Cầu Thiết Kế & Báo Giá Nhanh</h2>
            </div>

            <form onSubmit={handleSubmit} className="quote-modal-form" noValidate>
              <div className="quote-form-grid">
                <div className="quote-form-group">
                  <label htmlFor="quote-fullname">Họ tên / Lớp / Công ty *</label>
                  <input
                    id="quote-fullname"
                    type="text"
                    required
                    aria-invalid={Boolean(errors.fullName)}
                    className={errors.fullName ? 'has-error' : ''}
                    placeholder="Ví dụ: Lớp 12A1 hoặc Cty Tân Phát"
                    value={formData.fullName}
                    onChange={(e) => {
                      setFormData({ ...formData, fullName: e.target.value });
                      if (errors.fullName) {
                        setErrors(prev => ({ ...prev, fullName: '' }));
                      }
                    }}
                  />
                  {errors.fullName && <span className="field-error-msg">{errors.fullName}</span>}
                </div>

                <div className="quote-form-group">
                  <label htmlFor="quote-phone">Số điện thoại / Zalo *</label>
                  <input
                    id="quote-phone"
                    type="tel"
                    required
                    maxLength={10}
                    aria-invalid={Boolean(errors.phone)}
                    className={errors.phone ? 'has-error' : ''}
                    placeholder="09xx xxx xxx (10 số)"
                    value={formData.phone}
                    onInput={(e) => {
                      e.target.value = e.target.value.replace(/\D/g, '').slice(0, 10);
                    }}
                    onChange={(e) => {
                      const val = e.target.value.replace(/\D/g, '').slice(0, 10);
                      setFormData({ ...formData, phone: val });
                      if (errors.phone) {
                        setErrors(prev => ({ ...prev, phone: '' }));
                      }
                    }}
                  />
                  {errors.phone && <span className="field-error-msg">{errors.phone}</span>}
                </div>
              </div>

              <div className="quote-form-grid">
                <div className="quote-form-group">
                  <label>Loại đồng phục cần may</label>
                  <select
                    value={formData.category}
                    onChange={(e) => setFormData({ ...formData, category: e.target.value })}
                  >
                    <option value="Áo lớp">Áo lớp (Oversize / Polo / Tie-Dye)</option>
                    <option value="Công sở">Công sở (Polo doanh nghiệp / Sơ mi)</option>
                    <option value="Áo nhóm">Áo nhóm & Gia đình (Team Building / Du lịch)</option>
                    <option value="In/Thêu">Dịch vụ In lụa & Thêu vi tính</option>
                  </select>
                </div>

                <div className="quote-form-group">
                  <label>Số lượng dự kiến (Áo)</label>
                  <input
                    type="number"
                    min="1"
                    max="10000"
                    value={formData.quantity}
                    onChange={(e) => setFormData({ ...formData, quantity: Math.max(1, parseInt(e.target.value) || 1) })}
                  />
                </div>
              </div>

              <div className="quote-form-group">
                <label htmlFor="quote-address">Địa chỉ nhận hàng / giao áo *</label>
                <input
                  id="quote-address"
                  type="text"
                  required
                  aria-invalid={Boolean(errors.address)}
                  className={errors.address ? 'has-error' : ''}
                  placeholder="Số nhà, đường, phường/xã, quận/huyện, tỉnh/thành phố..."
                  value={formData.address}
                  onChange={(e) => {
                    setFormData({ ...formData, address: e.target.value });
                    if (errors.address) {
                      setErrors(prev => ({ ...prev, address: '' }));
                    }
                  }}
                />
                {errors.address && <span className="field-error-msg">{errors.address}</span>}
              </div>

              <div className="quote-form-group">
                <label>Ghi chú chi tiết (Màu sắc, slogan, ngày cần áo...)</label>
                <textarea
                  rows="2"
                  placeholder="Ví dụ: Cần phối màu xanh Navy viền trắng, in logo trước ngực và slogan sau lưng..."
                  value={formData.notes}
                  onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                />
              </div>

              {isAdminAccount && (
                <p className="quote-offline-warning" role="alert">
                  {ADMIN_QUOTE_BLOCK_MSG}
                </p>
              )}

              <button
                type="submit"
                className="quote-btn-primary"
                disabled={loading}
              >
                <FiSend size={16} />
                {loading ? 'Đang gửi thông tin...' : 'GỬI YÊU CẦU BÁO GIÁ'}
              </button>
            </form>
          </div>
        )}
      </div>
    </div>
  );

  return typeof document !== 'undefined'
    ? createPortal(modalContent, document.body)
    : modalContent;
}

export default QuoteModal;
