// PHIÊN BẢN TỐI ƯU GIAO DIỆN CHO TABLET & MOBILE

// 1. ĐỊNH NGHĨA CSS (Đã bổ sung Media Queries)
const globalCSS = `
:root {
    --primary-color: #0d47a1;
    --secondary-color: #1976d2;
    --text-color: #333;
    --light-text-color: #f0f4f8;
    --background-color: #eef2f6;
    --card-background: #ffffff;
    --shadow-light: 0 4px 12px rgba(0, 0, 0, 0.08);
    --shadow-dark: 0 2px 10px rgba(0, 0, 0, 0.15);
    --profit-color: #2e7d32;
    --zero-cost-warning-bg: #fffde7;
}

* { box-sizing: border-box; }

body {
    font-family: 'Poppins', sans-serif;
    margin: 0;
    padding: 0;
    background-color: var(--background-color);
    color: var(--text-color);
    line-height: 1.6;
    overflow-x: hidden;
}

/* === CẤU TRÚC CHUNG === */
.app-container {
    display: flex;
    flex-direction: column;
    min-height: 100vh;
}

.content-wrapper {
    display: flex;
    flex: 1;
    overflow: hidden;
}

.main-content {
    flex-grow: 1;
    padding: 30px;
    overflow-y: auto;
}

/* === HEADER & NAVIGATION === */
.main-header {
    background-color: var(--card-background);
    box-shadow: var(--shadow-light);
    height: 70px;
    padding: 0 30px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    z-index: 100;
    position: relative; /* Thêm để mobile menu có thể định vị */
}

.app-logo-header {
    height: 40px;
    width: auto;
    vertical-align: middle;
    margin-right: 8px;
}

.main-header .app-name {
    font-size: 24px;
    font-weight: 600;
    color: var(--primary-color);
    margin: 0;
    display: flex;
    align-items: center;
}

.main-nav {
    position: relative; /* Thêm cho menu mobile */
}

.main-nav ul {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    align-items: center;
}

.main-nav li {
    position: relative;
    margin: 0 5px;
}

.main-nav a {
    text-decoration: none;
    color: var(--text-color);
    padding: 12px 18px;
    display: flex;
    align-items: center;
    gap: 10px;
    font-size: 15px;
    font-weight: 500;
    border-radius: 8px;
    transition: all 0.3s ease;
}

.main-nav a i {
    font-size: 18px;
    color: var(--secondary-color);
}

.main-nav a:hover,
.main-nav li.active a {
    background-color: var(--background-color);
    color: var(--primary-color);
    transform: translateY(-3px);
    box-shadow: 0 4px 8px rgba(0, 0, 0, 0.05);
}

.main-nav a:hover i {
    transform: scale(1.2) rotate(-5deg);
    color: var(--primary-color);
    transition: transform 0.3s cubic-bezier(0.175, 0.885, 0.32, 1.275);
}

.dropdown-menu {
    display: none;
    position: absolute;
    top: 100%;
    left: 0;
    background-color: var(--card-background);
    border-radius: 8px;
    box-shadow: var(--shadow-dark);
    min-width: 220px;
    z-index: 99;
    padding: 10px 0;
    margin-top: 10px;
    transform: translateY(10px);
    opacity: 0;
    visibility: hidden;
    transition: all 0.3s ease;
}

.has-dropdown:hover .dropdown-menu {
    display: block;
    transform: translateY(0);
    opacity: 1;
    visibility: visible;
}

.dropdown-menu a {
    padding: 12px 20px;
    white-space: nowrap;
}

/* Nút Hamburger cho mobile */
.menu-toggle {
    display: none; /* Ẩn trên desktop */
    font-size: 24px;
    background: none;
    border: none;
    cursor: pointer;
    color: var(--primary-color);
}


/* === FOOTER === */
.main-footer {
    background-color: var(--primary-color);
    color: var(--light-text-color);
    padding: 20px 30px;
    font-size: 13px;
    display: flex;
    justify-content: space-between;
    align-items: center;
    box-shadow: 0 -2px 8px rgba(0, 0, 0, 0.1);
    flex-wrap: wrap;
    gap: 15px;
}

.footer-info, .user-info {
    display: flex;
    gap: 25px;
    flex-wrap: wrap;
}

.main-footer i {
    margin-right: 5px;
}

/* === CÁC THÀNH PHẦN CHUNG === */
.content-panel {
    background-color: var(--card-background);
    padding: 40px;
    border-radius: 12px;
    box-shadow: var(--shadow-light);
}

h2 {
    color: var(--primary-color);
    margin-top: 0;
}

/* === CSS CHO TRANG CHỦ (index.html) === */
.centered-logo {
    max-width: 300px;
    height: auto;
    margin-top: 20px;
}

.commitments-container {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 30px;
    margin-top: 30px;
}

.commitment-card {
    background-color: var(--card-background);
    border-radius: 12px;
    padding: 30px;
    text-align: center;
    box-shadow: var(--shadow-light);
    border: 1px solid #eef2f6;
    transition: transform 0.3s ease, box-shadow 0.3s ease;
}

.commitment-card:hover {
    transform: translateY(-10px) scale(1.02);
    box-shadow: var(--shadow-dark);
}

.commitment-card:hover i {
    animation: bounce 0.6s ease;
}

@keyframes bounce {
    0%, 20%, 50%, 80%, 100% { transform: translateY(0); }
    40% { transform: translateY(-20px); }
    60% { transform: translateY(-10px); }
}

.commitment-card i {
    font-size: 38px;
    color: var(--primary-color);
    margin-bottom: 20px;
}

.commitment-card h3 {
    margin: 0 0 10px 0;
    font-size: 18px;
    font-weight: 600;
}

.commitment-card p {
    font-size: 14px;
    color: #666;
    margin: 0;
}

.ad-marquee-container {
    width: 100%;
    background-color: var(--primary-color);
    color: var(--light-text-color);
    padding: 15px 0;
    border-radius: 12px;
    box-shadow: var(--shadow-light);
    overflow: hidden;
    margin-top: 30px;
    white-space: nowrap;
}

.ad-marquee-content {
    display: inline-block;
    animation: marquee-scroll 45s linear infinite;
    padding-left: 100%;
}

@keyframes marquee-scroll {
    0% { transform: translateX(0); }
    100% { transform: translateX(-100%); }
}

/* === CSS CHO TRANG BÁO CÁO (baocao_doanhthu.html) === */
.tab-nav {
    display: flex;
    border-bottom: 2px solid #e0e0e0;
    margin-bottom: 20px;
    flex-wrap: wrap; /* Cho phép các tab xuống dòng */
}

.tab-nav button {
    background-color: transparent;
    border: none;
    padding: 15px 25px;
    cursor: pointer;
    font-size: 16px;
    font-weight: 500;
    color: #999;
    transition: all 0.3s ease;
    position: relative;
    display: flex;
    align-items: center;
    gap: 8px;
}

.tab-nav button.active {
    color: var(--primary-color);
    font-weight: 600;
}

.tab-nav button.active::after {
    content: '';
    position: absolute;
    bottom: -2px;
    left: 0;
    width: 100%;
    height: 2px;
    background-color: var(--primary-color);
}

.tab-content {
    display: none;
    animation-duration: 0.4s;
    animation-timing-function: ease-in-out;
}
.tab-content.active {
    display: block;
    animation-name: slideInRight;
}
.tab-content.exiting {
    animation-name: slideOutLeft;
}

@keyframes slideInRight {
    from { opacity: 0; transform: translateX(30px); }
    to { opacity: 1; transform: translateX(0); }
}

@keyframes slideOutLeft {
    from { opacity: 1; transform: translateX(0); }
    to { opacity: 0; transform: translateX(-30px); }
}

.report-filters {
    background: var(--background-color);
    padding: 15px;
    border-radius: 8px;
    display: flex;
    gap: 15px; /* Tăng khoảng cách */
    align-items: center;
    flex-wrap: wrap;
    margin-bottom: 20px;
}

.report-filters label { font-weight: 500; }
.report-filters input[type="date"] {
    padding: 8px;
    border-radius: 6px;
    border: 1px solid #ccc;
    min-width: 150px; /* Thêm chiều rộng tối thiểu */
}

.date-quick-filters { display: flex; gap: 10px; flex-wrap: wrap; }

.quick-filter-btn {
    padding: 6px 14px;
    font-size: 13px;
    border: 1px solid #ccc;
    background-color: #fff;
    color: var(--text-color);
    border-radius: 20px;
    cursor: pointer;
    transition: all 0.2s ease;
}

.quick-filter-btn:hover { background-color: #f0f0f0; border-color: var(--secondary-color); }
.quick-filter-btn.active {
    background-color: var(--primary-color);
    color: var(--light-text-color);
    border-color: var(--primary-color);
}

.summary-cards {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
    gap: 20px;
    margin-top: 20px;
}

.summary-card {
    background-color: var(--background-color);
    padding: 20px;
    border-radius: 8px;
    border-left: 5px solid transparent;
}

.summary-card.revenue { border-color: var(--primary-color); }
.summary-card.profit { border-color: var(--profit-color); }
.summary-card.bills { border-color: #ffa000; }
.summary-card.items { border-color: #d32f2f; }
.summary-card h3 { margin: 0 0 10px 0; font-size: 16px; color: #555; display: flex; align-items: center; gap: 8px; }
.summary-card .value { font-size: 28px; font-weight: 600; }
.summary-card.revenue .value { color: var(--primary-color); }
.summary-card.profit .value { color: var(--profit-color); }

.report-body {
    display: grid;
    grid-template-columns: 1fr; /* Chuyển thành 1 cột mặc định */
    gap: 30px;
    margin-top: 30px;
}

/* Kích hoạt lại 2 cột trên màn hình lớn hơn */
@media (min-width: 992px) {
    .report-body {
        grid-template-columns: 2fr 1fr;
    }
}


.sales-table-container {
    overflow-x: auto; /* Thêm container để cuộn bảng trên mobile */
}

.sales-table { width: 100%; border-collapse: collapse; min-width: 600px; /* Đảm bảo bảng không bị vỡ chữ */ }
.sales-table th, .sales-table td { padding: 12px 15px; text-align: left; border-bottom: 1px solid #ddd; }
.sales-table th { background-color: var(--background-color); font-weight: 600; }
.sales-table tr:hover { background-color: #f9f9f9; }
.sales-table tr.zero-cost-warning { background-color: var(--zero-cost-warning-bg) !important; }

.chart-container { padding: 20px; background-color: var(--background-color); border-radius: 8px; }
.full-width-container { grid-column: 1 / -1; }

.tooltip-container { position: relative; display: inline-block; cursor: pointer; }
.tooltip-container .tooltip-text {
    visibility: hidden;
    width: 220px;
    background-color: #555;
    color: #fff;
    text-align: center;
    border-radius: 6px;
    padding: 5px;
    position: absolute;
    z-index: 1;
    bottom: 125%;
    left: 50%;
    margin-left: -110px;
    opacity: 0;
    transition: opacity 0.3s;
    font-size: 12px;
    font-weight: 400;
}
.tooltip-container:hover .tooltip-text { visibility: visible; opacity: 1; }

.header-with-controls { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 10px; }
.header-with-controls .btn {
    padding: 8px 15px; border: 1px solid #ccc; background-color: white; border-radius: 6px; cursor: pointer;
    font-weight: 500; transition: all 0.2s ease;
}
.header-with-controls .btn:hover, .header-with-controls .btn.active {
    background-color: var(--primary-color); color: white; border-color: var(--primary-color);
}

/* ======================================= */
/* === RESPONSIVE MEDIA QUERIES START === */
/* ======================================= */

/* --- TABLET VIEW (Từ 992px trở xuống) --- */
@media (max-width: 992px) {
    .main-header {
        padding: 0 20px;
    }

    .main-content {
        padding: 20px;
    }

    .main-nav ul {
        display: none; /* Ẩn menu mặc định */
        flex-direction: column;
        position: absolute;
        top: 60px; /* Ngay dưới header */
        right: 0;
        background-color: var(--card-background);
        width: 250px;
        box-shadow: var(--shadow-dark);
        border-radius: 8px;
        padding: 10px;
    }

    .main-nav ul.show {
        display: flex; /* Hiện menu khi có class .show */
    }

    .main-nav li {
        width: 100%;
        margin: 5px 0;
    }

    .main-nav a {
        padding: 12px 15px;
        justify-content: flex-start;
    }
    
    .dropdown-menu {
        position: static; /* Bỏ định vị tuyệt đối trong mobile */
        box-shadow: none;
        border: none;
        padding-left: 20px;
        width: 100%;
        display: none; /* Ẩn mặc định */
    }

    .has-dropdown:hover .dropdown-menu {
        display: none; /* Tắt hover trên desktop */
    }
    /* Đoạn code mới đã sửa */
.has-dropdown.open .dropdown-menu {
     display: block; /* Hiện khi có class 'open' */
     opacity: 1;     /* Thêm dòng này */
     visibility: visible; /* Thêm dòng này */
     transform: none; /* Thêm dòng này để reset hiệu ứng trượt */
}


    .menu-toggle {
        display: block; /* Hiển thị nút hamburger */
    }

    .commitments-container {
        grid-template-columns: 1fr 1fr; /* 2 cột trên tablet */
        gap: 20px;
    }
}

/* --- MOBILE VIEW (Từ 768px trở xuống) --- */
@media (max-width: 768px) {
    .main-header .app-name {
        font-size: 20px;
    }
    .app-logo-header {
        height: 35px;
    }

    .main-content {
        padding: 15px;
    }
    
    .content-panel {
        padding: 20px;
    }

    .commitments-container {
        grid-template-columns: 1fr; /* 1 cột trên mobile */
    }

    .report-body {
        grid-template-columns: 1fr; /* Đã set mặc định, nhưng để đây cho rõ */
    }
    
    .main-footer {
        flex-direction: column;
        align-items: center;
        text-align: center;
    }

    .footer-info, .user-info {
        flex-direction: column;
        align-items: center;
        gap: 10px;
    }

    .date-quick-filters {
        margin-left: 0;
        width: 100%;
        justify-content: center;
    }

    .report-filters {
        flex-direction: column;
        align-items: stretch;
    }
}
`;

