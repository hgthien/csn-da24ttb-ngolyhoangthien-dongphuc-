import { useState, useEffect, useCallback, useRef } from 'react';
import { Link } from 'react-router-dom';
import {
  FiSearch,
  FiX,
  FiAlertTriangle,
  FiRefreshCw,
  FiArrowRight,
  FiRotateCcw,
  FiChevronDown,
  FiCheck
} from 'react-icons/fi';
import { defaultProducts } from '../data/productsData';
import ProductDetailModal from './ProductDetailModal';
import { getProductRatingSummary, useReviewsVersion } from '../utils/reviews';
import {
  getProductPricing,
  getProductStock,
  applyStockUpdatesToProducts,
  buildModalProductWithPricing
} from '../utils/flashSale';
import { showToast } from '../utils/toast';
import './Search.css';

const CATEGORY_OPTIONS = [
  { value: 'all', label: 'Tất cả danh mục' },
  { value: 'Áo Lớp', label: 'Áo lớp' },
  { value: 'Áo Công Sở', label: 'Công sở' },
  { value: 'Áo Nhóm - Gia Đình', label: 'Áo nhóm' },
  { value: 'Mẫu In', label: 'Mẫu in' }
];

const PRICE_OPTIONS = [
  { value: 'all', label: 'Tất cả mức giá' },
  { value: 'under150', label: 'Dưới 150.000đ' },
  { value: '150to170', label: '150.000đ – 170.000đ' },
  { value: 'over170', label: 'Trên 170.000đ' }
];

const SORT_OPTIONS = [
  { value: 'default', label: 'Nổi bật' },
  { value: 'price-asc', label: 'Giá thấp đến cao' },
  { value: 'price-desc', label: 'Giá cao đến thấp' }
];

