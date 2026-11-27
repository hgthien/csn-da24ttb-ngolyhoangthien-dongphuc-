import { useState, useEffect } from 'react';

const REVIEWS_STORAGE_KEY = 'thien_product_reviews';

const SEED_REVIEWS_BY_PRODUCT = {
  '1': [
    {
      id: 'seed-1-a',
      reviewerName: 'Minh Anh - Lớp 12A3',
      rating: 5,
      size: 'Oversize',
      comment: 'Vải Cotton 250gsm dày mịn cực kỳ, lớp mình đặt 38 áo form tay lỡ lên ảnh kỷ yếu rất đẹp.',
      createdDate: '24/11/2026'
    },
    {
      id: 'seed-1-b',
      reviewerName: 'Trần Quốc Bảo',
      rating: 5,
      size: 'L',
      comment: 'Hình in Plastisol sắc nét, giặt máy mấy lần rồi vẫn giữ nguyên màu đen trắng không lem.',
      createdDate: '21/11/2026'
    },
    {
      id: 'seed-1-c',
      reviewerName: 'Ngọc Hân',
      rating: 4,
      size: 'M',
      comment: 'Áo đứng form đẹp, xưởng hỗ trợ đổi slogan miễn phí rất nhiệt tình.',
      createdDate: '18/11/2026'
    }
  ],
  '2': [
    {
      id: 'seed-2-a',
      reviewerName: 'Hoàng Gia Huy - 12C5',
      rating: 5,
      size: 'L',
      comment: 'Áo Polo cổ bẻ sọc Navy rất lịch sự, chất cá sấu mặc đi học cả ngày vẫn thoáng mát.',
      createdDate: '25/11/2026'
    },
    {
      id: 'seed-2-b',
      reviewerName: 'Thảo Vy',
      rating: 5,
      size: 'M',
      comment: 'Logo 12C5 in nổi sắc nét, xưởng tặng kèm cờ lớp đúng hẹn giao hàng.',
      createdDate: '20/11/2026'
    },
    {
      id: 'seed-2-c',
      reviewerName: 'Đức Thịnh',
      rating: 4,
      size: 'XL',
      comment: 'Form chuẩn bảng size, mặc vừa vặn thoải mái, bo cổ không bị nhão.',
      createdDate: '16/11/2026'
    }
  ],
  '3': [
    {
      id: 'seed-3-a',
      reviewerName: 'Lê Tuấn Kiệt',
      rating: 5,
      size: 'Oversize',
      comment: 'Tay áo ánh bạc phối cổ tim rất nổi bật khi đá giải trường, vải thun mè thoáng nhẹ.',
      createdDate: '23/11/2026'
    },
    {
      id: 'seed-3-b',
      reviewerName: 'Khánh Linh',
      rating: 5,
      size: 'L',
      comment: 'In số áo và tên riêng rõ ràng cho từng bạn trong lớp, nhận hàng sau 5 ngày.',
      createdDate: '19/11/2026'
    }
  ],
  '4': [
    {
      id: 'seed-4-a',
      reviewerName: 'Phương Nghi',
      rating: 5,
      size: 'Oversize',
      comment: 'Màu tím loang Tie-Dye ở ngoài còn tươi hơn ảnh mẫu, không bị ra màu khi giặt.',
      createdDate: '22/11/2026'
    },
    {
      id: 'seed-4-b',
      reviewerName: 'Văn Dũng - 11B2',
      rating: 4,
      size: 'XL',
      comment: 'Slogan sau lưng in mực trắng nổi bật, chất cotton mềm mịn mặc đi dã ngoại rất thích.',
      createdDate: '17/11/2026'
    }
  ],
  '5': [
    {
      id: 'seed-5-a',
      reviewerName: 'Chị Thanh Trúc - HR',
      rating: 5,
      size: 'L',
      comment: 'Công ty đặt 45 áo Polo Navy, vải Cá sấu Poly Thái ít nhăn, logo thêu vi tính cực kỳ sắc nét.',
      createdDate: '25/11/2026'
    },
    {
      id: 'seed-5-b',
      reviewerName: 'Anh Minh Quân',
      rating: 5,
      size: 'XL',
      comment: 'Đường may kỹ, có áo mẫu thử thực tế trước khi sản xuất hàng loạt nên rất yên tâm.',
      createdDate: '20/11/2026'
    },
    {
      id: 'seed-5-c',
      reviewerName: 'Ngọc Mai',
      rating: 5,
      size: 'M',
      comment: 'Phối vai xanh dương - trắng tạo cảm giác chuyên nghiệp cho đội ngũ kinh doanh.',
      createdDate: '15/11/2026'
    }
  ],
  '6': [
    {
      id: 'seed-6-a',
      reviewerName: 'Chị Mỹ Duyên',
      rating: 5,
      size: 'M (Nam/Nữ)',
      comment: 'Bộ sơ mi Kate Bamboo chống nhăn mặc cả ngày vẫn phẳng phiu, nơ cổ nữ rất thanh lịch.',
      createdDate: '21/11/2026'
    },
    {
      id: 'seed-6-b',
      reviewerName: 'Anh Hải Đăng',
      rating: 4,
      size: 'L (Nam/Nữ)',
      comment: 'Quần tây tuyết mưa đứng dáng, giao đủ size chuẩn cho cả nam và nữ văn phòng.',
      createdDate: '18/11/2026'
    }
  ],
  '7': [
    {
      id: 'seed-7-a',
      reviewerName: 'Nguyễn Hoàng Phúc - TVU',
      rating: 5,
      size: 'L',
      comment: 'Khoa mình đặt 60 áo sự kiện ĐH Trà Vinh, vải trắng dày không lộ và bo cổ xanh lá nổi bật.',
      createdDate: '24/11/2026'
    },
    {
      id: 'seed-7-b',
      reviewerName: 'Bích Trâm',
      rating: 5,
      size: 'S',
      comment: 'Logo in chuyển nhiệt mặt lưng rất nét, giá ưu đãi tốt cho sinh viên.',
      createdDate: '19/11/2026'
    }
  ],
  '8': [
    {
      id: 'seed-8-a',
      reviewerName: 'Anh Tấn Phát',
      rating: 5,
      size: '40',
      comment: 'Kate Mỹ xanh pastel dịu mắt, đường may cuốn sườn chắc chắn chuẩn hàng xuất khẩu.',
      createdDate: '22/11/2026'
    },
    {
      id: 'seed-8-b',
      reviewerName: 'Hữu Nghĩa',
      rating: 5,
      size: '41',
      comment: 'Form Slim-fit ôm gọn vừa vặn, mặc gặp đối tác rất tự tin.',
      createdDate: '16/11/2026'
    }
  ],
  '9': [
    {
      id: 'seed-9-a',
      reviewerName: 'Gia đình chị Lan Anh',
      rating: 5,
      size: 'Set 4 Áo Gia Đình',
      comment: 'Set 4 áo Raglan tay lệch màu lên hình đi Đà Lạt siêu dễ thương, vải cotton rất mát cho bé.',
      createdDate: '23/11/2026'
    },
    {
      id: 'seed-9-b',
      reviewerName: 'Anh Trọng Nhân',
      rating: 5,
      size: 'Set 3 Áo Gia Đình',
      comment: 'Bé nhà mình mặc rất thích vì vải mềm nhẹ, không bị cộm hình in.',
      createdDate: '17/11/2026'
    }
  ],
  '10': [
    {
      id: 'seed-10-a',
      reviewerName: 'Team Marketing Mekong',
      rating: 5,
      size: 'L',
      comment: 'Vải thun lạnh 4 chiều mặc chơi team building ngoài biển khô rất nhanh, màu xanh cực nổi.',
      createdDate: '25/11/2026'
    },
    {
      id: 'seed-10-b',
      reviewerName: 'Quốc Khánh',
      rating: 4,
      size: 'XL',
      comment: 'Xưởng giao gấp trong 48 giờ kịp chuyến du lịch công ty, rất uy tín.',
      createdDate: '19/11/2026'
    }
  ],
  '11': [
    {
      id: 'seed-11-a',
      reviewerName: 'Gia đình anh Hữu Phước',
      rating: 5,
      size: 'Set 4 Người (Bố-Mẹ-2 Bé)',
      comment: 'Thiết kế đồng bộ Polo cho bố/bé trai và đầm Polo cho mẹ/bé gái nhìn rất sang trọng.',
      createdDate: '22/11/2026'
    },
    {
      id: 'seed-11-b',
      reviewerName: 'Chị Ngọc Bích',
      rating: 5,
      size: 'Set 3 Người (Bố-Mẹ-1 Bé)',
      comment: 'Vải Pique co giãn tốt, phối đen kem nhìn hiện đại dễ mặc nhiều dịp.',
      createdDate: '15/11/2026'
    }
  ],
  '12': [
    {
      id: 'seed-12-a',
      reviewerName: 'Nhóm Bạn Thân K19',
      rating: 5,
      size: 'Form Freesize (40-60kg)',
      comment: 'Áo sweater mỏng nhẹ vừa đủ đi biển buổi chiều, tặng kèm tất và khăn phối màu lên ảnh đỉnh.',
      createdDate: '21/11/2026'
    },
    {
      id: 'seed-12-b',
      reviewerName: 'Thùy Dương',
      rating: 4,
      size: 'Form Oversize (60-78kg)',
      comment: 'Form rộng che khuyết điểm tốt, chất nỉ bông mịn không bị xù lông.',
      createdDate: '14/11/2026'
    }
  ],
  '13': [
    {
      id: 'seed-13-a',
      reviewerName: 'Lớp 9A1 - THCS Lý Tự Trọng',
      rating: 5,
      size: 'In Lưng Khổ A3 Đại',
      comment: 'Mẫu linh vật Hổ Chibi màu sắc cực nét, xưởng đổi tên lớp 9A1 miễn phí rất nhanh.',
      createdDate: '23/11/2026'
    },
    {
      id: 'seed-13-b',
      reviewerName: 'Thành Đạt',
      rating: 5,
      size: 'In Lưng Khổ A4',
      comment: 'Mực PET chuyển nhiệt mịn màng, kéo giãn áo không bị nứt hình.',
      createdDate: '18/11/2026'
    }
  ],
  '14': [
    {
      id: 'seed-14-a',
      reviewerName: 'CLB Tiếng Anh Horizon',
      rating: 5,
      size: 'Mẫu In Lưng Khổ A3',
      comment: 'Chữ Decal nổi 3D cực chất, cắt bế gọn gàng không bong mép khi giặt.',
      createdDate: '20/11/2026'
    },
    {
      id: 'seed-14-b',
      reviewerName: 'Văn Toàn',
      rating: 4,
      size: 'Mẫu In Ngực',
      comment: 'Nhiều câu slogan đẹp dễ chọn, đội thiết kế phối màu thử lên áo rất nhanh.',
      createdDate: '15/11/2026'
    }
  ],
  '15': [
    {
      id: 'seed-15-a',
      reviewerName: 'Công ty Logistics An Phú',
      rating: 5,
      size: 'Combo In Ngực + In Lưng',
      comment: 'Mực in lên đúng chuẩn màu nhận diện thương hiệu trên nền áo cam của công ty.',
      createdDate: '24/11/2026'
    },
    {
      id: 'seed-15-b',
      reviewerName: 'Chị Kiều Trang',
      rating: 5,
      size: 'Combo Ngực + Lưng + Tay Áo',
      comment: 'Bố cục logo trước ngực và lưng cân đối, độ bền màu rất cao.',
      createdDate: '17/11/2026'
    }
  ],
  '16': [
    {
      id: 'seed-16-a',
      reviewerName: 'Đội Gaming Choco.Mita',
      rating: 5,
      size: 'Thêu Ngực Trái (6-8cm)',
      comment: 'Chỉ thêu vi tính dày bóng và nổi khối 3D cực kỳ sắc sảo, không bị sổ chỉ.',
      createdDate: '25/11/2026'
    },
    {
      id: 'seed-16-b',
      reviewerName: 'Hoàng Long',
      rating: 5,
      size: 'Thêu Lưng Lớn (18-22cm)',
      comment: 'Miễn phí làm file lập trình thêu cho đơn 25 áo, quá ưng ý chất lượng xưởng.',
      createdDate: '19/11/2026'
    }
  ]
};