// 2. ĐỊNH NGHĨA HTML (Thêm nút hamburger và container cho bảng)
const headerHTML = `
<header class="main-header">
    <a href="/index/index.html" style="text-decoration: none;">
        <h1 class="app-name">
            <img src="/images/99.jpg" alt="Logo BI-A 99BILLARDS" class="app-logo-header"> BI-A 99BILLARDS
        </h1>
    </a>
    <nav class="main-nav" id="main-nav">
        <ul>
            <li><a href="/index/index.html"><i class="fa-solid fa-chart-line"></i> Trang chủ</a></li>
            <li class="has-dropdown">
                <a href="#"><i class="fa-solid fa-boxes-stacked"></i> Quản lý</a>
                <ul class="dropdown-menu">
                    <li><a href="/ban/quanly_ban.html"><i class="fa-solid fa-table-tennis-paddle-ball"></i> Quản lý bàn</a></li>
                    <li><a href="/khachhang/quanly_khachhang.html"><i class="fa-solid fa-address-book"></i> Quản lý Khách hàng</a></li>
                    <li><a href="/datban/quanly_datban.html"><i class="fa-solid fa-calendar-check"></i> Quản lý Đặt bàn</a></li>
                    <li><a href="/thuchi/quanly_thuchi.html"><i class="fa-solid fa-cash-register"></i> Quản lý thu chi</a></li>
                    <li><a href="/kho/quanly_kho.html"><i class="fa-solid fa-box-open"></i> Quản lý kho</a></li>
                    <li><a href="/nhanvien/quanly_nhanvien.html"><i class="fa-solid fa-users"></i> Quản lý nhân viên</a></li>
                </ul>
            </li>
            <li class="has-dropdown">
                <a href="#"><i class="fa-solid fa-chart-pie"></i> Báo cáo</a>
                <ul class="dropdown-menu">
                    <li><a href="/baocao/baocao_tonghop.html"><i class="fa-solid fa-file-invoice"></i> Báo cáo tổng hợp</a></li>
                </ul>
            </li>
            <li><a href="/caidat/cai_dat.html"><i class="fa-solid fa-gear"></i> Cài đặt</a></li>
            <li><a href="/trogiup/tro_giup.html"><i class="fa-solid fa-circle-question"></i> Trợ giúp</a></li>
            <li><a href="#" id="logout-btn"><i class="fa-solid fa-right-from-bracket"></i> Đăng xuất</a></li>
        </ul>
    </nav>
    <button class="menu-toggle" id="menu-toggle" aria-label="Toggle navigation">
        <i class="fa-solid fa-bars"></i>
    </button>
</header>`;

