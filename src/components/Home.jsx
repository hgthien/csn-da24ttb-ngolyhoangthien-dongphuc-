import { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  FiShield,
  FiTruck,
  FiHeadphones,
  FiRefreshCw,
  FiCheck,
  FiArrowRight,
  FiLayers,
  FiAlertTriangle,
  FiZap
} from 'react-icons/fi';
import { defaultProducts } from '../data/productsData';
import ProductDetailModal from './ProductDetailModal';
import { getProductRatingSummary, useReviewsVersion } from '../utils/reviews';
import {
  FLASH_SALE_ITEMS,
  FEATURED_PRODUCT_SPECS,
  getBaseProductPrice,
  getProductPricing,
  getProductStock,
  applyStockUpdatesToProducts,
  buildFlashSaleItem,
  buildModalProductWithPricing
} from '../utils/flashSale';
import { showToast } from '../utils/toast';
import './Home.css';

function getDailyFlashCountdown() {
  const now = new Date();
  const endOfDay = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() + 1,
    0,
    0,
    0,
    0
  );
  let diffSeconds = Math.floor((endOfDay.getTime() - now.getTime()) / 1000);
  if (diffSeconds <= 0) {
    diffSeconds = 86400;
  }
  return {
    hours: Math.floor(diffSeconds / 3600),
    mins: Math.floor((diffSeconds % 3600) / 60),
    secs: diffSeconds % 60
  };
}