function readStoredReviewsMap() {
  try {
    const raw = localStorage.getItem(REVIEWS_STORAGE_KEY);
    if (!raw) {
      const initial = { ...SEED_REVIEWS_BY_PRODUCT };
      localStorage.setItem(REVIEWS_STORAGE_KEY, JSON.stringify(initial));
      return initial;
    }
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return { ...SEED_REVIEWS_BY_PRODUCT };
  }
}

export function getReviewsByProductId(productId) {
  const key = String(productId || '');
  if (!key) return [];

  const storedMap = readStoredReviewsMap();
  if (Array.isArray(storedMap[key])) {
    return storedMap[key];
  }

  return SEED_REVIEWS_BY_PRODUCT[key] || [];
}

export function getProductRatingSummary(productId) {
  const list = getReviewsByProductId(productId);
  if (!list || list.length === 0) {
    return {
      average: 5.0,
      count: 0,
      displayAvg: '5.0'
    };
  }
  const totalStars = list.reduce((sum, item) => sum + (Number(item.rating) || 0), 0);
  const average = totalStars / list.length;
  return {
    average,
    count: list.length,
    displayAvg: average.toFixed(1)
  };
}

function normalizePhone(val) {
  return String(val || '').replace(/\D/g, '').trim();
}

function normalizeEmail(val) {
  return String(val || '').trim().toLowerCase();
}