const footerHTML = `
<footer class="main-footer">
    <div class="footer-info">
        <span class="copyright-info"><i class="fa-solid fa-copyright"></i> 2025 BI-A 99BILLARDS. All rights reserved.</span>
        <span class="phone-info"><i class="fa-solid fa-phone"></i> Hotline: Đang tải...</span>
    </div>
    <div class="user-info">
        <span id="footer-username"><i class="fa-solid fa-user"></i> Đang tải...</span>
    </div>
</footer>`;

// 3. CẬP NHẬT DỮ LIỆU ĐỘNG (Giữ nguyên, không thay đổi)
async function updateDynamicLayoutContent() {
    try {
        // Cập nhật tên người dùng
        const loggedInUser = sessionStorage.getItem('loggedInUser');
        const usernameElement = document.getElementById('footer-username');
        if (loggedInUser && usernameElement) {
            usernameElement.innerHTML = `<i class="fa-solid fa-user"></i> Người dùng: ${loggedInUser}`;
        }

        // Cập nhật thông tin cửa hàng (sử dụng cache từ DataService)
        if (typeof DataService !== 'undefined' && DataService.getGeneralFormSettings) {
            const settings = await DataService.getGeneralFormSettings();
            if (settings) {
                const storeName = settings['store-name'] || 'BI-A 99BILLARDS';
                const phone = settings.phone || 'Chưa cập nhật';

                document.querySelector('.main-header .app-name').innerHTML = `<img src="/images/99.jpg" alt="Logo" class="app-logo-header"> ${storeName}`;
                document.querySelector('.main-footer .phone-info').innerHTML = `<i class="fa-solid fa-phone"></i> Hotline: ${phone}`;
                document.querySelector('.main-footer .copyright-info').innerHTML = `<i class="fa-solid fa-copyright"></i> 2025 ${storeName}. All rights reserved.`;
            }
        }

        // Gán sự kiện đăng xuất
        const logoutBtn = document.getElementById('logout-btn');
        if (logoutBtn) {
            logoutBtn.addEventListener('click', async (e) => {
                e.preventDefault();
                try {
                    await DataService.logout(); // Hàm logout này sẽ tự động xóa cache
                } catch (error) {
                    console.error("Lỗi khi gọi API đăng xuất, nhưng vẫn sẽ dọn dẹp ở client:", error);
                } finally {
                    sessionStorage.clear();
                    window.location.href = '/login/login.html';
                }
            });
        }
    } catch (error) {
        console.error("Lỗi khi cập nhật layout động:", error);
    }
}

