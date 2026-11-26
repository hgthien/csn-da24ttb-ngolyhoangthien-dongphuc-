import { Link } from 'react-router-dom';
import { FiMail, FiPhone } from 'react-icons/fi';
import BrandLogo from './BrandLogo';
import './Footer.css';

function Footer() {
  return (
    <footer className="site-footer">
      <div className="footer-container">
        <div className="footer-grid">
          <div className="footer-brand-col">
            <Link to="/" className="footer-brand-link" aria-label="Trang chủ THIEN OUTFITS">
              <BrandLogo imgClassName="footer-logo-img" textClassName="footer-logo-text" />
            </Link>
            <p className="footer-brand-desc">
              Xưởng thiết kế và sản xuất đồng phục áo lớp, Polo công sở và áo nhóm theo yêu cầu. Giá gốc trực tiếp tại xưởng THIEN OUTFITS.
            </p>
          </div>

          <div className="footer-col">
            <h4>Danh mục</h4>
            <ul>
              <li><Link to="/san-pham?category=ao-lop">Đồng phục áo lớp</Link></li>
              <li><Link to="/san-pham?category=cong-so">Đồng phục công sở</Link></li>
              <li><Link to="/san-pham?category=ao-nhom">Áo nhóm & gia đình</Link></li>
              <li><Link to="/san-pham?category=mau-in">Dịch vụ in & thêu</Link></li>
            </ul>
          </div>

          <div className="footer-col">
            <h4>Hỗ trợ</h4>
            <ul>
              <li><Link to="/san-pham">Hướng dẫn chọn size</Link></li>
              <li><Link to="/san-pham">Chính sách chiết khấu</Link></li>
              <li><Link to="/san-pham">Bảo hành in thêu 12 tháng</Link></li>
              <li><Link to="/tim-kiem">Tra cứu mẫu nhanh</Link></li>
            </ul>
          </div>

          <div className="footer-col">
            <h4>Liên hệ</h4>
            <ul>
              <li>
                <a href="mailto:hoangthien.28122006@gmail.com" className="footer-contact-item">
                  <FiMail size={15} />
                  <span>hoangthien.28122006@gmail.com</span>
                </a>
              </li>
              <li>
                <a href="tel:0921465246" className="footer-contact-item">
                  <FiPhone size={15} />
                  <span>0921.465.246</span>
                </a>
              </li>
            </ul>
          </div>
        </div>
      </div>

      <div className="footer-bottom">
        <div className="footer-container">
          <p>© 2026 THIEN OUTFITS — Đồ án cơ sở ngành | Ngô Lý Hoàng Thiện (110124175 - DA24TTB)</p>
        </div>
      </div>
    </footer>
  );
}

export default Footer;