export function getCurrentLoggedInUser() {
  try {
    const raw =
      localStorage.getItem('thien_user') ||
      localStorage.getItem('userProfile') ||
      localStorage.getItem('currentUser');
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || parsed.isLoggedIn === false) {
      return null;
    }
    const id = String(parsed.id ?? '').trim();
    const email = normalizeEmail(parsed.email);
    const phone = normalizePhone(parsed.phone);
    const fullName = String(parsed.fullName || parsed.name || '').trim();
    if (!parsed.isLoggedIn && !id && !email && !phone) {
      return null;
    }
    return {
      ...parsed,
      id,
      email,
      rawEmail: String(parsed.email || '').trim(),
      phone,
      fullName
    };
  } catch {
    return null;
  }
}

export function doesOrderBelongToUserForReview(order, user) {
  if (!order || !user) return false;

  const userId = String(user.id || '').trim();
  const orderUserId = String(order.userId ?? '').trim();
  if (userId && orderUserId && userId === orderUserId) {
    return true;
  }

  const userEmail = normalizeEmail(user.email);
  const orderEmail = normalizeEmail(order.userEmail || order.email || order.customer?.email);
  if (userEmail && orderEmail && userEmail === orderEmail) {
    return true;
  }

  const userPhone = normalizePhone(user.phone);
  const orderUserPhone = normalizePhone(order.userPhone);
  const orderRecipientPhone = normalizePhone(order.phone || order.customer?.phone);
  if (userPhone) {
    if (orderUserPhone && orderUserPhone === userPhone) return true;
    if (orderRecipientPhone && orderRecipientPhone === userPhone) return true;
  }

  return false;
}

