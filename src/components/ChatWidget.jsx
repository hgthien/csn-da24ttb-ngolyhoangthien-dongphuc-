import { useState, useEffect, useRef } from 'react';
import { FiMessageCircle, FiX, FiSend, FiTrash2 } from 'react-icons/fi';
import { AtelierIcon } from './BrandLogo';
import { showToast } from '../utils/toast';
import './ChatWidget.css';

const QUICK_QUESTIONS = [
  'Bảng giá sỉ áo lớp?',
  'Thời gian may bao lâu?',
  'Hỗ trợ thiết kế logo 3D?',
  'Xem bảng chọn size'
];

function createWelcomeMessage() {
  return {
    id: `welcome-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    sender: 'bot',
    text: 'Xin chào quý khách! Xưởng may THIEN OUTFITS sẵn sàng tư vấn mẫu áo, chất liệu vải và báo giá sỉ trực tiếp tại xưởng cho bạn.',
    time: 'Vừa xong'
  };
}

function getBotReply(userQuery) {
  const q = (userQuery || '').toLowerCase();

  if (q.includes('giá') || q.includes('sỉ') || q.includes('bảng giá') || q.includes('bao nhiêu') || q.includes('chi phí')) {
    return 'Dạ giá sỉ tận xưởng THIEN OUTFITS dao động từ 75.000đ – 125.000đ/áo tùy số lượng và chất liệu vải (Cotton 250gsm hoặc Cá sấu Poly Thái). Khi đặt từ 20 áo trở lên được chiết khấu từ 10% đến 25% kèm miễn phí may mẫu và freeship toàn quốc ạ!';
  }

  if (q.includes('thời gian') || q.includes('bao lâu') || q.includes('khi nào') || q.includes('giao') || q.includes('tiến độ')) {
    return 'Thời gian sản xuất tiêu chuẩn tại xưởng là 5 – 7 ngày làm việc. Nếu lớp hoặc công ty bạn cần gấp cho sự kiện, xưởng có hỗ trợ gói may hỏa tốc hoàn thành trong 3 ngày giao tận nơi toàn quốc ạ!';
  }

  if (q.includes('thiết kế') || q.includes('logo') || q.includes('3d') || q.includes('mẫu vẽ') || q.includes('in thêu')) {
    return 'Xưởng THIEN OUTFITS hỗ trợ lên bản vẽ phối màu và thiết kế logo 3D hoàn toàn MIỄN PHÍ theo ý tưởng của bạn. Đội ngũ thiết kế sẽ gửi bản vẽ trong vòng 30 phút để bạn duyệt mẫu trước khi may!';
  }

  if (q.includes('size') || q.includes('kích cỡ') || q.includes('chọn size') || q.includes('form') || q.includes('oversize')) {
    return 'Xưởng có đầy đủ form áo chuẩn người Việt từ S đến 3XL, đặc biệt có form Oversize rộng rãi siêu tôn dáng cho áo lớp. Bạn có thể xem bảng quy đổi chiều cao – cân nặng ngay trong cửa sổ chi tiết từng sản phẩm nhé!';
  }

  if (q.includes('vải') || q.includes('chất liệu') || q.includes('cotton') || q.includes('cá sấu') || q.includes('poly')) {
    return 'Xưởng sử dụng 3 dòng vải cao cấp chuẩn xưởng: Cotton 100% 250gsm dày dặn thoáng mát co giãn 4 chiều, Cá sấu Poly Thái đứng form chống nhăn, và Thun mè thể thao thoáng khí. Xưởng sẵn sàng gửi mẫu vải tận nơi!';
  }

  return 'Cảm ơn bạn đã nhắn tin cho xưởng may THIEN OUTFITS! Đội ngũ tư vấn đã ghi nhận yêu cầu của bạn. Bạn cũng có thể để lại số điện thoại hoặc bấm nút "Đặt may ngay" trên thanh menu để nhận bản vẽ 3D và báo giá chiết khấu nhanh nhất nhé!';
}

function formatCurrentTime() {
  const d = new Date();
  const hours = String(d.getHours()).padStart(2, '0');
  const minutes = String(d.getMinutes()).padStart(2, '0');
  return `${hours}:${minutes}`;
}

function ChatWidget() {
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState(() => {
    try {
      const saved = sessionStorage.getItem('thien_chat_history');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // fallback
    }
    return [createWelcomeMessage()];
  });

  const [inputVal, setInputVal] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);

  const chatBodyRef = useRef(null);
  const messagesEndRef = useRef(null);
  const inputRef = useRef(null);
  const typingTimerRef = useRef(null);
  const isOpenRef = useRef(isOpen);
  const prevIsOpenRef = useRef(false);

  useEffect(() => {
    isOpenRef.current = isOpen;
  }, [isOpen]);

  const scrollToBottom = (smooth = true) => {
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        if (chatBodyRef.current) {
          chatBodyRef.current.scrollTo({
            top: chatBodyRef.current.scrollHeight,
            behavior: smooth ? 'smooth' : 'auto'
          });
        }
        messagesEndRef.current?.scrollIntoView({
          behavior: smooth ? 'smooth' : 'auto',
          block: 'end'
        });
      });
    });
  };

  useEffect(() => {
    try {
      sessionStorage.setItem('thien_chat_history', JSON.stringify(messages));
    } catch {
      // ignore
    }
  }, [messages]);

  useEffect(() => {
    if (!isOpen) {
      prevIsOpenRef.current = false;
      return;
    }

    const justOpened = !prevIsOpenRef.current;
    prevIsOpenRef.current = true;

    if (justOpened) {
      setUnreadCount(0);
      scrollToBottom(false);
      const focusTimer = setTimeout(() => {
        scrollToBottom(false);
        inputRef.current?.focus();
      }, 140);
      return () => clearTimeout(focusTimer);
    }

    scrollToBottom(true);
  }, [isOpen, messages, isTyping]);

  useEffect(() => {
    return () => {
      if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
    };
  }, []);

  const handleSendMessage = (textToSend) => {
    if (isTyping) return;
    const text = (textToSend || inputVal).trim();
    if (!text) return;

    const userMsg = {
      id: Date.now(),
      sender: 'user',
      text,
      time: formatCurrentTime()
    };

    setMessages((prev) => [...prev, userMsg]);
    setInputVal('');
    setIsTyping(true);

    if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
    typingTimerRef.current = setTimeout(() => {
      const botResponseText = getBotReply(text);
      const botMsg = {
        id: Date.now() + 1,
        sender: 'bot',
        text: botResponseText,
        time: formatCurrentTime()
      };
      setMessages((prev) => [...prev, botMsg]);
      setIsTyping(false);

      if (!isOpenRef.current) {
        setUnreadCount((prev) => prev + 1);
      }
    }, 600);
  };

  const handleClearHistory = () => {
    if (typingTimerRef.current) {
      clearTimeout(typingTimerRef.current);
      typingTimerRef.current = null;
    }
    setIsTyping(false);
    setUnreadCount(0);
    setInputVal('');
    const freshWelcome = createWelcomeMessage();
    try {
      sessionStorage.setItem('thien_chat_history', JSON.stringify([freshWelcome]));
    } catch {}
    setMessages([freshWelcome]);
    scrollToBottom(false);
    showToast('Đã xóa lịch sử chat và làm mới cuộc trò chuyện.', 'success');
    setTimeout(() => inputRef.current?.focus(), 80);
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSendMessage();
    }
  };

  const canSend = inputVal.trim().length > 0 && !isTyping;

  return (
    <div className="chat-widget-root">
      {/* KHUNG TRÒ CHUYỆN */}
      {isOpen && (
        <div
          className="chat-window-box"
          role="dialog"
          aria-modal="true"
          aria-label="Khung chat tư vấn"
        >
          {/* HEADER */}
          <div className="chat-header">
            <div className="chat-header-info">
              <div className="chat-avatar-box">
                <AtelierIcon size={20} color="#ffffff" />
                <span className="chat-status-dot" aria-label="Trực tuyến"></span>
              </div>
              <div className="chat-header-text">
                <h4 className="chat-brand-name">Tư Vấn Xưởng THIEN OUTFITS</h4>
                <span className="chat-status-desc">Thường phản hồi trong vài phút</span>
              </div>
            </div>

            <button
              type="button"
              className="chat-close-btn"
              onClick={() => setIsOpen(false)}
              aria-label="Đóng khung chat"
            >
              <FiX size={18} />
            </button>
          </div>

          {/* THANH TIỆN ÍCH XÓA LỊCH SỬ */}
          <div className="chat-subbar">
            <span className="chat-session-note">Lưu tự động trong phiên</span>
            <button
              type="button"
              className="chat-clear-history-btn"
              onClick={handleClearHistory}
              title="Xóa lịch sử chat và làm mới cuộc trò chuyện"
            >
              <FiTrash2 size={12} />
              <span>Xóa lịch sử chat</span>
            </button>
          </div>

          {/* BODY / MESSAGES */}
          <div className="chat-body" ref={chatBodyRef} aria-live="polite">
            <div className="chat-date-chip">Hôm nay</div>

            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`chat-bubble-row ${msg.sender === 'user' ? 'user-side' : 'bot-side'}`}
              >
                {msg.sender === 'bot' && (
                  <div className="bot-bubble-avatar">
                    <AtelierIcon size={14} color="#590907" />
                  </div>
                )}
                <div className={`chat-bubble ${msg.sender === 'user' ? 'bubble-user' : 'bubble-bot'}`}>
                  <p className="bubble-text">{msg.text}</p>
                  <span className="bubble-time">{msg.time}</span>
                </div>
              </div>
            ))}

            {isTyping && (
              <div className="chat-bubble-row bot-side">
                <div className="bot-bubble-avatar">
                  <AtelierIcon size={14} color="#590907" />
                </div>
                <div className="chat-bubble bubble-bot typing-indicator-box">
                  <span className="typing-dot"></span>
                  <span className="typing-dot"></span>
                  <span className="typing-dot"></span>
                  <span className="typing-label">Đang nhập...</span>
                </div>
              </div>
            )}

            {/* GỢI Ý HỎI NHANH */}
            <div className="chat-quick-section">
              <span className="quick-title">Câu hỏi phổ biến:</span>
              <div className="quick-chips-list">
                {QUICK_QUESTIONS.map((q) => (
                  <button
                    key={q}
                    type="button"
                    className="quick-chip-btn"
                    disabled={isTyping}
                    onClick={() => handleSendMessage(q)}
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>
            <div ref={messagesEndRef} className="chat-scroll-anchor" aria-hidden="true" />
          </div>

          {/* INPUT BAR */}
          <form
            className="chat-footer-form"
            onSubmit={(e) => {
              e.preventDefault();
              handleSendMessage();
            }}
          >
            <input
              ref={inputRef}
              type="text"
              placeholder={isTyping ? 'Xưởng đang phản hồi...' : 'Nhập câu hỏi cần tư vấn...'}
              value={inputVal}
              onChange={(e) => setInputVal(e.target.value)}
              onKeyDown={handleKeyDown}
            />
            <button
              type="submit"
              className={`chat-send-btn ${canSend ? 'ready' : 'idle'}`}
              disabled={!canSend}
              aria-label="Gửi tin nhắn"
              title={canSend ? 'Gửi tin nhắn' : 'Nhập nội dung để gửi'}
            >
              <FiSend size={14} />
              <span>{isTyping ? '...' : 'Gửi'}</span>
            </button>
          </form>
        </div>
      )}

      {/* NÚT BONG BÓNG MỞ CHAT */}
      <button
        type="button"
        className={`chat-toggle-btn ${isOpen ? 'active' : ''}`}
        onClick={() => setIsOpen(!isOpen)}
        aria-label={isOpen ? 'Đóng chat' : 'Mở chat tư vấn xưởng'}
      >
        <span className="chat-online-pulse"></span>
        {isOpen ? <FiX size={22} /> : <FiMessageCircle size={24} />}
        {!isOpen && unreadCount > 0 && (
          <span className="chat-unread-badge">{unreadCount}</span>
        )}
      </button>
    </div>
  );
}

export default ChatWidget;
