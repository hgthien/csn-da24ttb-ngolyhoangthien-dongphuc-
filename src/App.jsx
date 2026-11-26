import { useEffect } from 'react';
import { BrowserRouter as Router, Routes, Route, useLocation } from 'react-router-dom';
import Header from './components/Header';
import Footer from './components/Footer';
import Home from './components/Home';
import Products from './components/Products';
import Search from './components/Search';
import Cart from './components/Cart';
import Profile from './components/Profile';
import ChatWidget from './components/ChatWidget';
import BackToTop from './components/BackToTop';
import ToastContainer from './components/ToastContainer';

function ScrollToTopOnNavigate() {
  const { pathname, hash } = useLocation();

  useEffect(() => {
    if (!hash) {
      window.scrollTo(0, 0);
    }
  }, [pathname, hash]);

  return null;
}

function App() {
  return (
    <Router>
      <ScrollToTopOnNavigate />
      <Header />
      <main>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/san-pham" element={<Products />} />
          <Route path="/tim-kiem" element={<Search />} />
          <Route path="/gio-hang" element={<Cart />} />
          <Route path="/tai-khoan" element={<Profile />} />
          <Route path="*" element={<Home />} />
        </Routes>
      </main>
      <Footer />
      <BackToTop />
      <ChatWidget />
      <ToastContainer />
    </Router>
  );
}

export default App;