export function hasUserPurchasedProduct(orders, user, productId) {
  if (!Array.isArray(orders) || !user || !productId) return false;
  const targetId = String(productId).trim();

  return orders.some((order) => {
    if (!doesOrderBelongToUserForReview(order, user)) return false;
    const normalizedStatus = String(order.status || '').trim().toLowerCase();
    if (normalizedStatus === 'đã hủy' || normalizedStatus === 'cancelled') {
      return false;
    }
    const items = Array.isArray(order.items) ? order.items : [];
    return items.some((item) => String(item?.id ?? '').trim() === targetId);
  });
}

export function hasUserReviewedProduct(productId, user) {
  if (!productId || !user) return false;
  const list = getReviewsByProductId(productId);
  const targetUserId = String(user.id || '').trim();
  const targetEmail = normalizeEmail(user.email);
  const targetPhone = normalizePhone(user.phone);

  return list.some((rev) => {
    if (!rev || typeof rev !== 'object') return false;
    const revUserId = String(rev.userId || '').trim();
    const revEmail = normalizeEmail(rev.userEmail);
    const revPhone = normalizePhone(rev.userPhone);

    if (targetUserId && revUserId && targetUserId === revUserId) return true;
    if (targetEmail && revEmail && targetEmail === revEmail) return true;
    if (targetPhone && revPhone && targetPhone === revPhone) {
      if (!targetEmail || !revEmail || targetEmail === revEmail) return true;
    }
    return false;
  });
}

