import { useState, useEffect, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import { FiRefreshCw, FiAlertTriangle } from 'react-icons/fi';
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
import './Products.css';

const CATEGORY_MAP = {
  all: 'Tất Cả Đồng Phục',
  'ao-lop': 'Áo Lớp',
  'ao-cong-so': 'Áo Công Sở',
  'cong-so': 'Áo Công Sở',
  'ao-nhom': 'Áo Nhóm - Gia Đình',
  'mau-in': 'Mẫu In'
};

function Products() {
  const [products, setProducts] = useState(defaultProducts);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [apiOffline, setApiOffline] = useState(false);
  const [searchParams, setSearchParams] = useSearchParams();
  const categoryParam = searchParams.get('category') || 'all';
  const [selectedProduct, setSelectedProduct] = useState(null);
  useReviewsVersion();

  const fetchProducts = useCallback((isManualRetry = false) => {
    setIsRefreshing(true);
    fetch('http://localhost:3000/products')
      .then((res) => {
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return res.json();
      })
      .then((data) => {
        const productData = Array.isArray(data) ? data : data.products || [];
        setApiOffline(false);
        if (productData.length > 0) {
          setProducts(productData);
        }
        if (isManualRetry) {
          showToast('Đã kết nối máy chủ và tải lại danh sách sản phẩm!', 'success');
        }
      })
      .catch(() => {
        setApiOffline(true);
        showToast(
          'Không kết nối được http://localhost:3000 — Đang hiển thị mẫu mặc định.',
          'warning'
        );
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

  const normalizedCategoryParam = (categoryParam || 'all').toLowerCase();
  const activeCategoryName = CATEGORY_MAP[normalizedCategoryParam] || 'Tất Cả Đồng Phục';

  const filteredProducts =
    normalizedCategoryParam === 'all' || !CATEGORY_MAP[normalizedCategoryParam]
      ? products
      : products.filter((p) => p.category === activeCategoryName);

  return (
    <div className="products-page-wrapper">
      <div className="products-container">
        <div className="products-header-box">
          <div className="products-title-group">
            <span className="products-subtitle">XƯỞNG SẢN XUẤT TRỰC TIẾP THIEN OUTFITS</span>
            <h1 className="products-main-title">{activeCategoryName.toUpperCase()}</h1>
            <span className="products-count-text">
              Hiển thị {filteredProducts.length} mẫu đồng phục
            </span>
          </div>
        </div>

        {apiOffline && (
          <div className="api-status-notice" role="status">
            <div className="api-status-text">
              <FiAlertTriangle size={15} />
              <span>
                Chưa kết nối được json-server (http://localhost:3000) — Đang hiển thị dữ liệu mẫu mặc định.
              </span>
            </div>
            <button
              type="button"
              className="btn-retry-inline"
              onClick={() => fetchProducts(true)}
              disabled={isRefreshing}
            >
              <FiRefreshCw size={13} className={isRefreshing ? 'spin' : ''} />
              <span>{isRefreshing ? 'Đang tải...' : 'Thử tải lại'}</span>
            </button>
          </div>
        )}

        {filteredProducts.length === 0 ? (
          <div className="products-empty-state">
            <p>Chưa có mẫu đồng phục nào trong danh mục "{activeCategoryName}".</p>
            <div className="empty-state-actions">
              <button
                type="button"
                className="btn-reset-filters"
                onClick={() => fetchProducts(true)}
                disabled={isRefreshing}
              >
                <FiRefreshCw size={14} className={isRefreshing ? 'spin' : ''} />
                <span>{isRefreshing ? 'Đang tải...' : 'Thử tải lại'}</span>
              </button>
              {normalizedCategoryParam !== 'all' && (
                <button
                  type="button"
                  className="btn-outline-inline"
                  onClick={() => setSearchParams({})}
                >
                  Xem tất cả mẫu
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="products-grid">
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
                    <img src={product.image} alt={product.name} className="product-img" />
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

export default Products;
