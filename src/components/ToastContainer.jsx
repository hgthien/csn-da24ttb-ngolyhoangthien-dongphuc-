import { useState, useEffect, useRef } from 'react';
import { FiCheckCircle, FiAlertTriangle, FiAlertCircle, FiX } from 'react-icons/fi';
import './ToastContainer.css';

function ToastContainer() {
  const [toasts, setToasts] = useState([]);
  const recentKeysRef = useRef(new Map());
  const timersRef = useRef(new Map());

  useEffect(() => {
    const timersMap = timersRef.current;

    const handleToast = (e) => {
      const { message, type = 'success', duration = 3800 } = e.detail || {};
      if (!message) return;

      const dedupeKey = `${type}:${message}`;
      const now = Date.now();
      const lastShown = recentKeysRef.current.get(dedupeKey);
      if (lastShown && now - lastShown < 4000) {
        return;
      }
      recentKeysRef.current.set(dedupeKey, now);
      if (recentKeysRef.current.size > 30) {
        const firstKey = recentKeysRef.current.keys().next().value;
        recentKeysRef.current.delete(firstKey);
      }

      const id = `${now}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev.slice(-2), { id, message, type }]);

      const timer = setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
        timersMap.delete(id);
      }, duration);
      timersMap.set(id, timer);
    };

    window.addEventListener('appToast', handleToast);
    return () => {
      window.removeEventListener('appToast', handleToast);
      timersMap.forEach((timer) => clearTimeout(timer));
      timersMap.clear();
    };
  }, []);

  const dismissToast = (id) => {
    const timer = timersRef.current.get(id);
    if (timer) {
      clearTimeout(timer);
      timersRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  if (toasts.length === 0) return null;

  return (
    <div className="app-toast-stack" role="status" aria-live="polite">
      {toasts.map((toast) => (
        <div key={toast.id} className={`app-toast-item ${toast.type}`}>
          <span className="app-toast-icon" aria-hidden="true">
            {toast.type === 'success' && <FiCheckCircle size={18} />}
            {toast.type === 'warning' && <FiAlertTriangle size={18} />}
            {toast.type === 'error' && <FiAlertCircle size={18} />}
          </span>
          <p className="app-toast-msg">{toast.message}</p>
          <button
            type="button"
            className="app-toast-close"
            onClick={() => dismissToast(toast.id)}
            aria-label="Đóng thông báo"
          >
            <FiX size={15} />
          </button>
        </div>
      ))}
    </div>
  );
}

export default ToastContainer;