export function addProductReview(
  productId,
  { reviewerName, rating, comment, size, userEmail, userId, userPhone }
) {
  const key = String(productId || '');
  if (!key) return [];

  const currentUser = getCurrentLoggedInUser();
  const resolvedUserId = String(userId ?? currentUser?.id ?? '').trim();
  const resolvedEmail = normalizeEmail(userEmail ?? currentUser?.email);
  const resolvedPhone = normalizePhone(userPhone ?? currentUser?.phone);

  const existing = getReviewsByProductId(key);
  if (
    (resolvedUserId || resolvedEmail || resolvedPhone) &&
    hasUserReviewedProduct(key, {
      id: resolvedUserId,
      email: resolvedEmail,
      phone: resolvedPhone
    })
  ) {
    return existing;
  }

  const now = new Date();
  const formattedDate = `${String(now.getHours()).padStart(2, '0')}:${String(
    now.getMinutes()
  ).padStart(2, '0')} ${now.toLocaleDateString('vi-VN')}`;

  const newReview = {
    id: `rev-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    reviewerName: String(reviewerName || '').trim(),
    rating: Math.min(5, Math.max(1, Number(rating) || 5)),
    size: String(size || '').trim(),
    comment: String(comment || '').trim(),
    createdDate: formattedDate,
    ...(resolvedUserId ? { userId: resolvedUserId } : {}),
    ...(resolvedEmail ? { userEmail: resolvedEmail } : {}),
    ...(resolvedPhone ? { userPhone: resolvedPhone } : {})
  };

  const updatedList = [newReview, ...existing];
  const storedMap = readStoredReviewsMap();
  storedMap[key] = updatedList;

  try {
    localStorage.setItem(REVIEWS_STORAGE_KEY, JSON.stringify(storedMap));
  } catch {
  }

  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent('reviewsUpdated', { detail: { productId: key } })
    );
  }

  return updatedList;
}

export function getLoggedInReviewerName() {
  return getCurrentLoggedInUser()?.fullName || '';
}

export function useReviewsVersion() {
  const [version, setVersion] = useState(0);

  useEffect(() => {
    const bump = () => setVersion((v) => v + 1);
    window.addEventListener('reviewsUpdated', bump);
    window.addEventListener('storage', bump);
    return () => {
      window.removeEventListener('reviewsUpdated', bump);
      window.removeEventListener('storage', bump);
    };
  }, []);

  return version;
}