function Home() {
  const [activeTab, setActiveTab] = useState('all');
  const [timeLeft, setTimeLeft] = useState({ days: 18, hours: 6, mins: 42, secs: 15 });
  const [flashTimeLeft, setFlashTimeLeft] = useState(getDailyFlashCountdown);
  const [catalogProducts, setCatalogProducts] = useState(defaultProducts);
  const [isLoadingCatalog, setIsLoadingCatalog] = useState(false);
  const [apiOffline, setApiOffline] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState(null);
  useReviewsVersion();

  const fetchCatalogProducts = useCallback((isManualRetry = false) => {
    setIsLoadingCatalog(true);
    fetch('http://localhost:3000/products')
      .then((res) => {
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return res.json();
      })
      .then((data) => {
        const list = Array.isArray(data) ? data : data.products || [];
        setApiOffline(false);
        if (list.length > 0) {
          setCatalogProducts(list);
        }
        if (isManualRetry) {
          showToast('Đã kết nối máy chủ và đồng bộ lại mẫu đồng phục!', 'success');
        }
      })
      .catch(() => {
        setApiOffline(true);
        showToast('Không kết nối được http://localhost:3000 — Đang hiển thị mẫu mặc định.', 'warning');
      })
      .finally(() => {
        setIsLoadingCatalog(false);
      });
  }, []);

  useEffect(() => {
    fetchCatalogProducts(false);

    const handleProductsUpdated = (event) => {
      const updatedStocks = event?.detail?.updatedStocks;
      if (updatedStocks) {
        setCatalogProducts((prev) => applyStockUpdatesToProducts(prev, updatedStocks));
      }
      fetchCatalogProducts(false);
    };
    window.addEventListener('productsUpdated', handleProductsUpdated);
    return () => window.removeEventListener('productsUpdated', handleProductsUpdated);
  }, [fetchCatalogProducts]);

  useEffect(() => {
    const timer = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev.secs > 0) return { ...prev, secs: prev.secs - 1 };
        if (prev.mins > 0) return { ...prev, mins: prev.mins - 1, secs: 59 };
        if (prev.hours > 0) return { ...prev, hours: prev.hours - 1, mins: 59, secs: 59 };
        return { ...prev, days: Math.max(0, prev.days - 1), hours: 23, mins: 59, secs: 59 };
      });
      setFlashTimeLeft(getDailyFlashCountdown());
    }, 1000);

    if (window.location.hash === '#tu-van') {
      setTimeout(() => {
        const el = document.getElementById('tu-van');
        if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 150);
    }

    return () => clearInterval(timer);
  }, []);

  const categories = [
    { label: 'Áo lớp', image: '/images/cat-aolop.jpg', link: '/san-pham?category=ao-lop' },
    { label: 'Công sở', image: '/images/cat-congso.jpg', link: '/san-pham?category=cong-so' },
    { label: 'Áo nhóm', image: '/images/cat-giadinh.jpg', link: '/san-pham?category=ao-nhom' },
    { label: 'Mẫu in', image: '/images/sp2.jpg', link: '/san-pham?category=mau-in' }
  ];

  const featuredProducts = FEATURED_PRODUCT_SPECS.map((spec) => {
    const canonicalProduct =
      catalogProducts.find((p) => String(p.id) === spec.id) ||
      defaultProducts.find((p) => String(p.id) === spec.id);
    if (!canonicalProduct) return null;
    return {
      ...canonicalProduct,
      price: getBaseProductPrice(canonicalProduct),
      filterTab: spec.filterTab,
      catLabel: spec.catLabel
    };
  }).filter(Boolean);

  const filteredProducts =
    activeTab === 'all'
      ? featuredProducts
      : featuredProducts.filter((item) => item.filterTab === activeTab);

  const flashSaleProducts = FLASH_SALE_ITEMS.map((cfg, idx) => {
    const matchedProduct =
      catalogProducts.find((p) => String(p.id) === String(cfg.id)) ||
      catalogProducts[idx] ||
      defaultProducts.find((p) => String(p.id) === String(cfg.id));
    return matchedProduct ? buildFlashSaleItem(matchedProduct, cfg, catalogProducts) : null;
  }).filter(Boolean);

  const fabrics = [
    {
      title: 'Cotton 100% 250gsm',
      tag: 'Áo lớp & gia đình',
      desc: 'Sợi bông tự nhiên thoáng khí, thấm hút mồ hôi tốt và giữ cổ áo bo rib đứng dáng sau nhiều lần giặt.'
    },
    {
      title: 'Cá sấu Poly Thái',
      tag: 'Đồng phục công sở',
      desc: 'Mắt dệt Pique chống nhăn, bề mặt mịn nhẹ, giữ màu bền trên 3 năm và ăn chỉ sắc nét khi thêu vi tính.'
    },
    {
      title: 'Thun lạnh thể thao',
      tag: 'Áo Jersey & sự kiện',
      desc: 'Trọng lượng nhẹ 180gsm, thoát nhiệt nhanh và hỗ trợ in chuyển nhiệt toàn thân không bong tróc.'
    }
  ];

  const pad = (n) => String(n).padStart(2, '0');

  return (
    <div className="home-wrapper">
      <section className="hero-section">
        <div className="container hero-grid">
          <div className="hero-copy">
            <h1 className="hero-title">
              Định hình phong cách đồng phục
            </h1>
            <p className="hero-desc">
              Thiết kế và sản xuất trực tiếp áo lớp Oversize, Polo doanh nghiệp và áo nhóm gia đình với vải Cotton 250gsm, chuẩn form và giá gốc tại xưởng.
            </p>

            <div className="hero-actions">
              <Link to="/san-pham" className="btn-solid">
                Xem bộ sưu tập
              </Link>
              <Link to="/tim-kiem" className="btn-outline">
                Tra cứu mẫu
              </Link>
            </div>

            <div className="hero-mini-perks">
              <div className="mini-perk">
                <FiRefreshCw size={16} strokeWidth={1.5} />
                <span>Miễn phí mẫu 3D</span>
              </div>
              <div className="mini-perk">
                <FiLayers size={16} strokeWidth={1.5} />
                <span>Cotton 100% 250gsm</span>
              </div>
              <div className="mini-perk">
                <FiTruck size={16} strokeWidth={1.5} />
                <span>Giao hàng toàn quốc</span>
              </div>
            </div>
          </div>

          <div className="hero-arch-collage">
            <div className="arch-card arch-left">
              <img src="/images/cat-aolop.jpg" alt="Đồng phục áo lớp" />
            </div>
            <div className="arch-card arch-center">
              <img src="/images/sp2.jpg" alt="Mẫu áo Polo lớp 12C5" />
            </div>
            <div className="arch-card arch-right">
              <img src="/images/cat-congso.jpg" alt="Đồng phục công sở" />
            </div>

            <div className="collage-chip chip-top">
              <FiCheck size={14} strokeWidth={1.5} />
              <span>Bảo hành in thêu 12 tháng</span>
            </div>
            <div className="collage-chip chip-bottom">
              <span>Giá sỉ trực tiếp từ 125.000đ</span>
            </div>
          </div>
        </div>
      </section>

      <section className="trust-band">
        <div className="container trust-grid">
          <div className="trust-item">
            <FiShield size={18} strokeWidth={1.5} />
            <h3>Bảo hành in thêu</h3>
            <p>Đổi mới miễn phí trong 12 tháng nếu mực in hoặc chỉ thêu lỗi</p>
          </div>
          <div className="trust-item">
            <FiTruck size={18} strokeWidth={1.5} />
            <h3>Giao hàng nhanh</h3>
            <p>Đóng gói tiêu chuẩn và giao tận nơi cho lớp, công ty toàn quốc</p>
          </div>
          <div className="trust-item">
            <FiHeadphones size={18} strokeWidth={1.5} />
            <h3>Tư vấn thiết kế 24/7</h3>
            <p>Lên bản vẽ phối màu và vị trí logo 3D miễn phí trong 24 giờ</p>
          </div>
          <div className="trust-item">
            <FiRefreshCw size={18} strokeWidth={1.5} />
            <h3>Đổi size linh hoạt</h3>
            <p>Hỗ trợ đổi kích cỡ chuẩn form người Việt từ S đến 3XL</p>
          </div>
        </div>
      </section>

      <section className="section-block section-categories">
        <div className="container">
          <div className="section-heading-center">
            <h2>Danh mục đồng phục</h2>
            <p>Từ áo lớp năng động đến Polo công sở chuẩn form doanh nghiệp</p>
          </div>

          <div className="categories-grid">
            {categories.map((cat) => (
              <Link key={cat.label} to={cat.link} className="category-portrait-card">
                <img src={cat.image} alt={cat.label} />
                <span className="category-pill-label">{cat.label}</span>
              </Link>
            ))}
          </div>
        </div>
      </section>

      <section className="offer-band" id="tu-van">
        <div className="container offer-grid">
          <div className="offer-copy">
            <h2>Chiết khấu 25% cho đơn đặt may tập thể</h2>
            <p>
              Áp dụng cho đơn hàng áo lớp, câu lạc bộ và đồng phục công ty đặt trực tiếp tại xưởng THIEN OUTFITS kèm miễn phí thiết kế mẫu 3D.
            </p>

            <div className="countdown-row" aria-label="Thời gian ưu đãi">
              <div className="countdown-box">
                <strong>{pad(timeLeft.days)}</strong>
                <span>Ngày</span>
              </div>
              <div className="countdown-box">
                <strong>{pad(timeLeft.hours)}</strong>
                <span>Giờ</span>
              </div>
              <div className="countdown-box">
                <strong>{pad(timeLeft.mins)}</strong>
                <span>Phút</span>
              </div>
              <div className="countdown-box">
                <strong>{pad(timeLeft.secs)}</strong>
                <span>Giây</span>
              </div>
            </div>

            <form
              className="offer-quick-form"
              noValidate
              onSubmit={(e) => {
                e.preventDefault();
                const input = e.target.elements.phoneOrEmail;
                const cleanPhone = (input?.value || '').replace(/\D/g, '').slice(0, 10);
                if (!/^(0[3|5|7|8|9])+([0-9]{8})$/.test(cleanPhone)) {
                  showToast(
                    'Vui lòng nhập số điện thoại hợp lệ (10 chữ số, bắt đầu bằng 03, 05, 07, 08, 09)',
                    'error'
                  );
                  return;
                }
                window.dispatchEvent(new CustomEvent('openQuoteModal', {
                  detail: { phone: cleanPhone }
                }));
                if (input) input.value = '';
              }}
            >
              <input
                type="tel"
                name="phoneOrEmail"
                maxLength={10}
                placeholder="Số điện thoại nhận báo giá (10 số)..."
                onInput={(e) => {
                  e.target.value = e.target.value.replace(/\D/g, '').slice(0, 10);
                }}
                required
              />
              <button type="submit" className="btn-solid">
                Gửi yêu cầu báo giá
              </button>
            </form>

            <Link to="/san-pham" className="btn-outline">
              Xem bảng giá ưu đãi
            </Link>
          </div>

          <div className="offer-visual">
            <img src="/images/sp5.jpg" alt="Mẫu áo Polo công sở ưu đãi" />
          </div>
        </div>
      </section>

      <div className="editorial-ribbon" aria-hidden="true">
        <div className="container ribbon-inner">
          <span>Xưởng may trực tiếp THIEN OUTFITS</span>
          <span className="ribbon-sep">/</span>
          <span>Vải Cotton 250gsm & Cá sấu Poly</span>
          <span className="ribbon-sep">/</span>
          <span>Thiết kế mẫu 3D miễn phí</span>
          <span className="ribbon-sep">/</span>
          <span>Bảo hành 12 tháng</span>
        </div>
      </div>

      <section className="section-block section-collection">
        <div className="container">
          <div className="section-heading-center">
            <h2>Bộ sưu tập theo nhu cầu</h2>
            <p>Hai dòng sản phẩm được đặt may nhiều nhất tại xưởng THIEN OUTFITS</p>
          </div>

          <div className="collection-duo-grid">
            <Link to="/san-pham?category=cong-so" className="duo-card">
              <img src="/images/cat-congso.jpg" alt="Đồng phục công sở" />
              <span className="category-pill-label">Đồng phục công sở</span>
            </Link>
            <Link to="/san-pham?category=ao-lop" className="duo-card">
              <img src="/images/cat-aolop.jpg" alt="Áo lớp Oversize" />
              <span className="category-pill-label">Áo lớp Oversize</span>
            </Link>
          </div>
        </div>
      </section>

      <section className="section-block section-border-top section-flash-sale" id="flash-sale">
        <div className="container">
          <div className="flash-sale-header">
            <div className="flash-sale-title-col">
              <span className="flash-sale-pill">
                <FiZap size={13} /> FLASH SALE
              </span>
              <h2>ƯU ĐÃI ĐẶT MAY TRONG NGÀY</h2>
              <p>Áp dụng giá sỉ trực tiếp giới hạn suất đặt mỗi ngày tại xưởng</p>
            </div>

            <div className="flash-sale-right-col">
              <div className="flash-countdown-group" aria-label="Thời gian còn lại của Flash Sale hôm nay">
                <span className="flash-countdown-label">Kết thúc sau:</span>
                <div className="flash-timer-boxes">
                  <span className="flash-timer-unit">{pad(flashTimeLeft.hours)}</span>
                  <span className="flash-timer-sep">:</span>
                  <span className="flash-timer-unit">{pad(flashTimeLeft.mins)}</span>
                  <span className="flash-timer-sep">:</span>
                  <span className="flash-timer-unit">{pad(flashTimeLeft.secs)}</span>
                </div>
              </div>

              <Link to="/san-pham" className="text-link-arrow">
                Xem tất cả mẫu <FiArrowRight size={16} strokeWidth={1.5} />
              </Link>
            </div>
          </div>

          {apiOffline && (
            <div className="home-api-notice" role="status">
              <div className="home-api-notice-text">
                <FiAlertTriangle size={15} />
                <span>
                  Chưa kết nối được json-server (http://localhost:3000) — Đang hiển thị dữ liệu mẫu mặc định.
                </span>
              </div>
              <button
                type="button"
                className="home-retry-btn"
                onClick={() => fetchCatalogProducts(true)}
                disabled={isLoadingCatalog}
              >
                <FiRefreshCw size={13} className={isLoadingCatalog ? 'spin' : ''} />
                <span>{isLoadingCatalog ? 'Đang tải lại...' : 'Thử tải lại'}</span>
              </button>
            </div>
          )}

          <div className="flash-sale-grid">
            {flashSaleProducts.map((item) => {
              const stock = getProductStock(item, catalogProducts);
              const isOutOfStock = stock <= 0;
              const openFlashProduct = () => {
                setSelectedProduct(buildModalProductWithPricing(item));
              };

              return (
                <div key={`flash-${item.id}`} className="flash-sale-card">
                  <div
                    className="flash-sale-img-wrap"
                    role="button"
                    tabIndex={0}
                    onClick={openFlashProduct}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        openFlashProduct();
                      }
                    }}
                  >
                    <span className="flash-sale-discount-badge">-{item.discountPercent}%</span>
                    <img src={item.image} alt={item.name} />
                  </div>

                  <div className="flash-sale-body">
                    <span className="flash-sale-cat">{item.category}</span>
                    <h3
                      className="flash-sale-title"
                      onClick={openFlashProduct}
                    >
                      {item.name}
                    </h3>

                    {(() => {
                      const rating = getProductRatingSummary(item.id);
                      return (
                        <div className="card-meta-status-row">
                          <div className="product-rating-line" aria-label={`Đánh giá ${rating.displayAvg} sao, ${rating.count} lượt`}>
                            <span className="rating-star-icon">★</span>
                            <strong className="rating-avg-num">{rating.displayAvg}</strong>
                            <span className="rating-count-text">({rating.count})</span>
                          </div>
                          <span className={`card-stock-tag ${isOutOfStock ? 'out' : ''}`}>
                            {isOutOfStock ? 'Hết hàng' : `Còn ${stock}`}
                          </span>
                        </div>
                      );
                    })()}

                    <div className="flash-sale-prices">
                      <strong className="flash-price-now">
                        {item.salePrice.toLocaleString('vi-VN')} đ
                      </strong>
                      <span className="flash-price-old">
                        {item.originalPrice.toLocaleString('vi-VN')} đ
                      </span>
                    </div>

                    <div className="flash-progress-box">
                      <div className="flash-progress-track">
                        <div
                          className="flash-progress-fill"
                          style={{ width: `${item.progressPercent}%` }}
                        />
                      </div>
                      <span className="flash-progress-label">
                        Đã đặt {item.claimedSlots}/{item.totalSlots} suất
                      </span>
                    </div>

                    <button
                      type="button"
                      className={`flash-sale-cta ${isOutOfStock ? 'is-out' : ''}`}
                      onClick={openFlashProduct}
                    >
                      {isOutOfStock ? 'Hết hàng • Xem chi tiết' : 'Chọn size / Đặt ưu đãi'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      <section className="section-block section-border-top section-featured-products">
        <div className="container">
          <div className="section-heading-row">
            <div>
              <h2>Mẫu đồng phục nổi bật</h2>
              <p>Hình ảnh thực tế chụp tại xưởng, giữ nguyên form và màu vải</p>
            </div>
            <div className="filter-group">
              {[
                { key: 'all', label: 'Tất cả' },
                { key: 'ao-lop', label: 'Áo lớp' },
                { key: 'ao-cong-so', label: 'Công sở' },
                { key: 'ao-nhom', label: 'Áo nhóm' }
              ].map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  className={`filter-btn ${activeTab === tab.key ? 'active' : ''}`}
                  onClick={() => setActiveTab(tab.key)}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="home-product-grid">
            {filteredProducts.map((item) => {
              const pricing = getProductPricing(item);
              const stock = getProductStock(item, catalogProducts);
              const isOutOfStock = stock <= 0;
              const rating = getProductRatingSummary(item.id);

              const openHomeProduct = () => {
                const { filterTab: _ft, catLabel: _cl, ...canonicalFields } = item;
                setSelectedProduct(
                  buildModalProductWithPricing({
                    ...canonicalFields,
                    material:
                      item.material ||
                      'Vải Cotton 100% 250gsm hoặc Cá sấu Poly Thái đứng form, thoáng mát.',
                    printTech:
                      item.printTech ||
                      'In lụa Plastisol / In PET chuyển nhiệt / Thêu vi tính sắc nét.',
                    minOrder:
                      item.minOrder ||
                      'Nhận đặt may từ 10 áo trở lên, hỗ trợ thiết kế 3D miễn phí.',
                    sizes: item.sizes || ['S', 'M', 'L', 'XL', '2XL', 'Oversize']
                  })
                );
              };

              return (
                <div
                  key={item.id}
                  role="button"
                  tabIndex={0}
                  className="minimal-prod-card"
                  onClick={openHomeProduct}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      openHomeProduct();
                    }
                  }}
                >
                  <div className="minimal-prod-img">
                    {pricing.isFlashSale && (
                      <span className="flash-sale-discount-badge">-{pricing.discountPercent}%</span>
                    )}
                    <img src={item.image} alt={item.name} />
                  </div>
                  <div className="minimal-prod-body">
                    <span className="minimal-prod-cat">{item.catLabel}</span>
                    <h3>{item.name}</h3>
                    <div className="card-meta-status-row">
                      <div className="product-rating-line" aria-label={`Đánh giá ${rating.displayAvg} sao, ${rating.count} lượt`}>
                        <span className="rating-star-icon">★</span>
                        <strong className="rating-avg-num">{rating.displayAvg}</strong>
                        <span className="rating-count-text">({rating.count})</span>
                      </div>
                      <span className={`card-stock-tag ${isOutOfStock ? 'out' : ''}`}>
                        {isOutOfStock ? 'Hết hàng' : `Còn ${stock}`}
                      </span>
                    </div>
                    <div className="minimal-prod-footer">
                      <div className="minimal-prod-price-group">
                        <div className="minimal-prod-price">
                          {pricing.finalPrice.toLocaleString('vi-VN')} đ
                        </div>
                        {pricing.isFlashSale && (
                          <span className="minimal-prod-price-old">
                            {pricing.originalPrice.toLocaleString('vi-VN')} đ
                          </span>
                        )}
                      </div>
                      <span className={`minimal-prod-btn ${isOutOfStock ? 'is-out' : ''}`}>
                        {isOutOfStock ? 'Hết hàng' : 'Chọn size'}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      <section className="section-block section-border-top section-fabrics">
        <div className="container">
          <div className="section-heading-row">
            <div>
              <h2>Chất liệu vải chuẩn xưởng</h2>
              <p>Ba dòng vải chủ lực được tuyển chọn cho từng mục đích sử dụng</p>
            </div>
            <Link to="/san-pham" className="text-link-arrow">
              Xem tất cả mẫu <FiArrowRight size={16} strokeWidth={1.5} />
            </Link>
          </div>

          <div className="fabric-cards-grid">
            {fabrics.map((fab) => (
              <div key={fab.title} className="fabric-minimal-card">
                <span className="fabric-meta">{fab.tag}</span>
                <h3>{fab.title}</h3>
                <p>{fab.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <ProductDetailModal
        product={selectedProduct}
        onClose={() => setSelectedProduct(null)}
      />
    </div>
  );
}

export default Home;