function FilterDropdown({
  id,
  ariaLabel,
  options,
  value,
  isFiltered = false,
  isOpen,
  onToggle,
  onClose,
  onChange,
  className = ''
}) {
  const dropdownRef = useRef(null);
  const selectedOption = options.find((opt) => opt.value === value) || options[0];

  useEffect(() => {
    if (!isOpen) return undefined;

    const handlePointerDown = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        onClose(id);
      }
    };

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        onClose(id);
      }
    };

    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [id, isOpen, onClose]);

  return (
    <div
      ref={dropdownRef}
      className={`custom-dropdown ${isOpen ? 'is-open' : ''} ${
        isFiltered ? 'is-filtered' : ''
      } ${className}`.trim()}
    >
      <button
        type="button"
        className="custom-dropdown-trigger"
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        onClick={() => onToggle(id)}
      >
        <span className="custom-dropdown-value">{selectedOption?.label}</span>
        <FiChevronDown size={15} className="custom-dropdown-chevron" aria-hidden="true" />
      </button>

      {isOpen && (
        <ul className="custom-dropdown-menu" role="listbox" aria-label={ariaLabel}>
          {options.map((option) => {
            const isSelected = option.value === value;
            return (
              <li key={option.value} role="none">
                <button
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  className={`custom-dropdown-option ${isSelected ? 'selected' : ''}`}
                  onClick={() => {
                    onChange(option.value);
                    onClose(id);
                  }}
                >
                  <span>{option.label}</span>
                  {isSelected && (
                    <FiCheck size={14} className="custom-dropdown-check" aria-hidden="true" />
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function Search() {
  const [products, setProducts] = useState(defaultProducts);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [apiOffline, setApiOffline] = useState(false);
  const [keyword, setKeyword] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [priceRange, setPriceRange] = useState('all');
  const [sortBy, setSortBy] = useState('default');
  const [openDropdown, setOpenDropdown] = useState(null);
  const [selectedProduct, setSelectedProduct] = useState(null);
  useReviewsVersion();

  const popularKeywords = [
    'Oversize',
    'Polo',
    'Đại Học Trà Vinh',
    'Sơ Mi',
    'Gia Đình',
    'Thêu Vi Tính'
  ];

  const fetchProducts = useCallback((isManualRetry = false) => {
    setIsRefreshing(true);
    fetch('http://localhost:3000/products')
      .then((res) => {
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return res.json();
      })
      .then((data) => {
        const list = Array.isArray(data) ? data : data.products || [];
        setApiOffline(false);
        if (list.length > 0) {
          setProducts(list);
        }
        if (isManualRetry) {
          showToast('Đã kết nối máy chủ và tải lại danh sách mẫu đồng phục!', 'success');
        }
      })
      .catch(() => {
        setApiOffline(true);
        showToast('Không kết nối được http://localhost:3000 — Đang tra cứu trên dữ liệu mẫu.', 'warning');
      })
      .finally(() => {
        setIsRefreshing(false);
      });
  }, []);

  useEffect(() => {
    fetchProducts(false);

    const handleProductsUpdated = (event) => {
      const updatedStocks = event?.detail?.updatedStocks;
      if (updatedStocks) {
        setProducts((prev) => applyStockUpdatesToProducts(prev, updatedStocks));
      }
      fetchProducts(false);
    };
    window.addEventListener('productsUpdated', handleProductsUpdated);
    return () => window.removeEventListener('productsUpdated', handleProductsUpdated);
  }, [fetchProducts]);

  const hasSearchCriteria =
    Boolean(keyword.trim()) ||
    selectedCategory !== 'all' ||
    priceRange !== 'all' ||
    sortBy !== 'default';

  const filteredProducts = products
    .filter((item) => {
      const matchKeyword =
        !keyword.trim() ||
        item.name?.toLowerCase().includes(keyword.toLowerCase()) ||
        item.category?.toLowerCase().includes(keyword.toLowerCase()) ||
        item.material?.toLowerCase().includes(keyword.toLowerCase());

      const matchCategory =
        selectedCategory === 'all' || item.category === selectedCategory;

      const activePrice = getProductPricing(item).finalPrice;
      let matchPrice = true;
      if (priceRange === 'under150') matchPrice = activePrice < 150000;
      else if (priceRange === '150to170')
        matchPrice = activePrice >= 150000 && activePrice <= 170000;
      else if (priceRange === 'over170') matchPrice = activePrice > 170000;

      return matchKeyword && matchCategory && matchPrice;
    })
    .sort((a, b) => {
      if (sortBy === 'price-asc') {
        return getProductPricing(a).finalPrice - getProductPricing(b).finalPrice;
      }
      if (sortBy === 'price-desc') {
        return getProductPricing(b).finalPrice - getProductPricing(a).finalPrice;
      }
      return 0;
    });

  const handleToggleDropdown = useCallback((id) => {
    setOpenDropdown((prev) => (prev === id ? null : id));
  }, []);

  const handleCloseDropdown = useCallback((id) => {
    setOpenDropdown((prev) => (prev === id ? null : prev));
  }, []);

  const resetFilters = () => {
    setKeyword('');
    setSelectedCategory('all');
    setPriceRange('all');
    setSortBy('default');
    setOpenDropdown(null);
  };

  const filterConfigs = [
    {
      id: 'category',
      ariaLabel: 'Danh mục đồng phục',
      options: CATEGORY_OPTIONS,
      value: selectedCategory,
      isFiltered: selectedCategory !== 'all',
      onChange: setSelectedCategory,
      className: ''
    },
    {
      id: 'price',
      ariaLabel: 'Khoảng giá',
      options: PRICE_OPTIONS,
      value: priceRange,
      isFiltered: priceRange !== 'all',
      onChange: setPriceRange,
      className: 'custom-dropdown-align-right-mobile'
    },
    {
      id: 'sort',
      ariaLabel: 'Sắp xếp theo',
      options: SORT_OPTIONS,
      value: sortBy,
      isFiltered: sortBy !== 'default',
      onChange: setSortBy,
      className: hasSearchCriteria ? '' : 'span-full-mobile'
    }
  ];

  return (
    <div className="search-page-wrapper">
      <div className="search-container">
        <div className="search-panel-card">
          <div className="search-panel-top">
            <h1 className="search-main-title">TÌM KIẾM ĐỒNG PHỤC</h1>
            <span className="search-result-badge">
              Tìm thấy {filteredProducts.length} sản phẩm
            </span>
          </div>

          <div className="search-input-group">
            <FiSearch className="search-input-icon" size={16} />
            <input
              type="text"
              className="search-text-input"
              placeholder="Tìm tên mẫu áo, chất liệu (Cotton, Polo, Oversize)..."
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
            />
            {keyword && (
              <button
                type="button"
                className="search-clear-btn"
                onClick={() => setKeyword('')}
                aria-label="Xóa từ khóa"
              >
                <FiX size={15} />
              </button>
            )}
          </div>

          <div className="search-filters-inline">
            {filterConfigs.map((cfg) => (
              <FilterDropdown
                key={cfg.id}
                id={cfg.id}
                ariaLabel={cfg.ariaLabel}
                options={cfg.options}
                value={cfg.value}
                isFiltered={cfg.isFiltered}
                isOpen={openDropdown === cfg.id}
                onToggle={handleToggleDropdown}
                onClose={handleCloseDropdown}
                onChange={cfg.onChange}
                className={cfg.className}
              />
            ))}

            {hasSearchCriteria && (
              <button
                type="button"
                className="filter-reset-btn"
                onClick={resetFilters}
                title="Đặt lại bộ lọc"
              >
                <FiRotateCcw size={13} />
                <span>Đặt lại</span>
              </button>
            )}
          </div>

          <div className="search-popular-row">
            <span className="popular-label">Gợi ý:</span>
            <div className="popular-tags-list">
              {popularKeywords.map((tag) => (
                <button
                  type="button"
                  key={tag}
                  className={`popular-tag-chip ${
                    keyword.toLowerCase() === tag.toLowerCase() ? 'active' : ''
                  }`}
                  onClick={() =>
                    setKeyword((prev) =>
                      prev.toLowerCase() === tag.toLowerCase() ? '' : tag
                    )
                  }
                >
                  {tag}
                </button>
              ))}
            </div>
          </div>
        </div>

        {apiOffline && (
          <div className="search-api-notice" role="status">
            <div className="search-api-notice-text">
              <FiAlertTriangle size={15} />
              <span>
                Chưa kết nối được json-server (http://localhost:3000) — Đang tra cứu trên dữ liệu mẫu.
              </span>
            </div>
            <button
              type="button"
              className="search-retry-btn"
              onClick={() => fetchProducts(true)}
              disabled={isRefreshing}
            >
              <FiRefreshCw size={13} className={isRefreshing ? 'spin' : ''} />
              <span>{isRefreshing ? 'Đang tải...' : 'Thử tải lại'}</span>
            </button>
          </div>
        )}

        {isRefreshing && products.length === 0 ? (
          <div className="search-empty-state">Đang tải dữ liệu đồng phục...</div>
        ) : filteredProducts.length === 0 ? (
          <div className="search-empty-state">
            <h3>Không tìm thấy mẫu đồng phục phù hợp</h3>
            <p>
              Hãy thử từ khóa ngắn gọn hơn (VD: Oversize, Polo, Cotton), đặt lại bộ lọc hoặc xem toàn bộ danh mục xưởng.
            </p>
            <div className="search-empty-actions">
              <button type="button" className="filter-reset-btn" onClick={resetFilters}>
                Đặt lại bộ lọc
              </button>
              <button
                type="button"
                className="btn-retry-search"
                onClick={() => fetchProducts(true)}
                disabled={isRefreshing}
              >
                <FiRefreshCw size={14} className={isRefreshing ? 'spin' : ''} />
                <span>{isRefreshing ? 'Đang tải...' : 'Thử tải lại'}</span>
              </button>
              <Link to="/san-pham" className="btn-go-catalog">
                <span>Xem toàn bộ danh mục</span>
                <FiArrowRight size={14} />
              </Link>
            </div>
          </div>
        ) : (
          <div className="search-results-grid">
            {filteredProducts.map((product) => {
              const pricing = getProductPricing(product);
              const stock = getProductStock(product, products);
              const isOutOfStock = stock <= 0;
              const openProduct = () => setSelectedProduct(buildModalProductWithPricing(product));

              return (
                <div
                  key={product.id}
                  className="product-card"
                  onClick={openProduct}
                >
                  <div className="product-img-wrapper">
                    {pricing.isFlashSale && (
                      <span className="product-sale-badge">-{pricing.discountPercent}%</span>
                    )}
                    <img
                      src={product.image}
                      alt={product.name}
                      className="product-img"
                    />
                    <div className="quick-view-bar">Bấm để chọn size</div>
                  </div>
                  <div className="product-info-box">
                    <span className="product-cat-tag">{product.category}</span>
                    <h3 className="product-title">{product.name}</h3>
                    {(() => {
                      const rating = getProductRatingSummary(product.id);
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
                    <div className="product-bottom-row">
                      <div className="product-price-group">
                        <span className="product-price">
                          {pricing.finalPrice.toLocaleString('vi-VN')} đ
                        </span>
                        {pricing.isFlashSale && (
                          <span className="product-price-old">
                            {pricing.originalPrice.toLocaleString('vi-VN')} đ
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        className={`add-to-cart-btn ${isOutOfStock ? 'is-out' : ''}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          openProduct();
                        }}
                      >
                        {isOutOfStock ? 'Hết hàng' : 'Chọn Mua'}
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <ProductDetailModal
        product={selectedProduct}
        onClose={() => setSelectedProduct(null)}
      />
    </div>
  );
}

export default Search;
