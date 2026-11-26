import { useState, useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { FiSearch, FiShoppingBag, FiUser, FiMenu, FiX } from 'react-icons/fi';
import BrandLogo from './BrandLogo';
import QuoteModal from './QuoteModal';
import './Header.css';

function Header() {
  const [cartCount, setCartCount] = useState(() => {
    try {
      const cart = JSON.parse(localStorage.getItem('cart')) || [];
      return cart.reduce((sum, item) => sum + (Number(item.quantity) || 0), 0);
    } catch {
      return 0;
    }
  });
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [isQuoteModalOpen, setIsQuoteModalOpen] = useState(false);
  const [quoteInitialData, setQuoteInitialData] = useState({});
  const location = useLocation();

  const updateCartCount = () => {
    try {
      const cart = JSON.parse(localStorage.getItem('cart')) || [];
      const total = cart.reduce((sum, item) => sum + (Number(item.quantity) || 0), 0);
      setCartCount(total);
    } catch {
      setCartCount(0);
    }
  };

  useEffect(() => {
    window.addEventListener('cartUpdated', updateCartCount);
    window.addEventListener('storage', updateCartCount);

    const handleOpenQuoteModal = (e) => {
      setQuoteInitialData(e.detail || {});
      setIsQuoteModalOpen(true);
    };
    window.addEventListener('openQuoteModal', handleOpenQuoteModal);

    return () => {
      window.removeEventListener('cartUpdated', updateCartCount);
      window.removeEventListener('storage', updateCartCount);
      window.removeEventListener('openQuoteModal', handleOpenQuoteModal);
    };
  }, []);

  const navItems = [
    { label: 'Trang chủ', to: '/' },
    { label: 'Tất cả mẫu', to: '/san-pham' },
    { label: 'Áo lớp', to: '/san-pham?category=ao-lop' },
    { label: 'Công sở', to: '/san-pham?category=cong-so' },
    { label: 'Áo nhóm', to: '/san-pham?category=ao-nhom' },
    { label: 'Mẫu in', to: '/san-pham?category=mau-in' }
  ];

  const isNavActive = (itemTo) => {
    if (itemTo === '/') {
      return location.pathname === '/';
    }
    if (location.pathname !== '/san-pham') {
      return false;
    }

    const currentParams = new URLSearchParams(location.search);
    const currentCategory = currentParams.get('category');

    if (itemTo === '/san-pham') {
      return !currentCategory || currentCategory === 'all';
    }

    const itemUrl = new URL(itemTo, 'http://localhost');
    const targetCategory = itemUrl.searchParams.get('category');

    if (targetCategory === 'cong-so' || targetCategory === 'ao-cong-so') {
      return currentCategory === 'cong-so' || currentCategory === 'ao-cong-so';
    }

    return currentCategory === targetCategory;
  };

  const handleOrderCta = () => {
    setQuoteInitialData({});
    setIsQuoteModalOpen(true);
  };

  return (
    <>
      <header className="header-wrapper">
        <div className="header-main">
        <Link to="/" className="brand-header-link" aria-label="Trang chủ THIEN OUTFITS">
          <BrandLogo imgClassName="brand-logo-img" textClassName="logo-text" />
        </Link>

        <nav className="nav-desktop" aria-label="Điều hướng chính">
          {navItems.map((item) => (
            <Link
              key={item.to}
              to={item.to}
              className={`nav-link ${isNavActive(item.to) ? 'active' : ''}`}
            >
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="header-actions">
          <Link to="/tim-kiem" className="action-icon-btn action-search-btn" aria-label="Tìm kiếm">
            <FiSearch size={17} strokeWidth={1.5} />
          </Link>

          <Link to="/tai-khoan" className="action-icon-btn action-account-btn" aria-label="Tài khoản">
            <FiUser size={17} strokeWidth={1.5} />
          </Link>

          <Link to="/gio-hang" className="action-icon-btn action-cart-btn" aria-label="Giỏ hàng">
            <FiShoppingBag size={17} strokeWidth={1.5} />
            {cartCount > 0 && <span className="cart-badge">{cartCount}</span>}
          </Link>

          <button
            type="button"
            className="header-cta-btn"
            onClick={handleOrderCta}
          >
            Đặt may ngay
          </button>

          <button
            type="button"
            className="mobile-menu-btn"
            onClick={() => setMobileMenuOpen(true)}
            aria-label="Mở menu"
          >
            <FiMenu size={18} strokeWidth={1.5} />
          </button>
        </div>
      </div>

      {mobileMenuOpen && (
        <div className="drawer-overlay" onClick={() => setMobileMenuOpen(false)}>
          <div className="drawer-box" onClick={(e) => e.stopPropagation()}>
            <div className="drawer-header">
              <Link to="/" className="brand-header-link" onClick={() => setMobileMenuOpen(false)} aria-label="Trang chủ THIEN OUTFITS">
                <BrandLogo imgClassName="brand-logo-img" textClassName="logo-text" />
              </Link>
              <button
                type="button"
                className="drawer-close-btn"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Đóng menu"
              >
                <FiX size={18} strokeWidth={1.5} />
              </button>
            </div>
            <nav className="drawer-nav">
              {navItems.map((item) => (
                <Link
                  key={item.to}
                  to={item.to}
                  className={`drawer-link ${isNavActive(item.to) ? 'active' : ''}`}
                  onClick={() => setMobileMenuOpen(false)}
                >
                  {item.label}
                </Link>
              ))}
              <button
                type="button"
                className="drawer-cta-btn"
                onClick={() => {
                  setMobileMenuOpen(false);
                  handleOrderCta();
                }}
              >
                Đặt may ngay
              </button>
            </nav>
          </div>
        </div>
      )}
    </header>

    <QuoteModal
      isOpen={isQuoteModalOpen}
      onClose={() => setIsQuoteModalOpen(false)}
      initialData={quoteInitialData}
    />
  </>
  );
}

export default Header;