// 4. HÀM KHỞI TẠO CHÍNH (Đã bổ sung logic cho menu mobile)
function initializeApp() {
    // Không chạy trên các trang công khai
    if (window.location.pathname.includes('login.html') || window.location.pathname.includes('register.html')) {
        return;
    }

    // BƯỚC 1: Render giao diện tĩnh ngay lập tức
    const styleElement = document.createElement('style');
    styleElement.textContent = globalCSS;
    document.head.appendChild(styleElement);

    const headerPlaceholder = document.getElementById('header-placeholder');
    if (headerPlaceholder) headerPlaceholder.innerHTML = headerHTML;

    const footerPlaceholder = document.getElementById('footer-placeholder');
    if (footerPlaceholder) footerPlaceholder.innerHTML = footerHTML;
    
    // BƯỚC 1.5: Thêm logic điều khiển cho menu mobile
    const menuToggle = document.getElementById('menu-toggle');
    const mainNavUl = document.querySelector('#main-nav ul');
    const dropdowns = document.querySelectorAll('.has-dropdown > a');

    if (menuToggle && mainNavUl) {
        menuToggle.addEventListener('click', () => {
            mainNavUl.classList.toggle('show');
        });

        // Xử lý menu dropdown trên mobile
        // Xử lý menu dropdown trên mobile (phiên bản cải tiến)
        dropdowns.forEach(dropdown => {
            dropdown.addEventListener('click', (e) => {
                // Chỉ kích hoạt khi ở chế độ mobile
                if (window.innerWidth <= 992) {
                    e.preventDefault(); // Ngăn chuyển trang
                    const currentParentLi = dropdown.parentElement;

                    // Đóng tất cả các dropdown khác trước khi mở cái hiện tại
                    document.querySelectorAll('.has-dropdown.open').forEach(openDropdown => {
                        if (openDropdown !== currentParentLi) {
                            openDropdown.classList.remove('open');
                        }
                    });
                    
                    // Mở hoặc đóng dropdown được click
                    currentParentLi.classList.toggle('open');
                }
            });
        });
    }


    // BƯỚC 2: Chạy các tác vụ bất đồng bộ (xác thực, tải dữ liệu)
    (async () => {
        try {
            await DataService.checkSession();
            console.log("✅ Session hợp lệ. Bắt đầu tải dữ liệu động.");
            await updateDynamicLayoutContent();
        } catch (error) {
            console.error("Xác thực thất bại:", error.message);
            sessionStorage.clear();
            window.location.href = '/login/login.html';
        }
    })();
}

// 5. GỌI HÀM KHI TÀI LIỆU SẴN SÀNG
document.addEventListener('DOMContentLoaded', initializeApp);